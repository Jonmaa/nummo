// Prueba AC-UC06-7: las 84 claves de texto de Finanzas (83 de la Fase 2; luego −5 de la vinculación Trading→Finanzas, +9 de IBKR→Trading, «Eliminar mes» y el quesito, y −3 del tipo manual) existen en español, no quedan marcadores {…} sin
// sustituir en pantalla y los rótulos de pestañas, tarjetas y botones son los de su clave.
// Ejecuta: node tests/finance/texts.test.js   ("hoy" = 2026-10-15; solo datos inventados; el servicio del tipo de cambio se simula)
const fs = require('fs');
const lib = require('./lib');
const F = require('./fixtures/finance-dataset');
const { launch, openFinance, assert, finish, watchDialogs } = lib;

const FIN_NOW = '2026-10-15T12:00:00';
const FX_OK = { date: '2026-10-15', base: 'USD', quote: 'EUR', rate: 0.9 };
const sleep = (p, ms = 100) => p.waitForTimeout(ms);
const i18nOf = (p, key, vars) => p.evaluate(([k, v]) => i18n(k, v), [key, vars || undefined]);

// Conjunto con una cuenta vinculada, un objetivo y datos en septiembre y octubre
function dataset() {
  const f = F.clone(F.FINANCE);
  f.accounts.find((a) => a.id === 'etf').linked = true;
  f.months['2026-09'] = { bank: 1000, 'broker-cash': 300, cash: 100, gold: 3000, etf: 4000, crypto: 500, loan: 400 };
  f.months['2026-10'] = { bank: 1100, 'broker-cash': 310, cash: 100, gold: 3100, etf: 4100, crypto: 520, loan: 390 };
  f.goals = [{ id: 'g1', name: 'Meta de ejemplo', year: 2026, target: 12000 }];
  return f;
}

async function open(browser, { fx = 'ok', hide = false } = {}) {
  const p = await openFinance(browser, {
    finance: dataset(), now: FIN_NOW,
    beforeLoad: async (page) => {
      await page.route('https://api.frankfurter.dev/**', (route) => fx === 'ok'
        ? route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(FX_OK) })
        : route.abort());
    }
  });
  await p.waitForFunction(() => !fxState.inFlight, null, { timeout: 15000 });
  await sleep(p, 150);
  if (hide) { await p.evaluate(() => toggleHideBalance()); await sleep(p, 100); }
  return p;
}

// Texto visible de Finanzas con cada subpestaña activa y con los diálogos abiertos
async function visibleTexts(p) {
  const out = [];
  for (const tab of ['patrimony', 'evolution', 'investments', 'goals']) {
    await p.evaluate((t) => switchFinanceTab(t), tab); await sleep(p, 120);
    out.push([tab, await p.$eval('#area-finance', (e) => e.innerText)]);
  }
  await p.evaluate(() => openFinanceAccounts()); await sleep(p, 120);
  out.push(['modal cuentas', await p.$eval('#financeAccountsModal', (e) => e.innerText)]);
  await p.evaluate(() => closeFinanceAccounts());
  await p.evaluate(() => switchFinanceTab('goals')); await sleep(p, 80);
  await p.evaluate(() => openFinanceGoal(null)); await sleep(p, 120);
  out.push(['modal objetivo nuevo', await p.$eval('#financeGoalModal', (e) => e.innerText)]);
  await p.evaluate(() => closeFinanceGoal());
  await p.evaluate(() => openFinanceGoal('g1')); await sleep(p, 120);
  out.push(['modal objetivo editar', await p.$eval('#financeGoalModal', (e) => e.innerText)]);
  await p.evaluate(() => closeFinanceGoal());
  return out;
}

