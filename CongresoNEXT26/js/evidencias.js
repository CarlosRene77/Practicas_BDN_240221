/* Evidencias guardadas como archivos del proyecto (assets/evidencias/...).
   Se ven en cualquier navegador. Las que se suban desde la página se guardan aparte, en el navegador. */
const EV = "assets/evidencias/lunes-23/";
window.NEXT_FILE_EVIDENCE = {
  "lun23-0900": [
    { src: EV + "0900-morales-trujillo.jpg", description: "Captura de Zoom del 23/11/2026 a las 10:07: conferencia del Dr. Victor Giovanni Morales Trujillo con el moderador" },
    { src: "assets/evidencias/lunes-23/0900-morales-trujillo-2.jpg", description: "Sesion en vivo desde mi movil" }
  ],
  "lun23-1000": [
    { src: EV + "1000-villuendas-rey.jpg", description: "Captura de Zoom del 23/11/2026 a las 10:11: presentación de la Dra. Yenny Villuendas Rey" },
    { src: "assets/evidencias/lunes-23/1000-villuendas-rey-2.jpg", description: "Conferencia con Dra. Yenny" }
  ],
  "lun23-1100": [
    { src: EV + "1100-vilches-gonzalez.jpg", description: "Captura de Zoom del 23/11/2026 a las 11:24: conferencia de la Mtra. Erika Vilches González" },
    { src: "assets/evidencias/lunes-23/1100-vilches-gonzalez-2.jpg", description: "Conferencia con Mtra. Erika" }
  ],
  "lun23-1300": [
    { src: EV + "1300-ignacio-sanchez.jpg", description: "Captura de Zoom del 23/11/2026 a las 13:19: conferencia del MGTI Ricardo Luis Ignacio Sánchez" },
    { src: "assets/evidencias/lunes-23/1300-ignacio-sanchez-2.jpg", description: "Conferencia con MGTI. Ricardo" }
  ],
  "lun23-1400": [
    { src: EV + "1400-perez-urbina.jpg", description: "Captura de Zoom del 23/11/2026 a las 14:16: Ask Me Anything con el Dr. Héctor Manuel Pérez Urbina" },
    { src: "assets/evidencias/lunes-23/1400-perez-urbina-2.jpg", description: "Conferencia con el Dr. Héctor" }
  ],
  "lun23-1500": [
    { src: EV + "1500-ramirez-flores.jpg", description: "Captura de Zoom del 23/11/2026 a las 14:58: presentación del Ing. Irving Jahir Ramírez Flores" },
    { src: "assets/evidencias/lunes-23/1500-ramirez-flores-2.jpg", description: "Conferencia con I. S. C. Irving" }
  ],
  "lun23-1600": [
    { src: EV + "1600-agudelo-cardenas.jpg", description: "Captura de Zoom del 23/11/2026 a las 15:51: presentación del Mtro. Alexander Agudelo Cardenas" },
    { src: "assets/evidencias/lunes-23/1600-agudelo-cardenas-2.jpg", description: "Conferencia con Mtro. Alexander" }
  ],
  "lun23-1700": [
    { src: EV + "1700-herrera-riveros.jpg", description: "Captura de Zoom del 23/11/2026 a las 16:59: presentación de la Dra. Lesly Katherin Herrera Riveros" },
    { src: "assets/evidencias/lunes-23/1700-herrera-riveros-2.jpg", description: "Conferencia con la Dra. Lesly" }
  ]
};

const EV_MIE = "assets/evidencias/miercoles-25/";
const MIE = (nota) => [
  { src: EV_MIE + "1200-uriarte-arcia-1.jpg", description: nota + "Foto en el Centro Cultural Xicotepec, 25/11/2026: conferencia «Machine Learning: aplicaciones en la salud» (Dra. Abril Valeria Uriarte Arcia), 1 de 2" },
  { src: EV_MIE + "1200-uriarte-arcia-2.jpg", description: nota + "Foto en el Centro Cultural Xicotepec, 25/11/2026: conferencia «Machine Learning: aplicaciones en la salud» (Dra. Abril Valeria Uriarte Arcia), 2 de 2" }
];
const GENERAL = "Foto general del miércoles (es la única que hay de ese día). ";
Object.assign(window.NEXT_FILE_EVIDENCE, {
  "mie25-0900": MIE(GENERAL),
  "mie25-0950": MIE(GENERAL),
  "mie25-1040": MIE(GENERAL),
  "mie25-1200": MIE(""),
  "mie25-1250": MIE(GENERAL),
  "mie25-1340": MIE(GENERAL)
});

window.NEXT_FILE_EVIDENCE["jue26-1400"] = [
  { src: "assets/evidencias/jueves-26/1400-taller-orbitakids.jpg", description: "Foto en el Laboratorio de cómputo 1 - TI, 26/11/2026: taller «Houston, tenemos un bug» con el Ing. René Jesús Nochebuena Guerrero; en pantalla la app Órbita Kids" }
];

window.NEXT_FILE_EVIDENCE["jue26-0900"] = [
  { src: "assets/evidencias/jueves-26/0900-lazzari.jpg", description: "Foto en la Cancha techada UTXJ, 26/11/2026: conferencia «Construyendo tu ventaja desde cero» de Adolfo Lazzari" }
];

window.NEXT_FILE_EVIDENCE["vie27-0900"] = [
  { src: "assets/evidencias/viernes-27/0900-el-frenon.jpg", description: "Foto en la Cancha techada UTXJ, 27/11/2026: conferencia «EL FRENÓN» de Duilio Jared Carrillo González (pantallas: «El sueño ya era mío»)" }
];

const EV_VIE = "assets/evidencias/viernes-27/";
const VIE = (f, txt) => [{ src: EV_VIE + f, description: "Foto en la Cancha techada UTXJ, 27/11/2026: " + txt }];
Object.assign(window.NEXT_FILE_EVIDENCE, {
  "vie27-1030": VIE("1030-gonzalez-argote.jpg", "conferencia «IA- ¿tú sabes ?» del L.S.C.A. Raúl Eduardo Gonzalez Argote"),
  "vie27-1110": VIE("1110-aguilar-cano.jpg", "conferencia «Copilotos en el Aula» del Ing. Fernando Alberto Aguilar Cano"),
  "vie27-1245": VIE("1245-cuevas-cabrera.jpg", "entrega de reconocimiento — «¿De qué escuela vienes?» del I.T.I.C Rodolfo J. Cuevas Cabrera"),
  "vie27-1330": VIE("1330-leal-romero.jpg", "conferencia «Del Código al Dato» del Ing. Uriel Arturo Leal Romero"),
  "vie27-1415": VIE("1415-calva-pacheco.jpg", "entrega de reconocimiento — «Más Allá del Producto» de la I.T.I.C. Edith Calva Pacheco"),
  "vie27-1500": VIE("1500-salcedo-sanchez.jpg", "conferencia «Ecosistemas Digitales» de la M.B.A. Perla Salcedo Sánchez")
});
