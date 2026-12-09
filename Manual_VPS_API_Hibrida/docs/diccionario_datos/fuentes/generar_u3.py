#!/usr/bin/env python3
"""Diccionario de datos y modelos · Unidad 3 (PostgreSQL db_ecommerce + MongoDB ecommerce).

Lee la estructura real de PostgreSQL (catálogo del motor) y los JSON Schema de MongoDB
(extraídos de mongodb/01_actualizar_u3.js) y genera, con el formato de Archify usado
por el equipo:
  diccionario-campos.csv   · diccionario campo por campo (formato Archify, 39 columnas)
  diccionario_datos.xlsx   · resumen + una hoja por tabla y por colección
  estructura.json          · todo el modelo en datos
  schema.dbml / diagrama_er.mmd · modelo relacional en DBML y Mermaid
  modelo_relacional.png    · diagrama del modelo relacional
  esquemas_nosql.png       · diagrama de las colecciones y sus referencias a SQL
  esquemas_nosql/*.json    · JSON Schema de cada colección
  index.html               · diccionario navegable
  informe-validacion.md    · conteos de control
No se publican valores de filas (solo conteos).
"""
from __future__ import annotations
import csv, json, os, re, subprocess, sys, html, datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from complementos import RECURSO, VISTAS_U2, ejemplo_sql, ejemplo_nosql, almacenamiento
import descripciones as DP

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'out/diccionario_datos')
PSQL = ['psql', '-h', os.environ.get('PGH', '/tmp'), '-p', os.environ.get('PGP', '5544'), '-U', 'postgres', '-d', os.environ.get('PGD', 'full_t'), '-tAc']
COUNTS = json.loads(Path('conteos.json').read_text()) if Path('conteos.json').exists() else {}
MONGO = json.loads(Path('mongo_estructura.json').read_text())
OUT.mkdir(parents=True, exist_ok=True)

def q(sql):
    r = subprocess.run(PSQL + [sql], capture_output=True, text=True, check=True).stdout.strip()
    return json.loads(r) if r else []

# ----------------------------------------------------------------- catálogo PostgreSQL
cols = q("""select json_agg(x order by tbl, pos) from (
  select c.relname tbl, a.attnum pos, a.attname col, format_type(a.atttypid, a.atttypmod) typ, a.attnotnull nn,
         pg_get_expr(d.adbin, d.adrelid) def, a.attidentity ident, a.attgenerated gen, col_description(c.oid, a.attnum) cmt
    from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r') x""")
cons = q("""select json_agg(x) from (
  select c.relname tbl, k.conname name, k.contype t, pg_get_constraintdef(k.oid) def,
         (select array_agg(a.attname order by u.ord) from unnest(k.conkey) with ordinality u(n, ord) join pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.n) cols,
         r.relname ref, (select array_agg(a.attname order by u.ord) from unnest(k.confkey) with ordinality u(n, ord) join pg_attribute a on a.attrelid = k.confrelid and a.attnum = u.n) refcols
    from pg_constraint k join pg_class c on c.oid = k.conrelid left join pg_class r on r.oid = k.confrelid
   where k.connamespace = 'public'::regnamespace) x""")
idx = q("""select json_agg(x) from (select tablename tbl, indexname name, indexdef def from pg_indexes where schemaname = 'public') x""")
trg = q("""select json_agg(x) from (select c.relname tbl, t.tgname name, p.proname fn from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_proc p on p.oid = t.tgfoid where not t.tgisinternal and c.relnamespace = 'public'::regnamespace) x""")
views = q("""select json_agg(x order by name) from (select viewname name, definition def from pg_views where schemaname = 'public') x""")
funcs = q("""select json_agg(x order by name) from (select p.proname name, pg_get_function_identity_arguments(p.oid) args, l.lanname lang, p.prosecdef secdef
   from pg_proc p join pg_language l on l.oid = p.prolang where p.pronamespace = 'public'::regnamespace and p.proname like 'fn\\_%') x""")
tcomments = {r['tbl']: r['cmt'] for r in q("select json_agg(x) from (select relname tbl, obj_description(oid) cmt from pg_class where relnamespace='public'::regnamespace and relkind='r') x")}

