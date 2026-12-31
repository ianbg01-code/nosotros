// Pruebas de la lógica pura de intimidad-content.js (sin dependencias).
// Uso: node pruebas/intimidad-content.mjs
import {
  notasVentana, ventanas, despuesAE, despuesAEPorDia, DIAS_AVISO, pruebaSugerida, resumen, riesgo, FUENTES, AVISO, AE, PROTECCION, SIN_PROTECCION
} from '../intimidad-content.js';

let fallos = 0;
function caso(nombre, fn) {
  try {
    fn();
    console.log(`ok   ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`FAIL ${nombre}: ${e.message}`);
  }
}
function afirma(cond, msg) {
  if (!cond) throw new Error(msg || 'aserción falsa');
}

// Mediodía local de un día 'YYYY-MM-DD' más N horas (la relación se toma a mediodía).
const mediodia = (dia) => { const [y, m, d] = dia.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const enHoras = (dia, h) => new Date(mediodia(dia).getTime() + h * 3600000);
const diasDespues = (dia, n) => new Date(mediodia(dia).getTime() + n * 86400000);

const rel = (id, day, protection = 'ninguna') => ({ id, day, protection, created_at: `${day}T12:00:00` });

// 1. Ventana abierta a 10 h
caso('ventana abierta a 10 h: levo y uli abiertas', () => {
  const r = rel(1, '2026-12-20');
  const v = ventanas([r], [], enHoras('2026-12-20', 10));
  afirma(v.length === 1, `esperaba 1 ventana, hubo ${v.length}`);
  afirma(v[0].levo && v[0].levo.restan === 62, `levo.restan esperado 62, es ${v[0].levo && v[0].levo.restan}`);
  afirma(v[0].uli && v[0].uli.restan === 110, `uli.restan esperado 110, es ${v[0].uli && v[0].uli.restan}`);
  afirma(v[0].horasPasadas === 10, 'horasPasadas esperado 10');
});

// 2. Cerrada a 130 h
caso('ventana cerrada a 130 h: no aparece', () => {
  const r = rel(2, '2026-12-20');
  const v = ventanas([r], [], enHoras('2026-12-20', 130));
  afirma(v.length === 0, `no debía haber ventanas, hubo ${v.length}`);
});

// 3. Levo cerrada pero uli abierta a 90 h
caso('a 90 h: levonorgestrel cerrada, ulipristal abierta', () => {
  const r = rel(3, '2026-12-20');
  const v = ventanas([r], [], enHoras('2026-12-20', 90));
  afirma(v.length === 1, 'debía haber 1 ventana');
  afirma(v[0].levo === null, 'levo debía ser null');
  afirma(v[0].uli && v[0].uli.restan === 30, `uli.restan esperado 30, es ${v[0].uli && v[0].uli.restan}`);
});

// 4. Ventana ligada a una AE no aparece
caso('ventana ligada a una AE no aparece', () => {
  const r = rel(4, '2026-12-20');
  const ec = { id: 9, taken_at: enHoras('2026-12-20', 5).toISOString(), kind: 'levonorgestrel', intimacy_id: 4, vomited: false, taken_by: 'u1' };
  const v = ventanas([r], [ec], enHoras('2026-12-20', 10));
  afirma(v.length === 0, `la ventana ligada no debía aparecer, hubo ${v.length}`);
});

// 5. Relación con condón no abre ventana
caso('relación con condón no abre ventana', () => {
  const r = rel(5, '2026-12-20', 'condon');
  const v = ventanas([r], [], enHoras('2026-12-20', 10));
  afirma(v.length === 0, 'con condón no debía haber ventana');
});

// 6. Prueba sugerida a los 22 días sin inicio de periodo
caso('pruebaSugerida: 22 días sin inicio de periodo', () => {
  const r = rel(6, '2026-12-01');
  const p = pruebaSugerida([r], [], ['2026-11-01'], diasDespues('2026-12-01', 22));
  afirma(p && p.desde === '2026-12-01', `esperaba desde 2026-12-01, es ${JSON.stringify(p)}`);
  afirma(typeof p.texto === 'string' && p.texto.length > 0, 'falta texto');
});

// 7. null si hubo inicio después
caso('pruebaSugerida: null si hubo inicio después de la relación', () => {
  const r = rel(7, '2026-12-01');
  const p = pruebaSugerida([r], [], ['2026-11-01', '2026-12-15'], diasDespues('2026-12-01', 22));
  afirma(p === null, `debía ser null, es ${JSON.stringify(p)}`);
});

// 8. Retraso ≥7 días tras AE
caso('pruebaSugerida: periodo 7+ días tarde tras una AE', () => {
  const ec = { id: 8, taken_at: enHoras('2026-12-03', 0).toISOString(), kind: 'ulipristal', intimacy_id: null, vomited: false, taken_by: 'u1' };
  // último inicio 2026-11-05, ciclo 28 → esperado 2026-12-03; con 7 días de retraso = 12-10
  const sinRetraso = pruebaSugerida([], [ec], ['2026-11-05'], diasDespues('2026-12-05', 0), 28);
  afirma(sinRetraso === null, 'a 2 días del esperado no debía sugerir prueba');
  const conRetraso = pruebaSugerida([], [ec], ['2026-11-05'], diasDespues('2026-12-10', 0), 28);
  afirma(conRetraso && conRetraso.desde === '2026-12-03', `debía sugerir prueba, es ${JSON.stringify(conRetraso)}`);
});

// 9. Resumen con 2 AE en 12 meses da notaAE
caso('resumen: 2 AE en 12 meses da notaAE', () => {
  const now = new Date(2026, 11, 20, 12);
  const rels = [rel(10, '2026-12-01', 'condon'), rel(11, '2026-11-10', 'ninguna'), rel(12, '2025-06-01', 'hormonal')];
  const ecs = [
    { id: 1, taken_at: new Date(2026, 10, 10, 12).toISOString(), kind: 'levonorgestrel', intimacy_id: null, vomited: false, taken_by: 'u1' },
    { id: 2, taken_at: new Date(2026, 8, 1, 12).toISOString(), kind: 'ulipristal', intimacy_id: null, vomited: false, taken_by: 'u1' }
  ];
  const r = resumen(rels, ecs, now);
  afirma(r.aeAnio === 2, `aeAnio esperado 2, es ${r.aeAnio}`);
  afirma(typeof r.notaAE === 'string' && r.notaAE.length > 0, 'notaAE debía existir');
  afirma(r.mes === 1, `mes esperado 1 (solo el 1 de diciembre), es ${r.mes}`);
  afirma(r.anio === 2, `anio esperado 2 (la de 2025 queda fuera), es ${r.anio}`);
  afirma(r.porProteccion.condon === 1 && r.porProteccion.ninguna === 1, 'reparto por protección incorrecto');
  afirma(Object.keys(r.porProteccion).length === Object.keys(PROTECCION).length, 'porProteccion debe tener todas las claves');
});

caso('resumen: 1 AE no da notaAE', () => {
  const now = new Date(2026, 11, 20, 12);
  const ecs = [{ id: 1, taken_at: new Date(2026, 10, 10, 12).toISOString(), kind: 'levonorgestrel', intimacy_id: null, vomited: false, taken_by: 'u1' }];
  const r = resumen([], ecs, now);
  afirma(r.notaAE === null, 'con 1 AE notaAE debía ser null');
});

// 10. Riesgo con fertileOn
caso('riesgo: usa fertileOn', () => {
  const rel1 = rel(20, '2026-12-14');
  const mapa = { '2026-12-14': 'fertil', '2026-12-15': 'quiza' };
  const fo = (d) => mapa[d] ?? null;
  afirma(riesgo(rel1, fo) === 'Fue en días fértiles estimados', 'fertil mal etiquetado');
  afirma(riesgo(rel('x', '2026-12-15'), fo) === 'Pudo ser en días fértiles', 'quiza mal etiquetado');
  afirma(riesgo(rel('y', '2026-12-01'), fo) === null, 'fuera de fértil debía ser null');
  afirma(riesgo(rel1, undefined) === null, 'sin fertileOn debía ser null');
});

// Contrato básico
caso('contrato: constantes y fuentes', () => {
  afirma(AE.levonorgestrel.horas === 72 && AE.ulipristal.horas === 120, 'horas de AE incorrectas');
  afirma(SIN_PROTECCION.has('ninguna') && SIN_PROTECCION.has('interrumpido') && SIN_PROTECCION.has('nose'), 'SIN_PROTECCION incompleto');
  afirma(Array.isArray(FUENTES) && FUENTES.length > 0 && FUENTES.every((f) => f.nombre && !f.url), 'FUENTES: solo el documento y sus guías, sin enlaces sin verificar');
  afirma(typeof AVISO === 'string' && AVISO.length > 0, 'AVISO vacío');
});

caso('despuesAE: vómito marca urgente', () => {
  const ec = { id: 1, taken_at: new Date().toISOString(), kind: 'levonorgestrel', vomited: true, taken_by: 'u1' };
  const d = despuesAE(ec, new Date());
  afirma(d.urgente === true, 'urgente debía ser true');
  afirma(d.puntos.some((p) => /farmacia|médica/.test(p)), 'debe remitir a farmacia o médica');
});

caso('despuesAE: sin vómito no es urgente', () => {
  const ec = { id: 1, taken_at: new Date().toISOString(), kind: 'levonorgestrel', vomited: false, taken_by: 'u1' };
  const d = despuesAE(ec, new Date());
  afirma(d.urgente === false, 'urgente debía ser false');
});

caso('ventana: relación de hoy anotada antes del mediodía', () => {
  const v = ventanas([rel(30, '2026-12-20')], [], new Date(2026, 11, 20, 9));
  afirma(v.length === 1 && v[0].levo.restan === 72 && v[0].uli.restan === 120, JSON.stringify(v));
  afirma(ventanas([rel(31, '2026-12-21')], [], new Date(2026, 11, 20, 9)).length === 0, 'un día futuro no abre ventana');
});

caso('notasVentana: avisa cuando pasaron las 72 h', () => {
  afirma(notasVentana(true).some((t) => /72 h/.test(t)) && !notasVentana(false).some((t) => /72 h/.test(t)), 'nota de 72 h');
});

caso('despuesAE: textos de ulipristal y condón', () => {
  const d = despuesAE({ kind: 'ulipristal', vomited: true }, new Date(), false);
  const t = d.puntos.join(' ');
  afirma(/5 días/.test(t) && /7 días/.test(t) && /hasta el siguiente periodo/.test(t), t);
  afirma(!/vomitaste/i.test(d.titulo + t), 'a la pareja no se le habla como si la hubiera tomado');
});

caso('pruebaSugerida: sin ciclo visible no afirma que el periodo falta', () => {
  const p = pruebaSugerida([rel(32, '2026-12-01')], [], [], diasDespues('2026-12-01', 22), null, false);
  afirma(p && !/anotado/.test(p.texto) && /Si el periodo no ha llegado/.test(p.texto), JSON.stringify(p));
});

caso('pruebaSugerida: no insiste con relaciones de hace meses', () => {
  afirma(pruebaSugerida([rel(33, '2026-01-01')], [], [], diasDespues('2026-01-01', 200)) === null);
});

// Tarjeta "Después de la pastilla" por ventana de días (día 0-10 completa; 11-35 corta; después nada).
// Documento de referencia: L1331-1333 (urgencias 3–5 semanas tras AE) y L748-749 (prueba si hay retraso >7 días o 3 semanas).
const ecHoy = { id: 50, taken_at: new Date(2026, 11, 1, 12).toISOString(), kind: 'levonorgestrel', vomited: false, taken_by: 'u1' };
caso('despuesAEPorDia: día 0 y 10 muestran la tarjeta completa', () => {
  const completa = despuesAE(ecHoy, new Date(), true);
  for (const d of [0, 10]) {
    const c = despuesAEPorDia(ecHoy, new Date(), true, d, false);
    afirma(c && c.puntos.length === completa.puntos.length && !c.corta, `día ${d}: debía ser completa, es ${JSON.stringify(c)}`);
  }
});
caso('despuesAEPorDia: día 11 a 35 muestran versión corta con urgencias', () => {
  for (const d of [11, 20, DIAS_AVISO]) {
    const c = despuesAEPorDia(ecHoy, new Date(), true, d, false);
    afirma(c && c.corta === true && c.puntos.length === 1, `día ${d}: debía ser corta de 1 punto, es ${JSON.stringify(c)}`);
    afirma(/urgencias/.test(c.puntos[0]) && /3 a 5 semanas/.test(c.puntos[0]), `día ${d}: falta el aviso de urgencias`);
  }
});
caso('despuesAEPorDia: versión corta agrega la prueba solo si aplica', () => {
  const c = despuesAEPorDia(ecHoy, new Date(), true, 15, true);
  afirma(c.puntos.length === 2 && /prueba de embarazo/.test(c.puntos[0]) && /urgencias/.test(c.puntos[1]), JSON.stringify(c.puntos));
  const sin = despuesAEPorDia(ecHoy, new Date(), true, 15, false);
  afirma(!sin.puntos.some(p => /prueba de embarazo/.test(p)), 'sin aplicar, no debe salir la prueba');
});
caso('despuesAEPorDia: día 36 o más, negativo o sin AE no muestra nada', () => {
  afirma(despuesAEPorDia(ecHoy, new Date(), true, DIAS_AVISO + 1, true) === null, 'día 36 debía ser null');
  afirma(despuesAEPorDia(ecHoy, new Date(), true, -1, true) === null, 'día negativo debía ser null');
  afirma(despuesAEPorDia(null, new Date(), true, 3, true) === null, 'sin AE debía ser null');
  afirma(despuesAEPorDia(ecHoy, new Date(), true, NaN, true) === null, 'días NaN debía ser null');
});

console.log(fallos === 0 ? '\nTodo ok.' : `\n${fallos} caso(s) fallaron.`);
process.exit(fallos === 0 ? 0 : 1);
