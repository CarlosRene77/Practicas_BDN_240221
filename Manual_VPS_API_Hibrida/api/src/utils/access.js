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
