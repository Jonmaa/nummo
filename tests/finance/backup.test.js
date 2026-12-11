// Pruebas de la Iteración 2 de la Fase 2: copia de seguridad (exportar / importar por secciones).
// Ejecuta: node tests/finance/backup.test.js     (solo datos inventados)
const fs = require('fs');
const os = require('os');
const path = require('path');
const assertNode = require('assert');
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, openApp, snapshot, firstDiff, assert, finish, watchDialogs, blockStorageKey, readLS, downloadExport, writeTempJSON, importFile, ds, APP_URL, ACBD_URL } = lib;

const GOLD_EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-acbd4c9-events.json'), 'utf8'));
const KEYS4 = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events', 'tradelog_finance'];
const TRADING3 = KEYS4.slice(0, 3);
const NOW_TRADING = '2026-10-08T12:00:00';

const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const raws = (page, keys = KEYS4) => Promise.all(keys.map((k) => lsRaw(page, k)));
const i18nOf = (page, key, vars) => page.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);
const visible = (page, sel) => page.$eval(sel, (e) => e.offsetParent !== null).catch(() => false);
const memory = (page) => page.evaluate(() => JSON.stringify({ trades, initialCapital, capitalEvents, finance }));
const writeRaw = (text) => { const f = path.join(os.tmpdir(), `backup-raw-${Date.now()}-${Math.random().toString(36).slice(2)}.json`); fs.writeFileSync(f, text); return f; };
const sameJSON = (a, b) => { try { assertNode.deepStrictEqual(a, b); return true; } catch (e) { return false; } };

// F2: Finanzas distinta de FINANCE (otro nombre en una cuenta y sin marzo)
const F2 = F.clone(F.FINANCE);
F2.accounts[0].name = 'Banco Dos';
delete F2.months['2026-03'];

