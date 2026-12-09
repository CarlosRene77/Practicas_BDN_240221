#!/usr/bin/env bash
# =====================================================================
# Diagnóstico de SOLO LECTURA de lo que quedó de la Unidad 2:
# MongoDB (colecciones, validadores, índices, vistas, roles) y el servicio
# GraphQL (leído desde dentro de su contenedor). No cambia nada y oculta
# contraseñas y secretos.
#
# Uso en el VPS:   bash diagnostico_u2.sh > diagnostico_u2.txt 2>&1
# =====================================================================
sec(){ echo; echo "================ $1 ================"; }
redact(){ sed -E 's/((PASS(WORD)?|SECRET|TOKEN|KEY|PWD)[A-Za-z_]*[[:space:]]*[:=][[:space:]]*).*/\1********/I; s#(mongodb(\+srv)?://[^:/]+:)[^@]+@#\1********@#g'; }

sec "MONGODB: colecciones, validadores, índices, vistas y roles"
sudo docker exec -i mongodb_u2 sh -c 'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' <<'JS'
const skip = ['admin', 'config', 'local'];
db.adminCommand({ listDatabases: 1 }).databases.filter(d => !skip.includes(d.name)).forEach(d => {
  const dbx = db.getSiblingDB(d.name);
  print(`\n##### BASE: ${d.name}`);
  const infos = dbx.getCollectionInfos().filter(c => !c.name.startsWith('system.'));
  infos.filter(c => c.type !== 'view').forEach(c => {
    const col = dbx.getCollection(c.name);
    let n = '?'; try { n = col.countDocuments(); } catch (e) { n = 'sin permiso'; }
    print(`\n--- COLECCIÓN ${c.name}: ${n} documentos`);
    if (c.options && c.options.validator) {
      print('Validador (validationLevel=' + (c.options.validationLevel || 'strict') + ', validationAction=' + (c.options.validationAction || 'error') + '):');
      print(EJSON.stringify(c.options.validator));
    } else {
      print('Sin validador');
    }
    try { print('Índices: ' + EJSON.stringify(col.getIndexes().map(i => ({ name: i.name, key: i.key, unique: i.unique || false })))); } catch (e) { print('Índices: ' + e.message); }
    try {
      col.find().limit(2).forEach(doc => print('Ejemplo: ' + EJSON.stringify(doc)));
      const ids = {};
      ['user_id', 'product_id', 'order_id', 'seller_id', 'actor_id'].forEach(f => {
        const vals = col.distinct(f);
        if (vals.length) ids[f] = { distintos: vals.length, min: Math.min(...vals.filter(v => typeof v === 'number')), max: Math.max(...vals.filter(v => typeof v === 'number')) };
      });
      if (Object.keys(ids).length) print('Referencias usadas: ' + EJSON.stringify(ids));
    } catch (e) { print('Ejemplo: ' + e.message); }
  });
  infos.filter(c => c.type === 'view').forEach(c => {
    print(`\n--- VISTA ${c.name} (sobre ${c.options.viewOn})`);
    print(EJSON.stringify(c.options.pipeline));
  });
  print(`\n--- ROLES PERSONALIZADOS en ${d.name}`);
  try {
    dbx.getRoles({ showPrivileges: true }).forEach(r => print(r.role + ': ' + EJSON.stringify(r.privileges.map(p => ({ col: p.resource.collection, actions: p.actions })))));
  } catch (e) { print(e.message); }
});
print('\n##### USUARIOS DE MONGODB (sin contraseñas)');
db.getSiblingDB('admin').system.users.find({}, { user: 1, db: 1, roles: 1, _id: 0 }).forEach(u => print(EJSON.stringify(u)));
JS

sec "GRAPHQL: variables de entorno del contenedor (solo nombres o valores no secretos)"
sudo docker inspect graphql_u2 --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -v -E '^(PATH|NODE_VERSION|YARN_VERSION|HOSTNAME)=' | redact
sudo docker inspect graphql_u2 --format 'Compose: {{index .Config.Labels "com.docker.compose.project.config_files"}}  Servicio: {{index .Config.Labels "com.docker.compose.service"}}'

sec "GRAPHQL: archivos dentro del contenedor"
sudo docker exec graphql_u2 sh -c 'pwd; ls -la; find . -path ./node_modules -prune -o -type f \( -name "*.js" -o -name "*.mjs" -o -name "*.ts" -o -name "*.graphql" -o -name "*.gql" -o -name "package.json" \) -print | head -40'

sec "GRAPHQL: código (package.json, esquema y resolvers)"
sudo docker exec graphql_u2 sh -c 'for f in $(find . -path ./node_modules -prune -o -type f \( -name "*.js" -o -name "*.mjs" -o -name "*.graphql" -o -name "*.gql" -o -name "package.json" \) -print | head -15); do echo; echo "--- $f"; head -c 8000 "$f"; done' | redact

sec "FIN"
