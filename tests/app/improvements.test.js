// Fase 2, iteración 6 — mejoras de la app: pantalla pequeña, teclado, accesibilidad y datos más robustos.
// Ejecuta: node tests/app/improvements.test.js
//   "Hoy" = 2026-10-08 12:00 en Trading y 2026-04-15 12:00 en Finanzas (como en sus conjuntos de datos). Solo datos inventados.
const fs = require('fs');
const path = require('path');
const lib = require('../finance/lib');
const F = require('../finance/fixtures/finance-dataset');
const { launch, openFinance, snapshot, firstDiff, assert, finish, watchDialogs, writeTempJSON, importFile, ds } = lib;

const GOLD_EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'finance', 'fixtures', 'golden-acbd4c9-events.json'), 'utf8'));
const TRADING_NOW = '2026-10-08T12:00:00';
const FIN_NOW = F.FIN_NOW;
const PNG_1X1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const NOTES_ID = 1001, IMAGE_ID = 1002;

// Trading de la Fase 1 + una nota (1001) y una captura (1002)
const TRADES = ds.trades.map((t) => (t.id === NOTES_ID ? { ...t, notes: 'Nota de prueba' } : t.id === IMAGE_ID ? { ...t, image: PNG_1X1 } : { ...t }));
const FIN = Object.assign(F.clone(F.FINANCE), { goals: [{ id: 'g1', name: 'Meta de ejemplo', year: 2026, target: 12000 }] });

const sleep = (p, ms = 120) => p.waitForTimeout(ms);
const MOBILE = { width: 390, height: 844 };
const SMALL = { width: 360, height: 740 };   // otro móvil habitual: AC-UC15-1 también aquí
const DESKTOP = { width: 1280, height: 800 };
const SCREENS = [
  ['journal', 'trading'], ['stats', 'trading'], ['calendar', 'trading'],
  ['patrimony', 'finance'], ['evolution', 'finance'], ['investments', 'finance'], ['goals', 'finance']
];

async function openScreen(browser, name, area, viewport) {
  const p = area === 'trading'
    ? await openFinance(browser, { mainTab: 'trading', trades: TRADES, events: [ds.EV_PAST], now: TRADING_NOW, viewport })
    : await openFinance(browser, { finance: FIN, mainTab: 'finance', trades: TRADES, now: FIN_NOW, viewport });
  if (area === 'trading') await p.evaluate((n) => switchTab(n), name);
  else await p.click('#fin-btn-' + name);
  await sleep(p, 250);
  return p;
}

const lsAll = (p) => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function guard(id, fn) { try { await fn(); } catch (e) { assert(id, false, 'excepción: ' + (e && e.message || e)); } }

