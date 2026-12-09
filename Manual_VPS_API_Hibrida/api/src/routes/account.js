// Recursos del usuario con sesión: /me/wishlist, /me/cart y /me/payment-methods
// Tablas: tbd_users_wishlist_products, tb_carts, tbd_carts_items, tbd_user_payment_methods
import { Router } from 'express';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { conflict, notFound, unprocessable } from '../utils/httpError.js';

export const accountRouter = Router();
// Compran: buyer y common (common se vuelve buyer en la práctica al comprar)
accountRouter.use((req, res, next) => {
  req.ctx.auditResource = req.path.startsWith('/cart') ? 'tbd_carts_items' : req.path.startsWith('/payment-methods') ? 'tbd_user_payment_methods' : 'tbd_users_wishlist_products';
  next();
});
accountRouter.use(requireRole('buyer', 'common'));

const productParam = z.object({ productId: z.coerce.number().int().positive() });

/** Producto activo con su vendedor (Owner) activo; 404 si no se puede comprar. */
async function activeOffer(db, productId, providerId) {
  const { rows } = await db.query(
    `SELECT p.id, p.name, p.current_price, p.current_stock, pp.user_id AS provider_id
       FROM tb_products p JOIN tbd_products_users_providers pp ON pp.product_id = p.id AND pp.status
      WHERE p.id = $1 AND p.status ${providerId ? 'AND pp.user_id = $2' : "AND pp.type_ownership = 'Owner'"}
      ORDER BY pp.user_id LIMIT 1`, providerId ? [productId, providerId] : [productId]);
  if (!rows[0]) throw notFound('Producto no disponible');
  return rows[0];
}

// ===================================================================== Lista de deseos
accountRouter.get('/wishlist', async (req, res) => {
  req.ctx.auditResource = 'tbd_users_wishlist_products';
  const { rows } = await query(
    `SELECT w.product_id, p.name, p.current_price, p.current_stock, p.status AS product_active, w.creation_date AS added_at
       FROM tbd_users_wishlist_products w JOIN tb_products p ON p.id = w.product_id
      WHERE w.user_id = $1 AND w.status ORDER BY w.creation_date DESC`, [req.user.id]);
  res.json({ data: rows, total: rows.length });
});

accountRouter.post('/wishlist', async (req, res) => {
  const { product_id } = validate(z.object({ product_id: z.number().int().positive() }).strict(), req.body);
  req.ctx.auditResource = 'tbd_users_wishlist_products';
  req.ctx.auditRecordId = String(product_id);
  await activeOffer({ query }, product_id);
  const row = await withAuditTx(req.ctx, async (db) => {
    // Si existía dado de baja, se reactiva
    const r = await db.query(
      `INSERT INTO tbd_users_wishlist_products (user_id, product_id) VALUES ($1,$2)
       ON CONFLICT (user_id, product_id) DO UPDATE SET status = true WHERE tbd_users_wishlist_products.status = false
       RETURNING product_id, creation_date`, [req.user.id, product_id]);
    if (!r.rowCount) throw conflict('El producto ya está en tu lista de deseos');
    return r.rows[0];
  });
  res.status(201).json(row);
});

accountRouter.delete('/wishlist/:productId', async (req, res) => {
  const { productId } = validate(productParam, req.params);
  req.ctx.auditResource = 'tbd_users_wishlist_products';
  req.ctx.auditRecordId = String(productId);
  await withAuditTx(req.ctx, async (db) => {
    const r = await db.query('UPDATE tbd_users_wishlist_products SET status = false WHERE user_id = $1 AND product_id = $2 AND status', [req.user.id, productId]);
    if (!r.rowCount) throw notFound('El producto no está en tu lista de deseos');
  });
  res.json({ product_id: productId, removed: true });
});

// ===================================================================== Carrito
async function cartId(db, userId, create) {
  const r = await db.query('SELECT id FROM tb_carts WHERE user_id = $1', [userId]);
  if (r.rows[0]) return r.rows[0].id;
  if (!create) return null;
  return (await db.query('INSERT INTO tb_carts (user_id) VALUES ($1) RETURNING id', [userId])).rows[0].id;
}

