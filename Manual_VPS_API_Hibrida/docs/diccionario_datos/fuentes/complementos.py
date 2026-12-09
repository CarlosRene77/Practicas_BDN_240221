"""Datos complementarios del diccionario de la Unidad 3 (exigidos por la guía, Fase B):
ejemplo sintético por campo, recurso de la API que usa cada tabla/colección y
forma de almacenamiento en MongoDB (embebido o referenciado). Todos los ejemplos son ficticios."""

# Ejemplo sintético por nombre de columna (se puede afinar por tabla en EJ_TABLA)
EJ_COL = {
    'id': '1024', 'user_id': '10250', 'product_id': '349', 'order_id': '250', 'seller_id': '10251', 'seller_order_id': '311',
    'cart_id': '87', 'category_id': '12', 'provider_id': '10251', 'payment_id': '253', 'address_id': '5120', 'person_id': '10250',
    'address_sup_id': '5119', 'payment_method_type_id': '2', 'user_payment_method_id': '41', 'requested_by': '10250', 'sup_id_category': '3',
    'email': 'ana.lopez@example.com', 'nick': 'ana_lopez', 'password_hash': '$2b$10$… (hash bcrypt, nunca se publica)', 'password_scheme': 'bcrypt',
    'role': 'buyer', 'token_version': '3', 'status': 'true', 'creation_date': '2026-12-08 10:15:00', 'last_update': '2026-12-08 11:02:31',
    'last_login': '2026-12-09 08:40:12', 'courtesy_title': 'Sra.', 'given_names': 'Ana Sofía', 'family_names': 'López Hernández',
    'birth_date': '1998-04-17', 'gender': 'F', 'country_code': 'MX', 'phone': '+52 776 123 4567', 'address_label': 'Casa',
    'recipient_name': 'Ana Sofía López', 'recipient_phone': '7761234567', 'delivery_instructions': 'Portón negro, tocar dos veces',
    'latitude': '20.276400', 'longitude': '-97.961100', 'is_default': 'true', 'component_type': 'city', 'value': 'Xicotepec de Juárez',
    'name': 'Audífonos inalámbricos', 'description': 'Audífonos Bluetooth con estuche de carga', 'sku': 'AUD-BT-0349',
    'current_price': '799.00', 'current_stock': '35', 'type_ownership': 'Owner', 'available_date': '2026-12-01 09:00:00',
    'quantity': '2', 'order_key': 'ord-7f3c2a9e', 'total_products': '3', 'total_cost': '1847.00', 'status_string': 'Registered',
    'fulfillment_status': 'Pending', 'shipping_cost': '99.00', 'subtotal': '1598.00', 'product_name': 'Audífonos inalámbricos',
    'unit_price': '799.00', 'carrier': 'Estafeta', 'tracking_number': 'EST-2026-000123', 'shipment_status': 'InTransit',
    'shipped_at': '2026-12-08 16:00:00', 'estimated_delivery': '2026-12-11 18:00:00', 'delivered_at': '2026-12-11 13:20:00',
    'shipping_notes': 'Paquete frágil', 'reason': 'El cliente ya no lo necesita', 'cancellation_status': 'Completed',
    'refund_required': 'true', 'resolution_notes': 'Inventario restituido', 'code': 'CARD', 'label': 'Visa personal',
    'provider': 'stripe_sandbox', 'provider_method_ref': 'tok_visa_4242', 'last_four': '4242', 'amount': '1847.00', 'currency': 'MXN',
    'payment_method': 'CARD', 'payment_status': 'Paid', 'provider_reference': 'pay_9b1c7e', 'paid_date': '2026-12-08 12:30:00',
    'event_type': 'Captured', 'event_reference': 'evt_51ab', 'remarks': 'Captura simulada', 'refund_status': 'Completed',
    'requested_at': '2026-12-09 09:00:00', 'processed_at': '2026-12-09 09:15:00', 'weight': '10', 'birth_year_from': '1960',
    'birth_year_to': '2005', 'domain': 'example.com', 'area_code': '776',
    'event_id': '3f2a9c1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f', 'request_id': 'req-d15fe74e-d882-44c4-a2f5-25d1393398e0', 'job_id': 'job-ec18c754',
    'occurred_at': '2026-12-09T06:45:05Z', 'engine': 'postgresql', 'source': 'api', 'table_name': 'tbb_orders', 'record_id': '250',
    'operation': 'CREATE', 'method': 'POST', 'endpoint': '/api/v1/orders', 'actor_id': '10250', 'actor_role': 'buyer', 'db_user': 'api_ecommerce',
    'ip': '203.0.113.10', 'before_data': '{"price": 799}', 'after_data': '{"price": 749}', 'outcome': 'SUCCESS', 'http_status': '201',
    'operation_status': 'true', 'duration_ms': '42',
}
EJ_TABLA = {
    ('tbc_categories', 'name'): 'Electrónica', ('tbc_categories', 'description'): 'Dispositivos y accesorios electrónicos',
    ('tbc_payment_methods_types', 'name'): 'Tarjeta de crédito o débito', ('tbc_payment_methods_types', 'description'): 'Pago con tarjeta tokenizada',
    ('tbc_gen_given_names', 'name'): 'Valeria', ('tbc_gen_family_names', 'name'): 'Ramírez', ('tbc_gen_given_names', 'country_code'): 'US',
    ('tbc_gen_phone_area_codes', 'description'): 'Área metropolitana',
    ('tbd_address_components', 'id'): '5121', ('tb_logs', 'description'): 'POST /api/v1/orders -> 201',
    ('tb_logs', 'id'): '79710', ('tb_payment_transactions', 'amount'): '1847.00', ('tb_refunds', 'amount'): '500.00',
}
EJ_NOSQL = {
    '_id': 'ObjectId("6b18f8e8a4b28fcca6740874")', 'user_id': '10250', 'product_id': '349', 'seller_id': '10251', 'order_id': '250',
    'seller_order_id': '311', 'shipment_id': '198', 'label': 'Casa', 'recipient_name': 'Ana Sofía López', 'phone': '7761234567',
    'street': 'Av. 5 de Mayo', 'ext_number': '120', 'int_number': 'B', 'neighborhood': 'Centro', 'city': 'Xicotepec de Juárez',
    'state': 'Puebla', 'zip': '73080', 'country': 'MX', 'references': 'Frente al parque', 'location': '{ lat, lng }', 'location.lat': '20.2764',
    'location.lng': '-97.9611', 'is_default': 'true', 'status': 'true', 'created_at': 'ISODate("2026-12-08T16:00:00Z")',
    'updated_at': 'ISODate("2026-12-08T17:10:00Z")', 'quarantine': '{ reason, at } (solo si la reconciliación lo aparta)', 'rating': '5',
    'title': 'Muy buen sonido', 'comment': 'La batería dura todo el día', 'images': '["https://example.com/img/1.jpg"]',
    'verified_purchase': 'true', 'moderation': '{ by, role, note, at }', 'moderation.by': '10252', 'moderation.role': 'support',
    'moderation.note': 'Texto ofensivo', 'moderation.at': 'ISODate("2026-12-09T09:00:00Z")', 'carrier': 'Estafeta',
    'tracking_number': 'EST-2026-000123', 'estimated_delivery': 'ISODate("2026-12-11T18:00:00Z")', 'events': '[ {…}, {…} ]',
    'events[].timestamp': 'ISODate("2026-12-08T16:00:00Z")', 'events[].status': 'en_transito', 'events[].location': 'CEDIS Puebla',
    'events[].description': 'Salió del centro de distribución', 'events[].by': '10251', 'events[].role': 'seller',
    'events[].request_id': 'req-5c1d…', 'events[].correction': 'false', 'request_id': 'req-d15fe74e-d882-44c4-a2f5-25d1393398e0',
    'event_id': 'b9d0…-uuid', 'job_id': 'job-ec18c754', 'occurred_at': 'ISODate("2026-12-09T06:45:05Z")', 'engine': 'mongodb', 'source': 'api',
    'collection': 'col_shipment_tracking', 'record_id': '6b18f8e8a4b28fcca6740874', 'operation': 'CREATE', 'method': 'POST',
    'endpoint': '/api/v1/orders', 'actor_id': '10250', 'actor_role': 'buyer', 'ip': '203.0.113.10', 'before': 'null',
    'after': '{ "status": "preparando" }', 'outcome': 'SUCCESS', 'http_status': '201', 'description': 'Seguimiento inicial del pedido 250',
    'duration_ms': '18', 'status@col_products_reviews': 'published', 'status@col_shipment_tracking': 'preparando',
}

