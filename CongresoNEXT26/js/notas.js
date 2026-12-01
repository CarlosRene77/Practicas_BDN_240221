/* Borradores de notas personales para las 23 actividades.
   Se basan en el tema de cada actividad; edítalos con lo que realmente viste y escuchaste.
   En las actividades sin asistencia registrada inician con "Del tema de la conferencia".
   Lo que escribas en la página se guarda en el navegador y tiene prioridad sobre estos textos. */
const T = (aprendi, tema, carrera, aplicar) => ({ aprendi, tema, carrera, aplicar });
window.NEXT_NOTE_DRAFTS = {
  "lun23-0900": T("Del tema de la conferencia: el Procesamiento de Lenguaje Natural (PLN) permite que las computadoras entiendan y generen texto, y el español tiene retos propios (variantes regionales, conjugaciones, menos datos que el inglés).",
    "Cómo funcionan los modelos de lenguaje detrás de asistentes y chatbots, y por qué se necesitan recursos específicos en español.",
    "Muchas soluciones de TI usan texto: buscadores, chatbots, análisis de opiniones; el PLN es base de la innovación digital actual.",
    "Integrar servicios de PLN o modelos de lenguaje en mis proyectos (chatbots, clasificación de textos) considerando que los usuarios escriben en español."),
  "lun23-1100": T("Del tema de la conferencia: el futuro laboral no termina con la IA, cambia; hay que aprender a trabajar con LLMs y agentes en lugar de competir contra ellos.",
    "Los agentes de IA que pueden ejecutar tareas de forma autónoma y cómo transforman los puestos de trabajo.",
    "Como ingeniero en TI debo adaptarme y dominar estas herramientas para mantenerme vigente en el mercado laboral.",
    "Usar LLMs como apoyo en programación y documentación, y explorar la creación de agentes sencillos que automaticen tareas repetitivas."),
  "lun23-1600": T("Del tema de la conferencia: una arquitectura multimodal combina comandos en lenguaje natural con aprendizaje por demostración para que un robot móvil aprenda a navegar.",
    "La unión de robótica, lenguaje natural e IA para que una máquina siga instrucciones humanas.",
    "Muestra la integración de sistemas, sensores y software, áreas relacionadas con IoT y arquitectura de soluciones en TI.",
    "Pensar mis sistemas de forma modular, combinando distintas fuentes de datos, y explorar proyectos de IoT o automatización."),
  "lun23-1700": T("Del tema de la conferencia: el análisis de datos convierte información en evidencia para tomar decisiones estratégicas en una organización.",
    "Cómo pasar de datos crudos a indicadores y visualizaciones que apoyen decisiones.",
    "Se relaciona directamente con bases de datos, inteligencia de negocios y gestión de información en TI.",
    "Diseñar bases de datos pensando en los reportes que se necesitarán y crear tableros con indicadores en mis proyectos."),
  "mie25-0950": T("Del tema de la conferencia: un panorama del estado actual de la IA, sus avances recientes, aplicaciones y limitaciones.",
    "Cómo ha avanzado la IA generativa y hacia dónde se dirige.",
    "Conocer el estado de la IA me permite elegir mejor las tecnologías para las soluciones que desarrolle.",
    "Mantenerme actualizado sobre nuevas herramientas de IA y evaluar cuáles aportan valor real a mis proyectos."),
  "mie25-1040": T("Del tema de la conferencia: la seguridad informática debe evolucionar porque la IA se usa tanto para defender como para atacar sistemas conectados.",
    "Los nuevos riesgos que trae la IA a la ciberseguridad y la necesidad de proteger redes y datos.",
    "La seguridad es parte esencial de administrar redes, servidores y bases de datos, como las conexiones remotas que trabajo en clase.",
    "Aplicar buenas prácticas: contraseñas seguras, privilegios mínimos en bases de datos, actualizaciones y respaldos."),
  "mie25-1200": T("Del tema de la conferencia: el Machine Learning se aplica en salud para clasificar, predecir y apoyar diagnósticos a partir de datos clínicos.",
    "Cómo los algoritmos pueden detectar patrones que ayudan a los profesionales de la salud.",
    "Muestra un campo donde TI genera alto impacto social mediante el manejo y análisis de datos.",
    "Aprender los fundamentos de ML (entrenamiento, validación) y cuidar la calidad y privacidad de los datos en mis proyectos."),
  "mie25-1250": T("Del tema de la conferencia: la IA no sustituye al médico, sino que aumenta su capacidad de diagnóstico con herramientas de apoyo.",
    "El concepto de diagnóstico aumentado: colaboración entre personas y sistemas inteligentes.",
    "Refleja el papel de TI como apoyo a la toma de decisiones de expertos en otras áreas.",
    "Diseñar sistemas que apoyen al usuario experto en vez de reemplazarlo, mostrando información clara y explicable."),
  "mie25-1340": T("Del tema de la conferencia: la IA puede ayudar a detectar y analizar la apnea obstructiva del sueño a partir de señales y datos fisiológicos.",
    "Cómo se procesan señales biomédicas con IA para identificar un trastorno de salud.",
    "Relaciona el análisis de datos y la IA con dispositivos y sensores, temas cercanos al IoT.",
    "Considerar el procesamiento de datos de sensores y la protección de datos sensibles en mis proyectos."),
  "vie27-1030": T("Del tema de la conferencia: una invitación a cuestionar cuánto sabemos realmente de la IA y cómo la usamos.",
    "La diferencia entre usar la IA y comprender cómo funciona.",
    "Como estudiante de TI debo entender la tecnología que uso, no solo consumirla.",
    "Investigar cómo funcionan las herramientas de IA que utilizo y usarlas de forma crítica."),
  "vie27-1110": T("Del tema de la conferencia: los copilotos de IA están cambiando la manera de enseñar y aprender programación y algoritmos.",
    "El uso de asistentes de código en el aula y su impacto en la educación.",
    "Me afecta directamente como estudiante: puedo aprender más rápido si uso estas herramientas con responsabilidad.",
    "Usar copilotos para entender y mejorar mi código, sin dejar de practicar la lógica y los algoritmos por mí mismo."),
  "vie27-1245": T("Del tema de la conferencia: una reflexión sobre la formación académica y el origen de cada profesionista, y cómo influye en su desarrollo.",
    "La idea de que la preparación y la actitud importan más que la escuela de procedencia.",
    "Me motiva a valorar mi formación en la UTXJ y a complementarla con aprendizaje propio.",
    "Aprovechar mi formación, certificarme y construir un portafolio que demuestre mis habilidades."),
  "vie27-1330": T("Del tema de la conferencia: el código y los datos son la base de la tecnología del futuro; programar y gestionar datos van de la mano.",
    "El recorrido desde escribir código hasta generar y aprovechar datos.",
    "Integra dos pilares de mi carrera: desarrollo de software y bases de datos.",
    "Diseñar mis aplicaciones pensando desde el inicio en cómo almacenarán y aprovecharán los datos."),
  "vie27-1415": T("Del tema de la conferencia: la innovación no depende solo del producto, sino de las personas y los procesos que lo hacen posible.",
    "La importancia del trabajo en equipo y de procesos bien definidos en proyectos tecnológicos.",
    "En TI la gestión de proyectos y el trabajo colaborativo son tan importantes como la parte técnica.",
    "Usar metodologías ágiles, control de versiones y buena comunicación en mis proyectos en equipo."),
  "vie27-1500": T("Del tema de la conferencia: los ecosistemas digitales conectan plataformas, servicios, datos y usuarios para generar valor.",
    "Cómo las empresas integran distintos servicios digitales en un mismo ecosistema.",
    "La innovación digital consiste en integrar tecnologías y servicios, algo central en mi carrera.",
    "Diseñar soluciones que se integren con otros servicios mediante APIs y servicios en la nube."),
  "lun23-1000": {
    aprendi: "Que la inteligencia artificial no es neutral: los modelos pueden reproducir sesgos presentes en los datos con los que se entrenan, y por eso se necesita transparencia sobre cómo toman decisiones y una representación equitativa de las personas a las que afectan.",
    tema: "Los sesgos algorítmicos y cómo una IA mal diseñada puede excluir o perjudicar a ciertos grupos sin que sus creadores lo noten.",
    carrera: "Como futuro ingeniero en TI e Innovación Digital voy a desarrollar o integrar soluciones con IA; tengo la responsabilidad de que sean éticas, explicables e inclusivas, no solo funcionales.",
    aplicar: "Revisar de dónde vienen y qué tan representativos son los datos de mis proyectos, documentar las decisiones del sistema y considerar la accesibilidad e inclusión desde el diseño."
  },
  "lun23-1300": {
    aprendi: "Que la ingeniería social ataca a las personas y no a la tecnología: el engaño, la urgencia y la confianza se usan para obtener contraseñas o accesos, y es una de las técnicas más usadas en fraudes en México.",
    tema: "Lo fácil que es manipular a alguien con un mensaje, llamada o correo bien elaborado (phishing, vishing, suplantación de identidad).",
    carrera: "En TI no basta con proteger servidores y bases de datos; el factor humano es el eslabón más débil y también debe considerarse en la seguridad de cualquier sistema.",
    aplicar: "Usar autenticación de dos factores, no compartir credenciales, verificar remitentes y enlaces, y en mis sistemas implementar mensajes y flujos que ayuden al usuario a detectar intentos de fraude."
  },
  "lun23-1400": {
    aprendi: "Una visión directa de la experiencia de trabajar en una gran empresa tecnológica y luego emprender en IA responsable, y de las decisiones y retos que implica ese camino.",
    tema: "El formato de preguntas abiertas y la relación entre emprendimiento, ética e inteligencia artificial.",
    carrera: "Muestra rutas profesionales reales para un ingeniero en TI: trabajar en la industria global o crear un emprendimiento propio basado en innovación digital.",
    aplicar: "Pensar mis proyectos como posibles productos, considerar desde el inicio el uso responsable de la IA y buscar mentores y comunidad para crecer profesionalmente."
  },
  "lun23-1500": {
    aprendi: "Cómo se usa la IA en el día a día del desarrollo de software real: asistentes de código, generación de pruebas, documentación y revisión, siempre con supervisión del desarrollador.",
    tema: "La diferencia entre usar la IA como apoyo para ser más productivo y depender de ella sin entender el código que genera.",
    carrera: "Es una herramienta que ya forma parte del entorno laboral de desarrollo; saber usarla bien me hace más competitivo.",
    aplicar: "Integrar asistentes de IA en mis prácticas y proyectos, revisando y probando siempre lo que generan, y usarlos para documentar y depurar más rápido."
  },
  "mie25-0900": {
    aprendi: "Que la inteligencia artificial y los ambientes virtuales se pueden combinar para analizar la marcha humana, por ejemplo para apoyar procesos de rehabilitación y diagnóstico.",
    tema: "La aplicación de la tecnología en el área de la salud y cómo los datos de movimiento se convierten en información útil.",
    carrera: "Demuestra que la innovación digital es multidisciplinaria: TI aporta captura y análisis de datos, modelos de IA y visualización a otras áreas como la medicina.",
    aplicar: "Pensar en proyectos que resuelvan problemas reales de otras disciplinas y aplicar técnicas de recolección, almacenamiento y análisis de datos."
  },
  "jue26-0900": {
    aprendi: "Que una ventaja profesional se construye desde cero con constancia, aprendizaje continuo y decisiones intencionales, sin esperar a tener todas las condiciones a favor.",
    tema: "El enfoque en la mentalidad y la disciplina como base para diferenciarse.",
    carrera: "En un campo que cambia tan rápido como TI, la capacidad de aprender por cuenta propia y destacar es clave para conseguir oportunidades.",
    aplicar: "Definir metas concretas, construir un portafolio con mis proyectos y dedicar tiempo constante a aprender nuevas tecnologías."
  },
  "jue26-1400": {
    aprendi: "La importancia de las pruebas automatizadas y la observabilidad (logs, métricas y trazas) para detectar y corregir errores en una aplicación real, a partir del caso de uso OrbitaKids.",
    tema: "Ver un caso práctico de cómo se encuentran y diagnostican bugs en una aplicación en producción, no solo en teoría.",
    carrera: "La calidad de software y el monitoreo son parte del ciclo de vida de cualquier sistema que desarrolle o administre como ingeniero en TI.",
    aplicar: "Agregar pruebas automatizadas a mis proyectos, registrar logs útiles y monitorear el comportamiento de mis aplicaciones para encontrar fallas antes que los usuarios."
  },
  "vie27-0900": {
    aprendi: "La importancia de hacer una pausa —un “frenón”— para reflexionar sobre el rumbo personal y profesional, en lugar de avanzar por inercia.",
    tema: "El mensaje motivacional y de reflexión sobre las decisiones que tomamos como estudiantes.",
    carrera: "Me ayuda a pensar con intención hacia dónde quiero dirigir mi carrera en TI y qué necesito para lograrlo.",
    aplicar: "Revisar periódicamente mis metas y avances, priorizar lo importante y organizar mejor mi tiempo en proyectos y estudios."
  }
};
