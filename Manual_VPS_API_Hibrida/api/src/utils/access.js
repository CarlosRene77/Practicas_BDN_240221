import { forbidden, notFound } from './httpError.js';

export const isAdmin = (user) => user && ['admin', 'superadmin'].includes(user.role);

/**
 * Producto propio del vendedor: tiene relación Owner activa en tbd_products_users_providers.
 */
export async function sellerOwnsProduct(db, sellerId, productId) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM tbd_products_users_providers
      WHERE user_id = $1 AND product_id = $2 AND type_ownership = 'Owner' AND status`,
    [sellerId, productId],
  );
  return rowCount > 0;
}

/** Lanza 404 si no existe, 403 si existe pero no es del vendedor (y el usuario no es admin). */
export async function assertCanManageProduct(db, user, productId) {
  const { rows } = await db.query('SELECT id, status FROM tb_products WHERE id = $1', [productId]);
  if (!rows[0]) throw notFound('Producto no encontrado');
  if (isAdmin(user)) return rows[0];
  if (user.role === 'seller' && await sellerOwnsProduct(db, user.id, productId)) return rows[0];
  throw forbidden('Solo el vendedor dueño del producto o un administrador puede modificarlo');
}

/** Usuario de negocio en SQL (para validar referencias desde MongoDB). */
export async function getSqlUser(db, userId) {
  const { rows } = await db.query('SELECT id, role, status FROM tb_users WHERE id = $1', [userId]);
  return rows[0];
}

/**
 * Pedido + quién puede verlo:
 *  - admin, superadmin, support: todo el pedido
 *  - comprador dueño: todo su pedido
 *  - vendedor con un sub-pedido en ese pedido: solo sus sub-pedidos
 * A cualquier otro se le responde 404 (no se revela que el pedido existe).
 */
export async function getOrderAccess(db, user, orderId) {
  const { rows } = await db.query('SELECT id, order_key, user_id, address_id, total_products, total_cost, status_string, status, creation_date, last_update FROM tbb_orders WHERE id = $1', [orderId]);
  const order = rows[0];
  if (!order) throw notFound('Pedido no encontrado');
  if (['admin', 'superadmin', 'support'].includes(user?.role)) return { order, scope: 'all', sellerOrderIds: null };
  if (user && order.user_id === user.id) return { order, scope: 'buyer', sellerOrderIds: null };
  if (user?.role === 'seller') {
    const so = await db.query('SELECT id FROM tb_seller_orders WHERE order_id = $1 AND seller_id = $2', [orderId, user.id]);
    if (so.rowCount) return { order, scope: 'seller', sellerOrderIds: so.rows.map((r) => r.id) };
  }
  throw notFound('Pedido no encontrado');
}
