// Pruebas de la Iteración 1 de la Fase 2: pestañas principales y Finanzas > Patrimonio.
// Ejecuta: node tests/finance/patrimony.test.js   ("hoy" = 2026-04-15 salvo donde se indique)
// Todos los importes de las pruebas son inventados (tests/finance/fixtures/finance-dataset.js).
const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, openApp, snapshot, firstDiff, assert, finish, watchDialogs, blockStorageKey, readLS, downloadExport, ds, APP_URL } = lib;

const GOLD_NONE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-acbd4c9-none.json'), 'utf8'));
const GOLD_EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-acbd4c9-events.json'), 'utf8'));
const FIXTURE_ACBD = fs.readFileSync(path.join(__dirname, 'fixtures', 'journal.acbd4c9.html'), 'utf8');
const JOURNAL = fs.readFileSync(path.resolve(process.env.JOURNAL_FILE || path.join(lib.ROOT, 'journal.html')), 'utf8');

// ── ayudas de página ──
const rowSel = { liquidity: 'tr.fin-total-row[data-group="liquidity"]', investments: 'tr.fin-total-row[data-group="investments"]', debt: 'tr.fin-total-row[data-group="debt"]' };
const monthCol = (m) => m + 1;                                        // enero = 2.ª celda (la 1.ª es la cuenta)
const accCell = (acc, m) => `tr.fin-account-row[data-account="${acc}"] td:nth-child(${monthCol(m)})`;
const totCell = (g, m) => `${rowSel[g]} td:nth-child(${monthCol(m)})`;
const patCell = (m) => `tr.fin-patrimony-row td:nth-child(${monthCol(m)})`;
const incCell = (m) => `tr.fin-increment-row td:nth-child(${monthCol(m)})`;
const editCell = (acc, key) => `[data-account="${acc}"][data-month="${key}"]`;
const txt = (page, sel) => page.$eval(sel, (e) => e.innerText.trim());
const cls = (page, sel) => page.$eval(sel, (e) => e.className);
const visible = (page, sel) => page.$eval(sel, (e) => e.offsetParent !== null).catch(() => false);
const i18nOf = (page, key, vars) => page.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);
const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const finBank = (page, key) => page.evaluate((k) => (finance.months[k] || {}).bank, key);
const sleep = (page, ms = 80) => page.waitForTimeout(ms);

async function startEdit(page, sel, value) {
  await page.click(sel);
  await page.fill(`${sel} input.fin-cell-input`, value);
}
async function typeAndEnter(page, sel, value) { await startEdit(page, sel, value); await page.press(`${sel} input.fin-cell-input`, 'Enter'); await sleep(page); }
async function typeAndBlur(page, sel, value) { await startEdit(page, sel, value); await page.locator(`${sel} input.fin-cell-input`).blur(); await sleep(page); }
async function typeAndEscape(page, sel, value) { await startEdit(page, sel, value); await page.press(`${sel} input.fin-cell-input`, 'Escape'); await sleep(page); }

