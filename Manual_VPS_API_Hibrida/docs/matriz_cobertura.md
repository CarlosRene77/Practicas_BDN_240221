# Matriz de cobertura y correspondencia · Unidad 3

API REST híbrida del E-Commerce · Equipo 1 · 7.º A · UTXJ

- **Swagger UI:** https://peiutxj.tech/docs/ · **OpenAPI:** https://peiutxj.tech/openapi.json (copia en `docs/openapi.yaml`)
- **GraphQL:** https://peiutxj.tech/graphql
- Todas las rutas REST llevan el prefijo **`/api/v1`**.
- Símbolos: **C** crear · **R** consultar · **U** modificar · **D** baja/eliminación · **—** no aplica (con justificación).

El modelo vigente del equipo tiene **26 tablas** en PostgreSQL (las 25 de negocio del modelo de la Unidad 1 más `tb_logs`,
que es la bitácora y no se duplica) y **4 colecciones** en MongoDB (3 funcionales + `col_logs`).

---

## 1. Correspondencia recurso REST ↔ tablas/colecciones ↔ reglas ↔ operaciones y roles

| Recurso REST | Tablas / colecciones | Reglas de negocio principales | Operaciones y roles |
|---|---|---|---|
| `POST /auth/login` · `POST /auth/register` · `GET /auth/me` | tb_users, tb_people | Contraseña con bcrypt; JWT HS256 con `sub`, `role`, `tv` (versión del token), `iat`, `exp`; el registro público siempre crea `common` y rechaza el campo `role`; cuenta inactiva o con `token_version` distinto → 401. | login/register: público · me: cualquier usuario con JWT |
| `/users` · `/users/{id}` | tb_users, tb_people | Nunca se devuelven `password_hash`, `password_scheme` ni `token_version`. Baja lógica (`status = false`). admin no crea ni modifica admin/superadmin. Rol y estado solo los cambian admin/superadmin. Correo/nick duplicado → 409. Usuario ajeno → 404. | C: admin, superadmin · R lista: admin, superadmin, support · R uno: el propio usuario, admin, superadmin, support · U: el propio usuario (sin rol/estado), admin, superadmin · D: admin, superadmin |
| `GET /users/{id}/profile` (híbrido) | tb_users, tb_people + **col_users_adress** | Combina la cuenta SQL con sus domicilios de MongoDB. Si MongoDB no responde, devuelve 200 con `partial: true` y sin domicilios. | R: el propio usuario, admin, superadmin, support |
| `/categories` · `/categories/{id}` | tbc_categories | Jerarquía con categoría padre; no se permite un ciclo; baja lógica. | R: público · C/U/D: admin, superadmin |
| `/products` · `/products/{id}` | tb_products, tbd_products_categories, tbd_products_users_providers | El vendedor que crea queda como `Owner`; solo el Owner (o admin/superadmin) modifica; precio y existencia ≥ 0; SKU único (409); baja lógica; el público solo ve productos activos; paginación máx. 100 y orden estable. | R: público · C: seller, admin, superadmin · U/D: seller dueño, admin, superadmin (seller ajeno → 403) |
| `GET /products/{id}/detail` (híbrido) | tb_products + **col_products_reviews** | Producto SQL + reseñas publicadas, promedio y conteo calculados en MongoDB. | R: público |
| `/products/{pid}/reviews` · `/{id}` | **col_products_reviews** (referencias a tb_products, tb_users) | El producto debe existir en SQL (sin huérfanos); calificación 1–5; una reseña publicada por usuario y producto (409); `verified_purchase` según pedidos reales; edición solo del autor; moderadores ocultan (`hidden`); baja lógica (`deleted`). | R: público (solo publicadas) · C: buyer, common · U: autor; moderación (ocultar): admin, superadmin, support · D: autor, admin, superadmin |
| `/users/{uid}/addresses` · `/{id}` | **col_users_adress** (referencia a tb_users) | El usuario debe existir y estar activo en SQL; CP de 5 números, país de 2 letras; un solo predeterminado; baja lógica que no afecta pedidos anteriores. | C/R/U/D: el propio usuario, admin, superadmin · R: support (solo lectura) · otros → 404 |
| `/me/wishlist` · `/me/wishlist/{productId}` | tbd_users_wishlist_products | Solo productos activos; sin duplicados (409); baja lógica. | C/R/D: buyer, common (siempre sobre su propia cuenta) |
| `/me/cart` · `/me/cart/items` · `/{productId}` | tb_carts, tbd_carts_items | Un carrito por usuario; cantidad > 0 y no mayor a la existencia; el vendedor debe ofrecer el producto. | C/R/U/D: buyer, common (propio) |
| `/me/payment-methods` · `/{id}` | tbd_user_payment_methods, tbc_payment_methods_types | Nunca se acepta un número de tarjeta (13–19 dígitos → 422); solo token del proveedor `tok_...` y últimos 4 dígitos; el token nunca se devuelve. | C/R/U/D: buyer, common (propio) |
| `/payment-method-types` · `/{id}` | tbc_payment_methods_types | Catálogo con código único. | R: público · C/U: admin, superadmin |
| `POST /orders` (híbrido) · `GET /orders` · `GET /orders/{id}` | tbb_orders, tb_seller_orders, tbd_order_items, tb_user_addresses, tbd_address_components, tb_shipments, tb_products + **col_users_adress**, **col_shipment_tracking** | Transacción SQL: valida existencia, descuenta inventario, copia el domicilio de MongoDB a SQL, divide el pedido por vendedor y crea los envíos; después inicializa el seguimiento en MongoDB. Cabecera `Idempotency-Key` (= `order_key`) evita duplicados en reintentos (200 con el mismo pedido). Si MongoDB falla: **202** con `tracking: pending` y la reconciliación lo completa. Mismo `request_id` en ambos motores. | C: buyer · R: comprador dueño, seller (solo sus sub-pedidos), admin, superadmin, support · ajeno → 404 |
| `GET /orders/{id}/detail` (híbrido) | tbb_orders, tb_seller_orders, tbd_order_items, tb_shipments + **col_shipment_tracking** | Pedido SQL + historial de seguimiento ordenado; parcial si MongoDB no responde. | R: igual que `GET /orders/{id}` |
| `PATCH /orders/{id}/status` (híbrido) | tbb_orders, tb_seller_orders, tb_shipments, tb_order_cancellations, tb_products + **col_shipment_tracking** | Transiciones válidas: Registered→Payed/Canceled, Payed→Sended/Canceled, Sended→Delivered, Delivered→Devolved. Una transición inválida → 409. Cancelar regresa el inventario y registra la cancelación (con reembolso si estaba pagado). Si MongoDB falla al registrar el evento se revierte todo (503, sin cambios). | U: admin, superadmin, support · comprador: solo cancelar su pedido |
| `/orders/{oid}/tracking` · `/{id}` | **col_shipment_tracking** (referencias a tbb_orders, tb_seller_orders, tb_shipments) | El pedido debe existir en SQL; cronología: un evento no puede ser anterior al último; los eventos nunca se borran (se agrega una corrección); `DELETE` → **405** para preservar la trazabilidad. | R: quien puede ver el pedido · C/U: seller dueño del sub-pedido, admin, superadmin, support · D: nadie (405) |
| `/orders/{oid}/payments` | tb_payments, tb_payment_transactions | Solo pedidos `Registered`; importe igual al total; pasarela simulada Created → Authorized → Captured; pedido pasa a `Payed`; pagar dos veces → 409. | C: buyer, common (pedido propio) · R: dueño, admin, superadmin, support |
| `GET /payments/{id}` · `POST /payments/{id}/refunds` | tb_payments, tb_payment_transactions, tb_refunds | El reembolso no puede superar lo pagado. | R: dueño, admin, superadmin, support · C reembolso: support, admin, superadmin |
| `/refunds/{id}` | tb_refunds, tb_payments, tb_payment_transactions | Al completarse: pago `Refunded` o `PartiallyRefunded` y transacción registrada. | R: support, admin, superadmin · U: admin, superadmin |
| `/simulation/jobs` · `/jobs/{jobId}` · `/jobs/{jobId}/cancel` · `/catalogs` · `/statistics` | Escribe en tb_users, tb_people, tb_user_addresses, tbd_address_components, tb_products, tbd_products_categories, tbd_products_users_providers, tbb_orders, tb_seller_orders, tbd_order_items, tb_shipments + **col_users_adress**, **col_products_reviews**, **col_shipment_tracking**; lee tbc_gen_* | Trabajo asíncrono (202) con `job_id`; límites: 500 usuarios, 1000 productos, 1000 pedidos, 2000 en total; semilla reproducible; lotes; marcas `sim_`, `SIM-`, `simulated: true`; todo auditado con el mismo `job_id`. | Solo superadmin (los demás → 403) |
| `/logs/sql` · `/logs/nosql` · `/logs` · `/logs/requests/{requestId}` · `/logs/statistics` | **tb_logs**, **col_logs** | Solo lectura; filtros actor_id, role, operation, outcome, resource, request_id, job_id, source, from, to; página máx. 100; si un motor falla el resultado se marca `partial`; support no ve before/after; cada consulta queda registrada como evento READ. | R: superadmin, admin, support · otros → 403 |
| `GET /health` | — | Estado de PostgreSQL y MongoDB sin secretos; 503 si alguno está caído. | Público |
| **GraphQL** `/graphql` | **col_products_reviews**, vistas vw_public_reviews y vw_seller_reviews, col_logs | Consultas públicas con paginación y agregación; mutaciones solo con el mismo JWT de la API (autor o moderador); cada operación se registra en col_logs con actor y rol. | Query: público · Mutation: buyer, common (autor), admin, superadmin, support (moderación) |

