// Identidad, conexiones y bitácora compartidas por los resolvers.
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import { MongoClient } from 'mongodb';
import { GraphQLError } from 'graphql';

function required(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}`);
  return v;
}

export const JWT_SECRET = required('JWT_SECRET');

// PostgreSQL: cuenta de SOLO LECTURA (graphql_service) para validar identidades y referencias
export const pool = new pg.Pool({
  host: required('PGHOST'), port: Number(process.env.PGPORT || 5432), database: required('PGDATABASE'),
  user: required('PGUSER'), password: required('PGPASSWORD'), max: 5, connectionTimeoutMillis: 5000,
});

// MongoDB: cuenta técnica graphql_ecommerce (mínimo privilegio)
export const mongo = new MongoClient(required('MONGO_URL'), { serverSelectionTimeoutMS: 3000, appName: 'graphql-u3' });
export const db = mongo.db(process.env.MONGO_DB || 'ecommerce');

export const err = (code, message, httpStatus) => new GraphQLError(message, { extensions: { code, ...(httpStatus ? { http: { status: httpStatus } } : {}) } });

/**
 * Contexto por petición: request_id generado por el servidor, IP y actor tomado del JWT.
 * Sin encabezado Authorization => not_registered. JWT inválido, vencido o de una cuenta
 * desactivada / con rol cambiado => error UNAUTHENTICATED.
 */
export async function buildContext({ req, res }) {
  const requestId = `req-${randomUUID()}`;
  res?.setHeader?.('X-Request-Id', requestId);
  const fwd = req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  const ip = (fwd || req.socket.remoteAddress || '').replace(/^::ffff:/, '') || null;
  const ctx = { requestId, ip, actor: { id: null, role: 'not_registered' }, startedAt: Date.now() };

  const header = req.headers.authorization;
  if (!header) return ctx;
  const [scheme, token] = header.split(' ');
  let payload;
  try {
    if (scheme !== 'Bearer' || !token) throw new Error('formato');
    payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (e) {
    await logGraphql(ctx, { operation: 'AUTH', outcome: 'DENIED', name: 'jwt', description: `JWT rechazado: ${e.name === 'TokenExpiredError' ? 'expirado' : 'inválido'}` });
    throw err('UNAUTHENTICATED', 'Token inválido o expirado', 401);
  }
  const { rows } = await pool.query('SELECT id, role, status, token_version FROM tb_users WHERE id = $1', [Number(payload.sub)]);
  const u = rows[0];
  if (!u || !u.status || u.role !== payload.role || u.token_version !== payload.tv) {
    await logGraphql(ctx, { operation: 'AUTH', outcome: 'DENIED', name: 'jwt', description: 'Cuenta inactiva o permisos cambiados' });
    throw err('UNAUTHENTICATED', 'La cuenta no está activa o sus permisos cambiaron; inicia sesión de nuevo', 401);
  }
  ctx.actor = { id: u.id, role: u.role };
  return ctx;
}

const SENSITIVE = ['password', 'password_hash', 'token'];
function clean(o) {
  if (!o) return null;
  const c = JSON.parse(JSON.stringify(o));
  SENSITIVE.forEach((k) => delete c[k]);
  if (c._id) { c.id = String(c._id); delete c._id; }
  return c;
}

/** Evento en col_logs con el mismo formato que usa la API REST (engine = graphql). Nunca lanza. */
export async function logGraphql(ctx, e) {
  try {
    await db.collection('col_logs').insertOne({
      event_id: `evt-${randomUUID()}`,
      request_id: ctx.requestId,
      job_id: null,
      occurred_at: new Date(),
      engine: 'graphql',
      source: 'graphql',
      collection: e.collection ?? 'col_products_reviews',
      record_id: e.recordId != null ? String(e.recordId) : null,
      operation: e.operation,
      method: 'POST',
      endpoint: `/graphql · ${e.kind ?? (['CREATE', 'UPDATE', 'DELETE'].includes(e.operation) ? 'mutation' : 'query')} ${e.name}`,
      actor_id: ctx.actor?.id ?? null,
      actor_role: ctx.actor?.role ?? 'not_registered',
      ip: ctx.ip,
      before: clean(e.before),
      after: clean(e.after),
      outcome: e.outcome ?? 'SUCCESS',
      http_status: 200,
      description: String(e.description).slice(0, 2000),
      duration_ms: Date.now() - ctx.startedAt,
    });
  } catch (x) {
    console.error(`[graphql] no se pudo registrar en col_logs (${ctx.requestId}):`, x.message);
  }
}

/** Exige uno de los roles; si no, registra DENIED y lanza FORBIDDEN / UNAUTHENTICATED. */
export async function requireRole(ctx, roles, name) {
  if (roles.includes(ctx.actor.role)) return;
  const anonymous = ctx.actor.role === 'not_registered';
  await logGraphql(ctx, { operation: 'AUTH', outcome: 'DENIED', name, description: `${name} denegado al rol ${ctx.actor.role}; requiere ${roles.join(' o ')}` });
  throw err(anonymous ? 'UNAUTHENTICATED' : 'FORBIDDEN', anonymous ? 'Debes iniciar sesión' : `Rol requerido: ${roles.join(' o ')}`);
}