(async () => {
  const browser = await launch();
  const close = (p) => p.context().close();
  const noErrors = (p) => p.__errors.length === 0;
  // App con Trading fijo (+eventos) y Finanzas indicada. Por defecto, pestaña principal Trading y "hoy" = 2026-10-08.
  const open = (opts = {}) => openFinance(browser, { mainTab: 'trading', now: NOW_TRADING, ...opts });

  // ───────────── AC-UC13-1 ─────────────
  {
    const p = await open({ events: [ds.EV_PAST], finance: F.FINANCE });
    const exp = await downloadExport(p);
    const j = exp.json;
    const keys = Object.keys(j).sort();
    assert('AC-UC13-1', sameJSON(j.finance, F.FINANCE) && j.trades.length === 8 && j.initialCapital === 5000 && sameJSON(j.capitalEvents, [ds.EV_PAST])
      && JSON.stringify(keys) === JSON.stringify(['app', 'capitalEvents', 'exportedAt', 'finance', 'initialCapital', 'trades']) && noErrors(p),
      { keys, tradesLen: j.trades.length, cap: j.initialCapital });
    await close(p);
  }

  // ───────────── AC-UC13-2 ─────────────
  {
    const p = await open({ events: [ds.EV_PAST], finance: F.FINANCE });
    const dlg = watchDialogs(p);
    const before3 = await raws(p, TRADING3);
    const tableBefore = await p.$eval('#tradeTableBody', (e) => e.innerText);
    await importFile(p, writeTempJSON({ app: 'Trading Diary', exportedAt: new Date().toISOString(), finance: F2 }));
    const expectConfirm = await i18nOf(p, 'import_confirm_finance', { accounts: 7, months: 4, goals: 0 });
    const done = await i18nOf(p, 'import_done');
    const sanitized = await p.evaluate((f) => finSanitize(f), F2);
    const inMem = await p.evaluate(() => finance);
    const inLS = await readLS(p, 'tradelog_finance');
    const after3 = await raws(p, TRADING3);
    const tableAfter = await p.$eval('#tradeTableBody', (e) => e.innerText);
    assert('AC-UC13-2', dlg.messages[0] === expectConfirm && expectConfirm.includes('Trading no se modifica') && dlg.messages[dlg.messages.length - 1] === done
      && sameJSON(inMem, sanitized) && sameJSON(inLS, sanitized) && sameJSON(before3, after3) && tableBefore === tableAfter && noErrors(p),
      { messages: dlg.messages, same3: sameJSON(before3, after3) });
    await close(p);
  }

  // ───────────── AC-UC13-3 ─────────────
  let fullBackup;       // backup completo de la app A (se reutiliza en AC-UC13-5)
  let snapA;
  {
    const a = await open({ events: [ds.EV_PAST, ds.EV_REBASE], finance: F.FINANCE });
    fullBackup = (await downloadExport(a)).json;
    snapA = await snapshot(a);
    await close(a);

    // (i) importar el backup completo en una app con otra cosa
    const b = await open({ trades: ds.trades.slice(0, 1), initialCapital: 4000, finance: F2 });
    const dlg = watchDialogs(b);
    await importFile(b, writeTempJSON(fullBackup));
    const expectBoth = await i18nOf(b, 'import_confirm_both', { n: 8, accounts: 7, months: 5, goals: 0 });
    const finB = await b.evaluate(() => finance);
    const snapB = await snapshot(b);
    const diff = firstDiff(snapB, snapA);
    const ok1 = dlg.messages[0] === expectBoth && sameJSON(finB, F.FINANCE) && diff === null && noErrors(b);
    await close(b);

    // (ii) el mismo backup sin "finance" no toca Finanzas y usa la confirmación de siempre
    const old = { ...fullBackup }; delete old.finance;
    const c = await open({ trades: ds.trades.slice(0, 1), initialCapital: 4000, finance: F.FINANCE });
    const dlg2 = watchDialogs(c);
    const finBefore = await lsRaw(c, 'tradelog_finance');
    await importFile(c, writeTempJSON(old));
    const expectOld = await i18nOf(c, 'import_confirm', { n: 8 });
    const finAfter = await lsRaw(c, 'tradelog_finance');
    const tradesNow = await c.evaluate(() => trades.length);
    const ok2 = dlg2.messages[0] === expectOld && finBefore === finAfter && finBefore !== null && tradesNow === 8 && noErrors(c);
    await close(c);
    assert('AC-UC13-3', ok1 && ok2, { ok1, ok2, msg1: dlg.messages[0], msg2: dlg2.messages[0], diff });
  }

  // ───────────── AC-UC13-4 ─────────────
  {
    const X = {
      accounts: [
        { id: 'a', name: 'Uno', group: 'liquidity' },
        { id: 'a', name: 'Repetida', group: 'liquidity' },
        { id: 'b', name: '   ', group: 'investments' },
        { id: 'c', name: 'Tres', group: 'otros' },
        { id: 'd', name: 'Cuatro', group: 'investments', linked: true },
        { id: 'e', name: 'Cinco', group: 'investments', linked: true },
        { id: 'f g', name: 'Seis', group: 'debt' }
      ],
      months: { '2026-13': { a: 1 }, '2026-1': { a: 1 }, '2026-02': { a: '12', d: 5, zz: 3, e: 'x' }, '2026-03': { a: 10.006 } },
      historyTotals: { '2025-12': 100, '2025-00': 5 },
      goals: [{ id: 'g1', name: 'Meta', year: 2030, target: 1000 }, { id: 'g2', name: 'Antigua', year: 1999, target: 50 }],
      fx: { rate: 5, date: '2026-04-15', fetchedOn: '2026-04-15', source: 'ecb' }
    };
    const p = await open({ finance: F.FINANCE });
    watchDialogs(p);
    await importFile(p, writeTempJSON({ finance: X }));
    const fin = await p.evaluate(() => finance);
    const okImport = sameJSON(fin.accounts, [
      { id: 'a', name: 'Uno', group: 'liquidity', linked: false },
      { id: 'd', name: 'Cuatro', group: 'investments', linked: true },
      { id: 'e', name: 'Cinco', group: 'investments', linked: false }
    ]) && sameJSON(fin.months, { '2026-02': { d: 5 }, '2026-03': { a: 10.01 } })
      && sameJSON(fin.historyTotals, { '2025-12': 100 }) && fin.goals.length === 1 && fin.goals[0].id === 'g1' && fin.fx === null && noErrors(p);
    await close(p);

    // almacenamiento corrupto al arrancar
    const c = await open({ finance: '{no json' });
    await c.evaluate(() => { window.__sets = 0; const o = Storage.prototype.setItem; Storage.prototype.setItem = function () { window.__sets++; return o.apply(this, arguments); }; });
    await c.waitForTimeout(500);
    const empty = await c.evaluate(() => finance.accounts.length === 0 && Object.keys(finance.months).length === 0 && finance.goals.length === 0 && finance.fx === null);
    const sets = await c.evaluate(() => window.__sets);          // antes de tocar nada (cambiar de pestaña guarda la preferencia)
    await c.click('#main-btn-finance');
    const emptyVisible = await visible(c, '#fin-empty');
    const rawKept = await lsRaw(c, 'tradelog_finance');
    const okCorrupt = empty && emptyVisible && c.__consoleErrors.length >= 1 && sets === 0 && rawKept === '{no json' && noErrors(c);
    await close(c);
    assert('AC-UC13-4', okImport && okCorrupt, { okImport, fin, okCorrupt: { empty, emptyVisible, errs: c.__consoleErrors.length, sets, rawKept } });
  }

  // ───────────── AC-UC13-5 ─────────────
  {
    // (i) falla el guardado de Finanzas (Trading llega a escribirse y debe volver atrás)
    const p = await open({ trades: ds.trades.slice(0, 1), initialCapital: 4000, finance: F2 });
    const dlg = watchDialogs(p);
    await blockStorageKey(p, 'tradelog_finance');
    const memBefore = await memory(p), rawBefore = await raws(p);
    await importFile(p, writeTempJSON(fullBackup));
    const memAfter = await memory(p), rawAfter = await raws(p);
    const full = await i18nOf(p, 'storage_full_finance'), done = await i18nOf(p, 'import_done');
    const ok1 = dlg.messages.includes(full) && !dlg.messages.includes(done) && memBefore === memAfter && sameJSON(rawBefore, rawAfter) && noErrors(p);
    await close(p);
    // (ii) falla el guardado de los cambios de capital: Finanzas no llega a escribirse
    const q = await open({ trades: ds.trades.slice(0, 1), initialCapital: 4000, finance: F2 });
    const dlg2 = watchDialogs(q);
    await blockStorageKey(q, 'tradelog_capital_events');
    const memBefore2 = await memory(q), rawBefore2 = await raws(q);
    await importFile(q, writeTempJSON(fullBackup));
    const memAfter2 = await memory(q), rawAfter2 = await raws(q);
    const fullCap = await i18nOf(q, 'storage_full_capital_events'), done2 = await i18nOf(q, 'import_done');
    const ok2 = dlg2.messages.includes(fullCap) && !dlg2.messages.includes(done2) && memBefore2 === memAfter2 && sameJSON(rawBefore2, rawAfter2) && noErrors(q);
    await close(q);
    assert('AC-UC13-5', ok1 && ok2, { ok1, ok2, m1: dlg.messages.map((m) => m.slice(0, 50)), m2: dlg2.messages.map((m) => m.slice(0, 50)) });
  }

  // ───────────── AC-UC13-8 ─────────────
  {
    const raw = {
      tradelog_trades: JSON.stringify(ds.trades), tradelog_initial_cap: String(ds.INITIAL_CAPITAL),
      tradelog_capital_events: JSON.stringify([ds.EV_PAST, ds.EV_REBASE]),
      tradelog_finance: JSON.stringify(F.FINANCE), tradelog_main_tab: 'finance'
    };
    const p = await openApp(browser, ACBD_URL, { rawStorage: raw, now: NOW_TRADING });
    const diff = firstDiff(await snapshot(p), GOLD_EVENTS);
    const errs = p.__consoleErrors.filter((t) => !/Failed to load resource/i.test(t));
    const keep = await Promise.all(['tradelog_finance', 'tradelog_main_tab'].map((k) => lsRaw(p, k)));
    assert('AC-UC13-8', p.__errors.length === 0 && errs.length === 0 && diff === null && keep[0] === raw.tradelog_finance && keep[1] === 'finance',
      { pageerrors: p.__errors, errs, diff, kept: keep[1] });
    await close(p);
  }

  // ───────────── NEG2 ─────────────
  {
    const fails = [];
    // (1) JSON no válido y (2) formatos sin secciones
    const p = await open({ events: [ds.EV_PAST], finance: F.FINANCE });
    const dlg = watchDialogs(p);
    const before = await raws(p);
    await importFile(p, writeRaw('{no json'));
    const invalidJson = await i18nOf(p, 'import_invalid_json'), invalidFormat = await i18nOf(p, 'import_invalid_format');
    if (dlg.messages[dlg.messages.length - 1] !== invalidJson) fails.push(['json no válido', dlg.messages]);
    await importFile(p, writeTempJSON({}));
    if (dlg.messages[dlg.messages.length - 1] !== invalidFormat) fails.push(['{}', dlg.messages]);
    await importFile(p, writeTempJSON({ finance: [] }));
    if (dlg.messages[dlg.messages.length - 1] !== invalidFormat) fails.push(['finance: []', dlg.messages]);
    if (!sameJSON(before, await raws(p))) fails.push(['claves cambiadas tras ficheros no válidos']);
    await close(p);

    // (3) Cancelar en las tres confirmaciones
    const q = await open({ events: [ds.EV_PAST], finance: F.FINANCE });
    const dlg2 = watchDialogs(q, { accept: false });
    const before2 = await raws(q), mem2 = await memory(q);
    const old = { ...fullBackup }; delete old.finance;
    for (const payload of [{ finance: F2 }, fullBackup, old]) await importFile(q, writeTempJSON(payload));
    if (dlg2.types.filter((t) => t === 'confirm').length !== 3) fails.push(['faltan confirmaciones', dlg2.types]);
    if (!sameJSON(before2, await raws(q)) || mem2 !== await memory(q)) fails.push(['Cancelar cambia datos']);
    await close(q);

    // (4) un fichero solo de Finanzas no procesa capturas ni escribe Trading
    const r = await open({ events: [ds.EV_PAST], finance: F.FINANCE });
    watchDialogs(r);
    await r.evaluate(() => {
      window.__tradeSets = 0; window.__imgPuts = 0;
      const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { if (k === 'tradelog_trades') window.__tradeSets++; return o.apply(this, arguments); };
      const op = idbPutImage; idbPutImage = function () { window.__imgPuts++; return op.apply(this, arguments); };
    });
    await importFile(r, writeTempJSON({ finance: F2 }));
    const counters = await r.evaluate(() => [window.__tradeSets, window.__imgPuts]);
    if (counters[0] !== 0 || counters[1] !== 0) fails.push(['Finanzas sola toca Trading o capturas', counters]);
    await close(r);
    assert('NEG2', fails.length === 0, fails);
  }

  // ───────────── Regresión (AC-UC06-3 y AC-UC06-6 tras importar solo Finanzas) ─────────────
  {
    const p = await open({ events: [ds.EV_PAST, ds.EV_REBASE], finance: F.FINANCE });
    watchDialogs(p);
    const before3 = await raws(p, TRADING3);
    await importFile(p, writeTempJSON({ finance: F2 }));
    const diff = firstDiff(await snapshot(p), GOLD_EVENTS);
    await p.click('#main-btn-finance');
    await p.click('[data-account="bank"][data-month="2026-02"]');
    await p.fill('[data-account="bank"][data-month="2026-02"] input.fin-cell-input', '1234');
    await p.press('[data-account="bank"][data-month="2026-02"] input.fin-cell-input', 'Enter');
    await p.waitForTimeout(100);
    const after3 = await raws(p, TRADING3);
    assert('REGRESION-AC-UC06-3-y-6', diff === null && sameJSON(before3, after3) && noErrors(p), { diff, same: sameJSON(before3, after3) });
    await close(p);
  }

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
