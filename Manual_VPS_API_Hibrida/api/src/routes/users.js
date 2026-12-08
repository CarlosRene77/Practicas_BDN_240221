import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { forbidden, notFound, badRequest } from '../utils/httpError.js';
import { isAdmin } from '../utils/access.js';
import { col, toApi, isMongoUnavailable, notQuarantined } from '../db/mongo.js';
import { logMongo } from '../services/mongoAudit.js';

export const usersRouter = Router();

const ALL_ROLES = ['superadmin', 'admin', 'seller', 'buyer', 'support', 'common'];
// Qué roles puede asignar cada administrador (admin no puede crear ni tocar superadmin/admin)
const ASSIGNABLE = {
  superadmin: ALL_ROLES,
  admin: ['seller', 'buyer', 'support', 'common'],
};

// Campos que se pueden devolver: nunca password_hash, password_scheme ni token_version
const USER_FIELDS = `u.id, u.email, u.nick, u.role, u.status, u.creation_date, u.last_update, u.last_login,
  p.given_names, p.family_names, p.birth_date, p.gender, p.country_code, p.phone`;
const FROM = 'FROM tb_users u LEFT JOIN tb_people p ON p.user_id = u.id';

const idParam = z.object({ id: z.coerce.number().int().positive() });
const personFields = {
  given_names: z.string().trim().min(1).max(150),
  family_names: z.string().trim().max(150).nullable(),
  birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD').nullable(),
  gender: z.enum(['Hombre', 'Mujer', 'Prefiero no decirlo']),
  country_code: z.string().length(2).toUpperCase().nullable(),
  phone: z.string().max(25).nullable(),
};

async function fetchUser(db, id) {
  const { rows } = await db.query(`SELECT ${USER_FIELDS} ${FROM} WHERE u.id = $1`, [id]);
  return rows[0];
}

// ---------------------------------------------------------------------
// POST /users  · admin, superadmin
// ---------------------------------------------------------------------
const createSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(100),
  nick: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9._-]+$/),
  password: z.string().min(8).max(72),
  role: z.enum(ALL_ROLES),
  given_names: personFields.given_names,
  family_names: personFields.family_names.optional(),
  country_code: personFields.country_code.optional(),
  phone: personFields.phone.optional(),
}).strict();

usersRouter.post('/', requireRole('admin', 'superadmin'), async (req, res) => {
  const data = validate(createSchema, req.body);
  req.ctx.auditResource = 'tb_users';
  if (!ASSIGNABLE[req.user.role].includes(data.role)) {
    throw forbidden(`El rol ${req.user.role} no puede crear usuarios con rol ${data.role}`);
  }
  const hash = await bcrypt.hash(data.password, 10);
  const user = await withAuditTx(req.ctx, async (db) => {
    const { rows } = await db.query(
      `INSERT INTO tb_users (email, nick, password_hash, password_scheme, role)
       VALUES ($1, $2, $3, 'bcrypt', $4) RETURNING id`,
      [data.email, data.nick, hash, data.role],
    );
    await db.query(
      `INSERT INTO tb_people (user_id, given_names, family_names, country_code, phone) VALUES ($1, $2, $3, $4, $5)`,
      [rows[0].id, data.given_names, data.family_names ?? null, data.country_code ?? null, data.phone ?? null],
    );
    return fetchUser(db, rows[0].id);
  });
  req.ctx.auditRecordId = String(user.id);
  res.status(201).json(user);
});

// ---------------------------------------------------------------------
// GET /users  · admin, superadmin, support
// ---------------------------------------------------------------------
const listSchema = paginationSchema.extend({
  q: z.string().trim().min(2).max(100).optional(),
  role: z.enum(ALL_ROLES).optional(),
  status: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  sort: z.enum(['id', 'email', 'created', 'last_login']).default('id'),
  order: z.enum(['asc', 'desc']).default('asc'),
});
const USER_SORTS = { id: 'u.id', email: 'u.email', created: 'u.creation_date', last_login: 'u.last_login' };

