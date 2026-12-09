import { Router } from 'express';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { notFound, unprocessable } from '../utils/httpError.js';
import { isAdmin, assertCanManageProduct } from '../utils/access.js';
import { col, toApi, isMongoUnavailable, notQuarantined } from '../db/mongo.js';
import { logMongo } from '../services/mongoAudit.js';

export const productsRouter = Router();

// Solo se permite ordenar por estas columnas (evita inyección SQL en ORDER BY)
const SORTS = { name: 'p.name', price: 'p.current_price', created: 'p.creation_date', id: 'p.id' };

const listSchema = paginationSchema.extend({
  q: z.string().trim().min(2).max(100).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  min_price: z.coerce.number().min(0).optional(),
  max_price: z.coerce.number().min(0).optional(),
  seller_id: z.coerce.number().int().positive().optional(),
  include_inactive: z.enum(['true', 'false']).transform((v) => v === 'true').default(false),
  sort: z.enum(Object.keys(SORTS)).default('id'),
  order: z.enum(['asc', 'desc']).default('asc'),
}).refine((v) => v.min_price === undefined || v.max_price === undefined || v.min_price <= v.max_price,
  { message: 'min_price no puede ser mayor que max_price', path: ['min_price'] });

const PUBLIC_FIELDS = 'p.id, p.sku, p.name, p.description, p.current_price, p.current_stock, p.status';

// Catálogo público: visible para todos, incluido el visitante sin sesión.
productsRouter.get('/', async (req, res) => {
  const f = validate(listSchema, req.query);
  const where = [];
  const params = [];
  // Los productos dados de baja solo los ve un administrador o el vendedor que filtra los suyos
  const ownList = req.user?.role === 'seller' && f.seller_id === req.user.id;
  if (!(f.include_inactive && (isAdmin(req.user) || ownList))) where.push('p.status = true');
  if (f.seller_id) { params.push(f.seller_id); where.push(`EXISTS (SELECT 1 FROM tbd_products_users_providers x WHERE x.product_id = p.id AND x.user_id = $${params.length} AND x.status)`); }
  if (f.q) { params.push(`%${f.q}%`); where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`); }
  if (f.category_id) { params.push(f.category_id); where.push(`EXISTS (SELECT 1 FROM tbd_products_categories pc WHERE pc.product_id = p.id AND pc.category_id = $${params.length} AND pc.status)`); }
  if (f.min_price !== undefined) { params.push(f.min_price); where.push(`p.current_price >= $${params.length}`); }
  if (f.max_price !== undefined) { params.push(f.max_price); where.push(`p.current_price <= $${params.length}`); }
  const whereSql = where.length ? where.join(' AND ') : 'true';

  const total = (await query(`SELECT count(*) AS n FROM tb_products p WHERE ${whereSql}`, params)).rows[0].n;
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS} FROM tb_products p WHERE ${whereSql}
      ORDER BY ${SORTS[f.sort]} ${f.order}, p.id ${f.order}
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  req.ctx.auditResource = 'tb_products';
  req.ctx.auditDescription = `Consulta de catálogo: ${rows.length} de ${total} productos (página ${f.page})`;
  res.json({ data: rows, meta: pageMeta(f, total) });
});

productsRouter.get('/:id', async (req, res) => {
  const { id } = validate(z.object({ id: z.coerce.number().int().positive() }), req.params);
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS},
            COALESCE((SELECT json_agg(json_build_object('id', c.id, 'name', c.name))
                        FROM tbd_products_categories pc JOIN tbc_categories c ON c.id = pc.category_id
                       WHERE pc.product_id = p.id AND pc.status), '[]') AS categories
       FROM tb_products p WHERE p.id = $1`,
    [id],
  );
  req.ctx.auditResource = 'tb_products';
  req.ctx.auditRecordId = String(id);
  if (!rows[0] || (!rows[0].status && !isAdmin(req.user))) throw notFound('Producto no encontrado');
  res.json(await withSellers(rows[0]));
});

