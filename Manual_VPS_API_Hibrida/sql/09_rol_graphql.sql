-- =====================================================================
-- 09 · Cuenta de PostgreSQL para el servicio GraphQL (SOLO LECTURA)
-- GraphQL solo necesita comprobar quién es el usuario del JWT y que los
-- productos existan; no escribe nada en PostgreSQL.
-- Después de ejecutarlo:  \password graphql_service
-- =====================================================================
BEGIN;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'graphql_service') THEN
    CREATE ROLE graphql_service LOGIN CONNECTION LIMIT 10;
  END IF;
END $$;
GRANT CONNECT ON DATABASE db_ecommerce TO graphql_service;
GRANT USAGE ON SCHEMA public TO graphql_service;
-- Solo las columnas necesarias de tb_users (nunca password_hash)
GRANT SELECT (id, role, status, token_version) ON tb_users TO graphql_service;
GRANT SELECT ON tb_products, tbd_products_users_providers, tbd_order_items, tb_seller_orders, tbb_orders TO graphql_service;
COMMIT;

SELECT table_name, string_agg(DISTINCT privilege_type, ', ') AS privilegios
  FROM information_schema.role_table_grants WHERE grantee = 'graphql_service' GROUP BY table_name
UNION ALL
SELECT 'tb_users (columnas)', string_agg(column_name, ', ')
  FROM information_schema.column_privileges WHERE grantee = 'graphql_service' AND table_name = 'tb_users';
