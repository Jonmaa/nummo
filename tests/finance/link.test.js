// Pruebas de la cuenta vinculada (IBKR): Finanzas → Trading. Sustituye a las de la Iteración 5 de la Fase 2,
// donde iba al revés (Trading → Finanzas) y había una casilla "Vincular con Trading".
// Ejecuta: node tests/finance/link.test.js
// Todas las peticiones a api.frankfurter.dev se interceptan (page.route): los tests NO salen a internet.
// "Hoy" = 2026-10-15 12:00; Trading = conjunto fijo de la Fase 1; solo datos inventados.
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, assert, finish } = lib;

const NOW = '2026-10-15T12:00:00';
const TODAY = '2026-10-15';
const CORS = { 'access-control-allow-origin': '*' };
// IBKR se detecta por su nombre (sin marca "linked"); el tipo de hoy ya está guardado salvo que se diga otra cosa
const FIN = (o = {}) => ({
  version: 1,
  accounts: [
    { id: 'bank', name: 'Banco Uno', group: 'liquidity', linked: false },
    { id: 'ibkr', name: 'IBKR', group: 'investments', linked: false },
    { id: 'gold', name: 'Oro físico', group: 'investments', linked: false }
  ],
  months: { '2026-09': { bank: 1000, ibkr: 4000, gold: 500 }, '2026-10': { bank: 1100, ibkr: 4100, gold: 500 } },
  historyTotals: {}, goals: [],
  fx: o.fx === undefined ? { rate: 0.9, date: TODAY, fetchedOn: TODAY, source: 'ecb' } : o.fx
});

const sleep = (p, ms = 100) => p.waitForTimeout(ms);
const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const i18nOf = (p, key, vars) => p.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);
const cellSel = (acc, m) => `tr.fin-account-row[data-account="${acc}"] td:nth-child(${m + 1})`;   // m = nº de mes (1-12)
const cap = (p) => p.evaluate(() => Math.round(currentCapital() * 100) / 100);
const nEvents = (p) => p.evaluate(() => capitalEvents.length);

function handle(route, st) {
  if (st.mode === 'ok') return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ date: TODAY, base: 'USD', quote: 'EUR', rate: st.rate }) });
  return route.abort();
}
async function open(browser, { finance = FIN(), fx = { mode: 'ok', rate: 0.8 }, answers = [] } = {}) {
  const reqs = [];
  const st = { ...fx };
  const p = await openFinance(browser, {
    finance, now: NOW,
    beforeLoad: async (page) => {
      page.on('request', (r) => { if (r.url().startsWith('https://api.frankfurter.dev')) reqs.push({ method: r.method(), body: r.postData() }); });
      await page.route('https://api.frankfurter.dev/**', (route) => handle(route, st));
    }
  });
  const rec = { alerts: [], prompts: [], confirms: [] };
  p.on('dialog', async (d) => {
    if (d.type() === 'prompt') { rec.prompts.push(d.message()); const a = answers.shift(); if (a === null || a === undefined) await d.dismiss(); else await d.accept(String(a)); }
    else { rec[d.type() === 'alert' ? 'alerts' : 'confirms'].push(d.message()); await d.accept(); }
  });
  p.__reqs = reqs; p.__dlg = rec;
  await sleep(p, 200);
  return p;
}
async function edit(p, acc, m, value) {
  await p.click(cellSel(acc, m));
  await p.fill(`${cellSel(acc, m)} input`, value);
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => !fxState.inFlight, null, { timeout: 15000 });
  await sleep(p, 250);
}

