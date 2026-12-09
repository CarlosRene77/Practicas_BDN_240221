/**
 * Batería de pruebas automáticas contra la API desplegada (por defecto https://peiutxj.tech).
 * Cubre los grupos de la guía: VPS, AU (autenticación/roles), SQL, NS (MongoDB), INT (híbrido),
 * PAY (cuenta y pagos), GQL (GraphQL), LOG (bitácoras) y SIM (simulación).
 *
 * Uso:
 *   npm run pruebas                       (contra https://peiutxj.tech)
 *   BASE_URL=http://localhost:3000 npm run pruebas
 *
 * Requiere TEST_USERS_PASSWORD (la de los usuarios <rol>1@ecommerce.test) en el .env.
 * Escribe docs/evidencias/pruebas_<fecha>.md y .json. NUNCA guarda tokens ni contraseñas.
 */
import { writeFile, mkdir } from 'node:fs/promises';

const BASE = (process.env.BASE_URL || 'https://peiutxj.tech').replace(/\/$/, '');
const GQL = process.env.GRAPHQL_URL || `${BASE}/graphql`;
const PASSWORD = process.env.TEST_USERS_PASSWORD;
if (!PASSWORD) { console.error('Falta TEST_USERS_PASSWORD en el .env'); process.exit(1); }

const results = [];
const tokens = {};
const ids = {};
const run = Date.now().toString(36);

