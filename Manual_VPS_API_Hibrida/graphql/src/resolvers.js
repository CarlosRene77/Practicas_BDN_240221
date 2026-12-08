import { ObjectId } from 'mongodb';
import { db, pool, err, logGraphql, requireRole } from './context.js';

const reviews = () => db.collection('col_products_reviews');
const MODERATORS = ['admin', 'superadmin', 'support'];
const visible = { status: 'published', quarantine: { $exists: false } };

const toId = (id) => {
  if (!ObjectId.isValid(id)) throw err('BAD_USER_INPUT', 'ID inválido: debe ser un ObjectId de 24 caracteres');
  return new ObjectId(id);
};
const checkRating = (r) => { if (!Number.isInteger(r) || r < 1 || r > 5) throw err('BAD_USER_INPUT', 'rating debe ser un entero de 1 a 5'); };
const checkComment = (c) => { if (typeof c !== 'string' || c.trim().length < 3 || c.length > 2000) throw err('BAD_USER_INPUT', 'comment debe tener entre 3 y 2000 caracteres'); };
const checkPage = (page, pageSize) => {
  if (!Number.isInteger(page) || page < 1) throw err('BAD_USER_INPUT', 'page debe ser 1 o mayor');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) throw err('BAD_USER_INPUT', 'pageSize debe estar entre 1 y 50');
};
const fmt = (d) => d && ({ ...d, created_at: d.created_at?.toISOString?.() ?? d.created_at, updated_at: d.updated_at?.toISOString?.() ?? d.updated_at });

/** El producto debe existir y estar activo en PostgreSQL: así no se crean reseñas huérfanas. */
async function assertProduct(productId) {
  const { rows } = await pool.query('SELECT status FROM tb_products WHERE id = $1', [productId]);
  if (!rows[0] || !rows[0].status) throw err('NOT_FOUND', `El producto ${productId} no existe o está inactivo`);
}