---

## 2. Cobertura por tabla (26) y por colección (4)

| # | Tabla / colección | Motor | Endpoint o servicio | C | R | U | D | Justificación de lo que no aplica |
|---|---|---|---|---|---|---|---|---|
| 1 | tb_users | PostgreSQL | /auth, /users | ✔ | ✔ | ✔ | ✔ lógica | — |
| 2 | tb_people | PostgreSQL | /users, /users/{id}/profile | ✔ | ✔ | ✔ | — | Se da de baja junto con su cuenta (tb_users). |
| 3 | tb_user_addresses | PostgreSQL | POST /orders, GET /orders/{id} | ✔ | ✔ | — | — | Es la copia histórica del domicilio de cada pedido: no debe cambiar. Los domicilios editables viven en col_users_adress. |
| 4 | tbd_address_components | PostgreSQL | POST /orders, GET /orders/{id} | ✔ | ✔ | — | — | Igual que tb_user_addresses (histórico). |
| 5 | tbc_categories | PostgreSQL | /categories | ✔ | ✔ | ✔ | ✔ lógica | — |
| 6 | tb_products | PostgreSQL | /products | ✔ | ✔ | ✔ | ✔ lógica | — |
| 7 | tbd_products_categories | PostgreSQL | /products (category_ids) | ✔ | ✔ | ✔ | ✔ | Tabla puente: se administra dentro del recurso producto. |
| 8 | tbd_products_users_providers | PostgreSQL | /products | ✔ | ✔ | ✔ | ✔ lógica | Tabla puente: se administra dentro del recurso producto. |
| 9 | tbd_users_wishlist_products | PostgreSQL | /me/wishlist | ✔ | ✔ | — | ✔ lógica | No tiene datos editables (solo producto y estado). |
| 10 | tb_carts | PostgreSQL | /me/cart | ✔ | ✔ | — | — | Un carrito por usuario, se crea solo; se vacía quitando artículos. |
| 11 | tbd_carts_items | PostgreSQL | /me/cart/items | ✔ | ✔ | ✔ | ✔ | — |
| 12 | tbb_orders | PostgreSQL | /orders | ✔ | ✔ | ✔ estado | — | Un pedido no se borra: se cancela (estado irreversible). |
| 13 | tb_seller_orders | PostgreSQL | /orders, /orders/{id}/status | ✔ | ✔ | ✔ estado | — | Detalle del pedido; sigue al pedido. |
| 14 | tbd_order_items | PostgreSQL | /orders | ✔ | ✔ | — | — | Detalle histórico de la compra (precio y nombre conservados). |
| 15 | tb_shipments | PostgreSQL | /orders, /orders/{id}/status, tracking | ✔ | ✔ | ✔ estado | — | El envío se conserva para la trazabilidad. |
| 16 | tb_order_cancellations | PostgreSQL | PATCH /orders/{id}/status | ✔ | ✔ | — | — | Registro histórico de la cancelación. |
| 17 | tbc_payment_methods_types | PostgreSQL | /payment-method-types | ✔ | ✔ | ✔ | — | Catálogo restringido; se desactiva con `status` en PATCH. |
| 18 | tbd_user_payment_methods | PostgreSQL | /me/payment-methods | ✔ | ✔ | ✔ | ✔ lógica | — |
| 19 | tb_payments | PostgreSQL | /orders/{oid}/payments, /payments/{id} | ✔ | ✔ | ✔ estado | — | Un pago no se borra: se reembolsa. |
| 20 | tb_payment_transactions | PostgreSQL | pagos y reembolsos | ✔ | ✔ | — | — | Historial inmutable del pago. |
| 21 | tb_refunds | PostgreSQL | /payments/{id}/refunds, /refunds/{id} | ✔ | ✔ | ✔ estado | — | Registro financiero; no se borra. |
| 22 | tbc_gen_given_names | PostgreSQL | /simulation/catalogs, /simulation/jobs | — | ✔ | — | — | Catálogo de apoyo del generador; se carga por script (sql/). |
| 23 | tbc_gen_family_names | PostgreSQL | /simulation/catalogs, /simulation/jobs | — | ✔ | — | — | Igual que el anterior. |
| 24 | tbc_gen_email_domains | PostgreSQL | /simulation/catalogs, /simulation/jobs | — | ✔ | — | — | Igual que el anterior. |
| 25 | tbc_gen_phone_area_codes | PostgreSQL | /simulation/catalogs, /simulation/jobs | — | ✔ | — | — | Igual que el anterior. |
| 26 | tb_logs | PostgreSQL | /logs/sql, /logs, /logs/requests, /logs/statistics | auto | ✔ | — | — | Bitácora: la escriben los triggers y fn_log_event; inmutable por trigger. |
| 27 | col_users_adress | MongoDB | /users/{uid}/addresses, profile, POST /orders | ✔ | ✔ | ✔ | ✔ lógica | — |
| 28 | col_products_reviews | MongoDB | /products/{pid}/reviews, detail, GraphQL | ✔ | ✔ | ✔ | ✔ lógica | — |
| 29 | col_shipment_tracking | MongoDB | /orders/{oid}/tracking, detail, POST /orders | ✔ | ✔ | ✔ evento | 405 | El historial de envío no se borra; se corrige agregando un evento `correction`. |
| 30 | col_logs | MongoDB | /logs/nosql, /logs, /logs/requests | auto | ✔ | — | — | Bitácora; la API y GraphQL solo insertan (rol `rol_api` sin update/remove). |

