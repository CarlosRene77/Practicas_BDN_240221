// Simulación masiva de actividad (solo superadmin).
// Genera usuarios, productos y pedidos COMPLETOS (21 tablas de negocio + 3 colecciones)
// con nombres realistas de los catálogos tbc_gen_* y datos de Faker.
// Todo queda auditado con el mismo job_id: triggers SQL (source = simulation) y col_logs.
import { randomUUID } from 'node:crypto';
import { Faker, es_MX, es, en_US, en, base } from '@faker-js/faker';
import bcrypt from 'bcryptjs';
import { pool, withAuditTx } from '../db/pg.js';
import { col, isMongoUnavailable } from '../db/mongo.js';
import { logEvent } from './audit.js';
import { logMongo } from './mongoAudit.js';
import { SQL_TO_TRACKING, newTrackingDoc } from './tracking.js';

export const LIMITS = { users: 500, products: 1000, orders: 1000, total: 2000 };
const jobs = new Map(); // job_id -> estado (en memoria; el resumen final queda en la bitácora)
let running = null;

export const getJob = (id) => jobs.get(id);
export const listJobs = () => [...jobs.values()].sort((a, b) => b.created_at - a.created_at);
export const runningJob = () => (running ? jobs.get(running) : null);

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const pick = (f, rows) => f.helpers.weightedArrayElement(rows.map((r) => ({ weight: r.weight, value: r })));

/** País por defecto: el que tenga más nombres activos en el catálogo. */
export async function defaultCountry() {
  const { rows } = await pool.query(`SELECT country_code FROM tbc_gen_given_names WHERE status
    GROUP BY 1 ORDER BY count(*) DESC LIMIT 1`);
  return rows[0]?.country_code ?? 'MX';
}

// Datos que dependen del país (dirección, lada, trato)
const COUNTRY = {
  US: { locale: [en_US, en, base], phone: (a, f) => `+1 ${a} ${f.string.numeric(3)} ${f.string.numeric(4)}`, name: 'Estados Unidos',
    lat: [26, 48], lng: [-122, -71], title: { Hombre: 'Mr.', Mujer: 'Ms.' } },
  MX: { locale: [es_MX, es, base], phone: (a, f) => `+52 ${a} ${f.string.numeric(3)} ${f.string.numeric(4)}`, name: 'México',
    lat: [15, 32], lng: [-116, -87], title: { Hombre: 'Sr.', Mujer: 'Sra.' } },
};

/** Catálogos del generador (tbc_gen_*) activos del país indicado. */
export async function loadCatalogs(country) {
  country = country ?? await defaultCountry();
  const q = (sql) => pool.query(sql, [country]).then((r) => r.rows);
  const [given, family, domains, areas, categories, payTypes] = await Promise.all([
    q('SELECT name, gender, birth_year_from, birth_year_to, weight FROM tbc_gen_given_names WHERE country_code = $1 AND status'),
    q('SELECT name, weight FROM tbc_gen_family_names WHERE country_code = $1 AND status'),
    q('SELECT domain, weight FROM tbc_gen_email_domains WHERE country_code = $1 AND status'),
    q('SELECT area_code, weight FROM tbc_gen_phone_area_codes WHERE country_code = $1 AND status'),
    pool.query('SELECT id FROM tbc_categories WHERE status').then((r) => r.rows.map((x) => x.id)),
    pool.query('SELECT id, code FROM tbc_payment_methods_types WHERE status').then((r) => r.rows),
  ]);
  return { country, given, family, domains, areas, categories, payTypes };
}

/**
 * Crea el job y lo ejecuta en segundo plano. Devuelve el estado inicial (la ruta responde 202).
 * ctx: contexto de la solicitud que lo pidió (actor superadmin, request_id, ip).
 */