# ----------------------------------------------------------------- descripciones
MODULES = {
  'Usuarios y domicilios': ['tb_users', 'tb_people', 'tb_user_addresses', 'tbd_address_components'],
  'Catálogo': ['tbc_categories', 'tb_products', 'tbd_products_categories', 'tbd_products_users_providers', 'tbd_users_wishlist_products'],
  'Carrito y pedidos': ['tb_carts', 'tbd_carts_items', 'tbb_orders', 'tb_seller_orders', 'tbd_order_items', 'tb_shipments', 'tb_order_cancellations'],
  'Pagos': ['tbc_payment_methods_types', 'tbd_user_payment_methods', 'tb_payments', 'tb_payment_transactions', 'tb_refunds'],
  'Generador de datos': ['tbc_gen_given_names', 'tbc_gen_family_names', 'tbc_gen_email_domains', 'tbc_gen_phone_area_codes'],
  'Auditoría': ['tb_logs'],
}
TDESC = {
  'tb_users': ('Usuarios', 'Cada fila es una cuenta para iniciar sesión, con su rol de negocio y la versión de sus tokens.'),
  'tb_people': ('Personas', 'Datos personales de la cuenta: nombre, fecha de nacimiento, género, país y teléfono.'),
  'tb_user_addresses': ('Domicilios de pedidos', 'Domicilio de entrega guardado en SQL; los pedidos guardan aquí la copia del domicilio de MongoDB.'),
  'tbd_address_components': ('Componentes del domicilio', 'Partes jerárquicas del domicilio: país, estado, municipio, colonia, calle, número y código postal.'),
  'tbc_categories': ('Categorías', 'Categorías y subcategorías del catálogo.'),
  'tb_products': ('Productos', 'Ficha del producto: SKU, nombre, descripción, precio, existencia y estado.'),
  'tbd_products_categories': ('Productos por categoría', 'Relación muchos a muchos entre productos y categorías.'),
  'tbd_products_users_providers': ('Oferta de vendedores', 'Qué vendedor ofrece qué producto; Owner define al dueño que puede editarlo.'),
  'tbd_users_wishlist_products': ('Lista de deseos', 'Productos guardados por un usuario para comprar después (baja lógica).'),
  'tb_carts': ('Carritos', 'Un carrito por usuario.'),
  'tbd_carts_items': ('Renglones del carrito', 'Producto, vendedor y cantidad en el carrito.'),
  'tbb_orders': ('Pedidos', 'Pedido del comprador: clave de idempotencia, domicilio, totales y estado.'),
  'tb_seller_orders': ('Sub-pedidos por vendedor', 'Parte del pedido que atiende cada vendedor, con subtotal, envío y estado de surtido.'),
  'tbd_order_items': ('Renglones del pedido', 'Producto, vendedor, cantidad y precio conservado al momento de la compra.'),
  'tb_shipments': ('Envíos', 'Envío de cada sub-pedido: paquetería, guía, estado y fechas; su seguimiento detallado vive en MongoDB.'),
  'tb_order_cancellations': ('Cancelaciones', 'Solicitudes de cancelación de pedidos con motivo, estado y si requieren reembolso.'),
  'tbc_payment_methods_types': ('Tipos de método de pago', 'Catálogo: tarjeta de débito, crédito, SPEI, etc.'),
  'tbd_user_payment_methods': ('Métodos de pago del usuario', 'Instrumentos guardados como token del proveedor y últimos 4 dígitos; nunca el número completo.'),
  'tb_payments': ('Pagos', 'Pago de un pedido: importe, moneda, medio, proveedor, referencia y estado.'),
  'tb_payment_transactions': ('Transacciones de pago', 'Eventos del pago: creado, autorizado, capturado, fallido o reembolsado.'),
  'tb_refunds': ('Reembolsos', 'Devoluciones de dinero ligadas a un pago, con estado y motivo.'),
  'tbc_gen_given_names': ('Nombres (generador)', 'Catálogo de nombres por país, género y rango de años, con su frecuencia; lo usa la simulación.'),
  'tbc_gen_family_names': ('Apellidos (generador)', 'Catálogo de apellidos por país con su frecuencia.'),
  'tbc_gen_email_domains': ('Dominios de correo (generador)', 'Dominios de correo por país con su frecuencia.'),
  'tbc_gen_phone_area_codes': ('Ladas (generador)', 'Códigos de área telefónicos por país con su frecuencia.'),
  'tb_logs': ('Bitácora SQL', 'Bitácora inmutable: eventos de la API, cambios de los triggers (antes/después), GraphQL, simulación y migración.'),
}
CDESC = {
  'id': 'Identificador único del registro.', 'status': 'Estado lógico: true activo, false dado de baja (no se borra).',
  'creation_date': 'Fecha y hora de creación del registro.', 'last_update': 'Fecha y hora de la última modificación (la pone el trigger fn_touch_last_update).',
  'email': 'Correo de inicio de sesión; único.', 'nick': 'Nombre de usuario visible; único.', 'password_hash': 'Contraseña cifrada con bcrypt; nunca se devuelve por la API.',
  'last_login': 'Último inicio de sesión correcto.', 'role': 'Rol de negocio para la API (RBAC).', 'password_scheme': 'Esquema del hash: bcrypt o hash heredado de MySQL envuelto en bcrypt.',
  'token_version': 'Versión de tokens; al cambiar rol o desactivar la cuenta, los JWT anteriores dejan de ser válidos.',
  'user_id': 'Usuario dueño del registro.', 'product_id': 'Producto relacionado.', 'order_id': 'Pedido relacionado.', 'payment_id': 'Pago relacionado.',
  'seller_id': 'Vendedor relacionado.', 'provider_id': 'Vendedor que surte el producto.', 'category_id': 'Categoría relacionada.', 'cart_id': 'Carrito relacionado.',
  'seller_order_id': 'Sub-pedido del vendedor.', 'address_id': 'Domicilio de entrega (copia SQL).', 'quantity': 'Cantidad de piezas.',
  'given_names': 'Nombre(s) de la persona.', 'family_names': 'Apellido(s) de la persona.', 'birth_date': 'Fecha de nacimiento.', 'gender': 'Género declarado.',
  'country_code': 'País en código ISO de 2 letras.', 'phone': 'Teléfono de contacto.', 'courtesy_title': 'Tratamiento (Sr., Sra., Mr., Ms.).',
  'sku': 'Clave comercial única del producto.', 'name': 'Nombre.', 'description': 'Descripción.', 'current_price': 'Precio vigente en MXN.', 'current_stock': 'Existencia disponible.',
  'order_key': 'Clave única del pedido; es la Idempotency-Key de la API.', 'total_products': 'Número de piezas del pedido.', 'total_cost': 'Importe total del pedido en MXN.',
  'status_string': 'Estado del pedido (Registered, Payed, Sended, Delivered, Canceled...).', 'subtotal': 'Subtotal en MXN.', 'shipping_cost': 'Costo de envío en MXN.',
  'fulfillment_status': 'Estado de surtido del sub-pedido.', 'unit_price': 'Precio unitario conservado al comprar.', 'product_name': 'Nombre del producto conservado al comprar.',
  'carrier': 'Paquetería.', 'tracking_number': 'Número de guía.', 'shipment_status': 'Estado del envío.', 'shipped_at': 'Fecha de salida.', 'estimated_delivery': 'Fecha estimada de entrega.',
  'delivered_at': 'Fecha de entrega.', 'shipping_notes': 'Notas del envío.', 'requested_by': 'Usuario que solicitó la cancelación.', 'reason': 'Motivo.',
  'cancellation_status': 'Estado de la cancelación.', 'refund_required': 'Indica si la cancelación requiere reembolso.', 'resolution_notes': 'Notas de resolución.',
  'code': 'Código único del tipo.', 'payment_method_type_id': 'Tipo de método de pago.', 'provider': 'Proveedor de pago.', 'provider_method_ref': 'Token del proveedor (tok_...); dato sensible, nunca se devuelve.',
  'label': 'Etiqueta visible.', 'last_four': 'Últimos 4 dígitos del instrumento.', 'is_default': 'Indica si es el predeterminado del usuario.',
  'user_payment_method_id': 'Método de pago usado.', 'amount': 'Importe en MXN.', 'currency': 'Moneda (MXN).', 'payment_method': 'Medio de pago.', 'provider_reference': 'Referencia del proveedor.',
  'payment_status': 'Estado del pago.', 'paid_date': 'Fecha en que se pagó.', 'event_type': 'Tipo de evento del pago.', 'event_reference': 'Referencia del evento.', 'remarks': 'Observaciones.',
  'refund_status': 'Estado del reembolso.', 'requested_at': 'Fecha de solicitud.', 'processed_at': 'Fecha de resolución.', 'available_date': 'Fecha desde la que se ofrece el producto.',
  'type_ownership': 'Tipo de relación del vendedor con el producto (Owner, Reseller, Distributor).', 'sup_id_category': 'Categoría padre.',
  'address_label': 'Etiqueta del domicilio (Casa, Trabajo).', 'recipient_name': 'Nombre de quien recibe.', 'recipient_phone': 'Teléfono de quien recibe.',
  'delivery_instructions': 'Indicaciones de entrega; incluye la referencia al documento de MongoDB copiado.', 'latitude': 'Latitud.', 'longitude': 'Longitud.',
  'value': 'Valor del componente.', 'component_type': 'Tipo de componente (state, municipality, street...).', 'address_sup_id': 'Componente padre dentro del mismo domicilio.',
  'domain': 'Dominio de correo.', 'weight': 'Frecuencia relativa para elegir al azar.', 'area_code': 'Código de área.', 'birth_year_from': 'Primer año en que el nombre es común.', 'birth_year_to': 'Último año en que el nombre es común.',
  'event_id': 'Identificador único del evento (UUID).', 'request_id': 'Identificador de la solicitud HTTP; correlaciona eventos de ambos motores.', 'job_id': 'Simulación que generó el evento.',
  'occurred_at': 'Fecha y hora del evento.', 'engine': 'Motor o servicio de origen.', 'source': 'Origen: trigger, api, graphql, simulation o migration.', 'table_name': 'Tabla afectada.',
  'record_id': 'Registro afectado.', 'operation': 'Operación: CREATE, READ, UPDATE, DELETE, AUTH, SIMULATION u OTHER.', 'method': 'Método HTTP.', 'endpoint': 'Ruta de la API.',
  'actor_id': 'Usuario de negocio que hizo la operación.', 'actor_role': 'Rol de negocio del actor.', 'db_user': 'Cuenta del motor que ejecutó la operación.', 'ip': 'IP del cliente.',
  'before_data': 'Valores anteriores de los campos que cambiaron (datos sensibles ocultos).', 'after_data': 'Valores nuevos de los campos que cambiaron.',
  'outcome': 'Resultado: SUCCESS, DENIED, ERROR o PENDING.', 'http_status': 'Código HTTP de la respuesta.', 'duration_ms': 'Duración en milisegundos.', 'operation_status': 'Compatibilidad con la bitácora anterior: true si la operación terminó bien.',
}
SENSITIVE = {'password_hash': 'Confidencial', 'provider_method_ref': 'Confidencial', 'email': 'Personal', 'phone': 'Personal', 'recipient_phone': 'Personal',
             'birth_date': 'Personal', 'given_names': 'Personal', 'family_names': 'Personal', 'recipient_name': 'Personal', 'ip': 'Personal', 'latitude': 'Personal', 'longitude': 'Personal'}

