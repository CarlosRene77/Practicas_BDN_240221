# Cómo se regenera el diccionario de datos

1. `extraer_mongo.mjs` lee `mongodb/01_actualizar_u3.js` y guarda los JSON Schema, índices y vistas en `mongo_estructura.json`.
2. `generar_u3.py <carpeta>` lee el catálogo real de PostgreSQL (esquema de `sql/`), `conteos.json` (conteos tomados en el VPS),
   `descripciones.py` (descripciones en lenguaje sencillo) y `complementos.py` (ejemplos ficticios, recurso de la API y
   forma de almacenamiento en MongoDB). Genera el CSV en formato Archify, `estructura.json`, DBML, Mermaid y los diagramas.
3. `html_atlas.py <ruta a generar.py de la Práctica 4> <carpeta>` genera `index.html` y `diccionario_datos.xlsx` con el
   mismo diseño del diccionario de la Práctica 4 (DATA / ATLAS).
4. Los PDF de los diagramas se exportan con Graphviz: `dot -Tpdf modelo_relacional.dot -o modelo_relacional.pdf`.

No se publican valores de filas: solo conteos. Los ejemplos de cada campo son inventados.
