// =====================================================================
// MongoDB · Unidad 3 · Actualización de la base `ecommerce` (Unidad 2)
//
// Qué hace (no borra documentos; se puede ejecutar varias veces):
//  1. col_users_adress: un usuario puede tener VARIOS domicilios
//     (se quita el índice único por user_id) y se agregan campos opcionales.
//  2. col_products_reviews: campos de moderación y baja lógica; una reseña
//     activa por usuario y producto.
//  3. col_shipment_tracking: varios envíos por pedido (pedido dividido por
//     vendedor): índice único (order_id, shipment_id) en lugar de order_id.
//  4. col_logs: formato común con tb_logs (request_id, actor, rol, outcome...)
//     conservando los documentos de la Unidad 2.
//  5. Vista vw_logs_denied: reconoce el formato anterior y el nuevo.
//  6. Rol rol_api y usuario técnico api_ecommerce (mínimo privilegio) para la
//     API REST, y rol_graphql / graphql_ecommerce para el servicio GraphQL.
//     Ninguno puede modificar ni borrar col_logs ni borrar documentos.
//
// validationLevel "moderate": los documentos nuevos y los que se modifiquen
// deben cumplir el esquema; los antiguos que no lo cumplan se conservan tal cual.
//
// Ejecutar como root, con terminal interactiva (pide las contraseñas nuevas):
//   sudo docker cp 01_actualizar_u3.js mongodb_u2:/tmp/
//   sudo docker exec -it mongodb_u2 sh -c 'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --file /tmp/01_actualizar_u3.js'
// =====================================================================
const dbx = db.getSiblingDB('ecommerce');
const ok = (m) => print('  [OK] ' + m);
const info = (m) => print('  [..] ' + m);

function dropIndexIfExists(col, name) {
  if (dbx.getCollection(col).getIndexes().some((i) => i.name === name)) {
    dbx.getCollection(col).dropIndex(name);
    ok(`${col}: índice ${name} eliminado`);
  }
}
function ensureIndex(col, key, opts) {
  dbx.getCollection(col).createIndex(key, opts);
  ok(`${col}: índice ${opts.name}`);
}

const nullable = (t) => ({ bsonType: [t, 'null'] });

// ---------------------------------------------------------------------
print('\n1) col_users_adress');
dbx.runCommand({
  collMod: 'col_users_adress',
  validationLevel: 'moderate',
  validationAction: 'error',
  validator: { $jsonSchema: {
    bsonType: 'object',
    required: ['user_id', 'street', 'city', 'state', 'zip', 'country'],
    properties: {
      user_id: { bsonType: 'int', minimum: 1, description: 'tb_users.id (se valida en la API)' },
      label: { bsonType: 'string', maxLength: 60, description: 'Casa, Trabajo...' },
      recipient_name: { bsonType: 'string', maxLength: 150 },
      phone: { bsonType: 'string', maxLength: 25 },
      street: { bsonType: 'string', minLength: 3, maxLength: 200 },
      ext_number: { bsonType: 'string', maxLength: 20 },
      int_number: { bsonType: 'string', maxLength: 20 },
      neighborhood: { bsonType: 'string', maxLength: 120 },
      city: { bsonType: 'string', minLength: 2, maxLength: 120 },
      state: { bsonType: 'string', minLength: 2, maxLength: 120 },
      zip: { bsonType: 'string', pattern: '^[0-9]{5}$' },
      country: { bsonType: 'string', pattern: '^[A-Z]{2}$' },
      references: { bsonType: 'string', maxLength: 500 },
      location: { bsonType: 'object', properties: { lat: { bsonType: ['double', 'int'] }, lng: { bsonType: ['double', 'int'] } } },
      is_default: { bsonType: 'bool' },
      status: { bsonType: 'bool', description: 'false = dado de baja (baja lógica)' },
      created_at: { bsonType: 'date' },
      updated_at: { bsonType: 'date' },
      quarantine: { bsonType: 'object', description: 'Marcado como huérfano por la reconciliación SQL–NoSQL' },
    },
  } },
});
ok('validador actualizado');
dropIndexIfExists('col_users_adress', 'user_id_1');
ensureIndex('col_users_adress', { user_id: 1, status: 1, is_default: -1 }, { name: 'user_status_default' });
const addrFix = dbx.col_users_adress.updateMany({ status: { $exists: false } }, { $set: { status: true } });
ok(`status = true en ${addrFix.modifiedCount} domicilios existentes`);