(async () => {
  const browser = await launch();
  const close = (p) => p.context().close();
  const noErrors = (p) => p.__errors.length === 0;

  // ── LINK-1: IBKR se detecta sola; sin casilla; la marca "linked" de datos antiguos sigue mandando ──
  {
    const fails = [];
    const p = await open(browser);
    if ((await p.evaluate(() => finLinkedAccount() && finLinkedAccount().id)) !== 'ibkr') fails.push('IBKR no detectada');
    const tagRows = await p.$$eval('#fin-table-body .fin-link-tag', (l) => l.map((t) => t.closest('tr').dataset.account));
    if (!sameJSON(tagRows, ['ibkr'])) fails.push(['etiqueta en la tabla', tagRows]);
    await p.click('#fin-manage-accounts'); await sleep(p, 150);
    const boxes = await p.$$eval('#fin-accounts-list input[type="checkbox"]', (l) => l.length);
    if (boxes !== 0) fails.push(['casillas en Gestionar cuentas', boxes]);
    const mgrTag = await p.$$eval('#fin-accounts-list .fin-link-tag', (l) => l.map((t) => t.closest('.fin-account-item').dataset.account));
    if (!sameJSON(mgrTag, ['ibkr'])) fails.push(['etiqueta en Gestionar cuentas', mgrTag]);
    if (p.__reqs.length !== 0) fails.push(['peticiones al abrir', p.__reqs.length]);
    if ((await nEvents(p)) !== 0) fails.push('evento de capital al abrir');
    await close(p);
    const legacy = FIN(); legacy.accounts[2].linked = true;   // datos antiguos: «Oro físico» marcada, pero existe IBKR
    const q = await open(browser, { finance: legacy });
    if ((await q.evaluate(() => finLinkedAccount().id)) !== 'ibkr') fails.push('IBKR no manda sobre la marca antigua');
    await close(q);
    const legacy2 = FIN(); legacy2.accounts[1].name = 'Bróker'; legacy2.accounts[2].linked = true;   // sin IBKR: la marca antigua sí cuenta
    const q2 = await open(browser, { finance: legacy2 });
    if ((await q2.evaluate(() => finLinkedAccount().id)) !== 'gold') fails.push('sin IBKR, la marca antigua no cuenta');
    await close(q2);
    const none = FIN(); none.accounts[1].name = 'Bróker';
    const r = await open(browser, { finance: none });
    if ((await r.evaluate(() => finLinkedAccount())) !== null) fails.push('vinculada sin IBKR');
    if (await r.$eval('#fin-fx-status', (e) => e.style.display !== 'none')) fails.push('línea de estado sin IBKR');
    await close(r);
    assert('LINK-1', fails.length === 0, fails);
  }

  // ── LINK-2: cambiar IBKR en el último mes actualiza el capital de Trading (EUR ÷ tipo = USD) ──
  {
    const p = await open(browser);
    await edit(p, 'ibkr', 10, '4500');
    const c = await cap(p);
    const ev = await p.evaluate(() => capitalEvents.map((e) => ({ date: e.date, capital: e.capital, rebase: e.rebase })));
    const status = await p.$eval('#fin-fx-status-text', (e) => e.textContent);
    const want = await i18nOf(p, 'fin_push_done', { name: 'IBKR', eur: '4.500,00 €', usd: '$' + (await p.evaluate(() => fmt(5000))), rate: '0,9000' });
    const fin = await p.evaluate(() => finance.months['2026-10'].ibkr);
    assert('LINK-2', c === 5000 && sameJSON(ev, [{ date: TODAY, capital: 5000, rebase: false }]) && status === want && fin === 4500
      && p.__reqs.length === 0 && noErrors(p), { c, ev, status, want, fin, reqs: p.__reqs.length });
    await close(p);
  }

  // ── LINK-3: meses anteriores, celdas vaciadas, sin cambios u otras cuentas NO tocan Trading ──
  {
    const fails = [];
    const p = await open(browser);
    const c0 = await cap(p);
    await edit(p, 'ibkr', 9, '9999');            // septiembre: mes anterior
    await edit(p, 'ibkr', 10, '4100');           // mismo valor
    await edit(p, 'gold', 10, '700');            // otra cuenta
    await edit(p, 'ibkr', 10, '');               // vaciar
    if ((await nEvents(p)) !== 0 || (await cap(p)) !== c0) fails.push(['Trading cambió', await nEvents(p), await cap(p), c0]);
    if (!noErrors(p)) fails.push(p.__errors);
    await close(p);
    assert('LINK-3', fails.length === 0, fails);
  }

  // ── LINK-4: sin tipo de hoy: se pide al BCE (GET, sin cuerpo) y se guarda ──
  {
    const stale = { rate: 0.95, date: '2026-10-01', fetchedOn: '2026-10-01', source: 'ecb' };
    const p = await open(browser, { finance: FIN({ fx: stale }), fx: { mode: 'ok', rate: 0.8 } });
    const before = p.__reqs.length;
    await edit(p, 'ibkr', 10, '4000');
    const fx = await p.evaluate(() => finance.fx);
    const c = await cap(p);
    assert('LINK-4', before === 0 && p.__reqs.length === 1 && p.__reqs[0].method === 'GET' && !p.__reqs[0].body
      && fx.rate === 0.8 && fx.fetchedOn === TODAY && fx.source === 'ecb' && c === 5000 && noErrors(p), { before, reqs: p.__reqs, fx, c });
    await close(p);
  }

  // ── LINK-5: servicio caído: se usa el último tipo conocido ──
  {
    const stale = { rate: 0.8, date: '2026-10-01', fetchedOn: '2026-10-01', source: 'ecb' };
    const p = await open(browser, { finance: FIN({ fx: stale }), fx: { mode: 'abort' } });
    await edit(p, 'ibkr', 10, '4400');
    const c = await cap(p);
    assert('LINK-5', c === 5500 && p.__dlg.prompts.length === 0, { c, dlg: p.__dlg });
    await close(p);
  }

  // ── LINK-6: sin ningún tipo y sin conexión: no se pide nada a mano; queda pendiente y «Reintentar» lo completa ──
  {
    const fails = [];
    const p = await open(browser, { finance: FIN({ fx: null }), fx: { mode: 'abort' } });
    const c0 = await cap(p);
    await edit(p, 'ibkr', 10, '4400');
    if ((await cap(p)) !== c0 || (await nEvents(p)) !== 0) fails.push('Trading cambió sin tipo');
    if (p.__dlg.prompts.length || p.__dlg.alerts.length) fails.push(['diálogos', p.__dlg]);
    const warn = await p.$eval('#fin-fx-status', (e) => e.classList.contains('fin-fx-status--warn'));
    const text = await p.$eval('#fin-fx-status-text', (e) => e.textContent);
    const retryVisible = await p.$eval('#fin-fx-retry', (e) => e.style.display !== 'none');
    if (!warn || !retryVisible || text !== await i18nOf(p, 'fin_push_no_rate', { name: 'IBKR' })) fails.push(['aviso', warn, retryVisible, text]);
    if (await p.$('#fin-fx-manual')) fails.push('sigue el botón de tipo manual');
    p.__fx = null;
    await p.unroute('https://api.frankfurter.dev/**');
    await p.route('https://api.frankfurter.dev/**', (route) => handle(route, { mode: 'ok', rate: 0.8 }));
    await p.click('#fin-fx-retry');
    await p.waitForFunction(() => !fxState.inFlight, null, { timeout: 15000 }); await sleep(p, 400);
    if ((await cap(p)) !== 5500 || (await nEvents(p)) !== 1) fails.push(['pendiente tras reintentar', await cap(p), await nEvents(p)]);
    await close(p);
    assert('LINK-6', fails.length === 0, fails);
  }

  // ── LINK-7: Trading ya no escribe en Finanzas (ni al cambiar el capital ni al abrir) ──
  {
    const p = await open(browser);
    const raw0 = await p.evaluate(() => localStorage.getItem('tradelog_finance'));
    await p.click('#main-btn-trading'); await sleep(p, 80);
    await p.evaluate(() => switchTab('stats'));
    await p.click('#stat-card-current-cap');
    await p.waitForFunction(() => document.getElementById('capitalUpdateModal').classList.contains('open'));
    await p.fill('#f-capital-update', '9000');
    await p.click('#btn-capital-update-save'); await sleep(p, 250);
    const raw1 = await p.evaluate(() => localStorage.getItem('tradelog_finance'));
    assert('LINK-7', raw0 === raw1 && (await cap(p)) === 9000 && p.__reqs.length === 0 && noErrors(p), { same: raw0 === raw1, reqs: p.__reqs.length });
    await close(p);
  }

  // ── LINK-8: «Empezar mes» copia también IBKR (ya no se calcula desde Trading) ──
  {
    const f = FIN(); delete f.months['2026-10'];
    const p = await open(browser, { finance: f });
    await p.click('#fin-start-month'); await sleep(p, 200);
    const oct = await p.evaluate(() => finance.months['2026-10']);
    assert('LINK-8', sameJSON(oct, { bank: 1000, ibkr: 4000, gold: 500 }) && (await nEvents(p)) === 0, { oct });
    await close(p);
  }

  // ── MONTH-1: «Eliminar <mes>» borra solo el último mes con desglose, con confirmación, sin tocar Trading ──
  {
    const fails = [];
    const p = await open(browser);
    const label = await p.$eval('#fin-delete-month', (e) => e.textContent.trim());
    if (label !== await i18nOf(p, 'fin_delete_month', { month: 'octubre' })) fails.push(['rótulo', label]);
    const c0 = await cap(p);
    await p.click('#fin-delete-month'); await sleep(p, 200);
    const months = await p.evaluate(() => Object.keys(finance.months));
    if (!sameJSON(months, ['2026-09'])) fails.push(['meses', months]);
    if (p.__dlg.confirms.length !== 1 || p.__dlg.confirms[0] !== await i18nOf(p, 'fin_delete_month_confirm', { month: 'octubre 2026' })) fails.push(['confirm', p.__dlg.confirms]);
    if ((await cap(p)) !== c0) fails.push('Trading cambió');
    const next = await p.$eval('#fin-delete-month', (e) => e.textContent.trim());
    if (next !== await i18nOf(p, 'fin_delete_month', { month: 'septiembre' })) fails.push(['siguiente', next]);
    await close(p);
    assert('MONTH-1', fails.length === 0, fails);
  }

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
