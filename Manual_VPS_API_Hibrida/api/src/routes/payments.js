// Pagos: tbc_payment_methods_types, tb_payments, tb_payment_transactions, tb_refunds
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { conflict, notFound, unprocessable, HttpError } from '../utils/httpError.js';
import { getOrderAccess, isAdmin } from '../utils/access.js';

const idParam = z.object({ id: z.coerce.number().int().positive() });

// ===================================================================== Catálogo de tipos
export const paymentTypesRouter = Router();
paymentTypesRouter.use((req, res, next) => { req.ctx.auditResource = 'tbc_payment_methods_types'; next(); });

paymentTypesRouter.get('/', async (req, res) => {
  req.ctx.auditResource = 'tbc_payment_methods_types';
  const all = isAdmin(req.user);
  const { rows } = await query(`SELECT id, code, description${all ? ', status' : ''} FROM tbc_payment_methods_types ${all ? '' : 'WHERE status'} ORDER BY id`);
  res.json({ data: rows, total: rows.length });
});

paymentTypesRouter.post('/', requireRole('admin', 'superadmin'), async (req, res) => {
  const data = validate(z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,29}$/, 'Mayúsculas, números y _'),
    description: z.string().trim().min(3).max(500),
  }).strict(), req.body);
  req.ctx.auditResource = 'tbc_payment_methods_types';
  const row = await withAuditTx(req.ctx, (db) => db.query(
    'INSERT INTO tbc_payment_methods_types (code, description) VALUES ($1,$2) RETURNING id, code, description, status', [data.code, data.description]).then((r) => r.rows[0]));
  req.ctx.auditRecordId = String(row.id);
  res.status(201).json(row);
});

paymentTypesRouter.patch('/:id', requireRole('admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(z.object({ description: z.string().trim().min(3).max(500).optional(), status: z.boolean().optional() }).strict()
    .refine((d) => Object.keys(d).length, { message: 'Envía description o status' }), req.body);
  req.ctx.auditResource = 'tbc_payment_methods_types';
  req.ctx.auditRecordId = String(id);
  const row = await withAuditTx(req.ctx, async (db) => {
    const r = await db.query(`UPDATE tbc_payment_methods_types SET description = coalesce($2, description), status = coalesce($3, status)
      WHERE id = $1 RETURNING id, code, description, status`, [id, data.description ?? null, data.status ?? null]);
    if (!r.rowCount) throw notFound('Tipo de método de pago no encontrado');
    return r.rows[0];
  });
  res.json(row); // Desactivar no borra: los métodos y pagos anteriores lo siguen referenciando
});

// ===================================================================== Pagos de un pedido
export const orderPaymentsRouter = Router({ mergeParams: true });
orderPaymentsRouter.use((req, res, next) => { req.ctx.auditResource = 'tb_payments'; next(); });
const oidParam = z.object({ oid: z.coerce.number().int().positive() });
const TYPE_TO_METHOD = { DEBIT_CARD: 'Card', CREDIT_CARD: 'Card', SPEI: 'SPEI', SPIN: 'Cash', GIFT_COUPON: 'GiftCoupon' };

async function paymentDetail(db, paymentId) {
  const { rows } = await db.query(
    `SELECT p.id, p.order_id, p.user_payment_method_id, p.amount, p.currency, p.payment_method, p.provider, p.provider_reference,
            p.payment_status, p.creation_date, p.paid_date, p.last_update,
            COALESCE((SELECT json_agg(json_build_object('id', t.id, 'event_type', t.event_type, 'amount', t.amount,
                       'event_reference', t.event_reference, 'creation_date', t.creation_date) ORDER BY t.id)
                       FROM tb_payment_transactions t WHERE t.payment_id = p.id), '[]') AS transactions,
            COALESCE((SELECT json_agg(json_build_object('id', r.id, 'amount', r.amount, 'refund_status', r.refund_status, 'reason', r.reason,
                       'requested_at', r.requested_at, 'processed_at', r.processed_at) ORDER BY r.id)
                       FROM tb_refunds r WHERE r.payment_id = p.id), '[]') AS refunds
       FROM tb_payments p WHERE p.id = $1`, [paymentId]);
  return rows[0];
}

orderPaymentsRouter.get('/', requireAuth, async (req, res) => {
  const { oid } = validate(oidParam, req.params);
  req.ctx.auditResource = 'tb_payments';
  const access = await getOrderAccess({ query }, req.user, oid);
  if (access.scope === 'seller') throw notFound('Pedido no encontrado'); // el vendedor no ve los pagos del comprador
  const { rows } = await query('SELECT id FROM tb_payments WHERE order_id = $1 ORDER BY id', [oid]);
  res.json({ order_id: oid, data: await Promise.all(rows.map((r) => paymentDetail({ query }, r.id))) });
});