(async () => {
  const browser = await launch();
  const allErrors = [];
  const track = (p, label) => { p.__label = label; return p; };
  const close = async (p) => { if (p.__errors.length) allErrors.push([p.__label, p.__errors]); await p.context().close(); };

  // ───────────── Medidas a 390 px en las 7 pantallas ─────────────
  const mobile = {}, small = {};
  for (const [vp, store, label] of [[MOBILE, mobile, '390'], [SMALL, small, '360']])
  for (const [name, area] of SCREENS) {
    const p = track(await openScreen(browser, name, area, vp), name + '-' + label);
    store[name] = await p.evaluate(() => {
      const sel = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '');
      // lo que sobresale de la pantalla y no está dentro de algo que se desplaza por sí solo (tablas y calendario) ni de una ventana fija
      const scrolls = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (['auto', 'scroll', 'hidden'].includes(cs.overflowX) || cs.position === 'fixed') return true; } return false; };
      const wider = [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().right > innerWidth + 0.5 && !scrolls(e));
      const hdr = document.querySelector('.header').getBoundingClientRect();
      const hdrBtns = [...document.querySelectorAll('.header-meta > button, .header-meta > .backup-menu > button')].map((b) => { const r = b.getBoundingClientRect(); return { id: b.id || b.textContent.trim().slice(0, 12), left: r.left, right: r.right }; });
      const navBtns = [...document.querySelectorAll('.tab-btn, #main-btn-finance, #main-btn-trading, .fin-tab-btn')].filter((b) => b.offsetParent !== null).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, left: r.left, right: r.right }; });
      return { scrollWidth: document.documentElement.scrollWidth, inner: innerWidth, widest: wider.slice(0, 3).map(sel), headerH: hdr.height, hdrBtns, navBtns };
    });
    await close(p);
  }

  await guard('AC-UC15-1', async () => {
    const bad = [...Object.entries(mobile), ...Object.entries(small)].filter(([, m]) => m.scrollWidth > m.inner).map(([n, m]) => [n, m.inner, m.scrollWidth, m.widest]);
    assert('AC-UC15-1', bad.length === 0, bad);
  });

  await guard('AC-UC15-2', async () => {
    const bad = [];
    for (const [n, m] of Object.entries(mobile)) {
      if (m.headerH > 150) bad.push([n, 'cabecera', m.headerH]);
      m.hdrBtns.forEach((b) => { if (b.left < 0 || b.right > 390) bad.push([n, b]); });
    }
    assert('AC-UC15-2', bad.length === 0, bad);
  });

  await guard('AC-UC15-3', async () => {
    const bad = [];
    for (const [n, m] of Object.entries(mobile)) m.navBtns.forEach((b) => { if (b.left < 0 || b.right > 390) bad.push([n, b]); });
    // y se puede pulsar cada pestaña
    for (const [area, name] of [['trading', 'journal'], ['finance', 'patrimony']]) {
      const p = track(await openScreen(browser, name, area, MOBILE), 'click-' + area);
      const ids = await p.evaluate(() => [...document.querySelectorAll('.tab-btn, #main-btn-finance, #main-btn-trading, .fin-tab-btn')].filter((b) => b.offsetParent !== null).map((b) => b.id));
      for (const id of ids) {
        try { await p.click('#' + id, { timeout: 3000 }); } catch (e) { bad.push([area, id, 'no se puede pulsar']); continue; }
        const sel = await p.$eval('#' + id, (b) => b.getAttribute('aria-selected'));
        if (sel !== 'true') bad.push([area, id, 'aria-selected', sel]);
        // al pasar a la otra área, las pestañas de esa área son las que se ven: volvemos a la de partida
        await p.evaluate((a) => switchMainTab(a, false), area);
      }
      await close(p);
    }
    assert('AC-UC15-3', bad.length === 0, bad);
  });

  await guard('AC-UC15-4', async () => {
    const p = track(await openScreen(browser, 'stats', 'trading', MOBILE), 'stats-cards');
    const r = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('#tab-stats .stat-card')].filter((c) => c.offsetParent !== null);
      const rects = cards.map((c) => c.getBoundingClientRect());
      const cut = [...document.querySelectorAll('#tab-stats .stat-value')].filter((v) => v.offsetParent !== null && v.scrollWidth > v.clientWidth).map((v) => v.id || v.className);
      return { n: cards.length, tops: rects.map((x) => Math.round(x.top)), widths: rects.map((x) => Math.round(x.width)), cut };
    });
    const increasing = r.tops.every((t, i) => i === 0 || t > r.tops[i - 1]);
    assert('AC-UC15-4', r.n >= 6 && increasing && r.widths.every((w) => w >= 300) && r.cut.length === 0, r);
    await close(p);
  });

  await guard('AC-UC15-5', async () => {
    const p = track(await openScreen(browser, 'stats', 'trading', DESKTOP), 'stats-1280');
    const r = await p.evaluate(() => {
      const hdr = document.querySelector('.header').getBoundingClientRect();
      const btns = [...document.querySelectorAll('.header-meta > button, .header-meta > .backup-menu > button')].map((b) => Math.round(b.getBoundingClientRect().top));
      const groups = [...document.querySelectorAll('#tab-stats .stat-group')].map((g) => Math.round(g.getBoundingClientRect().top));
      const cols = getComputedStyle(document.querySelector('.perf-split')).gridTemplateColumns.split(' ').length;
      return { headerH: hdr.height, btnTops: btns, groupTops: groups, cols };
    });
    const flat = (a) => a.length > 0 && Math.max(...a) - Math.min(...a) <= 2;
    assert('AC-UC15-5', r.headerH <= 80 && flat(r.btnTops) && r.groupTops.length === 3 && flat(r.groupTops) && r.cols === 2, r);
    await close(p);
  });

  // ───────────── Teclado ─────────────
  await guard('AC-UC16-1', async () => {
    const bad = [];
    const openCount = (p) => p.evaluate(() => document.querySelectorAll('.modal-overlay.open').length + (document.getElementById('lightbox').classList.contains('open') ? 1 : 0));
    const t = track(await openScreen(browser, 'journal', 'trading', DESKTOP), 'esc-trading');
    watchDialogs(t, { accept: true });
    const openers = [
      ['addModal', () => openAddModal()], ['notesModal', () => showNotes(1001)], ['capitalModal', () => configurarCapital()],
      ['capitalUpdateModal', () => abrirActualizarCapital()]
    ];
    for (const [id, fn] of openers) {
      await t.evaluate(fn); await sleep(t, 150);
      if (!(await t.$eval('#' + id, (m) => m.classList.contains('open')))) { bad.push([id, 'no se abrió']); continue; }
      await t.keyboard.press('Escape'); await sleep(t, 120);
      if ((await openCount(t)) !== 0) bad.push([id, 'sigue abierta']);
    }
    // la imagen ampliada
    await t.evaluate(() => openLightbox(1002));
    await t.waitForFunction(() => document.getElementById('lightbox').classList.contains('open'), null, { timeout: 5000 }).catch(() => bad.push('lightbox no se abrió'));
    await t.keyboard.press('Escape'); await sleep(t, 120);
    if ((await openCount(t)) !== 0) bad.push(['lightbox', 'sigue abierta']);
    // dos a la vez: primero la imagen, luego la ventana
    await t.evaluate(() => openAddModal()); await t.evaluate(() => openLightbox(1002));
    await t.waitForFunction(() => document.getElementById('lightbox').classList.contains('open'), null, { timeout: 5000 }).catch(() => bad.push('lightbox 2 no se abrió'));
    await t.keyboard.press('Escape'); await sleep(t, 120);
    const afterFirst = await t.evaluate(() => ({ lb: document.getElementById('lightbox').classList.contains('open'), add: document.getElementById('addModal').classList.contains('open') }));
    if (afterFirst.lb || !afterFirst.add) bad.push(['primer Esc', afterFirst]);
    await t.keyboard.press('Escape'); await sleep(t, 120);
    if ((await openCount(t)) !== 0) bad.push(['segundo Esc', 'sigue abierta']);
    // dos ventanas a la vez: Esc cierra la de arriba (la última del documento) y deja la otra
    await t.evaluate(() => { openAddModal(); abrirActualizarCapital(); }); await sleep(t, 150);
    await t.keyboard.press('Escape'); await sleep(t, 120);
    const two = await t.evaluate(() => ({ add: document.getElementById('addModal').classList.contains('open'), upd: document.getElementById('capitalUpdateModal').classList.contains('open') }));
    if (!two.add || two.upd) bad.push(['dos ventanas, primer Esc', two]);
    await t.keyboard.press('Escape'); await sleep(t, 120);
    if ((await openCount(t)) !== 0) bad.push(['dos ventanas, segundo Esc', 'sigue abierta']);
    await close(t);

    const f = track(await openScreen(browser, 'goals', 'finance', DESKTOP), 'esc-finance');
    watchDialogs(f, { accept: true });
    for (const [id, fn] of [['financeAccountsModal', () => openFinanceAccounts()], ['financeGoalModal', () => openFinanceGoal(null)], ['financeGoalModal', () => openFinanceGoal('g1')]]) {
      await f.evaluate(fn); await sleep(f, 150);
      if (!(await f.$eval('#' + id, (m) => m.classList.contains('open')))) { bad.push([id, 'no se abrió']); continue; }
      await f.keyboard.press('Escape'); await sleep(f, 120);
      if ((await openCount(f)) !== 0) bad.push([id, 'sigue abierta']);
    }
    await close(f);
    assert('AC-UC16-1', bad.length === 0, bad);
  });

  await guard('AC-UC16-2', async () => {
    const bad = [];
    // solo botones que se ven (los ocultos con display:none o las ventanas cerradas no llegan a los lectores de pantalla)
    const scan = (p, label) => p.evaluate((lb) => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && b.innerText.trim() === '' && !(b.getAttribute('aria-label') || '').trim()).map((b) => lb + ': ' + (b.id || b.className || b.outerHTML.slice(0, 60))), label);
    for (const [name, area] of SCREENS) {
      const p = track(await openScreen(browser, name, area, DESKTOP), 'names-' + name);
      watchDialogs(p, { accept: true });
      bad.push(...await scan(p, name));
      if (area === 'trading') { await p.evaluate(() => abrirActualizarCapital()); await sleep(p, 150); bad.push(...await scan(p, name + '+capital')); }
      else if (name === 'patrimony') { await p.evaluate(() => openFinanceAccounts()); await sleep(p, 150); bad.push(...await scan(p, name + '+cuentas')); }
      else if (name === 'goals') { await p.evaluate(() => openFinanceGoal('g1')); await sleep(p, 150); bad.push(...await scan(p, name + '+objetivo')); }
      await close(p);
    }
    assert('AC-UC16-2', bad.length === 0, bad);
  });

  await guard('AC-UC16-3', async () => {
    const bad = [];
    const p = track(await openScreen(browser, 'journal', 'trading', DESKTOP), 'roles');
    const groups = [['.tab-nav:not(.fin-tab-nav)', '.tab-btn', 'trading-tabs'], ['#main-nav', '.main-nav-btn', 'main'], ['.fin-tab-nav', '.fin-tab-btn', 'fin']];
    const state = () => p.evaluate((gs) => gs.map(([nav, btn, label]) => {
      const n = document.querySelector(nav);
      const bs = [...n.querySelectorAll(btn)];
      return { label, role: n.getAttribute('role'), roles: bs.map((b) => b.getAttribute('role')), selected: bs.filter((b) => b.getAttribute('aria-selected') === 'true').map((b) => b.id), active: bs.filter((b) => b.classList.contains('active')).map((b) => b.id), all: bs.map((b) => b.getAttribute('aria-selected')) };
    }), groups);
    const check = (s, when) => s.forEach((g) => {
      if (g.role !== 'tablist' || !g.roles.every((r) => r === 'tab') || g.selected.length !== 1 || !sameJSON(g.selected, g.active) || !g.all.every((v) => v === 'true' || v === 'false')) bad.push([when, g]);
    });
    check(await state(), 'inicio');
    await p.click('#btn-stats'); await p.click('#main-btn-finance'); await p.click('#fin-btn-goals');
    const s2 = await state(); check(s2, 'tras pulsar');
    if (!sameJSON(s2.map((g) => g.selected), [['btn-stats'], ['main-btn-finance'], ['fin-btn-goals']])) bad.push(['no se movió aria-selected', s2.map((g) => g.selected)]);
    await p.click('#main-btn-trading'); await p.click('#btn-calendar'); await p.click('#main-btn-finance'); await p.click('#fin-btn-evolution');
    const s3 = await state(); check(s3, 'tras volver');
    if (!sameJSON(s3.map((g) => g.selected), [['btn-calendar'], ['main-btn-finance'], ['fin-btn-evolution']])) bad.push(['segunda ronda', s3.map((g) => g.selected)]);
    await close(p);
    // y al cargar con Finanzas como pestaña guardada
    const q = track(await openFinance(browser, { finance: FIN, mainTab: 'finance', now: FIN_NOW }), 'roles-saved');
    const sel = await q.evaluate(() => ({ f: document.getElementById('main-btn-finance').getAttribute('aria-selected'), t: document.getElementById('main-btn-trading').getAttribute('aria-selected') }));
    if (sel.f !== 'true' || sel.t !== 'false') bad.push(['pestaña guardada', sel]);
    await close(q);
    assert('AC-UC16-3', bad.length === 0, bad);
  });

  await guard('AC-UC16-4', async () => {
    const bad = [];
    for (const [name, area] of [['journal', 'trading'], ['stats', 'trading'], ['calendar', 'trading'], ['patrimony', 'finance']]) {
      const p = track(await openScreen(browser, name, area, DESKTOP), 'focus-' + name);
      await p.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
      let seen = 0;
      for (let i = 0; i < 25; i++) {
        await p.keyboard.press('Tab');
        const r = await p.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const rect = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          let hidden = cs.visibility === 'hidden' || rect.width === 0 || rect.height === 0;
          for (let n = el; n && !hidden; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) hidden = true; }
          return { hidden, id: el.id || el.tagName.toLowerCase() + '.' + el.className, width: parseFloat(cs.outlineWidth), style: cs.outlineStyle };
        });
        if (!r) continue;
        seen++;
        if (!r.hidden && !(r.width >= 2 && r.style !== 'none')) bad.push([name, i, r]);
        if (r.hidden) bad.push([name, i, 'el foco está en algo invisible', r.id]);
      }
      if (seen < 8) bad.push([name, 'casi no hay elementos con foco', seen]);
      await close(p);
    }
    assert('AC-UC16-4', bad.length === 0, bad.slice(0, 6));
  });

  // ───────────── Datos más robustos ─────────────
  const evOf = (id, date, capital, adjustment) => ({ id, date, capital, adjustment, rebase: false });
  const VALID_DATES = ['2028-02-29', '2026-12-31', '2000-02-29'];
  const INVALID_DATES = ['2026-13-99', '2026-02-30', '2026-00-10', '2026-04-31', '2026-02-29', '1900-02-29', '2026-1-05', 'no es fecha'];

  await guard('AC-UC17-1', async () => {
    const bad = [];
    const evs = [...VALID_DATES, ...INVALID_DATES].map((d, i) => evOf(10 + i, d, 6000, 100));
    // (a) la función
    const p = track(await openFinance(browser, { now: TRADING_NOW, mainTab: 'trading', trades: TRADES }), 'fechas-fn');
    const kept = await p.evaluate((l) => sanitizeCapitalEvents(l).map((e) => e.date), evs);
    if (!sameJSON(kept, [...VALID_DATES].sort())) bad.push(['sanitize', kept]);
    await close(p);
    // (b) sembrando el almacenamiento
    const q = track(await openFinance(browser, { now: TRADING_NOW, mainTab: 'trading', trades: TRADES, events: evs }), 'fechas-ls');
    await q.evaluate(() => abrirActualizarCapital()); await sleep(q, 150);
    const listed = await q.$$eval('.capital-event-row', (rows) => rows.length);
    if (listed !== VALID_DATES.length) bad.push(['lista en pantalla', listed]);
    await close(q);
    // (c) importando una copia de seguridad
    const r = track(await openFinance(browser, { now: TRADING_NOW, mainTab: 'trading', trades: TRADES }), 'fechas-import');
    watchDialogs(r, { accept: true });
    await importFile(r, writeTempJSON({ app: 'Trading Diary', exportedAt: new Date().toISOString(), initialCapital: 5000, capitalEvents: evs, trades: ds.trades }));
    const imported = await r.evaluate(() => capitalEvents.map((e) => e.date));
    if (!sameJSON(imported, [...VALID_DATES].sort())) bad.push(['importación', imported]);
    await close(r);
    assert('AC-UC17-1', bad.length === 0, bad);
  });

  await guard('AC-UC17-2', async () => {
    const bad = [];
    const dup = [evOf(5, '2026-09-10', 6000, 660), evOf(5, '2026-09-20', 7000, 1000)];
    const check = async (p, label) => {
      const s = await p.evaluate(() => ({ n: capitalEvents.length, ids: capitalEvents.map((e) => e.id), caps: capitalEvents.map((e) => e.capital), cur: currentCapital() }));
      if (!(s.n === 2 && new Set(s.ids).size === 2 && s.ids[0] === 5 && s.ids[1] === 6 && sameJSON(s.caps, [6000, 7000]))) bad.push([label, 'ids', s]);
      if (Math.abs(s.cur - (5000 + 660 + 1000 + 340)) > 1e-9) bad.push([label, 'capital actual', s.cur]);
      // borrar el segundo desde su botón
      await p.evaluate(() => abrirActualizarCapital()); await sleep(p, 150);
      await p.click('.capital-event-row[data-event-id="6"] button'); await sleep(p, 250);
      const after = await p.evaluate(() => capitalEvents.map((e) => [e.id, e.capital]));
      if (!sameJSON(after, [[5, 6000]])) bad.push([label, 'tras borrar el segundo', after]);
    };
    const p = track(await openFinance(browser, { now: TRADING_NOW, mainTab: 'trading', trades: TRADES, events: dup }), 'ids-ls');
    watchDialogs(p, { accept: true });
    await check(p, 'almacenamiento');
    await close(p);
    const q = track(await openFinance(browser, { now: TRADING_NOW, mainTab: 'trading', trades: TRADES }), 'ids-import');
    watchDialogs(q, { accept: true });
    await importFile(q, writeTempJSON({ app: 'Trading Diary', exportedAt: new Date().toISOString(), initialCapital: 5000, capitalEvents: dup, trades: ds.trades }));
    await check(q, 'importación');
    await close(q);
    assert('AC-UC17-2', bad.length === 0, bad);
  });

  await guard('NEG7', async () => {
    const bad = [];
    // (1) abrir pantallas, Esc y tabular no escribe nada
    const p = track(await openFinance(browser, { finance: FIN, mainTab: 'trading', trades: TRADES, events: [ds.EV_PAST], now: TRADING_NOW }), 'neg7');
    const before = await lsAll(p);
    for (const t of ['stats', 'calendar', 'journal']) { await p.evaluate((x) => switchTab(x), t); await sleep(p, 100); }
    for (let i = 0; i < 12; i++) await p.keyboard.press('Tab');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');   // (2) sin ventanas abiertas: no hace nada
    await sleep(p, 100);
    const after = await lsAll(p);
    if (!sameJSON(before, after)) bad.push(['almacenamiento cambió', Object.keys(after).filter((k) => before[k] !== after[k])]);
    if (p.__errors.length) bad.push(['pageerror', p.__errors]);
    await close(p);
    // (3) la foto de Trading no cambia (acbd4c9)
    const q = track(await openFinance(browser, { mainTab: 'trading', trades: ds.trades, events: [ds.EV_PAST, ds.EV_REBASE], now: TRADING_NOW, finance: FIN }), 'neg7-golden');
    const diff = firstDiff(await snapshot(q), GOLD_EVENTS);
    if (diff !== null) bad.push(['foto de Trading', diff]);
    await close(q);
    assert('NEG7', bad.length === 0, bad);
  });

  await guard('VIS6', async () => {
    // las 7 pantallas a 390 px y las de Trading a 1280 px se abrieron sin errores de la página
    const q = track(await openScreen(browser, 'stats', 'trading', DESKTOP), 'vis-stats-1280'); await close(q);
    const j = track(await openScreen(browser, 'journal', 'trading', DESKTOP), 'vis-journal-1280'); await close(j);
    // los gráficos de Finanzas no cortan sus etiquetas del eje X por el borde (antes se perdía parte de la última: "Mar 2…")
    const bad = [];
    for (const [vp, label] of [[MOBILE, '390'], [DESKTOP, '1280']]) {
      for (const tab of ['evolution', 'goals']) {
        const c = track(await openScreen(browser, tab, 'finance', vp), `vis-chart-${tab}-${label}`);
        const cut = await c.evaluate(() => {
          const out = [];
          const orig = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (txt, x, y) {
            if (this.textBaseline === 'top' && this.textAlign === 'center') {
              const w = this.measureText(String(txt)).width, W = this.canvas.clientWidth;
              if (x - w / 2 < -0.01 || x + w / 2 > W + 0.01) out.push([String(txt), Math.round(x - w / 2), Math.round(x + w / 2), W]);
            }
            return orig.apply(this, arguments);
          };
          renderFinance();
          CanvasRenderingContext2D.prototype.fillText = orig;
          return out;
        });
        if (cut.length) bad.push([tab, label, cut]);
        await close(c);
      }
    }
    assert('VIS6', allErrors.length === 0 && bad.length === 0, { allErrors, bad });
  });

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
