import { Router } from 'express';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { unauthorized } from '../utils/httpError.js';
import { config } from '../config.js';

export const authRouter = Router();

const BCRYPT_COST = 10;
// Hash falso para que un correo inexistente tarde lo mismo que uno real
const DUMMY_HASH = bcrypt.hashSync('no-existe', BCRYPT_COST);

/**
 * Valida la contraseña según cómo esté guardada:
 *  - bcrypt                -> bcrypt(contraseña)
 *  - legacy_md5_bcrypt     -> bcrypt(md5(contraseña))      (heredado de MySQL)
 *  - legacy_sha256_bcrypt  -> bcrypt(sha256(contraseña))   (heredado de MySQL)
 */
async function checkPassword(plain, user) {
  if (user.password_scheme === 'legacy_md5_bcrypt') {
    return bcrypt.compare(createHash('md5').update(plain).digest('hex'), user.password_hash);
  }
  if (user.password_scheme === 'legacy_sha256_bcrypt') {
    return bcrypt.compare(createHash('sha256').update(plain).digest('hex'), user.password_hash);
  }
  return bcrypt.compare(plain, user.password_hash);
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria').max(200),
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = validate(loginSchema, req.body);
  req.ctx.auditResource = 'tb_users';

  const { rows } = await query(
    `SELECT id, email, nick, role, status, password_hash, password_scheme, token_version
       FROM tb_users WHERE lower(email) = $1`,
    [email],
  );
  const user = rows[0];
  const valid = await checkPassword(password, user ?? { password_hash: DUMMY_HASH, password_scheme: 'bcrypt' });

  if (!user || !valid || !user.status) {
    // Mismo mensaje en todos los casos para no revelar si el correo existe
    req.ctx.auditDescription = `Login fallido para ${email.replace(/(.{2}).*(@.*)/, '$1***$2')}`;
    if (user) req.ctx.auditRecordId = String(user.id);
    throw unauthorized('Correo o contraseña incorrectos');
  }

  req.ctx.actor = { id: user.id, role: user.role };
  req.ctx.auditRecordId = String(user.id);
  req.ctx.auditDescription = `Login correcto (${user.role})`;

  await withAuditTx(req.ctx, async (client) => {
    if (user.password_scheme !== 'bcrypt') {
      // Primer login después de la migración: se guarda bcrypt(contraseña) real
      const newHash = await bcrypt.hash(password, BCRYPT_COST);
      await client.query(
        `UPDATE tb_users SET password_hash = $1, password_scheme = 'bcrypt', last_login = now() WHERE id = $2`,
        [newHash, user.id],
      );
    } else {
      await client.query('UPDATE tb_users SET last_login = now() WHERE id = $1', [user.id]);
    }
  });

  res.json({
    access_token: signToken(user),
    token_type: 'Bearer',
    expires_in: config.jwt.expiresIn,
    user: { id: user.id, email: user.email, nick: user.nick, role: user.role },
  });
});

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido').max(100),
  nick: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9._-]+$/, 'Solo letras, números, punto, guion y guion bajo'),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(72),
  given_names: z.string().trim().min(1).max(150),
  family_names: z.string().trim().max(150).optional(),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD').optional(),
  gender: z.enum(['Hombre', 'Mujer', 'Prefiero no decirlo']).optional(),
  country_code: z.string().length(2).toUpperCase().optional(),
  phone: z.string().max(25).optional(),
}).strict(); // .strict(): rechaza campos no permitidos, como "role"

// Registro público: SIEMPRE crea la cuenta con rol "common".
authRouter.post('/register', async (req, res) => {
  const data = validate(registerSchema, req.body);
  req.ctx.auditResource = 'tb_users';
  const hash = await bcrypt.hash(data.password, BCRYPT_COST);

  const user = await withAuditTx(req.ctx, async (client) => {
    const { rows } = await client.query(
      `INSERT INTO tb_users (email, nick, password_hash, password_scheme, role)
       VALUES ($1, $2, $3, 'bcrypt', 'common')
       RETURNING id, email, nick, role, creation_date`,
      [data.email, data.nick, hash],
    );
    const u = rows[0];
    await client.query(
      `INSERT INTO tb_people (user_id, given_names, family_names, birth_date, gender, country_code, phone)
       VALUES ($1, $2, $3, $4, COALESCE($5, 'Prefiero no decirlo'), $6, $7)`,
      [u.id, data.given_names, data.family_names ?? null, data.birth_date ?? null,
        data.gender ?? null, data.country_code ?? null, data.phone ?? null],
    );
    return u;
  });

  req.ctx.auditRecordId = String(user.id);
  res.status(201).json(user);
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.email, u.nick, u.role, u.status, u.last_login, u.creation_date,
            p.given_names, p.family_names, p.country_code
       FROM tb_users u LEFT JOIN tb_people p ON p.user_id = u.id
      WHERE u.id = $1`,
    [req.user.id],
  );
  req.ctx.auditResource = 'tb_users';
  req.ctx.auditRecordId = String(req.user.id);
  res.json(rows[0]);
});
