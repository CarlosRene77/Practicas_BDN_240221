#!/usr/bin/env python3
"""index.html de la Unidad 3 con el MISMO diseño del diccionario de la Práctica 4 (DATA / ATLAS).

Reutiliza write_html() de ../generar.py (raíz del repositorio) y solo sustituye las cifras que
estaban fijas para MySQL; los datos salen de estructura.json (generado por generar_u3.py).
Uso: python html_atlas.py <ruta a generar.py> <carpeta diccionario_datos>
"""
import importlib.util, json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import descripciones as DP

GEN = Path(sys.argv[1]); OUT = Path(sys.argv[2])
model = json.loads((OUT / 'estructura.json').read_text(encoding='utf-8'))

# ---------------------------------------------------------------- cargar y adaptar write_html
spec = importlib.util.spec_from_file_location('gen_p4', GEN); g = importlib.util.module_from_spec(spec); spec.loader.exec_module(g)
src = GEN.read_text(encoding='utf-8')
fn = src[src.index('def write_html('):src.index('def write_dbml(')]
MOD_COLORS = {'Usuarios y domicilios': '#22d3ee', 'Catálogo': '#a78bfa', 'Carrito y pedidos': '#34d399', 'Pagos': '#fbbf24',
              'Generador de datos': '#fb7185', 'Auditoría': '#94a3b8', 'MongoDB (NoSQL)': '#4ade80'}
rep = [
  (re.search(r'module_colors = \{[^}]*\}', fn).group(0), 'module_colors = ' + json.dumps(MOD_COLORS, ensure_ascii=False)),
  ('if len(svg_edge_parts) != CONTROL_CHECKS:', 'if False:'),
  ('("Trazabilidad por tabla","Trazabilidad por caso de prueba","Reportes")', '("Trazabilidad por tabla","Bitácora y correlación","Reportes","Vistas MongoDB")'),
  ('<th>NULL</th><th>Default</th><th>Extras</th>', '<th title="¿Puede quedar vacío?">NULL (vacío)</th><th title="Valor que se pone solo si no se captura">Default (valor inicial)</th><th title="Detalles adicionales">Detalles</th>'),
  ('<h2>Vistas · 32</h2>', "<h2>Vistas · {len(data['views'])}</h2>"),
  ('<h2>Triggers · 72</h2>', "<h2>Triggers · {len(data['triggers'])}</h2>"),
  ('<h2>Procedimientos y funciones · 14</h2>', "<h2>Funciones · {len(data['procedures'])+len(data['functions'])}</h2>"),
  ('<h2>Restricciones CHECK · 19</h2>', "<h2>Restricciones CHECK · {len(data['checks'])}</h2>"),
  ('DIAGRAMA SVG NATIVO · 42 RELACIONES', 'DIAGRAMA SVG NATIVO · {len(svg_edge_parts)} RELACIONES'),
  ('MYSQL · DOCUMENTACIÓN TÉCNICA', 'POSTGRESQL + MONGODB · UNIDAD 3'),
  ('RELATIONAL SCHEMA BROWSER', 'HYBRID SCHEMA BROWSER'),
  ('<p>Vista técnica del esquema, sus relaciones y volumen de datos.</p>', '<p>Esquema híbrido de la API: 26 tablas en PostgreSQL y 4 colecciones en MongoDB, sus relaciones (las de MongoDB son referencias lógicas validadas por la API) y el volumen de datos en el VPS.</p>'),
  ('CONTEOS BASADOS EN INSERTS DEL DUMP', 'CATÁLOGO DE POSTGRESQL + JSON SCHEMA DE MONGODB · CONTEOS TOMADOS DEL VPS EL 9 DE DICIEMBRE DE 2026'),
  ('El alta registra todos los valores; el cambio registra solo los campos modificados con sus valores anteriores y nuevos; la baja guarda los valores que tenía el registro.',
   'Los triggers son reglas automáticas de la base de datos. Los terminados en _audit anotan en la bitácora cada alta, cambio o baja (cómo estaba el dato antes y cómo quedó, quién lo hizo y desde dónde). Los terminados en _touch actualizan solos la fecha de última modificación. Los de tb_logs impiden que la bitácora se modifique o se borre.'),
  ('("Procedimientos", data["metrics"]["procedures"])', '("Colecciones", data["metrics"]["collections"])'),
  ('("Funciones", data["metrics"]["functions"])', '("Documentos", f"{data[\'metrics\'][\'documents\']:,}")'),
  ('<a class="nav-item" href="#routines">Rutinas</a>', '<a class="nav-item" href="#routines">Funciones</a>'),
  ('<div class="side-label">Esquema · {len(data[\'tables\'])} tablas</div>', '<div class="side-label">Esquema · {data[\'metrics\'][\'tables\']} tablas + {data[\'metrics\'][\'collections\']} colecciones</div>'),
]
for a, b in rep:
    if a not in fn: print('AVISO: no se encontró', a[:60])
    fn = fn.replace(a, b)