// POST /orders/:oid/payments — el comprador paga su pedido Registered (pasarela simulada)
orderPaymentsRouter.post('/', requireRole('buyer', 'common'), async (req, res) => {
  const { oid } = validate(oidParam, req.params);
  const data = validate(z.object({ user_payment_method_id: z.number().int().positive().optional() }).strict(), req.body ?? {});
  req.ctx.auditResource = 'tb_payments';
  const access = await getOrderAccess({ query }, req.user, oid);
  if (access.scope !== 'buyer') throw notFound('Pedido no encontrado');
  if (access.order.status_string !== 'Registered') throw conflict(`El pedido está en estado ${access.order.status_string}; solo se paga un pedido Registered`);

  const result = await withAuditTx(req.ctx, async (db) => {
    const paid = await db.query(`SELECT id FROM tb_payments WHERE order_id = $1 AND payment_status IN ('Authorized','Paid','PartiallyRefunded') FOR UPDATE`, [oid]);
    if (paid.rowCount) throw conflict('El pedido ya tiene un pago aplicado', [{ field: 'payment_id', message: String(paid.rows[0].id) }]);
    const pm = (await db.query(
      `SELECT m.id, m.provider, t.code FROM tbd_user_payment_methods m JOIN tbc_payment_methods_types t ON t.id = m.payment_method_type_id
        WHERE m.user_id = $1 AND m.status AND t.status AND ($2::bigint IS NULL OR m.id = $2) ORDER BY m.is_default DESC, m.id LIMIT 1`,
      [req.user.id, data.user_payment_method_id ?? null])).rows[0];
    if (!pm) throw unprocessable('No tienes ese método de pago activo; regístralo en /me/payment-methods', [{ field: 'user_payment_method_id', message: 'No encontrado' }]);
    const amount = Number(access.order.total_cost);
    const ref = `pay_${randomUUID()}`;
    const p = (await db.query(
      `INSERT INTO tb_payments (order_id, user_payment_method_id, amount, payment_method, provider, provider_reference, payment_status)
       VALUES ($1,$2,$3,$4,$5,$6,'Pending') RETURNING id`, [oid, pm.id, amount, TYPE_TO_METHOD[pm.code] ?? 'Card', pm.provider, ref])).rows[0];
    for (const ev of ['Created', 'Authorized', 'Captured']) {
      await db.query('INSERT INTO tb_payment_transactions (payment_id, event_type, amount, event_reference) VALUES ($1,$2,$3,$4)',
        [p.id, ev, amount, `${ref}:${ev.toLowerCase()}`]);
    }
    await db.query(`UPDATE tb_payments SET payment_status = 'Paid', paid_date = now() WHERE id = $1`, [p.id]);
    // Efecto en el pedido: igual que PATCH /orders/{id}/status → Payed
    await db.query(`UPDATE tbb_orders SET status_string = 'Payed' WHERE id = $1 AND status_string = 'Registered'`, [oid]);
    await db.query(`UPDATE tb_seller_orders SET fulfillment_status = 'Accepted' WHERE order_id = $1`, [oid]);
    return p.id;
  });
  req.ctx.auditRecordId = String(result);
  req.ctx.auditDescription = `Pago ${result} del pedido ${oid} aplicado; pedido Registered → Payed`;
  res.status(201).json(await paymentDetail({ query }, result));
});

// ===================================================================== Pago individual y reembolsos
export const paymentsRouter = Router();
paymentsRouter.use((req, res, next) => { req.ctx.auditResource = 'tb_payments'; next(); });

async function paymentWithAccess(req, id) {
  const { rows } = await query('SELECT order_id FROM tb_payments WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Pago no encontrado');
  const access = await getOrderAccess({ query }, req.user, rows[0].order_id);
  if (access.scope === 'seller') throw notFound('Pago no encontrado');
  return access;
}

paymentsRouter.get('/:id', requireAuth, async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tb_payments';
  req.ctx.auditRecordId = String(id);
  await paymentWithAccess(req, id);
  res.json(await paymentDetail({ query }, id));
});

