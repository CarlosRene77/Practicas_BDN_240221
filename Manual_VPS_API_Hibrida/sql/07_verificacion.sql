-- =====================================================================
-- 07 · Verificación de la migración (solo lectura; útil para el reporte)
-- =====================================================================
\echo '--- Tablas y filas (deben ser 26) ---'
SELECT relname AS tabla, n_live_tup AS filas_aprox
  FROM pg_stat_user_tables ORDER BY relname;
SELECT count(*) AS total_tablas FROM pg_tables WHERE schemaname = 'public';

\echo '--- Conteos exactos de las tablas principales ---'
SELECT 'tb_users' AS tabla, count(*) FROM tb_users
UNION ALL SELECT 'tb_people', count(*) FROM tb_people
UNION ALL SELECT 'tb_products', count(*) FROM tb_products
UNION ALL SELECT 'tbd_products_categories', count(*) FROM tbd_products_categories
UNION ALL SELECT 'tbd_products_users_providers', count(*) FROM tbd_products_users_providers
UNION ALL SELECT 'tbb_orders', count(*) FROM tbb_orders
UNION ALL SELECT 'tb_logs', count(*) FROM tb_logs;

\echo '--- Contraseñas: ninguna debe quedar sin bcrypt ---'
SELECT password_scheme, count(*) AS usuarios,
       count(*) FILTER (WHERE password_hash !~ '^\$2[aby]\$') AS sin_bcrypt
  FROM tb_users GROUP BY password_scheme;

\echo '--- Roles de negocio ---'
SELECT role, count(*) FROM tb_users GROUP BY role ORDER BY role;

\echo '--- Triggers de auditoría (25) y de last_update ---'
SELECT count(*) FILTER (WHERE tgname LIKE '%\_audit')  AS triggers_auditoria,
       count(*) FILTER (WHERE tgname LIKE '%\_touch')  AS triggers_last_update
  FROM pg_trigger WHERE NOT tgisinternal;

\echo '--- Vistas ---'
SELECT count(*) AS vistas FROM pg_views WHERE schemaname = 'public';

\echo '--- Ningún número de tarjeta completo guardado ---'
SELECT count(*) AS referencias_no_tokenizadas
  FROM tbd_user_payment_methods WHERE provider_method_ref !~ '^tok_';