usersRouter.get('/', requireRole('admin', 'superadmin', 'support'), async (req, res) => {
  const f = validate(listSchema, req.query);
  const where = ['true']; const params = [];
  if (f.q) { params.push(`%${f.q}%`); where.push(`(u.email ILIKE $${params.length} OR u.nick ILIKE $${params.length} OR p.given_names ILIKE $${params.length} OR p.family_names ILIKE $${params.length})`); }
  if (f.role) { params.push(f.role); where.push(`u.role = $${params.length}`); }
  if (f.status !== undefined) { params.push(f.status); where.push(`u.status = $${params.length}`); }
  const w = where.join(' AND ');
  const total = (await query(`SELECT count(*) AS n ${FROM} WHERE ${w}`, params)).rows[0].n;
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT ${USER_FIELDS} ${FROM} WHERE ${w}
      ORDER BY ${USER_SORTS[f.sort]} ${f.order} NULLS LAST, u.id ${f.order}
      LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  req.ctx.auditResource = 'tb_users';
  req.ctx.auditDescription = `Consulta de usuarios: ${rows.length} de ${total} (página ${f.page}${f.role ? `, rol ${f.role}` : ''})`;
  res.json({ data: rows, meta: pageMeta(f, total) });
});

// ---------------------------------------------------------------------
// GET /users/:id  · el propio usuario, admin, superadmin, support
// Un usuario que consulta a otro recibe 404 (no se revela si existe).
// ---------------------------------------------------------------------
function canSeeUser(viewer, id) {
  return viewer.id === id || ['admin', 'superadmin', 'support'].includes(viewer.role);
}

usersRouter.get('/:id', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tb_users';
  req.ctx.auditRecordId = String(id);
  if (!canSeeUser(req.user, id)) throw notFound('Usuario no encontrado');
  const user = await fetchUser({ query }, id);
  if (!user) throw notFound('Usuario no encontrado');
  res.json(user);
});

// ---------------------------------------------------------------------
// GET /users/:id/profile · HÍBRIDO: usuario (PostgreSQL) + domicilios (MongoDB)
// Si MongoDB no responde se devuelve lo de SQL marcado como PARCIAL.
// ---------------------------------------------------------------------
usersRouter.get('/:id/profile', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tb_users+col_users_adress';
  req.ctx.auditRecordId = String(id);
  if (!canSeeUser(req.user, id)) throw notFound('Usuario no encontrado');
  const user = await fetchUser({ query }, id);
  if (!user) throw notFound('Usuario no encontrado');
  const stats = await query(
    `SELECT count(*) AS total_orders, COALESCE(sum(total_cost), 0) AS total_spent, max(creation_date) AS last_order
       FROM tbb_orders WHERE user_id = $1 AND status_string <> 'Canceled'`, [id]);
  const profile = { user, orders_summary: stats.rows[0], addresses: null, partial: false, unavailable: [] };
  try {
    const docs = await col.addresses().find({ user_id: id, status: { $ne: false }, ...notQuarantined })
      .sort({ is_default: -1, created_at: -1 }).toArray();
    profile.addresses = docs.map(toApi);
    await logMongo(req.ctx, { collection: 'col_users_adress', operation: 'READ', description: `Perfil híbrido del usuario ${id}: ${docs.length} domicilio(s)` });
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    profile.partial = true;
    profile.unavailable.push('mongodb');
    req.ctx.auditDescription = `Perfil del usuario ${id} PARCIAL: MongoDB no disponible`;
  }
  res.json(profile);
});

// ---------------------------------------------------------------------
// PATCH /users/:id
//  · El propio usuario: nick, contraseña (con la actual) y datos personales.
//  · admin/superadmin: además status y role (según ASSIGNABLE).
//  · Cambiar rol o desactivar invalida los JWT anteriores (token_version + 1).
// ---------------------------------------------------------------------
const patchSchema = z.object({
  nick: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9._-]+$/).optional(),
  current_password: z.string().max(200).optional(),
  new_password: z.string().min(8).max(72).optional(),
  role: z.enum(ALL_ROLES).optional(),
  status: z.boolean().optional(),
  ...Object.fromEntries(Object.entries(personFields).map(([k, v]) => [k, v.optional()])),
}).strict().refine((v) => Object.keys(v).length > 0, { message: 'Envía al menos un campo' });

