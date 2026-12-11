// Librería de los tests de la Fase 2: reutiliza la de la Fase 1 y añade openFinance().
const path = require('path');
const base = require('../capital-history/lib');
const ds = require('../capital-history/fixtures/dataset');
const ACBD_URL = base.APP_URL(path.join(__dirname, 'fixtures', 'journal.acbd4c9.html'));

// Abre la app con Trading sembrado (conjunto fijo de la Fase 1) y, si se pasa, Finanzas.
//   finance (objeto -> JSON, o cadena tal cual), mainTab ('finance' por defecto; null = no guardar preferencia),
//   events (cambios de capital), extra (claves adicionales tal cual), url, now, viewport, timezoneId
async function openFinance(browser, opts = {}) {
  const { finance, mainTab = 'finance', trades = ds.trades, initialCapital = ds.INITIAL_CAPITAL, events,
          now = '2026-04-15T12:00:00', url, extra = {}, ...rest } = opts;
  const raw = { tradelog_trades: JSON.stringify(trades), tradelog_initial_cap: String(initialCapital) };
  if (events !== undefined) raw.tradelog_capital_events = JSON.stringify(events);
  if (finance !== undefined) raw.tradelog_finance = typeof finance === 'string' ? finance : JSON.stringify(finance);
  if (mainTab !== null) raw.tradelog_main_tab = mainTab;
  Object.assign(raw, extra);
  return base.openApp(browser, url || base.APP_URL(), { rawStorage: raw, now, ...rest });
}
module.exports = { ...base, ACBD_URL, openFinance, ds };