export function startJob(reqCtx, params) {
  const id = `job-${randomUUID()}`;
  const seed = params.seed ?? Math.floor(Math.random() * 2 ** 31);
  const job = {
    job_id: id, status: 'queued', params: { ...params, seed },
    requested_by: { id: reqCtx.actor.id, role: reqCtx.actor.role }, request_id: reqCtx.requestId,
    created_at: new Date(), started_at: null, finished_at: null, duration_ms: null,
    progress: { users: 0, products: 0, orders: 0 },
    created: {}, mongo: {}, errors: { count: 0, samples: [] }, cancel_requested: false,
  };
  jobs.set(id, job);
  running = id;
  const ctx = {
    requestId: null, jobId: id, source: 'simulation', actor: reqCtx.actor, ip: reqCtx.ip,
    method: 'POST', endpoint: '/api/v1/simulation/jobs',
  };
  setImmediate(() => run(job, ctx).finally(() => { running = null; }));
  return job;
}

export function cancelJob(id) {
  const job = jobs.get(id);
  if (job && ['queued', 'running'].includes(job.status)) job.cancel_requested = true;
  return job;
}

function inc(obj, key, n = 1) { obj[key] = (obj[key] || 0) + n; }

async function run(job, ctx) {
  job.status = 'running';
  job.started_at = new Date();
  const f = new Faker({ locale: [es_MX, es, base] }); // productos y reseñas en español
  f.seed(job.params.seed);
  const short = job.job_id.slice(4, 10);
  await logEvent(ctx, { operation: 'SIMULATION', outcome: 'PENDING', resource: 'simulation', source: 'simulation',
    recordId: job.job_id, description: `Simulación iniciada: ${JSON.stringify(job.params)}` });

  try {
    const cat = await loadCatalogs(job.params.country);
    if (!cat.given.length || !cat.family.length) throw new Error(`Los catálogos tbc_gen_* no tienen datos del país ${cat.country}`);
    job.params.country = cat.country;
    const cfg = COUNTRY[cat.country] ?? COUNTRY.MX;
    cat.cfg = cfg;
    cat.fp = new Faker({ locale: cfg.locale }); // personas y domicilios según el país del catálogo
    cat.fp.seed(job.params.seed + 1);
    // Contraseña inutilizable (nadie la conoce): las cuentas simuladas no pueden iniciar sesión
    const deadHash = await bcrypt.hash(randomUUID(), 10);
    const state = { buyers: [], sellers: [], products: [] };

    // ---------------------------------------------------------- 1) usuarios
    const nSellers = job.params.users ? Math.max(job.params.products ? 1 : 0, Math.round(job.params.users * 0.2)) : 0;
    for (let i = 1; i <= job.params.users && !job.cancel_requested; i++) {
      await step(job, () => createUser(f, cat, ctx, job, { n: i, short, seller: i <= nSellers, deadHash }, state));
      job.progress.users = i;
    }
    // Si no se crearon usuarios en este job, usa los de simulaciones anteriores
    if (!state.sellers.length && (job.params.products || job.params.orders)) {
      state.sellers = (await pool.query(`SELECT id FROM tb_users WHERE role = 'seller' AND status AND nick LIKE 'sim\\_%' ORDER BY random() LIMIT 50`)).rows.map((r) => r.id);
    }
    if (!state.buyers.length && job.params.orders) {
      const r = await pool.query(`SELECT u.id, a.id AS address_id, m.id AS pm_id FROM tb_users u
        JOIN tb_user_addresses a ON a.user_id = u.id AND a.is_default
        LEFT JOIN tbd_user_payment_methods m ON m.user_id = u.id AND m.is_default
        WHERE u.role = 'buyer' AND u.status AND u.nick LIKE 'sim\\_%' ORDER BY random() LIMIT 200`);
      state.buyers = r.rows.map((x) => ({ id: x.id, addressId: x.address_id, pmId: x.pm_id }));
    }

    // ---------------------------------------------------------- 2) productos
    if (job.params.products && !state.sellers.length) throw new Error('No hay vendedores simulados: incluye users en la simulación');
    for (let i = 1; i <= job.params.products && !job.cancel_requested; i++) {
      await step(job, () => createProduct(f, cat, ctx, job, { n: i, short, sellerId: f.helpers.arrayElement(state.sellers) }, state));
      job.progress.products = i;
    }
    if (job.params.products && state.buyers.length) {
      await step(job, () => fillWishlistsAndCarts(f, ctx, job, state));
    }
    if (!state.products.length && job.params.orders) {
      state.products = (await pool.query(`SELECT p.id, p.name, p.current_price AS price, pp.user_id AS seller_id
        FROM tb_products p JOIN tbd_products_users_providers pp ON pp.product_id = p.id AND pp.status
        WHERE p.status AND p.sku LIKE 'SIM-%' AND p.current_stock > 5 ORDER BY random() LIMIT 300`)).rows;
    }

    // ---------------------------------------------------------- 3) pedidos
    if (job.params.orders && (!state.buyers.length || !state.products.length)) {
      throw new Error('No hay compradores o productos simulados para generar pedidos');
    }
    for (let i = 1; i <= job.params.orders && !job.cancel_requested; i++) {
      await step(job, () => createOrder(f, ctx, job, { n: i, short }, state));
      job.progress.orders = i;
    }
    job.status = job.cancel_requested ? 'canceled' : (job.errors.count ? 'completed_with_errors' : 'completed');
  } catch (err) {
    job.status = 'failed';
    job.errors.count += 1;
    job.errors.samples.push(err.message);
  }

  job.finished_at = new Date();
  running = null;
  job.duration_ms = job.finished_at - job.started_at;
  const totalOps = job.progress.users + job.progress.products + job.progress.orders;
  job.throughput_per_s = job.duration_ms ? Number((totalOps / (job.duration_ms / 1000)).toFixed(2)) : null;
  const summary = { status: job.status, progress: job.progress, created: job.created, mongo: job.mongo, errors: job.errors.count, duration_ms: job.duration_ms };
  await logEvent(ctx, { operation: 'SIMULATION', outcome: job.status === 'failed' ? 'ERROR' : 'SUCCESS', resource: 'simulation',
    source: 'simulation', recordId: job.job_id, durationMs: job.duration_ms,
    description: `Simulación ${job.status}: ${JSON.stringify(summary)}`.slice(0, 2000) });
  await logMongo(ctx, { collection: 'simulation', operation: 'SIMULATION', recordId: job.job_id, after: summary,
    outcome: job.status === 'failed' ? 'ERROR' : 'SUCCESS', durationMs: job.duration_ms,
    description: `Resumen de la simulación ${job.job_id}` });
}