g.MODULES = {**model['modules'], 'MongoDB (NoSQL)': [c['name'] for c in model['collections']]}
g.OUT = OUT
exec(compile(fn, str(GEN), 'exec'), g.__dict__)

# ---------------------------------------------------------------- adaptar datos al formato de la Práctica 4
def tparts(t):
    m = re.search(r'\((\d+(?:,\d+)?)\)', t); return m.group(1) if m else '—'
def check_text(expr):
    e = expr
    m = re.search(r"\(\((\w+)\)::text = ANY \(\(ARRAY\[(.*?)\]\)", e) or re.search(r"(\w+) = ANY \(ARRAY\[(.*?)\]", e)
    if m: return f"El campo {m.group(1)} solo acepta estos valores: " + ', '.join(re.findall(r"'([^']+)'", m.group(2))) + '.'
    m = re.search(r'\((\w+) >= \(?0', e)
    if m and ' AND ' not in e: return f'El campo {m.group(1)} no puede ser un número negativo.'
    m = re.search(r'\((\w+) > \(?0', e)
    if m and ' AND ' not in e: return f'El campo {m.group(1)} debe ser mayor que cero.'
    if 'char_length(TRIM' in e or 'btrim' in e: return 'El texto no puede quedar vacío ni contener solo espacios.'
    if 'BETWEEN' in e: return 'El valor debe estar dentro del rango: ' + re.sub(r'[()]', '', e.replace('CHECK', '')).strip() + '.'
    PLANO = {'latitude IS NULL) AND (longitude IS NULL': 'Latitud y longitud van juntas: o se capturan las dos o ninguna.',
             'latitude >=': 'La latitud debe estar entre -90 y 90 (rango válido en el mapa).',
             'longitude >=': 'La longitud debe estar entre -180 y 180 (rango válido en el mapa).',
             'total_products >= 0': 'El total de piezas y el importe del pedido no pueden ser negativos.',
             'delivered_at >= shipped_at': 'La fecha de entrega no puede ser anterior a la fecha en que salió el paquete.',
             'birth_year_from <= birth_year_to': 'El año inicial no puede ser mayor que el año final.'}
    for k, v in PLANO.items():
        if k in e: return v
    return 'Regla: ' + e.replace('CHECK ', '')
tables = []
for t in model['tables']:
    fks = []
    for k in t['constraints']:
        if k['type'] == 'FOREIGN KEY':
            m = re.match(r'FOREIGN KEY \(([^)]+)\) REFERENCES (\w+)\(([^)]+)\)', k['definition'])
            fks.append({'name': k['name'], 'columns': [x.strip() for x in m.group(1).split(',')], 'table': m.group(2), 'references': [x.strip() for x in m.group(3).split(',')]})
    fkcols = {c for f in fks for c in f['columns']}
    cols = [{'position': c['position'], 'name': c['name'], 'type': c['type'].replace('character varying', 'varchar').replace('timestamp without time zone', 'timestamp').replace('timestamp with time zone', 'timestamptz'),
             'length': tparts(c['type']), 'nullable': 'Sí' if c['nullable'] else 'No', 'default': c['default'] or '—',
             'extras': 'IDENTITY' if 'IDENTITY' in c['origin'] else ('GENERATED' if c['origin'] == 'Columna generada' else '—'),
             'key': ' · '.join(x for x in ['PK' if c['pk'] else '', ('FK → ' + ', '.join(f.split('.')[0] for f in c['fk'])) if c['name'] in fkcols else '', 'UK' if c['unique'] and not c['pk'] else ''] if x) or 'No',
             'description': c['description'] + (f" Ej.: {c['example']}" if c.get('example') not in (None, '', '—') else '')} for c in t['columns']]
    tables.append({'name': t['name'], 'description': t['description'] + (f" Recurso API: {t['api_resource']}." if t.get('api_resource') else ''), 'row_count': t['row_count'] or 0, 'columns': cols, 'foreign_keys': fks,
                   'primary_key': [c['name'] for c in t['columns'] if c['pk']], 'engine': 'PostgreSQL', 'module': t['module'],
                   'checks': [{'name': k['name'], 'expression': k['definition']} for k in t['constraints'] if k['type'] == 'CHECK']})
