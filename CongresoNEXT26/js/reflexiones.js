/* Textos de mi meta personal y del prompt.
   Lo que cambie desde la página se guarda en el navegador y se muestra en lugar de estos textos. */
window.NEXT_GLOBAL_DEFAULTS = {
  conclusiones: `Participar en el Congreso NEXT 2026 es una experiencia que nos ayuda a abrir los ojos y a interesarnos por salir y buscar mejores oportunidades, a interesarnos por cada día ser mejores alumnos, mejores hijos y, sobre todo, mejores personas. Conocer y escuchar a ponentes que ya han tenido un largo camino lleno de convicción y derrotas nos motiva a no darnos por vencidos y a luchar por nuestras metas.`,
  intereses: `Tecnología
Innovación
Trabajo
Esfuerzo
Disciplina`,
  meta: `Después del Congreso NEXT 2026 me quedó claro que hay tres temas que se repitieron en casi todas las conferencias: la inteligencia artificial, los datos y la calidad/seguridad del software. Mi meta es mejorar en esos tres.

1. Inteligencia artificial: aprender a meter modelos de lenguaje y asistentes de IA en mis proyectos, pero revisando siempre lo que generan y cuidando que no tengan sesgos.
2. Datos: mejorar en bases de datos en la nube y en análisis de datos, para poder hacer tableros que ayuden a tomar decisiones.
3. Calidad y seguridad: agregar pruebas automatizadas y monitoreo a mis aplicaciones, y usar buenas prácticas de seguridad como dar solo los permisos necesarios, la verificación en dos pasos y los respaldos.

¿Cómo voy a saber que lo logré? Cuando tenga un proyecto mío publicado en GitHub que use una base de datos en la nube, tenga al menos una función con IA, pruebas automatizadas y documentación, y que lo pueda poner en mi portafolio.`,
  metaFecha: "Abril de 2027 (cuando termine el 8.º cuatrimestre)",
  promptArchify: `# PROMPT: LÍNEA DE TIEMPO INTERACTIVA DEL CONGRESO NEXT 2026

Ayúdame como desarrollador web y diseñador para hacer la línea de tiempo interactiva del Congreso NEXT 2026 para mi proyecto de la universidad. Te voy a pasar un archivo HTML de referencia para que lo uses como base.

## 1. CONTEXTO

Soy estudiante de 7.º cuatrimestre de Ingeniería en Tecnologías de la Información e Innovación Digital en la Universidad Tecnológica de Xicotepec de Juárez (UTXJ).

El profe nos pidió una línea de tiempo interactiva del congreso que tenga:

- El programa completo de actividades.
- Los ponentes y talleristas.
- Fechas, horarios y lugares.
- Mi asistencia.
- Evidencias (capturas de pantalla y fotos).
- Mis notas de cada actividad.
- Mis conclusiones.
- Mis puntos de interés.
- Mi meta personal.
- El prompt que usé para hacer la línea de tiempo en Archify.

**Ojo:** la rama de Git ya está creada, no hace falta crearla.

## 2. REGLAS DE GIT

Trabaja solo en la rama que ya existe: \`CongresoNEXT26\`

1. No crees otra rama.
2. No te cambies de rama.
3. No borres ramas.
4. No uses \`git reset --hard\`.
5. No borres mis cambios.
6. Antes de sobrescribir un archivo, revisa qué tiene.
7. No hagas commit ni push sin que yo te diga.
8. Deja los archivos y funciones que ya sirven.

Antes de cambiar algo, revisa cómo está el repositorio.

## 3. ARCHIVO DE REFERENCIA

Usa el archivo \`Linea_de_Tiempo_NEXT_2026_Interactiva.html\`. Revísalo completo (estructura, diseño, estilos y funciones) y aprovecha lo que ya tiene. No quiero que hagas otra página desde cero. Cambia los datos de ejemplo por los datos reales del congreso que te paso abajo; si hay nombres, perfiles o reflexiones de ejemplo, cámbialos por los de mi proyecto.

## 4. LO MÁS IMPORTANTE: QUE SALGAN LAS 23 ACTIVIDADES

**Quiero que salgan todas las actividades del programa, aunque no haya ido a alguna.** No escondas ni quites ninguna por su estado de asistencia. Ordénalas por día y por hora.

Cada actividad necesita su propia tarjeta con: nombre de la actividad, ponente o tallerista, fecha, hora, lugar o modalidad, estado de asistencia, espacio para notas, apartado de evidencias, botón para subir capturas o fotos y forma de ver las que ya subí.

### Estados de asistencia

- **Asistí:** cuando hay registro de entrada y salida o la asistencia está confirmada.
- **Entrada cerrada:** cuando el registro dice que se cerró la entrada.
- **Inasistencia / retardo:** cuando no se registró la asistencia o llegué tarde.
- **Sin confirmar:** solo si con los datos no se puede saber.

Que el estado no cambie solo cuando suba una evidencia. Una captura por sí sola no cuenta como asistencia; son cosas separadas.

## 5. PROGRAMA DEL CONGRESO NEXT 2026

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

## 6. SUBIR EVIDENCIAS EN CADA ACTIVIDAD

Cada una de las 23 actividades tiene que tener su botón de "Subir evidencia" que abra el selector de archivos (JPG, JPEG, PNG, WEBP y, si se puede, PDF). Después de escoger el archivo: que se vea una vista previa y el nombre, que pueda ponerle una descripción y que se guarde en su actividad. También quiero poder verlas, borrarlas (preguntándome antes), subir varias por actividad y agregar más después. Que no se borren al cerrar y volver a abrir la página (por ejemplo con IndexedDB). En cada actividad: botón para subir, contador, miniaturas y opciones para abrir y borrar. Si no hay evidencias, que diga: "Esta actividad todavía no tiene evidencias. Puedes agregar una captura o fotografía."

## 7. NOTAS DE CADA ACTIVIDAD

En cada actividad quiero un espacio para escribir: ¿Qué aprendí? ¿Qué tema me llamó la atención? ¿Cómo se relaciona con mi carrera? ¿Qué puedo aplicar en mis proyectos? Que se guarden y sigan ahí cuando vuelva a abrir la página.

## 8. CONCLUSIONES, PUNTOS DE INTERÉS Y META PERSONAL

Tres secciones aparte que pueda editar: Mis conclusiones, Mis puntos de interés y Mi meta personal, con unas preguntas que me guíen.

## 9. DISEÑO

Que se vea moderna, limpia y bonita; que funcione en compu, tablet y celular; con la línea de tiempo en orden; tarjetas por actividad; colores de la escuela; que se distingan los estados; animaciones discretas; letra fácil de leer y buen contraste. En el encabezado: CONGRESO NEXT 2026 — Universidad Tecnológica de Xicotepec de Juárez — Línea de tiempo interactiva de actividades, evidencias y aprendizaje.

## 10. FUNCIONES EXTRA

Filtros por día y por asistencia, buscador, contadores (actividades, asistencias, faltas y evidencias), notas editables, que se guarde todo solo, poder exportar la información, imprimir y sacar un PDF desde el navegador. Los filtros solo cambian lo que se ve, no borran nada.

## 11. PROMPT DE ARCHIFY

Agrega una sección que se llame "Prompt utilizado para la creación de la línea de tiempo en Archify" con un espacio para escribir.

## 12. FOTOS DE PONENTES Y TALLERISTAS

Deja espacio para fotos de los ponentes; usa fotos reales solo si son seguras de que son ellos y, si no, pon un avatar con su nombre.

## 13. CARPETAS Y ARCHIVOS

CongresoNEXT26/ con index.html, css/styles.css, js/app.js, assets/evidencias/(lunes-23, miercoles-25, jueves-26, viernes-27), assets/ponentes/, assets/talleres/ y README.md, acomodado a cómo está mi repositorio.

## 14. PRUEBAS

Revisa que: salgan las 23 actividades, estén en orden, los nombres, fechas, horas y estados estén bien, haya tarjeta aunque no haya asistido, cada actividad tenga su botón de evidencias, se puedan subir varias fotos, se vean bien, no se borren al recargar, se puedan eliminar, se puedan editar notas y reflexiones, funcionen los filtros, se vea bien en celular, se pueda imprimir y exportar, no haya errores en la consola y no se pierda nada útil del archivo original.

## 15. CÓMO TRABAJAR

Primero revisa, luego implementa, después el diseño, las reflexiones, las pruebas y al final la entrega: dime qué archivos cambiaste, qué funciones tiene, cómo subir evidencias y qué limitaciones hay. Sin commit ni push hasta que te diga.

## 16. LO ÚLTIMO

Trabaja directo en mi proyecto y hazlo completo. Lo más importante es que salgan las 23 actividades y que en cada una pueda subir, ver y guardar sus evidencias. No inventes información, fotos, asistencias, experiencias ni reflexiones. Respeta mis archivos y mis cambios.`
};
