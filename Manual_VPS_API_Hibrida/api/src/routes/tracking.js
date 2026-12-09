// col_shipment_tracking · /orders/{oid}/tracking
import { Router } from 'express';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { col, toObjectId, toApi, notQuarantined } from '../db/mongo.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { notFound, forbidden, conflict, unprocessable, HttpError } from '../utils/httpError.js';
import { getOrderAccess, isAdmin } from '../utils/access.js';
import { logMongo, diff } from '../services/mongoAudit.js';
import { TRACKING_TO_SQL, TRACKING_TRANSITIONS, newTrackingDoc } from '../services/tracking.js';

export const trackingRouter = Router({ mergeParams: true });
const COLLECTION = 'col_shipment_tracking';
const oidParam = z.object({ oid: z.coerce.number().int().positive() });

async function resolveOrder(req) {
  const { oid } = validate(oidParam, req.params);
  const access = await getOrderAccess({ query }, req.user, oid);
  req.ctx.auditResource = COLLECTION;
  return { oid, ...access };
}

/** Filtro según quién consulta: un vendedor solo ve los seguimientos de sus sub-pedidos. */
function scopeFilter(oid, access) {
  const f = { order_id: oid, ...notQuarantined };
  if (access.scope === 'seller') f.seller_order_id = { $in: access.sellerOrderIds };
  return f;
}

/** Puede escribir: admin/superadmin/support o el vendedor dueño del sub-pedido. */
function canWrite(user, access, sellerOrderId) {
  if (['admin', 'superadmin', 'support'].includes(user.role)) return true;
  return access.scope === 'seller' && access.sellerOrderIds.includes(sellerOrderId);
}

// ---------------------------------------------------------------------
trackingRouter.get('/', requireAuth, async (req, res) => {
  const { oid, ...access } = await resolveOrder(req);
  const docs = await col.tracking().find(scopeFilter(oid, access)).sort({ shipment_id: 1, _id: 1 }).toArray();
  // historial ordenado cronológicamente
  docs.forEach((d) => d.events?.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)));
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'READ', description: `Seguimiento del pedido ${oid}: ${docs.length} envío(s)` });
  res.json({ order_id: oid, data: docs.map(toApi) });
});

trackingRouter.get('/:id', requireAuth, async (req, res) => {
  const { oid, ...access } = await resolveOrder(req);
  const _id = toObjectId(req.params.id);
  const doc = await col.tracking().findOne({ _id, ...scopeFilter(oid, access) });
  if (!doc) throw notFound('Seguimiento no encontrado');
  doc.events?.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  req.ctx.auditRecordId = String(_id);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'READ', recordId: _id, description: `Consulta del seguimiento ${_id}` });
  res.json(toApi(doc));
});

// ---------------------------------------------------------------------
// POST · crea el seguimiento de un envío existente en tb_shipments
// ---------------------------------------------------------------------
const createSchema = z.object({
  shipment_id: z.number().int().positive(),
  carrier: z.string().trim().min(2).max(100).optional(),
  tracking_number: z.string().trim().min(4).max(150).optional(),
  estimated_delivery: z.string().datetime({ offset: true }).optional(),
  description: z.string().trim().min(3).max(500).optional(),
}).strict();

trackingRouter.post('/', requireAuth, async (req, res) => {
  const { oid, order, ...access } = await resolveOrder(req);
  const data = validate(createSchema, req.body);
  const { rows } = await query(
    `SELECT s.id, s.seller_order_id, so.seller_id FROM tb_shipments s
       JOIN tb_seller_orders so ON so.id = s.seller_order_id WHERE s.id = $1 AND so.order_id = $2`,
    [data.shipment_id, oid]);
  if (!rows[0]) throw unprocessable('El envío no existe o no pertenece a este pedido', [{ field: 'shipment_id', message: 'Envío inválido' }]);
  if (!canWrite(req.user, access, rows[0].seller_order_id)) throw forbidden('Solo el vendedor del envío, soporte o un administrador puede crear su seguimiento');
  if (['Canceled', 'Devolved'].includes(order.status_string)) throw conflict(`El pedido está ${order.status_string}; no se puede crear seguimiento`);
  const exists = await col.tracking().findOne({ order_id: oid, shipment_id: data.shipment_id });
  if (exists) throw conflict('Ese envío ya tiene seguimiento; agrega eventos con PATCH', [{ field: 'id', message: String(exists._id) }]);
  const doc = newTrackingDoc({ orderId: oid, sellerOrderId: rows[0].seller_order_id, shipmentId: data.shipment_id,
    buyerId: order.user_id, sellerId: rows[0].seller_id, ctx: req.ctx, description: data.description });
  if (data.carrier) doc.carrier = data.carrier;
  if (data.tracking_number) doc.tracking_number = data.tracking_number;
  if (data.estimated_delivery) doc.estimated_delivery = new Date(data.estimated_delivery);
  const { insertedId } = await col.tracking().insertOne(doc);
  req.ctx.auditRecordId = String(insertedId);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'CREATE', recordId: insertedId, after: doc, description: `Seguimiento creado: pedido ${oid}, envío ${data.shipment_id}` });
  res.status(201).json(toApi({ _id: insertedId, ...doc }));
});