for col in model['collections']:
    fields = [{'position': 1, 'name': '_id', 'type': 'objectId', 'length': '—', 'nullable': 'No', 'default': 'ObjectId()', 'extras': 'Lo genera MongoDB', 'key': 'PK', 'description': 'Código único que MongoDB le asigna a cada documento; no se repite. Ej.: 6b18f8e8a4b28fcca6740874'}]
    fks = []
    for i, f in enumerate(col['fields'], 2):
        ref = f['reference']
        fields.append({'position': i, 'name': f['name'], 'type': f['type'], 'length': '—', 'nullable': 'No' if f['required'] else 'Sí', 'default': '—',
                       'extras': ' · '.join(x for x in [f.get('storage', ''), f['rules']] if x) or '—', 'key': ('FK → ' + ref.split('.')[0] + ' (lógica)') if ref else 'No', 'description': (f['description'] or '—') + (f" Ej.: {f['example']}" if f.get('example') not in (None, '', '—') else '')})
        if ref and '.' not in f['name']: fks.append({'name': f'ref_{col["name"]}_{f["name"]}', 'columns': [f['name']], 'table': ref.split('.')[0], 'references': [ref.split('.')[1]]})
    desc = col['description'] + (f" Recurso API: {col['api_resource']}." if col.get('api_resource') else '') + " MongoDB revisa la forma de cada documento con reglas de validación (JSON Schema). Los campos con punto, como location.lat o events[].status, son datos que van dentro de otro campo."
    tables.append({'name': col['name'], 'description': desc, 'row_count': col['doc_count'] or 0, 'columns': fields, 'foreign_keys': fks, 'primary_key': ['_id'],
                   'engine': 'MongoDB', 'module': 'MongoDB (NoSQL)', 'checks': []})

VDESC = {'vw_trazabilidad_nuevas_tablas': 'Historial de cambios de las tablas agregadas en la Unidad 3 (tbb_orders, tb_seller_orders y relacionadas).',
         'vw_trazabilidad_catalogos_generador': 'Historial de cambios de los catálogos tbc_gen_* del generador de datos.',
         'vw_total_products_by_category': 'Cuántos productos hay en cada categoría.',
         'vw_logs_por_solicitud': 'Junta todos los eventos de una misma petición (mismo request_id) para ver paso a paso lo que hizo, en PostgreSQL y en MongoDB.',
         'vw_logs_estadisticas': 'Resumen de la bitácora: cuántas operaciones hubo por día, por base de datos, por tipo de usuario, por tipo de acción y por resultado.'}
views = []
for v in model['views']:
    fam = 'Trazabilidad por tabla' if v['name'].startswith('vw_trazabilidad_') else ('Bitácora y correlación' if v['name'].startswith('vw_logs') else 'Reportes')
    views.append({'name': v['name'], 'kind': 'view', 'family': fam, 'description': VDESC.get(v['name'], DP.VISTA_TRAZ.format(t=v['name'].replace('vw_trazabilidad_', '')))})
NVDESC = {'vw_logs_denied': 'Intentos denegados en col_logs (formato de la Unidad 2 y formato nuevo).'}
for n, v in model.get('views_nosql', {}).items():
    views.append({'name': n, 'kind': 'view', 'family': 'Vistas MongoDB', 'description': f"{v['description']} Colección: {v['viewOn']} · {v['origen']}."})
