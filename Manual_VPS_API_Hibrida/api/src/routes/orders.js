// Pedidos · recurso compuesto: tbb_orders + tb_seller_orders + tbd_order_items +
// tb_shipments + tb_user_addresses/tbd_address_components (copia del domicilio)
// + tb_order_cancellations, y su seguimiento en MongoDB (col_shipment_tracking).
import { Router } from 'express';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { col, toObjectId, toApi, isMongoUnavailable, notQuarantined } from '../db/mongo.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { notFound, forbidden, conflict, unprocessable, badRequest, HttpError } from '../utils/httpError.js';
import { getOrderAccess } from '../utils/access.js';
import { logMongo } from '../services/mongoAudit.js';
import { ensureTrackingDocs, pushTrackingStatus } from '../services/tracking.js';

export const ordersRouter = Router();
const idParam = z.object({ id: z.coerce.number().int().positive() });
const SHIPPING_PER_SELLER = 99.0;
const FREE_SHIPPING_FROM = 999.0;

// ---------------------------------------------------------------------
// Lecturas SQL
// ---------------------------------------------------------------------
async function loadOrderDetail(db, orderId, access) {
  const params = [orderId];
  let sellerFilter = '';
  if (access.scope === 'seller') { params.push(access.sellerOrderIds); sellerFilter = 'AND so.id = ANY($2)'; }
  const so = await db.query(
    `SELECT so.id, so.seller_id, u.nick AS seller_nick, so.subtotal, so.shipping_cost, so.fulfillment_status,
            COALESCE((SELECT json_agg(json_build_object('id', i.id, 'product_id', i.product_id, 'product_name', i.product_name,
                       'quantity', i.quantity, 'unit_price', i.unit_price, 'subtotal', i.subtotal) ORDER BY i.id)
                       FROM tbd_order_items i WHERE i.seller_order_id = so.id), '[]') AS items,
            COALESCE((SELECT json_agg(json_build_object('id', s.id, 'carrier', s.carrier, 'tracking_number', s.tracking_number,
                       'shipment_status', s.shipment_status, 'shipped_at', s.shipped_at, 'delivered_at', s.delivered_at) ORDER BY s.id)
                       FROM tb_shipments s WHERE s.seller_order_id = so.id), '[]') AS shipments
       FROM tb_seller_orders so JOIN tb_users u ON u.id = so.seller_id
      WHERE so.order_id = $1 ${sellerFilter} ORDER BY so.id`, params);
  const addr = access.order.address_id ? await db.query(
    `SELECT a.address_label, a.recipient_name, a.recipient_phone, a.delivery_instructions,
            COALESCE(json_object_agg(c.component_type, c.value) FILTER (WHERE c.id IS NOT NULL), '{}') AS components
       FROM tb_user_addresses a LEFT JOIN tbd_address_components c ON c.address_id = a.id AND c.status
      WHERE a.id = $1 GROUP BY a.id`, [access.order.address_id]) : { rows: [] };
  const cancel = await db.query('SELECT id, reason, cancellation_status, refund_required, creation_date FROM tb_order_cancellations WHERE order_id = $1 ORDER BY id', [orderId]);
  const { status: _s, ...order } = access.order;
  return { ...order, shipping_address: addr.rows[0] ?? null, seller_orders: so.rows, cancellations: cancel.rows };
}

const listSchema = paginationSchema.extend({
  status: z.enum(['Registered', 'Payed', 'Canceled', 'Delivered', 'Devolved', 'Attended', 'Sended']).optional(),
  user_id: z.coerce.number().int().positive().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  order: z.enum(['asc', 'desc']).default('desc'),
});