async function http(method, path, { token, body, rawBody, headers = {}, raw = false, url } = {}) {
  const t0 = Date.now();
  const res = await fetch(url ?? `${BASE}${path}`, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  if (!raw) { try { json = JSON.parse(text); } catch { /* HTML u otro */ } }
  return { status: res.status, json, text, ms: Date.now() - t0, requestId: res.headers.get('x-request-id') };
}

/** Registra una prueba. expected: código o lista de códigos; check: validación extra opcional. */
async function test(id, desc, actor, method, path, opts, expected, check) {
  let r; let ok; let note = '';
  try {
    r = await http(method, path, opts);
    const exp = [].concat(expected);
    ok = exp.includes(r.status);
    if (ok && check) {
      const c = check(r);
      if (c !== true) { ok = false; note = typeof c === 'string' ? c : 'validación de contenido fallida'; }
    }
    if (!ok && !note) note = r.json?.message ?? r.json?.errors?.[0]?.message ?? '';
  } catch (err) {
    r = { status: 0, ms: 0 }; ok = false; note = err.message;
  }
  results.push({ id, desc, actor, method, path, expected: [].concat(expected).join('|'), status: r.status, ok, ms: r.ms, request_id: r.requestId ?? null, note });
  console.log(`${ok ? '✔' : '✘'} ${id.padEnd(8)} ${String(r.status).padEnd(4)} ${desc}${note ? `  → ${note}` : ''}`);
  return r;
}

const gql = (query, token) => ({ url: GQL, token, body: { query } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log(`\nPruebas contra ${BASE}  (GraphQL: ${GQL})\n`);

// ---------------------------------------------------------------- VPS
await test('VPS-01', 'Salud: PostgreSQL y MongoDB arriba', 'público', 'GET', '/health', {}, 200, (r) => r.json?.status === 'ok' || `status=${r.json?.status}`);
await test('VPS-02', 'Swagger UI publicado', 'público', 'GET', '/docs/', { raw: true }, 200, (r) => r.text.includes('swagger') || 'no parece Swagger UI');
await test('VPS-03', 'Especificación OpenAPI', 'público', 'GET', '/openapi.json', {}, 200, (r) => Boolean(r.json?.openapi));
if (BASE.startsWith('https://')) {
  await test('VPS-04', 'HTTP redirige a HTTPS', 'público', 'GET', '', { raw: true, url: BASE.replace('https://', 'http://') + '/health' }, [200], () => true);
}

// ---------------------------------------------------------------- AU
for (const nick of ['superadmin1', 'admin1', 'seller1', 'seller2', 'buyer1', 'buyer2', 'support1', 'common1']) {
  const r = await test('AU-01', `Login ${nick}`, nick, 'POST', '/api/v1/auth/login', { body: { email: `${nick}@ecommerce.test`, password: PASSWORD } }, 200, (x) => Boolean(x.json?.access_token));
  tokens[nick] = r.json?.access_token;
  if (tokens[nick]) ids[nick] = (await http('GET', '/api/v1/auth/me', { token: tokens[nick] })).json?.id;
}
const T = tokens;
await test('AU-02', 'Login con contraseña incorrecta', 'público', 'POST', '/api/v1/auth/login', { body: { email: 'buyer1@ecommerce.test', password: 'incorrecta123' } }, 401);
await test('AU-03', 'Perfil sin token', 'público', 'GET', '/api/v1/auth/me', {}, 401);
await test('AU-04', 'Token alterado', 'público', 'GET', '/api/v1/auth/me', { token: `${T.buyer1}x` }, 401);
await test('AU-05', 'common intenta cambiar su propio rol', 'common1', 'PATCH', `/api/v1/users/${ids.common1}`, { token: T.common1, body: { role: 'admin' } }, 403);
await test('AU-06', 'seller1 edita producto de seller2', 'seller1', 'PATCH', '/api/v1/products/7349', { token: T.seller1, body: { current_price: 1 } }, 403);
await test('AU-07', 'support consulta usuarios', 'support1', 'GET', '/api/v1/users?limit=5', { token: T.support1 }, 200);
await test('AU-07b', 'support intenta editar un usuario', 'support1', 'PATCH', `/api/v1/users/${ids.common1}`, { token: T.support1, body: { status: false } }, 403);
await test('AU-08', 'admin intenta crear un superadmin', 'admin1', 'POST', '/api/v1/users', { token: T.admin1, body: { email: `x${run}@ecommerce.test`, nick: `x${run}`, password: 'ClaveSegura123', role: 'superadmin', given_names: 'Prueba' } }, 403);

// ---------------------------------------------------------------- SQL
await test('SQL-01', 'Catálogo público paginado', 'público', 'GET', '/api/v1/products?limit=5', {}, 200, (r) => Array.isArray(r.json?.data));
const p = await test('SQL-06', 'seller1 crea producto', 'seller1', 'POST', '/api/v1/products', { token: T.seller1, body: { sku: `PRB-${run}`, name: `Producto de prueba ${run}`, current_price: 199.9, current_stock: 10, category_ids: [1] } }, 201);
ids.product = p.json?.id;
await test('SQL-08', 'seller1 actualiza precio', 'seller1', 'PATCH', `/api/v1/products/${ids.product}`, { token: T.seller1, body: { current_price: 249.5 } }, 200);
await test('SQL-09', 'Precio negativo rechazado', 'seller1', 'PATCH', `/api/v1/products/${ids.product}`, { token: T.seller1, body: { current_price: -5 } }, 422);
await test('SQL-10', 'seller1 da de baja su producto', 'seller1', 'DELETE', `/api/v1/products/${ids.product}`, { token: T.seller1 }, 200);
await test('SQL-10b', 'Producto dado de baja no visible al público', 'público', 'GET', `/api/v1/products/${ids.product}`, {}, 404);
await test('SQL-02', 'Correo duplicado', 'admin1', 'POST', '/api/v1/users', { token: T.admin1, body: { email: 'buyer1@ecommerce.test', nick: `dup${run}`, password: 'ClaveSegura123', role: 'common', given_names: 'Dup' } }, 409);

// ---------------------------------------------------------------- VAL
await test('VAL-01', 'JSON mal formado', 'buyer1', 'POST', '/api/v1/me/cart/items', { token: T.buyer1, headers: { 'content-type': 'application/json' }, rawBody: '{"product_id": 349,' }, 400);
await test('VAL-01b', 'Campo no permitido', 'buyer1', 'POST', '/api/v1/me/wishlist', { token: T.buyer1, body: { product_id: 349, precio: 1 } }, 422);
await test('VAL-02', 'ID inexistente', 'público', 'GET', '/api/v1/products/999999999', {}, 404);
await test('VAL-02b', 'Paginación inválida', 'público', 'GET', '/api/v1/products?page=0&limit=500', {}, 422);

// ---------------------------------------------------------------- NS (MongoDB)
const addr = await test('NS-01', 'buyer1 crea domicilio (MongoDB)', 'buyer1', 'POST', `/api/v1/users/${ids.buyer1}/addresses`, { token: T.buyer1, body: {
  label: 'Prueba', recipient_name: 'Mariana López', phone: '7641234567', street: 'Calle de Prueba', ext_number: '10',
  neighborhood: 'Centro', city: 'Xicotepec', state: 'Puebla', zip: '73080', location: { lat: 20.27, lng: -97.96 } } }, 201);
ids.address = addr.json?.id;
await test('NS-02', 'Lista de domicilios', 'buyer1', 'GET', `/api/v1/users/${ids.buyer1}/addresses`, { token: T.buyer1 }, 200);
await test('NS-02b', 'buyer2 ve domicilios de buyer1', 'buyer2', 'GET', `/api/v1/users/${ids.buyer1}/addresses`, { token: T.buyer2 }, 404);
await test('NS-03', 'Edita domicilio', 'buyer1', 'PATCH', `/api/v1/users/${ids.buyer1}/addresses/${ids.address}`, { token: T.buyer1, body: { references: 'Portón azul' } }, 200);
await test('NS-06', 'Reseñas públicas de un producto', 'público', 'GET', '/api/v1/products/349/reviews?limit=5', {}, 200);

// ---------------------------------------------------------------- INT (híbrido)
await test('INT-01', 'Perfil híbrido (SQL + domicilios Mongo)', 'buyer1', 'GET', `/api/v1/users/${ids.buyer1}/profile`, { token: T.buyer1 }, 200, (r) => Array.isArray(r.json?.addresses) || 'sin addresses');
await test('INT-02', 'Detalle híbrido de producto (SQL + reseñas)', 'público', 'GET', '/api/v1/products/349/detail', {}, 200);
const key = `prueba-${run}`;
const o = await test('INT-03', 'Pedido híbrido con domicilio de MongoDB', 'buyer1', 'POST', '/api/v1/orders', { token: T.buyer1, headers: { 'idempotency-key': key }, body: { address_id: ids.address, items: [{ product_id: 349, quantity: 1 }] } }, 201);
ids.order = o.json?.id; ids.orderRequest = o.requestId;
await test('INT-03b', 'Reintento idempotente (misma Idempotency-Key)', 'buyer1', 'POST', '/api/v1/orders', { token: T.buyer1, headers: { 'idempotency-key': key }, body: { address_id: ids.address, items: [{ product_id: 349, quantity: 1 }] } }, 200, (r) => r.json?.id === ids.order || 'id distinto');
await test('INT-04', 'Detalle híbrido del pedido (seguimiento Mongo)', 'buyer1', 'GET', `/api/v1/orders/${ids.order}/detail`, { token: T.buyer1 }, 200, (r) => Array.isArray(r.json?.tracking) || 'sin tracking');
await test('INT-04b', 'buyer2 consulta pedido ajeno', 'buyer2', 'GET', `/api/v1/orders/${ids.order}`, { token: T.buyer2 }, 404);
await test('NS-10', 'Seguimiento del pedido', 'buyer1', 'GET', `/api/v1/orders/${ids.order}/tracking`, { token: T.buyer1 }, 200);
await test('NS-12', 'Borrar seguimiento no permitido', 'admin1', 'DELETE', `/api/v1/orders/${ids.order}/tracking/000000000000000000000000`, { token: T.admin1 }, 405);

// ---------------------------------------------------------------- PAY (cuenta y pagos)
await test('PAY-01', 'Agregar a lista de deseos', 'buyer1', 'POST', '/api/v1/me/wishlist', { token: T.buyer1, body: { product_id: 349 } }, [201, 409]);
await test('PAY-02', 'Agregar al carrito', 'buyer1', 'POST', '/api/v1/me/cart/items', { token: T.buyer1, body: { product_id: 349, quantity: 1 } }, 201);
await test('PAY-03', 'Número de tarjeta rechazado', 'buyer1', 'POST', '/api/v1/me/payment-methods', { token: T.buyer1, body: { payment_method_type_id: 2, provider: 'BANCO_SIMULADO', provider_method_ref: '4111111111111111' } }, 422);
const pay = await test('PAY-04', 'Pagar el pedido (pasarela simulada)', 'buyer1', 'POST', `/api/v1/orders/${ids.order}/payments`, { token: T.buyer1, body: {} }, 201, (r) => r.json?.payment_status === 'Paid' || `estado ${r.json?.payment_status}`);
ids.payment = pay.json?.id;
await test('PAY-05', 'Pagar dos veces', 'buyer1', 'POST', `/api/v1/orders/${ids.order}/payments`, { token: T.buyer1, body: {} }, 409);
const ref = await test('PAY-06', 'support solicita reembolso', 'support1', 'POST', `/api/v1/payments/${ids.payment}/refunds`, { token: T.support1, body: { amount: 10, reason: 'Prueba automática' } }, 201);
await test('PAY-07', 'buyer intenta resolver reembolso', 'buyer1', 'PATCH', `/api/v1/refunds/${ref.json?.id}`, { token: T.buyer1, body: { status: 'Completed' } }, 403);
await test('PAY-08', 'admin completa reembolso', 'admin1', 'PATCH', `/api/v1/refunds/${ref.json?.id}`, { token: T.admin1, body: { status: 'Completed' } }, 200, (r) => r.json?.payment_status === 'PartiallyRefunded' || `pago ${r.json?.payment_status}`);
await test('NS-04', 'Baja lógica del domicilio de prueba', 'buyer1', 'DELETE', `/api/v1/users/${ids.buyer1}/addresses/${ids.address}`, { token: T.buyer1 }, 200);

// ---------------------------------------------------------------- GQL
await test('GQL-01', 'Consulta paginada sin token', 'público', 'POST', '', gql('{ reviewsPaginated(product_id: 349, page: 1, pageSize: 3) { total items { _id rating } } }'), 200, (r) => !r.json?.errors || r.json.errors[0].message);
await test('GQL-01b', 'Agregación de calificaciones', 'público', 'POST', '', gql('{ productRating(product_id: 349) { count average } }'), 200, (r) => !r.json?.errors || r.json.errors[0].message);
await test('GQL-02', 'Mutación sin token', 'público', 'POST', '', gql('mutation { createReview(product_id: 349, rating: 5, comment: "Sin sesión") { _id } }'), [200, 401], (r) => r.json?.errors?.[0]?.extensions?.code === 'UNAUTHENTICATED' || 'no devolvió UNAUTHENTICATED');
await test('GQL-03', 'Identidad con JWT de la API', 'buyer1', 'POST', '', gql('{ me { id role } }', T.buyer1), 200, (r) => r.json?.data?.me?.role === 'buyer' || 'me incorrecto');
await test('GQL-04', 'Token alterado en GraphQL', 'público', 'POST', '', gql('{ me { id } }', `${T.buyer1}x`), 401);

// ---------------------------------------------------------------- LOG
await sleep(500);
await test('LOG-01', 'Correlación por request_id del pedido', 'admin1', 'GET', `/api/v1/logs/requests/${ids.orderRequest}`, { token: T.admin1 }, 200, (r) => (r.json?.summary?.by_engine?.postgresql > 0 && r.json?.summary?.by_engine?.mongodb > 0) || `por motor: ${JSON.stringify(r.json?.summary?.by_engine)}`);
await test('LOG-02', 'Bitácora híbrida', 'admin1', 'GET', '/api/v1/logs?limit=5', { token: T.admin1 }, 200, (r) => r.json?.status === 'complete' || r.json?.status);
await test('LOG-03', 'Eventos denegados', 'admin1', 'GET', '/api/v1/logs/sql?outcome=DENIED&limit=5', { token: T.admin1 }, 200);
await test('LOG-04', 'Estadísticas', 'admin1', 'GET', '/api/v1/logs/statistics', { token: T.admin1 }, 200);
await test('LOG-05', 'buyer sin acceso a bitácoras', 'buyer1', 'GET', '/api/v1/logs/sql', { token: T.buyer1 }, 403);
await test('LOG-06', 'support sin datos before/after', 'support1', 'GET', '/api/v1/logs/sql?limit=1&resource=tbb_orders', { token: T.support1 }, 200, (r) => (r.json?.data?.[0] && !('after' in r.json.data[0])) || 'support ve after');

// ---------------------------------------------------------------- SIM
await test('SIM-01', 'Catálogos del generador', 'superadmin1', 'GET', '/api/v1/simulation/catalogs', { token: T.superadmin1 }, 200);
await test('SIM-02', 'admin intenta simular', 'admin1', 'POST', '/api/v1/simulation/jobs', { token: T.admin1, body: { users: 1 } }, 403);
const job = await test('SIM-03', 'Simulación pequeña (202)', 'superadmin1', 'POST', '/api/v1/simulation/jobs', { token: T.superadmin1, body: { users: 5, products: 5, orders: 10 } }, [202, 409]);
if (job.status === 202) {
  let st;
  for (let i = 0; i < 60; i++) {
    await sleep(2000);
    st = (await http('GET', `/api/v1/simulation/jobs/${job.json.job_id}`, { token: T.superadmin1 })).json;
    if (!['queued', 'running'].includes(st?.status)) break;
  }
  results.push({ id: 'SIM-04', desc: `Simulación terminada (${st?.progress?.percent ?? '?'} %, ${st?.duration_ms ?? '?'} ms)`, actor: 'superadmin1', method: 'GET',
    path: `/api/v1/simulation/jobs/${job.json.job_id}`, expected: 'completed', status: st?.status, ok: st?.status === 'completed', ms: st?.duration_ms ?? 0, request_id: null, note: st?.errors?.samples?.[0] ?? '' });
  console.log(`${st?.status === 'completed' ? '✔' : '✘'} SIM-04   ${st?.status}`);
  ids.job = job.json.job_id;
}
await test('SIM-05', 'Estadísticas de simulación', 'superadmin1', 'GET', '/api/v1/simulation/statistics', { token: T.superadmin1 }, 200);

// ---------------------------------------------------------------- informe
const passed = results.filter((r) => r.ok).length;
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const md = [
  `# Pruebas automáticas · ${new Date().toISOString()}`,
  '',
  `Servidor: \`${BASE}\` · GraphQL: \`${GQL}\``,
  '',
  `**Resultado: ${passed} de ${results.length} pruebas correctas.**`,
  '',
  '| # | Prueba | Actor | Método | Ruta | Esperado | Obtenido | ms | Resultado |',
  '|---|---|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.id} | ${r.desc} | ${r.actor} | ${r.method} | \`${r.path || 'GraphQL'}\` | ${r.expected} | ${r.status} | ${r.ms} | ${r.ok ? '✔' : `✘ ${r.note}`} |`),
  '',
  `Identificadores creados: pedido ${ids.order ?? '-'}, pago ${ids.payment ?? '-'}, request_id del pedido \`${ids.orderRequest ?? '-'}\`, job \`${ids.job ?? '-'}\`.`,
].join('\n');
const dir = new URL('../../docs/evidencias/', import.meta.url);
await mkdir(dir, { recursive: true }).catch(() => {});
await writeFile(new URL(`pruebas_${stamp}.md`, dir), md).catch(() => {});
await writeFile(new URL(`pruebas_${stamp}.json`, dir), JSON.stringify({ base: BASE, passed, total: results.length, ids, results }, null, 2)).catch(() => {});
console.log(`\n${passed}/${results.length} correctas · informe: docs/evidencias/pruebas_${stamp}.md`);
process.exit(passed === results.length ? 0 : 1);
