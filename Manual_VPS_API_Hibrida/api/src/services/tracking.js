// Lógica compartida de seguimiento (MongoDB) ligada a los envíos de PostgreSQL.
import { col } from '../db/mongo.js';
import { logMongo } from './mongoAudit.js';

// Estado del seguimiento (MongoDB, Unidad 2) <-> estado del envío (PostgreSQL)
export const TRACKING_TO_SQL = {
  preparando: 'Pending',
  en_transito: 'InTransit',
  entregado: 'Delivered',
  devuelto: 'Returned',
  cancelado: 'Failed',
};

// Estado del envío en PostgreSQL -> estado del seguimiento
export const SQL_TO_TRACKING = {
  Pending: 'preparando', LabelCreated: 'preparando', Shipped: 'en_transito', InTransit: 'en_transito',
  Delivered: 'entregado', Returned: 'devuelto', Failed: 'cancelado',
};

// Transiciones válidas del seguimiento
export const TRACKING_TRANSITIONS = {
  preparando: ['preparando', 'en_transito', 'cancelado'],
  en_transito: ['en_transito', 'entregado', 'devuelto'],
  entregado: ['devuelto'],
  devuelto: [],
  cancelado: [],
};

/** Documento inicial de seguimiento para un envío (tb_shipments) recién creado. */
export function newTrackingDoc({ orderId, sellerOrderId, shipmentId, buyerId, sellerId, ctx, description, status = 'preparando' }) {
  const now = new Date();
  return {
    order_id: orderId,
    seller_order_id: sellerOrderId,
    shipment_id: shipmentId,
    user_id: buyerId,
    seller_id: sellerId,
    status,
    events: [{
      timestamp: now, status, location: status === 'preparando' ? 'Almacén del vendedor' : 'Sistema',
      description: description ?? 'Pedido registrado; el vendedor está preparando el envío',
      ...(ctx.actor?.id ? { by: ctx.actor.id } : {}), role: ctx.actor?.role ?? 'technical',
      ...(ctx.requestId ? { request_id: ctx.requestId } : {}),
    }],
    ...(ctx.requestId ? { request_id: ctx.requestId } : {}),
    created_at: now,
    updated_at: now,
  };
}

/**
 * Crea (si falta) el seguimiento de cada envío. Es IDEMPOTENTE: usa upsert por
 * (order_id, shipment_id), así que reintentar nunca duplica seguimientos.
 * Devuelve cuántos documentos creó.
 */
export async function ensureTrackingDocs(ctx, shipments, description) {
  let created = 0;
  for (const s of shipments) {
    const doc = newTrackingDoc({ ...s, ctx, description });
    const r = await col.tracking().updateOne(
      { order_id: s.orderId, shipment_id: s.shipmentId },
      { $setOnInsert: doc },
      { upsert: true },
    );
    if (r.upsertedId) {
      created += 1;
      await logMongo(ctx, { collection: 'col_shipment_tracking', operation: 'CREATE', recordId: r.upsertedId,
        after: { order_id: s.orderId, shipment_id: s.shipmentId, status: doc.status },
        description: `Seguimiento creado para el pedido ${s.orderId}, envío ${s.shipmentId}` });
    }
  }
  return created;
}

/**
 * Agrega un evento a todos los seguimientos de un pedido (o de ciertos envíos)
 * que admitan la transición al estado indicado. Devuelve cuántos actualizó.
 */
export async function pushTrackingStatus(ctx, { orderId, shipmentIds, status, description, location }) {
  const allowedFrom = Object.entries(TRACKING_TRANSITIONS).filter(([, to]) => to.includes(status)).map(([from]) => from);
  const filter = { order_id: orderId, status: { $in: allowedFrom }, quarantine: { $exists: false } };
  if (shipmentIds) filter.shipment_id = { $in: shipmentIds };
  const now = new Date();
  const event = { timestamp: now, status, description, ...(location ? { location } : {}),
    ...(ctx.actor?.id ? { by: ctx.actor.id } : {}), role: ctx.actor?.role ?? 'technical', ...(ctx.requestId ? { request_id: ctx.requestId } : {}) };
  const r = await col.tracking().updateMany(filter, { $set: { status, updated_at: now }, $push: { events: event } });
  if (r.modifiedCount) {
    await logMongo(ctx, { collection: 'col_shipment_tracking', operation: 'UPDATE', recordId: `order:${orderId}`,
      after: { status, seguimientos: r.modifiedCount }, description: `Pedido ${orderId}: ${r.modifiedCount} seguimiento(s) pasan a ${status}` });
  }
  return r.modifiedCount;
}
