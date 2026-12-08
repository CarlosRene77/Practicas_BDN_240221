// =====================================================================
// MongoDB · Unidad 3 · Índice único de reseñas (después de la reconciliación)
// Regla: un usuario solo puede tener UNA reseña publicada por producto.
// Las ocultas (moderadas) o borradas (baja lógica) no cuentan.
//   sudo docker cp 02_indice_resenas.js mongodb_u2:/tmp/
//   sudo docker exec -i mongodb_u2 sh -c 'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --file /tmp/02_indice_resenas.js'
// =====================================================================
const r = db.getSiblingDB('ecommerce').col_products_reviews;
const dups = r.aggregate([
  { $match: { status: 'published', quarantine: { $exists: false } } },
  { $group: { _id: { p: '$product_id', u: '$user_id' }, n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } },
]).toArray();
if (dups.length) {
  print('[!!] Aún hay reseñas publicadas duplicadas; ejecuta primero: npm run reconciliar -- --aplicar');
  printjson(dups);
  quit(1);
}
if (r.getIndexes().some((i) => i.name === 'one_active_review_per_user')) r.dropIndex('one_active_review_per_user');
r.createIndex({ product_id: 1, user_id: 1 }, { name: 'one_published_review_per_user', unique: true, partialFilterExpression: { status: 'published' } });
print('[OK] Índice único one_published_review_per_user creado');
print('Índices: ' + r.getIndexes().map((i) => i.name).join(', '));