---

## 3. Matriz de permisos por rol (resumen)

| Recurso | superadmin | admin | seller | buyer | support | common | not_registered |
|---|---|---|---|---|---|---|---|
| Catálogo (productos, categorías, reseñas publicadas) | R | R | R | R | R | R | R |
| Productos: crear/editar/baja | ✔ | ✔ | solo propios | ✖ 403 | ✖ 403 | ✖ 403 | ✖ 401 |
| Categorías y tipos de pago: crear/editar | ✔ | ✔ | ✖ | ✖ | ✖ | ✖ | ✖ 401 |
| Usuarios: crear | todos los roles | sin admin/superadmin | ✖ | ✖ | ✖ | ✖ | registro público (crea common) |
| Usuarios: consultar | todos | todos | propio | propio | todos (lectura) | propio | ✖ 401 |
| Usuarios: cambiar rol o estado | ✔ | sin admin/superadmin | ✖ 403 | ✖ 403 | ✖ 403 | ✖ 403 | ✖ 401 |
| Domicilios (MongoDB) | todos | todos | propios | propios | lectura | propios | ✖ 401 |
| Reseñas: escribir | — | moderar | — | ✔ propias | moderar | ✔ propias | ✖ 401 |
| Carrito, deseos, métodos de pago | — | — | — | ✔ propios | — | ✔ propios | ✖ 401 |
| Pedidos: crear | ✖ | ✖ | ✖ | ✔ | ✖ | ✖ | ✖ 401 |
| Pedidos: consultar | todos | todos | sus sub-pedidos | propios | todos | propios | ✖ 401 |
| Pedidos: cambiar estado | ✔ | ✔ | ✖ | solo cancelar | ✔ | ✖ | ✖ 401 |
| Seguimiento: registrar evento | ✔ | ✔ | sus sub-pedidos | ✖ | ✔ | ✖ | ✖ 401 |
| Pagos | consultar | consultar | — | pagar propios | consultar | pagar propios | ✖ 401 |
| Reembolsos | solicitar/resolver | solicitar/resolver | ✖ | ✖ 403 | solicitar | ✖ | ✖ 401 |
| Bitácoras | completo | completo | ✖ 403 | ✖ 403 | sin before/after | ✖ 403 | ✖ 401 |
| Simulación masiva | ✔ | ✖ 403 | ✖ 403 | ✖ 403 | ✖ 403 | ✖ 403 | ✖ 401 |

