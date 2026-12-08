#!/usr/bin/env bash
# =====================================================================
# Diagnóstico de SOLO LECTURA de lo que quedó de la Unidad 2:
# MongoDB (bases, colecciones, validadores, índices, vistas), el Compose
# y el servicio GraphQL. No cambia nada. Oculta contraseñas y secretos.
#
# Uso en el VPS:   bash diagnostico_u2.sh > diagnostico_u2.txt 2>&1
# =====================================================================
COMPOSE_DIR="${COMPOSE_DIR:-/home/luis/Manual_VPS_BDs_NoSQL/Manual_VPS_BDs_NoSQL}"
sec(){ echo; echo "================ $1 ================"; }
redact(){ sed -E 's/((PASS(WORD)?|SECRET|TOKEN|KEY|PWD)[A-Za-z_]*[[:space:]]*[:=][[:space:]]*).*/\1********/I; s#(mongodb(\+srv)?://[^:/]+:)[^@]+@#\1********@#g'; }

sec "MONGODB: bases, colecciones, validadores, índices y vistas"
sudo docker exec -i mongodb_u2 sh -c 'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' <<'JS'
const skip = ['admin', 'config', 'local'];
db.adminCommand({ listDatabases: 1 }).databases.filter(d => !skip.includes(d.name)).forEach(d => {
  const dbx = db.getSiblingDB(d.name);
  print(`\n##### BASE: ${d.name}`);
  dbx.getCollectionInfos().forEach(c => {
    if (c.type === 'view') {
      print(`\n--- VISTA ${c.name} (sobre ${c.options.viewOn})`);
      print(EJSON.stringify(c.options.pipeline));
      return;
    }
    const col = dbx.getCollection(c.name);
    print(`\n--- COLECCIÓN ${c.name}: ${col.countDocuments()} documentos`);
    if (c.options && c.options.validator) {
      print('Validador (validationLevel=' + (c.options.validationLevel || 'strict') + ', validationAction=' + (c.options.validationAction || 'error') + '):');
      print(EJSON.stringify(c.options.validator, null, 1));
    } else {
      print('Sin validador');
    }
    print('Índices: ' + EJSON.stringify(col.getIndexes().map(i => ({ name: i.name, key: i.key, unique: i.unique || false }))));
    const sample = col.findOne();
    print('Ejemplo: ' + (sample ? EJSON.stringify(sample) : '(vacía)'));
  });
});
print('\n##### USUARIOS DE MONGODB (sin contraseñas)');
db.getSiblingDB('admin').system.users.find({}, { user: 1, db: 1, roles: 1, _id: 0 }).forEach(u => print(EJSON.stringify(u)));
JS

sec "COMPOSE (secretos ocultos)"
sudo ls -la "$COMPOSE_DIR"
for f in docker-compose.yml docker-compose.yaml compose.yml compose.yaml; do
  [ -f "$COMPOSE_DIR/$f" ] && { echo "--- $f"; sudo cat "$COMPOSE_DIR/$f" | redact; }
done
[ -f "$COMPOSE_DIR/.env" ] && { echo "--- .env (solo nombres de variables)"; sudo sed -E 's/=.*/=********/' "$COMPOSE_DIR/.env"; }

sec "GRAPHQL: archivos del servicio"
sudo find "$COMPOSE_DIR" -path '*/node_modules' -prune -o -type f \( -name '*.js' -o -name '*.ts' -o -name '*.graphql' -o -name '*.gql' -o -name 'package.json' -o -name 'Dockerfile' \) -print | head -50

sec "GRAPHQL: esquema (typeDefs) y resolvers"
sudo find "$COMPOSE_DIR" -path '*/node_modules' -prune -o -type f \( -iname '*schema*' -o -iname '*typeDefs*' -o -iname '*resolver*' -o -name '*.graphql' -o -name 'index.js' -o -name 'server.js' -o -name 'app.js' -o -name 'package.json' \) -print \
  | head -15 | while read -r f; do echo; echo "--- $f"; sudo head -c 6000 "$f" | redact; done

sec "GRAPHQL: estado del contenedor"
sudo docker inspect graphql_u2 --format 'Imagen: {{.Config.Image}}  Puertos: {{json .NetworkSettings.Ports}}  Redes: {{json .NetworkSettings.Networks}}' | sed -E 's/"IPAddress":"[^"]*"//g' | cut -c1-600
sudo docker logs --tail 15 graphql_u2 2>&1 | redact

sec "FIN"
