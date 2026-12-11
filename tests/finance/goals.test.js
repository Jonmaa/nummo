// Pruebas de la Iteración 4 de la Fase 2: objetivos de patrimonio.
// Ejecuta: node tests/finance/goals.test.js    ("hoy" = 2026-04-15; patrimonio del último mes con datos = marzo; solo datos inventados)
const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, snapshot, firstDiff, assert, finish, watchDialogs, ds } = lib;

const GOLD_EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden-acbd4c9-events.json'), 'utf8'));
const TRADING3 = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events'];
const GOALS = [
  { id: 'g1', name: 'Corto plazo', year: 2026, target: 10000 },   // 79,50 % · faltan 2.050,00 €
  { id: 'g2', name: 'Medio plazo', year: 2027, target: 15900 },   // 50,00 % · faltan 7.950,00 €
  { id: 'g3', name: 'Conseguido',  year: 2025, target: 5000 }     // 159,00 % · conseguido
];
const withGoals = (goals) => Object.assign(F.clone(F.FINANCE), { goals });
const FIN_GOALS = withGoals(GOALS);

const txt = (page, sel) => page.$eval(sel, (e) => e.innerText.trim());
const visible = (page, sel) => page.$eval(sel, (e) => e.offsetParent !== null).catch(() => false);
const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const i18nOf = (page, key, vars) => page.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);
const sleep = (page, ms = 80) => page.waitForTimeout(ms);
const raws = (page, keys) => Promise.all(keys.map((k) => lsRaw(page, k)));
const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isOpen = (page) => page.$eval('#financeGoalModal', (m) => m.classList.contains('open'));
const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

async function openGoals(opts) {
  const p = await openFinance(opts.browser, { finance: FIN_GOALS, ...opts.o });
  await p.evaluate(() => switchFinanceTab('goals')); await sleep(p, 120);
  return p;
}
async function fillGoal(p, name, year, target) {
  await p.fill('#fin-goal-name', name);
  await p.fill('#fin-goal-year', String(year));
  await p.fill('#fin-goal-target', target);
}
// Intercepta el dibujo de los gráficos de objetivos (por lienzo) mientras se ejecuta renderFinance()
async function captureGoalCharts(page) {
  return page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const orig = { arc: proto.arc, fillText: proto.fillText, setLineDash: proto.setLineDash, stroke: proto.stroke };
    const by = {};
    const rec = (ctx) => (by[ctx.canvas.id] = by[ctx.canvas.id] || { arcs: 0, texts: [], dashes: [], dashedStrokes: [] });
    proto.arc = function () { rec(this).arcs++; return orig.arc.apply(this, arguments); };
    proto.fillText = function (t) { rec(this).texts.push(String(t)); return orig.fillText.apply(this, arguments); };
    proto.setLineDash = function (d) { rec(this).dashes.push(JSON.stringify(d)); return orig.setLineDash.apply(this, arguments); };
    proto.stroke = function () { const d = this.getLineDash(); if (d.length) rec(this).dashedStrokes.push([JSON.stringify(d), this.strokeStyle]); return orig.stroke.apply(this, arguments); };
    try { renderFinance(); } finally { Object.assign(proto, orig); }
    return by;
  });
}

