/* Programa oficial del Congreso NEXT 2026 — 23 actividades.
   status: "asisti" | "cerrada" | "inasistencia" | "sinconfirmar" */
window.NEXT_DAYS = [
  { id: "lun23", label: "Lunes 23 de noviembre de 2026", short: "Lun 23", date: "2026-11-23" },
  { id: "mie25", label: "Miércoles 25 de noviembre de 2026", short: "Mié 25", date: "2026-11-25" },
  { id: "jue26", label: "Jueves 26 de noviembre de 2026", short: "Jue 26", date: "2026-11-26" },
  { id: "vie27", label: "Viernes 27 de noviembre de 2026", short: "Vie 27", date: "2026-11-27" }
];

window.NEXT_STATUS = {
  asisti:       { label: "Asistí",                 icon: "✓" },
  cerrada:      { label: "Entrada cerrada",        icon: "⊘" },
  inasistencia: { label: "Inasistencia / retardo", icon: "✕" },
  sinconfirmar: { label: "Sin confirmar",          icon: "?" }
};

window.NEXT_ACTIVITIES = [
  // Lunes 23 — Virtual
  { id: "lun23-0900", day: "lun23", time: "09:00", kind: "Conferencia", place: "Virtual", status: "cerrada",
    title: "De las Palabras a la Inteligencia Artificial: PLN en Español", speaker: "Dr. Victor Giovanni Morales Trujillo" },
  { id: "lun23-1000", day: "lun23", time: "10:00", kind: "Conferencia", place: "Virtual", status: "asisti",
    title: "Innovación digital con Inteligencia Artificial responsable e inclusiva: sesgos algorítmicos, transparencia y representación equitativa", speaker: "Dra. Yenny Villuendas-Rey" },
  { id: "lun23-1100", day: "lun23", time: "11:00", kind: "Conferencia", place: "Virtual", status: "cerrada",
    title: "No se acabó el futuro: cómo trabajar con IA, LLMs y agentes sin quedarte atrás", speaker: "Mtra. Erika Vilches González" },
  { id: "lun23-1300", day: "lun23", time: "13:00", kind: "Conferencia", place: "Virtual", status: "asisti",
    title: "Hackeando Mentes: La ingeniería Social y su impacto en México", speaker: "MGTI Ricardo Luis Ignacio Sánchez" },
  { id: "lun23-1400", day: "lun23", time: "14:00", kind: "Conferencia", place: "Virtual", status: "asisti",
    title: "Ask Me Anything: Pregunta lo que quieras a un Ex-Googler y emprendedor en IA Responsable", speaker: "Dr. Héctor Manuel Pérez Urbina" },
  { id: "lun23-1500", day: "lun23", time: "15:00", kind: "Conferencia", place: "Virtual", status: "asisti",
    title: "IA en entornos de desarrollo reales", speaker: "I.S.C Irving Jahir Ramírez Flores" },
  { id: "lun23-1600", day: "lun23", time: "16:00", kind: "Conferencia", place: "Virtual", status: "cerrada",
    title: "Multimodal Architecture for Mobile Robot Navigation Combining Natural Language Commands and Learning from Demonstration", speaker: "Mtro. Alexander Agudelo Cardenas" },
  { id: "lun23-1700", day: "lun23", time: "17:00", kind: "Conferencia", place: "Virtual", status: "cerrada",
    title: "Análisis de datos para la toma de decisiones estratégicas", speaker: "Dra. Lesly Katherin Herrera Riveros" },

  // Miércoles 25 — Centro Cultural Xicotepec
  { id: "mie25-0900", day: "mie25", time: "09:00", kind: "Conferencia", place: "Centro Cultural Xicotepec", status: "asisti",
    title: "Análisis de la marcha humana basado en inteligencia artificial y ambientes virtuales", speaker: "Dr. Juan Carlos González Islas" },
  { id: "mie25-0950", day: "mie25", time: "09:50", kind: "Conferencia", place: "Centro Cultural Xicotepec", status: "asisti",
    title: "Estado Actual de la Inteligencia Artificial", speaker: "Dr. Felix Agustín Castro Espinoza" },
  { id: "mie25-1040", day: "mie25", time: "10:40", kind: "Conferencia", place: "Centro Cultural Xicotepec", status: "asisti",
    title: "Conectar, proteger y evolucionar: seguridad informática en la era de la inteligencia artificial", speaker: "Ing. Sergio Cruz Molina" },
  { id: "mie25-1200", day: "mie25", time: "12:00", kind: "Conferencia", place: "Centro Cultural Xicotepec", status: "asisti",
    title: "Machine Learning: aplicaciones en la salud", speaker: "Dra. Abril Valeria Uriarte Arcia" },
  { id: "mie25-1250", day: "mie25", time: "12:50", kind: "Conferencia", place: "Centro Cultural Xicotepec", status: "asisti",
    title: "La transición hacia el diagnóstico Médico Aumentado por IA", speaker: "Dr. Antonio Alarcón Paredes" },
  { id: "mie25-1340", day: "mie25", time: "13:40", kind: "Conferencia", place: "Centro Cultural Xicotepec", status: "asisti",
    title: "Descifrando el sueño: El impacto de la Inteligencia Artificial en la Apnea Obstructiva", speaker: "Dr. Elías Jesús Ventura Molina" },

  // Jueves 26
  { id: "jue26-0900", day: "jue26", time: "09:00", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "Construyendo tu ventaja desde cero", speaker: "Adolfo Lazzari" },
  { id: "jue26-1400", day: "jue26", time: "14:00", kind: "Taller", place: "Laboratorio de cómputo 1 - TI", status: "asisti",
    title: "Houston, tenemos un bug: pruebas automatizadas y observabilidad en una app real, caso de uso OrbitaKids", speaker: "Ing. René Jesús Nochebuena Guerrero" },

  // Viernes 27 — Cancha techada UTXJ
  { id: "vie27-0900", day: "vie27", time: "09:00", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "EL FRENÓN", speaker: "Duilio Jared Carrillo González" },
  { id: "vie27-1030", day: "vie27", time: "10:30", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "IA- ¿tú sabes ?", speaker: "L.S.C.A. Raúl Eduardo Gonzalez Argote" },
  { id: "vie27-1110", day: "vie27", time: "11:10", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "Copilotos en el Aula: Código, Algoritmos y el Futuro de la Educación con IA", speaker: "Ing. Fernando Alberto Aguilar Cano" },
  { id: "vie27-1245", day: "vie27", time: "12:45", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "¿De qué escuela vienes?", speaker: "I.T.I.C Rodolfo J. Cuevas Cabrera" },
  { id: "vie27-1330", day: "vie27", time: "13:30", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "Del Código al Dato: Construyendo la Tecnología del Futuro", speaker: "Ing. Uriel Arturo Leal Romero" },
  { id: "vie27-1415", day: "vie27", time: "14:15", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "Más Allá del Producto: Personas, Procesos e Innovación", speaker: "I.T.I.C. Edith Calva Pacheco" },
  { id: "vie27-1500", day: "vie27", time: "15:00", kind: "Conferencia", place: "Cancha techada UTXJ", status: "asisti",
    title: "Ecosistemas Digitales", speaker: "M.B.A. Perla Salcedo Sánchez" }
];

window.NEXT_NOTE_QUESTIONS = [
  { key: "aprendi",   label: "¿Qué aprendí?" },
  { key: "tema",      label: "¿Qué tema me llamó la atención?" },
  { key: "carrera",   label: "¿Cómo se relaciona con mi carrera?" },
  { key: "aplicar",   label: "¿Qué conocimientos puedo aplicar en mis proyectos?" }
];