// GET /products/:id/detail · HÍBRIDO: producto (PostgreSQL) + reseñas, promedio y conteo (MongoDB)
productsRouter.get('/:id/detail', async (req, res) => {
  const { id } = validate(z.object({ id: z.coerce.number().int().positive() }), req.params);
  req.ctx.auditResource = 'tb_products+col_products_reviews';
  req.ctx.auditRecordId = String(id);
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS},
            COALESCE((SELECT json_agg(json_build_object('id', c.id, 'name', c.name))
                        FROM tbd_products_categories pc JOIN tbc_categories c ON c.id = pc.category_id
                       WHERE pc.product_id = p.id AND pc.status), '[]') AS categories
       FROM tb_products p WHERE p.id = $1`, [id]);
  if (!rows[0] || (!rows[0].status && !isAdmin(req.user))) throw notFound('Producto no encontrado');
  const detail = { ...(await withSellers(rows[0])), reviews: null, partial: false, unavailable: [] };
  try {
    const match = { product_id: id, status: 'published', ...notQuarantined };
    const [agg] = await col.reviews().aggregate([
      { $match: match },
      { $facet: {
        summary: [{ $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' }, verified: { $sum: { $cond: ['$verified_purchase', 1, 0] } } } }],
        distribution: [{ $group: { _id: '$rating', n: { $sum: 1 } } }, { $sort: { _id: -1 } }],
        latest: [{ $sort: { created_at: -1 } }, { $limit: 5 }],
      } },
    ]).toArray();
    const s = agg.summary[0] ?? { count: 0, average: null, verified: 0 };
    detail.reviews = {
      count: s.count,
      average_rating: s.average === null ? null : Math.round(s.average * 100) / 100,
      verified_purchases: s.verified,
      distribution: Object.fromEntries([5, 4, 3, 2, 1].map((r) => [r, agg.distribution.find((d) => d._id === r)?.n ?? 0])),
      latest: agg.latest.map(toApi),
    };
    await logMongo(req.ctx, { collection: 'col_products_reviews', operation: 'READ', description: `Detalle híbrido del producto ${id}: ${s.count} reseña(s), promedio ${detail.reviews.average_rating}` });
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    detail.partial = true;
    detail.unavailable.push('mongodb');
    req.ctx.auditDescription = `Detalle del producto ${id} PARCIAL: MongoDB no disponible`;
  }
  res.json(detail);
});

async function withSellers(product) {
  const { rows } = await query(
    `SELECT u.id, u.nick, x.type_ownership FROM tbd_products_users_providers x
       JOIN tb_users u ON u.id = x.user_id WHERE x.product_id = $1 AND x.status ORDER BY x.type_ownership, u.id`,
    [product.id]);
  return { ...product, sellers: rows };
}

async function assertCategories(db, ids) {
  if (!ids?.length) return;
  const { rows } = await db.query('SELECT id FROM tbc_categories WHERE id = ANY($1) AND status', [ids]);
  const found = new Set(rows.map((r) => r.id));
  const missing = ids.filter((i) => !found.has(i));
  if (missing.length) throw unprocessable('Categorías inexistentes o inactivas', missing.map((m) => ({ field: 'category_ids', message: `La categoría ${m} no existe` })));
}

async function setCategories(db, productId, ids) {
  await db.query('UPDATE tbd_products_categories SET status = false WHERE product_id = $1 AND status AND NOT (category_id = ANY($2))', [productId, ids]);
  await db.query(
    `INSERT INTO tbd_products_categories (category_id, product_id)
     SELECT unnest($2::int[]), $1
     ON CONFLICT (category_id, product_id) DO UPDATE SET status = true WHERE tbd_products_categories.status = false`,
    [productId, ids]);
}

async function fetchProduct(db, id) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_FIELDS},
            COALESCE((SELECT json_agg(pc.category_id ORDER BY pc.category_id) FROM tbd_products_categories pc
                       WHERE pc.product_id = p.id AND pc.status), '[]') AS category_ids
       FROM tb_products p WHERE p.id = $1`, [id]);
  return rows[0];
}

