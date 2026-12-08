-- =====================================================================
-- 05 · Vistas
--  * 21 vistas de trazabilidad por tabla (mismos nombres que en MySQL).
--  * vw_trazabilidad_nuevas_tablas, vw_trazabilidad_catalogos_generador.
--  * vw_total_products_by_category (conservada de la Unidad 1).
--  * vw_logs_por_solicitud y vw_logs_estadisticas (nuevas, Unidad 3).
-- Las vistas vw_practica04_* y vw_auditoria_casos_prueba* eran evidencia
-- de la Práctica 04 en MySQL; quedan en el respaldo MySQL original.
-- =====================================================================
BEGIN;

CREATE OR REPLACE VIEW vw_trazabilidad_usuarios AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_users';

CREATE OR REPLACE VIEW vw_trazabilidad_personas AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_people';

CREATE OR REPLACE VIEW vw_trazabilidad_direcciones_usuario AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_user_addresses';

CREATE OR REPLACE VIEW vw_trazabilidad_componentes_direccion AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_address_components';

CREATE OR REPLACE VIEW vw_trazabilidad_categorias AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbc_categories';

CREATE OR REPLACE VIEW vw_trazabilidad_productos AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_products';

CREATE OR REPLACE VIEW vw_trazabilidad_productos_categorias AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_products_categories';

CREATE OR REPLACE VIEW vw_trazabilidad_products_users_providers AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_products_users_providers';

CREATE OR REPLACE VIEW vw_trazabilidad_wishlist AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_users_wishlist_products';

CREATE OR REPLACE VIEW vw_trazabilidad_carritos AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_carts';

CREATE OR REPLACE VIEW vw_trazabilidad_items_carrito AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_carts_items';

CREATE OR REPLACE VIEW vw_trazabilidad_ordenes AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbb_orders';

CREATE OR REPLACE VIEW vw_trazabilidad_ordenes_vendedor AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_seller_orders';

CREATE OR REPLACE VIEW vw_trazabilidad_items_orden AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_order_items';

CREATE OR REPLACE VIEW vw_trazabilidad_envios AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_shipments';

CREATE OR REPLACE VIEW vw_trazabilidad_cancelaciones AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_order_cancellations';

CREATE OR REPLACE VIEW vw_trazabilidad_tipos_metodos_pago AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbc_payment_methods_types';

CREATE OR REPLACE VIEW vw_trazabilidad_metodos_pago_usuario AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tbd_user_payment_methods';

CREATE OR REPLACE VIEW vw_trazabilidad_pagos AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_payments';

CREATE OR REPLACE VIEW vw_trazabilidad_transacciones_pago AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_payment_transactions';

CREATE OR REPLACE VIEW vw_trazabilidad_reembolsos AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name = 'tb_refunds';

CREATE OR REPLACE VIEW vw_trazabilidad_nuevas_tablas AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name IN ('tb_order_cancellations','tb_shipments','tb_refunds');

CREATE OR REPLACE VIEW vw_trazabilidad_catalogos_generador AS
  SELECT id AS log_id, event_id, request_id, occurred_at, source, engine, table_name, record_id, operation, actor_id, actor_role, db_user, method, endpoint, outcome, http_status, description, before_data, after_data
  FROM tb_logs WHERE table_name LIKE 'tbc\_gen\_%';

CREATE OR REPLACE VIEW vw_total_products_by_category AS
WITH RECURSIVE category_hierarchy AS (
  SELECT id AS category_id, name::text AS category_path, 1 AS category_level
    FROM tbc_categories WHERE sup_id_category IS NULL
  UNION ALL
  SELECT c.id, h.category_path || ' -> ' || c.name, h.category_level + 1
    FROM tbc_categories c JOIN category_hierarchy h ON c.sup_id_category = h.category_id
)
SELECT ch.category_id, ch.category_path, ch.category_level,
       count(pc.product_id)                       AS total_products,
       count(*) FILTER (WHERE pc.status)          AS total_active_products,
       count(*) FILTER (WHERE pc.status = false)  AS total_inactive_products,
       0::bigint                                  AS total_uncategorized_products
  FROM category_hierarchy ch
  LEFT JOIN tbd_products_categories pc ON pc.category_id = ch.category_id
 GROUP BY ch.category_id, ch.category_path, ch.category_level
UNION ALL
SELECT NULL, 'Sin categoría', 0,
       count(p.id), count(*) FILTER (WHERE p.status), count(*) FILTER (WHERE p.status = false), count(p.id)
  FROM tb_products p
 WHERE NOT EXISTS (SELECT 1 FROM tbd_products_categories pc WHERE pc.product_id = p.id);

-- Todos los eventos SQL de una solicitud, en orden (GET /logs/requests/{id})
CREATE OR REPLACE VIEW vw_logs_por_solicitud AS
  SELECT request_id, occurred_at, id AS log_id, event_id, engine, source, table_name, record_id,
         operation, outcome, http_status, actor_id, actor_role, method, endpoint, description
    FROM tb_logs WHERE request_id IS NOT NULL;

-- Resumen por día, rol, operación y resultado (GET /logs/statistics)
CREATE OR REPLACE VIEW vw_logs_estadisticas AS
  SELECT date_trunc('day', occurred_at) AS dia, engine, coalesce(actor_role,'(histórico)') AS actor_role,
         operation, outcome, count(*) AS eventos, count(DISTINCT actor_id) AS actores
    FROM tb_logs
   GROUP BY 1, 2, 3, 4, 5;

COMMIT;