def nature(col, typ):
    if col == 'id' or col.endswith('_id') or col in ('requested_by', 'sup_id_category', 'address_sup_id'): return ('Identificador o referencia', 'Nominal')
    if typ.startswith('numeric') or col in ('quantity', 'current_stock', 'weight', 'total_products', 'duration_ms'): return ('Medición o importe', 'Razón')
    if 'timestamp' in typ or typ == 'date': return ('Fecha u hora', 'Intervalo')
    if typ == 'boolean': return ('Indicador', 'Nominal (dicotómica)')
    if 'json' in typ: return ('Estructura JSON', 'No aplica')
    return ('Texto o código', 'Nominal')

# ----------------------------------------------------------------- armar modelo SQL
tables = {}
for c in cols:
    t = tables.setdefault(c['tbl'], {'name': c['tbl'], 'columns': [], 'constraints': [], 'indexes': [], 'triggers': []})
    t['columns'].append(c)
for k in cons: tables[k['tbl']]['constraints'].append(k)
for i in idx:
    if i['tbl'] in tables: tables[i['tbl']]['indexes'].append(i)
for g in trg: tables[g['tbl']]['triggers'].append(g)

def col_keys(t, col):
    pk = any(k['t'] == 'p' and col in k['cols'] for k in t['constraints'])
    fks = [k for k in t['constraints'] if k['t'] == 'f' and col in k['cols']]
    uq = any(k['t'] == 'u' and col in k['cols'] for k in t['constraints'])
    checks = [k for k in t['constraints'] if k['t'] == 'c' and re.search(rf'\b{re.escape(col)}\b', k['def'])]
    refs = [f"{k['ref']}.{k['refcols'][k['cols'].index(col)]}" for k in fks]
    return pk, refs, uq, checks

order = [t for m in MODULES.values() for t in m]
assert set(order) == set(tables), set(tables) ^ set(order)
model = {'source': {'postgresql': 'db_ecommerce (PostgreSQL 15) · catálogo del motor', 'mongodb': 'ecommerce (MongoDB 7) · JSON Schema de mongodb/01_actualizar_u3.js'},
         'generated': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'modules': MODULES, 'tables': [], 'views': views, 'functions': funcs, 'collections': []}
