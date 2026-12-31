// Métodos anticonceptivos: contenido y lógica pura (sin DOM, sin imports).
// Fuente única: el documento del usuario (scratchpad/doc.txt). Cada cifra lleva la línea de origen.
// Las cifras de uso típico son estimaciones (`estimacionTipico: true`). La app no es método anticonceptivo.

export const MODO = { HORMONAL: 'SUPRESION_HORMONAL', FISIOLOGICO: 'CICLO_FISIOLOGICO' };

const MOD_H = MODO.HORMONAL;
const MOD_F = MODO.FISIOLOGICO;

// Nota compartida: los métodos hormonales no tienen periodo ovulatorio.
const NOTA_HORMONAL = 'El sangrado es por deprivación o irregular; no es un periodo ovulatorio, así que la ventana fértil no aplica.';

export const METODOS = {
  condon: {
    nombre: 'Condón', quien: 'ambos', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: '13%', fallaPerfecto: '2%', estimacionTipico: true, protegeITS: true, // doc L1074-1075
    efectos: ['Puede romperse (0.5% a 6.7%) o deslizarse (0.1% a 16.6%).', 'Alergia al látex: hay de poliuretano o poliisopreno.'], // doc 7.2, matriz de métodos
    notas: [
      'Es el único método que protege de ITS y VIH.', // doc L843-844
      'Con uso constante reduce ~80% la incidencia de VIH.', // doc L845-846
      'Con látex no uses lubricantes aceitosos.' // doc L1084-1085
    ]
  },
  combinada: {
    nombre: 'Pastilla combinada', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '4%–7%', fallaPerfecto: '<1%', estimacionTipico: true, protegeITS: false, // doc L932-933
    efectos: ['Náuseas, dolor en los senos, dolor de cabeza.', 'Manchado los primeros 3 a 6 meses (más común si hay olvidos).', 'Riesgo de trombosis: 6 a 15 por cada 10,000 mujeres al año (sin el método, 1 a 5).', 'No se recomienda con migraña con aura, presión de 160 o más, trombosis previa o si fumas y tienes 35 años o más.'], // doc 7.2, matriz de métodos
    notas: [
      NOTA_HORMONAL,
      'Los días de placebo son sangrado por deprivación.', // doc L854-855
      'Con uso continuo, 88% no tiene sangrado al año 1.' // doc L938-940 (amenorrea 88% a 12 m)
    ]
  },
  parche: {
    nombre: 'Parche', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '4%–7%', fallaPerfecto: '<1%', estimacionTipico: true, protegeITS: false, // doc L932-933 (COCs/Parche/Anillo)
    efectos: ['Náuseas, dolor en los senos, dolor de cabeza.', 'Manchado los primeros 3 a 6 meses (más común si hay olvidos).', 'Riesgo de trombosis: 6 a 15 por cada 10,000 mujeres al año (sin el método, 1 a 5).', 'No se recomienda con migraña con aura, presión de 160 o más, trombosis previa o si fumas y tienes 35 años o más.', 'El parche expone a 71% más estrógeno.'], // doc 7.2, matriz de métodos
    notas: [NOTA_HORMONAL, 'No protege de ITS.'] // doc L843-848
  },
  anillo: {
    nombre: 'Anillo vaginal', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '4%–7%', fallaPerfecto: '<1%', estimacionTipico: true, protegeITS: false, // doc L932-933 (COCs/Parche/Anillo)
    efectos: ['Náuseas, dolor en los senos, dolor de cabeza.', 'Manchado los primeros 3 a 6 meses (más común si hay olvidos).', 'Riesgo de trombosis: 6 a 15 por cada 10,000 mujeres al año (sin el método, 1 a 5).', 'No se recomienda con migraña con aura, presión de 160 o más, trombosis previa o si fumas y tienes 35 años o más.'], // doc 7.2, matriz de métodos
    notas: [NOTA_HORMONAL, 'No protege de ITS.'] // doc L843-848
  },
  progestageno: {
    nombre: 'Pastilla de solo progestágeno', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '7%–9%', fallaPerfecto: '~0.3%–2%', estimacionTipico: true, protegeITS: false, // doc L959-961
    efectos: ['Acné, dolor en los senos, dolor de cabeza y náuseas.', 'Sangrado irregular o manchado frecuente.', 'No aumenta el riesgo de trombosis.', 'Drospirenona: dolor de cabeza, posible mejora del acné y, raro, potasio alto (revisar función renal).'], // doc 7.2, matriz de métodos
    notas: [
      'La tradicional tiene una ventana estricta de 3 horas; si te retrasas más de 3 h o vomitas antes de 3 h, usa respaldo durante 48 h.', // doc L860-861
      'La de drospirenona 4 mg (Slynd) tiene ventana de 24 horas.', // doc L862-863
    ]
  },
  inyeccion: {
    nombre: 'Inyección (DMPA)', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '4%', fallaPerfecto: '<1%', estimacionTipico: true, protegeITS: false, // doc L993
    efectos: ['Manchado al inicio; sin sangrado en 50% al año y 71% a 80% de 2 a 5 años.', 'Aumento de peso variable.', 'Pérdida de densidad ósea, reversible (5.7% a 7.5% a los 2 años; advertencia de la FDA).'], // doc 7.2, matriz de métodos
    notas: [
      NOTA_HORMONAL,
      'Cada 3 meses. El regreso a la fertilidad puede tardar: en promedio 210 días hasta ovular y 260 días hasta concebir.' // doc L1009-1012
    ]
  },
  implante: {
    nombre: 'Implante', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '0.05%–0.1%', fallaPerfecto: '0.05%', estimacionTipico: true, protegeITS: false, // doc L882
    efectos: ['Dolor de cabeza, acné y senos sensibles.', 'Cambios de ánimo o de peso, variables.', 'Sangrado impredecible o manchado, la causa principal de retiro; sin sangrado en 13% a 22%.'], // doc 7.2, matriz de métodos
    notas: [
      NOTA_HORMONAL,
      'Dura 3 años.', // doc L885
    ]
  },
  diu_hormonal: {
    nombre: 'DIU hormonal', quien: 'ella', hormonal: true, modoCalendario: MOD_H,
    fallaTipico: '0.1%–0.2%', fallaPerfecto: '0.1%–0.2%', estimacionTipico: true, protegeITS: false, // doc L894-895
    efectos: ['Manchado los primeros 3 a 6 meses.', 'Dolor o cólicos al colocarlo; expulsión cerca de 5%.', 'Con 52 mg, sin sangrado en 20% el año 1 y 50% a 60% el año 2.', 'Si aun así hay embarazo, es alta la probabilidad de que sea fuera del útero.'], // doc 7.2, matriz de métodos
    notas: [
      'Dura hasta 8 años en la versión de 52 mg.', // doc L898
      'Con dosis bajas la ovulación puede conservarse en parte.' // doc L896-898
    ]
  },
  diu_cobre: {
    nombre: 'DIU de cobre', quien: 'ella', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: '0.8%', fallaPerfecto: '0.6%', estimacionTipico: true, protegeITS: false, // doc L915
    efectos: ['Sangrado menstrual 50% a 55% mayor, de forma persistente.', 'Cólicos (38% al inicio, 33% a la semana 40).', 'Puede bajar las reservas de hierro (ferritina) después de 1 año.', 'Expulsión cerca de 5%; perforación cerca de 1 en 1,000.', '4% a 15% lo retira el primer año por sangrado o dolor.'], // doc 7.2, matriz de métodos
    notas: [
      'No usa hormonas y conserva tu ciclo natural.', // doc L915-917
    ]
  },
  vasectomia: {
    nombre: 'Vasectomía', quien: 'el', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: '0.15%', fallaPerfecto: '0.10%', estimacionTipico: true, protegeITS: false, // doc L1092-1093
    efectos: ['Hematoma o infección: 1% a 2%.', 'Dolor crónico en el escroto: 1% a 2%.', 'Falla de la oclusión (hay que repetirla): 1% o menos.', 'No se asocia con cáncer de próstata.'], // doc 7.2, matriz de métodos
    notas: [
      'No da esterilidad de inmediato: usa respaldo hasta el análisis de semen a las 8–16 semanas.', // doc L867-870
      'Aun después puede haber un riesgo tardío de ~1 en 2,000.' // doc L871
    ]
  },
  ligadura: {
    nombre: 'Ligadura de trompas', quien: 'ella', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: '0.5%', fallaPerfecto: '0.5%', estimacionTipico: true, protegeITS: false, // doc L1056-1057
    efectos: ['Riesgos de la cirugía laparoscópica.', 'Si hay embarazo después de una ligadura parcial, alto riesgo de que sea fuera del útero.'], // doc 7.2, matriz de métodos
    notas: [
      'Es permanente y casi no se revierte; el arrepentimiento va de 20% a 30%.', // doc L1068-1070
      'No cambia tus hormonas ni tu ciclo.' // doc L1057-1058
    ]
  },
  retiro: {
    nombre: 'Retiro', quien: 'el', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: '20%–22%', fallaPerfecto: '4%', estimacionTipico: true, protegeITS: false, // doc L1113-1114
    efectos: ['Sin efectos físicos; puede causar ansiedad.'], // doc 7.2, matriz de métodos
    notas: [
      'Tiene una tasa de fracaso alta: 1 de cada 5 parejas al año.', // doc L1119-1120
      'No protege de ITS.' // doc L1121-1122
    ]
  },
  ninguno: {
    nombre: 'Ninguno', quien: 'ambos', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: null, fallaPerfecto: null, estimacionTipico: false, protegeITS: false,
    notas: ['Sin método, la tasa basal es de 85% de embarazo al año.'] // doc L839-840
  },
  otro: {
    nombre: 'Otro', quien: 'ambos', hormonal: false, modoCalendario: MOD_F,
    fallaTipico: null, fallaPerfecto: null, estimacionTipico: false, protegeITS: false,
    notas: ['No hay cifras de este método en el documento. Anota cuál es en la nota.']
  }
};