// GET /orders · comprador: los suyos · vendedor: donde participa · admin/superadmin/support: todos
ordersRouter.get('/', requireAuth, async (req, res) => {
  const f = validate(listSchema, req.query);
  const where = []; const params = [];
  const me = req.user;
  if (['admin', 'superadmin', 'support'].includes(me.role)) {
    if (f.user_id) { params.push(f.user_id); where.push(`o.user_id = $${params.length}`); }
  } else if (me.role === 'seller') {
    params.push(me.id); where.push(`EXISTS (SELECT 1 FROM tb_seller_orders so WHERE so.order_id = o.id AND so.seller_id = $${params.length})`);
  } else {
    params.push(me.id); where.push(`o.user_id = $${params.length}`);
  }
  if (f.status) { params.push(f.status); where.push(`o.status_string = $${params.length}`); }
  if (f.from) { params.push(f.from); where.push(`o.creation_date >= $${params.length}`); }
  if (f.to) { params.push(f.to); where.push(`o.creation_date < $${params.length}`); }
  const w = where.length ? where.join(' AND ') : 'true';
  const total = (await query(`SELECT count(*) AS n FROM tbb_orders o WHERE ${w}`, params)).rows[0].n;
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT o.id, o.order_key, o.user_id, o.total_products, o.total_cost, o.status_string, o.creation_date, o.last_update
       FROM tbb_orders o WHERE ${w} ORDER BY o.creation_date ${f.order}, o.id ${f.order}
      LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  req.ctx.auditResource = 'tbb_orders';
  req.ctx.auditDescription = `Consulta de pedidos (${me.role}): ${rows.length} de ${total}`;
  res.json({ data: rows, meta: pageMeta(f, total) });
});

// GET /orders/:id · detalle SQL (pedido, sub-pedidos por vendedor, artículos, envíos)
ordersRouter.get('/:id', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tbb_orders';
  req.ctx.auditRecordId = String(id);
  const access = await getOrderAccess({ query }, req.user, id);
  res.json(await loadOrderDetail({ query }, id, access));
});

// GET /orders/:id/detail · HÍBRIDO: detalle SQL + historial de seguimiento MongoDB
ordersRouter.get('/:id/detail', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tbb_orders+col_shipment_tracking';
  req.ctx.auditRecordId = String(id);
  const access = await getOrderAccess({ query }, req.user, id);
  const detail = await loadOrderDetail({ query }, id, access);
  const shipmentIds = detail.seller_orders.flatMap((so) => so.shipments.map((s) => s.id));
  const result = { ...detail, tracking: null, partial: false, unavailable: [] };
  try {
    const filter = { order_id: id, ...notQuarantined };
    if (access.scope === 'seller') filter.seller_order_id = { $in: access.sellerOrderIds };
    const docs = await col.tracking().find(filter).sort({ shipment_id: 1 }).toArray();
    docs.forEach((d) => d.events?.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)));
    const withTracking = new Set(docs.map((d) => d.shipment_id));
    result.tracking = docs.map(toApi);
    // Envíos sin seguimiento: quedaron pendientes por una falla de MongoDB y el reconciliador los creará
    result.tracking_pending_shipments = shipmentIds.filter((s) => !withTracking.has(s));
    await logMongo(req.ctx, { collection: 'col_shipment_tracking', operation: 'READ', recordId: `order:${id}`, description: `Detalle híbrido del pedido ${id}: ${docs.length} seguimiento(s)` });
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    result.partial = true;
    result.unavailable.push('mongodb');
    req.ctx.auditDescription = `Detalle del pedido ${id} PARCIAL: MongoDB no disponible`;
  }
  res.json(result);
});

// ---------------------------------------------------------------------
// POST /orders · HÍBRIDO e IDEMPOTENTE
//  1. Lee el domicilio en MongoDB (col_users_adress) y lo copia a PostgreSQL.
//  2. En UNA transacción SQL: pedido, sub-pedido por vendedor, artículos,
//     descuento de inventario y un envío (tb_shipments) por vendedor.
//  3. Crea el seguimiento de cada envío en MongoDB (upsert idempotente).
//  Si el paso 3 falla, el pedido YA existe: se responde 202 con los
//  seguimientos pendientes y el reconciliador los crea cuando MongoDB vuelve.
//  El encabezado Idempotency-Key evita pedidos duplicados al reintentar.
// ---------------------------------------------------------------------
const createSchema = z.object({
  // ObjectId de col_users_adress (texto) o id de un domicilio ya guardado en SQL por un pedido anterior (número)
  address_id: z.union([z.string().length(24), z.number().int().positive()]),
  items: z.array(z.object({
    product_id: z.number().int().positive(),
    quantity: z.number().int().min(1).max(50),
    provider_id: z.number().int().positive().optional(),
  }).strict()).min(1).max(30),
}).strict();

function shipmentsFrom(order, sellerOrders) {
  return sellerOrders.flatMap((so) => so.shipments.map((s) => ({
    orderId: order.id, sellerOrderId: so.id, shipmentId: s.id, buyerId: order.user_id, sellerId: so.seller_id,
  })));
}

