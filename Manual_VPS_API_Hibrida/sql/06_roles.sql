-- =====================================================================
-- 06 · Roles y cuentas del MOTOR (PostgreSQL)
--
-- Son las cuentas con las que una persona entra a la base (pgAdmin, psql).
-- Son distintas de los roles de NEGOCIO de la API (columna tb_users.role
-- y JWT). Equivalen a los roles de MySQL del equipo:
--   SET DEFAULT ROLE 'admin' TO 'marco.ramirez'  ->  GRANT admin TO "marco.ramirez"
--
-- Las contraseñas NO van en este archivo. Después de ejecutarlo, asigna
-- cada una por consola (no queda en el historial):
--   \password "marco.ramirez"
-- Ejecutar como el superusuario del contenedor, conectado a db_ecommerce.
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- 1) Roles de grupo (sin login)
-- ---------------------------------------------------------------------
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['superadmin','admin','support','seller','buyer','common','user_not_registered','api_service']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
  END LOOP;
END $$;

-- Nadie entra a la base por omisión
REVOKE ALL ON DATABASE db_ecommerce FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE db_ecommerce
  TO superadmin, admin, support, seller, buyer, common, user_not_registered, api_service;
GRANT USAGE ON SCHEMA public
  TO superadmin, admin, support, seller, buyer, common, user_not_registered, api_service;

-- Limpia permisos previos para que el script se pueda repetir
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM admin, support, seller, buyer, common, user_not_registered, api_service;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM admin, support, seller, buyer, common, user_not_registered, api_service;

-- ---------------------------------------------------------------------
-- 2) Permisos por rol
-- ---------------------------------------------------------------------
-- Catálogo público: lo pueden leer todos
GRANT SELECT ON tb_products, tbc_categories, tbd_products_categories,
                tbd_products_users_providers, vw_total_products_by_category
  TO user_not_registered, common, buyer, seller, support, admin, superadmin;

-- superadmin: administración integral (sin modificar la bitácora)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO superadmin;
REVOKE INSERT, UPDATE, DELETE ON tb_logs FROM superadmin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO superadmin;
GRANT TRUNCATE ON tbc_gen_email_domains, tbc_gen_family_names,
                  tbc_gen_given_names, tbc_gen_phone_area_codes TO superadmin;

-- admin: operación diaria; sin borrar ventas ni pagos; lee auditoría
GRANT SELECT ON ALL TABLES IN SCHEMA public TO admin;
GRANT INSERT, UPDATE ON tb_users, tb_people, tb_user_addresses, tbd_address_components,
                        tbc_categories, tb_products, tbd_products_categories,
                        tbd_products_users_providers, tbc_payment_methods_types,
                        tbb_orders, tb_seller_orders, tb_shipments,
                        tb_order_cancellations, tb_refunds TO admin;
GRANT DELETE ON tbd_products_categories TO admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO admin;

-- support: consulta lo necesario para atender casos; sin contraseñas
GRANT SELECT (id, email, nick, creation_date, last_update, last_login, status, role)
  ON tb_users TO support;
GRANT SELECT ON tb_people, tb_user_addresses, tbd_address_components, tb_carts, tbd_carts_items,
                tbb_orders, tb_seller_orders, tbd_order_items, tb_shipments,
                tb_order_cancellations, tb_payments, tb_payment_transactions, tb_refunds,
                tbc_payment_methods_types, tb_logs TO support;
GRANT UPDATE (shipment_status, shipping_notes, estimated_delivery, delivered_at) ON tb_shipments TO support;
GRANT UPDATE (cancellation_status, resolution_notes) ON tb_order_cancellations TO support;
GRANT INSERT ON tb_order_cancellations TO support;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO support;

-- seller: su catálogo y sus ventas
GRANT INSERT, UPDATE ON tb_products, tbd_products_users_providers, tbd_products_categories TO seller;
GRANT DELETE ON tbd_products_categories TO seller;
GRANT SELECT ON tbb_orders, tb_seller_orders, tbd_order_items, tb_shipments TO seller;
GRANT UPDATE (fulfillment_status) ON tb_seller_orders TO seller;
GRANT INSERT, UPDATE ON tb_shipments TO seller;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO seller;

-- buyer: perfil, domicilios, carrito, pedidos y pagos propios
GRANT SELECT, INSERT, UPDATE ON tb_people, tb_user_addresses, tbd_address_components,
                                tb_carts, tbd_carts_items, tbd_users_wishlist_products,
                                tbb_orders, tb_seller_orders, tbd_order_items,
                                tbd_user_payment_methods, tb_payments, tb_order_cancellations TO buyer;
GRANT DELETE ON tbd_carts_items, tbd_users_wishlist_products TO buyer;
GRANT SELECT ON tb_shipments, tb_payment_transactions, tb_refunds, tbc_payment_methods_types TO buyer;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO buyer;

-- common: perfil propio y lista de deseos
GRANT SELECT, UPDATE ON tb_people TO common;
GRANT SELECT, INSERT, UPDATE, DELETE ON tbd_users_wishlist_products TO common;

-- ---------------------------------------------------------------------
-- 3) Cuenta técnica de la API (mínimo privilegio)
--    La API decide permisos por JWT/rol; esta cuenta solo puede lo que
--    la API necesita. No borra ventas/pagos y no escribe tb_logs directo
--    (lo hace con fn_log_event y los triggers).
-- ---------------------------------------------------------------------
GRANT SELECT ON ALL TABLES IN SCHEMA public TO api_service;
GRANT INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO api_service;
REVOKE INSERT, UPDATE ON tb_logs FROM api_service;
GRANT DELETE ON tbd_carts_items, tbd_users_wishlist_products, tbd_products_categories TO api_service;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO api_service;
GRANT EXECUTE ON FUNCTION fn_set_audit_context(text, integer, text, text, text, text, text, text),
                          fn_log_event(text, text, text, text, text, integer, text, text, text, text, integer, text, text, integer, text)
  TO api_service;
REVOKE EXECUTE ON FUNCTION fn_log_event(text, text, text, text, text, integer, text, text, text, text, integer, text, text, integer, text) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 4) Cuentas de personas (equivalente a SET DEFAULT ROLE de MySQL)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  u record;
BEGIN
  FOR u IN SELECT * FROM (VALUES
      ('angel.barrios',    'superadmin'),
      ('marco.ramirez',    'admin'),       -- docente (auditoría)
      ('luis.cazarez',     'support'),
      ('carlos.morales',   'seller'),
      ('johny.neri',       'buyer'),
      ('aylin.esteban',    'common'),
      ('uriel.valenzuela', 'user_not_registered'),
      ('pablo.reyes',      'user_not_registered'),
      ('api_ecommerce',    'api_service')   -- la usa el contenedor de la API
    ) AS t(login, grupo)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = u.login) THEN
      EXECUTE format('CREATE ROLE %I LOGIN', u.login);
    END IF;
    EXECUTE format('GRANT %I TO %I', u.grupo, u.login);
  END LOOP;
END $$;

ALTER ROLE api_ecommerce CONNECTION LIMIT 30;

COMMIT;

-- Comprobación
SELECT r.rolname AS cuenta, string_agg(g.rolname, ', ') AS rol_asignado
  FROM pg_roles r
  JOIN pg_auth_members m ON m.member = r.oid
  JOIN pg_roles g ON g.oid = m.roleid
 WHERE r.rolcanlogin AND g.rolname IN ('superadmin','admin','support','seller','buyer','common','user_not_registered','api_service')
 GROUP BY r.rolname ORDER BY 2, 1;
