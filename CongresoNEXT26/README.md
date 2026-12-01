# Congreso NEXT 2026 — Línea de tiempo interactiva

Universidad Tecnológica de Xicotepec de Juárez · Ing. en Tecnologías de la Información e Innovación Digital

Página web estática (HTML + CSS + JavaScript, sin backend) con las **23 actividades** del Congreso NEXT 2026
(23–27 de noviembre de 2026), estados de asistencia, evidencias por actividad, notas personales y reflexiones.

## Estructura

```text
CongresoNEXT26/
├── index.html            Página principal
├── css/styles.css        Estilos (responsive + impresión)
├── js/data.js            Programa oficial: días, actividades, ponentes, estados
├── js/app.js             Lógica: render, filtros, mapa de la semana, evidencias, notas, exportación
├── js/notas.js           Borradores de notas personales
├── js/evidencias.js      Evidencias incluidas como archivos del proyecto
├── js/reflexiones.js     Textos iniciales de la meta personal y del prompt
├── archify/              Especificación (y diagrama generado) de la línea de tiempo en Archify
└── assets/               Logo, identidad y fotografías de evidencias
```

## Diseño

Estilo "bitácora / boletos": encabezado oscuro con gafete del participante (perfil editable), marcador de
resultados con barra de asistencia global, **mapa de la semana** (una columna por día con una marca por
actividad; al pulsarla salta a su ficha), columna fija con la fecha de cada día y cada actividad como un
boleto con talón perforado (hora, tipo y sello de estado) unido al siguiente por el intervalo de tiempo.

## Cómo abrirla

Abre `index.html` directamente en Chrome/Edge/Firefox, o sírvela localmente:

```powershell
python -m http.server 8765 -d CongresoNEXT26
```

y entra a <http://localhost:8765>.

## Resumen del programa

| Estado | Cantidad |
|---|---|
| Asistí | 19 |
| Entrada cerrada | 4 |
| Inasistencia / retardo | 0 |
| **Total** | **23** |

## Evidencias

1. En la tarjeta de la actividad pulsa **＋ Subir evidencia**.
2. Elige una o varias imágenes (JPG, JPEG, PNG, WEBP) o PDF (máx. 15 MB c/u).
3. Revisa la vista previa, escribe una descripción y pulsa **Guardar evidencia**.
4. Haz clic en una miniatura para verla, editar su descripción, descargarla o eliminarla.

Las evidencias se guardan en **IndexedDB** del navegador, asociadas al identificador de su actividad.
Subir una evidencia **no** modifica el estado de asistencia.

Las notas, reflexiones, perfil y el prompt de Archify se guardan automáticamente en **localStorage**.

> ⚠️ Los datos viven solo en el navegador y equipo donde se capturan. Usa **Exportar JSON** para crear un
> respaldo completo (incluye las imágenes) y **Importar** para restaurarlo en otro equipo o navegador.

## Diagrama en Archify

`archify/congreso-next26.timeline.json` describe las 23 actividades como un diagrama `timeline` de
[Archify](https://github.com/tt-a1i/archify): un carril por sede (Virtual, Centro Cultural, Cancha techada,
Laboratorio) y el tipo de marca según el estado (acción = asistí, alerta = entrada cerrada, cambio = taller).
Para generar el HTML que abre el botón **Abrir diagrama Archify**:

```powershell
node <ruta-de-archify>/archify/bin/archify.mjs finalize timeline CongresoNEXT26/archify/congreso-next26.timeline.json CongresoNEXT26/archify/linea-tiempo-archify.html --quality showcase --json
```

## Fotografías de ponentes

Cada ponente muestra un avatar con sus iniciales. Al hacer clic en él puedes agregar una fotografía
(solo usa fotos verificadas de la persona correcta).

## Otras funciones

- Filtros por día y por estado, búsqueda por actividad/ponente/lugar.
- Contadores de actividades, asistencias, entradas cerradas, inasistencias y evidencias.
- Exportación a CSV (tabla de actividades + notas).
- **Imprimir / PDF**: usa "Guardar como PDF" en el diálogo de impresión del navegador.
