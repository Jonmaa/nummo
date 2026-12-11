// Pruebas de la Iteración 3 de la Fase 2: cuentas, evolución e inversiones.
// Ejecuta: node tests/finance/accounts.test.js    ("hoy" = 2026-04-15 salvo donde se indique; solo datos inventados)
const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, snapshot, firstDiff, assert, finish, watchDialogs, ds } = lib;

const GOLD_EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-acbd4c9-events.json'), 'utf8'));
const TRADING3 = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events'];

const txt = (page, sel) => page.$eval(sel, (e) => e.innerText.trim());
const cls = (page, sel) => page.$eval(sel, (e) => e.className);
const visible = (page, sel) => page.$eval(sel, (e) => e.offsetParent !== null).catch(() => false);
const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const i18nOf = (page, key, vars) => page.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);
const sleep = (page, ms = 80) => page.waitForTimeout(ms);
const raws = (page, keys) => Promise.all(keys.map((k) => lsRaw(page, k)));
const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const openManager = async (p) => { await p.click('#fin-manage-accounts'); await sleep(p, 150); };
const closeManager = async (p) => { await p.click('#fin-accounts-close'); await sleep(p, 100); };
async function addAccount(p, name, group) {
  await p.fill('#fin-new-account-name', name);
  if (group) await p.selectOption('#fin-new-account-group', group);
  await p.click('#fin-add-account-btn'); await sleep(p);
}
const accRow = (id) => `#fin-accounts-list [data-account="${id}"]`;
async function rename(p, id, value) {
  await p.fill(`${accRow(id)} .fin-account-name`, value);
  await p.press(`${accRow(id)} .fin-account-name`, 'Enter'); await sleep(p);
}
const labels = (p) => p.$$eval('#fin-table-body tr', (trs) => trs.map((tr) => tr.children[0].textContent.trim()));
const cellOf = (m) => m + 1;
const totCell = (g, m) => `tr.fin-total-row[data-group="${g}"] td:nth-child(${cellOf(m)})`;
const patCell = (m) => `tr.fin-patrimony-row td:nth-child(${cellOf(m)})`;

// Intercepta arc() y fillText() del canvas mientras se ejecuta fn() en la página
async function captureCanvas(page, fnSrc) {
  return page.evaluate((src) => {
    const proto = CanvasRenderingContext2D.prototype;
    const o = { arc: proto.arc, fillText: proto.fillText };
    const arcs = [], texts = [];
    proto.arc = function (x, y) { arcs.push([Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]); return o.arc.apply(this, arguments); };
    proto.fillText = function (t) { texts.push(String(t)); return o.fillText.apply(this, arguments); };
    try { new Function(src)(); } finally { proto.arc = o.arc; proto.fillText = o.fillText; }
    return { arcs, texts };
  }, fnSrc);
}