for name in order:
    t = tables[name]; title, desc = TDESC[name]
    tt = {'name': name, 'title': title, 'description': desc, 'module': next(m for m, ts in MODULES.items() if name in ts), 'row_count': COUNTS.get('sql', {}).get(name),
          'columns': [], 'constraints': [{'name': k['name'], 'type': {'p': 'PRIMARY KEY', 'f': 'FOREIGN KEY', 'u': 'UNIQUE', 'c': 'CHECK'}.get(k['t'], k['t']), 'definition': k['def']} for k in t['constraints']],
          'indexes': [{'name': i['name'], 'definition': i['def']} for i in t['indexes']], 'triggers': sorted({f"{g['name']} → {g['fn']}" for g in t['triggers']})}
    for c in t['columns']:
        pk, refs, uq, checks = col_keys(t, c['col'])
        origin = 'IDENTITY (generado por el motor)' if c['ident'] else ('Columna generada' if c['gen'] else ('DEFAULT ' + c['def'] if c['def'] else 'Lo envía la aplicación'))
        tt['columns'].append({'position': c['pos'], 'name': c['col'], 'type': c['typ'], 'nullable': not c['nn'], 'default': c['def'], 'origin': origin,
                              'pk': pk, 'fk': refs, 'unique': uq, 'checks': [k['def'] for k in checks],
                              'description': c['cmt'] or CDESC.get(c['col'], c['col'].replace('_', ' ').capitalize() + '.'),
                              'sensitivity': SENSITIVE.get(c['col'], 'Interna')})
    model['tables'].append(tt)

# ----------------------------------------------------------------- modelo NoSQL
NDESC = {
  'col_users_adress': ('Domicilios', 'Domicilios del usuario (varios por usuario, uno predeterminado); user_id referencia tb_users.id.', {'user_id': 'tb_users.id'}),
  'col_products_reviews': ('Reseñas', 'Reseñas de productos con moderación y baja lógica; una publicada por usuario y producto.', {'product_id': 'tb_products.id', 'user_id': 'tb_users.id', 'seller_id': 'tb_users.id'}),
  'col_shipment_tracking': ('Seguimiento de envíos', 'Historial de eventos de cada envío; uno por (order_id, shipment_id).', {'order_id': 'tbb_orders.id', 'seller_order_id': 'tb_seller_orders.id', 'shipment_id': 'tb_shipments.id', 'user_id': 'tb_users.id', 'seller_id': 'tb_users.id'}),
  'col_logs': ('Bitácora NoSQL', 'Eventos de MongoDB de la API y de GraphQL con el mismo formato que tb_logs; acepta el formato de la Unidad 2.', {'actor_id': 'tb_users.id'}),
}
def flatten(props, required, prefix=''):
    out = []
    for k, v in (props or {}).items():
        bt = v.get('bsonType') or ('enum' if 'enum' in v else '—')
        bt = ' | '.join(bt) if isinstance(bt, list) else bt
        rules = []
        PAT = {'^[0-9]{5}$': 'exactamente 5 números', '^[A-Z]{2}$': 'exactamente 2 letras mayúsculas'}
        TXT = {'minLength': 'mínimo {} caracteres', 'maxLength': 'máximo {} caracteres', 'minimum': 'valor mínimo {}', 'maximum': 'valor máximo {}',
               'minItems': 'mínimo {} elementos', 'maxItems': 'máximo {} elementos'}
        for r in ('minLength', 'maxLength', 'minimum', 'maximum', 'pattern', 'minItems', 'maxItems'):
            if r in v: rules.append(('formato: ' + PAT.get(v[r], v[r])) if r == 'pattern' else TXT[r].format(v[r]))
        if 'enum' in v: rules.append('valores permitidos: ' + ', '.join(map(str, v['enum'])))
        out.append({'name': prefix + k, 'type': bt, 'required': k in (required or []), 'rules': '; '.join(rules), 'description': v.get('description', '')})
        if v.get('properties'): out += flatten(v['properties'], v.get('required'), prefix + k + '.')
        if v.get('items', {}).get('properties'): out += flatten(v['items']['properties'], v['items'].get('required'), prefix + k + '[].')
    return out
for name, (title, desc, refs) in NDESC.items():
    v = MONGO['validators'][name]; s = v['schema']
    if 'anyOf' in s: s = next(x for x in s['anyOf'] if x.get('properties'))
    fields = flatten(s.get('properties'), s.get('required'))
    for f in fields:
        base = f['name'].split('.')[0]
        f['reference'] = refs.get(f['name'], '')
        if not f['description']: f['description'] = CDESC.get(base, '') if '.' not in f['name'] else ''
    model['collections'].append({'name': name, 'title': title, 'description': desc, 'validationLevel': v['validationLevel'], 'validationAction': v['validationAction'],
                                 'required': s.get('required', []), 'fields': fields, 'indexes': MONGO['indexes'].get(name, []), 'doc_count': COUNTS.get('mongo', {}).get(name),
                                 'schema': MONGO['validators'][name]['schema']})
    (OUT / 'esquemas_nosql').mkdir(exist_ok=True)
    (OUT / 'esquemas_nosql' / f'{name}.schema.json').write_text(json.dumps({'$jsonSchema': MONGO['validators'][name]['schema'], 'validationLevel': v['validationLevel'], 'validationAction': v['validationAction']}, ensure_ascii=False, indent=2), encoding='utf-8')
model['views_nosql'] = {n: {'viewOn': on, 'description': d, 'origen': 'Unidad 2' + (' (actualizada en la Unidad 3)' if n == 'vw_logs_denied' else '')} for n, (on, d) in VISTAS_U2.items()}
for t in model['tables']:
    t['description'] = DP.tabla(t['name'], t['description'])
    for c in t['columns']: c['description'] = DP.campo(t['name'], c['name'], c['description'])
