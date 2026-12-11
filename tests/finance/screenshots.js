// Material para el juicio humano de AC-UC07-13 (no comprueba nada).
// Ejecuta: node tests/finance/screenshots.js  -> tests/finance/shots/*.png   ("hoy" = 2026-04-15, 1280 x 900)
const fs = require('fs');
const path = require('path');
const { launch, openFinance } = require('./lib');
const F = require('./fixtures/finance-dataset');

const OUT = path.join(__dirname, 'shots');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  const written = [];
  const viewport = { width: 1280, height: 900 };
  const shot = async (p, name) => { const f = path.join(OUT, name); await p.waitForTimeout(300); await p.screenshot({ path: f }); written.push(f); await p.context().close(); };

  let p = await openFinance(browser, { finance: F.FINANCE, viewport });
  await shot(p, 'patrimony-es-1280.png');

  p = await openFinance(browser, { finance: F.FINANCE, viewport });
  await p.evaluate(() => toggleHideBalance());
  await shot(p, 'patrimony-hidden-1280.png');

  p = await openFinance(browser, { finance: F.FINANCE, viewport, mainTab: 'trading' });
  await p.evaluate(() => switchTab('stats'));
  await shot(p, 'trading-stats-1280.png');

  // Objetivos (AC-UC11-6): objetivos inventados sobre el conjunto de Finanzas
  const GOALS = [
    { id: 'g1', name: 'Corto plazo', year: 2026, target: 10000 },
    { id: 'g2', name: 'Medio plazo', year: 2027, target: 15900 },
    { id: 'g3', name: 'Conseguido', year: 2025, target: 5000 }
  ];
  const finGoals = Object.assign(F.clone(F.FINANCE), { goals: GOALS });
  p = await openFinance(browser, { finance: finGoals, viewport });
  await p.evaluate(() => switchFinanceTab('goals'));
  await shot(p, 'goals-es-1280.png');

  p = await openFinance(browser, { finance: finGoals, viewport });
  await p.evaluate(() => { toggleHideBalance(); switchFinanceTab('goals'); });
  await shot(p, 'goals-hidden-1280.png');

  // Cuenta vinculada con Trading (AC-UC12-10): datos inventados, "hoy" = 15/10/2026 y tipo de cambio simulado (no sale a internet)
  const finLink = {
    version: 1,
    accounts: [
      { id: 'bank', name: 'Banco Uno', group: 'liquidity', linked: false },
      { id: 'broker', name: 'Bróker', group: 'investments', linked: true },
      { id: 'gold', name: 'Oro físico', group: 'investments', linked: false }
    ],
    months: { '2026-08': { bank: 900, broker: 3800, gold: 500 }, '2026-09': { bank: 1000, broker: 4000, gold: 500 }, '2026-10': { bank: 1100, broker: 4100, gold: 500 } },
    historyTotals: {}, goals: [], fx: null
  };
  p = await openFinance(browser, {
    finance: finLink, viewport, now: '2026-10-15T12:00:00',
    beforeLoad: (page) => page.route('https://api.frankfurter.dev/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ date: '2026-10-15', base: 'USD', quote: 'EUR', rate: 0.9 }) }))
  });
  await p.waitForFunction(() => !fxState.inFlight);
  await shot(p, 'link-es-1280.png');

  await browser.close();
  console.log('Capturas escritas:\n' + written.map((f) => ' - ' + path.relative(process.cwd(), f)).join('\n'));
})().catch((e) => { console.error(e); process.exit(2); });