FDESC = {'fn_touch_last_update': 'Actualiza last_update en cada modificación (trigger BEFORE UPDATE).',
         'fn_set_audit_context': 'La API la llama al iniciar cada transacción para indicar actor, rol, request_id, IP, método, ruta, origen y job_id.',
         'fn_ctx': 'Lee un valor del contexto de auditoría de la transacción actual.',
         'fn_redact': 'Oculta datos sensibles (contraseñas, tokens) antes de guardarlos en la bitácora.',
         'fn_logs_immutable': 'Impide modificar o borrar registros de tb_logs.',
         'fn_audit_row': 'Trigger genérico de auditoría: guarda en tb_logs los valores antes y después de cada alta, cambio o baja.',
         'fn_log_event': 'Registra eventos sin cambio de datos (lecturas, accesos, denegaciones, errores) sin que la API tenga permiso INSERT en tb_logs.'}
functions = [{'kind': 'function', 'name': f['name'], 'parameters': f['args'] or 'Sin parámetros', 'description': DP.FUNCIONES.get(f['name'], FDESC.get(f['name'], '')) + (' Se ejecuta con permisos propios y controlados (SECURITY DEFINER).' if f['secdef'] else '')} for f in model['functions']]
triggers = [{'kind': 'trigger', 'name': x.split(' → ')[0]} for t in model['tables'] for x in t['triggers']]
checks = [{'name': k['name'], 'expression': k['expression'], 'table': t['name'], 'description': check_text(k['expression'])} for t in tables for k in t['checks']]
sqlt = [t for t in tables if t['engine'] == 'PostgreSQL']
data = {'source': 'db_ecommerce (PostgreSQL 15) + ecommerce (MongoDB 7) · VPS peiutxj.tech',
        'metrics': {'tables': len(sqlt), 'columns': sum(len(t['columns']) for t in sqlt), 'records': sum(t['row_count'] for t in sqlt),
                    'foreign_keys': sum(len(t['foreign_keys']) for t in tables), 'views': len(views), 'triggers': len(triggers),
                    'procedures': 0, 'functions': len(functions), 'routines': len(functions),
                    'collections': len(model['collections']), 'documents': sum(c['doc_count'] or 0 for c in model['collections'])},
        'tables': tables, 'views': views, 'triggers': triggers, 'procedures': [], 'functions': functions, 'checks': checks}
g.write_html(data)
h = (OUT / 'index.html').read_text(encoding='utf-8')
h = h.replace('<title>Diccionario de datos · ', '<title>Diccionario de datos · Unidad 3 · ')
import html as _h
gl = ''.join(f'<div class="gl-item"><div class="gl-term">{_h.escape(a)}</div><div class="gl-def">{_h.escape(b)}</div></div>' for a, b in DP.GLOSARIO)
guia = ('<section class="glosario" id="como-leer"><div class="section-head"><div><div class="eyebrow">ANTES DE EMPEZAR</div><h2>¿Cómo leer este diccionario?</h2></div></div>'
        '<p class="gl-intro">Este documento explica, en palabras sencillas, qué información guarda la tienda en línea y para qué sirve cada dato. '
        'La información vive en dos bases de datos: <b>PostgreSQL</b> (tablas, para cuentas, productos, pedidos y pagos) y <b>MongoDB</b> (documentos, para domicilios, reseñas, seguimiento de envíos y bitácora). '
        'Cada tabla tiene una descripción, la dirección de la API que la usa y la lista de sus campos con un ejemplo inventado. Estos son los términos que aparecen:</p>'
        f'<div class="gl-grid">{gl}</div></section>')
css = ('.glosario{margin:0 0 46px}.gl-intro{color:var(--muted);max-width:980px;margin:0 0 16px}.gl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px}'
       '.gl-item{background:linear-gradient(145deg,#18181b,#111113);border:1px solid var(--line);border-radius:10px;padding:13px 15px}'
       '.gl-term{font:600 12px "DM Mono",monospace;color:var(--amber);margin-bottom:5px}.gl-def{color:#d4d4d8;font-size:13px}')
