/* Mis notas de cada actividad del congreso.
   Lo que cambie desde la página se guarda en el navegador y se muestra en lugar de estos textos. */
const T = (aprendi, tema, carrera, aplicar) => ({ aprendi, tema, carrera, aplicar });
window.NEXT_NOTE_DRAFTS = {
  "lun23-0900": T("Que el procesamiento de lenguaje natural (PLN) es lo que hace que una computadora entienda y escriba texto, y que en español es más difícil porque hay muchas formas de decir lo mismo según la región y hay menos datos que en inglés.",
    "Cómo funcionan por dentro los chatbots y asistentes que usamos todos los días.",
    "Mucho de lo que se hace en TI trabaja con texto: buscadores, chatbots, comentarios de usuarios. Entender el PLN me sirve para cualquiera de esos proyectos.",
    "Probar meter un chatbot o algo que clasifique textos en algún proyecto, pensando en que la gente va a escribir en español y no siempre bien escrito."),
  "lun23-1000": {
    aprendi: "Que la inteligencia artificial no es neutral. Si los datos con los que se entrena tienen sesgos, el modelo los repite, y por eso hay que ser transparentes con cómo decide y cuidar que no deje fuera a nadie.",
    tema: "Los sesgos algorítmicos: una IA mal hecha puede perjudicar a ciertos grupos sin que quien la hizo se dé cuenta.",
    carrera: "Si en algún momento voy a hacer o usar sistemas con IA, me toca que sean justos y que se puedan explicar, no nada más que funcionen.",
    aplicar: "Fijarme de dónde vienen los datos que uso, documentar por qué el sistema hace lo que hace y pensar en la accesibilidad desde que empiezo a diseñar."
  },
  "lun23-1100": T("Que la IA no va a acabar con el trabajo, pero sí lo está cambiando. Lo mejor es aprender a trabajar con los LLMs y los agentes en vez de verlos como competencia.",
    "Los agentes de IA que pueden hacer tareas solos y cómo eso cambia lo que hace cada puesto.",
    "En TI todo se mueve muy rápido; si no aprendo a usar estas herramientas me voy a quedar atrás.",
    "Usar los LLMs para ayudarme a programar y documentar, y animarme a hacer algún agente sencillo que me quite tareas repetitivas."),
  "lun23-1300": {
    aprendi: "Que la ingeniería social no ataca a la tecnología sino a las personas: con engaños, prisas o confianza consiguen contraseñas o accesos, y en México es de lo más usado en fraudes.",
    tema: "Lo fácil que es caer con un mensaje, una llamada o un correo bien hecho (phishing, vishing, suplantación).",
    carrera: "No basta con proteger servidores y bases de datos; el usuario es el punto más débil y también hay que pensar en él cuando se hace un sistema.",
    aplicar: "Activar la verificación en dos pasos, no compartir contraseñas, revisar bien quién manda los correos y los enlaces, y en mis sistemas poner avisos que ayuden al usuario a darse cuenta de un intento de fraude."
  },
  "lun23-1400": {
    aprendi: "Cómo es trabajar en una empresa de tecnología grande y después emprender en IA responsable, y las decisiones y problemas que trae ese camino.",
    tema: "Que fuera de preguntas abiertas y que se hablara de emprender y de ética en la IA al mismo tiempo.",
    carrera: "Me dejó ver dos caminos que puede tomar alguien de TI: trabajar en la industria o armar su propio proyecto.",
    aplicar: "Ver mis proyectos como algo que podría convertirse en producto, pensar desde el principio en usar la IA de forma responsable y acercarme a gente con más experiencia."
  },
  "lun23-1500": {
    aprendi: "Cómo se usa la IA en el desarrollo de software de verdad: para escribir código, hacer pruebas, documentar y revisar, pero siempre con alguien checando lo que sale.",
    tema: "La diferencia entre usar la IA para avanzar más rápido y depender de ella sin entender el código que te da.",
    carrera: "Ya es una herramienta normal en los trabajos de desarrollo; saber usarla bien me da ventaja.",
    aplicar: "Usar asistentes de IA en mis prácticas, pero siempre revisar y probar lo que generan, y aprovecharlos para documentar y encontrar errores más rápido."
  },
  "lun23-1600": T("Que se puede hacer que un robot móvil aprenda a moverse combinando órdenes en lenguaje normal con ejemplos que le enseña una persona (aprendizaje por demostración).",
    "Ver juntos robótica, lenguaje natural e IA para que una máquina siga instrucciones de una persona.",
    "Tiene que ver con integrar sistemas, sensores y software, que es parte de IoT y de armar soluciones completas en TI.",
    "Hacer mis sistemas por módulos que se puedan combinar y animarme con algún proyecto de IoT o de automatización."),
  "lun23-1700": T("Que el análisis de datos sirve para tomar decisiones con pruebas y no nomás por intuición.",
    "Cómo pasar de datos sueltos a indicadores y gráficas que ayuden a decidir.",
    "Va directo con lo que vemos de bases de datos y manejo de información.",
    "Diseñar mis bases de datos pensando desde el inicio en los reportes que van a necesitar y hacer tableros con indicadores en mis proyectos."),
  "mie25-0900": {
    aprendi: "Que con inteligencia artificial y ambientes virtuales se puede analizar cómo camina una persona, por ejemplo para ayudar en rehabilitación o en un diagnóstico.",
    tema: "Ver la tecnología aplicada en salud y cómo los datos del movimiento se vuelven información útil.",
    carrera: "Me di cuenta de que TI se mezcla con otras áreas: nosotros ponemos la parte de capturar y analizar datos, los modelos de IA y la visualización.",
    aplicar: "Buscar proyectos que resuelvan problemas reales de otras áreas y practicar cómo recolectar, guardar y analizar datos."
  },
  "mie25-0950": T("Un panorama de cómo está la IA ahorita: lo que ha avanzado, para qué se usa y lo que todavía no puede hacer.",
    "Lo rápido que ha crecido la IA generativa y hacia dónde va.",
    "Saber cómo está la IA me ayuda a escoger mejor qué tecnología usar cuando haga un proyecto.",
    "Estar al pendiente de las herramientas nuevas y quedarme con las que de verdad sirvan para lo que hago."),
  "mie25-1040": T("Que la seguridad informática tiene que ir cambiando porque la IA se usa tanto para defender como para atacar.",
    "Los riesgos nuevos que trae la IA a la ciberseguridad y lo importante que es cuidar redes y datos.",
    "La seguridad es parte de administrar redes, servidores y bases de datos, como las conexiones remotas que hemos hecho en clase.",
    "Usar contraseñas seguras, dar solo los permisos necesarios en las bases de datos, actualizar todo y hacer respaldos."),
  "mie25-1200": T("Que el machine learning se usa en salud para clasificar, predecir y ayudar en diagnósticos usando datos clínicos.",
    "Cómo un algoritmo puede encontrar patrones que le sirven al médico.",
    "Es un ejemplo de cómo TI puede tener mucho impacto en la sociedad manejando y analizando datos.",
    "Aprender lo básico de machine learning (entrenar y validar un modelo) y cuidar la calidad y la privacidad de los datos."),
  "mie25-1250": T("Que la IA no viene a reemplazar al médico, sino a darle más herramientas para diagnosticar.",
    "La idea del diagnóstico aumentado: la persona y el sistema trabajando juntos.",
    "Muestra que TI muchas veces está para apoyar las decisiones de expertos de otras áreas.",
    "Hacer sistemas que ayuden al usuario experto en vez de querer sustituirlo, con información clara y que se pueda explicar."),
  "mie25-1340": T("Que la IA puede ayudar a detectar la apnea obstructiva del sueño usando señales y datos del cuerpo.",
    "Cómo se procesan señales médicas con IA para encontrar un problema de salud.",
    "Junta el análisis de datos y la IA con sensores y dispositivos, que está muy relacionado con IoT.",
    "Tomar en cuenta el procesamiento de datos de sensores y la protección de datos delicados en mis proyectos."),
  "jue26-0900": {
    aprendi: "Que una ventaja profesional se construye desde cero con constancia, aprendiendo siempre y tomando decisiones con intención, sin esperar a que todo esté a favor.",
    tema: "Que se enfocara en la mentalidad y la disciplina como base para destacar.",
    carrera: "En TI todo cambia rapidísimo, así que saber aprender por mi cuenta es clave para conseguir oportunidades.",
    aplicar: "Ponerme metas concretas, armar un portafolio con mis proyectos y darme un tiempo fijo para aprender tecnologías nuevas."
  },
  "jue26-1400": {
    aprendi: "Lo importante que son las pruebas automatizadas y la observabilidad (logs, métricas y trazas) para encontrar y arreglar errores en una aplicación real, con el caso de OrbitaKids.",
    tema: "Ver en la práctica cómo se encuentran y se diagnostican bugs en una app que ya está en uso, no solo en teoría.",
    carrera: "Probar y monitorear es parte de cualquier sistema que haga o administre.",
    aplicar: "Agregar pruebas automatizadas a mis proyectos, guardar logs que sí sirvan y revisar cómo se comportan mis apps para encontrar fallas antes que los usuarios."
  },
  "vie27-0900": {
    aprendi: "Que de vez en cuando hay que hacer un “frenón” para pensar hacia dónde voy, en lo personal y en lo profesional, en vez de nomás seguir por inercia.",
    tema: "El mensaje de motivación y de reflexión sobre las decisiones que tomamos como estudiantes.",
    carrera: "Me puso a pensar a qué parte de TI me quiero dedicar y qué me falta para llegar ahí.",
    aplicar: "Revisar cada cierto tiempo mis metas y cómo voy, darle prioridad a lo importante y organizar mejor mis tiempos entre proyectos y escuela."
  },
  "vie27-1030": T("Que vale la pena preguntarnos qué tanto sabemos de verdad de la IA y cómo la estamos usando.",
    "La diferencia entre usar la IA y entender cómo funciona.",
    "Como estudiante de TI tengo que entender la tecnología que uso, no nada más usarla.",
    "Investigar cómo funcionan las herramientas de IA que uso y usarlas con criterio."),
  "vie27-1110": T("Que los copilotos de IA están cambiando la forma de enseñar y aprender programación y algoritmos.",
    "El uso de asistentes de código en el salón y cómo afecta a la educación.",
    "Me toca directamente como estudiante: puedo aprender más rápido si los uso bien.",
    "Usar copilotos para entender y mejorar mi código, pero sin dejar de practicar la lógica y los algoritmos por mi cuenta."),
  "vie27-1245": T("Una reflexión sobre de qué escuela viene cada quien y cómo eso influye, o no, en su desarrollo.",
    "La idea de que importan más la preparación y la actitud que la escuela de donde vienes.",
    "Me motivó a valorar lo que estoy aprendiendo en la UTXJ y a complementarlo por mi cuenta.",
    "Aprovechar lo que me enseñan, sacar alguna certificación y armar un portafolio que muestre lo que sé hacer."),
  "vie27-1330": T("Que el código y los datos son la base de la tecnología que viene, y que programar y manejar datos van de la mano.",
    "El camino que va desde escribir código hasta generar datos y sacarles provecho.",
    "Junta dos cosas muy importantes de mi carrera: desarrollo de software y bases de datos.",
    "Diseñar mis aplicaciones pensando desde el principio en cómo van a guardar y aprovechar los datos."),
  "vie27-1415": T("Que innovar no depende solo del producto, sino de las personas y de los procesos que hay detrás.",
    "Lo importante que es trabajar en equipo y tener procesos bien definidos en un proyecto de tecnología.",
    "En TI organizar el proyecto y trabajar en equipo es igual de importante que la parte técnica.",
    "Usar metodologías ágiles, Git y comunicarme mejor cuando trabaje en equipo."),
  "vie27-1500": T("Que los ecosistemas digitales conectan plataformas, servicios, datos y usuarios para generar valor.",
    "Cómo las empresas juntan varios servicios digitales en un solo ecosistema.",
    "La innovación digital se trata mucho de integrar tecnologías y servicios, que es justo lo de mi carrera.",
    "Hacer soluciones que se puedan conectar con otros servicios usando APIs y la nube.")
};