// ---------------------------------------------------------------------
// POST /products · seller (queda como dueño), admin, superadmin (indican seller_id)
// ---------------------------------------------------------------------
const money = z.number().min(0, 'No puede ser negativo').max(99999999.99).multipleOf(0.01, 'Máximo 2 decimales');
const createSchema = z.object({
  sku: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9-_]+$/, 'Solo letras, números, guion y guion bajo'),
  name: z.string().trim().min(3).max(250),
  description: z.string().trim().max(5000).nullable().optional(),
  current_price: money,
  current_stock: z.number().int().min(0),
  category_ids: z.array(z.number().int().positive()).min(1, 'Al menos una categoría').max(10),
  seller_id: z.number().int().positive().optional(),
}).strict();

productsRouter.post('/', requireRole('seller', 'admin', 'superadmin'), async (req, res) => {
  const data = validate(createSchema, req.body);
  req.ctx.auditResource = 'tb_products';
  let sellerId = req.user.id;
  if (req.user.role === 'seller') {
    if (data.seller_id && data.seller_id !== req.user.id) throw unprocessable('Un vendedor solo puede crear productos propios', [{ field: 'seller_id', message: 'Debe ser tu propio id u omitirse' }]);
  } else {
    if (!data.seller_id) throw unprocessable('Indica seller_id (el vendedor dueño del producto)', [{ field: 'seller_id', message: 'Obligatorio para administradores' }]);
    sellerId = data.seller_id;
  }
  const product = await withAuditTx(req.ctx, async (db) => {
    const s = await db.query(`SELECT 1 FROM tb_users WHERE id = $1 AND role = 'seller' AND status`, [sellerId]);
    if (!s.rowCount) throw unprocessable('El vendedor no existe, no está activo o no tiene rol seller', [{ field: 'seller_id', message: 'Vendedor inválido' }]);
    const cats = [...new Set(data.category_ids)];
    await assertCategories(db, cats);
    const { rows } = await db.query(
      `INSERT INTO tb_products (sku, name, description, current_price, current_stock)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [data.sku, data.name, data.description ?? null, data.current_price, data.current_stock]);
    const id = rows[0].id;
    await db.query(
      `INSERT INTO tbd_products_users_providers (user_id, product_id, type_ownership, available_date) VALUES ($1, $2, 'Owner', now())`,
      [sellerId, id]);
    await setCategories(db, id, cats);
    return fetchProduct(db, id);
  });
  req.ctx.auditRecordId = String(product.id);
  res.status(201).json(await withSellers(product));
});

// ---------------------------------------------------------------------
// PATCH /products/:id · vendedor dueño, admin, superadmin
// ---------------------------------------------------------------------
const patchSchema = z.object({
  name: z.string().trim().min(3).max(250).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  current_price: money.optional(),
  current_stock: z.number().int().min(0).optional(),
  status: z.boolean().optional(),
  category_ids: z.array(z.number().int().positive()).min(1).max(10).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, { message: 'Envía al menos un campo' });

const idParam = z.object({ id: z.coerce.number().int().positive() });

productsRouter.patch('/:id', requireRole('seller', 'admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(patchSchema, req.body);
  req.ctx.auditResource = 'tb_products';
  req.ctx.auditRecordId = String(id);
  const product = await withAuditTx(req.ctx, async (db) => {
    await assertCanManageProduct(db, req.user, id);
    const { category_ids: cats, ...fields } = data;
    const keys = Object.keys(fields);
    if (keys.length) {
      await db.query(`UPDATE tb_products SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`,
        [id, ...keys.map((k) => fields[k])]);
    }
    if (cats) { const unique = [...new Set(cats)]; await assertCategories(db, unique); await setCategories(db, id, unique); }
    return fetchProduct(db, id);
  });
  res.json(product);
});

// ---------------------------------------------------------------------
// DELETE /products/:id · vendedor dueño, admin, superadmin · BAJA LÓGICA
// No se borra físicamente: puede estar en pedidos, carritos y reseñas.
// ---------------------------------------------------------------------
productsRouter.delete('/:id', requireRole('seller', 'admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tb_products';
  req.ctx.auditRecordId = String(id);
  const product = await withAuditTx(req.ctx, async (db) => {
    await assertCanManageProduct(db, req.user, id);
    await db.query('UPDATE tb_products SET status = false WHERE id = $1 AND status', [id]);
    return fetchProduct(db, id);
  });
  res.json({ message: 'Producto dado de baja (baja lógica)', product });
});
