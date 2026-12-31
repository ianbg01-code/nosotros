// Intimidad: contenido médico y lógica pura (sin DOM, sin imports).
// Información general. No indica dosis ni qué pastilla tomar; siempre remite a farmacia o médica.

export const PROTECCION = {
  condon: 'Condón',
  hormonal: 'Anticonceptivo hormonal',
  diu: 'DIU',
  interrumpido: 'Coito interrumpido',
  ninguna: 'Sin protección',
  otro: 'Otro',
  nose: 'No sé'
};

export const SIN_PROTECCION = new Set(['ninguna', 'interrumpido', 'nose']);

export const AE = {
  levonorgestrel: { nombre: 'Levonorgestrel', horas: 72 },
  ulipristal: { nombre: 'Ulipristal', horas: 120 },
  otra: { nombre: 'Otra', horas: null },
  nose: { nombre: 'No sé', horas: null }
};

// Fuentes oficiales consultadas para los textos de este archivo (diciembre 2026).
// Solo el documento de referencia del usuario y las guías que ese documento cita (sin enlaces sin verificar).
export const FUENTES = [
  { nombre: 'Documento de referencia: Ciclo menstrual, anticoncepción y predicción (sección 6)' },
  { nombre: 'CDC U.S. SPR 2024 y OMS MEC 6.ª edición (2025), citadas en ese documento' },
  { nombre: 'FIGO 2018 (normalidad del ciclo), citada en ese documento' }
];

export const AVISO = 'Información general, no sustituye a una médica. Nada de esto es un método anticonceptivo.';

const HORA = 3600000;
const DIA = 24 * HORA;
const HORAS_VOMITO = 3;
const MAX_DIAS_AVISO = 120; // una relación más vieja ya no genera aviso