(async () => {
  const browser = await launch();
  const open = (o) => openGoals({ browser, o });
  const close = (p) => p.context().close();
  const noErrors = (p) => p.__errors.length === 0;
  const card = (id) => `.fin-goal-card[data-goal="${id}"]`;

  // ───────────── AC-UC11-1 ─────────────
  {
    const p = await open({});
    const fails = [];
    await p.click('#fin-new-goal'); await sleep(p, 100);
    if (!(await isOpen(p))) fails.push('el diálogo no abre');
    const yearDefault = await p.$eval('#fin-goal-year', (i) => i.value);
    if (yearDefault !== '2026') fails.push(['año por defecto', yearDefault]);
    await fillGoal(p, 'Viaje', 2028, '20.000');
    await p.click('#fin-goal-save'); await sleep(p);
    const created = await p.evaluate(() => finance.goals.find((g) => g.name === 'Viaje'));
    if (!created || created.year !== 2028 || created.target !== 20000 || !/^[A-Za-z0-9_-]{1,40}$/.test(created.id)) fails.push(['no se creó bien', created]);
    if (await isOpen(p)) fails.push('el diálogo sigue abierto tras guardar');
    if (!(await visible(p, `${card(created ? created.id : 'x')}`))) fails.push('no aparece la tarjeta');
    // editar g1
    await p.click(`${card('g1')} .fin-goal-actions .row-action-btn:not(.danger)`); await sleep(p, 100);
    const shown = await p.$eval('#fin-goal-target', (i) => i.value);
    if (shown !== '10000,00') fails.push(['importe al editar', shown]);
    if ((await p.$eval('#fin-goal-name', (i) => i.value)) !== 'Corto plazo') fails.push('nombre al editar');
    await p.fill('#fin-goal-year', '2027');
    await p.click('#fin-goal-save'); await sleep(p);
    const g1 = await p.evaluate(() => finance.goals.find((g) => g.id === 'g1'));
    if (!g1 || g1.year !== 2027 || g1.target !== 10000 || g1.name !== 'Corto plazo') fails.push(['edición', g1]);
    // no válidos
    const raw0 = await lsRaw(p, 'tradelog_finance');
    const cases = [
      ['', 2026, '1000', 'fin_goal_invalid_name'], ['x'.repeat(61), 2026, '1000', 'fin_goal_invalid_name', true],
      ['Ok', 1999, '1000', 'fin_goal_invalid_year'], ['Ok', 2101, '1000', 'fin_goal_invalid_year'], ['Ok', 2026.5, '1000', 'fin_goal_invalid_year'],
      ['Ok', 2026, '0', 'fin_goal_invalid_target'], ['Ok', 2026, '-5', 'fin_goal_invalid_target'], ['Ok', 2026, 'abc', 'fin_goal_invalid_target'], ['Ok', 2026, '1,2,3', 'fin_goal_invalid_target']
    ];
    await p.click('#fin-new-goal'); await sleep(p, 100);
    for (const [name, year, target, key, viaScript] of cases) {
      await p.evaluate(([n, y, t]) => {
        document.getElementById('fin-goal-name').value = n; document.getElementById('fin-goal-year').value = String(y); document.getElementById('fin-goal-target').value = t;
      }, [name, year, target]);
      await p.$eval('#fin-goal-save', (b) => b.click()); await sleep(p, 40);
      if (!(await isOpen(p))) { fails.push(['el diálogo se cerró con datos no válidos', name.length, year, target]); await p.click('#fin-new-goal'); await sleep(p, 100); continue; }
      const msg = await txt(p, '#fin-goal-error'), want = await i18nOf(p, key);
      if (msg !== want) fails.push(['mensaje', name.length, year, target, msg]);
    }
    if ((await lsRaw(p, 'tradelog_finance')) !== raw0) fails.push('tradelog_finance cambió con datos no válidos');
    assert('AC-UC11-1', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC11-2 ─────────────
  {
    const p = await open({});
    const fails = [];
    const read = (id) => p.$eval(card(id), (c) => ({
      pct: c.querySelector('.fin-goal-pct').innerText.trim(),
      have: (c.querySelector('.fin-goal-have') || {}).innerText,
      missing: c.querySelector('.fin-goal-missing') ? c.querySelector('.fin-goal-missing').innerText.trim() : null,
      done: c.classList.contains('fin-goal-card--done'),
      badge: c.querySelector('.fin-goal-done-badge') ? c.querySelector('.fin-goal-done-badge').innerText.trim() : null,
      width: c.querySelector('.fin-goal-bar-fill').style.width
    }));
    const a = await read('g1'), b = await read('g2'), c = await read('g3');
    if (!(a.pct === '79,50%' && a.have === 'Tienes 7.950,00 €' && a.missing === 'Te faltan 2.050,00 €' && parseFloat(a.width) === 79.5 && !a.done)) fails.push(['g1', a]);
    if (!(b.pct === '50,00%' && b.missing === 'Te faltan 7.950,00 €' && parseFloat(b.width) === 50 && !b.done)) fails.push(['g2', b]);
    if (!(c.pct === '159,00%' && c.done && c.badge === '✓ Conseguido' && c.missing === null && parseFloat(c.width) === 100)) fails.push(['g3', c]);
    await close(p);
    const e = await open({ finance: withGoals([{ id: 'g5', name: 'Justo', year: 2026, target: 7950 }, { id: 'g6', name: 'Un céntimo menos', year: 2026, target: 7950.01 }]) });
    const edge = await e.evaluate(() => finance.goals.map((g) => { const c = document.querySelector(`.fin-goal-card[data-goal="${g.id}"]`); return { id: g.id, done: c.classList.contains('fin-goal-card--done'), missing: c.querySelector('.fin-goal-missing') ? c.querySelector('.fin-goal-missing').innerText.trim() : null, pct: c.querySelector('.fin-goal-pct').innerText.trim() }; }));
    if (!(edge[0].done && edge[0].missing === null && edge[0].pct === '100,00%')) fails.push(['límite exacto', edge[0]]);
    if (!(!edge[1].done && edge[1].missing === 'Te faltan 0,01 €')) fails.push(['un céntimo por debajo', edge[1]]);
    await close(e);
    const q = await open({ finance: Object.assign(F.clone(F.FINANCE), { months: {}, historyTotals: {}, goals: GOALS }) });
    const n = await q.$eval(card('g1'), (el) => ({ pct: el.querySelector('.fin-goal-pct').innerText.trim(), foot: el.querySelector('.fin-goal-foot').innerText.trim(), bad: /NaN|Infinity/.test(el.innerText), width: el.querySelector('.fin-goal-bar-fill').style.width }));
    if (!(n.pct === '—' && n.foot === 'Sin datos de patrimonio todavía' && !n.bad && (n.width === '0' || n.width === '0%'))) fails.push(['sin datos', n]);
    assert('AC-UC11-2', fails.length === 0 && noErrors(p) && noErrors(q), fails);
    await close(q);
  }

  // ───────────── AC-UC11-3 ─────────────
  {
    const p = await open({});
    const fails = [];
    const by = await captureGoalCharts(p);
    const mon = (id) => (by[`fin-goal-chart-${id}`] ? by[`fin-goal-chart-${id}`].texts.filter((t) => MONTHS_ES.includes(t)) : []);
    const yr = (id) => (by[`fin-goal-chart-${id}`] ? by[`fin-goal-chart-${id}`].texts.filter((t) => /^\d{4}$/.test(t)) : []);
    const g1 = by['fin-goal-chart-g1'], g2 = by['fin-goal-chart-g2'], g3 = by['fin-goal-chart-g3'];
    if (!g1 || !g2 || !g3) fails.push('falta algún gráfico');
    else {
      if (!sameJSON(mon('g1'), MONTHS_ES) || g1.arcs !== 3) fails.push(['g1', mon('g1'), g1.arcs]);
      if (!sameJSON(yr('g2'), ['2025', '2026', '2027']) || g2.arcs !== 2) fails.push(['g2', yr('g2'), g2.arcs]);
      if (!sameJSON(yr('g3'), ['2025']) || g3.arcs !== 1) fails.push(['g3', yr('g3'), g3.arcs]);
      for (const [id, g, amount] of [['g1', g1, '10.000,00 €'], ['g2', g2, '15.900,00 €'], ['g3', g3, '5.000,00 €']]) {
        if (!g.dashes.includes('[6,4]')) fails.push([id, 'sin setLineDash([6, 4])', g.dashes]);
        if (!g.texts.includes(`Objetivo ${amount}`)) fails.push([id, 'etiqueta del objetivo', g.texts.filter((t) => t.startsWith('Objetivo'))]);
      }
    }
    const pure = await p.evaluate(() => finGoalSeries(finance, finance.goals.find((g) => g.id === 'g2'), '2026-04').points);
    if (!sameJSON(pure, [{ key: '2025', value: 10000 }, { key: '2026', value: 7950 }, { key: '2027', value: null }])) fails.push(['finGoalSeries', pure]);
    assert('AC-UC11-3', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC11-4 ─────────────
  {
    const p = await open({});
    const fails = [];
    const dlg = watchDialogs(p, { accept: false });
    const raw0 = await lsRaw(p, 'tradelog_finance');
    await p.click(`${card('g2')} .row-action-btn.danger`); await sleep(p);
    const want = await i18nOf(p, 'fin_goal_delete_confirm', { name: 'Medio plazo' });
    if (!(dlg.messages.length === 1 && dlg.messages[0] === want && (await lsRaw(p, 'tradelog_finance')) === raw0)) fails.push(['cancelar', dlg.messages]);
    await close(p);

    const q = await open({});
    watchDialogs(q, { accept: true });
    await q.click(`${card('g2')} .row-action-btn.danger`); await sleep(q);
    if (!(await q.evaluate(() => !finance.goals.some((g) => g.id === 'g2'))) || (await visible(q, card('g2')))) fails.push('no se borró');
    if ((await q.$$(`.fin-goal-card`)).length !== 2) fails.push('número de tarjetas tras borrar');
    await close(q);

    const EVIL = '<b onclick=alert(1)>x</b>';
    const r = await open({ finance: withGoals([...GOALS, { id: 'g4', name: EVIL, year: 2026, target: 12000 }]) });
    const dlg2 = watchDialogs(r, { accept: false });
    const name = await txt(r, `${card('g4')} .fin-goal-name`);
    await r.click(`${card('g4')} .row-action-btn.danger`); await sleep(r);
    const bs = await r.evaluate(() => document.querySelectorAll('#fin-goals-list b').length);
    if (name !== EVIL || bs !== 0 || !(dlg2.messages[0] || '').includes(EVIL) || dlg2.messages.some((m) => m === '1')) fails.push(['XSS', name, bs, dlg2.messages.length]);
    assert('AC-UC11-4', fails.length === 0 && noErrors(p) && noErrors(q) && noErrors(r), fails);
    await close(r);
  }

  // ───────────── AC-UC11-5 ─────────────
  {
    const p = await open({});
    const fails = [];
    await p.evaluate(() => toggleHideBalance()); await sleep(p, 120);
    const g1 = await p.$eval(card('g1'), (c) => ({
      meta: c.querySelector('.fin-goal-meta').innerText.trim(), have: c.querySelector('.fin-goal-have').innerText.trim(),
      missing: c.querySelector('.fin-goal-missing').innerText.trim(), pct: c.querySelector('.fin-goal-pct').innerText.trim()
    }));
    if (!(g1.meta.includes('Objetivo ***') && g1.have === 'Tienes ***' && g1.missing === 'Te faltan ***' && g1.pct === '79,50%')) fails.push(['tarjeta', g1]);
    if (/€/.test(await p.$eval('#fin-goals-list', (l) => l.innerText))) fails.push('queda un importe visible');
    const by = await captureGoalCharts(p);
    const bad = [];
    Object.entries(by).forEach(([id, g]) => g.texts.forEach((t) => { if (!MONTHS_ES.includes(t) && !/^\d{4}$/.test(t) && t !== '***' && t !== 'Objetivo ***') bad.push([id, t]); }));
    if (bad.length) fails.push(['etiquetas del gráfico', bad]);
    if (!Object.values(by).every((g) => g.texts.includes('Objetivo ***') && g.texts.includes('***'))) fails.push('faltan *** en algún gráfico');
    assert('AC-UC11-5', fails.length === 0 && noErrors(p), fails);
    await close(p);
  }

  // ───────────── AC-UC11-7 ─────────────
  {
    const p = await open({ finance: withGoals([]) });
    const ok = (await visible(p, '#fin-goals-empty')) && (await txt(p, '#fin-goals-empty')) === (await i18nOf(p, 'fin_goals_empty'))
      && (await p.$eval('#fin-goals-list', (l) => l.children.length)) === 0 && (await visible(p, '#fin-new-goal'));
    assert('AC-UC11-7', ok && noErrors(p), {});
    await close(p);
  }

  // ───────────── NEG4 ─────────────
  {
    const fails = [];
    const p = await open({ events: [ds.EV_PAST] });
    watchDialogs(p, { accept: true });
    const before3 = await raws(p, TRADING3);
    // (2) Escape cierra sin guardar
    const rawA = await lsRaw(p, 'tradelog_finance');
    await p.click('#fin-new-goal'); await sleep(p, 100);
    await fillGoal(p, 'No guardar', 2030, '1000');
    await p.keyboard.press('Escape'); await sleep(p, 100);
    if (await isOpen(p)) fails.push('Escape no cierra el diálogo');
    if ((await lsRaw(p, 'tradelog_finance')) !== rawA) fails.push('Escape guardó algo');
    // (3) Enter dos veces seguidas = un solo objetivo
    const n0 = await p.evaluate(() => finance.goals.length);
    await p.click('#fin-new-goal'); await sleep(p, 100);
    await fillGoal(p, 'Doble Enter', 2030, '1000');
    await p.focus('#fin-goal-target');
    await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await sleep(p, 120);
    const n1 = await p.evaluate(() => finance.goals.filter((g) => g.name === 'Doble Enter').length);
    if (n1 !== 1) fails.push(['doble Enter', n1]);
    // (4) guardar con el diálogo cerrado no hace nada
    const rawB = await lsRaw(p, 'tradelog_finance');
    await p.evaluate(() => saveFinanceGoal()); await sleep(p, 60);
    if ((await lsRaw(p, 'tradelog_finance')) !== rawB) fails.push('saveFinanceGoal con el diálogo cerrado cambió datos');
    // (6) Enter sobre "Cancelar" cancela, no guarda
    await p.click('#fin-new-goal'); await sleep(p, 100);
    await fillGoal(p, 'Cancelado con Enter', 2030, '1000');
    await p.focus('#fin-goal-cancel'); await p.keyboard.press('Enter'); await sleep(p, 100);
    if (await isOpen(p) || (await p.evaluate(() => finance.goals.some((g) => g.name === 'Cancelado con Enter')))) fails.push('Enter sobre Cancelar guardó o no cerró');
    // (5) regresión: crear, editar y borrar no toca Trading
    await p.click(`${card('g1')} .fin-goal-actions .row-action-btn:not(.danger)`); await sleep(p, 100);
    await p.fill('#fin-goal-name', 'Editado'); await p.click('#fin-goal-save'); await sleep(p);
    await p.click(`${card('g3')} .row-action-btn.danger`); await sleep(p);
    if (!sameJSON(before3, await raws(p, TRADING3))) fails.push('claves de Trading modificadas');
    if (n0 !== 3) fails.push(['objetivos iniciales', n0]);
    await close(p);
    const q = await open({ events: [ds.EV_PAST, ds.EV_REBASE], now: '2026-10-08T12:00:00', mainTab: 'trading' });
    const diff = firstDiff(await snapshot(q), GOLD_EVENTS);
    if (diff !== null) fails.push(['foto de Trading', diff]);
    await close(q);
    assert('NEG4', fails.length === 0 && noErrors(p), fails);
  }

  // ───────────── VIS4 ─────────────
  {
    const p = await open({});
    const cs = (sel, props) => p.$eval(sel, (e, pr) => { const s = getComputedStyle(e); return pr.map((k) => s[k]); }, props);
    const bar = await cs(`${card('g1')} .fin-goal-bar`, ['height']);
    const fill = await cs(`${card('g1')} .fin-goal-bar-fill`, ['backgroundColor']);
    const fillDone = await cs(`${card('g3')} .fin-goal-bar-fill`, ['backgroundColor']);
    const pct = await cs(`${card('g1')} .fin-goal-pct`, ['fontFamily', 'fontSize']);
    const by = await captureGoalCharts(p);
    const dashed = Object.values(by).every((g) => g.dashedStrokes.some(([d, c]) => d === '[6,4]' && c.toLowerCase() === '#9a9a9a'));
    assert('VIS4', bar[0] === '8px' && fill[0] === 'rgb(201, 162, 75)' && fillDone[0] === 'rgb(87, 185, 138)'
      && pct[0].includes('IBM Plex Mono') && pct[1] === '26px' && dashed, { bar, fill, fillDone, pct, dashed, by: Object.keys(by) });
    await close(p);
  }

  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