usersRouter.patch('/:id', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(patchSchema, req.body);
  const me = req.user;
  const self = me.id === id;
  req.ctx.auditResource = 'tb_users';
  req.ctx.auditRecordId = String(id);

  // Intentar cambiar rol o estado sin ser administrador siempre es 403 (intento de escalamiento)
  if ((data.role !== undefined || data.status !== undefined) && !isAdmin(me)) {
    throw forbidden('Solo un administrador puede cambiar el rol o el estado de una cuenta');
  }
  if (!self && !isAdmin(me)) {
    if (me.role === 'support') throw forbidden('Soporte solo puede consultar usuarios');
    throw notFound('Usuario no encontrado'); // no se revela si la cuenta ajena existe
  }
  if (self && (data.role !== undefined || data.status === false)) {
    throw forbidden('No puedes cambiar tu propio rol ni desactivar tu propia cuenta');
  }

  const result = await withAuditTx(req.ctx, async (db) => {
    const { rows } = await db.query('SELECT id, role, password_hash, password_scheme FROM tb_users WHERE id = $1 FOR UPDATE', [id]);
    const target = rows[0];
    if (!target) throw notFound('Usuario no encontrado');
    if (!self && me.role === 'admin' && ['admin', 'superadmin'].includes(target.role)) {
      throw forbidden('Un admin no puede modificar cuentas admin o superadmin');
    }
    if (data.role !== undefined && !ASSIGNABLE[me.role].includes(data.role)) {
      throw forbidden(`El rol ${me.role} no puede asignar el rol ${data.role}`);
    }

    const sets = []; const params = [];
    const add = (col, val) => { params.push(val); sets.push(`${col} = $${params.length}`); };
    if (data.nick !== undefined) add('nick', data.nick);
    if (data.new_password !== undefined) {
      if (self) {
        if (!data.current_password) throw badRequest('Para cambiar tu contraseña envía current_password');
        const ok = target.password_scheme === 'bcrypt' && await bcrypt.compare(data.current_password, target.password_hash);
        if (!ok) throw forbidden('La contraseña actual no es correcta');
      }
      add('password_hash', await bcrypt.hash(data.new_password, 10));
      add('password_scheme', 'bcrypt');
    }
    if (data.role !== undefined && data.role !== target.role) add('role', data.role);
    if (data.status !== undefined) add('status', data.status);
    if ((data.role !== undefined && data.role !== target.role) || data.status === false || (data.new_password && !self)) {
      sets.push('token_version = token_version + 1');
    }
    if (sets.length) {
      params.push(id);
      await db.query(`UPDATE tb_users SET ${sets.join(', ')} WHERE id = $${params.length}`, params);
    }

    const person = Object.keys(personFields).filter((k) => data[k] !== undefined);
    if (person.length) {
      const cols = person.map((k, i) => `${k} = $${i + 2}`).join(', ');
      const upd = await db.query(`UPDATE tb_people SET ${cols} WHERE user_id = $1`, [id, ...person.map((k) => data[k])]);
      if (upd.rowCount === 0) {
        if (!data.given_names) throw badRequest('El usuario no tiene datos personales; envía given_names para crearlos');
        await db.query(
          `INSERT INTO tb_people (user_id, ${person.join(', ')}) VALUES ($1, ${person.map((_, i) => `$${i + 2}`).join(', ')})`,
          [id, ...person.map((k) => data[k])],
        );
      }
    }
    return fetchUser(db, id);
  });
  res.json(result);
});

// ---------------------------------------------------------------------
// DELETE /users/:id  · admin, superadmin · BAJA LÓGICA (status = false)
// No se borra físicamente: el usuario tiene pedidos, pagos y bitácora asociados.
// ---------------------------------------------------------------------
usersRouter.delete('/:id', requireRole('admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tb_users';
  req.ctx.auditRecordId = String(id);
  if (id === req.user.id) throw forbidden('No puedes dar de baja tu propia cuenta');
  const user = await withAuditTx(req.ctx, async (db) => {
    const { rows } = await db.query('SELECT role, status FROM tb_users WHERE id = $1 FOR UPDATE', [id]);
    if (!rows[0]) throw notFound('Usuario no encontrado');
    if (req.user.role === 'admin' && ['admin', 'superadmin'].includes(rows[0].role)) {
      throw forbidden('Un admin no puede dar de baja cuentas admin o superadmin');
    }
    await db.query('UPDATE tb_users SET status = false, token_version = token_version + 1 WHERE id = $1 AND status', [id]);
    await db.query('UPDATE tb_people SET status = false WHERE user_id = $1 AND status', [id]);
    return fetchUser(db, id);
  });
  req.ctx.auditDescription = `Baja lógica del usuario ${id}`;
  res.json({ message: 'Usuario dado de baja (baja lógica)', user });
});
