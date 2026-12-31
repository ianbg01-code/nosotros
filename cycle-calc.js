// Cálculo del ciclo: calendario (mediana + rango) y modo preciso (temperatura, LH, moco).
const DAY = 864e5;
const t = s => Date.UTC(+s.slice(0,4), +s.slice(5,7)-1, +s.slice(8,10));
export const addDays = (s, n) => new Date(t(s) + n*DAY).toISOString().slice(0,10);
export const between = (a, b) => Math.round((t(b)-t(a))/DAY);
const median = a => { const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
export const LUTEAL = 13;
// Retraso con pastilla de emergencia (CICLO_PERTURBADO_AE, documento de referencia 6.2 regla 3, ~L736-749):
// el levonorgestrel suele adelantar ~1 día y el ulipristal retrasa +1 a +2 días. Hasta 7 días de retraso se
// dice con calma y no es alerta; más de 7 días: prueba de embarazo (~L1368-1371: suspender alertas de retraso <7 días).
export const faseRetraso = (aeEnCiclo, late) => aeEnCiclo && late <= 7 ? 'pastilla' : 'tarde';
// days: [{start_date, end_date}], mode: 'normal' | 'hormonal' | 'paused'
// ec: días ('YYYY-MM-DD') con pastilla del día siguiente. El ciclo en que se tomó no entra al cálculo:
// la pastilla mueve la ovulación y el periodo, y ese ciclo no dice cómo es su ciclo natural.
export function predict(days, today, mode = 'normal', ec = []) {
  const d = days.filter(x => x.start_date <= today).sort((a,b) => a.start_date < b.start_date ? -1 : 1);
  if (!d.length) return null;
  const last = d[d.length-1], day = between(last.start_date, today) + 1;
  const conAE = d.slice(1).map((x,i) => ec.some(e => e >= d[i].start_date && e < x.start_date));
  const all = d.slice(1).map((x,i) => between(d[i].start_date, x.start_date)).filter((_, i) => !conAE[i]);
  const aeSkipped = conAE.filter(Boolean).length;
  // Un fin anterior al inicio (dato roto) no cuenta como duración.
  const lens = d.filter(x => x.end_date && x.end_date >= x.start_date).map(x => between(x.start_date, x.end_date)+1).slice(-6);
  const plen = Math.min(10, Math.max(2, lens.length ? Math.round(median(lens)) : 5));
  const bleeding = !last.end_date && day <= Math.max(plen+3, 8);
  // Cuándo debería terminar el periodo en curso: con 3 o más duraciones anotadas, entre la más corta y la más larga;
  // si no, su duración típica ±1 día (sin historial: 4 a 6 días, la media clínica de FIGO 2018). Siempre es un rango.
  const durLo = lens.length >= 3 ? Math.min(...lens) : Math.max(2, plen - 1), durHi = lens.length >= 3 ? Math.max(...lens) : plen + 1;
  const endLo = addDays(last.start_date, durLo - 1), endHi = addDays(last.start_date, durHi - 1);
  // FIGO 2018: más de 8 días seguidos de sangrado es prolongado.
  const prolonged = !last.end_date && day > 8 && day <= 15;
  const gaps = all.filter(g => g >= 18 && g <= 45).slice(-6), n = gaps.length;
  const long = all.slice(-6).filter(g => g > 45 && g <= 90).length;
  // Duración de cada periodo futuro estimado (mismo rango que endLo/endHi): cada uno puede terminar en cualquier día de ese rango.
  const aeEnCiclo = ec.some(e => e >= last.start_date);
  const base = { last, day, plen, bleeding, endLo, endHi, durLo, durHi, prolonged, aeSkipped, aeEnCiclo, n, gaps, long, skipped: all.slice(-6).filter(g => g < 18 || g > 45) };
  const lastLen = last.end_date && last.end_date >= last.start_date ? between(last.start_date, last.end_date)+1 : plen;
  const inPeriod = day <= lastLen || bleeding;
  const none = reason => ({ ...base, predictable:false, reason, phase: inPeriod ? 'menstrual' : 'sin_datos' });
  if (mode === 'paused') return none('paused');
  if (long >= 2) return none('long');
  if (day > 60) return none('stale');
  // Sin ningún ciclo completo no se asume un ciclo fijo de 28 días: se centra en 31 con ±7, que cubre
  // el rango normal de FIGO 2018 (24 a 38 días).
  const len = !n ? 31 : n < 3 ? Math.round((gaps.reduce((a,b)=>a+b,0) + 31) / (n+1)) : Math.round(median(gaps));
  const dev = gaps.map(g => Math.abs(g-len)).sort((a,b)=>b-a);
  const spread = n >= 5 ? dev[1] : n ? dev[0] : 0;
  const floor = [5,4,3][n] ?? 2;
  const r = !n ? 7 : Math.min(9, Math.max(floor, spread));
  const next = addDays(last.start_date, len), nextLo = addDays(next,-r), nextHi = addDays(next,r);
  const fertile = mode === 'normal';
  const ovu = fertile ? addDays(next, -LUTEAL) : null;
  const fertA = fertile ? addDays(ovu,-5) : null, fertB = ovu;
  const wideA = fertile ? addDays(fertA,-r) : null, wideB = fertile ? addDays(fertB,r) : null;
  const confidence = n >= 6 && r <= 2 ? 'alta' : n >= 3 && r <= 4 ? 'media' : 'baja';
  const irregular = n >= 3 && (Math.max(...gaps)-Math.min(...gaps) > 7 || gaps.some(g => g < 21 || g > 35));
  const late = Math.max(0, between(next, today));
  let phase;
  if (today > nextHi) phase = faseRetraso(aeEnCiclo, late);
  else if (inPeriod) phase = 'menstrual';
  else if (between(today, next) <= 5) phase = 'premenstrual';
  else if (fertile && today >= fertA && today <= fertB) phase = 'fertil';
  else if (fertile && today < fertA) phase = 'folicular';
  else if (fertile) phase = 'lutea';
  else phase = 'normal'; // modo hormonal: sin fases fértiles, pero sí hay fechas
  return { ...base, predictable:true, len, r, next, nextLo, nextHi, ovu, fertA, fertB, wideA, wideB, confidence, irregular, late, phase };
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const trimmed = a => { const s = [...a].sort((x, y) => y - x); return s.length >= 5 ? s[1] : s[0]; };

// Regla de temperatura tipo Sensiplan. logs: [{day, temp, temp_skip}] de un solo ciclo.
export function tempShift(logs, start) {
  const v = logs.filter(x => x.temp != null && !x.temp_skip).map(x => ({ day: x.day, t: Math.round(x.temp * 100) }))
    .sort((a, b) => a.day < b.day ? -1 : 1);
  for (let k = 6; k + 2 < v.length; k++) {
    const lows = v.slice(k - 6, k), w = v.slice(k, k + 4);
    if (between(start, w[0].day) + 1 < 8) continue;
    if (between(lows[0].day, lows[5].day) > 9 || between(lows[5].day, w[0].day) > 3) continue; // demasiados huecos
    const cover = Math.max(...lows.map(x => x.t)), up = x => x && x.t > cover, big = x => x && x.t - cover >= 20;
    let end = null, rule = null;
    if (!up(w[0])) continue;
    if (up(w[1]) && up(w[2])) {
      if (big(w[2])) { end = w[2]; rule = '3sobre6'; }
      else if (up(w[3])) { end = w[3]; rule = 'excepcion1'; }
    } else if ((up(w[1]) || up(w[2])) && big(w[3])) { end = w[3]; rule = 'excepcion2'; }
    if (end && between(w[0].day, end.day) <= 6)
      return { first: w[0].day, confirmedOn: end.day, cover: cover / 100, rule, ovu: addDays(w[0].day, -1) };
  }
  return null;
}
export function lhOvulation(logs) {
  const p = logs.filter(x => x.lh === 1).map(x => x.day).sort()[0];
  return p ? addDays(p, 1) : null; // 24–36 h después del primer positivo
}
// Día pico: último día de moco 4 seguido de 3 días anotados con menos de 4.
export function mucusPeak(logs) {
  const m = new Map(logs.filter(x => x.mucus != null).map(x => [x.day, x.mucus]));
  return [...m.keys()].sort().reverse().find(d => m.get(d) === 4 && [1, 2, 3].every(i => (m.get(addDays(d, i)) ?? 9) < 4)) || null;
}
export function ovulation(logs, start) {
  const t = tempShift(logs, start), lh = lhOvulation(logs);
  if (t) {
    if (lh && Math.abs(between(lh, t.ovu)) <= 2) return { ovu: lh, method: 'temp', confirmed: true, shift: t, lhAgrees: true };
    return { ovu: t.ovu, method: 'temp', confirmed: true, shift: t, conflict: !!lh };
  }
  if (lh) return { ovu: lh, method: 'lh', confirmed: false };
  const peak = mucusPeak(logs);
  return peak ? { ovu: peak, method: 'moco', confirmed: false } : null;
}
const inCycle = (logs, a, b) => logs.filter(x => x.day >= a && x.day < b);
const sorted = days => [...days].sort((a, b) => a.start_date < b.start_date ? -1 : 1);

// ec: igual que en predict(); un ciclo con pastilla de emergencia no enseña ni la lútea ni el error.
const hayAE = (ec, a, b) => ec.some(e => e >= a && e < b);
export function luteal(days, logs, ec = []) {
  const d = sorted(days), list = [];
  for (let i = 0; i + 1 < d.length; i++) {
    if (hayAE(ec, d[i].start_date, d[i + 1].start_date)) continue;
    const o = ovulation(inCycle(logs, d[i].start_date, d[i + 1].start_date), d[i].start_date);
    if (!o || o.method === 'moco') continue;
    const l = between(o.ovu, d[i + 1].start_date);
    if (l >= 8 && l <= 18) list.push(l);
  }
  const x = list.slice(-6), k = x.length;
  const len = !k ? LUTEAL : k < 3 ? Math.round((x.reduce((a, b) => a + b, 0) + LUTEAL) / (k + 1)) : Math.round(median(x));
  const r = k < 3 ? 3 : clamp(trimmed(x.map(v => Math.abs(v - len))), 2, 5);
  return { len, r, k };
}
// Errores de predicción: los guardados (método 'cal') y, si hay menos de 3, simulados con el historial.
export function errors(days, stored = [], ec = []) {
  const d = sorted(days), real = [], sim = [];
  for (let i = 1; i < d.length; i++) {
    const gap = between(d[i - 1].start_date, d[i].start_date);
    if (gap < 18 || gap > 45 || hayAE(ec, d[i - 1].start_date, d[i].start_date)) continue;
    const row = stored.find(p => p.method === 'cal' && p.cycle_start === d[i - 1].start_date);
    if (row) real.push({ err: between(row.next_date, d[i].start_date), hit: d[i].start_date >= row.lo && d[i].start_date <= row.hi });
    if (i >= 2) {
      const p = predict(d.slice(0, i), d[i - 1].start_date, 'normal', ec);
      if (p?.predictable) sim.push({ err: between(p.next, d[i].start_date), hit: d[i].start_date >= p.nextLo && d[i].start_date <= p.nextHi });
    }
  }
  const list = (real.length >= 3 ? real : sim).slice(-6);
  if (list.length < 3) return null;
  return { n: list.length, simulated: real.length < 3, mae: Math.round(list.reduce((a, e) => a + Math.abs(e.err), 0) / list.length * 10) / 10,
    hits: list.filter(e => e.hit).length, q: trimmed(list.map(e => Math.abs(e.err))) };
}
export function precise(days, logs, today, mode = 'normal', stored = [], ec = []) {
  const base = predict(days, today, mode, ec);
  if (!base || mode !== 'normal') return base && { ...base, method: 'cal' };
  const start = base.last.start_date, lut = luteal(days, logs, ec), acc = errors(days, stored, ec);
  const sig = ovulation(logs.filter(x => x.day >= start && x.day <= today), start);
  if (!sig && !base.predictable) return { ...base, method: 'cal', lut, acc };
  const r = sig ? lut.r + (sig.method === 'moco' ? 1 : 0) : acc ? clamp(acc.q, 2, 9) : base.r;
  const next = sig ? addDays(sig.ovu, lut.len) : base.next;
  const ovu = sig ? sig.ovu : addDays(next, -lut.len);
  const nextLo = addDays(next, -r), nextHi = addDays(next, r);
  const inPeriod = base.phase === 'menstrual', late = Math.max(0, between(next, today));
  const phase = today > nextHi ? faseRetraso(base.aeEnCiclo, late) : inPeriod ? 'menstrual' : between(today, next) <= 5 ? 'premenstrual'
    : sig && today > ovu ? 'lutea' : today >= addDays(ovu, -5) && today <= ovu ? 'fertil' : today < ovu ? 'folicular' : 'lutea';
  const confidence = sig?.confirmed ? (lut.k >= 3 && r <= 2 ? 'alta' : 'media')
    : sig ? 'media' : base.n >= 6 && r <= 2 ? 'alta' : base.n >= 3 && r <= 4 ? 'media' : 'baja';
  const highDays = sig?.shift ? between(sig.shift.first, today) + 1 : 0;
  return { ...base, predictable: true, method: sig?.method || 'cal', confirmed: !!sig?.confirmed, sig, lut, acc, r, next, nextLo, nextHi, ovu,
    fertA: addDays(ovu, -5), fertB: ovu, wideA: sig ? addDays(ovu, -5) : addDays(ovu, -5 - r), wideB: sig ? addDays(ovu, 1) : addDays(ovu, r),
    confidence, phase, late, askTest: highDays >= 18 && today > next };
}
