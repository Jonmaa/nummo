// Pruebas de la Iteración 5 de la Fase 2: cuenta vinculada con Trading y tipo de cambio USD→EUR.
// Ejecuta: node tests/finance/link.test.js
// Todas las peticiones a api.frankfurter.dev se interceptan (page.route): los tests NO salen a internet.
// "Hoy" = 2026-10-15 12:00; Trading = conjunto fijo de la Fase 1 (capital actual 5340 $); solo datos inventados.
const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, snapshot, firstDiff, assert, finish, watchDialogs, writeTempJSON, importFile, ds } = lib;

const GOLD_EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-acbd4c9-events.json'), 'utf8'));
const TRADING3 = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events'];
const FX_URL = 'https://api.frankfurter.dev/v2/rate/usd/eur';
const NOW = '2026-10-15T12:00:00';
const LINK_FIN = {
  version: 1,
  accounts: [
    { id: 'bank',   name: 'Banco Uno',  group: 'liquidity',   linked: false },
    { id: 'broker', name: 'Bróker',     group: 'investments', linked: true  },
    { id: 'gold',   name: 'Oro físico', group: 'investments', linked: false }
  ],
  months: { '2026-09': { bank: 1000, broker: 4000, gold: 500 }, '2026-10': { bank: 1100, broker: 4100, gold: 500 } },
  historyTotals: {}, goals: [], fx: null
};
const unlinked = () => { const f = F.clone(LINK_FIN); f.accounts[1].linked = false; return f; };
const CORS = { 'access-control-allow-origin': '*' };

const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const i18nOf = (page, key, vars) => page.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);
const sleep = (page, ms = 100) => page.waitForTimeout(ms);
const raws = (page, keys) => Promise.all(keys.map((k) => lsRaw(page, k)));
const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const txt = (page, sel) => page.$eval(sel, (e) => e.innerText.trim());
const visible = (page, sel) => page.$eval(sel, (e) => e.offsetParent !== null).catch(() => false);
const brokerOct = (page) => page.evaluate(() => (finance.months['2026-10'] || {}).broker);
const fmtIn = (page, n) => page.evaluate((x) => fmt(x), n);
const cellSel = (acc, m) => `tr.fin-account-row[data-account="${acc}"] td:nth-child(${m + 1})`;   // m = nº de mes (1-12)

// Respuesta simulada del servicio según st.mode (st se puede cambiar durante el test)
function handle(route, st) {
  const ok = (body, status = 200, ct = 'application/json') => route.fulfill({ status, contentType: ct, headers: CORS, body });
  switch (st.mode) {
    case 'ok': return ok(JSON.stringify({ date: st.date || '2026-10-15', base: 'USD', quote: 'EUR', rate: st.rate === undefined ? 0.9 : st.rate }));
    case 'abort': return route.abort();
    case '500': return ok('oops', 500, 'text/plain');
    case 'nojson': return ok('no json', 200, 'text/plain');
    case 'range': return ok(JSON.stringify({ rate: 5 }));
    case 'pair': return ok(JSON.stringify({ base: 'EUR', quote: 'USD', rate: 1.1 }));
    case 'hang': return undefined;   // no responde nunca
    default: throw new Error('modo desconocido ' + st.mode);
  }
}

async function settle(p) { await p.waitForFunction(() => !fxState.inFlight, null, { timeout: 15000 }); await sleep(p, 120); }

// Abre la app con Finanzas (por defecto LINK_FIN) y el servicio simulado. page.__reqs = peticiones a frankfurter; page.__fx = estado simulado.
async function openLink(browser, { finance = LINK_FIN, fx = { mode: 'ok', rate: 0.9, date: '2026-10-15' }, now = NOW, mainTab = 'finance', events, wait = true } = {}) {
  const reqs = [];
  const st = { ...fx };
  const p = await openFinance(browser, {
    finance, now, mainTab, events,
    beforeLoad: async (page) => {
      page.on('request', (r) => { if (r.url().startsWith('https://api.frankfurter.dev')) reqs.push({ method: r.method(), url: r.url(), headers: r.headers(), body: r.postData() }); });
      await page.route('https://api.frankfurter.dev/**', (route) => handle(route, st));
    }
  });
  p.__reqs = reqs; p.__fx = st;
  if (wait) await settle(p);
  return p;
}