for c in model['collections']:
    c['description'] = DP.tabla(c['name'], c['description'])
    for f in c['fields']: f['description'] = DP.campo(c['name'], f['name'], f['description'])
for t in model['tables']:
    t['api_resource'] = RECURSO.get(t['name'], '')
    for c in t['columns']: c['example'] = ejemplo_sql(t['name'], c['name'], c['type'])
for c in model['collections']:
    c['api_resource'] = RECURSO.get(c['name'], '')
    for f in c['fields']: f['example'] = ejemplo_nosql(c['name'], f['name']); f['storage'] = almacenamiento(f['name'], f['type'], f['reference'])
# quitar el índice que 02_indice_resenas.js elimina
for c in model['collections']:
    if c['name'] == 'col_products_reviews': c['indexes'] = [i for i in c['indexes'] if i['name'] != 'one_active_review_per_user']

(OUT / 'estructura.json').write_text(json.dumps(model, ensure_ascii=False, indent=2), encoding='utf-8')

# ----------------------------------------------------------------- CSV formato Archify
HEAD = ["Base de datos","Tipo de objeto","Tabla o vista","Descripción del objeto","Columna","Descripción de la columna","Tipo de dato","Longitud","Precisión","Escala decimal","Unidad","Formato","Composición","Naturaleza","Escala de medición","Dominio estructural","Dominio observado","Dominio funcional inferido","Clasificación funcional","Sensibilidad propuesta","Origen o generación","Permite NULL","Admite texto vacío","Puede omitirse al insertar","Valor predeterminado","Clave primaria","Clave foránea","Tabla y columna referenciadas","Índices y restricciones","Observaciones","Estado de verificación","total_registros_tabla","tipo_dato_motor","descripcion_dato","finalidad_dato","ejemplo_ilustrativo","clasificacion_dato","origen_dato","estado_interpretacion","recurso_api","almacenamiento_mongodb"]
def typeparts(t):
    m = re.match(r'(\w[\w ]*?)\((\d+)(?:,(\d+))?\)', t)
    if not m: return '', '', ''
    if m.group(3) is not None or t.startswith('numeric'): return '', m.group(2), m.group(3) or '0'
    return m.group(2), '', ''
EJ = {'integer': '123', 'bigint': '123', 'smallint': '1', 'boolean': 'true', 'date': '2026-12-09', 'uuid': '3f2a9c1e-…', 'jsonb': '{"campo": "valor"}', 'inet': '203.0.113.10'}
rows = []
for t in model['tables']:
    for c in t['columns']:
        ln, prec, sc = typeparts(c['type']); nat, esc = nature(c['name'], c['type'])
        idxs = [i['name'] for i in t['indexes'] if re.search(rf"\({'[^)]*'}\b{c['name']}\b", i['definition'])]
        unit = 'MXN' if c['type'].startswith('numeric') and any(x in c['name'] for x in ('price', 'cost', 'amount', 'subtotal')) else ('ms' if c['name'] == 'duration_ms' else 'No aplica')
        ej = c['example']
        rows.append(['db_ecommerce', 'Tabla', t['name'], t['description'], c['name'], c['description'], c['type'], ln, prec, sc, unit,
                     'ISO 8601' if 'timestamp' in c['type'] or c['type'] == 'date' else 'No aplica', 'Escalar' if 'json' not in c['type'] else 'Documento JSON', nat, esc,
                     ('NOT NULL. ' if not c['nullable'] else 'Admite NULL. ') + ('CHECK: ' + ' | '.join(c['checks']) if c['checks'] else 'Sin CHECK propio.'),
                     'No se publican valores de filas; solo conteos.', 'Según reglas de la API (validación Zod) y del motor.', nat, c['sensitivity'], c['origin'],
                     'Sí' if c['nullable'] else 'No', 'Sí' if 'char' in c['type'] or c['type'] == 'text' else 'No aplica',
                     'Sí' if (c['nullable'] or c['default'] or 'IDENTITY' in c['origin'] or c['origin'] == 'Columna generada') else 'No',
                     c['default'] or 'Sin DEFAULT', 'Sí' if c['pk'] else 'No', 'Sí' if c['fk'] else 'No', ', '.join(c['fk']),
                     ' | '.join(idxs + (['UNIQUE'] if c['unique'] else [])), 'Dato sensible: la API no lo expone.' if c['sensitivity'] == 'Confidencial' else '',
                     'Verificado contra el catálogo del motor', t['row_count'] if t['row_count'] is not None else '', c['type'], c['description'], t['title'], ej, nat, c['origin'], 'Verificado', t['api_resource'], 'No aplica (PostgreSQL)'])
for col in model['collections']:
    for f in col['fields']:
        rows.append(['ecommerce (MongoDB)', 'Colección', col['name'], col['description'], f['name'], f['description'], f['type'], '', '', '', 'No aplica',
                     'ISO 8601' if f['type'].startswith('date') else 'No aplica', f['storage'],
                     'Identificador o referencia' if f['reference'] else 'Atributo', 'Nominal', f['rules'] or 'Sin regla adicional', 'No se publican valores; solo conteos.',
                     'JSON Schema (' + col['validationLevel'] + ')', 'Referencia lógica a SQL' if f['reference'] else 'Atributo', SENSITIVE.get(f['name'].split('.')[-1], 'Interna'), 'Lo envía la API o GraphQL',
                     'No' if f['required'] else 'Sí (opcional)', 'Según regla', 'No' if f['required'] else 'Sí', 'Sin DEFAULT', 'Sí' if f['name'] == '_id' else 'No',
                     'Lógica' if f['reference'] else 'No', f['reference'], ' | '.join(i['name'] for i in col['indexes'] if f['name'] in i['key']), 'Referencia validada por la API antes de escribir.' if f['reference'] else '',
                     'Verificado contra JSON Schema', col['doc_count'] if col['doc_count'] is not None else '', f['type'], f['description'], col['title'], f['example'], 'Atributo', 'API / GraphQL', 'Verificado', col['api_resource'], f['storage']])