export default {
  Query: {
    me: (_, __, ctx) => ctx.actor,

    reviewsByProduct: async (_, { product_id, minRating = 1 }, ctx) => {
      const items = await reviews().find({ ...visible, product_id, rating: { $gte: minRating } }).sort({ created_at: -1 }).limit(100).toArray();
      await logGraphql(ctx, { operation: 'READ', name: 'reviewsByProduct', description: `reviewsByProduct(product_id: ${product_id}, minRating: ${minRating}) → ${items.length}` });
      return items.map(fmt);
    },

    reviewsPaginated: async (_, { product_id, page, pageSize }, ctx) => {
      checkPage(page, pageSize);
      const filter = { ...visible, product_id };
      const [total, items] = await Promise.all([
        reviews().countDocuments(filter),
        reviews().find(filter).sort({ created_at: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
      ]);
      await logGraphql(ctx, { operation: 'READ', name: 'reviewsPaginated', description: `reviewsPaginated(product_id: ${product_id}, page: ${page}, pageSize: ${pageSize}) → ${items.length} de ${total}` });
      return { total, page, pageSize, items: items.map(fmt) };
    },

    allReviews: async (_, { page, pageSize }, ctx) => {
      await requireRole(ctx, MODERATORS, 'allReviews');
      checkPage(page, pageSize);
      const filter = { quarantine: { $exists: false } };
      const [total, items] = await Promise.all([
        reviews().countDocuments(filter),
        reviews().find(filter).sort({ created_at: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray(),
      ]);
      await logGraphql(ctx, { operation: 'READ', name: 'allReviews', description: `allReviews página ${page}: ${items.length} de ${total}` });
      return { total, page, pageSize, items: items.map(fmt) };
    },

    userAddresses: async (_, { user_id }, ctx) => {
      if (ctx.actor.id !== user_id) await requireRole(ctx, MODERATORS, 'userAddresses');
      const items = await db.collection('col_users_adress').find({ user_id, status: { $ne: false }, quarantine: { $exists: false } }).toArray();
      await logGraphql(ctx, { operation: 'READ', collection: 'col_users_adress', name: 'userAddresses', description: `userAddresses(user_id: ${user_id}) → ${items.length}` });
      return items;
    },

    productRating: async (_, { product_id }, ctx) => {
      const [r] = await reviews().aggregate([
        { $match: { ...visible, product_id } },
        { $facet: {
          s: [{ $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' } } }],
          d: [{ $group: { _id: '$rating', total: { $sum: 1 } } }, { $sort: { _id: -1 } }],
        } },
      ]).toArray();
      const s = r.s[0] ?? { count: 0, average: null };
      await logGraphql(ctx, { operation: 'READ', name: 'productRating', description: `productRating(product_id: ${product_id}) → ${s.count} reseñas` });
      return { product_id, count: s.count, average: s.average === null ? null : Math.round(s.average * 100) / 100, distribution: r.d.map((x) => ({ rating: x._id, total: x.total })) };
    },

    // Vistas de la Unidad 2
    publicReviews: async (_, { product_id, limit }, ctx) => {
      const items = await db.collection('vw_public_reviews').find({ product_id }).sort({ created_at: -1 }).limit(Math.min(limit, 50)).toArray();
      await logGraphql(ctx, { operation: 'READ', collection: 'vw_public_reviews', name: 'publicReviews', description: `Vista vw_public_reviews(product_id: ${product_id}) → ${items.length}` });
      return items.map(fmt);
    },
    sellerReviewStats: async (_, { seller_id }, ctx) => {
      const items = await db.collection('vw_seller_reviews').find(seller_id ? { _id: seller_id } : {}).toArray();
      await logGraphql(ctx, { operation: 'READ', collection: 'vw_seller_reviews', name: 'sellerReviewStats', description: `Vista vw_seller_reviews → ${items.length}` });
      return items.map((x) => ({ seller_id: x._id, total: x.total, promedio: x.promedio }));
    },
  },

  Mutation: {
    createReview: async (_, args, ctx) => {
      await requireRole(ctx, ['buyer', 'common'], 'createReview');
      if (args.user_id != null && args.user_id !== ctx.actor.id) {
        await logGraphql(ctx, { operation: 'CREATE', outcome: 'DENIED', name: 'createReview', description: `Intento de crear reseña a nombre del usuario ${args.user_id}` });
        throw err('FORBIDDEN', 'No puedes crear reseñas a nombre de otro usuario');
      }
      checkRating(args.rating); checkComment(args.comment);
      await assertProduct(args.product_id);
      const dup = await reviews().findOne({ product_id: args.product_id, user_id: ctx.actor.id, status: { $in: ['published', 'hidden'] } });
      if (dup) throw err('CONFLICT', `Ya tienes una reseña de este producto (${dup._id}); usa updateReview`);
      const owner = await pool.query(`SELECT user_id FROM tbd_products_users_providers WHERE product_id = $1 AND type_ownership = 'Owner' AND status ORDER BY user_id LIMIT 1`, [args.product_id]);
      const bought = await pool.query(
        `SELECT 1 FROM tbd_order_items i JOIN tb_seller_orders so ON so.id = i.seller_order_id JOIN tbb_orders o ON o.id = so.order_id
          WHERE o.user_id = $1 AND i.product_id = $2 AND o.status_string IN ('Payed','Sended','Delivered','Attended') LIMIT 1`, [ctx.actor.id, args.product_id]);
      const now = new Date();
      const doc = {
        product_id: args.product_id, user_id: ctx.actor.id,
        ...(owner.rows[0] ? { seller_id: owner.rows[0].user_id } : {}),
        rating: args.rating, ...(args.title ? { title: args.title } : {}), comment: args.comment.trim(),
        images: [], verified_purchase: bought.rowCount > 0, status: 'published', created_at: now, updated_at: now,
      };
      const { insertedId } = await reviews().insertOne(doc);
      await logGraphql(ctx, { operation: 'CREATE', name: 'createReview', recordId: insertedId, after: doc, description: `Reseña creada vía GraphQL para el producto ${args.product_id}` });
      return fmt({ _id: insertedId, ...doc });
    },

    updateReview: async (_, { id, rating, comment, title }, ctx) => {
      await requireRole(ctx, ['buyer', 'common', 'seller', 'support', 'admin', 'superadmin'], 'updateReview');
      const _id = toId(id);
      const before = await reviews().findOne({ _id, status: { $ne: 'deleted' }, quarantine: { $exists: false } });
      if (!before) throw err('NOT_FOUND', 'Reseña no encontrada');
      if (before.user_id !== ctx.actor.id) {
        await logGraphql(ctx, { operation: 'UPDATE', outcome: 'DENIED', name: 'updateReview', recordId: _id, description: 'Intento de editar una reseña ajena' });
        throw err('FORBIDDEN', 'Solo el autor puede editar su reseña');
      }
      const set = { updated_at: new Date() };
      if (rating != null) { checkRating(rating); set.rating = rating; }
      if (comment != null) { checkComment(comment); set.comment = comment.trim(); }
      if (title != null) set.title = title;
      if (Object.keys(set).length === 1) throw err('BAD_USER_INPUT', 'Indica rating, comment o title');
      const after = await reviews().findOneAndUpdate({ _id }, { $set: set }, { returnDocument: 'after' });
      await logGraphql(ctx, { operation: 'UPDATE', name: 'updateReview', recordId: _id,
        before: { rating: before.rating, comment: before.comment, title: before.title }, after: { rating: after.rating, comment: after.comment, title: after.title },
        description: 'Reseña editada por su autor vía GraphQL' });
      return fmt(after);
    },

    moderateReview: async (_, { id, status, note }, ctx) => {
      await requireRole(ctx, MODERATORS, 'moderateReview');
      if (!['published', 'hidden'].includes(status)) throw err('BAD_USER_INPUT', 'status debe ser published o hidden');
      if (!note || note.trim().length < 3) throw err('BAD_USER_INPUT', 'note es obligatoria');
      const _id = toId(id);
      const before = await reviews().findOne({ _id, status: { $ne: 'deleted' } });
      if (!before) throw err('NOT_FOUND', 'Reseña no encontrada');
      const now = new Date();
      const after = await reviews().findOneAndUpdate({ _id }, { $set: { status, updated_at: now, moderation: { by: ctx.actor.id, role: ctx.actor.role, note: note.trim(), at: now } } }, { returnDocument: 'after' });
      await logGraphql(ctx, { operation: 'UPDATE', name: 'moderateReview', recordId: _id, before: { status: before.status }, after: { status }, description: `Reseña moderada vía GraphQL: ${status}` });
      return fmt(after);
    },

    // Baja lógica: el documento se conserva con status = deleted
    deleteReview: async (_, { id }, ctx) => {
      await requireRole(ctx, ['buyer', 'common', 'admin', 'superadmin'], 'deleteReview');
      const _id = toId(id);
      const before = await reviews().findOne({ _id, status: { $ne: 'deleted' }, quarantine: { $exists: false } });
      if (!before) throw err('NOT_FOUND', 'Reseña no encontrada');
      if (before.user_id !== ctx.actor.id && !['admin', 'superadmin'].includes(ctx.actor.role)) {
        await logGraphql(ctx, { operation: 'DELETE', outcome: 'DENIED', name: 'deleteReview', recordId: _id, description: 'Intento de borrar una reseña ajena' });
        throw err('FORBIDDEN', 'Solo el autor o un administrador puede borrar la reseña');
      }
      await reviews().updateOne({ _id }, { $set: { status: 'deleted', updated_at: new Date() } });
      await logGraphql(ctx, { operation: 'DELETE', name: 'deleteReview', recordId: _id, before: { status: before.status }, after: { status: 'deleted' }, description: 'Baja lógica de reseña vía GraphQL' });
      return true;
    },
  },
};
