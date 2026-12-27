import { precise, tempShift, ovulation, luteal } from '../cycle-calc.js';
import { addDays } from '../cycle-calc.js';
const S0 = '2026-11-01', D = n => addDays(S0, n - 1);
const temps = (first, arr, extra = {}) => arr.map((t, i) => ({ day: D(first + i), temp: t, ...(extra[first + i] || {}) })).filter(x => x.temp != null);
const low = [36.40, 36.45, 36.38, 36.42, 36.44, 36.41];
const days = [{ start_date: '2026-10-04' }, { start_date: S0 }];
const out = (n, o) => console.log(n, JSON.stringify(o));
out('P1', tempShift(temps(8, [...low, 36.60, 36.65, 36.70]), S0));
out('P2', tempShift(temps(8, [...low, 36.55, 36.58, 36.55, 36.50]), S0));
out('P3', tempShift(temps(8, [...low, 36.60, 36.44, 36.62, 36.68]), S0));
out('P4', tempShift(temps(8, [36.40, 36.45, 37.80, 36.38, 36.42, 36.44, 36.41, 36.60, 36.65, 36.70], { 10: { temp_skip: true } }), S0));
out('P4b-sin-marcar', tempShift(temps(8, [36.40, 36.45, 37.80, 36.38, 36.42, 36.44, 36.41, 36.60, 36.65, 36.70]), S0));
out('P5', tempShift(temps(8, [...low, 36.43, 36.40, 36.46, 36.42, 36.44]), S0));
const short = L => { const p = precise(days, L, D(18)); return { method: p.method, confirmed: p.confirmed, ovu: p.ovu, next: p.next, lo: p.nextLo, hi: p.nextHi, phase: p.phase, conf: p.confidence }; };
out('P6-LH', short([{ day: D(15), lh: 1 }]));
out('P7-acuerdo', short([...temps(8, [...low, 36.42, 36.65, 36.70, 36.72]), { day: D(13), lh: 1 }]));
out('P8-conflicto', short([...temps(8, [...low, 36.60, 36.65, 36.70]), { day: D(8), lh: 1 }]));
const tardia = temps(24, [...low, 36.60, 36.65, 36.70]); // ovulación tardía (día 29)
{ const p = precise(days, tardia, D(33)); const c = precise(days, [], D(33)); out('P9-tardia', { ovu: p.ovu, next: p.next, lo: p.nextLo, hi: p.nextHi, phase: p.phase, soloCalendario: { next: c.next, phase: c.phase } }); }
{ const starts = ['2026-07-01', '2026-07-28', '2026-08-25', '2026-09-22'], h = starts.map(s => ({ start_date: s }));
  const logs = [['2026-07-28', 11], ['2026-08-25', 11], ['2026-09-22', 12]].map(([nxt, l]) => ({ day: addDays(nxt, -l - 1), lh: 1 }));
  out('P10-lutea', luteal(h, logs));
  const p = precise(h, [...logs, { day: '2026-10-05', lh: 1 }], '2026-10-08'); out('P10-pred', { ovu: p.ovu, next: p.next, r: p.r }); }
{ const h = [0, 28, 56, 84, 116, 144, 172].map(n => ({ start_date: addDays('2026-03-01', n) })); const p = precise(h, [], addDays('2026-03-01', 180)); out('P11-calibra', { acc: p.acc, r: p.r, next: p.next }); }
out('P12-moco', ovulation([[10, 2], [11, 3], [12, 4], [13, 4], [14, 2], [15, 1], [16, 1]].map(([n, m]) => ({ day: D(n), mucus: m })), S0));
{ const p = precise(days, temps(8, [...low, ...Array(20).fill(36.75)]), D(33)); out('P13-prueba', { askTest: p.askTest, phase: p.phase, next: p.next }); }
