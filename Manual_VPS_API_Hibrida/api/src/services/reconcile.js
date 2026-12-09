// Reconciliación PostgreSQL <-> MongoDB
//  · Seguimientos pendientes: envíos de tb_shipments sin documento en col_shipment_tracking
//    (quedan así si MongoDB falló al crear un pedido). Se crean con upsert idempotente.
//  · Huérfanos: documentos cuyo user_id / product_id / order_id no existe en PostgreSQL.
//    No se borran: se marcan con "quarantine" y la API deja de mostrarlos.
//  · Reseñas duplicadas (mismo usuario y producto): se conserva la más reciente y las
//    demás pasan a "hidden" con nota de moderación.
import { query } from '../db/pg.js';
import { col, isMongoUnavailable } from '../db/mongo.js';
import { ensureTrackingDocs, SQL_TO_TRACKING } from './tracking.js';
import { logMongo, flushPendingMongoLogs } from './mongoAudit.js';
import { logEvent } from './audit.js';

const SYSTEM_CTX = { actor: { id: null, role: 'technical' }, source: 'reconciliation', method: 'JOB', endpoint: 'reconciliador' };

/** Crea los seguimientos que faltan. Devuelve { revisados, creados }. */
// graceMinutes: no toca envíos muy recientes, cuya petición podría seguir en curso
export async function reconcilePendingTracking(limitDays = 30, graceMinutes = 5) {
  const { rows } = await query(
    `SELECT s.id AS shipment_id, s.shipment_status, so.id AS seller_order_id, so.seller_id, o.id AS order_id, o.user_id,
            (SELECT l.request_id FROM tb_logs l WHERE l.table_name = 'tbb_orders' AND l.record_id = o.id::text
               AND l.operation = 'CREATE' AND l.request_id IS NOT NULL ORDER BY l.id LIMIT 1) AS request_id
       FROM tb_shipments s JOIN tb_seller_orders so ON so.id = s.seller_order_id JOIN tbb_orders o ON o.id = so.order_id
      WHERE o.status_string NOT IN ('Canceled') AND s.creation_date > now() - make_interval(days => $1)
        AND s.creation_date < now() - make_interval(mins => $2)`, [limitDays, graceMinutes]);
  if (!rows.length) return { revisados: 0, creados: 0 };
  const existing = await col.tracking().find({ shipment_id: { $in: rows.map((r) => r.shipment_id) } }, { projection: { order_id: 1, shipment_id: 1 } }).toArray();
  const have = new Set(existing.map((d) => `${d.order_id}:${d.shipment_id}`));
  const missing = rows.filter((r) => !have.has(`${r.order_id}:${r.shipment_id}`));
  let creados = 0;
  for (const r of missing) {
    // Se usa el MISMO request_id con el que se creó el pedido: así la correlación queda completa
    const ctx = { ...SYSTEM_CTX, requestId: r.request_id ?? `reconcile-${Date.now()}` };
    const status = SQL_TO_TRACKING[r.shipment_status] ?? 'preparando';
    const n = await ensureTrackingDocs(ctx, [{ orderId: r.order_id, sellerOrderId: r.seller_order_id, shipmentId: r.shipment_id, buyerId: r.user_id, sellerId: r.seller_id, status }],
      `Seguimiento creado por la reconciliación con el estado actual del envío en PostgreSQL (${r.shipment_status})`);
    if (n) {
      creados += n;
      await logEvent(ctx, { operation: 'CREATE', outcome: 'SUCCESS', resource: 'col_shipment_tracking', recordId: `order:${r.order_id}`, source: 'api',
        description: `Reconciliación: seguimiento pendiente creado para pedido ${r.order_id}, envío ${r.shipment_id}` });
    }
  }
  return { revisados: rows.length, creados };
}

/**
 * Seguimientos cuyo estado no coincide con el envío en PostgreSQL (tb_shipments).
 * Con apply=true agrega un evento de CORRECCIÓN (no borra el historial).
 */
export async function syncTrackingStatus({ apply = false } = {}) {
  const docs = await col.tracking().find({ shipment_id: { $type: 'int' }, quarantine: { $exists: false } },
    { projection: { order_id: 1, shipment_id: 1, status: 1 } }).toArray();
  if (!docs.length) return { revisados: 0, diferencias: [] };
  const { rows } = await query('SELECT id, shipment_status FROM tb_shipments WHERE id = ANY($1)', [docs.map((d) => d.shipment_id)]);
  const sql = new Map(rows.map((r) => [r.id, r.shipment_status]));
  const diferencias = docs
    .filter((d) => sql.has(d.shipment_id) && SQL_TO_TRACKING[sql.get(d.shipment_id)] !== d.status)
    .map((d) => ({ id: String(d._id), pedido: d.order_id, envio: d.shipment_id, mongo: d.status, sql: sql.get(d.shipment_id), corregir_a: SQL_TO_TRACKING[sql.get(d.shipment_id)] }));
  if (apply) {
    const ctx = { ...SYSTEM_CTX, requestId: `reconcile-${Date.now()}` };
    for (const d of diferencias) {
      const doc = docs.find((x) => String(x._id) === d.id);
      const now = new Date();
      await col.tracking().updateOne({ _id: doc._id }, {
        $set: { status: d.corregir_a, updated_at: now },
        $push: { events: { timestamp: now, status: d.corregir_a, role: 'technical', correction: true, request_id: ctx.requestId,
          description: `Corrección por reconciliación: el envío ${d.envio} está ${d.sql} en PostgreSQL` } },
      });
      await logMongo(ctx, { collection: 'col_shipment_tracking', operation: 'UPDATE', recordId: d.id, before: { status: d.mongo }, after: { status: d.corregir_a },
        description: `Reconciliación: seguimiento del pedido ${d.pedido} corregido de ${d.mongo} a ${d.corregir_a} (SQL: ${d.sql})` });
    }
  }
  return { revisados: docs.length, diferencias };
}

