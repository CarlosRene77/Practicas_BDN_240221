/**
 * Crea (o actualiza) las identidades de prueba de la API: una por rol
 * autenticado y dos del mismo rol para seller y buyer (pruebas de recursos ajenos).
 *
 * Uso:  npm run usuarios:prueba
 * La contraseña sale de la variable TEST_USERS_PASSWORD del .env (no se guarda en Git).
 * Se puede ejecutar varias veces: si el usuario existe, actualiza rol y contraseña.
 */
import bcrypt from 'bcryptjs';
import { pool, withAuditTx } from '../src/db/pg.js';

const PASSWORD = process.env.TEST_USERS_PASSWORD;
if (!PASSWORD || PASSWORD.length < 8) {
  console.error('Define TEST_USERS_PASSWORD (mínimo 8 caracteres) en tu .env');
  process.exit(1);
}

const USERS = [
  { nick: 'superadmin1', role: 'superadmin', given: 'Sofía', family: 'Admin Total' },
  { nick: 'admin1', role: 'admin', given: 'Andrés', family: 'Operaciones' },
  { nick: 'seller1', role: 'seller', given: 'Valeria', family: 'Vendedora Uno' },
  { nick: 'seller2', role: 'seller', given: 'Ricardo', family: 'Vendedor Dos' },
  { nick: 'buyer1', role: 'buyer', given: 'Mariana', family: 'Compradora Uno' },
  { nick: 'buyer2', role: 'buyer', given: 'Diego', family: 'Comprador Dos' },
  { nick: 'support1', role: 'support', given: 'Lucía', family: 'Soporte' },
  { nick: 'common1', role: 'common', given: 'Jorge', family: 'Usuario Común' },
];

const ctx = { requestId: `setup-${Date.now()}`, actor: { id: null, role: 'technical' }, source: 'api',
  method: 'SCRIPT', endpoint: 'scripts/crear_usuarios_prueba.js' };

const hash = await bcrypt.hash(PASSWORD, 10);
const created = await withAuditTx(ctx, async (client) => {
  const out = [];
  for (const u of USERS) {
    const email = `${u.nick}@ecommerce.test`;
    const { rows } = await client.query(
      `INSERT INTO tb_users (email, nick, password_hash, password_scheme, role)
       VALUES ($1, $2, $3, 'bcrypt', $4)
       ON CONFLICT (email) DO UPDATE
          SET password_hash = EXCLUDED.password_hash, password_scheme = 'bcrypt',
              role = EXCLUDED.role, status = true, token_version = tb_users.token_version + 1
       RETURNING id`,
      [email, u.nick, hash, u.role],
    );
    const id = rows[0].id;
    await client.query(
      `INSERT INTO tb_people (user_id, given_names, family_names, country_code)
       VALUES ($1, $2, $3, 'MX') ON CONFLICT (user_id) DO NOTHING`,
      [id, u.given, u.family],
    );
    out.push({ id, email, role: u.role });
  }

  // Cada vendedor de prueba recibe 15 productos propios (de los que no tienen dueño)
  for (const nick of ['seller1', 'seller2']) {
    const sellerId = out.find((o) => o.email.startsWith(nick)).id;
    await client.query(
      `INSERT INTO tbd_products_users_providers (user_id, product_id, type_ownership, available_date)
       SELECT $1, p.id, 'Owner', now()
         FROM tb_products p
        WHERE NOT EXISTS (SELECT 1 FROM tbd_products_users_providers x WHERE x.product_id = p.id)
        ORDER BY p.id LIMIT 15
       ON CONFLICT DO NOTHING`,
      [sellerId],
    );
  }
  return out;
});

console.table(created);
const owned = await pool.query(
  `SELECT u.nick, count(*) AS productos, min(x.product_id) AS primer_producto
     FROM tbd_products_users_providers x JOIN tb_users u ON u.id = x.user_id
    WHERE u.nick IN ('seller1','seller2') GROUP BY u.nick ORDER BY u.nick`,
);
console.table(owned.rows);
await pool.end();
