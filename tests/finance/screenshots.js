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

  await browser.close();
  console.log('Capturas escritas:\n' + written.map((f) => ' - ' + path.relative(process.cwd(), f)).join('\n'));
})().catch((e) => { console.error(e); process.exit(2); });