/** Tarea periódica: reenvía bitácora pendiente y crea seguimientos faltantes. Nunca lanza. */
export async function reconcileTick() {
  try {
    await flushPendingMongoLogs();
    const r = await reconcilePendingTracking();
    if (r.creados) console.log(`[reconciliación] ${r.creados} seguimiento(s) pendientes creados`);
  } catch (err) {
    isMongoUnavailable(err); // si el cliente quedó cerrado, intenta reconectar
    if (process.env.DEBUG_RECONCILE) console.warn('[reconciliación] pendiente:', err.message);
  }
}

async function existingIds(table, ids) {
  if (!ids.length) return new Set();
  const { rows } = await query(`SELECT id FROM ${table} WHERE id = ANY($1)`, [ids]);
  return new Set(rows.map((r) => r.id));
}

/**
 * Busca huérfanos y duplicados. Con apply=true los marca (quarantine / hidden).
 * Devuelve un informe detallado.
 */
export async function auditOrphans({ apply = false } = {}) {
  const report = { aplicado: apply, fecha: new Date().toISOString(), colecciones: {} };
  const ctx = { ...SYSTEM_CTX, requestId: `reconcile-${Date.now()}` };

  const checks = [
    { name: 'col_users_adress', c: col.addresses(), refs: [['user_id', 'tb_users']] },
    { name: 'col_products_reviews', c: col.reviews(), refs: [['user_id', 'tb_users'], ['product_id', 'tb_products']] },
    { name: 'col_shipment_tracking', c: col.tracking(), refs: [['order_id', 'tbb_orders'], ['user_id', 'tb_users']] },
  ];
  for (const { name, c, refs } of checks) {
    const docs = await c.find({ quarantine: { $exists: false } }).toArray();
    const valid = {};
    for (const [field, table] of refs) valid[field] = await existingIds(table, [...new Set(docs.map((d) => d[field]).filter((v) => Number.isInteger(v)))]);
    const orphans = [];
    for (const d of docs) {
      const bad = refs.filter(([field]) => !valid[field].has(d[field]))
        .map(([field, table]) => (d[field] === undefined ? `sin ${field}` : `${field}=${d[field]} no existe en ${table}`));
      if (bad.length) orphans.push({ id: String(d._id), motivo: bad.join('; ') });
    }
    if (apply) {
      for (const o of orphans) {
        await c.updateOne({ _id: docs.find((d) => String(d._id) === o.id)._id },
          { $set: { quarantine: { reason: o.motivo, at: new Date(), by: 'reconciliation' } } });
        await logMongo(ctx, { collection: name, operation: 'UPDATE', recordId: o.id, after: { quarantine: o.motivo }, description: `Documento huérfano en cuarentena: ${o.motivo}` });
      }
    }
    report.colecciones[name] = { revisados: docs.length, huerfanos: orphans.length, detalle: orphans };
  }

  // Reseñas PUBLICADAS duplicadas por usuario y producto (las ocultas o borradas no cuentan)
  const dups = await col.reviews().aggregate([
    { $match: { quarantine: { $exists: false }, status: 'published' } },
    { $sort: { created_at: -1, _id: -1 } },
    { $group: { _id: { p: '$product_id', u: '$user_id' }, ids: { $push: '$_id' }, n: { $sum: 1 } } },
    { $match: { n: { $gt: 1 } } },
  ]).toArray();
  const hidden = [];
  for (const d of dups) {
    const [, ...older] = d.ids; // se conserva la más reciente
    for (const _id of older) {
      hidden.push({ id: String(_id), producto: d._id.p, usuario: d._id.u });
      if (apply) {
        await col.reviews().updateOne({ _id }, { $set: { status: 'hidden', updated_at: new Date(),
          moderation: { role: 'technical', note: 'Reseña duplicada del mismo usuario y producto; se conserva la más reciente', at: new Date() } } });
        await logMongo(ctx, { collection: 'col_products_reviews', operation: 'UPDATE', recordId: _id, after: { status: 'hidden' }, description: 'Reseña duplicada ocultada por la reconciliación' });
      }
    }
  }
  report.resenas_duplicadas = { grupos: dups.length, ocultadas: hidden };
  report.seguimientos_pendientes = apply ? await reconcilePendingTracking(3650, 0) : 'se revisan al aplicar';
  report.estados_distintos_sql = await syncTrackingStatus({ apply });
  return report;
}