(async () => {
  const browser = await launch();
  const open = (opts) => openFinance(browser, { finance: F.FINANCE, ...opts });
  const close = (p) => p.context().close();
  const noErrors = (p) => p.__errors.length === 0;

  // ───────────── AC-UC08-1 ─────────────
  {
    const p = await open({});
    await openManager(p);
    await addAccount(p, 'Bróker nuevo', 'investments');
    await closeManager(p);
    const acc = await p.evaluate(() => finance.accounts[finance.accounts.length - 1]);
    const lab = await labels(p);
    const idxTotal = lab.indexOf('Total Inversiones');
    const lastInv = lab[idxTotal - 1];
    const cells = await p.$$eval(`tr.fin-account-row[data-account="${acc.id}"] td:not(.fin-col-account)`, (tds) => tds.map((t) => t.innerText.trim()));
    const stored = await p.evaluate((id) => JSON.parse(localStorage.getItem('tradelog_finance')).accounts.some((a) => a.id === id), acc.id);
    assert('AC-UC08-1', /^[A-Za-z0-9_-]{1,40}$/.test(acc.id) && acc.name === 'Bróker nuevo' && acc.group === 'investments' && acc.linked === false
      && lastInv === 'Bróker nuevo' && lab[idxTotal - 2] === 'Cripto' && cells.length === 12 && cells.every((c) => c === '—') && stored && noErrors(p), { acc, lastInv, cells, stored });
    await close(p);
  }

  // ───────────── AC-UC08-2 ─────────────
  {
    const p = await open({});
    await openManager(p);
    await rename(p, 'crypto', 'Criptomonedas');
    const crypto = await p.evaluate(() => ['2026-01', '2026-02', '2026-03'].map((k) => finance.months[k].crypto));
    const name = await p.evaluate(() => finance.accounts.find((a) => a.id === 'crypto').name);
    await p.selectOption(`${accRow('cash')} .fin-account-group`, 'investments'); await sleep(p);
    await closeManager(p);
    const jan = await p.evaluate(() => finance.months['2026-01'].cash);
    const tot = [await txt(p, totCell('liquidity', 1)), await txt(p, totCell('investments', 1)), await txt(p, patCell(1))];
    assert('AC-UC08-2', sameJSON(crypto, [800, 650, 0]) && name === 'Criptomonedas' && jan === 200
      && sameJSON(tot, ['1.500,30', '8.000,00', '9.000,30']) && noErrors(p), { crypto, name, jan, tot });
    await close(p);
  }

  // ───────────── AC-UC08-3 ─────────────
  {
    const p = await open({});
    await openManager(p);
    const rawBefore = await lsRaw(p, 'tradelog_finance');
    const fails = [];
    const invalid = await i18nOf(p, 'fin_account_name_invalid');
    for (const name of ['', '   ', 'x'.repeat(41)]) {
      // maxlength=40 recorta lo que se teclea; el valor de 41 caracteres se asigna por script para probar la validación
      await p.evaluate((n) => { document.getElementById('fin-new-account-name').value = n; }, name);
      await p.click('#fin-add-account-btn'); await sleep(p);
      const msg = await txt(p, '#fin-accounts-error');
      if (msg !== invalid) fails.push(['nombre no válido', name.length, msg]);
    }
    const maxAttr = await p.$eval('#fin-new-account-name', (i) => i.maxLength);
    if (maxAttr !== 40) fails.push(['maxlength', maxAttr]);
    await addAccount(p, 'banco uno', 'liquidity');
    const taken = await i18nOf(p, 'fin_account_name_taken', { name: 'banco uno' });
    if ((await txt(p, '#fin-accounts-error')) !== taken) fails.push(['repetido', await txt(p, '#fin-accounts-error')]);
    await rename(p, 'gold', 'CRIPTO');
    const taken2 = await i18nOf(p, 'fin_account_name_taken', { name: 'CRIPTO' });
    const shown = await p.$eval(`${accRow('gold')} .fin-account-name`, (i) => i.value);
    if ((await txt(p, '#fin-accounts-error')) !== taken2) fails.push(['renombrar repetido', await txt(p, '#fin-accounts-error')]);
    if (shown !== 'Oro físico') fails.push(['el campo no vuelve al nombre guardado', shown]);
    if ((await lsRaw(p, 'tradelog_finance')) !== rawBefore) fails.push(['tradelog_finance cambió']);
    assert('AC-UC08-3', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC08-4 ─────────────
  {
    const p = await open({});
    const dlg = watchDialogs(p, { accept: false });
    await openManager(p);
    const rawBefore = await lsRaw(p, 'tradelog_finance');
    await p.click(`${accRow('etf')} .row-action-btn.danger`); await sleep(p);
    const expected = await i18nOf(p, 'fin_delete_account_confirm', { name: 'Fondo indexado', n: 3 });
    const okCancel = dlg.messages.length === 1 && dlg.messages[0] === expected && (await lsRaw(p, 'tradelog_finance')) === rawBefore;
    await close(p);

    const q = await open({});
    watchDialogs(q, { accept: true });
    await openManager(q);
    await q.click(`${accRow('etf')} .row-action-btn.danger`); await sleep(q);
    await closeManager(q);
    const st = await q.evaluate(() => ({ has: finance.accounts.some((a) => a.id === 'etf'), jan: finance.months['2026-01'], feb: finance.months['2026-02'] }));
    const inv = await txt(q, totCell('investments', 1));
    assert('AC-UC08-4', okCancel && !st.has && !('etf' in st.jan) && !('etf' in st.feb) && inv === '3.800,00' && noErrors(q), { okCancel, st, inv, msg: dlg.messages[0] });
    await close(q);
  }

  // ───────────── AC-UC08-5 ─────────────
  {
    const EVIL = '"><img src=x onerror=alert(1)>';   // rompe el atributo value si no se escapa
    const p = await open({});
    const dlg = watchDialogs(p, { accept: false });
    await openManager(p);
    await addAccount(p, EVIL, 'investments');
    const id = await p.evaluate((n) => finance.accounts.find((a) => a.name === n).id, EVIL);
    const inputValue = await p.$eval(`${accRow(id)} .fin-account-name`, (i) => i.value);
    await closeManager(p);
    const cell = `[data-account="${id}"][data-month="2026-03"]`;
    await p.click(cell); await p.fill(`${cell} input.fin-cell-input`, '500'); await p.press(`${cell} input.fin-cell-input`, 'Enter'); await sleep(p);
    const rowLabel = await txt(p, `tr.fin-account-row[data-account="${id}"] td:first-child`);
    await p.evaluate(() => switchFinanceTab('investments'));
    const invName = await txt(p, `.fin-inv-row[data-account="${id}"] .fin-inv-name`);
    await p.evaluate(() => switchFinanceTab('patrimony'));
    await openManager(p);
    await p.click(`${accRow(id)} .row-action-btn.danger`); await sleep(p);
    const confirmText = dlg.messages[0] || '';
    const imgs = await p.evaluate(() => document.querySelectorAll('#area-finance img, #financeAccountsModal img').length);
    assert('AC-UC08-5', inputValue === EVIL && rowLabel === EVIL && invName === EVIL && confirmText.includes(EVIL) && imgs === 0
      && !dlg.messages.includes('1') && dlg.types.every((t) => t === 'confirm') && noErrors(p), { inputValue, rowLabel, invName, imgs, msgs: dlg.messages.length });
    await close(p);
  }

  // ───────────── AC-UC09-1 ─────────────
  {
    const p = await open({});
    const cap = await captureCanvas(p, 'switchFinanceTab("evolution");');
    const xs = cap.arcs.map((a) => a[0]);
    const sorted = xs.every((x, i) => i === 0 || x > xs[i - 1]);
    const monthLabels = cap.texts.filter((t) => /^[A-Za-zñ]{3} \d{2}$/.test(t));
    const ok1 = cap.arcs.length === 5 && sorted && sameJSON(monthLabels, ['Nov 25', 'Dic 25', 'Ene 26', 'Feb 26', 'Mar 26']);
    await p.evaluate(() => finMutate((f) => { delete f.months['2026-02']; }));
    const cap2 = await captureCanvas(p, 'renderFinance();');
    const labels2 = cap2.texts.filter((t) => /^[A-Za-zñ]{3} \d{2}$/.test(t));
    const ok2 = cap2.arcs.length === 4 && !labels2.includes('Feb 26');
    // ningún punto cae por debajo del eje (un 0 forzado quedaría muy por debajo del resto): todas las y están dentro del lienzo
    const h = await p.$eval('#fin-evolution-chart', (c) => c.height);
    const inside = cap.arcs.concat(cap2.arcs).every((a) => a[1] > 0 && a[1] < h);
    const series = await p.evaluate(() => finEvolutionSeries(finance).map((s) => s.patrimony));
    assert('AC-UC09-1', ok1 && ok2 && inside && series.every((v) => v !== 0) && noErrors(p), { n: cap.arcs.length, sorted, monthLabels, n2: cap2.arcs.length, labels2 });
    await close(p);
  }

  // ───────────── AC-UC09-2 ─────────────
  {
    const p = await open({});
    await p.evaluate(() => switchFinanceTab('evolution'));
    const rows = await p.$$eval('#fin-evolution-body tr', (trs) => trs.map((tr) => ({ cls: tr.className, year: tr.dataset.year || null, month: tr.dataset.month || null, cells: [...tr.children].map((c) => c.innerText.trim().replace(/\s+/g, ' ')) })));
    const order = rows.map((r) => r.year || r.month);
    const row26 = rows.find((r) => r.year === '2026').cells[0], row25 = rows.find((r) => r.year === '2025').cells[0];
    const m = (key) => rows.find((r) => r.month === key).cells;
    const ok = sameJSON(order, ['2026', '2026-01', '2026-02', '2026-03', '2025', '2025-11', '2025-12'])
      && row26.includes('-2.050,00 € (-20,50%) respecto a diciembre 2025') && row25.includes('+1.000,00 € (+11,11%) respecto a noviembre 2025')
      && sameJSON(m('2026-01'), ['Enero 2026', '9.000,30', '-999,70', '-10,00%'])
      && sameJSON(m('2026-02'), ['Febrero 2026', '9.250,00', '+249,70', '+2,77%'])
      && sameJSON(m('2026-03'), ['Marzo 2026', '7.950,00', '-1.300,00', '-14,05%'])
      && m('2025-11')[2] === '—' && m('2025-11')[3] === '—';
    assert('AC-UC09-2', ok && noErrors(p), { order, row26, row25, jan: m('2026-01'), feb: m('2026-02'), mar: m('2026-03'), nov: m('2025-11') });
    await close(p);
  }

  // ───────────── AC-UC09-4 ─────────────
  {
    const p = await open({});
    await p.evaluate(() => { toggleHideBalance(); switchFinanceTab('evolution'); });
    const cells = await p.$$eval('#fin-evolution-body tr[data-month]', (trs) => trs.map((tr) => [tr.children[1].innerText.trim(), tr.children[2].innerText.trim(), tr.children[3].innerText.trim()]));
    const amountsHidden = cells.every(([pat, chg]) => pat === '***' && (chg === '***' || chg === '—'));
    const pctVisible = cells.some(([, , pct]) => /%$/.test(pct));
    const yearRows = await p.$$eval('#fin-evolution-body tr.fin-year-row', (trs) => trs.map((t) => t.innerText));
    const yearHidden = yearRows.every((t) => t.includes('***') && !t.includes('€'));
    const cap = await captureCanvas(p, 'renderFinance();');
    const yLabels = cap.texts.filter((t) => !/^[A-Za-zñ]{3} \d{2}$/.test(t));
    assert('AC-UC09-4', amountsHidden && pctVisible && yearHidden && yLabels.length > 0 && yLabels.every((t) => t === '***') && noErrors(p), { amountsHidden, pctVisible, yearHidden, yLabels });
    await close(p);
  }

  // ───────────── AC-UC10-1 ─────────────
  {
    const p = await open({});
    await p.evaluate(() => switchFinanceTab('investments'));
    // Solo el último mes con inversiones (sin selector) y un quesito con un arco por cuenta con valor
    const month = await txt(p, '#fin-inv-month');
    const hasSelect = await p.$$eval('#fin-tab-investments select', (l) => l.length > 0);
    const read = () => p.$$eval('#fin-inv-list .fin-inv-row[data-account]', (rows) => rows.map((r) => ({
      id: r.dataset.account, zero: r.classList.contains('fin-inv-row--zero'),
      amount: r.querySelector('.fin-inv-amount').innerText.trim(), pct: r.querySelector('.fin-inv-pct').innerText.trim()
    })));
    const mar = await read();
    const total = await p.$eval('.fin-inv-row--total', (r) => [r.querySelector('.fin-inv-amount').innerText.trim(), r.querySelector('.fin-inv-pct').innerText.trim()]);
    const arcs = await p.$$eval('#fin-inv-chart .fin-donut-arc', (l) => l.map((c) => ({ id: c.dataset.account, len: parseFloat(c.getAttribute('stroke-dasharray')), r: parseFloat(c.getAttribute('r')) })));
    const circ = arcs.length ? 2 * Math.PI * arcs[0].r : 0;
    const g = (rows, id) => rows.find((r) => r.id === id);
    const arcsOk = sameJSON(arcs.map((a) => a.id), ['etf', 'gold'])
      && arcs.every((a) => Math.abs((a.len + 2) / circ * 100 - parseFloat(g(mar, a.id).pct.replace(',', '.'))) < 0.05);
    const ok = month === 'Marzo 2026' && !hasSelect && arcsOk
      && sameJSON(mar.map((r) => r.id), ['etf', 'gold', 'crypto'])
      && g(mar, 'etf').amount === '4.100,00 €' && g(mar, 'etf').pct === '57,34%' && g(mar, 'gold').amount === '3.050,00 €' && g(mar, 'gold').pct === '42,66%'
      && g(mar, 'crypto').amount === '0,00 €' && g(mar, 'crypto').pct === '0,00%' && g(mar, 'crypto').zero && !g(mar, 'etf').zero
      && sameJSON(total, ['7.150,00 €', '100,00%']);
    assert('AC-UC10-1', ok && noErrors(p), { month, hasSelect, mar, total, arcs });
    await close(p);
  }

  // ───────────── AC-UC10-3 ─────────────
  {
    const zero = { version: 1, accounts: F.ACCOUNTS, months: { '2026-02': { gold: 0, etf: 0 } }, historyTotals: {}, goals: [], fx: null };
    const p = await open({ finance: zero });
    await p.evaluate(() => switchFinanceTab('investments'));
    const a = {
      empty: await visible(p, '#fin-inv-empty'), msg: await txt(p, '#fin-inv-empty'), expected: await i18nOf(p, 'fin_investments_empty'),
      rows: await p.$$eval('.fin-inv-row, .fin-inv-bar', (l) => l.length), bad: await p.evaluate(() => /NaN|Infinity/.test(document.body.innerText))
    };
    const pure = await p.evaluate(() => { const r = finInvestmentShares(finance, '2026-02'); return { total: r.total, pcts: r.rows.map((x) => x.pct) }; });
    a.pureZero = pure.total === 0 && pure.pcts.every((v) => v === null);
    await close(p);
    const none = { version: 1, accounts: F.ACCOUNTS.filter((x) => x.group !== 'investments'), months: { '2026-01': { bank: 10 } }, historyTotals: {}, goals: [], fx: null };
    const q = await open({ finance: none });
    await q.evaluate(() => switchFinanceTab('investments'));
    const b = { empty: await visible(q, '#fin-inv-empty'), selectHidden: !(await visible(q, '#fin-inv-month')), rows: await q.$$eval('.fin-inv-row, .fin-inv-bar', (l) => l.length), bad: await q.evaluate(() => /NaN|Infinity/.test(document.body.innerText)) };
    assert('AC-UC10-3', a.pureZero && a.empty && a.msg === a.expected && a.rows === 0 && !a.bad && b.empty && b.selectHidden && b.rows === 0 && !b.bad && noErrors(p) && noErrors(q), { a, b });
    await close(q);
  }

  // ───────────── AC-UC10-4 ─────────────
  {
    const p = await open({});
    await p.evaluate(() => { toggleHideBalance(); switchFinanceTab('investments'); });
    const amounts = await p.$$eval('.fin-inv-row .fin-inv-amount', (l) => l.slice(1).map((e) => e.innerText.trim()));   // el primero es la cabecera
    const pcts = await p.$$eval('.fin-inv-row .fin-inv-pct', (l) => l.slice(1).map((e) => e.innerText.trim()));
    assert('AC-UC10-4', amounts.length === 4 && amounts.every((t) => t === '***') && pcts.every((t) => /%$/.test(t)) && noErrors(p), { amounts, pcts });
    await close(p);
  }

  // ───────────── NEG3 ─────────────
  {
    const fails = [];
    const p = await open({ events: [ds.EV_PAST] });
    watchDialogs(p, { accept: true });
    const before3 = await raws(p, TRADING3);
    const rawBefore = await lsRaw(p, 'tradelog_finance');
    await p.evaluate(() => setFinanceAccountGroup('bank', 'otros'));
    if ((await lsRaw(p, 'tradelog_finance')) !== rawBefore) fails.push('grupo no válido cambia datos');
    await openManager(p);
    await p.keyboard.press('Escape'); await sleep(p, 150);
    if (await p.$eval('#financeAccountsModal', (m) => m.classList.contains('open'))) fails.push('Escape no cierra el gestor');
    await openManager(p);
    await addAccount(p, 'Cuenta de prueba', 'liquidity');
    const id = await p.evaluate(() => finance.accounts[finance.accounts.length - 1].id);
    await rename(p, id, 'Cuenta renombrada');
    await p.selectOption(`${accRow(id)} .fin-account-group`, 'debt'); await sleep(p);
    await p.click(`${accRow(id)} .row-action-btn.danger`); await sleep(p);
    await closeManager(p);
    if (!sameJSON(before3, await raws(p, TRADING3))) fails.push('claves de Trading modificadas');
    if (await p.evaluate(() => finance.accounts.some((a) => a.name === 'Cuenta renombrada'))) fails.push('la cuenta no se borró');
    await close(p);
    const q = await open({ events: [ds.EV_PAST, ds.EV_REBASE], now: '2026-10-08T12:00:00', mainTab: 'trading' });
    const diff = firstDiff(await snapshot(q), GOLD_EVENTS);
    if (diff !== null) fails.push(['foto de Trading', diff]);
    await close(q);
    assert('NEG3', fails.length === 0, fails);
  }

  // ───────────── VIS3 ─────────────
  {
    const p = await open({});
    await p.evaluate(() => switchFinanceTab('investments'));
    const cs = (sel, props) => p.$eval(sel, (e, pr) => { const s = getComputedStyle(e); return pr.map((k) => s[k]); }, props);
    const swatch = await cs('.fin-inv-row[data-account="etf"] .fin-inv-swatch', ['backgroundColor']);
    const arc = await p.$eval('.fin-donut-arc[data-account="etf"]', (c) => c.getAttribute('stroke'));
    const amount = await cs('.fin-inv-row[data-account="etf"] .fin-inv-amount', ['fontFamily', 'textAlign']);
    const pct = await cs('.fin-inv-row[data-account="etf"] .fin-inv-pct', ['fontFamily', 'textAlign']);
    await p.evaluate(() => switchFinanceTab('evolution'));
    const pos = await cs('tr[data-month="2026-02"] td:nth-child(3)', ['color']);
    const neg = await cs('tr[data-month="2026-03"] td:nth-child(3)', ['color']);
    // el color de la muestra de la lista es el del arco de esa cuenta (identidad), cifras alineadas a la derecha
    const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
    assert('VIS3', swatch[0] === hexToRgb(arc) && arc === '#e76624'   // etf es la 2.ª cuenta de Inversiones: 2.º color fijo
      && amount[0].includes('Manrope') && amount[1] === 'right' && pct[0].includes('Manrope') && pct[1] === 'right'
      && pos[0] === 'rgb(87, 185, 138)' && neg[0] === 'rgb(199, 84, 80)', { swatch, arc, amount, pct, pos, neg });
    await close(p);
  }

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
