// Casos del plan: si un cambio al cálculo rompe alguno, esto falla.
import assert from 'assert';
import { predict, precise, tempShift, addDays, faseRetraso } from '../cycle-calc.js';
const starts = (first, gaps) => { const a = [{ start_date: first }]; for (const g of gaps) a.push({ start_date: addDays(a.at(-1).start_date, g) }); return a; };
const c1 = predict(starts('2026-06-01', [29, 28, 31, 27, 30, 29]), '2026-12-01');
assert.deepEqual([c1.len, c1.r, c1.nextLo, c1.nextHi, c1.ovu, c1.confidence, c1.phase], [29, 2, '2026-12-19', '2026-12-23', '2026-12-08', 'alta', 'folicular']);
const c2 = predict([{ start_date: '2026-12-10' }], '2026-12-22');
// Sin ciclos completos: 31 ± 7 (FIGO 24–38), nunca un 28 fijo.
assert.deepEqual([c2.len, c2.r, c2.nextLo, c2.nextHi, c2.confidence, c2.phase], [31, 7, '2027-01-03', '2027-01-17', 'baja', 'folicular']);
// Fin estimado del periodo en curso (sin historial: 4 a 6 días) y ciclo con pastilla fuera del cálculo.
const c2b = predict([{ start_date: '2026-12-20' }], '2026-12-21');
assert.deepEqual([c2b.bleeding, c2b.endLo, c2b.endHi], [true, '2026-12-23', '2026-12-25']);
const c2c = predict(starts('2026-06-01', [28, 28, 40, 28]), '2026-10-10', 'normal', ['2026-08-05']);
assert.deepEqual([c2c.aeSkipped, c2c.gaps], [1, [28, 28, 28]]);
const c3d = starts('2026-05-01', [28, 29, 52, 28, 29, 28]), c3 = predict(c3d, addDays(c3d.at(-1).start_date, 19));
assert.deepEqual([c3.len, c3.r, c3.confidence, c3.phase, c3.skipped[0]], [28, 2, 'media', 'lutea', 52]);
const c4d = starts('2026-01-01', [50, 62, 31, 48]);
assert.equal(predict(c4d, addDays(c4d.at(-1).start_date, 19)).reason, 'long');
const c5d = starts('2026-08-01', [26, 33, 29, 34]), E = c5d.at(-1).start_date;
const c5 = predict(c5d, addDays(E, 33));
assert.deepEqual([c5.len, c5.r, c5.irregular, c5.phase], [31, 5, true, 'premenstrual']);
assert.equal(predict(c5d, addDays(E, 37)).phase, 'tarde');
// Temperatura: 6 bajas días 8–13, 3 altas → ovulación día 13.
const st = '2026-11-01', low = [36.40, 36.45, 36.38, 36.42, 36.44, 36.41];
const logs = (highs) => [...low, ...highs].map((t, i) => ({ day: addDays(st, 7 + i), temp: t }));
assert.equal(tempShift(logs([36.60, 36.65, 36.70]), st).ovu, '2026-11-13');
assert.equal(tempShift(logs([36.55, 36.58, 36.55, 36.50]), st).rule, 'excepcion1');
assert.equal(tempShift(low.map((t, i) => ({ day: addDays(st, 7 + i), temp: t })), st), null);
// LH positivo día 15 → ovulación día 16, próximo = ovu + 13.
const lh = precise([{ start_date: '2026-10-04' }, { start_date: st }], [{ day: '2026-11-15', lh: 1 }], '2026-11-20');
assert.deepEqual([lh.method, lh.ovu, lh.next], ['lh', '2026-11-16', '2026-11-29']);
// Retraso con pastilla de emergencia (documento de referencia 6.2 regla 3, ~L736-749; ~L1368-1371: no alertar retraso < 7 días).
// Ciclos de 28 días sin historial de duración: próximo = último + 28, rango ±2 → nextHi = último + 30.
const ae = starts('2026-11-01', [28, 28, 28]), aeLast = ae.at(-1).start_date;
const sinAE = predict(ae, addDays(aeLast, 33));
assert.deepEqual([sinAE.aeEnCiclo, sinAE.phase], [false, 'tarde']);
const conAE5 = predict(ae, addDays(aeLast, 33), 'normal', [addDays(aeLast, 3)]);
assert.deepEqual([conAE5.aeEnCiclo, conAE5.late, conAE5.phase], [true, 5, 'pastilla']);
const conAE10 = predict(ae, addDays(aeLast, 38), 'normal', [addDays(aeLast, 3)]);
assert.deepEqual([conAE10.late, conAE10.phase], [10, 'tarde']);
// Pastilla en un ciclo anterior no cuenta para el ciclo actual (ese ciclo ya quedó fuera del cálculo).
const viejaAE = predict(ae, addDays(aeLast, 33), 'normal', [addDays(aeLast, -10)]);
assert.deepEqual([viejaAE.aeEnCiclo, viejaAE.phase], [false, 'tarde']);
// precise() mantiene la misma regla (fase y aeEnCiclo) sin modo preciso.
const preAE = precise(ae, [], addDays(aeLast, 33), 'normal', [], [addDays(aeLast, 3)]);
assert.deepEqual([preAE.aeEnCiclo, preAE.phase], [true, 'pastilla']);
assert.equal(faseRetraso(true, 7), 'pastilla');
assert.equal(faseRetraso(true, 8), 'tarde');
assert.equal(faseRetraso(false, 2), 'tarde');
// Duraciones del periodo estimado (sin historial: plen 5 → 4 a 6 días), para marcar el rango de fin.
const dur = predict(starts('2026-06-01', [29, 28, 31, 27, 30, 29]), '2026-12-01');
assert.deepEqual([dur.durLo, dur.durHi], [4, 6]);
console.log('ciclo: todos los casos pasan');