# Recurso REST (prefijo /api/v1) que usa cada tabla o colección
RECURSO = {
    'tb_users': 'POST /auth/login · POST /auth/register · GET /auth/me · /users · /users/{id}',
    'tb_people': '/users y /users/{id} (alta y edición) · GET /users/{id}/profile',
    'tb_user_addresses': 'POST /orders (copia del domicilio al momento de la compra) · GET /orders/{id}',
    'tbd_address_components': 'POST /orders · GET /orders/{id} (componentes del domicilio)',
    'tbc_categories': '/categories · /categories/{id}',
    'tb_products': '/products · /products/{id} · GET /products/{id}/detail',
    'tbd_products_categories': '/products (campo category_ids)',
    'tbd_products_users_providers': '/products (vendedor dueño y proveedores)',
    'tbd_users_wishlist_products': '/me/wishlist · /me/wishlist/{productId}',
    'tb_carts': 'GET /me/cart',
    'tbd_carts_items': '/me/cart/items · /me/cart/items/{productId}',
    'tbb_orders': '/orders · /orders/{id} · /orders/{id}/detail · PATCH /orders/{id}/status',
    'tb_seller_orders': 'POST /orders (un sub-pedido por vendedor) · PATCH /orders/{id}/status',
    'tbd_order_items': 'POST /orders · GET /orders/{id}',
    'tb_shipments': 'POST /orders · PATCH /orders/{id}/status · /orders/{oid}/tracking',
    'tb_order_cancellations': 'PATCH /orders/{id}/status (Canceled) · GET /orders/{id}',
    'tbc_payment_methods_types': '/payment-method-types · /payment-method-types/{id}',
    'tbd_user_payment_methods': '/me/payment-methods · /me/payment-methods/{id}',
    'tb_payments': '/orders/{oid}/payments · GET /payments/{id}',
    'tb_payment_transactions': 'POST /orders/{oid}/payments · GET /payments/{id} · PATCH /refunds/{id}',
    'tb_refunds': 'POST /payments/{id}/refunds · /refunds/{id}',
    'tb_logs': 'GET /logs/sql · GET /logs · GET /logs/requests/{requestId} · GET /logs/statistics (solo lectura)',
    'tbc_gen_given_names': 'GET /simulation/catalogs · POST /simulation/jobs',
    'tbc_gen_family_names': 'GET /simulation/catalogs · POST /simulation/jobs',
    'tbc_gen_email_domains': 'GET /simulation/catalogs · POST /simulation/jobs',
    'tbc_gen_phone_area_codes': 'GET /simulation/catalogs · POST /simulation/jobs',
    'col_users_adress': '/users/{uid}/addresses · /users/{uid}/addresses/{id} · GET /users/{id}/profile · POST /orders (address_doc_id)',
    'col_products_reviews': '/products/{pid}/reviews · /products/{pid}/reviews/{id} · GET /products/{id}/detail · GraphQL',
    'col_shipment_tracking': '/orders/{oid}/tracking · /orders/{oid}/tracking/{id} · GET /orders/{id}/detail · POST /orders',
    'col_logs': 'GET /logs/nosql · GET /logs · GET /logs/requests/{requestId} · GET /logs/statistics (solo lectura)',
}

