import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pg.js';
import { col, isMongoUnavailable } from '../db/mongo.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { notFound, unprocessable } from '../utils/httpError.js';
import { config } from '../config.js';

/**
 * Bitácoras (solo lectura). Acceso: superadmin, admin (auditoría del profesor) y support.
 * support ve los eventos pero SIN before/after (datos de negocio), solo quién, qué y cuándo.
 * Cada consulta a la bitácora queda registrada a su vez en tb_logs por el middleware apiAudit
 * (operation READ, resource "logs"), así se sabe quién revisó la auditoría.
 */
export const logsRouter = Router();
const AUDITORS = ['superadmin', 'admin', 'support'];
logsRouter.use(requireRole(...AUDITORS));

const ROLES = ['superadmin', 'admin', 'seller', 'buyer', 'support', 'common', 'not_registered', 'technical'];
const OPERATIONS = ['CREATE', 'READ', 'UPDATE', 'DELETE', 'AUTH', 'SIMULATION', 'OTHER'];
const OUTCOMES = ['SUCCESS', 'DENIED', 'ERROR', 'PENDING'];

const filtersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(config.pagination.maxLimit).default(config.pagination.defaultLimit),
  actor_id: z.coerce.number().int().positive().optional(),
  role: z.enum(ROLES).optional(),
  operation: z.enum(OPERATIONS).optional(),
  outcome: z.enum(OUTCOMES).optional(),
  resource: z.string().trim().min(1).max(100).optional(), // tabla SQL o colección Mongo
  request_id: z.string().trim().min(1).max(64).optional(),
  job_id: z.string().trim().min(1).max(64).optional(),
  source: z.enum(['trigger', 'api', 'graphql', 'simulation', 'migration', 'reconciliation']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
}).strict().refine((f) => !f.from || !f.to || f.from <= f.to, { message: 'from debe ser anterior o igual a to', path: ['from'] });

const canSeeData = (req) => req.user.role !== 'support';

function describeAccess(req, what, f) {
  const used = Object.entries(f).filter(([k, v]) => v !== undefined && !['page', 'limit'].includes(k))
    .map(([k, v]) => `${k}=${v instanceof Date ? v.toISOString() : v}`);
  req.ctx.auditResource = 'logs';
  req.ctx.auditDescription = `Consulta de bitácora ${what} por ${req.user.role} ${req.user.id}${used.length ? ` (${used.join(', ')})` : ''}`;
}