(async () => {
  const browser = await launch();
  const open = (opts) => openFinance(browser, { finance: F.FINANCE, ...opts });
  const close = (p) => p.context().close();
  const noErrors = (p) => p.__errors.length === 0;

  // ───────────── AC-UC06-1 ─────────────
  {
    const p = await open({ mainTab: null });
    const names = await p.evaluate(() => [document.getElementById('main-btn-finance').innerText, document.getElementById('main-btn-trading').innerText]);
    const state = async () => ({
      fin: await visible(p, '#area-finance'), tra: await visible(p, '#area-trading'),
      bf: (await cls(p, '#main-btn-finance')).includes('active'), bt: (await cls(p, '#main-btn-trading')).includes('active')
    });
    await p.click('#main-btn-finance'); const a = await state();
    await p.click('#main-btn-trading'); const b = await state();
    assert('AC-UC06-1', names[0].includes('Finanzas') && names[1].includes('Trading')
      && a.fin && !a.tra && a.bf && !a.bt && !b.fin && b.tra && !b.bf && b.bt && noErrors(p), { names, a, b, errors: p.__errors });
    await close(p);
  }

  // ───────────── AC-UC06-2 ─────────────
  {
    const p = await open({ mainTab: null });
    const i = {
      trading: (await cls(p, '#main-btn-trading')).includes('active'),
      journal: (await cls(p, '#tab-journal')).includes('active'),
      finHidden: !(await visible(p, '#area-finance'))
    };
    await p.click('#main-btn-finance');
    const stored = await lsRaw(p, 'tradelog_main_tab');
    await p.reload(); await sleep(p, 300);
    const ii = { stored, finVisible: await visible(p, '#area-finance'), btn: (await cls(p, '#main-btn-finance')).includes('active') };
    await close(p);
    const q = await open({ mainTab: null, extra: { tradelog_main_tab: 'xyz' } });
    const iii = { trading: await visible(q, '#area-trading'), fin: await visible(q, '#area-finance') };
    assert('AC-UC06-2', i.trading && i.journal && i.finHidden && ii.stored === 'finance' && ii.finVisible && ii.btn && iii.trading && !iii.fin && noErrors(q),
      { i, ii, iii });
    await close(q);
  }

  // ───────────── AC-UC06-3 ─────────────
  {
    const root = APP_URL();
    const checks = [];
    const a = await openApp(browser, root, { trades: ds.trades, initialCapital: ds.INITIAL_CAPITAL });
    checks.push(['sin eventos', firstDiff(await snapshot(a), GOLD_NONE), a.__errors]); await close(a);
    const b = await openApp(browser, root, { trades: ds.trades, initialCapital: ds.INITIAL_CAPITAL, events: [ds.EV_PAST, ds.EV_REBASE] });
    checks.push(['con eventos', firstDiff(await snapshot(b), GOLD_EVENTS), b.__errors]); await close(b);
    const c = await openApp(browser, root, { rawStorage: {
      tradelog_trades: JSON.stringify(ds.trades), tradelog_initial_cap: String(ds.INITIAL_CAPITAL),
      tradelog_capital_events: JSON.stringify([ds.EV_PAST, ds.EV_REBASE]), tradelog_finance: JSON.stringify(F.FINANCE)
    } });
    checks.push(['con Finanzas sembrada', firstDiff(await snapshot(c), GOLD_EVENTS), c.__errors]); await close(c);
    const bad = checks.filter(([, d, e]) => d !== null || e.length);
    assert('AC-UC06-3', bad.length === 0, bad);
  }

  // ───────────── AC-UC06-4 ─────────────
  {
    const p = await open({});
    const header = ['#btn-hide-balance', '#btn-backup'];   // Exportar e Importar viven ahora en el menú «Copia de seguridad»
    const trading = ['#btn-new-trade', '#btn-journal', '#btn-stats', '#btn-calendar'];
    const inFin = { header: await Promise.all(header.map((s) => visible(p, s))), trading: await Promise.all(trading.map((s) => visible(p, s))) };
    await p.evaluate(() => toggleHideBalance());
    const masked = await txt(p, '#fin-card-patrimony');
    await p.evaluate(() => toggleHideBalance());
    const exp = await downloadExport(p);
    await p.click('#main-btn-trading');
    const inTra = { header: await Promise.all(header.map((s) => visible(p, s))), trading: await Promise.all(trading.map((s) => visible(p, s))) };
    assert('AC-UC06-4', inFin.header.every(Boolean) && inFin.trading.every((v) => !v) && inTra.header.every(Boolean) && inTra.trading.every(Boolean)
      && masked === '***' && Array.isArray(exp.json.trades) && noErrors(p), { inFin, inTra, masked });
    await close(p);
  }

  // ───────────── AC-UC06-5 ─────────────
  {
    const p = await open({});
    const opens = (await cls(p, '#fin-tab-patrimony')).includes('active');
    await p.click('#main-btn-trading');
    await p.evaluate(() => switchTab('calendar'));
    await p.click('#main-btn-finance');
    await p.evaluate(() => switchFinanceTab('patrimony'));
    await p.click('#main-btn-trading');
    const calendar = (await cls(p, '#tab-calendar')).includes('active');
    const journalOff = !(await cls(p, '#tab-journal')).includes('active');
    await p.click('#main-btn-finance');
    const patrimony = (await cls(p, '#fin-tab-patrimony')).includes('active');
    assert('AC-UC06-5', opens && calendar && journalOff && patrimony && noErrors(p), { opens, calendar, journalOff, patrimony });
    await close(p);
  }

  // ───────────── AC-UC06-6 ─────────────
  {
    const p = await open({ events: [ds.EV_PAST] });
    const keys = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events'];
    const before = await Promise.all(keys.map((k) => lsRaw(p, k)));
    await typeAndEnter(p, editCell('bank', '2026-03'), '950');                  // editar
    await typeAndEnter(p, editCell('broker-cash', '2026-03'), 'abc');            // no válido (queda abierto)
    await p.press(`${editCell('broker-cash', '2026-03')} input.fin-cell-input`, 'Escape'); await sleep(p);
    await typeAndEnter(p, editCell('bank', '2026-02'), '');                      // borrar
    await p.click('#fin-start-month'); await sleep(p);                            // Empezar abril
    await p.click('#fin-year-prev'); await p.click('#fin-year-next');             // cambiar de año
    await p.evaluate(() => toggleHideBalance()); await p.evaluate(() => toggleHideBalance());   // ocultar / mostrar
    const after = await Promise.all(keys.map((k) => lsRaw(p, k)));
    const sameAll = keys.every((k, i) => before[i] === after[i] && before[i] !== null);
    const touched = await p.evaluate(() => finance.months['2026-03'].bank === 950 && !('bank' in finance.months['2026-02']) && !!finance.months['2026-04']);
    assert('AC-UC06-6', sameAll && touched && noErrors(p), { sameAll, touched });
    await close(p);
  }

  // ───────────── AC-UC06-8 (inspección) ─────────────
  {
    const re = /function switchTab\([^)]*\)\s*\{[\s\S]*?\n\}/;
    const mNow = JOURNAL.match(re), mOld = FIXTURE_ACBD.match(re);
    // Misma lógica que en acbd4c9: salvo los atributos de accesibilidad (aria-selected) que añadió la iteración 6.
    const withoutAria = (mNow ? mNow[0] : '')
      .replace("forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });", "forEach(b => b.classList.remove('active'));")
      .replace("  const tabBtn = document.getElementById('btn-' + tabId);\n  tabBtn.classList.add('active');\n  tabBtn.setAttribute('aria-selected', 'true');\n", "  document.getElementById('btn-' + tabId).classList.add('active');\n");
    const sameSwitch = !!mNow && !!mOld && withoutAria === mOld[0];
    const p = await open({});
    const noOld = await p.evaluate(() => document.querySelectorAll('#area-finance .tab-btn, #area-finance .tab-content').length === 0);
    await close(p);
    const uiA = JOURNAL.indexOf('// ═══ FINANZAS · interfaz ═══'), uiB = JOURNAL.indexOf('function refreshApp() {');
    const calcA = JOURNAL.indexOf('// ═══ FINANCE-CALC-START'), calcB = JOURNAL.indexOf('let initialCapital = loadInitialCapital();');
    const forbidden = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events', 'saveTradesToStorage', 'saveCapitalToStorage', 'saveCapitalEventsToStorage'];
    const segs = [JOURNAL.slice(uiA, uiB), JOURNAL.slice(calcA, calcB)];
    const found = segs.flatMap((s, i) => forbidden.filter((w) => s.includes(w)).map((w) => `${i}:${w}`));
    assert('AC-UC06-8', sameSwitch && noOld && uiA > 0 && uiB > uiA && calcA > 0 && calcB > calcA && found.length === 0, { sameSwitch, noOld, found, uiA, uiB, calcA, calcB });
  }

  // ───────────── AC-UC07-1 ─────────────
  {
    const p = await open({});
    const heads = await p.$$eval('#fin-table-head th', (ths) => ths.map((t) => t.textContent.trim()));
    const labels = await p.$$eval('#fin-table-body tr', (trs) => trs.map((tr) => tr.children[0].textContent.trim()));
    const expectHeads = ['Cuenta (€)', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const expectRows = ['Liquidez', 'Banco Uno', 'Efectivo bróker', 'Efectivo', 'Total Liquidez', 'Inversiones', 'Oro físico', 'Fondo indexado', 'Cripto', 'Total Inversiones',
      'Deuda', 'Préstamo coche', 'Total Deuda', 'Patrimonio total', 'Incremento'];
    const year = await txt(p, '#fin-year-label');
    const nextDisabled = await p.$eval('#fin-year-next', (b) => b.disabled);
    await p.click('#fin-year-prev');
    const year2 = await txt(p, '#fin-year-label');
    const prevDisabledAt2025 = await p.$eval('#fin-year-prev', (b) => b.disabled);
    await p.$eval('#fin-year-prev', (btn) => btn.click());   // desactivado: no debe pasar nada
    const year3 = await txt(p, '#fin-year-label');
    assert('AC-UC07-1', JSON.stringify(heads) === JSON.stringify(expectHeads) && JSON.stringify(labels) === JSON.stringify(expectRows)
      && year === '2026' && nextDisabled && year2 === '2025' && prevDisabledAt2025 && year3 === '2025' && noErrors(p), { heads, labels, year, nextDisabled, year2, prevDisabledAt2025, year3 });
    await close(p);
  }

  // ───────────── AC-UC07-2 ─────────────
  {
    const p = await open({});
    const cell = editCell('bank', '2026-04');
    const inputs = ['1.234,56', '1234,56', '1234.56', '1,234.56', '1.234,56 €'];
    const res = [];
    for (const mode of ['enter', 'blur']) {
      for (const v of inputs) {
        await p.evaluate(() => { finMutate((f) => { delete f.months['2026-04']; }); });
        if (mode === 'enter') await typeAndEnter(p, cell, v); else await typeAndBlur(p, cell, v);
        res.push([mode, v, await finBank(p, '2026-04'), await txt(p, cell)]);
      }
    }
    const allOk = res.every(([, , val, shown]) => val === 1234.56 && shown === '1.234,56');   // la tabla ya no repite «€» en cada celda
    await typeAndEscape(p, cell, '99');
    const afterEsc = [await finBank(p, '2026-04'), await txt(p, cell), await p.$$eval('.fin-cell-input', (l) => l.length)];
    await typeAndEnter(p, cell, '');
    const afterClear = [await p.evaluate(() => finance.months['2026-04']), await txt(p, cell)];
    const parsed = await p.evaluate(() => ['1.000.000,50', '6 000', '-150', '€1,234.56', '0,1'].map(parseMoneyInput));
    assert('AC-UC07-2', allOk && afterEsc[0] === 1234.56 && afterEsc[1] === '1.234,56' && afterEsc[2] === 0
      && afterClear[0] == null && afterClear[1] === '—'
      && JSON.stringify(parsed) === JSON.stringify([1000000.5, 6000, -150, 1234.56, 0.1]) && noErrors(p), { res, afterEsc, afterClear, parsed });
    await close(p);
  }

  // ───────────── AC-UC07-3 ─────────────
  {
    const p = await open({});
    const cell = editCell('bank', '2026-03');
    const bad = ['abc', '1,2,3', '12.34.56', '6 000x', '1,234,5', '1.234,565'];
    const fails = [];
    for (const v of bad) {
      const rawBefore = await lsRaw(p, 'tradelog_finance');
      await typeAndEnter(p, cell, v);
      const st = await p.evaluate((c) => {
        const inp = document.querySelector(c + ' input.fin-cell-input');
        return { open: !!inp, red: !!inp && inp.classList.contains('fin-cell-input--error'), msg: document.getElementById('fin-edit-error').innerText.trim(), bank: finance.months['2026-03'].bank };
      }, cell);
      const expectMsg = await i18nOf(p, 'fin_invalid_amount', { value: v });
      const rawAfter = await lsRaw(p, 'tradelog_finance');
      await p.press(`${cell} input.fin-cell-input`, 'Escape'); await sleep(p);
      const shown = await txt(p, cell);
      if (!(st.open && st.red && st.msg === expectMsg && st.bank === 900 && rawBefore === rawAfter && shown === '900,00')) fails.push({ v, st, expectMsg, shown, same: rawBefore === rawAfter });
    }
    assert('AC-UC07-3', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC07-4 ─────────────
  {
    const p = await open({});
    const g = async (sels) => Promise.all(sels.map((s) => txt(p, s)));
    const mar = await g([totCell('liquidity', 3), totCell('investments', 3), totCell('debt', 3), patCell(3)]);
    const jan = await g([totCell('liquidity', 1), totCell('investments', 1), totCell('debt', 1), patCell(1)]);
    await close(p);
    const q = await openFinance(browser, { finance: { version: 1, accounts: [{ id: 'a', name: 'A', group: 'liquidity', linked: false }, { id: 'b', name: 'B', group: 'liquidity', linked: false }],
      months: { '2026-01': { a: 0.1, b: 0.2 } }, historyTotals: {}, goals: [], fx: null } });
    const small = [await txt(q, totCell('liquidity', 1)), await txt(q, patCell(1)), await q.evaluate(() => finMonthTotals(finance, '2026-01').patrimony)];
    assert('AC-UC07-4', JSON.stringify(mar) === JSON.stringify(['1.200,00', '7.150,00', '400,00', '7.950,00'])
      && JSON.stringify(jan) === JSON.stringify(['1.700,30', '7.800,00', '500,00', '9.000,30'])
      && small[0] === '0,30' && small[1] === '0,30' && small[2] === 0.3, { mar, jan, small });
    await close(q);
  }

  // ───────────── AC-UC07-5 ─────────────
  {
    const p = await open({});
    const empties = [];
    for (const m of [4, 5]) {
      for (const s of [totCell('liquidity', m), totCell('investments', m), totCell('debt', m), patCell(m), incCell(m)]) empties.push(await txt(p, s));
    }
    const cashMar = await txt(p, accCell('cash', 3));
    const liqMar = await txt(p, totCell('liquidity', 3));
    assert('AC-UC07-5', empties.every((t) => t === '—') && cashMar === '—' && liqMar === '1.200,00', { empties, cashMar, liqMar });
    await close(p);
  }

  // ───────────── AC-UC07-6 ─────────────
  {
    const p = await open({});
    const feb = [await txt(p, incCell(2)), await cls(p, incCell(2))];
    const mar = [await txt(p, incCell(3)), await cls(p, incCell(3))];
    const jan = await txt(p, incCell(1));
    const apr = await txt(p, incCell(4));
    const rowText = await p.$eval('tr.fin-increment-row', (e) => e.innerText);
    await p.click('#fin-year-prev');
    const nov = await txt(p, incCell(11)), dec = await txt(p, incCell(12));
    await close(p);
    const q = await open({ finance: { version: 1, accounts: F.ACCOUNTS, months: { '2026-01': F.MONTHS['2026-01'] }, historyTotals: { '2025-12': 0 }, goals: [], fx: null } });
    const janZero = await txt(q, incCell(1));
    const rowZero = await q.$eval('tr.fin-increment-row', (e) => e.innerText);
    const clean = (t) => !/NaN|Infinity|#DIV|-100/.test(t);
    assert('AC-UC07-6', feb[0] === '+2,77%' && feb[1].includes('positive') && mar[0] === '-14,05%' && mar[1].includes('negative')
      && jan === '-10,00%' && apr === '—' && nov === '—' && dec === '+11,11%' && janZero === '—' && clean(rowText) && clean(rowZero),
      { feb, mar, jan, apr, nov, dec, janZero });
    await close(q);
  }

  // ───────────── AC-UC07-7 ─────────────
  {
    const p = await open({});
    const o = {
      pat: await txt(p, '#fin-card-patrimony'), patSub: await txt(p, '#fin-card-patrimony-sub'),
      liq: await txt(p, '#fin-card-liquidity'), liqSub: await txt(p, '#fin-card-liquidity-sub'),
      inc: await txt(p, '#fin-card-increment'), incCls: await cls(p, '#fin-card-increment'), incSub: await txt(p, '#fin-card-increment-sub')
    };
    await close(p);
    const q = await openFinance(browser, {});
    const e = {};
    for (const id of ['patrimony', 'liquidity', 'increment']) { e[id] = await txt(q, `#fin-card-${id}`); e[id + 'Sub'] = await txt(q, `#fin-card-${id}-sub`); }
    const emptyVisible = await visible(q, '#fin-empty');
    const emptyText = await txt(q, '#fin-empty');
    const emptyExpected = await i18nOf(q, 'fin_empty');
    assert('AC-UC07-7', o.pat === '7.950,00 €' && o.patSub === 'Marzo 2026' && o.liq === '15,09%' && o.liqSub === 'Liquidez: 1.200,00 €'
      && o.inc === '-14,05%' && o.incCls.includes('negative') && o.incSub === '-1.300,00 € respecto a febrero 2026'
      && Object.values(e).every((v) => v === '—') && emptyVisible && emptyText === emptyExpected, { o, e, emptyVisible });
    await close(q);
  }

  // ───────────── AC-UC07-8 ─────────────
  {
    const p = await open({});
    const future = await p.$$eval('tr.fin-account-row', (rows) => rows.every((tr) => [...tr.children].slice(6).every((td) => td.classList.contains('fin-cell--future') && !td.hasAttribute('onclick'))));
    await p.$eval(accCell('bank', 7), (td) => td.click());
    const noInput = await p.$$eval('.fin-cell-input', (l) => l.length === 0);
    const aprEditable = await p.$eval(accCell('bank', 4), (td) => td.classList.contains('fin-cell--editable'));
    await close(p);
    // 2026-05-01 00:30 hora de Madrid = 2026-04-30 22:30 UTC: con fecha local ya es mayo (con toISOString seguiría siendo abril)
    const q = await open({ now: '2026-04-30T22:30:00Z', timezoneId: 'Europe/Madrid' });
    const mayEditable = await q.$eval(accCell('bank', 5), (td) => td.classList.contains('fin-cell--editable'));
    const junFuture = await q.$eval(accCell('bank', 6), (td) => td.classList.contains('fin-cell--future'));
    assert('AC-UC07-8', future && noInput && aprEditable && mayEditable && junFuture, { future, noInput, aprEditable, mayEditable, junFuture });
    await close(q);
  }

  // ───────────── AC-UC07-9 ─────────────
  {
    const p = await open({});
    const vis = await visible(p, '#fin-start-month');
    const label = await txt(p, '#fin-start-month');
    await p.click('#fin-start-month'); await sleep(p);
    const copied = await p.evaluate(() => JSON.stringify(finance.months['2026-04']) === JSON.stringify(finance.months['2026-03']) && !('cash' in finance.months['2026-04']));
    const gone = !(await visible(p, '#fin-start-month'));
    await close(p);
    const march = await open({ now: '2026-03-20T12:00:00' });
    const m = await visible(march, '#fin-start-month'); await close(march);
    const none = await openFinance(browser, {});
    const n = await visible(none, '#fin-start-month'); await close(none);
    const totalsOnly = await open({ finance: { version: 1, accounts: F.ACCOUNTS, months: {}, historyTotals: { '2026-03': 5000 }, goals: [], fx: null } });
    const t = await visible(totalsOnly, '#fin-start-month'); await close(totalsOnly);
    assert('AC-UC07-9', vis && label.includes('Empezar abril') && copied && gone && !m && !n && !t, { vis, label, copied, gone, m, n, t });
  }

  // ───────────── AC-UC07-10 ─────────────
  {
    const p = await open({});
    const dlg = watchDialogs(p);
    await blockStorageKey(p, 'tradelog_finance');
    await typeAndEnter(p, editCell('bank', '2026-03'), '950');
    await sleep(p, 200);
    const expected = await i18nOf(p, 'storage_full_finance');
    const bank = await finBank(p, '2026-03');
    const shown = await txt(p, editCell('bank', '2026-03'));
    assert('AC-UC07-10', dlg.messages.length === 1 && dlg.messages[0] === expected && bank === 900 && shown === '900,00', { dlg: dlg.messages, bank, shown });
    await close(p);
  }

  // ───────────── AC-UC07-11 ─────────────
  {
    const p = await open({});
    await p.evaluate(() => toggleHideBalance());
    const cells = await p.$$eval('#fin-table-body tr.fin-account-row td:not(.fin-col-account), #fin-table-body tr.fin-total-row td:not(.fin-col-account), #fin-table-body tr.fin-patrimony-row td:not(.fin-col-account)',
      (tds) => tds.map((t) => t.innerText.trim()));
    const stars = cells.filter((t) => t === '***').length;
    const others = cells.filter((t) => t !== '***' && t !== '—');
    const card = await txt(p, '#fin-card-patrimony');
    const liqSub = await txt(p, '#fin-card-liquidity-sub');
    const incSub = await txt(p, '#fin-card-increment-sub');
    const liq = await txt(p, '#fin-card-liquidity');
    const incFeb = await txt(p, incCell(2));
    const editable = await p.$$eval('.fin-cell--editable', (l) => l.length);
    await p.click(accCell('bank', 3));
    const noInput = await p.$$eval('.fin-cell-input', (l) => l.length === 0);
    await p.evaluate(() => toggleHideBalance());
    const back = await txt(p, accCell('bank', 3));
    const backEditable = await p.$$eval('.fin-cell--editable', (l) => l.length > 0);
    assert('AC-UC07-11', stars === 32 && others.length === 0 && card === '***' && liqSub === 'Liquidez: ***' && incSub.startsWith('***') && liq === '15,09%' && incFeb === '+2,77%'
      && editable === 0 && noInput && back === '900,00' && backEditable, { stars, others, card, liqSub, incSub, liq, incFeb, editable, noInput, back });
    await close(p);
  }

  // ───────────── AC-UC07-12 ─────────────
  {
    const p = await open({});
    const out = await p.evaluate(() => [9876.5, -150, 1000000.5, 0].map(fmtEur));
    assert('AC-UC07-12', JSON.stringify(out) === JSON.stringify(['9.876,50 €', '-150,00 €', '1.000.000,50 €', '0,00 €']), out);
    await close(p);
  }

  // ───────────── NEG1 ─────────────
  {
    const fails = [];
    const p = await open({});
    await p.evaluate(() => { window.__sets = 0; const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { if (k === 'tradelog_finance') window.__sets++; return o.apply(this, arguments); }; });
    await startEdit(p, editCell('bank', '2026-03'), '777');
    await p.press(`${editCell('bank', '2026-03')} input.fin-cell-input`, 'Enter');
    await p.evaluate(() => { const i = document.querySelector('.fin-cell-input'); if (i) i.blur(); });
    await sleep(p, 200);
    const sets = await p.evaluate(() => window.__sets);
    if (sets !== 1) fails.push(['un solo guardado', sets]);
    for (const s of [totCell('liquidity', 4 - 1), patCell(3), incCell(3), totCell('debt', 2)]) {
      await p.click(s);
      if ((await p.$$eval('.fin-cell-input', (l) => l.length)) !== 0) fails.push(['celda calculada editable', s]);
    }
    await close(p);

    const q = await open({});
    const seedFinance = JSON.stringify(F.FINANCE);
    await q.evaluate(() => { window.__sets = 0; const o = Storage.prototype.setItem; Storage.prototype.setItem = function () { window.__sets++; return o.apply(this, arguments); }; });
    await q.waitForTimeout(500);
    const loaded = await q.evaluate(() => window.__sets);
    const keep = await lsRaw(q, 'tradelog_finance');
    if (loaded !== 0) fails.push(['cargar escribe', loaded]);
    if (keep !== seedFinance) fails.push(['tradelog_finance cambió al cargar']);
    await close(q);

    const c = await openFinance(browser, { finance: '{no json' });
    const emptyVis = await visible(c, '#fin-empty');
    if (c.__errors.length) fails.push(['pageerror con almacenamiento corrupto', c.__errors]);
    if (!emptyVis) fails.push(['#fin-empty no visible con almacenamiento corrupto']);
    if (!c.__consoleErrors.length) fails.push(['falta console.error']);
    await close(c);
    assert('NEG1', fails.length === 0, fails);
  }

  // ───────────── VIS1 ─────────────
  {
    const p = await open({});
    const cs = (sel, props) => p.$eval(sel, (e, pr) => { const s = getComputedStyle(e); return pr.map((k) => s[k]); }, props);
    const act = await cs('#main-btn-finance', ['backgroundColor', 'color']);
    const ina = await cs('#main-btn-trading', ['backgroundColor', 'color']);
    const cellStyle = await cs(accCell('bank', 3), ['fontFamily', 'textAlign']);
    const totalRow = await cs(totCell('liquidity', 3), ['fontWeight', 'backgroundColor']);
    const patRow = await cs(patCell(3), ['color', 'fontWeight']);
    const incPos = await cs(incCell(2), ['color']);
    const incNeg = await cs(incCell(3), ['color']);
    const future = await cs(accCell('bank', 7), ['color', 'cursor']);
    const aprHead = await p.$eval('#fin-table-head th:nth-child(5)', (e) => getComputedStyle(e).color);
    const sticky = await cs('tr.fin-account-row td.fin-col-account', ['position']);
    const green = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--green').trim());
    const red = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--red').trim());
    const rgbOf = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
    const ok = act[0] === 'rgb(38, 38, 38)' && act[1] === 'rgb(201, 162, 75)' && ina[1] === 'rgb(92, 92, 92)'
      && cellStyle[0].includes('Manrope') && cellStyle[1] === 'right'   // estilo nuevo: cifras en la fuente del texto, totales sin fondo propio
      && totalRow[0] === '700' && totalRow[1] === 'rgba(0, 0, 0, 0)'
      && patRow[0] === 'rgb(237, 237, 237)' && patRow[1] === '800'
      && incPos[0] === rgbOf(green) && incNeg[0] === rgbOf(red)
      && future[0] === 'rgb(92, 92, 92)' && future[1] === 'default'
      && aprHead === 'rgb(201, 162, 75)' && sticky[0] === 'sticky';
    assert('VIS1', ok, { act, ina, cellStyle, totalRow, patRow, incPos, incNeg, green, red, future, aprHead, sticky });
    await close(p);
  }

  // ───────────── EXTRA (UX) · al editar una celda y pulsar otra, se guarda la primera y se abre la segunda ─────────────
  {
    const p = await open({});
    await startEdit(p, editCell('bank', '2026-03'), '910');
    await p.click(editCell('broker-cash', '2026-03'));
    await sleep(p, 150);
    const state = await p.evaluate(() => ({
      saved: finance.months['2026-03'].bank,
      inputs: [...document.querySelectorAll('.fin-cell-input')].map((i) => i.parentElement.dataset.account)
    }));
    assert('UX-EXTRA-cambiar-de-celda', state.saved === 910 && state.inputs.length === 1 && state.inputs[0] === 'broker-cash' && noErrors(p), state);
    await close(p);
  }

  // ───────────── EXTRA (UX) · con un importe no válido en edición no se cambia de celda; pulsar dentro del campo no lo cierra ─────────────
  {
    const p = await open({});
    await startEdit(p, editCell('bank', '2026-03'), 'abc');
    await p.click(editCell('broker-cash', '2026-03'));
    await sleep(p, 150);
    const st = await p.evaluate(() => ({
      inputs: [...document.querySelectorAll('.fin-cell-input')].map((i) => i.parentElement.dataset.account),
      msg: document.getElementById('fin-edit-error').innerText.trim(), bank: finance.months['2026-03'].bank
    }));
    await p.fill(`${editCell('bank', '2026-03')} input.fin-cell-input`, '905');
    await p.click(`${editCell('bank', '2026-03')} input.fin-cell-input`);   // pulsar dentro del campo
    await sleep(p, 100);
    const stillOpen = await p.$$eval('.fin-cell-input', (l) => l.length);
    assert('UX-EXTRA-importe-no-valido-bloquea-cambio', st.inputs.length === 1 && st.inputs[0] === 'bank' && st.msg !== '' && st.bank === 900 && stillOpen === 1 && noErrors(p), { st, stillOpen });
    await close(p);
  }

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