# Vistas de MongoDB de la Unidad 2 (se conservan; vw_logs_denied se actualizó en la Unidad 3)
VISTAS_U2 = {
    'vw_user_addresses': ('col_users_adress', 'Total de domicilios por usuario ($group por user_id).'),
    'vw_shipments_in_transit': ('col_shipment_tracking', 'Envíos con estado en_transito.'),
    'vw_seller_reviews': ('col_products_reviews', 'Total de reseñas y calificación promedio por vendedor (la usa GraphQL en sellerReviewStats).'),
    'vw_public_reviews': ('col_products_reviews', 'Reseñas de 4 y 5 estrellas con campos públicos (la usa GraphQL en publicReviews).'),
    'vw_logs_denied': ('col_logs', 'Intentos denegados: formato de la Unidad 2 (estado = denegado) y de la Unidad 3 (outcome = DENIED).'),
}


def ejemplo_sql(tabla, col, tipo):
    if (tabla, col) in EJ_TABLA: return EJ_TABLA[(tabla, col)]
    if col in EJ_COL: return EJ_COL[col]
    if 'timestamp' in tipo: return '2026-12-09 10:30:00'
    if tipo == 'boolean': return 'true'
    return '—'


def ejemplo_nosql(coleccion, campo):
    return EJ_NOSQL.get(f'{campo}@{coleccion}') or EJ_NOSQL.get(campo, '—')


def almacenamiento(campo, tipo, referencia):
    """Cómo guarda MongoDB el campo: referencia a SQL, subdocumento o arreglo embebido, o valor propio."""
    if referencia: return f'Referenciado → {referencia} (validado por la API)'
    if '[].' in campo: return 'Embebido (elemento del arreglo)'
    if '.' in campo: return 'Embebido (campo del subdocumento)'
    if 'array' in tipo: return 'Embebido (arreglo de subdocumentos)' if campo == 'events' else 'Embebido (arreglo)'
    if 'object' in tipo: return 'Embebido (subdocumento)'
    return 'Valor propio del documento'