// ---------------------------------------------------------------- SQL
function sqlWhere(f) {
  const where = []; const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
  if (f.actor_id) add('actor_id = ?', f.actor_id);
  if (f.role) add('actor_role = ?', f.role);
  if (f.operation) add('operation = ?', f.operation);
  if (f.outcome) add('outcome = ?', f.outcome);
  if (f.resource) add('table_name = ?', f.resource);
  if (f.request_id) add('request_id = ?', f.request_id);
  if (f.job_id) add('job_id = ?', f.job_id);
  if (f.source) add('source = ?', f.source);
  if (f.from) add('occurred_at >= ?', f.from);
  if (f.to) add('occurred_at <= ?', f.to);
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

function fromSql(r, withData) {
  return {
    engine: 'postgresql', id: String(r.id), event_id: r.event_id, request_id: r.request_id, job_id: r.job_id,
    occurred_at: r.occurred_at, source: r.source, origin_engine: r.engine, resource: r.table_name, record_id: r.record_id,
    operation: r.operation, outcome: r.outcome, http_status: r.http_status, method: r.method, endpoint: r.endpoint,
    actor_id: r.actor_id, actor_role: r.actor_role, db_user: r.db_user, ip: r.ip, duration_ms: r.duration_ms,
    description: r.description,
    ...(withData ? { before: r.before_data, after: r.after_data } : {}),
  };
}

async function sqlLogs(f, { offset, limit, order = 'DESC' }, withData) {
  const w = sqlWhere(f);
  const [{ rows }, { rows: c }] = await Promise.all([
    query(`SELECT * FROM tb_logs ${w.sql} ORDER BY occurred_at ${order}, id ${order} LIMIT ${limit} OFFSET ${offset}`, w.params),
    query(`SELECT count(*)::int AS total FROM tb_logs ${w.sql}`, w.params),
  ]);
  return { items: rows.map((r) => fromSql(r, withData)), total: c[0].total };
}

// ---------------------------------------------------------------- MongoDB
function mongoFilter(f) {
  const q = {};
  if (f.actor_id) q.actor_id = f.actor_id;
  if (f.role) q.actor_role = f.role;
  if (f.operation) q.operation = f.operation;
  if (f.outcome) q.outcome = f.outcome;
  if (f.resource) q.collection = f.resource;
  if (f.request_id) q.request_id = f.request_id;
  if (f.job_id) q.job_id = f.job_id;
  if (f.source) q.source = f.source;
  if (f.from || f.to) q.occurred_at = { ...(f.from ? { $gte: f.from } : {}), ...(f.to ? { $lte: f.to } : {}) };
  return q;
}

/** Normaliza un documento de col_logs; los de la Unidad 2 (formato en español) se marcan legacy. */
function fromMongo(d, withData) {
  if (d.event_id === undefined && d.fecha_hora !== undefined) {
    return {
      engine: 'mongodb', format: 'legacy_u2', id: String(d._id), occurred_at: d.fecha_hora, operation: d.operacion,
      resource: d.coleccion, record_id: d.documento != null ? String(d.documento) : null, actor_name: d.usuario,
      actor_role: d.rol, ip: d.ip, outcome: d.estado, description: d.descripcion,
    };
  }
  return {
    engine: 'mongodb', id: String(d._id), event_id: d.event_id, request_id: d.request_id, job_id: d.job_id,
    occurred_at: d.occurred_at, source: d.source, origin_engine: d.engine, resource: d.collection, record_id: d.record_id,
    operation: d.operation, outcome: d.outcome, http_status: d.http_status, method: d.method, endpoint: d.endpoint,
    actor_id: d.actor_id, actor_role: d.actor_role, ip: d.ip, duration_ms: d.duration_ms, description: d.description,
    ...(withData ? { before: d.before, after: d.after } : {}),
  };
}

async function mongoLogs(f, { offset, limit, order = -1 }, withData) {
  const q = mongoFilter(f);
  const [docs, total] = await Promise.all([
    col.logs().find(q).sort({ occurred_at: order, _id: order }).skip(offset).limit(limit).toArray(),
    col.logs().countDocuments(q),
  ]);
  return { items: docs.map((d) => fromMongo(d, withData)), total };
}

// ---------------------------------------------------------------- rutas

// GET /logs/sql  — tb_logs (PostgreSQL)
logsRouter.get('/sql', async (req, res) => {
  const f = validate(filtersSchema, req.query);
  describeAccess(req, 'SQL', f);
  const r = await sqlLogs(f, { offset: (f.page - 1) * f.limit, limit: f.limit }, canSeeData(req));
  res.json({ data: r.items, meta: { page: f.page, limit: f.limit, total: r.total, total_pages: Math.ceil(r.total / f.limit) } });
});

// GET /logs/nosql — col_logs (MongoDB)
logsRouter.get('/nosql', async (req, res) => {
  const f = validate(filtersSchema, req.query);
  describeAccess(req, 'NoSQL', f);
  const r = await mongoLogs(f, { offset: (f.page - 1) * f.limit, limit: f.limit }, canSeeData(req));
  res.json({ data: r.items, meta: { page: f.page, limit: f.limit, total: r.total, total_pages: Math.ceil(r.total / f.limit) } });
});

// GET /logs — vista unificada de ambos motores, ordenada por fecha.
// Si MongoDB no responde se devuelven solo los eventos SQL con status "partial".
logsRouter.get('/', async (req, res) => {
  const f = validate(filtersSchema, req.query);
  describeAccess(req, 'híbrida', f);
  if (f.page * f.limit > 5000) throw unprocessable('En la vista unificada solo se pueden recorrer los primeros 5000 eventos; usa filtros o /logs/sql y /logs/nosql', [{ field: 'page', message: 'page × limit ≤ 5000' }]);
  const window = { offset: 0, limit: f.page * f.limit }; // los primeros N de cada motor bastan para la página N
  const withData = canSeeData(req);
  const [s, m] = await Promise.allSettled([sqlLogs(f, window, withData), mongoLogs(f, window, withData)]);
  if (s.status === 'rejected') throw s.reason;
  if (m.status === 'rejected' && !isMongoUnavailable(m.reason)) throw m.reason;

  const mongoOk = m.status === 'fulfilled';
  const merged = [...s.value.items, ...(mongoOk ? m.value.items : [])]
    .sort((a, b) => new Date(b.occurred_at ?? 0) - new Date(a.occurred_at ?? 0));
  const total = s.value.total + (mongoOk ? m.value.total : 0);
  res.json({
    status: mongoOk ? 'complete' : 'partial',
    sources: {
      postgresql: { status: 'ok', total: s.value.total },
      mongodb: mongoOk ? { status: 'ok', total: m.value.total } : { status: 'unavailable', total: null },
    },
    data: merged.slice((f.page - 1) * f.limit, f.page * f.limit),
    meta: { page: f.page, limit: f.limit, total, total_pages: Math.ceil(total / f.limit) },
  });
});

// GET /logs/requests/:requestId — reconstruye TODO lo que pasó en una solicitud:
// el evento de la API, los cambios de los triggers SQL y los eventos de MongoDB.
logsRouter.get('/requests/:requestId', async (req, res) => {
  const { requestId } = validate(z.object({ requestId: z.string().trim().min(1).max(64) }), req.params);
  describeAccess(req, 'por solicitud', { request_id: requestId });
  const withData = canSeeData(req);
  const f = { request_id: requestId };
  const [s, m] = await Promise.allSettled([
    sqlLogs(f, { offset: 0, limit: 500, order: 'ASC' }, withData),
    mongoLogs(f, { offset: 0, limit: 500, order: 1 }, withData),
  ]);
  if (s.status === 'rejected') throw s.reason;
  if (m.status === 'rejected' && !isMongoUnavailable(m.reason)) throw m.reason;
  const mongoOk = m.status === 'fulfilled';
  const timeline = [...s.value.items, ...(mongoOk ? m.value.items : [])]
    .sort((a, b) => new Date(a.occurred_at) - new Date(b.occurred_at));
  if (!timeline.length) throw notFound(`No hay eventos con request_id ${requestId}`);

  const count = (arr, key) => arr.reduce((acc, e) => { acc[e[key]] = (acc[e[key]] || 0) + 1; return acc; }, {});
  res.json({
    request_id: requestId,
    status: mongoOk ? 'complete' : 'partial',
    summary: {
      events: timeline.length,
      by_engine: count(timeline, 'engine'),
      by_resource: count(timeline, 'resource'),
      actor: timeline.find((e) => e.actor_role)?.actor_role ?? null,
      actor_id: timeline.find((e) => e.actor_id != null)?.actor_id ?? null,
      first_at: timeline[0].occurred_at,
      last_at: timeline[timeline.length - 1].occurred_at,
    },
    sources: { postgresql: 'ok', mongodb: mongoOk ? 'ok' : 'unavailable' },
    timeline,
  });
});

// GET /logs/statistics — totales por resultado, rol, operación y día (ambos motores)
const statsSchema = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() }).strict();
logsRouter.get('/statistics', async (req, res) => {
  const f = validate(statsSchema, req.query);
  describeAccess(req, 'estadísticas', f);
  const to = f.to ?? new Date();
  const from = f.from ?? new Date(to.getTime() - 30 * 24 * 3600 * 1000); // por defecto, últimos 30 días

  const group = (col2) => query(
    `SELECT coalesce(${col2}::text,'(sin dato)') AS key, count(*)::int AS total FROM tb_logs
      WHERE occurred_at BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC`, [from, to]).then((r) => r.rows);
  const [byOutcome, byRole, byOperation, bySource, byTable, byDay, all] = await Promise.all([
    group('outcome'), group('actor_role'), group('operation'), group('source'),
    query(`SELECT table_name AS key, count(*)::int AS total FROM tb_logs WHERE occurred_at BETWEEN $1 AND $2
           GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, [from, to]).then((r) => r.rows),
    query(`SELECT to_char(date_trunc('day', occurred_at),'YYYY-MM-DD') AS key, count(*)::int AS total,
                  count(*) FILTER (WHERE outcome='DENIED')::int AS denied, count(*) FILTER (WHERE outcome='ERROR')::int AS errors
             FROM tb_logs WHERE occurred_at BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 1`, [from, to]).then((r) => r.rows),
    query('SELECT count(*)::int AS total FROM tb_logs WHERE occurred_at BETWEEN $1 AND $2', [from, to]).then((r) => r.rows[0].total),
  ]);
  const sql = { total: all, by_outcome: byOutcome, by_role: byRole, by_operation: byOperation, by_source: bySource, top_tables: byTable, by_day: byDay };

  let mongo;
  try {
    const facet = (field) => [{ $group: { _id: `$${field}`, total: { $sum: 1 } } }, { $sort: { total: -1 } }, { $project: { _id: 0, key: { $ifNull: ['$_id', '(sin dato)'] }, total: 1 } }];
    const [r] = await col.logs().aggregate([
      { $match: { occurred_at: { $gte: from, $lte: to } } },
      { $facet: {
        total: [{ $count: 'n' }], by_outcome: facet('outcome'), by_role: facet('actor_role'),
        by_operation: facet('operation'), by_engine: facet('engine'), top_collections: [...facet('collection'), { $limit: 10 }],
      } },
    ]).toArray();
    mongo = { status: 'ok', total: r.total[0]?.n ?? 0, by_outcome: r.by_outcome, by_role: r.by_role,
      by_operation: r.by_operation, by_engine: r.by_engine, top_collections: r.top_collections };
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    mongo = { status: 'unavailable' };
  }

  res.json({ range: { from, to }, status: mongo.status === 'ok' ? 'complete' : 'partial', postgresql: sql, mongodb: mongo });
});