// ---------------------------------------------------------------------
print('\n2) col_products_reviews');
dbx.runCommand({
  collMod: 'col_products_reviews',
  validationLevel: 'moderate',
  validationAction: 'error',
  validator: { $jsonSchema: {
    bsonType: 'object',
    required: ['product_id', 'user_id', 'rating', 'comment', 'created_at'],
    properties: {
      product_id: { bsonType: 'int', minimum: 1, description: 'tb_products.id' },
      user_id: { bsonType: 'int', minimum: 1, description: 'tb_users.id del autor' },
      seller_id: { bsonType: 'int', minimum: 1 },
      rating: { bsonType: 'int', minimum: 1, maximum: 5 },
      title: { bsonType: 'string', maxLength: 120 },
      comment: { bsonType: 'string', minLength: 3, maxLength: 2000 },
      images: { bsonType: 'array', maxItems: 5, items: { bsonType: 'string' } },
      verified_purchase: { bsonType: 'bool' },
      status: { enum: ['published', 'hidden', 'deleted'], description: 'hidden = moderada; deleted = baja lógica' },
      moderation: { bsonType: 'object', properties: { by: { bsonType: 'int' }, role: { bsonType: 'string' }, note: { bsonType: 'string' }, at: { bsonType: 'date' } } },
      created_at: { bsonType: 'date' },
      updated_at: { bsonType: 'date' },
      quarantine: { bsonType: 'object' },
    },
  } },
});
ok('validador actualizado');
const revFix = dbx.col_products_reviews.updateMany({ status: { $exists: false } }, { $set: { status: 'published' } });
ok(`status = published en ${revFix.modifiedCount} reseñas existentes`);
ensureIndex('col_products_reviews', { product_id: 1, status: 1, created_at: -1 }, { name: 'product_status_created' });
const dupReviews = dbx.col_products_reviews.aggregate([
  { $match: { status: { $ne: 'deleted' } } },
  { $group: { _id: { p: '$product_id', u: '$user_id' }, n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } },
]).toArray();
if (dupReviews.length === 0) {
  ensureIndex('col_products_reviews', { product_id: 1, user_id: 1 }, {
    name: 'one_active_review_per_user', unique: true,
    partialFilterExpression: { status: { $in: ['published', 'hidden'] } },
  });
} else {
  info(`NO se creó el índice único: hay ${dupReviews.length} pares producto-usuario repetidos: ${EJSON.stringify(dupReviews.map((d) => d._id))}`);
}