// Cambio de capital de Trading por el diálogo "Actualizar capital" (como lo haría el usuario)
async function updateCapital(p, v) {
  await p.click('#main-btn-trading'); await sleep(p, 80);
  await p.evaluate(() => switchTab('stats'));
  await p.click('#stat-card-current-cap');
  await p.waitForFunction(() => document.getElementById('capitalUpdateModal').classList.contains('open'));
  await p.fill('#f-capital-update', String(v));
  await p.click('#btn-capital-update-save');
  await sleep(p, 200);
}
async function showFinance(p) { await p.click('#main-btn-finance'); await sleep(p, 100); }
async function openManager(p) { await showFinance(p); await p.click('#fin-manage-accounts'); await sleep(p, 150); }
const linkBox = (id) => `#fin-accounts-list [data-account="${id}"] .fin-link-toggle input`;

// Responde a los prompt con los valores de la cola (null = Cancelar); registra alert y confirm
function answerDialogs(page, answers) {
  const rec = { alerts: [], prompts: [], confirms: [] };
  page.on('dialog', async (d) => {
    if (d.type() === 'prompt') { rec.prompts.push(d.message()); const a = answers.shift(); if (a === null || a === undefined) await d.dismiss(); else await d.accept(String(a)); }
    else if (d.type() === 'alert') { rec.alerts.push(d.message()); await d.accept(); }
    else { rec.confirms.push(d.message()); await d.accept(); }
  });
  return rec;
}

