import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/pg.js';
import { unauthorized, forbidden } from '../utils/httpError.js';

export const ROLES = ['superadmin', 'admin', 'seller', 'buyer', 'support', 'common'];

export function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, tv: user.token_version },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn, algorithm: 'HS256' },
  );
}

/**
 * Lee el JWT si viene. Sin JWT => visitante not_registered.
 * Con JWT inválido o vencido => 401.
 * Además revisa en la base que la cuenta siga activa y que el rol no haya
 * cambiado (token_version); si cambió, el token viejo ya no sirve.
 */
export async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header) {
    req.ctx.actor = { id: null, role: 'not_registered' };
    return next();
  }
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized('Formato esperado: Authorization: Bearer <token>');

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] });
  } catch (err) {
    req.ctx.errorCode = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID';
    throw unauthorized(err.name === 'TokenExpiredError' ? 'El token expiró' : 'Token inválido');
  }

  const { rows } = await query(
    'SELECT id, email, nick, role, status, token_version FROM tb_users WHERE id = $1',
    [Number(payload.sub)],
  );
  const user = rows[0];
  if (!user || !user.status) throw unauthorized('La cuenta no existe o está inactiva');
  if (user.token_version !== payload.tv || user.role !== payload.role) {
    throw unauthorized('Tus permisos cambiaron; inicia sesión de nuevo');
  }
  req.user = user;
  req.ctx.actor = { id: user.id, role: user.role };
  next();
}

/** Exige sesión iniciada. */
export function requireAuth(req, res, next) {
  if (!req.user) throw unauthorized();
  next();
}

/** Exige uno de los roles indicados. */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden(`Rol requerido: ${roles.join(' o ')}`);
    next();
  };
}