async function cartView(db, userId) {
  const id = await cartId(db, userId, false);
  if (!id) return { cart_id: null, items: [], total_items: 0, subtotal: 0 };
  const { rows } = await db.query(
    `SELECT i.product_id, i.provider_id, u.nick AS seller_nick, p.name, p.current_price AS unit_price, i.quantity,
            round(p.current_price * i.quantity, 2) AS subtotal, p.current_stock, (p.status AND pp.status) AS available
       FROM tbd_carts_items i JOIN tb_products p ON p.id = i.product_id
       JOIN tbd_products_users_providers pp ON pp.user_id = i.provider_id AND pp.product_id = i.product_id
       JOIN tb_users u ON u.id = i.provider_id
      WHERE i.cart_id = $1 ORDER BY i.creation_date`, [id]);
  return {
    cart_id: id, items: rows, total_items: rows.reduce((s, r) => s + r.quantity, 0),
    subtotal: Number(rows.filter((r) => r.available).reduce((s, r) => s + r.subtotal, 0).toFixed(2)),
    warnings: rows.filter((r) => !r.available || r.current_stock < r.quantity).map((r) => `Producto ${r.product_id}: ${!r.available ? 'ya no está disponible' : `solo hay ${r.current_stock} en existencia`}`),
  };
}

accountRouter.get('/cart', async (req, res) => {
  req.ctx.auditResource = 'tbd_carts_items';
  res.json(await cartView({ query }, req.user.id));
});

const qty = z.number().int().min(1).max(99);
accountRouter.post('/cart/items', async (req, res) => {
  const data = validate(z.object({ product_id: z.number().int().positive(), provider_id: z.number().int().positive().optional(), quantity: qty.default(1) }).strict(), req.body);
  req.ctx.auditResource = 'tbd_carts_items';
  req.ctx.auditRecordId = String(data.product_id);
  const offer = await activeOffer({ query }, data.product_id, data.provider_id);
  if (offer.provider_id === req.user.id) throw unprocessable('No puedes comprar tu propio producto');
  if (offer.current_stock < data.quantity) throw conflict(`Solo hay ${offer.current_stock} en existencia`);
  await withAuditTx(req.ctx, async (db) => {
    const id = await cartId(db, req.user.id, true);
    // Si ya estaba, suma la cantidad
    await db.query(
      `INSERT INTO tbd_carts_items (cart_id, provider_id, product_id, quantity) VALUES ($1,$2,$3,$4)
       ON CONFLICT (cart_id, provider_id, product_id) DO UPDATE SET quantity = least(tbd_carts_items.quantity + EXCLUDED.quantity, 99)`,
      [id, offer.provider_id, data.product_id, data.quantity]);
  });
  res.status(201).json(await cartView({ query }, req.user.id));
});

accountRouter.patch('/cart/items/:productId', async (req, res) => {
  const { productId } = validate(productParam, req.params);
  const { quantity } = validate(z.object({ quantity: qty }).strict(), req.body);
  req.ctx.auditResource = 'tbd_carts_items';
  req.ctx.auditRecordId = String(productId);
  await withAuditTx(req.ctx, async (db) => {
    const r = await db.query(
      `UPDATE tbd_carts_items i SET quantity = $3 FROM tb_carts c
        WHERE c.id = i.cart_id AND c.user_id = $1 AND i.product_id = $2`, [req.user.id, productId, quantity]);
    if (!r.rowCount) throw notFound('El producto no está en tu carrito');
  });
  res.json(await cartView({ query }, req.user.id));
});

accountRouter.delete('/cart/items/:productId', async (req, res) => {
  const { productId } = validate(productParam, req.params);
  req.ctx.auditResource = 'tbd_carts_items';
  req.ctx.auditRecordId = String(productId);
  await withAuditTx(req.ctx, async (db) => {
    // Borrado físico permitido: un renglón de carrito no es un registro de negocio (queda en tb_logs)
    const r = await db.query(
      `DELETE FROM tbd_carts_items i USING tb_carts c WHERE c.id = i.cart_id AND c.user_id = $1 AND i.product_id = $2`, [req.user.id, productId]);
    if (!r.rowCount) throw notFound('El producto no está en tu carrito');
  });
  res.json(await cartView({ query }, req.user.id));
});

// ===================================================================== Métodos de pago guardados
// Nunca se guarda el número de tarjeta: solo el token del proveedor y los últimos 4 dígitos.
const pmFields = {
  payment_method_type_id: z.number().int().positive(),
  provider: z.string().trim().min(2).max(60),
  provider_method_ref: z.string().trim().regex(/^tok_[A-Za-z0-9_]{6,250}$/, 'Debe ser un token del proveedor (tok_...), nunca el número de la tarjeta'),
  label: z.string().trim().min(1).max(100).optional(),
  last_four: z.string().regex(/^\d{4}$/, 'Exactamente 4 dígitos').optional(),
  is_default: z.boolean().optional(),
};
const pmView = `SELECT m.id, m.payment_method_type_id, t.code AS type_code, m.provider, m.label, m.last_four, m.is_default,
                       m.creation_date, m.last_update
                  FROM tbd_user_payment_methods m JOIN tbc_payment_methods_types t ON t.id = m.payment_method_type_id`;