(async () => {
  const browser = await launch();
  const close = (p) => p.context().close();
  const noErrors = (p) => p.__errors.length === 0;
  const open = (o) => openLink(browser, o);

  // ───────────── AC-UC12-1 ─────────────
  {
    const fails = [];
    const p = await open({ finance: unlinked() });
    const dlg = watchDialogs(p, { accept: false });
    await openManager(p);
    const boxes = await p.$$eval('#fin-accounts-list .fin-link-toggle', (l) => l.map((x) => x.closest('.fin-account-item').dataset.account));
    if (!sameJSON(boxes, ['broker', 'gold'])) fails.push(['casillas', boxes]);
    const raw0 = await lsRaw(p, 'tradelog_finance');
    await p.click(linkBox('gold')); await sleep(p, 150);
    const want = await i18nOf(p, 'fin_link_confirm', { name: 'Oro físico', month: 'octubre' });
    if (!(dlg.messages.length === 1 && dlg.messages[0] === want)) fails.push(['confirm', dlg.messages]);
    if ((await lsRaw(p, 'tradelog_finance')) !== raw0 || (await p.$eval(linkBox('gold'), (c) => c.checked))) fails.push('Cancelar cambió algo');
    if (p.__reqs.length !== 0) fails.push(['petición tras cancelar', p.__reqs.length]);
    await close(p);

    const q = await open({ finance: unlinked() });
    watchDialogs(q, { accept: true });
    await openManager(q);
    await q.click(linkBox('gold')); await sleep(q, 300);
    let linkedIds = await q.evaluate(() => finance.accounts.filter((a) => a.linked).map((a) => a.id));
    if (!sameJSON(linkedIds, ['gold'])) fails.push(['vincular gold', linkedIds]);
    await q.click(linkBox('broker')); await sleep(q, 300);
    linkedIds = await q.evaluate(() => finance.accounts.filter((a) => a.linked).map((a) => a.id));
    if (!sameJSON(linkedIds, ['broker'])) fails.push(['solo una vinculada', linkedIds]);
    await q.click(linkBox('gold')); await sleep(q, 300);   // y al revés: la última elegida gana (no la primera de la lista)
    linkedIds = await q.evaluate(() => finance.accounts.filter((a) => a.linked).map((a) => a.id));
    if (!sameJSON(linkedIds, ['gold'])) fails.push(['la última elegida gana', linkedIds]);
    await q.click(linkBox('broker')); await sleep(q, 300);
    await q.selectOption('#fin-accounts-list [data-account="broker"] .fin-account-group', 'liquidity'); await sleep(q, 150);
    linkedIds = await q.evaluate(() => finance.accounts.filter((a) => a.linked).map((a) => a.id));
    if (linkedIds.length !== 0) fails.push(['pasar a Liquidez desvincula', linkedIds]);
    assert('AC-UC12-1', fails.length === 0 && noErrors(p) && noErrors(q), fails);
    await close(q);
  }

  // ───────────── AC-UC12-2 ─────────────
  {
    const fails = [];
    const p = await open({});
    const broker = await brokerOct(p);
    if (broker !== 4806) fails.push(['valor', broker]);
    const cell = await p.$eval(cellSel('broker', 10), (td) => ({ text: td.innerText.trim(), cls: td.className, onmousedown: td.getAttribute('onmousedown'), onclick: td.getAttribute('onclick'), title: td.title }));
    const hint = await i18nOf(p, 'fin_linked_hint', { usd: '$' + await fmtIn(p, 5340), rate: '0,9000' });
    if (!(cell.text === '🔗 4.806,00 €' && cell.cls.includes('fin-cell--linked') && !cell.cls.includes('fin-cell--editable') && !cell.onmousedown && !cell.onclick && cell.title === hint)) fails.push(['celda', cell, hint]);
    const status = await txt(p, '#fin-fx-status-text');
    if (status !== '🔗 Bróker = $5340,00 × 0,9000 (tipo BCE del 15/10/26)') fails.push(['línea de estado', status]);
    const pat = await txt(p, `tr.fin-patrimony-row td:nth-child(11)`);
    if (pat !== '6.406,00 €') fails.push(['patrimonio de octubre', pat]);
    const fx = await p.evaluate(() => finance.fx);
    if (!sameJSON(fx, { rate: 0.9, date: '2026-10-15', fetchedOn: '2026-10-15', source: 'ecb' })) fails.push(['fx guardado', fx]);
    await close(p);
    // un tipo con muchos decimales: el valor se redondea a céntimos (5340 × 0,9123 = 4871,682 → 4871,68)
    const q = await open({ fx: { mode: 'ok', rate: 0.9123, date: '2026-10-15' } });
    const r = await brokerOct(q);
    if (r !== 4871.68) fails.push(['redondeo a céntimos', r]);
    if (!(await txt(q, '#fin-fx-status-text')).includes('0,9123')) fails.push(['tipo con 4 decimales', await txt(q, '#fin-fx-status-text')]);
    // sin cambios en Trading, repintar no reescribe Finanzas (el valor ya está al día)
    await q.evaluate(() => { window.__finWrites = 0; const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'tradelog_finance') window.__finWrites++; return orig.call(this, k, v); }; });
    await q.evaluate(() => { refreshApp(); refreshApp(); }); await sleep(q, 150);
    const writes = await q.evaluate(() => window.__finWrites);
    if (writes !== 0) fails.push(['reescrituras de Finanzas sin cambios', writes]);
    assert('AC-UC12-2', fails.length === 0 && noErrors(p) && noErrors(q), fails);
    await close(q);
  }

  // ───────────── AC-UC12-3 ─────────────
  {
    const fails = [];
    const p = await open({});
    watchDialogs(p, { accept: true });
    const sep0 = await p.evaluate(() => finance.months['2026-09'].broker);
    // (i) cambio de capital a 6000 $
    await updateCapital(p, 6000);
    let v = await brokerOct(p); if (v !== 5400) fails.push(['(i) 6000 $', v]);
    // (ii) borrar ese cambio de capital
    await p.evaluate(() => deleteCapitalEvent(capitalEvents[capitalEvents.length - 1].id)); await sleep(p, 200);
    v = await brokerOct(p); if (v !== 4806) fails.push(['(ii) borrar el cambio', v]);
    // (iii) borrar un trade de +80 $ con su botón de la tabla
    await p.click('#main-btn-trading'); await sleep(p, 80);
    await p.evaluate(() => switchTab('journal'));
    await p.click('button[onclick="deleteTrade(1006)"]'); await sleep(p, 250);
    v = await brokerOct(p); if (v !== 4734) fails.push(['(iii) borrar un trade de +80', v]);
    // (iv) importar un backup solo de Trading con otro capital inicial (6000: capital actual 6000 + 340 - 80 = 6260)
    await importFile(p, writeTempJSON({ app: 'Trading Diary', exportedAt: new Date().toISOString(), initialCapital: 6000, capitalEvents: [], trades: ds.trades }));
    await sleep(p, 200);
    v = await brokerOct(p); if (v !== Math.round(6340 * 0.9 * 100) / 100) fails.push(['(iv) importar', v]);
    const sep1 = await p.evaluate(() => finance.months['2026-09'].broker);
    if (sep0 !== 4000 || sep1 !== 4000) fails.push(['septiembre cambió', sep0, sep1]);
    // (v) recargar con otro capital guardado
    await p.evaluate(() => localStorage.setItem('tradelog_initial_cap', '5100'));
    await p.reload(); await p.waitForFunction(() => document.getElementById('tradeTableBody') && document.getElementById('tradeTableBody').children.length > 0);
    await settle(p);
    v = await brokerOct(p); if (v !== Math.round((5100 + 340) * 0.9 * 100) / 100) fails.push(['(v) recargar', v]);
    if ((await p.evaluate(() => finance.months['2026-09'].broker)) !== 4000) fails.push('septiembre cambió tras recargar');
    assert('AC-UC12-3', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC12-4 ─────────────
  {
    const fails = [];
    const p = await open({});
    watchDialogs(p, { accept: true });
    if (p.__reqs.length !== 1) fails.push(['peticiones al abrir', p.__reqs.length]);
    else {
      const r = p.__reqs[0];
      if (!(r.method === 'GET' && r.url === FX_URL && !('cookie' in r.headers) && !('referer' in r.headers) && !r.body)) fails.push(['petición', r]);
    }
    for (const v of [6000, 6100, 6200]) await updateCapital(p, v);
    if (p.__reqs.length !== 1) fails.push(['tras 3 cambios de Trading', p.__reqs.length]);
    await p.reload(); await p.waitForFunction(() => document.getElementById('tradeTableBody') && document.getElementById('tradeTableBody').children.length > 0);
    await settle(p);
    if (p.__reqs.length !== 1) fails.push(['tras recargar', p.__reqs.length]);
    await p.clock.setSystemTime(new Date('2026-10-16T12:00:00'));
    await p.reload(); await p.waitForFunction(() => document.getElementById('tradeTableBody') && document.getElementById('tradeTableBody').children.length > 0);
    await settle(p);
    const today = await p.evaluate(() => toDateStr(new Date()));
    if (!(p.__reqs.length === 2 && today >= '2026-10-16')) fails.push(['al día siguiente', p.__reqs.length, today]);
    const src = await p.evaluate(() => fetchUsdEurRate.toString());
    if (!(src.includes("credentials: 'omit'") && src.includes("referrerPolicy: 'no-referrer'") && src.includes("method: 'GET'") && !/body|headers/.test(src))) fails.push('el código de fetchUsdEurRate no cumple');
    assert('AC-UC12-4', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC12-5 ─────────────
  {
    const fails = [];
    const p = await open({});
    watchDialogs(p, { accept: true });
    await updateCapital(p, 6000); await showFinance(p);
    const sep = await p.evaluate(() => finance.months['2026-09'].broker);
    if (sep !== 4000) fails.push(['septiembre tras cambios', sep]);
    const cls = await p.$eval(cellSel('broker', 9), (td) => td.className);
    if (!cls.includes('fin-cell--editable') || cls.includes('fin-cell--linked')) fails.push(['septiembre editable', cls]);
    await p.click(cellSel('broker', 9)); await p.fill(`${cellSel('broker', 9)} input.fin-cell-input`, '4.050,00'); await p.press(`${cellSel('broker', 9)} input.fin-cell-input`, 'Enter'); await sleep(p);
    if ((await p.evaluate(() => finance.months['2026-09'].broker)) !== 4050) fails.push('no se guardó la corrección de septiembre');
    await close(p);

    // al empezar noviembre, octubre queda como estaba y no vuelve a cambiar
    const q = await open({ now: '2026-11-02T12:00:00', fx: { mode: 'ok', rate: 0.95, date: '2026-11-02' } });
    watchDialogs(q, { accept: true });
    const octBefore = await q.evaluate(() => finance.months['2026-10'].broker);
    await q.click('#fin-start-month'); await sleep(q, 300); await settle(q);
    await updateCapital(q, 7000);
    const octAfter = await q.evaluate(() => finance.months['2026-10'].broker);
    if (!(octBefore === 4100 && octAfter === 4100)) fails.push(['octubre', octBefore, octAfter]);
    assert('AC-UC12-5', fails.length === 0 && noErrors(p) && noErrors(q), fails);
    await close(q);
  }

  // ───────────── AC-UC12-6 ─────────────
  {
    const fails = [];
    const modes = ['abort', '500', 'nojson', 'range', 'pair', 'hang'];
    for (const mode of modes) {
      const p = await open({ fx: { mode }, wait: mode !== 'hang' });
      watchDialogs(p, { accept: true });
      if (mode === 'hang') { await p.clock.fastForward(9000); await settle(p); }
      const none = await i18nOf(p, 'fin_fx_none');
      const status = await txt(p, '#fin-fx-status-text');
      const warn = await p.$eval('#fin-fx-status', (e) => e.classList.contains('fin-fx-status--warn'));
      if (status !== none || !warn || !(await visible(p, '#fin-fx-retry')) || !(await visible(p, '#fin-fx-manual'))) fails.push([mode, 'sin tipo', status, warn]);
      if ((await brokerOct(p)) !== 4100) fails.push([mode, 'el valor cambió', await brokerOct(p)]);
      if (p.__reqs.length !== 1) fails.push([mode, 'peticiones', p.__reqs.length]);
      // Trading sigue funcionando: guardar un cambio de capital termina y se ve en "Capital Actual"
      await updateCapital(p, 6000);
      const cap = await txt(p, '#stat-current-cap');
      if (!cap.includes('6000')) fails.push([mode, 'Capital Actual', cap]);
      if (p.__reqs.length !== 1) fails.push([mode, 'segunda petición antes de 10 min', p.__reqs.length]);
      if (mode === 'abort') {
        await p.clock.fastForward(11 * 60 * 1000);
        await updateCapital(p, 6100);
        if (p.__reqs.length !== 2) fails.push([mode, 'tras 11 minutos', p.__reqs.length]);
        await settle(p); await showFinance(p);
        await p.click('#fin-fx-retry'); await sleep(p, 200); await settle(p);
        if (p.__reqs.length !== 3) fails.push([mode, 'Reintentar', p.__reqs.length]);
      }
      if (!noErrors(p)) fails.push([mode, 'pageerror', p.__errors]);
      await close(p);

      // con un tipo anterior: se usa y se avisa
      const prev = F.clone(LINK_FIN); prev.fx = { rate: 0.8, date: '2026-10-10', fetchedOn: '2026-10-10', source: 'ecb' };
      const q = await open({ finance: prev, fx: { mode }, wait: mode !== 'hang' });
      if (mode === 'hang') { await q.clock.fastForward(9000); await settle(q); }
      const st2 = await txt(q, '#fin-fx-status-text');
      const stale = await i18nOf(q, 'fin_fx_stale', { date: '10/10/26' });
      if (!((await brokerOct(q)) === 4272 && st2.includes(stale) && st2.includes('0,8000'))) fails.push([mode, 'con tipo anterior', await brokerOct(q), st2]);
      if (!noErrors(q)) fails.push([mode, 'pageerror 2', q.__errors]);
      await close(q);
    }
    assert('AC-UC12-6', fails.length === 0, fails);
  }

  // ───────────── AC-UC12-7 ─────────────
  {
    const fails = [];
    const answers = ['0,92'];
    const p = await open({ fx: { mode: 'abort' } });
    const rec = answerDialogs(p, answers);
    await p.click('#fin-fx-manual'); await sleep(p, 250);
    let fx = await p.evaluate(() => finance.fx);
    if (!sameJSON(fx, { rate: 0.92, date: '2026-10-15', fetchedOn: '2026-10-15', source: 'manual' })) fails.push(['manual 0,92', fx]);
    if ((await brokerOct(p)) !== 4912.8) fails.push(['valor con 0,92', await brokerOct(p)]);
    const st = await txt(p, '#fin-fx-status-text');
    if (!st.includes('tipo manual del 15/10/26')) fails.push(['línea', st]);
    // con tipo manual de hoy, un cambio de Trading no hace ninguna petición
    const n0 = p.__reqs.length;
    await updateCapital(p, 6000);
    if (p.__reqs.length !== n0) fails.push(['petición con tipo manual de hoy', n0, p.__reqs.length]);
    if ((await brokerOct(p)) !== Math.round(6000 * 0.92 * 100) / 100) fails.push(['recalcula con el tipo manual', await brokerOct(p)]);
    // 0.92 con punto
    await showFinance(p);
    answers.push('0.93'); await p.click('#fin-fx-manual'); await sleep(p, 250);
    fx = await p.evaluate(() => finance.fx);
    if (fx.rate !== 0.93 || fx.source !== 'manual') fails.push(['manual 0.93', fx]);
    // no válidos y cancelar: nada cambia
    for (const bad of ['abc', '3', '0,4', '1,2,3', '']) {
      const before = await lsRaw(p, 'tradelog_finance');
      const alerts0 = rec.alerts.length;
      answers.push(bad); await p.click('#fin-fx-manual'); await sleep(p, 200);
      const want = await i18nOf(p, 'fin_fx_invalid');
      if (!(rec.alerts.length === alerts0 + 1 && rec.alerts[rec.alerts.length - 1] === want && (await lsRaw(p, 'tradelog_finance')) === before)) fails.push(['no válido', bad, rec.alerts.slice(alerts0)]);
    }
    const before = await lsRaw(p, 'tradelog_finance');
    answers.push(null); await p.click('#fin-fx-manual'); await sleep(p, 200);
    if ((await lsRaw(p, 'tradelog_finance')) !== before) fails.push('Cancelar cambió algo');
    assert('AC-UC12-7', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC12-8 ─────────────
  {
    const fails = [];
    for (const [label, fin] of [['sin vinculadas', F.FINANCE], ['LINK_FIN desvinculada', unlinked()]]) {
      const p = await open({ finance: fin });
      watchDialogs(p, { accept: true });
      // editar una celda
      const cell = fin === F.FINANCE ? 'td[data-account="bank"][data-month="2026-03"]' : 'td[data-account="bank"][data-month="2026-10"]';
      await p.click(cell); await p.fill(`${cell} input.fin-cell-input`, '999'); await p.press(`${cell} input.fin-cell-input`, 'Enter'); await sleep(p);
      if (await visible(p, '#fin-start-month')) { await p.click('#fin-start-month'); await sleep(p, 250); }
      await updateCapital(p, 6000);
      await showFinance(p);
      for (const t of ['evolution', 'investments', 'goals', 'patrimony']) { await p.evaluate((x) => switchFinanceTab(x), t); await sleep(p, 60); }
      await p.click('#main-btn-trading'); await sleep(p, 80); await showFinance(p);
      if (p.__reqs.length !== 0) fails.push([label, 'peticiones', p.__reqs.length]);
      if (await visible(p, '#fin-fx-status')) fails.push([label, 'línea de estado visible']);
      if (!noErrors(p)) fails.push([label, p.__errors]);
      await close(p);
    }
    // vinculada pero el mes en curso sin empezar (sin 2026-10)
    const noOct = F.clone(LINK_FIN); delete noOct.months['2026-10'];
    const q = await open({ finance: noOct });
    const ans = []; answerDialogs(q, ans);
    await updateCapital(q, 6000); await showFinance(q);
    const want = await i18nOf(q, 'fin_fx_waiting_month', { name: 'Bróker', month: 'octubre' });
    if (q.__reqs.length !== 0) fails.push(['mes sin empezar', 'peticiones', q.__reqs.length]);
    if ((await txt(q, '#fin-fx-status-text')) !== want) fails.push(['línea de espera', await txt(q, '#fin-fx-status-text')]);
    if (await q.evaluate(() => 'broker' in (finance.months['2026-10'] || {}))) fails.push('creó el mes en curso');
    // tipo manual con el mes sin empezar: se guarda el tipo, pero no se escribe nada en el mes ni hay errores
    ans.push('0,92');
    await q.click('#fin-fx-manual'); await sleep(q, 250);
    if (await q.evaluate(() => finance.fx && finance.fx.source) !== 'manual') fails.push('no guardó el tipo manual con el mes sin empezar');
    if (await q.evaluate(() => 'broker' in (finance.months['2026-10'] || {}))) fails.push('el tipo manual creó el mes en curso');
    assert('AC-UC12-8', fails.length === 0 && noErrors(q), fails);
    await close(q);
  }

  // ───────────── AC-UC12-9 ─────────────
  {
    const fails = [];
    const p = await open({});
    await p.evaluate(() => toggleHideBalance()); await sleep(p, 150);
    const cell = await p.$eval(cellSel('broker', 10), (td) => ({ text: td.innerText.trim(), title: td.title }));
    if (cell.text !== '🔗 ***' || !cell.title.includes('***') || cell.title.includes('5340') || !cell.title.includes('0,9000')) fails.push(['celda', cell]);
    const st = await txt(p, '#fin-fx-status-text');
    if (!(st.includes('***') && !st.includes('5340') && st.includes('0,9000'))) fails.push(['línea de estado', st]);
    assert('AC-UC12-9', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC12-11 ─────────────
  {
    const fails = [];
    const p = await open({ now: '2026-11-02T12:00:00', fx: { mode: 'ok', rate: 0.95, date: '2026-11-02' } });
    watchDialogs(p, { accept: true });
    const waiting = await i18nOf(p, 'fin_fx_waiting_month', { name: 'Bróker', month: 'noviembre' });
    if ((await txt(p, '#fin-fx-status-text')) !== waiting) fails.push(['antes de empezar', await txt(p, '#fin-fx-status-text')]);
    if (p.__reqs.length !== 0) fails.push(['petición antes de empezar', p.__reqs.length]);
    await p.click('#fin-start-month'); await sleep(p, 300); await settle(p);
    const nov = await p.evaluate(() => finance.months['2026-11']);
    if (!(nov && nov.bank === 1100 && nov.gold === 500 && nov.broker === 5073)) fails.push(['noviembre', nov]);
    if (p.__reqs.length !== 1) fails.push(['peticiones', p.__reqs.length]);
    // la cuenta vinculada NO se copia al empezar el mes: sin tipo de cambio, noviembre queda sin ese valor (y octubre intacto)
    const q = await open({ now: '2026-11-02T12:00:00', fx: { mode: 'abort' } });
    watchDialogs(q, { accept: true });
    await q.click('#fin-start-month'); await sleep(q, 300); await settle(q);
    const nov2 = await q.evaluate(() => finance.months['2026-11']);
    const oct2 = await q.evaluate(() => finance.months['2026-10']);
    if (!(nov2 && nov2.bank === 1100 && nov2.gold === 500 && !('broker' in nov2))) fails.push(['noviembre sin tipo', nov2]);
    if (oct2.broker !== 4100) fails.push(['octubre tocado', oct2]);
    if (!(await visible(q, '#fin-fx-retry'))) fails.push('no ofrece reintentar');
    assert('AC-UC12-11', fails.length === 0 && noErrors(p) && noErrors(q), fails);
    await close(q);
    await close(p);
  }

  // ───────────── NEG5 ─────────────
  {
    const fails = [];
    // (1) desvincular deja el valor y la celda vuelve a ser editable
    const p = await open({ events: [ds.EV_PAST] });
    const dlgN = watchDialogs(p, { accept: true });
    const before3 = await raws(p, TRADING3);
    const valBefore = await brokerOct(p);
    await openManager(p);
    await p.click(linkBox('broker')); await sleep(p, 250);
    await p.click('#fin-accounts-close'); await sleep(p, 100);
    const cls = await p.$eval(cellSel('broker', 10), (td) => td.className);
    if (!(await brokerOct(p) === valBefore && cls.includes('fin-cell--editable') && !cls.includes('fin-cell--linked'))) fails.push(['(1) desvincular', valBefore, await brokerOct(p), cls]);
    // (2) vincular una cuenta de Liquidez no vincula nada
    const nDlg = dlgN.messages.length;
    await p.evaluate(() => toggleFinanceLink('bank', true)); await sleep(p, 100);
    if (await p.evaluate(() => finance.accounts.some((a) => a.linked))) fails.push('(2) se vinculó una cuenta de Liquidez');
    if (dlgN.messages.length !== nDlg) fails.push(['(2) pidió confirmación para una cuenta de Liquidez', dlgN.messages.slice(nDlg)]);
    // (4) las claves de Trading no cambian por vincular/desvincular
    await p.evaluate(() => toggleFinanceLink('gold', true)); await sleep(p, 300);
    await p.evaluate(() => toggleFinanceLink('gold', false)); await sleep(p, 100);
    if (!sameJSON(before3, await raws(p, TRADING3))) fails.push('(4) claves de Trading modificadas');
    await close(p);
    // (3) una vinculada en un mes con solo esa cuenta no crea ni rellena el mes en curso
    const onlyLinked = F.clone(LINK_FIN); onlyLinked.months['2026-10'] = { broker: 4100 };
    const q = await open({ finance: onlyLinked });
    if (!(q.__reqs.length === 0 && (await brokerOct(q)) === 4100 && sameJSON(await q.evaluate(() => finance.months['2026-10']), { broker: 4100 }))) fails.push(['(3) mes con solo la vinculada', q.__reqs.length, await brokerOct(q)]);
    await close(q);
    // (4 bis) la foto de Trading no cambia con la vinculación activa
    const r = await open({ events: [ds.EV_PAST, ds.EV_REBASE], now: '2026-10-08T12:00:00', mainTab: 'trading', finance: LINK_FIN });
    const diff = firstDiff(await snapshot(r), GOLD_EVENTS);
    if (diff !== null) fails.push(['(4) foto de Trading', diff]);
    await close(r);
    // (5) sin Finanzas (como las suites de la Fase 1), ninguna petición
    const reqs = [];
    const s = await openFinance(browser, { now: NOW, mainTab: 'trading', beforeLoad: async (page) => {
      page.on('request', (rq) => { if (rq.url().startsWith('https://api.frankfurter.dev')) reqs.push(rq.url()); });
      await page.route('https://api.frankfurter.dev/**', (route) => route.abort());
    } });
    await sleep(s, 400);
    if (reqs.length !== 0) fails.push(['(5) peticiones sin Finanzas', reqs.length]);
    await close(s);
    assert('NEG5', fails.length === 0, fails);
  }

  // ───────────── VIS5 ─────────────
  {
    const p = await open({});
    const linked = await p.$eval(cellSel('broker', 10), (td) => { const s = getComputedStyle(td); return [s.color, s.cursor]; });
    await close(p);
    const q = await open({ fx: { mode: 'abort' } });
    const warn = await q.$eval('#fin-fx-status', (e) => getComputedStyle(e).color);
    await close(q);
    assert('VIS5', linked[0] === 'rgb(154, 154, 154)' && linked[1] === 'default' && warn === 'rgb(201, 162, 75)', { linked, warn });
  }

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