with open(OUT / 'diccionario-campos.csv', 'w', newline='', encoding='utf-8-sig') as fh:
    w = csv.writer(fh, quoting=csv.QUOTE_ALL); w.writerow(HEAD); w.writerows(rows)

# ----------------------------------------------------------------- DBML y Mermaid
dbml = ['// Modelo relacional · db_ecommerce · Unidad 3 (PostgreSQL 15)', '']
for t in model['tables']:
    dbml.append(f"Table {t['name']} [note: '{t['description'].replace(chr(39), '')}'] {{")
    for c in t['columns']:
        attrs = (['pk'] if c['pk'] else []) + (['not null'] if not c['nullable'] and not c['pk'] else []) + (['unique'] if c['unique'] else []) + ([f"default: `{c['default']}`"] if c['default'] and 'nextval' not in c['default'] else [])
        if 'IDENTITY' in c['origin']: attrs.append('increment')
        typ = '"' + c['type'] + '"' if ' ' in c['type'] or '(' in c['type'] else c['type']
        dbml.append(f"  {c['name']} {typ}" + (f" [{', '.join(attrs)}]" if attrs else ''))
    dbml.append('}'); dbml.append('')
for t in model['tables']:
    for k in t['constraints']:
        if k['type'] == 'FOREIGN KEY':
            m = re.match(r'FOREIGN KEY \(([^)]+)\) REFERENCES (\w+)\(([^)]+)\)', k['definition'])
            a = [x.strip() for x in m.group(1).split(',')]; b = [x.strip() for x in m.group(3).split(',')]
            src = f"{t['name']}.({', '.join(a)})" if len(a) > 1 else f"{t['name']}.{a[0]}"
            dst = f"{m.group(2)}.({', '.join(b)})" if len(b) > 1 else f"{m.group(2)}.{b[0]}"
            dbml.append(f"Ref: {src} > {dst}")
(OUT / 'schema.dbml').write_text('\n'.join(dbml) + '\n', encoding='utf-8')
mm = ['erDiagram']
for t in model['tables']:
    mm.append(f"  {t['name']} {{")
    for c in t['columns']:
        k = 'PK' if c['pk'] else ('FK' if c['fk'] else ('UK' if c['unique'] else ''))
        mm.append(f"    {re.sub(r'[^A-Za-z0-9_]', '_', c['type'])} {c['name']}{' ' + k if k else ''}")
    mm.append('  }')
seen = set()
for t in model['tables']:
    for c in t['columns']:
        for r in c['fk']:
            rt = r.split('.')[0]
            if (t['name'], rt) in seen: continue
            seen.add((t['name'], rt)); mm.append(f"  {rt} ||--o{{ {t['name']} : \"{c['name']}\"")
(OUT / 'diagrama_er.mmd').write_text('\n'.join(mm) + '\n', encoding='utf-8')

# ----------------------------------------------------------------- diagramas (Graphviz)
COLORS = {'Usuarios y domicilios': '#dbe9f7', 'Catálogo': '#e3f1e6', 'Carrito y pedidos': '#fff4d6', 'Pagos': '#f6e1e1', 'Generador de datos': '#eeeeee', 'Auditoría': '#efe3f5'}
def esc(s): return html.escape(str(s), quote=True)
dot = ['digraph MR {', 'graph [rankdir=TB, fontname="Arial", nodesep=0.25, ranksep=0.6, splines=true, pad=0.3, label="Modelo relacional · db_ecommerce (PostgreSQL) · Unidad 3", labelloc=t, fontsize=22];', 'node [shape=plaintext, fontname="Arial", fontsize=10];', 'edge [color="#7a8794", arrowsize=0.6];']
for mod, names in MODULES.items():
    dot.append(f'subgraph "cluster_{mod}" {{ label="{mod}"; fontsize=14; style="rounded,dashed"; color="#9aa7b4";')
    for name in names:
        t = next(x for x in model['tables'] if x['name'] == name)
        rowsh = ''.join(
            f'<tr><td align="left" port="{c["name"]}">{"<b>" if c["pk"] else ""}{esc(c["name"])}{"</b>" if c["pk"] else ""}</td><td align="left"><font color="#555555">{esc(c["type"].replace("character varying", "varchar").replace("timestamp without time zone", "timestamp").replace("timestamp with time zone", "timestamptz"))}</font></td><td>{"PK" if c["pk"] else ("FK" if c["fk"] else ("UK" if c["unique"] else ""))}</td></tr>'
            for c in t['columns'])
        dot.append(f'"{name}" [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="3"><tr><td colspan="3" bgcolor="{COLORS[mod]}"><b>{name}</b></td></tr>{rowsh}</table>>];')
    dot.append('}')
for t in model['tables']:
    for c in t['columns']:
        for r in c['fk']:
            rt, rc = r.split('.')
            if rt == t['name']: continue
            dot.append(f'"{t["name"]}":"{c["name"]}" -> "{rt}":"{rc}";')
dot.append('}')
(OUT / 'modelo_relacional.dot').write_text('\n'.join(dot), encoding='utf-8')
subprocess.run(['dot', '-Tpng', '-Gdpi=130', str(OUT / 'modelo_relacional.dot'), '-o', str(OUT / 'modelo_relacional.png')], check=True)
subprocess.run(['dot', '-Tsvg', str(OUT / 'modelo_relacional.dot'), '-o', str(OUT / 'modelo_relacional.svg')], check=True)