// ---------------------------------------------------------------------
print('\n3) col_shipment_tracking');
dbx.runCommand({
  collMod: 'col_shipment_tracking',
  validationLevel: 'moderate',
  validationAction: 'error',
  validator: { $jsonSchema: {
    bsonType: 'object',
    required: ['order_id', 'user_id', 'status', 'events'],
    properties: {
      order_id: { bsonType: 'int', minimum: 1, description: 'tbb_orders.id' },
      seller_order_id: { bsonType: 'int', description: 'tb_seller_orders.id' },
      shipment_id: { bsonType: 'int', description: 'tb_shipments.id' },
      user_id: { bsonType: 'int', description: 'comprador (tbb_orders.user_id)' },
      seller_id: { bsonType: 'int' },
      carrier: { bsonType: 'string', maxLength: 100 },
      tracking_number: { bsonType: 'string', maxLength: 150 },
      status: { enum: ['preparando', 'en_transito', 'entregado', 'devuelto', 'cancelado'] },
      estimated_delivery: { bsonType: 'date' },
      events: {
        bsonType: 'array',
        items: {
          bsonType: 'object',
          required: ['timestamp', 'description'],
          properties: {
            timestamp: { bsonType: 'date' },
            status: { enum: ['preparando', 'en_transito', 'entregado', 'devuelto', 'cancelado'] },
            location: { bsonType: 'string' },
            description: { bsonType: 'string' },
            by: { bsonType: 'int' },
            role: { bsonType: 'string' },
            request_id: { bsonType: 'string' },
            correction: { bsonType: 'bool' },
          },
        },
      },
      request_id: { bsonType: 'string', description: 'Solicitud que creó el seguimiento (idempotencia)' },
      created_at: { bsonType: 'date' },
      updated_at: { bsonType: 'date' },
      quarantine: { bsonType: 'object' },
    },
  } },
});
ok('validador actualizado');
dropIndexIfExists('col_shipment_tracking', 'order_id_1');
ensureIndex('col_shipment_tracking', { order_id: 1, shipment_id: 1 }, { name: 'order_shipment_unique', unique: true });
ensureIndex('col_shipment_tracking', { status: 1, updated_at: -1 }, { name: 'status_updated' });

// ---------------------------------------------------------------------
print('\n4) col_logs');
const legacyLog = { required: ['fecha_hora', 'operacion', 'usuario', 'rol', 'ip', 'coleccion', 'documento', 'descripcion', 'estado'] };
const newLog = {
  required: ['event_id', 'occurred_at', 'engine', 'source', 'collection', 'operation', 'outcome', 'actor_role', 'description'],
  properties: {
    event_id: { bsonType: 'string' },
    request_id: nullable('string'),
    job_id: nullable('string'),
    occurred_at: { bsonType: 'date' },
    engine: { enum: ['mongodb', 'api', 'graphql'] },
    source: { enum: ['api', 'graphql', 'simulation', 'migration', 'reconciliation'] },
    collection: { bsonType: 'string' },
    record_id: nullable('string'),
    operation: { enum: ['CREATE', 'READ', 'UPDATE', 'DELETE', 'AUTH', 'SIMULATION', 'OTHER'] },
    method: nullable('string'),
    endpoint: nullable('string'),
    actor_id: { bsonType: ['int', 'long', 'null'] },
    actor_role: { enum: ['superadmin', 'admin', 'seller', 'buyer', 'support', 'common', 'not_registered', 'technical'] },
    ip: nullable('string'),
    before: { bsonType: ['object', 'null'] },
    after: { bsonType: ['object', 'null'] },
    outcome: { enum: ['SUCCESS', 'DENIED', 'ERROR', 'PENDING'] },
    http_status: { bsonType: ['int', 'null'] },
    description: { bsonType: 'string', maxLength: 2000 },
    duration_ms: { bsonType: ['int', 'long', 'double', 'null'] },
  },
};
dbx.runCommand({
  collMod: 'col_logs',
  validationLevel: 'moderate',
  validationAction: 'error',
  validator: { $jsonSchema: { bsonType: 'object', anyOf: [legacyLog, newLog] } },
});
ok('validador actualizado (acepta el formato de la Unidad 2 y el nuevo)');
ensureIndex('col_logs', { event_id: 1 }, { name: 'event_id_unique', unique: true, partialFilterExpression: { event_id: { $type: 'string' } } });
ensureIndex('col_logs', { request_id: 1 }, { name: 'request_id' });
ensureIndex('col_logs', { occurred_at: -1 }, { name: 'occurred_at_desc' });
ensureIndex('col_logs', { actor_id: 1, occurred_at: -1 }, { name: 'actor_occurred' });
ensureIndex('col_logs', { actor_role: 1, operation: 1, occurred_at: -1 }, { name: 'role_operation_occurred' });
ensureIndex('col_logs', { outcome: 1, occurred_at: -1 }, { name: 'outcome_occurred' });

