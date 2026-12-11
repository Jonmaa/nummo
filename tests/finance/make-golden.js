// Genera las fotos de referencia de Trading de la versión acbd4c9. Ejecuta: node tests/finance/make-golden.js
const fs = require('fs');
const path = require('path');
const { launch, openApp, snapshot, ACBD_URL, ds } = require('./lib');
(async () => {
  const browser = await launch();
  const cases = { none: undefined, events: [ds.EV_PAST, ds.EV_REBASE] };
  for (const [name, events] of Object.entries(cases)) {
    const p = await openApp(browser, ACBD_URL, { trades: ds.trades, initialCapital: ds.INITIAL_CAPITAL, events });
    const s = await snapshot(p);
    fs.writeFileSync(path.join(__dirname, 'fixtures', `golden-acbd4c9-${name}.json`), JSON.stringify(s, null, 1));
    if (p.__errors.length) throw new Error('pageerror en acbd4c9: ' + p.__errors.join(' | '));
    await p.context().close();
  }
  await browser.close();
  console.log('golden OK');
})().catch((e) => { console.error(e); process.exit(2); });
