// Fase 2, iteración 0 — la app es solo en español. Ejecuta: node tests/app/spanish.test.js
const fs = require('fs');
const path = require('path');
const { launch, openApp, assert, finish, APP_URL, watchDialogs, writeTempJSON, importFile, ROOT } = require('../capital-history/lib');
const ds = require('../capital-history/fixtures/dataset');

async function guard(id, fn) {
  try { await fn(); } catch (e) { assert(id, false, 'excepción: ' + (e && e.message || e)); }
}

(async () => {
  const browser = await launch();
  const open = (opts = {}) => openApp(browser, APP_URL(), { trades: ds.trades, initialCapital: ds.INITIAL_CAPITAL, ...opts });
  const tabTexts = (p) => p.evaluate(() => {
    const out = {};
    ['journal', 'stats', 'calendar'].forEach(t => { switchTab(t); out[t] = document.getElementById('tab-' + t).innerText; });
    out.date = document.getElementById('currentDate').innerText;
    out.htmlLang = document.documentElement.lang;
    return out;
  });

  // ── AC-UC14-1 ──
  await guard('AC-UC14-1', async () => {
    const p = await open();
    const info = await p.evaluate(() => ({
      toggle: !!document.getElementById('lang-toggle'), es: !!document.getElementById('lang-btn-es'), en: !!document.getElementById('lang-btn-en'),
      labels: [...document.querySelectorAll('.header button, .header label')].map(e => e.textContent.trim()).filter(t => t === 'EN' || t === 'ES')
    }));
    assert('AC-UC14-1', !info.toggle && !info.es && !info.en && info.labels.length === 0, info);
    await p.context().close();
  });

  // ── AC-UC14-2 ──
  await guard('AC-UC14-2', async () => {
    const pEs = await open({ lang: 'es' });
    const es = await tabTexts(pEs);
    const pEn = await open({ lang: 'en' });
    const en = await tabTexts(pEn);
    const dateRe = /^(lunes|martes|miércoles|jueves|viernes|sábado|domingo), \d{1,2} de [a-záéíóú]+$/i;
    const ok = es.journal === en.journal && es.stats === en.stats && es.calendar === en.calendar
      && dateRe.test(en.date) && dateRe.test(es.date) && en.htmlLang === 'es' && es.htmlLang === 'es'
      && pEn.__errors.length === 0 && pEs.__errors.length === 0;
    assert('AC-UC14-2', ok, { en: { date: en.date, htmlLang: en.htmlLang, errors: pEn.__errors }, same: [es.journal === en.journal, es.stats === en.stats, es.calendar === en.calendar] });
    await pEs.context().close(); await pEn.context().close();
  });

  // ── AC-UC14-3 (formatos; la regresión completa la dan las suites de la Fase 1) ──
  await guard('AC-UC14-3', async () => {
    const p = await open();
    const r = await p.evaluate(() => ({ a: fmt(1234.5), b: fmt(-5), c: formatDate('2026-10-08'), d: fmtPrice('1.08123'), e: fmt(12345.6) }));
    assert('AC-UC14-3', r.a === '1234,50' && r.b === '-5,00' && r.c === '08/10/26' && r.d === '1,08123' && r.e === '12.345,60', r);
    await p.context().close();
  });

  // ── AC-UC14-4 ──
  await guard('AC-UC14-4', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'journal.html'), 'utf8');
    const bad = [/I18N\.en\b/, /'en-US'/, /lang\s*===\s*'en'/, /applyLanguage\(\s*'/, /lang-btn/, /tradelog_lang/].filter(re => re.test(src)).map(String);
    const p = await open();
    const info = await p.evaluate(() => ({ keys: Object.keys(I18N), fn: typeof applyLanguage, len: applyLanguage.length }));
    assert('AC-UC14-4', bad.length === 0 && info.keys.length === 1 && info.keys[0] === 'es' && info.fn === 'function' && info.len === 0, { bad, info });
    await p.context().close();
  });

  // ── AC-UC14-5 ──
  await guard('AC-UC14-5', async () => {
    const problems = [];
    for (const initial of [null, 'en']) {
      const raw = { tradelog_trades: JSON.stringify(ds.trades), tradelog_initial_cap: String(ds.INITIAL_CAPITAL) };
      if (initial !== null) raw.tradelog_lang = initial;
      const p = await openApp(browser, APP_URL(), { rawStorage: raw });
      await p.evaluate(() => { switchTab('stats'); switchTab('calendar'); switchTab('journal'); configurarCapital(); closeCapitalModal(); abrirActualizarCapital(); closeCapitalUpdateModal(); });
      const [download] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { exportData(); })]);
      await download.path();
      const now = await p.evaluate(() => localStorage.getItem('tradelog_lang'));
      if (now !== initial) problems.push({ initial, now });
      await p.context().close();
    }
    assert('AC-UC14-5', problems.length === 0, problems);
  });

  // ── AC-UC14-6 ──
  await guard('AC-UC14-6', async () => {
    const mk = (id, setup) => ({ id, date: '2026-10-0' + (id - 2000), symbol: 'EURUSD', direction: 'LONG', setup, pnl: '10', entry: '', stop: '', exit: '', notes: '', closeDate: '2026-10-0' + (id - 2000), hasImage: false });
    const trades = [mk(2001, 'AVWAP Bounce'), mk(2002, 'ema pullback'), mk(2003, 'Momentum Breakout'), mk(2004, 'Rebote AVWAP'), mk(2005, 'Mi patrón')];
    const p = await open({ trades });
    const info = await p.evaluate(() => ({
      pills: [...document.querySelectorAll('#tradeTableBody .tag-pill')].map(e => e.textContent.trim()),
      sugg: [...document.querySelectorAll('#setup-list option')].map(o => o.value)
    }));
    // la tabla va de más reciente a más antigua: ids 2005..2001
    const expected = ['Mi patrón', 'Rebote AVWAP', 'Rotura Momentum', 'Pullback EMA', 'Rebote AVWAP'];
    const english = ['AVWAP Bounce', 'EMA Pullback', 'Momentum Breakout'];
    const okSugg = info.sugg.filter(v => english.includes(v)).length === 0 && info.sugg.filter(v => v === 'Rebote AVWAP').length === 1;
    await p.evaluate(() => openEditModal(2001));
    const edit = await p.evaluate(() => document.getElementById('f-setup').value);
    assert('AC-UC14-6', JSON.stringify(info.pills) === JSON.stringify(expected) && okSugg && edit === 'Rebote AVWAP', { info, edit });
    await p.context().close();
  });

  // ── NEG6 ──
  await guard('NEG6', async () => {
    const problems = [];
    // (1) copia de seguridad antigua con lang dentro del JSON
    {
      const p = await open({ trades: [] });
      const w = watchDialogs(p);
      const file = writeTempJSON({ app: 'Trading Diary', lang: 'en', initialCapital: 4000, trades: ds.trades.slice(0, 2) });
      await importFile(p, file);
      const n = await p.evaluate(() => trades.length);
      if (n !== 2 || p.__errors.length) problems.push({ n1: n, errors: p.__errors, dialogs: w.messages });
      await p.context().close();
    }
    // (2) valor de idioma inventado
    {
      const p = await open({ lang: 'xx' });
      const t = await tabTexts(p);
      if (p.__errors.length || t.htmlLang !== 'es' || !/Historial|Operaciones/.test(t.journal)) problems.push({ n2: p.__errors, htmlLang: t.htmlLang });
      await p.context().close();
    }
    // (3) ningún console.error al cargar
    {
      const p = await open();
      const ce = p.__consoleErrors.filter(m => !/Failed to load resource/.test(m));
      if (ce.length) problems.push({ n3: ce });
      await p.context().close();
    }
    assert('NEG6', problems.length === 0, problems);
  });

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
