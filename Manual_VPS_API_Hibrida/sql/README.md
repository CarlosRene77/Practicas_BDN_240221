# Migración db_test (MySQL) → db_ecommerce (PostgreSQL) · Unidad 3

Probado de punta a punta en PostgreSQL 16 (el VPS usa `postgres:15`; los scripts no usan nada exclusivo de la 16).

## Qué contiene

| Archivo | Qué hace | Tiempo |
|---|---|---|
| `sql/01_schema.sql` | 26 tablas en PostgreSQL, columnas nuevas (`role`, `password_scheme`, `token_version`) y `tb_logs` ampliada | 1 s |
| `sql/02_data.sql` | Todos los datos del respaldo del 20/11/2026 (~153 000 filas) | 2 s |
| `sql/03_post_load.sql` | Revalida llaves foráneas, ajusta IDs, cifra contraseñas con bcrypt, asigna roles iniciales | **~11 min** |
| `sql/04_audit.sql` | Auditoría: 1 trigger genérico × 25 tablas, `last_update` automático, contexto de actor, bitácora inmutable | 1 s |
| `sql/05_views.sql` | 26 vistas (trazabilidad por tabla, categorías, correlación por request_id, estadísticas) | 1 s |
| `sql/06_roles.sql` | Roles y cuentas del motor + cuenta técnica `api_ecommerce` | 1 s |
| `sql/07_verificacion.sql` | Consultas de comprobación (sirven como evidencia del reporte) | 1 s |
| `migrar_en_vps.sh` (en esta misma carpeta) | Respalda Postgres y Mongo y ejecuta todo en orden dentro de `postgres_u1` | ~12 min |

## Cambios respecto a la base MySQL

- **Se eliminó `tb_buyer_orders`** (1 fila): solo tenía `seller_ID`, ninguna tabla la usaba y duplicaba a `tb_seller_orders`.
- Nombres en minúsculas: `ID`→`id`, `user_ID`→`user_id`, `tbb_orders.key`→`order_key`, `tbb_orders.User_ID`→`user_id`, `avalaible_date`→`available_date` (corrección de ortografía), `tb_users.password`→`password_hash`.
- `bit(1)` y `tinyint(1)` → `boolean`; `enum` → `varchar` + `CHECK`; `AUTO_INCREMENT` → `IDENTITY`; `ON UPDATE CURRENT_TIMESTAMP` → trigger `fn_touch_last_update`.
- **Contraseñas:** 10 239 estaban en MD5 y 1 en SHA-256. Ahora todas están cifradas con bcrypt. La API valida `bcrypt(md5(contraseña))` y en el primer login correcto guarda `bcrypt(contraseña)` y pone `password_scheme='bcrypt'`.
- **Tarjetas:** `provider_method_ref` tenía números de tarjeta completos; se cambiaron por tokens `tok_…`. Se conserva `last_four`.
- **Texto con acentos dañados** (`M├®xico` → `México`): se repararon 19 valores.
- Fechas `0000-00-00` de MySQL → `NULL`.
- `tb_logs`: se conservan las 74 053 filas históricas (`engine='mysql'`, `source='migration'`) y se agregan `event_id, request_id, job_id, actor_id, actor_role, ip, engine, source, record_id, method, endpoint, before_data, after_data, outcome, http_status, duration_ms`.
- Vistas `vw_practica04_*` y `vw_auditoria_casos_prueba*` no se migran: eran evidencia de la Práctica 04 en MySQL y siguen en el respaldo MySQL.
- Los procedimientos `sp_gen_*` y funciones `fn_gen_*` no se migran: la simulación masiva la hace la API (`/simulation/*`) usando los catálogos `tbc_gen_*`.

## Cómo usa la API la auditoría

En cada petición que escribe, dentro de la misma transacción:

```sql
BEGIN;
SELECT fn_set_audit_context('req-8451', 2501, 'buyer', '201.141.1.10', 'POST', '/api/v1/orders');
INSERT INTO tbb_orders (...) VALUES (...);   -- el trigger registra actor, rol, request_id y before/after
COMMIT;
```

Para eventos sin cambio de datos (READ, login fallido, 403, errores de validación) se usa, **en una conexión aparte** para que no se pierda si la transacción principal se revierte:

```sql
SELECT fn_log_event('req-8452','AUTH','DENIED','tb_users','Login fallido',NULL,'not_registered',NULL,'POST','/api/v1/auth/login',401,'201.141.1.10');
```

## Pasos en el VPS

```bash
# 1. Subir esta carpeta al VPS (desde tu computadora)
scp -r sql carlos@<IP_DEL_VPS>:~/u3_sql

# 2. En el VPS
cd ~/u3_sql
bash migrar_en_vps.sh

# 3. Asignar contraseñas a las cuentas del motor (una por una)
sudo docker exec -it postgres_u1 psql -U <superusuario> -d db_ecommerce
\password "marco.ramirez"
\password api_ecommerce
```