// Día 'YYYY-MM-DD' a Date a mediodía local (la relación no tiene hora).
function fechaDeDia(dia) {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

// Date a 'YYYY-MM-DD' en hora local.
function diaDeFecha(fecha) {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const aNumero = (x) => (x == null || Number.isNaN(x) ? null : Math.floor(x));

// Relaciones sin protección cuya ventana de AE sigue abierta y que no tienen AE ligada.
// levo/uli son null cuando su ventana ya cerró.
export function ventanas(rels, ecs, now) {
  const ligadas = new Set((ecs || []).filter((e) => e.intimacy_id != null).map((e) => e.intimacy_id));
  const out = [];
  for (const rel of rels || []) {
    if (!SIN_PROTECCION.has(rel.protection)) continue;
    if (ligadas.has(rel.id)) continue;
    if (rel.day > diaDeFecha(now)) continue;
    // Anotada hoy antes del mediodía: todavía 0 h.
    const horas = Math.max(0, (now - fechaDeDia(rel.day)) / HORA);
    const levo = horas <= AE.levonorgestrel.horas ? { restan: aNumero(AE.levonorgestrel.horas - horas) } : null;
    const uli = horas <= AE.ulipristal.horas ? { restan: aNumero(AE.ulipristal.horas - horas) } : null;
    if (!levo && !uli) continue;
    out.push({ rel, horasPasadas: aNumero(horas), levo, uli });
  }
  return out;
}

// Notas de la tarjeta de ventana abierta. levoCerrada = ya pasaron las 72 h.
export function notasVentana(levoCerrada) {
  const notas = [
    'Mientras antes, mejor. Pregunta en farmacia o con tu médica.',
    'Las horas son aproximadas, contadas desde el mediodía de ese día: si fue antes, queda menos.'
  ];
  if (levoCerrada) notas.push('Pasadas las 72 h el levonorgestrel es menos eficaz. No lo des por perdido: pregunta hoy mismo qué opción conviene.');
  notas.push('El DIU de cobre, colocado por personal de salud en los primeros 5 días, es la anticoncepción de emergencia más eficaz.');
  notas.push('El peso y algunos medicamentos pueden bajar la eficacia de la pastilla: coméntalo al pedirla.');
  return notas;
}

// Qué esperar después de una AE. urgente = vomitó en las 3 h siguientes.
// propia = quien mira es quien la tomó (cambia la persona gramatical).
export function despuesAE(ec, now, propia = true) {
  const puntos = [
    'El siguiente periodo puede adelantarse, atrasarse o sentirse distinto.',
    'Puede haber manchado, náusea, dolor de cabeza o molestia en el abdomen. Suelen pasar pronto.',
    'La pastilla de emergencia no protege el resto del ciclo: usen condón hasta el siguiente periodo.'
  ];
  const kind = ec && ec.kind;
  // Documento de referencia, 6.2 regla 3 (CDC U.S. SPR 2024): efecto esperado en el calendario.
  if (kind === 'levonorgestrel') puntos.splice(1, 0, 'Con levonorgestrel el siguiente periodo suele adelantarse un poco (en promedio cerca de 1 día). Un manchado leve en los días siguientes es común y no cuenta como inicio del periodo.');
  if (kind === 'ulipristal') puntos.splice(1, 0, 'Con ulipristal el siguiente periodo suele retrasarse 1 a 2 días.');
  if (kind === 'ulipristal') {
    puntos.push('Con ulipristal hay que esperar 5 días para empezar o reanudar un anticonceptivo hormonal, y después usar condón 7 días más (o hasta que llegue el periodo).');
  } else if (kind !== 'levonorgestrel') {
    puntos.push('Antes de empezar o reanudar un anticonceptivo hormonal, pregunta en farmacia: depende de cuál pastilla fue.');
  }
  puntos.push('Si el periodo se retrasa más de 7 días, o unas 3 semanas después, conviene una prueba de embarazo.');
  puntos.push('Un dolor fuerte o repentino en la parte baja del abdomen, sobre todo 3 a 5 semanas después, necesita atención de urgencias.');
  const urgente = !!(ec && ec.vomited);
  if (urgente) {
    puntos.unshift(`${propia ? 'Si vomitaste' : 'Si hubo vómito'} en las ${HORAS_VOMITO} horas siguientes a la pastilla, ${propia ? 'consulta' : 'hay que consultar'} en farmacia o con personal médico: puede necesitarse otra toma.`);
  }
  return {
    titulo: urgente ? 'Hubo vómito después de la pastilla' : 'Después de la pastilla',
    puntos,
    urgente
  };
}

// Ventana de la tarjeta "Después de la pastilla", por días desde la toma (día 0 = mismo día calendario).
// Día 0 a 10: tarjeta completa. Día 11 a 35: versión corta (prueba de embarazo si aplica + aviso de urgencias).
// Después del día 35 no se muestra. El aviso de urgencias es el del documento de referencia (L1331-1333:
// dolor abdominal intenso 3–5 semanas tras AE = alerta de atención de urgencias inmediata).
// La prueba "si aplica" es la misma regla de pruebaSugerida (documento L748-749: retraso >7 días o 3 semanas).
export const DIAS_COMPLETA = 10;
export const DIAS_AVISO = 35;
export function despuesAEPorDia(ec, now, propia, dias, pruebaAplica) {
  if (!ec || !Number.isFinite(dias) || dias < 0 || dias > DIAS_AVISO) return null;
  if (dias <= DIAS_COMPLETA) return despuesAE(ec, now, propia);
  const puntos = [];
  if (pruebaAplica) puntos.push('Si el periodo se retrasa más de 7 días, o unas 3 semanas después, conviene una prueba de embarazo.');
  puntos.push('Un dolor fuerte o repentino en la parte baja del abdomen, sobre todo 3 a 5 semanas después, necesita atención de urgencias.');
  return { titulo: 'Después de la pastilla', puntos, urgente: false, corta: true };
}

// Duración típica (mediana) a partir de los inicios anotados; si no alcanzan, 38 (tope del rango normal
// de FIGO 2018, 24 a 38 días): nunca se asume un ciclo fijo de 28.
function duracionCiclo(st) {
  const g = [];
  for (let i = 1; i < st.length; i++) {
    const n = Math.round((fechaDeDia(st[i]) - fechaDeDia(st[i - 1])) / DIA);
    if (n >= 18 && n <= 45) g.push(n);
  }
  g.sort((a, b) => a - b);
  return g.length ? g[Math.floor(g.length / 2)] : 38;
}

// Sugiere una prueba de embarazo. starts = inicios de periodo 'YYYY-MM-DD' que quien mira puede ver
// (vacío si no ve ninguno: entonces no se afirma nada sobre el periodo).
// cicloDias: para estimar el siguiente periodo tras una AE. propio = el ciclo es de quien mira.
export function pruebaSugerida(rels, ecs, starts, now, cicloDias, propio = true) {
  const st = (starts || []).slice().sort();
  const hayInicioDesde = (dia) => st.some((s) => s >= dia);
  const reciente = (dia) => (now - fechaDeDia(dia)) / DIA <= MAX_DIAS_AVISO;
  const cierre = propio
    ? 'Una prueba de embarazo te puede dar tranquilidad; en farmacia o con tu médica te orientan.'
    : 'Una prueba de embarazo puede darles tranquilidad; en farmacia o con personal médico les orientan.';

  // Periodo con 7 o más días de retraso tras una AE.
  const aes = (ecs || []).slice().sort((a, b) => new Date(b.taken_at) - new Date(a.taken_at));
  if (aes.length) {
    const diaAE = diaDeFecha(new Date(aes[0].taken_at));
    const previos = st.filter((s) => s < diaAE);
    if (reciente(diaAE) && previos.length && !hayInicioDesde(diaAE)) {
      const esperado = new Date(fechaDeDia(previos[previos.length - 1]).getTime() + (cicloDias || duracionCiclo(st)) * DIA);
      if (now - esperado >= 7 * DIA) {
        return {
          texto: 'Después de la pastilla de emergencia no hay un periodo anotado y ya va una semana o más de retraso. ' + cierre,
          desde: diaAE
        };
      }
    }
  }

  // Relación sin protección hace 21 días o más (y no muy vieja), sin inicio de periodo después.
  const rs = (rels || []).slice().sort((a, b) => (a.day < b.day ? 1 : -1));
  for (const rel of rs) {
    if (!SIN_PROTECCION.has(rel.protection)) continue;
    if ((now - fechaDeDia(rel.day)) / DIA < 21 || !reciente(rel.day)) continue;
    if (hayInicioDesde(rel.day)) continue;
    return {
      texto: 'Pasaron tres semanas o más desde una relación sin protección' +
        (st.length ? ' y no hay un periodo anotado después. ' : '. Si el periodo no ha llegado: ') + cierre,
      desde: rel.day
    };
  }
  return null;
}

// Resumen de los últimos meses. notaAE aparece con 2 o más AE en 12 meses.
export function resumen(rels, ecs, now) {
  const hace12 = new Date(now);
  hace12.setFullYear(now.getFullYear() - 1);
  const relsAnio = (rels || []).filter((r) => fechaDeDia(r.day) >= hace12);
  const mes = (rels || []).filter((r) => {
    const f = fechaDeDia(r.day);
    return f.getFullYear() === now.getFullYear() && f.getMonth() === now.getMonth();
  }).length;

  const porProteccion = {};
  for (const k of Object.keys(PROTECCION)) porProteccion[k] = 0;
  for (const r of relsAnio) porProteccion[r.protection] = (porProteccion[r.protection] || 0) + 1;

  const aeAnio = (ecs || []).filter((e) => new Date(e.taken_at) >= hace12).length;
  const notaAE = aeAnio >= 2
    ? 'Usar la pastilla de emergencia más de una vez no tiene restricción médica, pero protege menos que un método regular usado siempre. Si quieren, platíquenlo con una médica para encontrar uno que les quede.'
    : null;

  return { mes, anio: relsAnio.length, porProteccion, aeAnio, notaAE };
}

// Etiqueta si la relación cayó en días fértiles estimados (solo si quien mira puede ver el ciclo).
export function riesgo(rel, fertileOn) {
  if (typeof fertileOn !== 'function') return null;
  const r = fertileOn(rel.day);
  if (r === 'fertil') return 'Fue en días fértiles estimados';
  if (r === 'quiza') return 'Pudo ser en días fértiles';
  // Wilcox 2000 / Stirnemann 2013: tener relaciones durante el periodo NO elimina el riesgo.
  if (r === 'periodo') return 'Fue durante el periodo: el riesgo es menor, pero no es cero';
  return null;
}