/** Ejecuta una unidad de trabajo; un error no detiene el job (se cuenta), salvo si PostgreSQL cayó. */
async function step(job, fn) {
  try {
    await fn();
  } catch (err) {
    job.errors.count += 1;
    if (job.errors.samples.length < 10) job.errors.samples.push(String(err.message).split('\n')[0].slice(0, 200));
    if (/ECONNREFUSED|Connection terminated|timeout exceeded when trying to connect/i.test(err.message)) throw err;
    if (job.errors.count > 50) throw new Error('Demasiados errores; la simulación se detuvo');
  }
}

/** Inserta en MongoDB sin detener la simulación si MongoDB no responde (se reporta en mongo.unavailable). */
async function mongoInsert(job, ctx, collection, doc, description) {
  // Si MongoDB no respondió hace poco, no se espera otra vez (cada intento tarda ~3 s)
  if (job.mongoDownUntil && Date.now() < job.mongoDownUntil) { inc(job.mongo, 'unavailable'); return; }
  try {
    const { insertedId } = await col[collection]().insertOne({ ...doc, simulated: true, job_id: job.job_id });
    inc(job.mongo, collection);
    const name = { addresses: 'col_users_adress', reviews: 'col_products_reviews', tracking: 'col_shipment_tracking' }[collection];
    await logMongo(ctx, { collection: name, operation: 'CREATE', recordId: insertedId, after: doc, description });
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    inc(job.mongo, 'unavailable');
    job.mongoDownUntil = Date.now() + 30000;
  }
}