// ---------------------------------------------------------------------
print('\n5) Vista vw_logs_denied');
dbx.runCommand({ collMod: 'vw_logs_denied', viewOn: 'col_logs', pipeline: [{ $match: { $or: [{ estado: 'denegado' }, { outcome: 'DENIED' }] } }] });
ok('vw_logs_denied reconoce estado=denegado y outcome=DENIED');

// ---------------------------------------------------------------------
print('\n6) Roles y usuarios técnicos');
const business = ['col_users_adress', 'col_products_reviews', 'col_shipment_tracking'];
const views = ['vw_user_addresses', 'vw_shipments_in_transit', 'vw_seller_reviews', 'vw_public_reviews', 'vw_logs_denied'];
function upsertRole(name, privileges) {
  if (dbx.getRole(name)) { dbx.updateRole(name, { privileges, roles: [] }); ok(`rol ${name} actualizado`); }
  else { dbx.createRole({ role: name, privileges, roles: [] }); ok(`rol ${name} creado`); }
}
// API REST: lee y escribe las 3 colecciones (sin borrar), solo inserta/lee bitácora, lee vistas
upsertRole('rol_api', [
  ...business.map((c) => ({ resource: { db: 'ecommerce', collection: c }, actions: ['find', 'insert', 'update'] })),
  { resource: { db: 'ecommerce', collection: 'col_logs' }, actions: ['find', 'insert'] },
  ...views.map((v) => ({ resource: { db: 'ecommerce', collection: v }, actions: ['find'] })),
]);
// GraphQL: reseñas y domicilios (lectura), reseñas (escritura sin borrar), bitácora solo inserción
upsertRole('rol_graphql', [
  { resource: { db: 'ecommerce', collection: 'col_products_reviews' }, actions: ['find', 'insert', 'update'] },
  { resource: { db: 'ecommerce', collection: 'col_users_adress' }, actions: ['find'] },
  { resource: { db: 'ecommerce', collection: 'col_logs' }, actions: ['insert'] },
  ...views.map((v) => ({ resource: { db: 'ecommerce', collection: v }, actions: ['find'] })),
]);

function upsertUser(user, role) {
  const exists = dbx.getUser(user);
  print(`\n  Contraseña para el usuario ${user} (solo letras y números, mínimo 16; no se mostrará):`);
  const pwd = passwordPrompt();
  if (!/^[A-Za-z0-9]{16,}$/.test(pwd)) { print('  [!!] Contraseña inválida: usa solo letras y números, mínimo 16. Vuelve a ejecutar el script.'); quit(1); }
  if (exists) { dbx.updateUser(user, { pwd, roles: [{ role, db: 'ecommerce' }] }); ok(`usuario ${user} actualizado`); }
  else { dbx.createUser({ user, pwd, roles: [{ role, db: 'ecommerce' }] }); ok(`usuario ${user} creado`); }
}
upsertUser('api_ecommerce', 'rol_api');
upsertUser('graphql_ecommerce', 'rol_graphql');

// ---------------------------------------------------------------------
print('\n7) Resumen');
dbx.getCollectionInfos({ type: 'collection' }).filter((c) => !c.name.startsWith('system.')).forEach((c) => {
  print(`  ${c.name}: ${dbx.getCollection(c.name).countDocuments()} docs · validationLevel=${c.options.validationLevel} · índices=${dbx.getCollection(c.name).getIndexes().map((i) => i.name).join(', ')}`);
});
print('  Usuarios técnicos: ' + ['api_ecommerce', 'graphql_ecommerce'].map((u) => `${u} -> ${dbx.getUser(u).roles.map((r) => r.role)}`).join(' | '));
print('\nListo.\n');
