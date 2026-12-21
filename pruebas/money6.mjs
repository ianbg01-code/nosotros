import assert from 'assert';
import fs from 'fs';
const src = fs.readFileSync(new URL('../cuidado2.js', import.meta.url),'utf8');
const m = src.match(/export function parseMoney[\s\S]*?\n}\n/)[0].replace('export ','');
const parseMoney = new Function(m + '; return parseMoney;')();
const t = [['1500',1500],['1500.50',1500.5],['1500,50',1500.5],['$ 1,500.50',1500.5],['1,500',1500],['1.500,00',null],['1,5000',null],['abc',null],['0',null],['-5',null],['12.345',null],['1500,5',1500.5]];
for (const [i,o] of t) assert.strictEqual(parseMoney(i), o, i);
console.log('parseMoney OK', t.length);