anchor = '<div class="section-head"><div><div class="eyebrow">CATÁLOGO</div>'
assert anchor in h; h = h.replace(anchor, guia + anchor, 1)
h = h.replace('</style>', css + '</style>', 1)
nav = '<a class="nav-item" href="#relational-diagram">'
if nav in h: h = h.replace(nav, '<a class="nav-item" href="#como-leer">Cómo leer</a>' + nav, 1)
(OUT / 'index.html').write_text(h, encoding='utf-8')
print('index.html', len(h), 'bytes ·', data['metrics'])

# Excel, Mermaid y DBML con las mismas funciones de la Práctica 4 (mismo estilo)
for name in ('write_excel', 'write_mermaid'):
    try:
        getattr(g, name)(data); print(name, 'ok')
    except Exception as err:
        print(name, 'no se pudo:', err)

# --- Excel: títulos de la Unidad 3 y columnas exigidas por la guía (ejemplo, recurso API, almacenamiento)
from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
xl = OUT / 'diccionario_datos.xlsx'; wb = load_workbook(xl)
d = wb['Dashboard']; d['A1'] = 'DICCIONARIO DE DATOS  /  POSTGRESQL + MONGODB  ·  UNIDAD 3'
d['A2'] = f"Fuente: {data['source']}   ·   Conteos tomados del VPS (sin valores de filas)"
byname = {t['name']: t for t in model['tables']}; bycol = {c['name']: c for c in model['collections']}
hdr_font = None
for t in tables:
    sh = wb[g.safe_sheet_name(t['name'])] if g.safe_sheet_name(t['name']) in wb.sheetnames else None
    if not sh: continue
    src = byname.get(t['name']) or bycol.get(t['name'])
    hdr_font = sh.cell(3, 1).font.copy(); hdr_fill = sh.cell(3, 1).fill.copy()
    for j, h in ((10, 'Ejemplo sintético'), (11, 'Recurso API' if t['engine'] == 'PostgreSQL' else 'Embebido / referenciado')):
        c = sh.cell(3, j, h); c.font = hdr_font; c.fill = hdr_fill; c.alignment = Alignment(wrap_text=True, vertical='center')
    if t['engine'] == 'PostgreSQL':
        for i, col in enumerate(src['columns']):
            sh.cell(4 + i, 10, col.get('example', '')); sh.cell(4 + i, 11, src.get('api_resource', '') if i == 0 else '↑')
    else:
        ex = {f['name']: f for f in src['fields']}
        for r in range(4, sh.max_row + 1):
            f = ex.get(sh.cell(r, 2).value)
            if f: sh.cell(r, 10, f.get('example', '')); sh.cell(r, 11, f.get('storage', ''))
            elif sh.cell(r, 2).value == '_id': sh.cell(r, 10, 'ObjectId("6b18…")'); sh.cell(r, 11, 'Valor propio del documento')
    sh.column_dimensions['J'].width = 30; sh.column_dimensions['K'].width = 46
    for r in range(4, sh.max_row + 1):
        for j in (10, 11): sh.cell(r, j).alignment = Alignment(wrap_text=True, vertical='top'); sh.cell(r, j).font = sh.cell(r, 9).font.copy(); sh.cell(r, j).fill = sh.cell(r, 9).fill.copy(); sh.cell(r, j).border = sh.cell(r, 9).border.copy()
    sh.auto_filter.ref = f"A3:K{max(3, sh.max_row)}"
# Hoja de correspondencia recurso API ↔ tabla/colección
m = wb.create_sheet('Recursos API', 1)
m.append(['Tabla / colección', 'Motor', 'Recurso REST (prefijo /api/v1)']); 
for t in tables: m.append([t['name'], t['engine'], (byname.get(t['name']) or bycol.get(t['name'])).get('api_resource', '')])
for c in m[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='18181B')
m.column_dimensions['A'].width = 32; m.column_dimensions['B'].width = 12; m.column_dimensions['C'].width = 110; m.freeze_panes = 'A2'
gs = wb.create_sheet('Cómo leer', 1); gs.append(['Término', 'Qué significa'])
for a, b in DP.GLOSARIO: gs.append([a, b])
for c in gs[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='18181B')
for r in gs.iter_rows(min_row=2):
    for c in r: c.alignment = Alignment(wrap_text=True, vertical='top')
gs.column_dimensions['A'].width = 32; gs.column_dimensions['B'].width = 120
wb.save(xl); print('xlsx ajustado')
