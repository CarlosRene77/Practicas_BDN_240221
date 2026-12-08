// col_products_reviews · /products/{pid}/reviews
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pg.js';
import { col, toObjectId, toApi, notQuarantined } from '../db/mongo.js';
import { requireRole, requireAuth } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { notFound, forbidden, conflict } from '../utils/httpError.js';
import { isAdmin } from '../utils/access.js';
import { logMongo, diff } from '../services/mongoAudit.js';

export const reviewsRouter = Router({ mergeParams: true });
const COLLECTION = 'col_products_reviews';
const MODERATORS = ['admin', 'superadmin', 'support'];
const pidParam = z.object({ pid: z.coerce.number().int().positive() });

/** El producto debe existir en PostgreSQL (evita reseñas huérfanas). */
async function resolveProduct(req, { mustBeActive }) {
  const { pid } = validate(pidParam, req.params);
  const { rows } = await query('SELECT id, status FROM tb_products WHERE id = $1', [pid]);
  if (!rows[0] || (!rows[0].status && (mustBeActive || !isAdmin(req.user)))) throw notFound('Producto no encontrado');
  req.ctx.auditResource = COLLECTION;
  return pid;
}

/** Compra verificada: el usuario tiene ese producto en un pedido pagado, enviado o entregado. */
async function hasPurchased(userId, productId) {
  const { rowCount } = await query(
    `SELECT 1 FROM tbd_order_items i
       JOIN tb_seller_orders so ON so.id = i.seller_order_id
       JOIN tbb_orders o ON o.id = so.order_id
      WHERE o.user_id = $1 AND i.product_id = $2 AND o.status_string IN ('Payed','Sended','Delivered','Attended') LIMIT 1`,
    [userId, productId]);
  return rowCount > 0;
}

// ---------------------------------------------------------------------
// GET · público: reseñas publicadas. Moderadores pueden ver ocultas o borradas.
// ---------------------------------------------------------------------
const listSchema = paginationSchema.extend({
  status: z.enum(['published', 'hidden', 'deleted', 'all']).default('published'),
  min_rating: z.coerce.number().int().min(1).max(5).optional(),
  verified: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  sort: z.enum(['recent', 'rating_desc', 'rating_asc']).default('recent'),
});
const SORTS = { recent: { created_at: -1, _id: -1 }, rating_desc: { rating: -1, _id: -1 }, rating_asc: { rating: 1, _id: 1 } };

reviewsRouter.get('/', async (req, res) => {
  const pid = await resolveProduct(req, { mustBeActive: false });
  const f = validate(listSchema, req.query);
  if (f.status !== 'published' && !MODERATORS.includes(req.user?.role)) throw forbidden('Solo un moderador puede ver reseñas ocultas o borradas');
  const filter = { product_id: pid, ...notQuarantined };
  if (f.status !== 'all') filter.status = f.status;
  if (f.min_rating) filter.rating = { $gte: f.min_rating };
  if (f.verified !== undefined) filter.verified_purchase = f.verified;
  const [total, docs] = await Promise.all([
    col.reviews().countDocuments(filter),
    col.reviews().find(filter).sort(SORTS[f.sort]).skip((f.page - 1) * f.limit).limit(f.limit).toArray(),
  ]);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'READ', description: `Reseñas del producto ${pid} (${f.status}): ${docs.length} de ${total}` });
  res.json({ data: docs.map(toApi), meta: pageMeta(f, total) });
});

reviewsRouter.get('/:id', async (req, res) => {
  const pid = await resolveProduct(req, { mustBeActive: false });
  const _id = toObjectId(req.params.id);
  const doc = await col.reviews().findOne({ _id, product_id: pid, ...notQuarantined });
  const canSeeHidden = MODERATORS.includes(req.user?.role) || (req.user && doc?.user_id === req.user.id);
  if (!doc || (doc.status !== 'published' && !canSeeHidden)) throw notFound('Reseña no encontrada');
  req.ctx.auditRecordId = String(_id);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'READ', recordId: _id, description: `Consulta de la reseña ${_id}` });
  res.json(toApi(doc));
});

// ---------------------------------------------------------------------
// POST · buyer o common autenticado; una reseña activa por usuario y producto
// ---------------------------------------------------------------------
const createSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(120).optional(),
  comment: z.string().trim().min(3).max(2000),
  images: z.array(z.string().url()).max(5).optional(),
}).strict();