// Guías que cita el documento para esta sección (sin URL: no se inventan enlaces).
export const FUENTES = [
  { nombre: 'Weller & Davis (2002), revisión Cochrane sobre condón y VIH', linea: 'L843-847' },
  { nombre: 'Davis & Weller (1999), revisión sobre condón y VIH', linea: 'L846-847' },
  { nombre: 'FDA (2023): píldora de solo progestágeno sin receta (Opill)', linea: 'L857-859' },
  { nombre: 'AUA: guía de vasectomía (actualización 2025/2026)', linea: 'L865-870' },
  { nombre: 'NICE NG88 (DIU hormonal en HMB y dismenorrea)', linea: 'L899' },
  { nombre: 'FSRH (píldora de drospirenona 4 mg, tasas de fallo)', linea: 'L976' },
  { nombre: 'Girum & Wasie (2018): retorno a la fertilidad', linea: 'L1191-1195' }
];

export const AVISO = 'Cálculos y cifras estimadas. La app no es método anticonceptivo.';

// Método activo: since (si hay) no es futuro y until (si hay) es posterior a hoy. until = hoy ya cuenta como terminado.
export function activos(rows, hoy) {
  return (rows || []).filter(r => (!r.since || r.since <= hoy) && (!r.until || r.until > hoy));
}