async function respondWithTracking(req, res, order, { replay }) {
  const access = { order, scope: 'buyer', sellerOrderIds: null };
  const detail = await loadOrderDetail({ query }, order.id, access);
  const shipments = shipmentsFrom(order, detail.seller_orders);
  try {
    if (order.status_string !== 'Canceled') await ensureTrackingDocs(req.ctx, shipments);
    res.status(replay ? 200 : 201).json({ ...detail, idempotent_replay: replay, tracking_status: 'CREATED' });
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    // Pedido registrado en SQL, seguimiento pendiente en MongoDB: estado PENDING explícito
    await logMongo(req.ctx, { collection: 'col_shipment_tracking', operation: 'CREATE', outcome: 'PENDING', recordId: `order:${order.id}`,
      description: `Pedido ${order.id} registrado; ${shipments.length} seguimiento(s) pendientes porque MongoDB no responde` });
    req.ctx.auditDescription = `Pedido ${order.id} registrado; seguimiento PENDIENTE (MongoDB no disponible)`;
    res.status(202).json({ ...detail, idempotent_replay: replay, tracking_status: 'PENDING',
      message: 'El pedido quedó registrado. El seguimiento se creará automáticamente cuando MongoDB esté disponible.' });
  }
}

ordersRouter.post('/', requireRole('buyer'), async (req, res) => {
  const key = req.get('Idempotency-Key');
  if (!key || !/^[A-Za-z0-9-]{8,40}$/.test(key)) throw badRequest('Encabezado Idempotency-Key obligatorio (8 a 40 letras, números o guiones)');
  const data = validate(createSchema, req.body);
  req.ctx.auditResource = 'tbb_orders';

  // Reintento con la misma llave: se devuelve el mismo pedido, sin duplicar
  const prev = await query('SELECT * FROM tbb_orders WHERE order_key = $1', [key]);
  if (prev.rows[0]) {
    if (prev.rows[0].user_id !== req.user.id) throw conflict('Esa Idempotency-Key ya fue usada');
    req.ctx.auditRecordId = String(prev.rows[0].id);
    req.ctx.auditDescription = `Reintento idempotente del pedido ${prev.rows[0].id}`;
    return respondWithTracking(req, res, prev.rows[0], { replay: true });
  }

  // 1. Domicilio
  //  · texto  -> documento de MongoDB; si MongoDB no responde aquí no se escribe nada (503)
  //  · número -> domicilio ya copiado en SQL (de un pedido anterior del mismo usuario)
  let address = null; let sqlAddressId = null;
  if (typeof data.address_id === 'string') {
    address = await col.addresses().findOne({ _id: toObjectId(data.address_id, 'address_id'), user_id: req.user.id, status: { $ne: false }, ...notQuarantined });
    if (!address) throw unprocessable('El domicilio no existe, no es tuyo o está dado de baja', [{ field: 'address_id', message: 'Domicilio inválido' }]);
  } else {
    const a = await query('SELECT id FROM tb_user_addresses WHERE id = $1 AND user_id = $2 AND status', [data.address_id, req.user.id]);
    if (!a.rowCount) throw unprocessable('El domicilio no existe o no es tuyo', [{ field: 'address_id', message: 'Domicilio inválido' }]);
    sqlAddressId = data.address_id;
  }

  // Agrupa cantidades del mismo producto/vendedor
  const merged = new Map();
  for (const it of data.items) {
    const k = `${it.product_id}:${it.provider_id ?? ''}`;
    merged.set(k, { ...it, quantity: (merged.get(k)?.quantity ?? 0) + it.quantity });
  }

  // 2. Transacción SQL
  const order = await withAuditTx(req.ctx, async (db) => {
    const lines = [];
    for (const it of merged.values()) {
      const { rows } = await db.query(
        `SELECT p.id, p.name, p.current_price, p.current_stock, x.user_id AS provider_id
           FROM tb_products p
           JOIN tbd_products_users_providers x ON x.product_id = p.id AND x.status
           JOIN tb_users s ON s.id = x.user_id AND s.status
          WHERE p.id = $1 AND p.status AND ($2::int IS NULL OR x.user_id = $2)
          ORDER BY (x.type_ownership = 'Owner') DESC, x.user_id LIMIT 1
          FOR UPDATE OF p`, [it.product_id, it.provider_id ?? null]);
      const p = rows[0];
      if (!p) throw unprocessable(`El producto ${it.product_id} no existe, está inactivo o no tiene ese vendedor`, [{ field: 'items', message: `product_id ${it.product_id}` }]);
      if (p.provider_id === req.user.id) throw unprocessable('No puedes comprar tus propios productos');
      if (p.current_stock < it.quantity) throw conflict(`Inventario insuficiente para el producto ${p.id} (disponible: ${p.current_stock})`);
      lines.push({ ...p, quantity: it.quantity });
    }

    // Copia del domicilio en SQL (el pedido no depende de que el documento cambie después)
    let addressId = sqlAddressId;
    if (address) {
    const a = await db.query(
      `INSERT INTO tb_user_addresses (user_id, address_label, recipient_name, recipient_phone, delivery_instructions, latitude, longitude, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false) RETURNING id`,
      [req.user.id, address.label ?? 'Domicilio', address.recipient_name ?? null, address.phone ?? null,
        `Copia de col_users_adress ${address._id}${address.references ? ` · ${address.references}` : ''}`.slice(0, 500),
        address.location?.lat ?? null, address.location?.lng ?? null]);
    addressId = a.rows[0].id;
    const components = [['street', address.street], ['ext_number', address.ext_number], ['int_number', address.int_number],
      ['neighborhood', address.neighborhood], ['city', address.city], ['state', address.state], ['zip', address.zip], ['country', address.country]]
      .filter(([, v]) => v);
    for (const [type, value] of components) {
      await db.query('INSERT INTO tbd_address_components (address_id, value, component_type) VALUES ($1, $2, $3)', [addressId, value, type]);
    }
    }

    const bySeller = new Map();
    for (const l of lines) { if (!bySeller.has(l.provider_id)) bySeller.set(l.provider_id, []); bySeller.get(l.provider_id).push(l); }
    const subtotals = [...bySeller.entries()].map(([seller, ls]) => {
      const subtotal = ls.reduce((s, l) => s + l.current_price * l.quantity, 0);
      return { seller, ls, subtotal: Math.round(subtotal * 100) / 100, shipping: subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_PER_SELLER };
    });
    const totalCost = subtotals.reduce((s, x) => s + x.subtotal + x.shipping, 0);
    const totalProducts = lines.reduce((s, l) => s + l.quantity, 0);

    const o = await db.query(
      `INSERT INTO tbb_orders (order_key, user_id, address_id, total_products, total_cost, status_string)
       VALUES ($1, $2, $3, $4, $5, 'Registered') RETURNING *`,
      [key, req.user.id, addressId, totalProducts, Math.round(totalCost * 1000) / 1000]);
    const created = o.rows[0];

    for (const s of subtotals) {
      const so = await db.query(
        `INSERT INTO tb_seller_orders (order_id, seller_id, subtotal, shipping_cost) VALUES ($1, $2, $3, $4) RETURNING id`,
        [created.id, s.seller, s.subtotal, s.shipping]);
      for (const l of s.ls) {
        await db.query(
          `INSERT INTO tbd_order_items (seller_order_id, product_id, provider_id, product_name, quantity, unit_price)
           VALUES ($1, $2, $3, $4, $5, $6)`, [so.rows[0].id, l.id, l.provider_id, l.name, l.quantity, l.current_price]);
        await db.query('UPDATE tb_products SET current_stock = current_stock - $1 WHERE id = $2', [l.quantity, l.id]);
      }
      await db.query(`INSERT INTO tb_shipments (seller_order_id, shipment_status, shipping_notes) VALUES ($1, 'Pending', $2)`,
        [so.rows[0].id, `Envío del vendedor ${s.seller}`]);
    }
    return created;
  });

  req.ctx.auditRecordId = String(order.id);
  // 3. MongoDB
  return respondWithTracking(req, res, order, { replay: false });
});

