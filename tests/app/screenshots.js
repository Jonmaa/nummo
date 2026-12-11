// Material de apoyo para el juicio humano de la iteración 6 (no comprueba nada).
// Ejecuta: node tests/app/screenshots.js  -> tests/app/shots/*.png  (página completa, 390 x 844 y 1280 x 800; solo datos inventados)
const fs = require('fs');
const path = require('path');
const { launch, openFinance, ds } = require('../finance/lib');
const F = require('../finance/fixtures/finance-dataset');

const OUT = path.join(__dirname, 'shots');
const FIN = Object.assign(F.clone(F.FINANCE), { goals: [{ id: 'g1', name: 'Meta de ejemplo', year: 2026, target: 12000 }] });
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const TRADES = ds.trades.map((t) => (t.id === 1002 ? { ...t, image: PNG_1X1 } : t.id === 1001 ? { ...t, notes: 'Nota de prueba' } : { ...t }));
const M = { width: 390, height: 844 }, D = { width: 1280, height: 800 };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await launch();
  const written = [];
  const shot = async (name, area, tab, viewport) => {
    const p = area === 'trading'
      ? await openFinance(browser, { mainTab: 'trading', trades: TRADES, events: [ds.EV_PAST], now: '2026-10-08T12:00:00', viewport })
      : await openFinance(browser, { finance: FIN, mainTab: 'finance', trades: TRADES, now: F.FIN_NOW, viewport });
    if (area === 'trading') await p.evaluate((n) => switchTab(n), tab); else await p.click('#fin-btn-' + tab);
    await p.waitForTimeout(350);
    const f = path.join(OUT, name);
    await p.screenshot({ path: f, fullPage: true });
    written.push(f);
    await p.context().close();
  };
  await shot('journal-390.png', 'trading', 'journal', M);
  await shot('stats-390.png', 'trading', 'stats', M);
  await shot('calendar-390.png', 'trading', 'calendar', M);
  await shot('fin-patrimony-390.png', 'finance', 'patrimony', M);
  await shot('fin-evolution-390.png', 'finance', 'evolution', M);
  await shot('fin-investments-390.png', 'finance', 'investments', M);
  await shot('fin-goals-390.png', 'finance', 'goals', M);
  await shot('journal-1280.png', 'trading', 'journal', D);
  await shot('stats-1280.png', 'trading', 'stats', D);
  await browser.close();
  console.log('Capturas escritas:\n' + written.map((f) => ' - ' + path.relative(process.cwd(), f)).join('\n'));
})().catch((e) => { console.error(e); process.exit(2); });
