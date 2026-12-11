// Carga el bloque FINANCE-CALC de journal.html en Node (sin navegador) y devuelve sus funciones.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function loadFinanceCalc(file = path.join(ROOT, 'journal.html')) {
  const html = fs.readFileSync(file, 'utf8');
  const a = html.indexOf('// ═══ FINANCE-CALC-START');
  const b = html.indexOf('// ═══ FINANCE-CALC-END');
  if (a < 0 || b < a) throw new Error('No encuentro el bloque FINANCE-CALC en journal.html');
  const block = html.slice(a, b);
  const names = [...block.matchAll(/function\s+((?:fin\w+)|parseMoneyInput)\s*\(/g)].map(m => m[1]);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${block}\n;globalThis.__calc = { ${names.join(', ')} };`, ctx);
  return ctx.__calc;
}