// ---------------------------------------------------------------------
// PATCH /orders/:id/status · transición de estado HÍBRIDA (SQL + seguimiento)
// ---------------------------------------------------------------------
const TRANSITIONS = {
  Registered: ['Payed', 'Canceled'],
  Payed: ['Sended', 'Canceled'],
  Sended: ['Delivered'],
  Delivered: ['Devolved'],
  Wishlist: [], Canceled: [], Devolved: [], Attended: [],
};
// Efecto en sub-pedidos, envíos SQL y seguimiento MongoDB
const EFFECTS = {
  Payed: { fulfillment: 'Accepted', shipment: null, tracking: null },
  Sended: { fulfillment: 'Sent', shipment: 'InTransit', tracking: 'en_transito', text: 'El paquete salió a reparto' },
  Delivered: { fulfillment: 'Delivered', shipment: 'Delivered', tracking: 'entregado', text: 'Pedido entregado al cliente' },
  Devolved: { fulfillment: 'Returned', shipment: 'Returned', tracking: 'devuelto', text: 'Pedido devuelto' },
  Canceled: { fulfillment: 'Canceled', shipment: 'Failed', tracking: 'cancelado', text: 'Pedido cancelado' },
};
const statusSchema = z.object({
  status: z.enum(['Payed', 'Sended', 'Delivered', 'Devolved', 'Canceled']),
  reason: z.string().trim().min(5).max(500).optional(),
}).strict().refine((v) => v.status !== 'Canceled' || v.reason, { message: 'Para cancelar indica reason', path: ['reason'] });

