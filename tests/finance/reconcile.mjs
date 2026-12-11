// Uso (en el Mac): node tests/finance/reconcile.mjs [--section patrimony|evolution|investments|goals|all]
// Lee private/finanzas-import.json y private/finanzas-expected.json. NUNCA imprime importes.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadFinanceCalc } from './calc.mjs';

const arg = process.argv.indexOf('--section');
const section = arg > 0 ? process.argv[arg + 1] : 'all';
const C = loadFinanceCalc();
const imp = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'finanzas-import.json'), 'utf8'));
const exp = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'finanzas-expected.json'), 'utf8'));
const fin = C.finSanitize(imp.finance);
let pass = 0, fail = 0;
const cents = (n) => Math.round(n * 100);
const pct2 = (n) => Math.round(n * 100);          // % con 2 decimales, como en la hoja
function check(label, got, want, kind = 'money') {
  const ok = got !== null && got !== undefined && (kind === 'money' ? cents(got) === cents(want) : pct2(got) === pct2(want));
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
}
const want = (s) => section === 'all' || section === s;

if (want('patrimony')) {
  // Cuentas y meses: la importación no pierde nada
  check('patrimony/accounts-count', fin.accounts.length, exp.accountsCount, 'money');
  for (const [key, e] of Object.entries(exp.months)) {
    const t = C.finMonthTotals(fin, key);
    check(`patrimony/${key}/liquidity`, t && t.liquidity, e.liquidity);
    check(`patrimony/${key}/investments`, t && t.investments, e.investments);
    check(`patrimony/${key}/debt`, t && t.debt, e.debt);
    check(`patrimony/${key}/patrimony`, t && t.patrimony, e.patrimony);
    if (e.liquidityPct !== undefined) check(`patrimony/${key}/liquidity-pct`, C.finLiquidityPct(fin, key), e.liquidityPct, 'pct');
    if (e.incrementPct !== undefined) { const inc = C.finIncrement(fin, key); check(`patrimony/${key}/increment-pct`, inc && inc.pct, e.incrementPct, 'pct'); }
  }
  for (const [key, v] of Object.entries(exp.historyTotals)) check(`patrimony/${key}/history-total`, C.finPatrimony(fin, key), v);
}
// Las secciones evolution, investments y goals se añaden en las iteraciones 3 y 4.

console.log(`\n=== ${pass} PASS, ${fail} FAIL ===`);
process.exit(fail > 0 ? 1 : 0);