(async () => {
  const browser = await launch();

  // ───────────── AC-UC06-7 ─────────────
  const fails = [];
  const p = await open(browser);
  watchDialogs(p, { accept: true });

  // (1) las claves: exactamente 84, todas con texto propio
  const keyInfo = await p.evaluate(() => {
    const keys = Object.keys(I18N.es).filter((k) => /^(main_tab_|fin_)/.test(k) || k === 'import_confirm_finance' || k === 'import_confirm_both');
    return { keys, bad: keys.filter((k) => typeof I18N.es[k] !== 'string' || I18N.es[k].trim() === '' || I18N.es[k] === k) };
  });
  if (keyInfo.keys.length !== 84) fails.push(['número de claves', keyInfo.keys.length]);
  if (keyInfo.bad.length) fails.push(['claves vacías o iguales a su nombre', keyInfo.bad]);

  // (2) toda clave citada literalmente con i18n('…') en el código existe
  const src = fs.readFileSync((process.env.JOURNAL_FILE || require('path').resolve(__dirname, '..', '..', 'journal.html')), 'utf8');
  const cited = [...new Set([...src.matchAll(/i18n\('([a-z0-9_]+)'\s*[,)]/g)].map((m) => m[1]))];
  const missing = await p.evaluate((ks) => ks.filter((k) => !(k in I18N.es)), cited);
  if (missing.length) fails.push(['claves citadas sin texto', missing]);
  // y las dinámicas conocidas (grupos, pestañas)
  const dyn = await p.evaluate(() => ['liquidity', 'investments', 'debt'].map((g) => 'fin_group_' + g).filter((k) => !(k in I18N.es)));
  if (dyn.length) fails.push(['claves de grupo sin texto', dyn]);

  // (3) ningún marcador {…} sin sustituir en pantalla (normal, con importes ocultos y con el servicio caído)
  for (const [label, opts] of [['normal', {}], ['oculto', { hide: true }], ['servicio caído', { fx: 'abort' }]]) {
    const q = label === 'normal' ? p : await open(browser, opts);
    if (q !== p) watchDialogs(q, { accept: true });
    for (const [where, text] of await visibleTexts(q)) {
      if (/[{}]/.test(text)) fails.push([label, where, text.match(/.{0,20}[{}].{0,20}/)[0]]);
      if (!text.trim()) fails.push([label, where, 'texto vacío']);
    }
    if (q !== p) await q.context().close();
  }

  // (4) los rótulos son el texto de su clave (las pestañas ya no llevan emoji; algunos botones sí llevan su símbolo)
  await p.evaluate(() => switchFinanceTab('patrimony')); await sleep(p, 100);
  const expected = [
    ['#main-btn-finance', '', 'main_tab_finance'], ['#main-btn-trading', '', 'main_tab_trading'],
    ['#fin-btn-patrimony', '', 'fin_tab_patrimony'], ['#fin-btn-evolution', '', 'fin_tab_evolution'],
    ['#fin-btn-investments', '', 'fin_tab_investments'], ['#fin-btn-goals', '', 'fin_tab_goals'],
    ['#fin-label-patrimony', '', 'fin_row_patrimony'], ['#fin-label-liquidity', '', 'fin_card_liquidity'], ['#fin-label-increment', '', 'fin_card_increment'],
    ['#fin-manage-accounts', '⚙ ', 'fin_manage_accounts'], ['#fin-evolution-title', '', 'fin_evolution_title'],
    ['#fin-investments-title', '', 'fin_investments_title'], ['#fin-goals-title', '', 'fin_goals_title'],
    ['#fin-new-goal', '＋ ', 'fin_new_goal'], ['#fin-accounts-title', '', 'fin_accounts_title'],
    ['#fin-add-account-btn', '＋ ', 'fin_add_account'], ['#fin-accounts-close', '', 'fin_close'],
    ['#lbl-fin-goal-name', '', 'fin_goal_name'], ['#lbl-fin-goal-year', '', 'fin_goal_year'], ['#lbl-fin-goal-target', '', 'fin_goal_target'],
    ['#fin-fx-retry', '', 'fin_fx_refresh']
  ];
  for (const [sel, prefix, key] of expected) {
    const got = await p.$eval(sel, (e) => e.textContent.trim());
    const want = prefix + (await i18nOf(p, key));
    if (got !== want) fails.push([sel, got, want]);
  }
  const head = await p.$eval('#fin-table-head th', (e) => e.textContent.trim());
  if (head !== (await i18nOf(p, 'fin_col_account')) + ' (€)') fails.push(['primera celda de la cabecera', head]);
  const groups = await p.$$eval('#fin-table-body tr.fin-group-row', (r) => r.map((x) => x.textContent.trim()));
  const wantGroups = [];
  for (const g of ['liquidity', 'investments', 'debt']) wantGroups.push(await i18nOf(p, 'fin_group_' + g));
  if (JSON.stringify(groups) !== JSON.stringify(wantGroups)) fails.push(['filas de grupo', groups, wantGroups]);

  assert('AC-UC06-7', fails.length === 0 && p.__errors.length === 0, fails.length ? fails : p.__errors);
  await p.context().close();
  await browser.close();
  finish();
})().catch((e) => { console.error(e); process.exit(2); });