accountRouter.get('/payment-methods', async (req, res) => {
  req.ctx.auditResource = 'tbd_user_payment_methods';
  const { rows } = await query(`${pmView} WHERE m.user_id = $1 AND m.status ORDER BY m.is_default DESC, m.id`, [req.user.id]);
  res.json({ data: rows, total: rows.length }); // provider_method_ref no se devuelve nunca
});

accountRouter.post('/payment-methods', async (req, res) => {
  // Si alguien manda un número de tarjeta en cualquier campo, se rechaza sin guardarlo ni registrarlo
  if (/\b\d{13,19}\b/.test(JSON.stringify(req.body ?? {}))) throw unprocessable('No envíes números de tarjeta; usa el token del proveedor');
  const data = validate(z.object(pmFields).strict(), req.body);
  req.ctx.auditResource = 'tbd_user_payment_methods';
  const t = await query('SELECT id FROM tbc_payment_methods_types WHERE id = $1 AND status', [data.payment_method_type_id]);
  if (!t.rowCount) throw unprocessable('Tipo de método de pago inexistente o inactivo', [{ field: 'payment_method_type_id', message: 'No existe' }]);
  const id = await withAuditTx(req.ctx, async (db) => {
    const count = (await db.query('SELECT count(*)::int AS n FROM tbd_user_payment_methods WHERE user_id = $1 AND status', [req.user.id])).rows[0].n;
    if (count >= 5) throw conflict('Máximo 5 métodos de pago activos');
    const isDefault = data.is_default || count === 0;
    if (isDefault) await db.query('UPDATE tbd_user_payment_methods SET is_default = false WHERE user_id = $1 AND is_default', [req.user.id]);
    return (await db.query(
      `INSERT INTO tbd_user_payment_methods (user_id, payment_method_type_id, provider, provider_method_ref, label, last_four, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [req.user.id, data.payment_method_type_id, data.provider, data.provider_method_ref, data.label ?? null, data.last_four ?? null, isDefault])).rows[0].id;
  });
  req.ctx.auditRecordId = String(id);
  res.status(201).json((await query(`${pmView} WHERE m.id = $1`, [id])).rows[0]);
});

const pmId = z.object({ id: z.coerce.number().int().positive() });
accountRouter.patch('/payment-methods/:id', async (req, res) => {
  const { id } = validate(pmId, req.params);
  const data = validate(z.object({ label: pmFields.label, is_default: z.literal(true).optional() }).strict()
    .refine((d) => Object.keys(d).length, { message: 'Envía label o is_default' }), req.body);
  req.ctx.auditResource = 'tbd_user_payment_methods';
  req.ctx.auditRecordId = String(id);
  await withAuditTx(req.ctx, async (db) => {
    const own = await db.query('SELECT 1 FROM tbd_user_payment_methods WHERE id = $1 AND user_id = $2 AND status', [id, req.user.id]);
    if (!own.rowCount) throw notFound('Método de pago no encontrado');
    if (data.is_default) await db.query('UPDATE tbd_user_payment_methods SET is_default = false WHERE user_id = $1 AND is_default AND id <> $2', [req.user.id, id]);
    await db.query('UPDATE tbd_user_payment_methods SET label = coalesce($2, label), is_default = coalesce($3, is_default) WHERE id = $1',
      [id, data.label ?? null, data.is_default ?? null]);
  });
  res.json((await query(`${pmView} WHERE m.id = $1`, [id])).rows[0]);
});

accountRouter.delete('/payment-methods/:id', async (req, res) => {
  const { id } = validate(pmId, req.params);
  req.ctx.auditResource = 'tbd_user_payment_methods';
  req.ctx.auditRecordId = String(id);
  await withAuditTx(req.ctx, async (db) => {
    // Baja lógica: los pagos anteriores siguen apuntando a este método
    const r = await db.query('UPDATE tbd_user_payment_methods SET status = false, is_default = false WHERE id = $1 AND user_id = $2 AND status', [id, req.user.id]);
    if (!r.rowCount) throw notFound('Método de pago no encontrado');
  });
  res.json({ id, removed: true });
});