// POST /payments/:id/refunds — soporte o administración solicita un reembolso
paymentsRouter.post('/:id/refunds', requireRole('admin', 'superadmin', 'support'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(z.object({ amount: z.number().positive().multipleOf(0.01), reason: z.string().trim().min(5).max(500) }).strict(), req.body);
  req.ctx.auditResource = 'tb_refunds';
  const refundId = await withAuditTx(req.ctx, async (db) => {
    const p = (await db.query('SELECT id, amount, payment_status FROM tb_payments WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!p) throw notFound('Pago no encontrado');
    if (!['Paid', 'PartiallyRefunded'].includes(p.payment_status)) throw conflict(`Solo se reembolsa un pago Paid o PartiallyRefunded (está ${p.payment_status})`);
    const used = Number((await db.query(`SELECT coalesce(sum(amount),0) AS s FROM tb_refunds WHERE payment_id = $1 AND refund_status NOT IN ('Rejected','Failed')`, [id])).rows[0].s);
    const available = Number((p.amount - used).toFixed(2));
    if (data.amount > available) throw unprocessable(`El monto excede lo disponible para reembolso (${available})`, [{ field: 'amount', message: `Máximo ${available}` }]);
    return (await db.query(`INSERT INTO tb_refunds (payment_id, amount, reason) VALUES ($1,$2,$3) RETURNING id`, [id, data.amount, data.reason])).rows[0].id;
  });
  req.ctx.auditRecordId = String(refundId);
  res.status(201).json((await query('SELECT * FROM tb_refunds WHERE id = $1', [refundId])).rows[0]);
});

export const refundsRouter = Router();
refundsRouter.use((req, res, next) => { req.ctx.auditResource = 'tb_refunds'; next(); });
const REFUND_TRANSITIONS = { Requested: ['Processing', 'Completed', 'Rejected'], Processing: ['Completed', 'Failed'], Completed: [], Rejected: [], Failed: [] };

refundsRouter.get('/:id', requireRole('admin', 'superadmin', 'support'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tb_refunds';
  const { rows } = await query('SELECT * FROM tb_refunds WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Reembolso no encontrado');
  res.json(rows[0]);
});

// PATCH /refunds/:id — administración resuelve el reembolso; al completarse actualiza el pago
refundsRouter.patch('/:id', requireRole('admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(z.object({ status: z.enum(['Processing', 'Completed', 'Rejected', 'Failed']) }).strict(), req.body);
  req.ctx.auditResource = 'tb_refunds';
  req.ctx.auditRecordId = String(id);
  const out = await withAuditTx(req.ctx, async (db) => {
    const r = (await db.query('SELECT id, payment_id, amount, refund_status FROM tb_refunds WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r) throw notFound('Reembolso no encontrado');
    if (!REFUND_TRANSITIONS[r.refund_status].includes(data.status)) {
      throw conflict(`Transición no permitida: ${r.refund_status} → ${data.status}`, [{ field: 'status', message: `Desde ${r.refund_status}: ${REFUND_TRANSITIONS[r.refund_status].join(', ') || 'ninguna'}` }]);
    }
    const ref = data.status === 'Completed' ? `ref_${randomUUID().slice(0, 12)}` : null;
    await db.query(`UPDATE tb_refunds SET refund_status = $2::varchar, provider_reference = coalesce($3::varchar, provider_reference),
      processed_at = CASE WHEN $2::varchar IN ('Completed','Rejected','Failed') THEN now() ELSE processed_at END WHERE id = $1`, [id, data.status, ref]);
    if (data.status !== 'Completed') return { paymentStatus: null };
    const p = (await db.query('SELECT amount FROM tb_payments WHERE id = $1 FOR UPDATE', [r.payment_id])).rows[0];
    const done = Number((await db.query(`SELECT coalesce(sum(amount),0) AS s FROM tb_refunds WHERE payment_id = $1 AND refund_status = 'Completed'`, [r.payment_id])).rows[0].s);
    const status = done >= Number(p.amount) ? 'Refunded' : 'PartiallyRefunded';
    if (done > Number(p.amount)) throw new HttpError(409, 'CONFLICT', 'Los reembolsos completados superarían el monto del pago');
    await db.query('INSERT INTO tb_payment_transactions (payment_id, event_type, amount, event_reference, remarks) VALUES ($1,$2,$3,$4,$5)',
      [r.payment_id, status, r.amount, ref, `Reembolso ${id}`]);
    await db.query('UPDATE tb_payments SET payment_status = $2 WHERE id = $1', [r.payment_id, status]);
    return { paymentStatus: status };
  });
  req.ctx.auditDescription = `Reembolso ${id} → ${data.status}${out.paymentStatus ? `; pago ahora ${out.paymentStatus}` : ''}`;
  res.json({ ...(await query('SELECT * FROM tb_refunds WHERE id = $1', [id])).rows[0], payment_status: out.paymentStatus });
});
