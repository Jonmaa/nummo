// Uso (en el Mac): node tests/finance/no-real-data.mjs
// Busca en los ficheros seguidos por git cualquier importe real del usuario (en sus formatos habituales).
// Imprime solo nombres de fichero, nunca importes.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { ROOT } from './calc.mjs';

const imp = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'finanzas-import.json'), 'utf8')).finance;
const amounts = new Set();
Object.values(imp.months || {}).forEach(m => Object.values(m).forEach(v => amounts.add(v)));
Object.values(imp.historyTotals || {}).forEach(v => amounts.add(v));
(imp.goals || []).forEach(g => amounts.add(g.target));
const variants = (n) => {
  const [i, d] = Math.abs(n).toFixed(2).split('.');
  const g = (sep) => i.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return [`${i}.${d}`, `${i},${d}`, `${g('.')},${d}`, `${g(',')}.${d}`];
};
// Los importes redondos (100, 500, 1000…) aparecen en cualquier dato inventado y no identifican nada: solo se buscan los demás.
const isRound = (n) => Number.isInteger(n) && n % 10 === 0;
const needles = [...amounts].filter(v => Math.abs(v) >= 100 && !isRound(v)).flatMap(variants);
// Volcados de datos inventados (coordenadas de gráficos) y la copia de una versión anterior de la app: no contienen cifras del usuario.
const SKIP = /(^|\/)(golden-[^/]*\.json|journal\.[0-9a-f]{7}\.html)$/;
const files = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
  .filter(f => !/\.(png|jpg|jpeg|gif|ico|pdf)$/i.test(f) && !SKIP.test(f));
const hits = new Set();
for (const f of files) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (needles.some(n => text.includes(n))) hits.add(f);
}
if (hits.size) { console.log('FAIL ficheros con posibles importes reales:'); [...hits].forEach(f => console.log('  ' + f)); process.exit(1); }
console.log(`NO REAL DATA OK (${needles.length} formatos comprobados en ${files.length} ficheros)`);