// ---------------------------------------------------------------------
// PATCH · agrega un evento (nunca borra los anteriores) y sincroniza tb_shipments
// ---------------------------------------------------------------------
const patchSchema = z.object({
  status: z.enum(['preparando', 'en_transito', 'entregado', 'devuelto', 'cancelado']).optional(),
  description: z.string().trim().min(3).max(500),
  location: z.string().trim().max(150).optional(),
  timestamp: z.string().datetime({ offset: true }).optional(),
  carrier: z.string().trim().min(2).max(100).optional(),
  tracking_number: z.string().trim().min(4).max(150).optional(),
  correction: z.boolean().optional(),
}).strict();

trackingRouter.patch('/:id', requireAuth, async (req, res) => {
  const { oid, ...access } = await resolveOrder(req);
  const _id = toObjectId(req.params.id);
  const data = validate(patchSchema, req.body);
  const before = await col.tracking().findOne({ _id, ...scopeFilter(oid, access) });
  if (!before) throw notFound('Seguimiento no encontrado');
  if (!canWrite(req.user, access, before.seller_order_id)) throw forbidden('Solo el vendedor del envío, soporte o un administrador puede actualizar el seguimiento');
  if (data.correction && !isAdmin(req.user)) throw forbidden('Solo un administrador puede registrar una corrección');

  const newStatus = data.status ?? before.status;
  if (!data.correction && !TRACKING_TRANSITIONS[before.status]?.includes(newStatus)) {
    throw conflict(`Transición no permitida: ${before.status} → ${newStatus}`, [{ field: 'status', message: `Desde ${before.status} se permite: ${TRACKING_TRANSITIONS[before.status].join(', ') || 'ninguna'}` }]);
  }
  // Cronología: el evento no puede ser anterior al último ni estar en el futuro
  const ts = data.timestamp ? new Date(data.timestamp) : new Date();
  const last = before.events?.reduce((m, e) => (new Date(e.timestamp) > m ? new Date(e.timestamp) : m), new Date(0)) ?? new Date(0);
  if (ts < last) throw unprocessable('El evento no puede ser anterior al último registrado', [{ field: 'timestamp', message: `Último evento: ${last.toISOString()}` }]);
  if (ts.getTime() > Date.now() + 5 * 60 * 1000) throw unprocessable('El evento no puede estar en el futuro', [{ field: 'timestamp', message: 'Fecha futura' }]);

  const event = { timestamp: ts, status: newStatus, description: data.description, ...(data.location ? { location: data.location } : {}),
    by: req.user.id, role: req.user.role, request_id: req.ctx.requestId, ...(data.correction ? { correction: true } : {}) };
  const set = { status: newStatus, updated_at: new Date(), ...(data.carrier ? { carrier: data.carrier } : {}), ...(data.tracking_number ? { tracking_number: data.tracking_number } : {}) };

  // Escritura híbrida: PostgreSQL (tb_shipments) en transacción; MongoDB dentro de ella.
  // Si MongoDB falla, la transacción SQL se revierte: no queda un estado a medias.
  const after = await withAuditTx(req.ctx, async (db) => {
    if (before.shipment_id) {
      const sqlStatus = TRACKING_TO_SQL[newStatus];
      await db.query(
        `UPDATE tb_shipments SET shipment_status = $1::varchar,
            carrier = COALESCE($2, carrier), tracking_number = COALESCE($3, tracking_number),
            shipped_at = CASE WHEN $1::varchar = 'InTransit' AND shipped_at IS NULL THEN $4::timestamp ELSE shipped_at END,
            delivered_at = CASE WHEN $1::varchar = 'Delivered' THEN $4::timestamp ELSE delivered_at END
          WHERE id = $5`,
        [sqlStatus, data.carrier ?? null, data.tracking_number ?? null, ts, before.shipment_id]);
    }
    const updated = await col.tracking().findOneAndUpdate({ _id, status: before.status }, { $set: set, $push: { events: event } }, { returnDocument: 'after' });
    if (!updated) throw new HttpError(409, 'CONFLICT', 'El seguimiento cambió mientras se actualizaba; vuelve a intentarlo');
    return updated;
  });
  req.ctx.auditRecordId = String(_id);
  const d = diff({ status: before.status, carrier: before.carrier, tracking_number: before.tracking_number }, { status: after.status, carrier: after.carrier, tracking_number: after.tracking_number });
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'UPDATE', recordId: _id, before: d.before, after: { ...d.after, evento: data.description },
    description: `${data.correction ? 'Corrección' : 'Evento'} en seguimiento ${_id}: ${before.status} → ${newStatus}` });
  after.events?.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  res.json(toApi(after));
});

// DELETE · no se permite: el historial de envío es evidencia de trazabilidad.
// Las correcciones se registran con PATCH { "correction": true } (solo administradores).
trackingRouter.delete('/:id', requireAuth, async (req, res) => {
  await resolveOrder(req);
  req.ctx.auditRecordId = String(req.params.id);
  res.set('Allow', 'GET, PATCH');
  throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'El seguimiento no se elimina para conservar la trazabilidad; un administrador puede registrar una corrección con PATCH y "correction": true');
});
