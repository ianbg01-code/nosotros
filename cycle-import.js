import { addDays, between } from "./cycle-calc.js";
const MES = { ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,set:9,oct:10,nov:11,dic:12, jan:1,apr:4,aug:8,dec:12 };
const M = '(ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?|jan|apr|aug|dec)';
export function ymd(y, m, d, today) {
  d = +d; m = +m;
  let yy = y == null || y === '' ? +today.slice(0,4) : +y;
  if (yy < 100) yy += 2000;
  const make = yr => { const x = new Date(Date.UTC(yr, m-1, d)); return x.getUTCMonth() === m-1 && x.getUTCDate() === d ? x.toISOString().slice(0,10) : null; };
  let s = make(yy);
  if ((y == null || y === '') && s && s > today) s = make(yy-1);
  return s && s >= '2000-01-01' && s <= today ? s : null;
}
const NUM = '(\\d{1,2})[/.\\-](\\d{1,2})[/.\\-](\\d{4}|\\d{2})';
const SEP = '\\s*(?:-|–|—|\\bal\\b|\\ba\\b|\\bhasta\\b)\\s*';
// Devuelve [[inicio, fin|null], ...]. En `rest` (opcional) se juntan los pedazos con números que no se entendieron.
export function parseText(text, today, rest) {
  let s = ' ' + text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'') + ' ';
  const out = [];
  const take = (re, fn) => { s = s.replace(new RegExp(re, 'g'), (...a) => { const r = fn(a); if (!r || !r[0]) return a[0]; out.push(r); return ' ; '; }); };
  const rng = (a, b) => [a, a && b && b >= a && between(a,b) <= 14 ? b : null];
  const mm = x => MES[x.slice(0,3)];
  take(`(?<!\\d)(\\d{4})-(\\d{2})-(\\d{2})(?:${SEP}(\\d{4})-(\\d{2})-(\\d{2}))?`, a => rng(ymd(a[1],a[2],a[3],today), a[4] ? ymd(a[4],a[5],a[6],today) : null));
  take(`(?<!\\d)${NUM}(?:${SEP}${NUM})?(?!\\d)`, a => rng(ymd(a[3],a[2],a[1],today), a[4] ? ymd(a[6],a[5],a[4],today) : null));
  take(`(?<!\\d)(\\d{1,2})\\s*(?:de\\s+)?${M}\\b\\.?${SEP}(\\d{1,2})\\s*(?:de\\s+)?${M}\\b\\.?(?:,?\\s*(?:de(?:l)?\\s+)?(\\d{4}))?`, a => { const b = ymd(a[5],mm(a[4]),a[3],today); if (!b) return null; let st = ymd(b.slice(0,4),mm(a[2]),a[1],today); if (!st || st > b) st = ymd(+b.slice(0,4)-1,mm(a[2]),a[1],today); return rng(st,b); });
  // "5, 6 y 7 de marzo": cada día de la lista cuenta
  s = s.replace(new RegExp(`(?<![\\d/.-])(?<!(?:\\bal|\\ba|\\bhasta|-|–|—)\\s*)((?:\\d{1,2}\\s*(?:,|\\by\\b|\\be\\b)\\s*)+\\d{1,2})\\s*(?:de\\s+)?${M}\\b\\.?(?:,?\\s*(?:de(?:l)?\\s+)?(\\d{4}))?`, 'g'), (all, list, mes, year) => {
    const found = list.split(/\D+/).map(d => ymd(year, mm(mes), d, today));
    if (found.some(x => !x)) return all;
    found.forEach(x => out.push([x, null]));
    return ' ; ';
  });
  take(`(?<![\\d/])(\\d{1,2})${SEP}(\\d{1,2})\\s*(?:de\\s+)?${M}\\b\\.?(?:,?\\s*(?:de(?:l)?\\s+)?(\\d{4}))?`, a => { const b = ymd(a[4],mm(a[3]),a[2],today); return b ? rng(ymd(b.slice(0,4),mm(a[3]),a[1],today), b) : null; });
  take(`(?<![\\d/])(\\d{1,2})\\s*(?:de\\s+)?${M}\\b\\.?(?:,?\\s*(?:de(?:l)?\\s+)?(\\d{4}))?`, a => [ymd(a[3],mm(a[2]),a[1],today), null]);
  take(`\\b${M}\\b\\.?\\s+(\\d{1,2})(?:${SEP}(\\d{1,2}))?(?!\\d)(?:,?\\s*(\\d{4}))?`, a => rng(ymd(a[4],mm(a[1]),a[2],today), a[3] ? ymd(a[4],mm(a[1]),a[3],today) : null));
  if (rest) for (const x of s.split(/[\n;]+|,(?!\d)/)) { const t = x.replace(/\s+/g, ' ').trim(); if (/\d/.test(t)) rest.push(t.slice(0, 40)); }
  return out;
}
// info (opcional): [{ day, title, doubt }] de eventos de calendario, para mostrar de dónde salió cada fecha.
export function group(ranges, existing = [], today, info = []) {
  const set = new Set();
  for (const [a,b] of ranges) { let d = a; for (let i = 0; i < 15 && d <= (b||a) && d <= today; i++) { set.add(d); d = addDays(d,1); } }
  const runs = [];
  for (const d of [...set].sort()) { const p = runs[runs.length-1]; if (p && between(p.end, d) <= 2 && between(p.start,d) <= 14) p.end = d; else runs.push({ start:d, end:d }); }
  let prev = null;
  return runs.map(p => {
    const row = { start_date: p.start, end_date: p.end > p.start ? p.end : null, flag: null };
    if (existing.some(x => Math.abs(between(x.start_date, p.start)) <= 5)) row.flag = 'ya';
    else if (between(p.start, p.end) + 1 > 10) row.flag = 'largo';
    else if ((prev && between(prev, p.start) < 15) || existing.some(x => Math.abs(between(x.start_date, p.start)) < 15)) row.flag = 'cerca';
    if (!row.flag || row.flag === 'ya') prev = p.start;
    const from = info.filter(x => x.day >= p.start && x.day <= p.end);
    if (from.length) {
      row.title = [...new Set(from.map(x => x.title))].slice(0, 2).join(', ');
      if (!row.flag && from.every(x => x.doubt)) row.flag = 'duda';
    }
    return row;
  });
}
export const WORDS = /(\bperiodo\b|\bperiod\b|\bregla\b|menstrua|menses|\bsangrado\b|me bajo\b|\bandres\b|🩸)/;
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
// Coincidencias claras; lo demás ("Comida con Andrés", "cambiar la regla") se muestra sin marcar.
const SURE = /🩸|menstrua|menses|\bsangrado\b|me bajo\b|^\W*(mi |el |la )?(periodo|period|regla)( (dia \d+|inicio|fin|starts?|ends?))?[^a-z0-9]*$/u;
export function parseICS(text, today, words = WORDS) {
  const out = [], info = []; let recurring = 0, total = 0;
  const body = text.replace(/\r?\n[ \t]/g, '').replace(/\r/g, '');
  for (const ev of body.split('BEGIN:VEVENT').slice(1)) {
    const prop = k => ev.match(new RegExp('^' + k + '(?:;[^:\\n]*)?:(.*)$', 'm'))?.[1].trim();
    const title = (prop('SUMMARY') || '').replace(/\\([,;\\])/g, '$1');
    if (!words.test(norm(title))) continue;
    total++;
    if (prop('RRULE')) { recurring++; continue; }
    const day = v => { const m = v?.match(/^(\d{4})(\d\d)(\d\d)(T(\d\d)(\d\d)(\d\d)Z)?/); if (!m) return null;
      if (m[4]) return new Intl.DateTimeFormat('en-CA').format(new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[5],+m[6],+m[7])));
      return `${m[1]}-${m[2]}-${m[3]}`; };
    const a = day(prop('DTSTART')); if (!a || a > today) continue;
    const rawEnd = prop('DTEND');
    let b = day(rawEnd);
    if (b && !rawEnd.includes('T')) b = addDays(b, -1); // día completo: DTEND es exclusivo
    out.push([a, b && b > a && between(a,b) <= 14 ? b : null]);
    info.push({ day: a, title: title.slice(0, 40), doubt: !SURE.test(norm(title)) });
  }
  return { ranges: out, total, recurring, info };
}
export function parseJSON(obj, today) {
  const day = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0,10) : null;
  const keep = r => { r = r.filter(x => x[0] && x[0] <= today); return r.length ? r : null; };
  if (Array.isArray(obj)) return keep(obj.filter(x => x && x.type === 'period' && x.value?.option !== 'none').map(x => [day(x.date), null])); // Clue
  const c = obj?.operationalData?.cycles; // Flo
  if (Array.isArray(c)) return keep(c.map(x => [day(x.period_start_date), day(x.period_end_date)]));
  return null;
}
export function scanHealth(chunk, days) {
  for (const m of chunk.matchAll(/<Record type="HKCategoryTypeIdentifierMenstrualFlow"[^>]*>/g)) {
    const d = m[0].match(/startDate="(\d{4}-\d\d-\d\d)/), v = m[0].match(/ value="([^"]*)"/);
    if (d && !/None$/.test(v?.[1] || '')) days.add(d[1]);
  }
}

// Lee export.zip de Apple Salud en el teléfono, por trozos. Devuelve un Set de fechas.
export async function healthFromZip(file) {
  const u8 = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  const tail = await u8(Math.max(0, file.size - 65557), file.size), tv = new DataView(tail.buffer);
  let e = tail.length - 22; while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Ese archivo no es un ZIP válido');
  const size = tv.getUint32(e + 12, true), off = tv.getUint32(e + 16, true);
  if (off === 0xffffffff) throw new Error('El archivo es demasiado grande');
  const dir = await u8(off, off + size), dv = new DataView(dir.buffer), list = [];
  for (let p = 0; p + 46 <= dir.length && dv.getUint32(p, true) === 0x02014b50;) {
    const n = dv.getUint16(p + 28, true), name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + n));
    list.push({ name, flags: dv.getUint16(p + 8, true), method: dv.getUint16(p + 10, true), csize: dv.getUint32(p + 20, true), usize: dv.getUint32(p + 24, true), at: dv.getUint32(p + 42, true) });
    p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  // el nombre cambia con el idioma del iPhone: el XML más grande que no sea el clínico (cda)
  const x = list.filter(f => /\.xml$/i.test(f.name) && !/cda/i.test(f.name)).sort((a, b) => b.usize - a.usize)[0];
  if (!x) throw new Error('No encontré los datos de Salud en ese ZIP');
  if (x.flags & 1) throw new Error('El ZIP tiene contraseña: descomprímelo primero');
  if (x.csize === 0xffffffff || x.usize === 0xffffffff) throw new Error('El archivo es demasiado grande');
  const h = new DataView((await u8(x.at, x.at + 30)).buffer);
  const start = x.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  let stream = file.slice(start, start + x.csize).stream();
  if (x.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  return healthFromStream(stream);
}
export async function healthFromStream(stream) {
  const days = new Set(), reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const text = rest + value, cut = text.lastIndexOf('>') + 1;
    scanHealth(text.slice(0, cut), days); rest = text.slice(cut);
  }
  return days;
}