reviewsRouter.post('/', requireRole('buyer', 'common'), async (req, res) => {
  const pid = await resolveProduct(req, { mustBeActive: true });
  const data = validate(createSchema, req.body);
  const existing = await col.reviews().findOne({ product_id: pid, user_id: req.user.id, status: { $in: ['published', 'hidden'] }, ...notQuarantined });
  if (existing) throw conflict('Ya tienes una reseña de este producto; edítala con PATCH', [{ field: 'id', message: String(existing._id) }]);
  const owner = await query(`SELECT user_id FROM tbd_products_users_providers WHERE product_id = $1 AND type_ownership = 'Owner' AND status ORDER BY user_id LIMIT 1`, [pid]);
  const now = new Date();
  const doc = {
    product_id: pid, user_id: req.user.id,
    ...(owner.rows[0] ? { seller_id: owner.rows[0].user_id } : {}),
    rating: data.rating, ...(data.title ? { title: data.title } : {}), comment: data.comment,
    images: data.images ?? [], verified_purchase: await hasPurchased(req.user.id, pid),
    status: 'published', created_at: now, updated_at: now,
  };
  const { insertedId } = await col.reviews().insertOne(doc);
  req.ctx.auditRecordId = String(insertedId);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'CREATE', recordId: insertedId, after: doc, description: `Reseña creada para el producto ${pid} (${data.rating}★)` });
  res.status(201).json(toApi({ _id: insertedId, ...doc }));
});

// ---------------------------------------------------------------------
// PATCH · el autor edita su texto/calificación; moderadores ocultan o publican
// ---------------------------------------------------------------------
const authorPatch = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  title: z.string().trim().min(2).max(120).optional(),
  comment: z.string().trim().min(3).max(2000).optional(),
}).strict();
const moderatorPatch = z.object({
  status: z.enum(['published', 'hidden']),
  moderation_note: z.string().trim().min(3).max(500),
}).strict();

reviewsRouter.patch('/:id', requireAuth, async (req, res) => {
  const pid = await resolveProduct(req, { mustBeActive: false });
  const _id = toObjectId(req.params.id);
  const before = await col.reviews().findOne({ _id, product_id: pid, status: { $ne: 'deleted' }, ...notQuarantined });
  if (!before) throw notFound('Reseña no encontrada');
  const isAuthor = before.user_id === req.user.id;
  const isModerator = MODERATORS.includes(req.user.role);
  const now = new Date();
  let set;
  if (isModerator && ('status' in (req.body ?? {}) || 'moderation_note' in (req.body ?? {}))) {
    const m = validate(moderatorPatch, req.body);
    set = { status: m.status, moderation: { by: req.user.id, role: req.user.role, note: m.moderation_note, at: now }, updated_at: now };
  } else if (isAuthor) {
    const a = validate(authorPatch.refine((v) => Object.keys(v).length > 0, { message: 'Envía rating, title o comment' }), req.body);
    set = { ...a, updated_at: now };
  } else {
    throw forbidden('Solo el autor puede editar su reseña; los moderadores solo pueden cambiar su estado');
  }
  const after = await col.reviews().findOneAndUpdate({ _id }, { $set: set }, { returnDocument: 'after' });
  req.ctx.auditRecordId = String(_id);
  const d = diff(before, after);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'UPDATE', recordId: _id, before: d.before, after: d.after,
    description: set.moderation ? `Reseña ${_id} moderada: ${set.status}` : `Reseña ${_id} editada por su autor` });
  res.json(toApi(after));
});

// DELETE · autor, admin o superadmin · baja lógica (status = deleted)
reviewsRouter.delete('/:id', requireAuth, async (req, res) => {
  const pid = await resolveProduct(req, { mustBeActive: false });
  const _id = toObjectId(req.params.id);
  const before = await col.reviews().findOne({ _id, product_id: pid, status: { $ne: 'deleted' }, ...notQuarantined });
  if (!before) throw notFound('Reseña no encontrada');
  if (before.user_id !== req.user.id && !isAdmin(req.user)) throw forbidden('Solo el autor o un administrador puede borrar la reseña');
  const now = new Date();
  const after = await col.reviews().findOneAndUpdate({ _id }, { $set: { status: 'deleted', updated_at: now } }, { returnDocument: 'after' });
  req.ctx.auditRecordId = String(_id);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'DELETE', recordId: _id, before: { status: before.status }, after: { status: 'deleted' }, description: `Baja lógica de la reseña ${_id}` });
  res.json({ message: 'Reseña dada de baja (baja lógica)', review: toApi(after) });
});