nd = ['digraph NoSQL {', 'graph [rankdir=TB, fontname="Arial", nodesep=0.5, ranksep=1.2, pad=0.3, label="Schemas NoSQL · ecommerce (MongoDB) y referencias lógicas a PostgreSQL", labelloc=t, fontsize=20];', 'node [shape=plaintext, fontname="Arial", fontsize=10];', 'edge [style=dashed, color="#8a5a9e", arrowsize=0.6, fontname="Arial", fontsize=9];']
for col in model['collections']:
    rowsh = ''.join(f'<tr><td align="left" port="{esc(f["name"]).replace(".", "_").replace("[]", "")}">{"<b>" if f["required"] else ""}{esc(f["name"])}{"</b>" if f["required"] else ""}</td><td align="left"><font color="#555555">{esc(f["type"])}</font></td></tr>' for f in col['fields'])
    nd.append(f'"{col["name"]}" [label=<<table border="0" cellborder="1" cellspacing="0" cellpadding="3"><tr><td colspan="2" bgcolor="#efe3f5"><b>{col["name"]}</b><br/><font point-size="8">JSON Schema · {col["validationLevel"]}</font></td></tr>{rowsh}</table>>];')
sqlt = sorted({f['reference'].split('.')[0] for c in model['collections'] for f in c['fields'] if f['reference']})
for s in sqlt: nd.append(f'"{s}" [shape=box, style="rounded,filled", fillcolor="#dbe9f7", color="#3d6fa3", label="{s}\\n(PostgreSQL)"];')
for col in model['collections']:
    for f in col['fields']:
        if f['reference']: nd.append(f'"{col["name"]}":"{f["name"]}" -> "{f["reference"].split(".")[0]}" [label="{f["name"]}"];')
nd.append('}')
(OUT / 'esquemas_nosql.dot').write_text('\n'.join(nd), encoding='utf-8')
subprocess.run(['dot', '-Tpng', '-Gdpi=120', str(OUT / 'esquemas_nosql.dot'), '-o', str(OUT / 'esquemas_nosql.png')], check=True)

# ----------------------------------------------------------------- Excel
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
wb = Workbook(); ws = wb.active; ws.title = 'Resumen'
thin = Side(style='thin', color='999999'); B = Border(left=thin, right=thin, top=thin, bottom=thin); HF = PatternFill('solid', fgColor='D9D9D9')
def sheet(ws, header, data, widths):
    ws.append(header)
    for c in ws[ws.max_row]: c.font = Font(bold=True); c.fill = HF; c.border = B; c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    for r in data:
        ws.append(r)
        for c in ws[ws.max_row]: c.border = B; c.alignment = Alignment(vertical='top', wrap_text=True)
    for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = ws.cell(row=ws.max_row - len(data) + 0, column=1) if False else 'A3'
ws.append(['Diccionario de datos · Unidad 3 · db_ecommerce (PostgreSQL) + ecommerce (MongoDB)']); ws['A1'].font = Font(bold=True, size=14)
sheet(ws, ['Objeto', 'Tipo', 'Módulo', 'Descripción', 'Columnas/campos', 'Registros/documentos'],
      [[t['name'], 'Tabla', t['module'], t['description'], len(t['columns']), t['row_count'] if t['row_count'] is not None else ''] for t in model['tables']] +
      [[c['name'], 'Colección', 'MongoDB', c['description'], len(c['fields']), c['doc_count'] if c['doc_count'] is not None else ''] for c in model['collections']], [30, 11, 22, 70, 14, 16])
for t in model['tables']:
    w2 = wb.create_sheet(t['name'][:31]); w2.append([f"{t['name']} · {t['title']}"]); w2['A1'].font = Font(bold=True, size=13)
    sheet(w2, ['#', 'Columna', 'Tipo', 'NULL', 'Default', 'Llave', 'Referencia', 'CHECK', 'Descripción', 'Sensibilidad'],
          [[c['position'], c['name'], c['type'], 'Sí' if c['nullable'] else 'No', c['default'] or '', 'PK' if c['pk'] else ('FK' if c['fk'] else ('UK' if c['unique'] else '')), ', '.join(c['fk']), ' | '.join(c['checks']), c['description'], c['sensitivity']] for c in t['columns']],
          [5, 24, 26, 7, 22, 7, 24, 40, 55, 13])
for c in model['collections']:
    w2 = wb.create_sheet(c['name'][:31]); w2.append([f"{c['name']} · {c['title']} (MongoDB)"]); w2['A1'].font = Font(bold=True, size=13)
    sheet(w2, ['Campo', 'Tipo BSON', 'Obligatorio', 'Reglas', 'Referencia SQL', 'Descripción'],
          [[f['name'], f['type'], 'Sí' if f['required'] else 'No', f['rules'], f['reference'], f['description']] for f in c['fields']], [26, 22, 12, 50, 22, 50])
wv = wb.create_sheet('Vistas'); sheet(wv, ['Vista', 'Definición'], [[v['name'], re.sub(r'\s+', ' ', v['def'])[:500]] for v in model['views']], [40, 120])
wb.save(OUT / 'diccionario_datos.xlsx')

# ----------------------------------------------------------------- HTML
def tbl(head, body):
    return '<table><thead><tr>' + ''.join(f'<th>{esc(h)}</th>' for h in head) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{esc(x)}</td>' for x in r) + '</tr>' for r in body) + '</tbody></table>'
sec = []
for t in model['tables']:
    sec.append(f'<section class="obj" data-q="{esc(t["name"] + " " + t["title"] + " " + " ".join(c["name"] for c in t["columns"]))}"><h3 id="{t["name"]}">{t["name"]} <small>{esc(t["title"])} · {esc(t["module"])}{" · " + str(t["row_count"]) + " filas" if t["row_count"] is not None else ""}</small></h3><p>{esc(t["description"])}</p>'
               + tbl(['#', 'Columna', 'Tipo', 'NULL', 'Default', 'Llave', 'Referencia', 'Descripción'], [[c['position'], c['name'], c['type'], 'Sí' if c['nullable'] else 'No', c['default'] or '', 'PK' if c['pk'] else ('FK' if c['fk'] else ('UK' if c['unique'] else '')), ', '.join(c['fk']), c['description']] for c in t['columns']])
               + '<details><summary>Restricciones, índices y triggers</summary>' + tbl(['Nombre', 'Tipo', 'Definición'], [[k['name'], k['type'], k['definition']] for k in t['constraints']] + [[i['name'], 'INDEX', i['definition']] for i in t['indexes']] + [[g, 'TRIGGER', ''] for g in t['triggers']]) + '</details></section>')
