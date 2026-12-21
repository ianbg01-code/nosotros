// Prueba de la pregunta del día: antes del corte la pregunta debe ser idéntica a la lógica vieja;
// desde el corte sale de la lista ampliada (original + nuevas).
// Correr: node pruebas/preguntas.mjs
import assert from 'assert';
import * as I from '../ideas.js';

const ORIGINAL_LEN = 120; // largo fijo de QUESTIONS: cambiarlo cambiaría la pregunta de las fechas pasadas

// Lógica vieja, copiada tal cual estaba en extras.js antes del cambio.
const oldDayIndex = s => Math.round((Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - Date.UTC(2020, 0, 1)) / 864e5);
const oldPick = (d, list) => list[(oldDayIndex(d) * 37) % list.length];

// Suma días a una fecha 'YYYY-MM-DD' (en UTC, sin zonas horarias).
const addDays = (s, n) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) + n * 864e5).toISOString().slice(0, 10);

const N = 365;
const before = Array.from({ length: N }, (_, i) => addDays(I.CUTOFF, -(i + 1))); // 365 fechas anteriores al corte
const after = Array.from({ length: N }, (_, i) => addDays(I.CUTOFF, i));         // 365 fechas desde el corte

// 1) Largo de la lista original y formato del corte.
assert.strictEqual(I.QUESTIONS.length, ORIGINAL_LEN, 'QUESTIONS cambió de largo');
assert.match(I.CUTOFF, /^\d{4}-\d{2}-\d{2}$/);
assert.strictEqual(I.CUTOFF, '2026-12-22');

// 2) Antes del corte: idéntica a la lógica vieja.
let same = 0;
for (const d of before) {
  assert.strictEqual(I.pickQuestion(d), oldPick(d, I.QUESTIONS), 'fecha pasada distinta: ' + d);
  same++;
}
assert.strictEqual(same, 365);

// 3) Desde el corte: sale de la lista ampliada, de forma determinista, y usa las nuevas.
const ampliada = [...I.QUESTIONS, ...I.QUESTIONS_NUEVAS];
const nuevasVistas = new Set();
for (const d of after) {
  const q = I.pickQuestion(d);
  assert.strictEqual(q, oldPick(d, ampliada), 'desde el corte no coincide: ' + d);
  assert.strictEqual(I.pickQuestion(d), q, 'no es determinista: ' + d);
  if (I.QUESTIONS_NUEVAS.includes(q)) nuevasVistas.add(q);
}
// 37 y 150 no comparten factores: en 365 días salen las 30 nuevas.
assert.strictEqual(nuevasVistas.size, I.QUESTIONS_NUEVAS.length, 'no salieron todas las nuevas');

// 4) Las nuevas: 30, sin repetir, sin repetir una original y con texto limpio.
assert.strictEqual(I.QUESTIONS_NUEVAS.length, 30);
assert.strictEqual(new Set(I.QUESTIONS_NUEVAS).size, 30, 'hay preguntas nuevas repetidas');
for (const q of I.QUESTIONS_NUEVAS) {
  assert.ok(!I.QUESTIONS.includes(q), 'ya existe en la lista original: ' + q);
  assert.ok(q.startsWith('¿') && q.endsWith('?'), 'sin signos de pregunta: ' + q);
  assert.strictEqual(q, q.trim());
}
// La lista original no debe tener textos repetidos.
assert.strictEqual(new Set(I.QUESTIONS).size, I.QUESTIONS.length, 'QUESTIONS tiene repetidas');

// 5) WHENS: entradas nuevas y sin repetir.
assert.strictEqual(new Set(I.WHENS).size, I.WHENS.length, 'WHENS tiene repetidas');
assert.ok(I.WHENS.length >= 16, 'WHENS debería tener 16 o más');

console.log('preguntas OK:', before.length, 'fechas previas idénticas;', after.length, 'desde el corte;', nuevasVistas.size, 'nuevas vistas;', I.WHENS.length, 'cuándo');