Un recurso ajeno se responde con **404** (no se revela que existe); la falta de permiso por rol con **403**; sin JWT o con JWT inválido/vencido, **401**.

---

## 4. Roles de negocio y cuentas técnicas de los motores

| Capa | Cuenta / rol | Privilegios | Uso |
|---|---|---|---|
| PostgreSQL | `superadmin`, `admin`, `seller`, `buyer`, `support`, `common`, `user_not_registered` (roles NOLOGIN) y las cuentas de los 7 integrantes | Privilegios de la Unidad 1 conservados (`sql/06_roles.sql`) | Administración directa del motor por el equipo y el docente |
| PostgreSQL | `api_service` (grupo) → `api_ecommerce` (LOGIN, máx. 30 conexiones) | SELECT/INSERT/UPDATE en tablas de negocio; DELETE solo en carrito, deseos y producto-categoría; **sin** UPDATE/DELETE en tb_logs; EXECUTE en fn_set_audit_context y fn_log_event | Cuenta técnica de mínimo privilegio de la API REST |
| PostgreSQL | `graphql_service` (LOGIN, máx. 10 conexiones) | SELECT de `id, role, status, token_version` en tb_users y lectura de productos/pedidos para validar | Verificar el JWT y la compra en GraphQL |
| MongoDB | `rol_api` → usuario `api_ecommerce` | find/insert/update en las 3 colecciones (sin remove); find/insert en col_logs; find en las 5 vistas | API REST |
| MongoDB | `rol_graphql` → usuario `graphql_ecommerce` | find/insert/update en reseñas; find en domicilios; insert en col_logs; find en vistas | Servicio GraphQL |

**Mapeo:** el rol de negocio viaja en el JWT y lo aplica la API (RBAC + propiedad). La API siempre se conecta con su cuenta
técnica, y antes de cada escritura llama a `fn_set_audit_context` para que los triggers registren al **actor y rol de negocio**
(no la cuenta técnica, que queda aparte en `db_user`).

---

## 5. Vistas conservadas

- **PostgreSQL (26):** 21 vistas `vw_trazabilidad_<tabla>` + `vw_trazabilidad_nuevas_tablas`, `vw_trazabilidad_catalogos_generador`,
  `vw_total_products_by_category`, `vw_logs_por_solicitud`, `vw_logs_estadisticas`.
- **MongoDB (5, de la Unidad 2):** `vw_user_addresses`, `vw_shipments_in_transit`, `vw_seller_reviews` (GraphQL `sellerReviewStats`),
  `vw_public_reviews` (GraphQL `publicReviews`), `vw_logs_denied` (actualizada para reconocer `outcome = DENIED`).