for c in model['collections']:
    sec.append(f'<section class="obj" data-q="{esc(c["name"] + " " + c["title"] + " " + " ".join(f["name"] for f in c["fields"]))}"><h3 id="{c["name"]}">{c["name"]} <small>{esc(c["title"])} · MongoDB{" · " + str(c["doc_count"]) + " documentos" if c["doc_count"] is not None else ""}</small></h3><p>{esc(c["description"])} Validación: {c["validationLevel"]}/{c["validationAction"]}.</p>'
               + tbl(['Campo', 'Tipo BSON', 'Obligatorio', 'Reglas', 'Referencia SQL', 'Descripción'], [[f['name'], f['type'], 'Sí' if f['required'] else 'No', f['rules'], f['reference'], f['description']] for f in c['fields']])
               + '<details><summary>Índices</summary>' + tbl(['Nombre', 'Llave', 'Opciones'], [[i['name'], json.dumps(i['key']), json.dumps({k: v for k, v in i.items() if k not in ('name', 'key')}, ensure_ascii=False)] for i in c['indexes']]) + '</details></section>')
nav = ''.join(f'<li><b>{esc(m)}</b><ul>' + ''.join(f'<li><a href="#{n}">{n}</a></li>' for n in ns) + '</ul></li>' for m, ns in MODULES.items()) + '<li><b>MongoDB</b><ul>' + ''.join(f'<li><a href="#{c["name"]}">{c["name"]}</a></li>' for c in model['collections']) + '</ul></li>'
page = f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Diccionario de datos · Unidad 3</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{{font-family:Arial,sans-serif;margin:0;display:flex;color:#222}}nav{{width:270px;height:100vh;overflow:auto;position:sticky;top:0;background:#f4f6f8;padding:12px;font-size:13px;box-sizing:border-box}}nav ul{{list-style:none;padding-left:10px;margin:4px 0}}main{{flex:1;padding:20px 28px;max-width:1300px}}
table{{border-collapse:collapse;width:100%;font-size:12.5px;margin:6px 0 10px}}th,td{{border:1px solid #bbb;padding:4px 6px;vertical-align:top;text-align:left}}th{{background:#d9d9d9}}h3 small{{color:#666;font-weight:normal;font-size:13px}}
input{{width:100%;padding:8px;margin-bottom:10px;box-sizing:border-box}}.obj{{border-top:1px solid #ddd;padding-top:6px}}img{{max-width:100%;border:1px solid #ccc}}a{{color:#1f4e79}}</style></head><body>
<nav><input id="q" placeholder="Buscar tabla, colección o campo..."><ul>{nav}</ul></nav><main>
<h1>Diccionario de datos · Unidad 3</h1><p>db_ecommerce (PostgreSQL 15) · {len(model["tables"])} tablas, {sum(len(t["columns"]) for t in model["tables"])} columnas, {len(model["views"])} vistas · ecommerce (MongoDB 7) · {len(model["collections"])} colecciones. Generado el {model["generated"]} desde el catálogo del motor y los JSON Schema. No se publican valores de filas.</p>
<h2>Modelo relacional</h2><a href="modelo_relacional.svg"><img src="modelo_relacional.png" alt="Modelo relacional"></a><h2>Schemas NoSQL</h2><img src="esquemas_nosql.png" alt="Schemas NoSQL">
<h2>Objetos</h2>{"".join(sec)}
<h2>Vistas</h2>{tbl(["Vista", "Definición"], [[v["name"], re.sub(r"\s+", " ", v["def"])[:300]] for v in model["views"]])}
<h2>Funciones</h2>{tbl(["Función", "Argumentos", "Lenguaje", "SECURITY DEFINER"], [[f["name"], f["args"], f["lang"], "Sí" if f["secdef"] else "No"] for f in model["functions"]])}
</main><script>document.getElementById('q').addEventListener('input',e=>{{const v=e.target.value.toLowerCase();document.querySelectorAll('.obj').forEach(s=>s.style.display=s.dataset.q.toLowerCase().includes(v)?'':'none')}})</script></body></html>'''
(OUT / 'index.html').write_text(page, encoding='utf-8')

# ----------------------------------------------------------------- informe
nfk = sum(1 for t in model['tables'] for k in t['constraints'] if k['type'] == 'FOREIGN KEY')
nck = sum(1 for t in model['tables'] for k in t['constraints'] if k['type'] == 'CHECK')
ntr = sum(len(t['triggers']) for t in model['tables'])
rep = f"""# Informe de validación · Unidad 3

Generado: {model['generated']}

| Control | Valor |
|---|---|
| Tablas (PostgreSQL) | {len(model['tables'])} |
| Columnas | {sum(len(t['columns']) for t in model['tables'])} |
| Llaves foráneas | {nfk} |
| Restricciones CHECK | {nck} |
| Triggers | {ntr} |
| Vistas | {len(model['views'])} |
| Funciones propias (fn_*) | {len(model['functions'])} |
| Colecciones (MongoDB) | {len(model['collections'])} |
| Campos documentados (MongoDB) | {sum(len(c['fields']) for c in model['collections'])} |
| Vistas NoSQL | {len(model['views_nosql'])} |
| Filas registradas en el CSV | {len(rows)} |
| Conteos de registros | {'Tomados del VPS (9 de diciembre de 2026)' if COUNTS else 'Pendientes'} |
| Registros SQL totales | {sum(COUNTS.get('sql', {}).values()):,} |
| Documentos MongoDB totales | {sum(COUNTS.get('mongo', {}).values()):,} |

Fuente: catálogo de PostgreSQL (pg_catalog) y JSON Schema de mongodb/01_actualizar_u3.js. No se publican valores de filas.
"""
(OUT / 'informe-validacion.md').write_text(rep, encoding='utf-8')
print(rep)
