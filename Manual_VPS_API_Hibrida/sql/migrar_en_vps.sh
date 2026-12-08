#!/usr/bin/env bash
# =====================================================================
# Migración de db_test (MySQL) a db_ecommerce (PostgreSQL) en el VPS.
# Usa el contenedor existente postgres_u1. NO toca las bases que ya
# tiene: crea una base NUEVA llamada db_ecommerce.
#
# Uso (dentro de la carpeta sql/, donde están 01_schema.sql ... 07_verificacion.sql):
#   bash migrar_en_vps.sh
# Variables opcionales:
#   PG_CONTAINER=postgres_u1   PG_SUPERUSER=<usuario>   DB_NAME=db_ecommerce
# =====================================================================
set -euo pipefail
SQL_DIR="$(cd "$(dirname "$0")" && pwd)"

PG_CONTAINER="${PG_CONTAINER:-postgres_u1}"
DB_NAME="${DB_NAME:-db_ecommerce}"
PG_SUPERUSER="${PG_SUPERUSER:-$(sudo docker exec "$PG_CONTAINER" printenv POSTGRES_USER)}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/respaldos_u3}"
STAMP="$(date +%Y%m%d_%H%M%S)"

psql_c() { sudo docker exec -i "$PG_CONTAINER" psql -U "$PG_SUPERUSER" -v ON_ERROR_STOP=1 "$@"; }

echo ">> Contenedor: $PG_CONTAINER   Superusuario: $PG_SUPERUSER   Base nueva: $DB_NAME"

# 1) Respaldo de TODO lo que ya existe (Postgres y MongoDB)
mkdir -p "$BACKUP_DIR"
echo ">> Respaldando PostgreSQL completo..."
sudo docker exec "$PG_CONTAINER" pg_dumpall -U "$PG_SUPERUSER" | gzip > "$BACKUP_DIR/postgres_u1_antes_u3_$STAMP.sql.gz"
if sudo docker ps --format '{{.Names}}' | grep -qx mongodb_u2; then
  echo ">> Respaldando MongoDB..."
  MONGO_USER="$(sudo docker exec mongodb_u2 printenv MONGO_INITDB_ROOT_USERNAME || true)"
  MONGO_PASS="$(sudo docker exec mongodb_u2 printenv MONGO_INITDB_ROOT_PASSWORD || true)"
  if [ -n "$MONGO_USER" ]; then
    sudo docker exec mongodb_u2 mongodump --quiet --archive --gzip \
      -u "$MONGO_USER" -p "$MONGO_PASS" --authenticationDatabase admin > "$BACKUP_DIR/mongodb_u2_antes_u3_$STAMP.archive.gz"
  else
    sudo docker exec mongodb_u2 mongodump --quiet --archive --gzip > "$BACKUP_DIR/mongodb_u2_antes_u3_$STAMP.archive.gz"
  fi
fi
ls -lh "$BACKUP_DIR"

# 2) La base no debe existir (para no pisar nada)
if psql_c -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
  echo "!! La base $DB_NAME ya existe. Bórrala a mano si de verdad quieres repetir la migración:"
  echo "   sudo docker exec -it $PG_CONTAINER psql -U $PG_SUPERUSER -c 'DROP DATABASE $DB_NAME'"
  exit 1
fi
psql_c -d postgres -c "CREATE DATABASE $DB_NAME ENCODING 'UTF8' TEMPLATE template0"

# 3) Scripts en orden
for f in 01_schema 02_data 03_post_load 04_audit 05_views 06_roles; do
  echo ">> Ejecutando $f.sql ..."
  start=$(date +%s)
  psql_c -q -d "$DB_NAME" < "$SQL_DIR/$f.sql"
  echo "   listo en $(( $(date +%s) - start )) s"
done

# 4) Verificación rápida
psql_c -d "$DB_NAME" < "$SQL_DIR/07_verificacion.sql"

echo
echo ">> Migración terminada. Falta asignar contraseñas a las cuentas del motor:"
echo "   sudo docker exec -it $PG_CONTAINER psql -U $PG_SUPERUSER -d $DB_NAME"
echo '   \password "marco.ramirez"    (repetir para cada cuenta y para api_ecommerce)'
