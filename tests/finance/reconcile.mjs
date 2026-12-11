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
if (want('evolution')) {
  for (const [key, v] of Object.entries(exp.evolution.months)) check(`evolution/${key}`, C.finPatrimony(fin, key), v);
  const series = C.finEvolutionSeries(fin);
  check('evolution/points', series.length, Object.keys(exp.evolution.months).length);
  for (const [year, e] of Object.entries(exp.evolution.years)) {
    const s = C.finYearSummary(fin, Number(year));
    check(`evolution/${year}/from-to`, s && (s.from === e.from && s.to === e.to ? 1 : 0), 1);
    check(`evolution/${year}/delta`, s && s.delta, e.delta);
    check(`evolution/${year}/pct`, s && s.pct, e.pct, 'pct');
  }
}
if (want('investments')) {
  for (const [key, e] of Object.entries(exp.investments)) {
    const d = C.finInvestmentShares(fin, key);
    check(`investments/${key}/total`, d.total, e.total);
    for (const [id, r] of Object.entries(e.rows)) {
      const row = d.rows.find(x => x.id === id);
      check(`investments/${key}/${id}/value`, row && row.value, r.value);
      check(`investments/${key}/${id}/pct`, row && row.pct, r.pct, 'pct');
    }
  }
}
if (want('goals')) {
  check('goals/count', fin.goals.length, exp.goals.length);
  exp.goals.forEach((e) => {
    const g = fin.goals.find(x => x.id === e.id);
    const p = g && C.finGoalProgress(fin, g);
    check(`goals/${e.id}/pct`, p && p.pct, e.pct, 'pct');
    check(`goals/${e.id}/missing`, p && p.missing, e.missing);
    check(`goals/${e.id}/year-target`, g && (g.year === e.year && Math.round(g.target * 100) === Math.round(e.target * 100) ? 1 : 0), 1);
  });
}

console.log(`\n=== ${pass} PASS, ${fail} FAIL ===`);
process.exit(fail > 0 ? 1 : 0);
