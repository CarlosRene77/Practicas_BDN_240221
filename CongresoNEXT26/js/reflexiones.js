/* Textos iniciales de la meta personal y del prompt.
   Lo que edites en la página se guarda en el navegador y tiene prioridad sobre estos textos. */
window.NEXT_GLOBAL_DEFAULTS = {
  meta: `A partir de lo que vi en el Congreso NEXT 2026, mi meta es fortalecer mi perfil como ingeniero en Tecnologías de la Información e Innovación Digital en tres áreas que se repitieron a lo largo del congreso: inteligencia artificial, datos y calidad/seguridad del software.

1. Inteligencia artificial responsable: aprender a integrar modelos de lenguaje y asistentes de IA en mis proyectos, revisando siempre lo que generan y cuidando la transparencia y los sesgos.
2. Datos: mejorar mis habilidades en bases de datos en la nube y análisis de datos para construir tableros que apoyen la toma de decisiones.
3. Calidad y seguridad: agregar pruebas automatizadas y monitoreo (observabilidad) a mis aplicaciones, y aplicar buenas prácticas de seguridad como privilegios mínimos, autenticación de dos factores y respaldos.

Indicador de logro: terminar un proyecto propio publicado en GitHub que use una base de datos en la nube, incluya al menos una función con IA, tenga pruebas automatizadas y documentación, y que pueda presentar en mi portafolio profesional.`,
  metaFecha: "Abril de 2027 (fin del 8.º cuatrimestre)",
  promptArchify: `# PROMPT: DESARROLLO DE LA LÍNEA DE TIEMPO INTERACTIVA DEL CONGRESO NEXT 2026

Actúa como un **desarrollador web Full Stack, diseñador UI/UX y especialista en desarrollo de aplicaciones web interactivas**. Necesito que implementes y mejores mi proyecto universitario correspondiente al Congreso NEXT 2026, utilizando como base el archivo HTML de referencia que te proporcionaré.

## 1. CONTEXTO ACADÉMICO

Soy estudiante de 7.º cuatrimestre de Ingeniería en Tecnologías de la Información e Innovación Digital de la Universidad Tecnológica de Xicotepec de Juárez (UTXJ).

Mi profesor solicitó desarrollar una línea de tiempo interactiva del Congreso NEXT 2026 que incluya:

- Programa completo de actividades.
- Información de todos los ponentes y talleristas.
- Fechas, horarios y lugares.
- Registro de asistencia.
- Evidencias de las actividades mediante capturas de pantalla y fotografías.
- Notas personales de cada actividad.
- Conclusiones personales.
- Puntos de interés.
- Meta personal.
- Prompt utilizado para generar la línea de tiempo en Archify.

**IMPORTANTE:** La rama de Git ya está creada. No necesitas crearla.

## 2. REGLAS OBLIGATORIAS DE GIT

Trabaja exclusivamente sobre la rama existente: \`CongresoNEXT26\`

1. No crees otra rama.
2. No cambies de rama.
3. No elimines ramas.
4. No ejecutes \`git reset --hard\`.
5. No elimines mis cambios actuales.
6. No sobrescribas archivos sin revisar primero su contenido.
7. No realices commits ni push sin mi autorización.
8. Conserva los archivos y funcionalidades que ya existan y sean útiles para el proyecto.

Antes de modificar cualquier archivo, revisa el estado del repositorio y comprende su estructura.

## 3. ARCHIVO HTML DE REFERENCIA

Utiliza el archivo: \`Linea_de_Tiempo_NEXT_2026_Interactiva.html\`

Este archivo contiene una implementación de referencia de una línea de tiempo interactiva. Primero analiza completamente su estructura, diseño, estilos, funcionalidades y componentes. No quiero que simplemente generes otra página desde cero sin revisar el trabajo existente. Necesito que aproveches las funcionalidades que ya tenga, mejores lo necesario y sustituyas la información ficticia por los datos reales del Congreso NEXT 2026 que te proporcionaré. Si encuentras perfiles, nombres, reflexiones o eventos de ejemplo, reemplázalos por información correspondiente a mi proyecto.

## 4. REQUISITO PRINCIPAL: MOSTRAR LAS 23 ACTIVIDADES

**Quiero que aparezcan absolutamente todas las actividades del programa, incluso aquellas a las que no asistí.** No ocultes, elimines ni excluyas actividades por tener estado de inasistencia, retardo o registro incompleto. La línea de tiempo debe mostrar las 23 actividades organizadas cronológicamente por día y horario.

Cada actividad debe tener su propia tarjeta o apartado con: nombre de la actividad, nombre del ponente o tallerista, fecha, hora, ubicación o modalidad, estado de asistencia, espacio para notas personales, apartado para evidencias, opción para subir capturas o fotografías y opción para consultar las evidencias que ya se hayan cargado.

### Estados de asistencia

- **Asistí:** cuando existe registro de entrada y salida o asistencia confirmada.
- **Entrada cerrada:** cuando el registro indica que la entrada fue cerrada.
- **Inasistencia / retardo:** cuando el registro indica que no se registró la asistencia o hubo retardo.
- **Sin confirmar:** únicamente cuando los datos no permitan determinar el estado.

No cambies automáticamente el estado de asistencia cuando se cargue una evidencia. Una captura de pantalla no debe interpretarse por sí sola como prueba de asistencia. El estado de asistencia y las evidencias son datos independientes.

## 5. PROGRAMA COMPLETO DEL CONGRESO NEXT 2026

### Lunes 23 de noviembre de 2026 (Virtual)
- 09:00 De las Palabras a la Inteligencia Artificial: PLN en Español — Dr. Victor Giovanni Morales Trujillo
- 10:00 Innovación digital con Inteligencia Artificial responsable e inclusiva: sesgos algorítmicos, transparencia y representación equitativa — Dra. Yenny Villuendas-Rey
- 11:00 No se acabó el futuro: cómo trabajar con IA, LLMs y agentes sin quedarte atrás — Mtra. Erika Vilches González
- 13:00 Hackeando Mentes: La ingeniería Social y su impacto en México — MGTI Ricardo Luis Ignacio Sánchez
- 14:00 Ask Me Anything: Pregunta lo que quieras a un Ex-Googler y emprendedor en IA Responsable — Dr. Héctor Manuel Pérez Urbina
- 15:00 IA en entornos de desarrollo reales — I.S.C Irving Jahir Ramírez Flores
- 16:00 Multimodal Architecture for Mobile Robot Navigation Combining Natural Language Commands and Learning from Demonstration — Mtro. Alexander Agudelo Cardenas
- 17:00 Análisis de datos para la toma de decisiones estratégicas — Dra. Lesly Katherin Herrera Riveros

### Miércoles 25 de noviembre de 2026 (Centro Cultural Xicotepec)
- 09:00 Análisis de la marcha humana basado en inteligencia artificial y ambientes virtuales — Dr. Juan Carlos González Islas
- 09:50 Estado Actual de la Inteligencia Artificial — Dr. Felix Agustín Castro Espinoza
- 10:40 Conectar, proteger y evolucionar: seguridad informática en la era de la inteligencia artificial — Ing. Sergio Cruz Molina
- 12:00 Machine Learning: aplicaciones en la salud — Dra. Abril Valeria Uriarte Arcia
- 12:50 La transición hacia el diagnóstico Médico Aumentado por IA — Dr. Antonio Alarcón Paredes
- 13:40 Descifrando el sueño: El impacto de la Inteligencia Artificial en la Apnea Obstructiva — Dr. Elías Jesús Ventura Molina

### Jueves 26 de noviembre de 2026
- 09:00 Construyendo tu ventaja desde cero — Adolfo Lazzari (Cancha techada UTXJ)
- 14:00 Houston, tenemos un bug: pruebas automatizadas y observabilidad en una app real, caso de uso OrbitaKids — Ing. René Jesús Nochebuena Guerrero (Laboratorio de cómputo 1 - TI)

### Viernes 27 de noviembre de 2026 (Cancha techada UTXJ)
- 09:00 EL FRENÓN — Duilio Jared Carrillo González
- 10:30 IA- ¿tú sabes ? — L.S.C.A. Raúl Eduardo Gonzalez Argote
- 11:10 Copilotos en el Aula: Código, Algoritmos y el Futuro de la Educación con IA — Ing. Fernando Alberto Aguilar Cano
- 12:45 ¿De qué escuela vienes? — I.T.I.C Rodolfo J. Cuevas Cabrera
- 13:30 Del Código al Dato: Construyendo la Tecnología del Futuro — Ing. Uriel Arturo Leal Romero
- 14:15 Más Allá del Producto: Personas, Procesos e Innovación — I.T.I.C. Edith Calva Pacheco
- 15:00 Ecosistemas Digitales — M.B.A. Perla Salcedo Sánchez

## 6. FUNCIONALIDAD OBLIGATORIA: SUBIR EVIDENCIAS POR ACTIVIDAD

Cada una de las 23 actividades debe tener un apartado independiente para subir evidencias, con un botón "Subir evidencia" que abra un selector de archivos (capturas, fotografías JPG, JPEG, PNG, WEBP y, si es posible, PDF). Después de seleccionar una evidencia: mostrar vista previa, nombre del archivo, permitir agregar una descripción, guardarla en la actividad correspondiente, consultarla, eliminarla previa confirmación, cargar varias evidencias por actividad y agregar más posteriormente. Cada evidencia debe estar asociada exclusivamente a su actividad. Las evidencias y descripciones deben conservarse al cerrar y volver a abrir la página (por ejemplo con IndexedDB). Cada actividad debe mostrar botón para subir evidencia, contador, miniaturas, opción para abrirla y opción para eliminarla. Sin evidencias, mostrar: "Esta actividad todavía no tiene evidencias. Puedes agregar una captura o fotografía."

## 7. NOTAS PERSONALES POR ACTIVIDAD

Cada actividad debe tener un espacio editable con: ¿Qué aprendí? ¿Qué tema me llamó la atención? ¿Cómo se relaciona con mi carrera? ¿Qué conocimientos puedo aplicar en mis proyectos? Las notas deben guardarse y conservarse al volver a abrir la página.

## 8. CONCLUSIONES, PUNTOS DE INTERÉS Y META PERSONAL

Crear tres secciones independientes y editables: Mis conclusiones, Mis puntos de interés y Mi meta personal, con preguntas orientadoras.

## 9. DISEÑO Y EXPERIENCIA DE USUARIO

Interfaz moderna, profesional, limpia y atractiva; responsive para computadora, tablet y celular; línea de tiempo cronológica; tarjetas por actividad; colores institucionales; diferenciación visual de estados; evidencias integradas; navegación sencilla; animaciones discretas; tipografía legible; buen contraste y accesibilidad. Encabezado: CONGRESO NEXT 2026 — Universidad Tecnológica de Xicotepec de Juárez — Línea de tiempo interactiva de actividades, evidencias y aprendizaje.

## 10. FUNCIONALIDADES ADICIONALES

Filtros por día y por estado de asistencia, búsqueda de actividades, contadores (actividades, asistencias, sin asistencia, evidencias), edición de notas, guardado automático, exportación de información, impresión y diseño adecuado para generar PDF desde el navegador. Los filtros solo deben filtrar temporalmente la visualización.

## 11. PROMPT UTILIZADO EN ARCHIFY

Agregar una sección titulada "Prompt utilizado para la creación de la línea de tiempo en Archify" con un espacio editable.

## 12. IMÁGENES DE PONENTES Y TALLERISTAS

Agregar espacios para fotografías de los ponentes; usar fotografías reales solo si están verificadas; si no, usar un avatar con el nombre del ponente.

## 13. ESTRUCTURA Y ORGANIZACIÓN DE ARCHIVOS

CongresoNEXT26/ con index.html, css/styles.css, js/app.js, assets/evidencias/(lunes-23, miercoles-25, jueves-26, viernes-27), assets/ponentes/, assets/talleres/ y README.md, adaptado a la organización real del repositorio.

## 14. PRUEBAS OBLIGATORIAS

Verificar: 23 actividades, orden cronológico, nombres correctos, fechas y horarios, estados de asistencia, tarjeta para actividades sin asistencia, botón de evidencias por actividad, varias imágenes por actividad, visualización correcta, persistencia al recargar, eliminación de evidencias, notas editables, reflexiones editables, filtros, diseño responsive, impresión y exportación, sin errores en consola y sin eliminar funcionalidades útiles del archivo original.

## 15. FORMA DE TRABAJO

Fase 1 Análisis · Fase 2 Implementación · Fase 3 Diseño · Fase 4 Reflexiones · Fase 5 Validación · Fase 6 Entrega (resumen de archivos, funcionalidades, cómo subir evidencias, limitaciones; sin commit ni push sin autorización).

## 16. INSTRUCCIÓN FINAL

Trabaja directamente en el proyecto existente y realiza la implementación completa. La prioridad absoluta es que las 23 actividades aparezcan en la línea de tiempo y que cada una permita subir, visualizar y conservar sus propias evidencias. No inventes información, fotografías, asistencia, experiencias ni reflexiones personales. Respeta mis archivos y cambios actuales.`
};