// 'hormonal' si algún método activo de ella suprime la ovulación; si no, 'normal'.
export function modoSugerido(rowsDeElla, hoy) {
  return activos(rowsDeElla, hoy).some(r => METODOS[r.method]?.modoCalendario === MODO.HORMONAL) ? 'hormonal' : 'normal';
}

// "Condón · DIU de cobre". Excluye "ninguno". Sin métodos: texto fijo.
export function resumenPareja(rows, hoy) {
  const nombres = activos(rows, hoy).filter(r => r.method !== 'ninguno').map(r => METODOS[r.method]?.nombre || r.method);
  return nombres.length ? nombres.join(' · ') : 'Sin método anotado';
}

// Para preseleccionar la protección al anotar una relación: 'condon', 'hormonal', 'diu' o null.
// `rows` ya viene filtrado a lo visible para quien anota (el suyo siempre; el de la pareja solo si lo compartió).
export function proteccionDe(rows, hoy) {
  const act = activos(rows, hoy).map(r => r.method);
  if (act.includes('condon')) return 'condon';
  if (act.includes('diu_cobre') || act.includes('diu_hormonal')) return 'diu'; // antes que hormonal: el DIU hormonal es DIU
  if (act.some(m => METODOS[m]?.hormonal)) return 'hormonal';
  return null;
}
