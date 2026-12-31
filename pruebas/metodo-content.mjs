// Pruebas de la lógica pura de metodo-content.js (sin dependencias).
// Uso: node pruebas/metodo-content.mjs   (imprime "TODO OK"; exit 1 si falla)
import { METODOS, activos, modoSugerido, resumenPareja, proteccionDe } from '../metodo-content.js';

let fallos = 0;
function caso(nombre, fn) {
  try { fn(); console.log(`ok   ${nombre}`); }
  catch (e) { fallos++; console.log(`FAIL ${nombre}: ${e.message}`); }
}
function afirma(cond, msg) { if (!cond) throw new Error(msg || 'aserción falsa'); }

const HOY = '2026-12-31';
const m = (method, extra = {}) => ({ method, since: '2026-01-01', until: null, visible: false, ...extra });

caso('activos: until = hoy o pasado ya no cuenta; until futuro sí', () => {
  const rows = [m('condon'), m('implante', { until: HOY }), m('parche', { until: '2026-12-01' }), m('anillo', { until: '2027-01-15' })];
  const a = activos(rows, HOY).map(r => r.method).sort();
  afirma(JSON.stringify(a) === JSON.stringify(['anillo', 'condon']), 'activos: ' + a.join(','));
});

caso('activos: since futuro todavía no está activo', () => {
  afirma(activos([m('condon', { since: '2027-02-01' })], HOY).length === 0, 'since futuro no debe contar');
});

caso('modoSugerido: implante activo -> hormonal', () => {
  afirma(modoSugerido([m('implante')], HOY) === 'hormonal', 'implante debe dar hormonal');
});

caso('modoSugerido: DIU de cobre -> normal', () => {
  afirma(modoSugerido([m('diu_cobre')], HOY) === 'normal', 'DIU de cobre debe dar normal');
});

caso('modoSugerido: implante terminado (until=hoy) -> normal', () => {
  afirma(modoSugerido([m('implante', { until: HOY })], HOY) === 'normal', 'terminado no debe contar');
});

caso('modoSugerido: sin filas -> normal', () => {
  afirma(modoSugerido([], HOY) === 'normal', 'vacío debe ser normal');
});

caso('resumenPareja: "Condón · DIU de cobre"', () => {
  const t = resumenPareja([m('condon'), m('diu_cobre')], HOY);
  afirma(t === 'Condón · DIU de cobre', 'resumen: ' + t);
});

caso('resumenPareja: sin métodos y "ninguno" no cuentan', () => {
  afirma(resumenPareja([], HOY) === 'Sin método anotado', 'vacío');
  afirma(resumenPareja([m('ninguno')], HOY) === 'Sin método anotado', 'ninguno');
});

caso('proteccionDe: condón gana; hormonal después; DIU al final; null si nada', () => {
  afirma(proteccionDe([m('implante'), m('condon')], HOY) === 'condon', 'condón primero');
  afirma(proteccionDe([m('implante')], HOY) === 'hormonal', 'hormonal');
  afirma(proteccionDe([m('diu_cobre')], HOY) === 'diu', 'diu');
  afirma(proteccionDe([m('diu_hormonal')], HOY) === 'diu', 'DIU hormonal cuenta como DIU');
  afirma(proteccionDe([m('vasectomia')], HOY) === null, 'null');
});

caso('cada clave de METODOS tiene nombre y modoCalendario válido', () => {
  const validos = new Set(['SUPRESION_HORMONAL', 'CICLO_FISIOLOGICO']);
  for (const [k, v] of Object.entries(METODOS)) {
    afirma(typeof v.nombre === 'string' && v.nombre.length > 0, k + ' sin nombre');
    afirma(validos.has(v.modoCalendario), k + ' modoCalendario inválido');
  }
});

caso('solo el condón protege de ITS', () => {
  for (const [k, v] of Object.entries(METODOS)) afirma(v.protegeITS === (k === 'condon'), k + ' protegeITS');
});

caso('cifras del documento: implante 0.05% perfecto; DIU de cobre 0.6%/0.8%', () => {
  afirma(METODOS.implante.fallaPerfecto === '0.05%', 'implante perfecto');
  afirma(METODOS.diu_cobre.fallaPerfecto === '0.6%' && METODOS.diu_cobre.fallaTipico === '0.8%', 'cobre');
});

console.log(fallos ? `${fallos} FALLO(S)` : 'TODO OK');
process.exit(fallos ? 1 : 0);
