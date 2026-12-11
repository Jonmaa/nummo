// Genera la foto de referencia de Trading de la versión congelada 8f58390. Ejecuta: node tests/capital-history/make-golden.js
const fs = require('fs');
const path = require('path');
const { launch, openApp, snapshot, BASELINE_URL } = require('./lib');
const ds = require('./fixtures/dataset');
(async () => {
  const browser = await launch();
  const p = await openApp(browser, BASELINE_URL, { trades: ds.trades, initialCapital: ds.INITIAL_CAPITAL });
  const s = await snapshot(p);
  if (p.__errors.length) throw new Error('pageerror en 8f58390: ' + p.__errors.join(' | '));
  fs.writeFileSync(path.join(__dirname, 'fixtures', 'golden-8f58390.json'), JSON.stringify(s, null, 1));
  await browser.close();
  console.log('golden OK');
})().catch((e) => { console.error(e); process.exit(2); });