ordersRouter.patch('/:id/status', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(statusSchema, req.body);
  req.ctx.auditResource = 'tbb_orders';
  req.ctx.auditRecordId = String(id);
  const access = await getOrderAccess({ query }, req.user, id);
  const staff = ['admin', 'superadmin', 'support'].includes(req.user.role);
  // El comprador solo puede cancelar su pedido antes de que se envíe
  if (!staff && !(access.scope === 'buyer' && data.status === 'Canceled')) {
    throw forbidden('Solo soporte o un administrador cambia el estado; el comprador solo puede cancelar');
  }
  const current = access.order.status_string;
  if (!TRANSITIONS[current]?.includes(data.status)) {
    throw conflict(`Transición no permitida: ${current} → ${data.status}`, [{ field: 'status', message: `Desde ${current} se permite: ${TRANSITIONS[current]?.join(', ') || 'ninguna'}` }]);
  }
  const fx = EFFECTS[data.status];

  // SQL en transacción; MongoDB dentro de ella: si MongoDB falla, se revierte todo (503)
  const result = await withAuditTx(req.ctx, async (db) => {
    const upd = await db.query('UPDATE tbb_orders SET status_string = $1 WHERE id = $2 AND status_string = $3 RETURNING id',
      [data.status, id, current]);
    if (!upd.rowCount) throw new HttpError(409, 'CONFLICT', 'El pedido cambió mientras se actualizaba; vuelve a intentarlo');
    await db.query('UPDATE tb_seller_orders SET fulfillment_status = $1 WHERE order_id = $2', [fx.fulfillment, id]);
    if (fx.shipment) {
      await db.query(
        `UPDATE tb_shipments s SET shipment_status = $1::varchar,
            shipped_at = CASE WHEN $1::varchar = 'InTransit' AND s.shipped_at IS NULL THEN now() ELSE s.shipped_at END,
            delivered_at = CASE WHEN $1::varchar = 'Delivered' THEN now() ELSE s.delivered_at END
          FROM tb_seller_orders so WHERE so.id = s.seller_order_id AND so.order_id = $2`, [fx.shipment, id]);
    }
    if (data.status === 'Canceled') {
      await db.query(
        `INSERT INTO tb_order_cancellations (order_id, requested_by, reason, cancellation_status, refund_required)
         VALUES ($1, $2, $3, 'Completed', $4)`, [id, req.user.id, data.reason, current === 'Payed']);
      // Regresa el inventario
      await db.query(
        `UPDATE tb_products p SET current_stock = p.current_stock + i.qty
           FROM (SELECT i.product_id, sum(i.quantity) AS qty FROM tbd_order_items i
                   JOIN tb_seller_orders so ON so.id = i.seller_order_id WHERE so.order_id = $1 GROUP BY i.product_id) i
          WHERE p.id = i.product_id`, [id]);
    }
    let trackingUpdated = 0;
    if (fx.tracking) trackingUpdated = await pushTrackingStatus(req.ctx, { orderId: id, status: fx.tracking, description: data.reason ? `${fx.text}: ${data.reason}` : fx.text });
    return { trackingUpdated };
  });
  req.ctx.auditDescription = `Pedido ${id}: ${current} → ${data.status} (${result.trackingUpdated} seguimiento(s) actualizados)`;
  const fresh = await getOrderAccess({ query }, req.user, id);
  res.json({ ...(await loadOrderDetail({ query }, id, fresh)), previous_status: current, tracking_updated: result.trackingUpdated });
});

export { shipmentsFrom };