// ------------------------------------------------------------------------------------------
async function createUser(f, cat, ctx, job, { n, short, seller, deadHash }, state) {
  const g = pick(f, cat.given);
  const fam1 = pick(f, cat.family).name; const fam2 = pick(f, cat.family).name;
  const yFrom = Math.max(g.birth_year_from, 1950); const yTo = Math.min(g.birth_year_to, 2006);
  const year = yFrom <= yTo ? f.number.int({ min: yFrom, max: yTo }) : f.number.int({ min: 1960, max: 2005 });
  const birth = `${year}-${String(f.number.int({ min: 1, max: 12 })).padStart(2, '0')}-${String(f.number.int({ min: 1, max: 28 })).padStart(2, '0')}`;
  const first = g.name.split(' ')[0];
  const domain = pick(f, cat.domains).domain;
  const num = String(n).padStart(4, '0');
  const email = `sim.${slug(first)}.${slug(fam1)}.${short}${num}@${domain}`.slice(0, 100);
  const nick = `sim_${short}_${num}_${slug(first).slice(0, 12)}`;
  const fp = cat.fp; const cfg = cat.cfg;
  const phone = cfg.phone(pick(f, cat.areas).area_code, f);
  const addr = {
    street: fp.location.street(), ext: String(f.number.int({ min: 1, max: 2500 })),
    neighborhood: cat.country === 'MX' ? `Col. ${f.helpers.arrayElement(['Centro', 'Del Valle', 'Las Flores', 'San José', 'Jardines'])}` : `${fp.location.county()}`,
    city: fp.location.city(), state: fp.location.state(), zip: f.string.numeric(5),
    lat: f.location.latitude({ min: cfg.lat[0], max: cfg.lat[1], precision: 6 }), lng: f.location.longitude({ min: cfg.lng[0], max: cfg.lng[1], precision: 6 }),
  };
  const fullName = cat.country === 'MX' ? `${g.name} ${fam1} ${fam2}` : `${g.name} ${fam1}`;

  const out = await withAuditTx(ctx, async (c) => {
    const u = (await c.query(
      `INSERT INTO tb_users (email, nick, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id`,
      [email, nick, deadHash, seller ? 'seller' : 'buyer'])).rows[0];
    await c.query(
      `INSERT INTO tb_people (user_id, courtesy_title, given_names, family_names, birth_date, gender, country_code, phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [u.id, cfg.title[g.gender] ?? null, g.name, cat.country === 'MX' ? `${fam1} ${fam2}` : fam1, birth, g.gender, cat.country, phone]);
    const a = (await c.query(
      `INSERT INTO tb_user_addresses (user_id, address_label, recipient_name, recipient_phone, latitude, longitude, is_default)
       VALUES ($1,'Casa',$2,$3,$4,$5,true) RETURNING id`, [u.id, fullName, phone, addr.lat, addr.lng])).rows[0];
    // Componentes jerárquicos: país > estado > municipio > colonia > calle > número; CP cuelga de la colonia
    let parent = null; let colonia = null;
    for (const [type, value] of [['country', cfg.name], ['state', addr.state], ['municipality', addr.city],
      ['neighborhood', addr.neighborhood], ['street', addr.street], ['exterior_number', addr.ext]]) {
      parent = (await c.query(`INSERT INTO tbd_address_components (address_id, value, component_type, address_sup_id)
        VALUES ($1,$2,$3,$4) RETURNING id`, [a.id, value, type, parent])).rows[0].id;
      if (type === 'neighborhood') colonia = parent;
    }
    await c.query(`INSERT INTO tbd_address_components (address_id, value, component_type, address_sup_id) VALUES ($1,$2,'postal_code',$3)`,
      [a.id, addr.zip, colonia]);
    let pmId = null;
    if (!seller) {
      await c.query('INSERT INTO tb_carts (user_id) VALUES ($1)', [u.id]);
      const type = f.helpers.arrayElement(cat.payTypes);
      const card = ['DEBIT_CARD', 'CREDIT_CARD'].includes(type.code);
      pmId = (await c.query(`INSERT INTO tbd_user_payment_methods (user_id, payment_method_type_id, provider, provider_method_ref, label, last_four, is_default)
        VALUES ($1,$2,$3,$4,$5,$6,true) RETURNING id`,
      [u.id, type.id, card ? 'BANCO_SIMULADO' : type.code, `tok_sim_${randomUUID().replace(/-/g, '')}`,
        card ? `Tarjeta ${f.helpers.arrayElement(['Visa', 'Mastercard'])}` : type.code, card ? f.string.numeric(4) : null])).rows[0].id;
    }
    return { id: u.id, addressId: a.id, pmId };
  });
  inc(job.created, 'tb_users'); inc(job.created, 'tb_people'); inc(job.created, 'tb_user_addresses'); inc(job.created, 'tbd_address_components', 7);
  if (seller) state.sellers.push(out.id);
  else { state.buyers.push(out); inc(job.created, 'tb_carts'); inc(job.created, 'tbd_user_payment_methods'); }

  const now = new Date();
  await mongoInsert(job, ctx, 'addresses', {
    user_id: out.id, label: 'Casa', recipient_name: fullName, phone, street: addr.street, ext_number: addr.ext,
    neighborhood: addr.neighborhood, city: addr.city, state: addr.state, zip: addr.zip, country: cat.country,
    location: { lat: addr.lat, lng: addr.lng }, is_default: true, status: true, created_at: now, updated_at: now,
  }, `Domicilio simulado para el usuario ${out.id}`);
}

// Generador propio de productos en español (Faker no trae descripciones de producto en español)
const TIPOS = ['Audífonos inalámbricos', 'Mochila urbana', 'Lámpara de escritorio', 'Cafetera de goteo', 'Teclado mecánico', 'Botella térmica',
  'Silla ergonómica', 'Reloj deportivo', 'Bocina portátil', 'Cuaderno profesional', 'Sartén antiadherente', 'Juego de toallas',
  'Mouse óptico', 'Licuadora', 'Tenis para correr', 'Chamarra impermeable', 'Organizador de cocina', 'Cargador rápido USB-C',
  'Termo para café', 'Set de brochas', 'Ventilador de torre', 'Almohada viscoelástica', 'Funda para laptop', 'Bicicleta estática'];
const MATERIALES = ['de acero inoxidable', 'de aluminio', 'de algodón', 'de bambú', 'de piel sintética', 'de vidrio templado', 'de plástico reciclado'];
const COLORES = ['negro', 'blanco', 'azul marino', 'gris', 'rojo', 'verde olivo', 'rosa palo'];
const ADJ = ['Premium', 'Básico', 'Pro', 'Eco', 'Plus', 'Compacto', 'Deluxe', 'Clásico'];
function productText(f) {
  const tipo = f.helpers.arrayElement(TIPOS); const mat = f.helpers.arrayElement(MATERIALES); const color = f.helpers.arrayElement(COLORES);
  return {
    name: `${tipo} ${f.helpers.arrayElement(ADJ)} ${color}`,
    description: `${tipo} ${mat}, color ${color}. ${f.helpers.arrayElement(['Ideal para uso diario.', 'Garantía de 12 meses.', 'Diseño ligero y resistente.', 'Incluye estuche.', 'Fácil de limpiar.'])}`,
  };
}
async function createProduct(f, cat, ctx, job, { n, short, sellerId }, state) {
  const { name, description } = productText(f);
  const price = Number(f.commerce.price({ min: 49, max: 4999, dec: 2 }));
  const sku = `SIM-${short.toUpperCase()}-${String(n).padStart(5, '0')}`;
  const p = await withAuditTx(ctx, async (c) => {
    const r = (await c.query(`INSERT INTO tb_products (sku, name, description, current_price, current_stock)
      VALUES ($1,$2,$3,$4,$5) RETURNING id`, [sku, name, description, price, f.number.int({ min: 20, max: 300 })])).rows[0];
    for (const catId of f.helpers.arrayElements(cat.categories, { min: 1, max: 2 })) {
      await c.query('INSERT INTO tbd_products_categories (category_id, product_id) VALUES ($1,$2)', [catId, r.id]);
      inc(job.created, 'tbd_products_categories');
    }
    await c.query(`INSERT INTO tbd_products_users_providers (user_id, product_id, type_ownership, available_date)
      VALUES ($1,$2,'Owner', now())`, [sellerId, r.id]);
    return r;
  });
  inc(job.created, 'tb_products'); inc(job.created, 'tbd_products_users_providers');
  state.products.push({ id: p.id, name, price, seller_id: sellerId });
}

async function fillWishlistsAndCarts(f, ctx, job, state) {
  await withAuditTx(ctx, async (c) => {
    for (const b of f.helpers.arrayElements(state.buyers, Math.ceil(state.buyers.length / 2))) {
      for (const p of f.helpers.arrayElements(state.products, { min: 1, max: Math.min(3, state.products.length) })) {
        await c.query(`INSERT INTO tbd_users_wishlist_products (user_id, product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [b.id, p.id]);
        inc(job.created, 'tbd_users_wishlist_products');
      }
      const p = f.helpers.arrayElement(state.products);
      await c.query(`INSERT INTO tbd_carts_items (cart_id, provider_id, product_id, quantity)
        SELECT id, $2, $3, $4 FROM tb_carts WHERE user_id = $1 ON CONFLICT DO NOTHING`, [b.id, p.seller_id, p.id, f.number.int({ min: 1, max: 3 })]);
      inc(job.created, 'tbd_carts_items');
    }
  });
}

// Distribución de estados finales de los pedidos simulados
const OUTCOMES = [
  { weight: 15, value: { order: 'Registered', pay: 'Pending', ship: 'Pending' } },
  { weight: 20, value: { order: 'Payed', pay: 'Paid', ship: 'LabelCreated' } },
  { weight: 25, value: { order: 'Sended', pay: 'Paid', ship: 'InTransit' } },
  { weight: 30, value: { order: 'Delivered', pay: 'Paid', ship: 'Delivered' } },
  { weight: 10, value: { order: 'Canceled', pay: 'Refunded', ship: 'Failed' } },
];
const SELLER_STATUS = { Pending: 'Pending', LabelCreated: 'Preparing', InTransit: 'Sent', Delivered: 'Delivered', Failed: 'Canceled' };
const COMMENTS = ['Llegó a tiempo y en buen estado.', 'Buena calidad por el precio.', 'Cumple con lo que promete.',
  'El empaque venía un poco dañado, pero el producto bien.', 'Excelente, lo volvería a comprar.', 'Tardó más de lo esperado.'];

async function createOrder(f, ctx, job, { n, short }, state) {
  const buyer = f.helpers.arrayElement(state.buyers);
  const outcome = f.helpers.weightedArrayElement(OUTCOMES);
  const lines = f.helpers.arrayElements(state.products, { min: 1, max: Math.min(3, state.products.length) })
    .map((p) => ({ ...p, qty: f.number.int({ min: 1, max: 3 }) }));
  const bySeller = Map.groupBy(lines, (l) => l.seller_id);
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const shipping = 99;
  const orderKey = `sim-${short}-${String(n).padStart(5, '0')}`;
  const shippedAt = ['InTransit', 'Delivered'].includes(outcome.ship) ? f.date.recent({ days: 10 }) : null;

  const res = await withAuditTx(ctx, async (c) => {
    const o = (await c.query(`INSERT INTO tbb_orders (order_key, user_id, address_id, total_products, total_cost, status_string)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [orderKey, buyer.id, buyer.addressId, lines.reduce((s, l) => s + l.qty, 0), total + shipping * bySeller.size, outcome.order])).rows[0];
    const shipments = [];
    for (const [sellerId, items] of bySeller) {
      const sub = items.reduce((s, l) => s + l.qty * l.price, 0);
      const so = (await c.query(`INSERT INTO tb_seller_orders (order_id, seller_id, subtotal, shipping_cost, fulfillment_status)
        VALUES ($1,$2,$3,$4,$5) RETURNING id`, [o.id, sellerId, sub, shipping, SELLER_STATUS[outcome.ship]])).rows[0];
      for (const l of items) {
        await c.query(`INSERT INTO tbd_order_items (seller_order_id, product_id, provider_id, product_name, quantity, unit_price)
          VALUES ($1,$2,$3,$4,$5,$6)`, [so.id, l.id, sellerId, l.name, l.qty, l.price]);
        const upd = await c.query('UPDATE tb_products SET current_stock = current_stock - $2 WHERE id = $1 AND current_stock >= $2', [l.id, l.qty]);
        if (!upd.rowCount) throw new Error(`Sin existencias del producto ${l.id}`);
        if (outcome.order === 'Canceled') await c.query('UPDATE tb_products SET current_stock = current_stock + $2 WHERE id = $1', [l.id, l.qty]);
        inc(job.created, 'tbd_order_items');
      }
      const sh = (await c.query(`INSERT INTO tb_shipments (seller_order_id, carrier, tracking_number, shipment_status, shipped_at, estimated_delivery, delivered_at)
        VALUES ($1,$2,$3,$4,$5::timestamp,$6::timestamp,$7::timestamp) RETURNING id`,
      [so.id, f.helpers.arrayElement(['Estafeta', 'DHL', 'FedEx', 'Paquetería Simulada']), `SIM${f.string.numeric(12)}`, outcome.ship,
        shippedAt, shippedAt ? new Date(shippedAt.getTime() + 4 * 864e5) : null,
        outcome.ship === 'Delivered' ? new Date(shippedAt.getTime() + 3 * 864e5) : null])).rows[0];
      shipments.push({ orderId: o.id, sellerOrderId: so.id, shipmentId: sh.id, buyerId: buyer.id, sellerId });
      inc(job.created, 'tb_seller_orders'); inc(job.created, 'tb_shipments');
    }
    // Pago y transacciones
    const amount = total + shipping * bySeller.size;
    const pay = (await c.query(`INSERT INTO tb_payments (order_id, user_payment_method_id, amount, payment_method, provider, provider_reference, payment_status, paid_date)
      VALUES ($1,$2,$3,'Card','BANCO_SIMULADO',$4,$5,$6) RETURNING id`,
    [o.id, buyer.pmId, amount, `sim_${randomUUID()}`, outcome.pay, outcome.pay === 'Pending' ? null : new Date()])).rows[0];
    inc(job.created, 'tb_payments');
    const events = outcome.pay === 'Pending' ? ['Created'] : outcome.pay === 'Paid' ? ['Created', 'Authorized', 'Captured'] : ['Created', 'Authorized', 'Captured', 'Refunded'];
    for (const ev of events) {
      await c.query(`INSERT INTO tb_payment_transactions (payment_id, event_type, amount, event_reference) VALUES ($1,$2,$3,$4)`,
        [pay.id, ev, amount, `sim_evt_${randomUUID().slice(0, 8)}`]);
      inc(job.created, 'tb_payment_transactions');
    }
    if (outcome.order === 'Canceled') {
      await c.query(`INSERT INTO tb_order_cancellations (order_id, requested_by, reason, cancellation_status, refund_required, resolution_notes)
        VALUES ($1,$2,$3,'Completed',true,'Reembolso total (simulación)')`, [o.id, buyer.id, f.helpers.arrayElement(['Ya no lo necesito', 'Encontré mejor precio', 'Demora en el envío'])]);
      await c.query(`INSERT INTO tb_refunds (payment_id, amount, refund_status, reason, provider_reference, processed_at)
        VALUES ($1,$2,'Completed','Cancelación del pedido',$3, now())`, [pay.id, amount, `sim_ref_${randomUUID().slice(0, 12)}`]);
      inc(job.created, 'tb_order_cancellations'); inc(job.created, 'tb_refunds');
    }
    return { orderId: o.id, shipments };
  });
  inc(job.created, 'tbb_orders');

  // MongoDB: seguimiento de cada envío y, si se entregó, reseña verificada
  for (const s of res.shipments) {
    const status = SQL_TO_TRACKING[outcome.ship];
    await mongoInsert(job, ctx, 'tracking', newTrackingDoc({ ...s, ctx, status, description: `Simulación: envío en estado ${status}` }),
      `Seguimiento simulado del pedido ${s.orderId}, envío ${s.shipmentId}`);
  }
  if (outcome.order === 'Delivered' && f.datatype.boolean({ probability: 0.6 })) {
    const l = lines[0];
    const exists = await col.reviews().countDocuments({ product_id: l.id, user_id: buyer.id, status: 'published' }).catch(() => 1);
    if (!exists) {
      const now = new Date();
      await mongoInsert(job, ctx, 'reviews', {
        product_id: l.id, user_id: buyer.id, seller_id: l.seller_id, rating: f.helpers.weightedArrayElement([
          { weight: 5, value: 5 }, { weight: 4, value: 4 }, { weight: 2, value: 3 }, { weight: 1, value: 2 }, { weight: 1, value: 1 }]),
        title: f.helpers.arrayElement(['Muy bueno', 'Recomendado', 'Regular', 'Buena compra']), comment: f.helpers.arrayElement(COMMENTS),
        images: [], verified_purchase: true, status: 'published', created_at: now, updated_at: now,
      }, `Reseña simulada del producto ${l.id}`);
    }
  }
}

/** Totales de datos simulados en ambos motores. */
export async function simulationStats() {
  const { rows: [s] } = await pool.query(`SELECT
      (SELECT count(*) FROM tb_users WHERE nick LIKE 'sim\\_%')::int AS users,
      (SELECT count(*) FROM tb_users WHERE nick LIKE 'sim\\_%' AND role = 'seller')::int AS sellers,
      (SELECT count(*) FROM tb_users WHERE nick LIKE 'sim\\_%' AND role = 'buyer')::int AS buyers,
      (SELECT count(*) FROM tb_products WHERE sku LIKE 'SIM-%')::int AS products,
      (SELECT count(*) FROM tbb_orders WHERE order_key LIKE 'sim-%')::int AS orders,
      (SELECT coalesce(sum(total_cost),0) FROM tbb_orders WHERE order_key LIKE 'sim-%' AND status_string <> 'Canceled') AS sales_total`);
  const { rows: byStatus } = await pool.query(`SELECT status_string AS status, count(*)::int AS total
      FROM tbb_orders WHERE order_key LIKE 'sim-%' GROUP BY 1 ORDER BY 2 DESC`);
  const { rows: logs } = await pool.query(`SELECT table_name, count(*)::int AS total FROM tb_logs
      WHERE source = 'simulation' GROUP BY 1 ORDER BY 2 DESC`);
  let mongo;
  try {
    const [a, r, t, l] = await Promise.all([col.addresses().countDocuments({ simulated: true }), col.reviews().countDocuments({ simulated: true }),
      col.tracking().countDocuments({ simulated: true }), col.logs().countDocuments({ source: 'simulation' })]);
    mongo = { status: 'ok', col_users_adress: a, col_products_reviews: r, col_shipment_tracking: t, col_logs: l };
  } catch (err) {
    if (!isMongoUnavailable(err)) throw err;
    mongo = { status: 'unavailable' };
  }
  return { postgresql: { ...s, orders_by_status: byStatus, audit_events_by_table: logs }, mongodb: mongo };
}
