# Phase 2 — Iteration 1: Pestañas principales y Patrimonio

**Proves:** La app tiene dos áreas, Finanzas y Trading, y el usuario anota el saldo mensual de sus cuentas y ve totales, patrimonio, % de liquidez e incremento exactos al céntimo, sin que ninguna cifra de Trading cambie.

**Satisfies:** AC-UC06-1, AC-UC06-2, AC-UC06-3, AC-UC06-4, AC-UC06-5, AC-UC06-6, AC-UC06-8, AC-UC07-1, AC-UC07-2, AC-UC07-3, AC-UC07-4, AC-UC07-5, AC-UC07-6, AC-UC07-7, AC-UC07-8, AC-UC07-9, AC-UC07-10, AC-UC07-11, AC-UC07-12, AC-UC07-13

**Generic design:** Finanzas es un módulo aparte con su propia clave de almacenamiento y un bloque de cálculo puro que recibe los datos como argumento; las cuentas y los grupos son datos, no columnas fijas, y Trading no sabe que Finanzas existe.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (HTML, CSS, JS y tests).
- Claude Code ejecuta los pasos [EXECUTE] (en el Mac lo que solo necesita Node; en un entorno con Chromium los tests con navegador).
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Ajuste de idioma (decisión del 11/12/2026: la app es solo en español)
La iteración 0 (`P2-I0-spanish-only.md`) deja `const lang = 'es'` y quita todo el inglés, y esta iteración se construye después de ella. En este spec: (1) las tablas de textos tienen una columna **EN que se ignora**: solo se añaden las claves a `I18N.es` (no existe `I18N.en`); (2) no se escribe ninguna comprobación con `applyLanguage('en')`, `lang: 'en'` ni textos en inglés; (3) `applyLanguage(lang)` se escribe `applyLanguage()`; (4) donde un snippet tiene una rama `lang === 'en'`, se queda solo la rama española.

## Prerequisites
- La Fase 1 está construida y commiteada: `git log --oneline -1` en `~/Documents/VSCODE/tradingjournal` muestra `acbd4c9` o un commit posterior que no toca `journal.html`.
- `journal.html` sin cambios sin commitear.
- Node 18+ en el Mac (solo para comprobar sintaxis y scripts sin navegador). Node 18+ y Playwright con Chromium donde se ejecuten los tests con navegador (`PW_CHROMIUM=/ruta/al/chrome` si no está en la ruta por defecto). Los tests se ejecutan sobre una copia del repo con el mismo `journal.html` (comprobar con `git hash-object journal.html` en los dos sitios).
- Existen `tests/capital-history/lib.js` (`launch`, `openApp` con `rawStorage`, `snapshot`, `firstDiff`, `assert`, `finish`, `watchDialogs`, `blockStorageKey`, `readLS`, `APP_URL`) y `tests/capital-history/fixtures/dataset.js` (`trades`, `INITIAL_CAPITAL`, `EV_PAST`, `EV_REBASE`…).
- Contexto de `journal.html` que se usa aquí (ya existe): `escapeHtml(str)`, `i18n(key, vars)` con marcadores `{nombre}` (si falta una clave en EN cae al ES), `I18N.es` / `I18N.en`, `lang`, `MONTH_NAMES_SHORT[lang]`, `MONTH_NAMES_FULL[lang]`, `fmt(n)` (es-ES/en-US con 2 decimales), `masked(text)` (devuelve `***` con "ocultar balance"), `hideBalance`, `toDateStr(d)` (fecha **local** `YYYY-MM-DD`), `switchTab(tabId)` (activa `#tab-<id>` y `#btn-<id>` quitando `.active` a **todos** los `.tab-content` y `.tab-btn`), `refreshApp()` (la llaman `applyLanguage()`, `toggleHideBalance()` y todos los guardados de Trading), `applyLanguage(newLang)` (termina con `updateHeaderDate(); refreshApp();`), `updateStats()`, `renderChart()`, `renderCalendar()`, y las clases CSS `.tab-nav`, `.tab-btn`, `.tab-content`, `.stat-card`, `.stat-label`, `.stat-value` (`.gold`, `.neutral`, `.positive`, `.negative`), `.stat-sub`, `.table-wrapper`, `.cal-controls`, `.cal-month-label`, `.btn`, `.btn-ghost`.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- **Datos reales:** esta iteración no usa ningún dato real del usuario. Todos los tests usan el conjunto inventado de `tests/finance/fixtures/finance-dataset.js`.

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
En el Mac:
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
git log --oneline -1
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
```
Donde haya Chromium (copia del repo con el mismo `journal.html`):
```bash
node tests/capital-history/engine.test.js
node tests/capital-history/dialog.test.js
node tests/capital-history/history.test.js
```
Esperado: `journal.html` no aparece en `git status --short`; `JS SYNTAX OK`; las tres suites terminan con código 0 (15, 14 y 11 `PASS`). Si algo falla, **para**.

### Step 2 — Base de tests de Finanzas y foto de Trading de referencia [AUTHOR]
**a) `tests/finance/fixtures/finance-dataset.js`** (datos inventados; ningún importe real):
```js
// Conjunto inventado de la Fase 2. "Hoy" en los tests de Finanzas = 2026-04-15 (abril es el mes actual).
const ACCOUNTS = [
  { id: 'bank',        name: 'Banco Uno',        group: 'liquidity',   linked: false },
  { id: 'broker-cash', name: 'Efectivo bróker',  group: 'liquidity',   linked: false },
  { id: 'cash',        name: 'Efectivo',         group: 'liquidity',   linked: false },
  { id: 'gold',        name: 'Oro físico',       group: 'investments', linked: false },
  { id: 'etf',         name: 'Fondo indexado',   group: 'investments', linked: false },
  { id: 'crypto',      name: 'Cripto',           group: 'investments', linked: false },
  { id: 'loan',        name: 'Préstamo coche',   group: 'debt',        linked: false }
];
const MONTHS = {
  '2026-01': { bank: 1000.10, 'broker-cash': 500.20, cash: 200, gold: 3000, etf: 4000, crypto: 800, loan: 500 },
  '2026-02': { bank: 1100, 'broker-cash': 450, cash: 200, gold: 3100, etf: 4200, crypto: 650, loan: 450 },
  '2026-03': { bank: 900, 'broker-cash': 300, gold: 3050, etf: 4100, crypto: 0, loan: 400 }   // "cash" vacío: cuenta como 0
};
const HISTORY_TOTALS = { '2025-11': 9000, '2025-12': 10000 };   // meses sin desglose
const FINANCE = { version: 1, accounts: ACCOUNTS, months: MONTHS, historyTotals: HISTORY_TOTALS, goals: [], fx: null };
const FIN_NOW = '2026-04-15T12:00:00';
// Cifras esperadas (calculadas a mano):
//   ene: liquidez 1700,30 · inversiones 7800 · deuda 500 · patrimonio 9000,30 · incremento vs dic-2025 (10000) = -9,997 % -> "-10,00%"
//   feb: 1750 · 7950 · 450 · 9250 · +2,77%     mar: 1200 · 7150 · 400 · 7950 · -14,05% · liquidez 15,09%
//   dic-2025 vs nov-2025: +11,11%
module.exports = { ACCOUNTS, MONTHS, HISTORY_TOTALS, FINANCE, FIN_NOW, clone: (o) => JSON.parse(JSON.stringify(o)) };
```

**b) `tests/finance/lib.js`:**
```js
// Librería de los tests de la Fase 2: reutiliza la de la Fase 1 y añade openFinance().
const path = require('path');
const base = require('../capital-history/lib');
const ds = require('../capital-history/fixtures/dataset');
const ACBD_URL = base.APP_URL(path.join(__dirname, 'fixtures', 'journal.acbd4c9.html'));

// Abre la app con Trading sembrado (conjunto fijo de la Fase 1) y, si se pasa, Finanzas.
//   finance (objeto -> JSON, o cadena tal cual), mainTab ('finance' por defecto; null = no guardar preferencia),
//   events (cambios de capital), extra (claves adicionales tal cual), url, now, lang, viewport, timezoneId
async function openFinance(browser, opts = {}) {
  const { finance, mainTab = 'finance', trades = ds.trades, initialCapital = ds.INITIAL_CAPITAL, events,
          lang = 'es', now = '2026-04-15T12:00:00', url, extra = {}, ...rest } = opts;
  const raw = { tradelog_trades: JSON.stringify(trades), tradelog_initial_cap: String(initialCapital), tradelog_lang: lang };
  if (events !== undefined) raw.tradelog_capital_events = JSON.stringify(events);
  if (finance !== undefined) raw.tradelog_finance = typeof finance === 'string' ? finance : JSON.stringify(finance);
  if (mainTab !== null) raw.tradelog_main_tab = mainTab;
  Object.assign(raw, extra);
  return base.openApp(browser, url || base.APP_URL(), { rawStorage: raw, now, ...rest });
}
module.exports = { ...base, ACBD_URL, openFinance, ds };
```

**c) `tests/finance/make-golden.js`** — foto de Trading de la versión `acbd4c9`, antes de tocar `journal.html`:
```js
// Genera las fotos de referencia de Trading de la versión acbd4c9. Ejecuta: node tests/finance/make-golden.js
const fs = require('fs');
const path = require('path');
const { launch, openApp, snapshot, ACBD_URL, ds } = require('./lib');
(async () => {
  const browser = await launch();
  const cases = { none: undefined, events: [ds.EV_PAST, ds.EV_REBASE] };
  for (const [name, events] of Object.entries(cases)) {
    const p = await openApp(browser, ACBD_URL, { trades: ds.trades, initialCapital: ds.INITIAL_CAPITAL, events });
    const s = await snapshot(p);
    fs.writeFileSync(path.join(__dirname, 'fixtures', `golden-acbd4c9-${name}.json`), JSON.stringify(s, null, 1));
    if (p.__errors.length) throw new Error('pageerror en acbd4c9: ' + p.__errors.join(' | '));
    await p.context().close();
  }
  await browser.close();
  console.log('golden OK');
})().catch((e) => { console.error(e); process.exit(2); });
```
(`openApp` usa por defecto "hoy" = 2026-10-08, el mismo de la Fase 1.)

### Step 3 — Generar la foto de referencia [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
mkdir -p tests/finance/fixtures
git show acbd4c9:journal.html > tests/finance/fixtures/journal.acbd4c9.html
node tests/finance/make-golden.js
ls -la tests/finance/fixtures
```
(Las dos últimas órdenes donde haya Chromium.) Esperado: `golden OK`; existen `journal.acbd4c9.html`, `golden-acbd4c9-none.json` y `golden-acbd4c9-events.json`, cada uno de más de 1 KB.

### Step 4 — HTML: pestañas principales y área de Finanzas [AUTHOR]
En `journal.html`:

**a)** Sustituye
```html
<div class="container">
  
  <div class="tab-nav">
```
por
```html
<div class="container">

  <div class="main-nav" id="main-nav" role="tablist">
    <button class="main-nav-btn" id="main-btn-finance" role="tab" onclick="switchMainTab('finance')">💼 Finanzas</button>
    <button class="main-nav-btn active" id="main-btn-trading" role="tab" onclick="switchMainTab('trading')">📈 Trading</button>
  </div>

  <div id="area-trading" class="main-area active">
  <div class="tab-nav">
```
(no reindentes el bloque de Trading: así el diff queda limitado a las líneas que se añaden).

**b)** Sustituye el final del contenedor
```html
      <div class="cal-grid" id="calendarGrid"></div>
    </div>
  </div>

</div>

<!-- ─── MODAL DE REGISTRO ─── -->
```
por
```html
      <div class="cal-grid" id="calendarGrid"></div>
    </div>
  </div>
  </div><!-- /area-trading -->

  <div id="area-finance" class="main-area">
    <div class="tab-nav">
      <button class="fin-tab-btn active" id="fin-btn-patrimony" onclick="switchFinanceTab('patrimony')">🏦 Patrimonio</button>
    </div>

    <!-- FINANZAS · PATRIMONIO -->
    <div id="fin-tab-patrimony" class="fin-tab-content active">
      <div class="fin-summary">
        <div class="stat-card">
          <div class="stat-label" id="fin-label-patrimony">Patrimonio total</div>
          <div class="stat-value gold" id="fin-card-patrimony">—</div>
          <div class="stat-sub" id="fin-card-patrimony-sub">—</div>
        </div>
        <div class="stat-card">
          <div class="stat-label" id="fin-label-liquidity">% de liquidez</div>
          <div class="stat-value neutral" id="fin-card-liquidity">—</div>
          <div class="stat-sub" id="fin-card-liquidity-sub">—</div>
        </div>
        <div class="stat-card">
          <div class="stat-label" id="fin-label-increment">Incremento mensual</div>
          <div class="stat-value neutral" id="fin-card-increment">—</div>
          <div class="stat-sub" id="fin-card-increment-sub">—</div>
        </div>
      </div>
      <div class="fin-toolbar">
        <div class="cal-controls">
          <button id="fin-year-prev" onclick="changeFinanceYear(-1)" aria-label="Año anterior">‹</button>
          <span class="cal-month-label" id="fin-year-label">—</span>
          <button id="fin-year-next" onclick="changeFinanceYear(1)" aria-label="Año siguiente">›</button>
        </div>
        <div class="fin-toolbar-actions" id="fin-toolbar-actions">
          <button class="btn btn-ghost" id="fin-start-month" style="display:none;" onclick="startNextFinanceMonth()"></button>
        </div>
      </div>
      <div class="fin-empty" id="fin-empty" style="display:none;"></div>
      <div class="fin-edit-error" id="fin-edit-error" role="alert"></div>
      <div class="table-wrapper">
        <table class="fin-table" id="fin-table">
          <thead id="fin-table-head"></thead>
          <tbody id="fin-table-body"></tbody>
        </table>
      </div>
    </div>
  </div><!-- /area-finance -->

</div>

<!-- ─── MODAL DE REGISTRO ─── -->
```
Las subpestañas de Finanzas usan `.fin-tab-btn` y `.fin-tab-content`, **nunca** `.tab-btn` ni `.tab-content` (que `switchTab()` desactiva en bloque).

### Step 5 — CSS [AUTHOR]
**a)** Las subpestañas de Finanzas comparten el aspecto de las de Trading. Sustituye los selectores de estas cuatro reglas existentes (sin cambiar sus declaraciones):
- `.tab-btn {` → `.tab-btn, .fin-tab-btn {`
- `.tab-btn:hover {` → `.tab-btn:hover, .fin-tab-btn:hover {`
- `.tab-btn.active {` → `.tab-btn.active, .fin-tab-btn.active {`
- `.tab-content { display: none; animation: fadeIn 0.3s; }` → `.tab-content, .fin-tab-content { display: none; animation: fadeIn 0.3s; }` y `.tab-content.active { display: block; }` → `.tab-content.active, .fin-tab-content.active { display: block; }`

**b)** Añade justo antes de `/* ─── STATS TOOLBAR / MODE TOGGLE ─── */`:
```css
  /* ─── PESTAÑAS PRINCIPALES ─── */
  .main-nav { display: inline-flex; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 10px; padding: 4px; gap: 4px; margin-bottom: 1.25rem; }
  .main-nav-btn { background: transparent; border: none; color: var(--text-muted); font-family: var(--sans); font-size: 14px; font-weight: 700; padding: 9px 22px; border-radius: 8px; cursor: pointer; transition: background 0.15s, color 0.15s; }
  .main-nav-btn:hover { color: var(--text-primary); }
  .main-nav-btn.active { background: var(--bg-hover); color: var(--gold); }
  .main-area { display: none; }
  .main-area.active { display: block; }

  /* ─── FINANZAS ─── */
  .fin-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; background: var(--border); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; box-shadow: var(--shadow); margin-bottom: 1.5rem; }
  .fin-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 1rem; }
  .fin-toolbar-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .fin-empty { background: var(--bg-card); border: 1px dashed var(--border); border-radius: 12px; padding: 1.25rem 1.5rem; color: var(--text-secondary); font-size: 13px; margin-bottom: 1rem; }
  .fin-edit-error { color: var(--red); font-size: 12px; min-height: 18px; margin-bottom: 6px; }
  .fin-table { width: 100%; border-collapse: collapse; white-space: nowrap; }
  .fin-table th { padding: 12px; font-size: 11px; font-weight: 600; text-transform: uppercase; color: var(--text-muted); background: var(--bg-secondary); border-bottom: 1px solid var(--border); text-align: right; }
  .fin-table th.fin-col-current { color: var(--gold); }
  .fin-table td { padding: 9px 12px; font-size: 12px; border-bottom: 1px solid var(--border-subtle); text-align: right; font-family: var(--mono); font-variant-numeric: tabular-nums; min-width: 96px; }
  .fin-table .fin-col-account { position: sticky; left: 0; z-index: 1; text-align: left; font-family: var(--sans); font-size: 13px; background: var(--bg-card); min-width: 170px; }
  .fin-table th.fin-col-account { background: var(--bg-secondary); }
  .fin-group-row td { background: var(--bg-card); color: var(--text-secondary); font-family: var(--sans); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; text-align: left; padding-top: 16px; }
  .fin-total-row td, .fin-total-row td.fin-col-account { font-weight: 600; background: var(--bg-secondary); border-bottom: 1px solid var(--border); }
  .fin-patrimony-row td, .fin-patrimony-row td.fin-col-account { color: var(--gold); font-weight: 700; background: var(--bg-secondary); border-top: 1px solid var(--border); }
  .fin-increment-row td.positive { color: var(--green); }
  .fin-increment-row td.negative { color: var(--red); }
  .fin-cell--editable { cursor: text; }
  .fin-cell--editable:hover { background: var(--bg-hover); }
  .fin-cell--future { color: var(--text-muted); cursor: default; }
  .fin-cell-empty { color: var(--text-muted); }
  .fin-cell-input { width: 100%; min-width: 84px; background: var(--bg-secondary); border: 1px solid var(--gold); border-radius: 6px; padding: 4px 6px; color: var(--text-primary); font-family: var(--mono); font-size: 12px; text-align: right; outline: none; }
  .fin-cell-input--error { border-color: var(--red); }
```
Valores que comprueban los tests (`VIS1`): pestaña principal activa con fondo `rgb(38, 38, 38)` y texto `rgb(201, 162, 75)`, inactiva con texto `rgb(92, 92, 92)`; celdas de importe en `IBM Plex Mono` alineadas a la derecha; filas de total con `font-weight` 600 y fondo `rgb(26, 26, 26)`; fila de patrimonio `rgb(201, 162, 75)` y 700; incremento positivo `rgb(87, 185, 138)` y negativo `rgb(199, 84, 80)`; celda futura con texto `rgb(92, 92, 92)` y `cursor: default`; cabecera del mes actual `rgb(201, 162, 75)`; la primera columna con `position: sticky`.

### Step 6 — Textos ES/EN [AUTHOR]
Añade a `I18N.es` justo debajo de `    tab_calendar: "Calendario",` y a `I18N.en` justo debajo de `    tab_calendar: "Calendar",`:

| Clave | ES | EN |
|---|---|---|
| `main_tab_finance` | `Finanzas` | `Finance` |
| `main_tab_trading` | `Trading` | `Trading` |
| `fin_tab_patrimony` | `Patrimonio` | `Net worth` |
| `fin_group_liquidity` | `Liquidez` | `Cash` |
| `fin_group_investments` | `Inversiones` | `Investments` |
| `fin_group_debt` | `Deuda` | `Debt` |
| `fin_total_of` | `Total {group}` | `Total {group}` |
| `fin_row_patrimony` | `Patrimonio total` | `Total net worth` |
| `fin_row_increment` | `Incremento` | `Change` |
| `fin_col_account` | `Cuenta` | `Account` |
| `fin_card_liquidity` | `% de liquidez` | `Cash ratio` |
| `fin_card_liquidity_sub` | `Liquidez: {amount}` | `Cash: {amount}` |
| `fin_card_increment` | `Incremento mensual` | `Monthly change` |
| `fin_card_increment_sub` | `{amount} respecto a {month}` | `{amount} vs {month}` |
| `fin_no_group_accounts` | `Sin cuentas` | `No accounts` |
| `fin_empty` | `Todavía no hay datos de Finanzas. Usa «Importar» para cargar un backup con tus datos.` | `No Finance data yet. Use “Import” to load a backup with your data.` |
| `fin_start_month` | `Empezar {month}` | `Start {month}` |
| `fin_start_month_hint` | `Copia los saldos de {from} para que solo cambies lo que se ha movido` | `Copies the balances from {from} so you only change what moved` |
| `fin_edit_hint` | `Haz clic para editar` | `Click to edit` |
| `fin_hidden_edit_hint` | `Desactiva «Ocultar balance» para editar` | `Turn off “Hide balance” to edit` |
| `fin_future_hint` | `Mes futuro: todavía no se puede anotar` | `Future month: it can't be filled in yet` |
| `fin_history_total_hint` | `Total sin desglose por cuentas` | `Total without account breakdown` |
| `fin_invalid_amount` | `Importe no válido: «{value}». Ejemplos válidos: 1.234,56 · 1234,56 · 1234.56` | `Invalid amount: “{value}”. Valid examples: 1,234.56 · 1234.56 · 1234,56` |
| `fin_prev_year` | `Año anterior` | `Previous year` |
| `fin_next_year` | `Año siguiente` | `Next year` |
| `storage_full_finance` | `No se pudieron guardar los datos de Finanzas (almacenamiento lleno o bloqueado). No se ha guardado.` | `Finance data couldn't be saved (storage full or blocked). It was not saved.` |

(Las claves `main_tab_trading` y `fin_total_of` son iguales en los dos idiomas a propósito.)

### Step 7 — Bloque de cálculo puro y almacenamiento [AUTHOR]
En `journal.html`, justo **antes** de `let initialCapital = loadInitialCapital();`, inserta el bloque siguiente. Todo lo que hay entre las dos marcas es puro: no usa el DOM, `localStorage`, `lang` ni ninguna variable global, para que `tests/finance/reconcile.mjs` (iteración 2) pueda ejecutarlo con Node.
```js
// ═══ FINANCE-CALC-START — cálculo puro de Finanzas (sin DOM ni globales; lo usa también tests/finance/reconcile.mjs) ═══
const FIN_GROUPS = ['liquidity', 'investments', 'debt'];
const FIN_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const FIN_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

function finEmpty() { return { version: 1, accounts: [], months: {}, historyTotals: {}, goals: [], fx: null }; }
function finCents(n) { return Math.round(n * 100); }
function finMonthKey(year, monthIndex0) { return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`; }
function finPrevMonthKey(key) { let [y, m] = key.split('-').map(Number); m -= 1; if (m === 0) { m = 12; y -= 1; } return finMonthKey(y, m - 1); }
function finNextMonthKey(key) { let [y, m] = key.split('-').map(Number); m += 1; if (m === 13) { m = 1; y += 1; } return finMonthKey(y, m - 1); }
function finIsDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function finHasBreakdown(fin, key) { const m = fin.months[key]; return !!m && Object.keys(m).length > 0; }
function finHasData(fin, key) { return finHasBreakdown(fin, key) || Object.prototype.hasOwnProperty.call(fin.historyTotals, key); }

// Totales de un mes. null = mes sin datos. Con desglose se suma en céntimos; si no, se usa el total histórico.
function finMonthTotals(fin, key) {
  if (finHasBreakdown(fin, key)) {
    const m = fin.months[key];
    const c = { liquidity: 0, investments: 0, debt: 0 };
    fin.accounts.forEach(a => { if (typeof m[a.id] === 'number') c[a.group] += finCents(m[a.id]); });
    return { liquidity: c.liquidity / 100, investments: c.investments / 100, debt: c.debt / 100,
             patrimony: (c.liquidity + c.investments - c.debt) / 100, breakdown: true };
  }
  if (Object.prototype.hasOwnProperty.call(fin.historyTotals, key)) {
    return { liquidity: null, investments: null, debt: null, patrimony: fin.historyTotals[key], breakdown: false };
  }
  return null;
}
function finPatrimony(fin, key) { const t = finMonthTotals(fin, key); return t ? t.patrimony : null; }

// Incremento respecto al mes anterior (también entre años). null si falta alguno de los dos meses.
// pct = null si el patrimonio anterior es 0.
function finIncrement(fin, key) {
  const cur = finPatrimony(fin, key);
  const prev = finPatrimony(fin, finPrevMonthKey(key));
  if (cur === null || prev === null) return null;
  const delta = (finCents(cur) - finCents(prev)) / 100;
  return { delta, pct: finCents(prev) === 0 ? null : delta / prev * 100 };
}

// Meses con datos (con desglose o con total histórico), ordenados.
function finDataMonths(fin) {
  const keys = new Set(Object.keys(fin.months).filter(k => finHasBreakdown(fin, k)));
  Object.keys(fin.historyTotals).forEach(k => keys.add(k));
  return [...keys].sort();
}
function finLatestMonth(fin) { const ks = finDataMonths(fin); return ks.length ? ks[ks.length - 1] : null; }

// % de liquidez = liquidez / patrimonio. null si el mes no tiene desglose o el patrimonio es <= 0.
function finLiquidityPct(fin, key) {
  const t = finMonthTotals(fin, key);
  if (!t || !t.breakdown || finCents(t.patrimony) <= 0) return null;
  return t.liquidity / t.patrimony * 100;
}

// Lector ESTRICTO de importes: número con hasta 2 decimales, o NaN si hay cualquier ambigüedad.
// Acepta: 1234 · 1234,56 · 1234.56 · 1.234,56 · 1,234.56 · 1 136,21 · "1.234,56 €" · "€1,234.56" · -150
// Rechaza: abc · 1,2,3 · 12.34.56 · 6 000x · 1,234,5 · 1.234,565 · números de 10 o más cifras enteras
function parseMoneyInput(raw) {
  if (typeof raw !== 'string') return NaN;
  let s = raw.replace(/ /g, ' ').trim().replace(/^€\s*/, '').replace(/\s*€$/, '').trim();
  let neg = false;
  if (s.startsWith('-')) { neg = true; s = s.slice(1).trim(); }
  if (!s) return NaN;
  let intPart, decPart = '';
  const plain = s.match(/^(\d+)(?:[.,](\d{1,2}))?$/);
  if (plain) { intPart = plain[1]; decPart = plain[2] || ''; }
  else {
    const g = s.match(/^(\d{1,3})((?:([., ])\d{3})(?:\3\d{3})*)(?:([.,])(\d{1,2}))?$/);
    if (!g || (g[4] && g[4] === g[3])) return NaN;
    intPart = g[1] + g[2].replace(/[., ]/g, '');
    decPart = g[5] || '';
  }
  const n = Number(intPart + (decPart ? '.' + decPart : ''));
  if (!Number.isFinite(n) || n >= 1e10) return NaN;
  return neg ? -n : n;
}

// Sanea cualquier objeto "finance" (del almacenamiento o de un backup): lo no válido se descarta.
function finSanitize(raw) {
  const fin = finEmpty();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fin;
  const ids = new Set(), names = new Set();
  let linkedUsed = false;
  (Array.isArray(raw.accounts) ? raw.accounts : []).forEach(a => {
    if (!a || typeof a !== 'object') return;
    const id = typeof a.id === 'string' ? a.id : '';
    const name = typeof a.name === 'string' ? a.name.trim() : '';
    if (!FIN_ID_RE.test(id) || ids.has(id)) return;
    if (name.length < 1 || name.length > 40 || names.has(name.toLowerCase())) return;
    if (!FIN_GROUPS.includes(a.group)) return;
    const linked = a.linked === true && a.group === 'investments' && !linkedUsed;
    if (linked) linkedUsed = true;
    ids.add(id); names.add(name.toLowerCase());
    fin.accounts.push({ id, name, group: a.group, linked });
  });
  const okAmount = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e10;
  const months = raw.months && typeof raw.months === 'object' ? raw.months : {};
  Object.keys(months).forEach(key => {
    const src = months[key];
    if (!FIN_MONTH_RE.test(key) || !src || typeof src !== 'object') return;
    const out = {};
    Object.keys(src).forEach(id => { if (ids.has(id) && okAmount(src[id])) out[id] = finCents(src[id]) / 100; });
    if (Object.keys(out).length) fin.months[key] = out;
  });
  const totals = raw.historyTotals && typeof raw.historyTotals === 'object' ? raw.historyTotals : {};
  Object.keys(totals).forEach(key => { if (FIN_MONTH_RE.test(key) && okAmount(totals[key])) fin.historyTotals[key] = finCents(totals[key]) / 100; });
  const goalIds = new Set();
  (Array.isArray(raw.goals) ? raw.goals : []).forEach(g => {
    if (!g || typeof g !== 'object') return;
    const id = typeof g.id === 'string' ? g.id : '';
    const name = typeof g.name === 'string' ? g.name.trim() : '';
    if (!FIN_ID_RE.test(id) || goalIds.has(id) || name.length < 1 || name.length > 60) return;
    if (!Number.isInteger(g.year) || g.year < 2000 || g.year > 2100) return;
    if (!okAmount(g.target) || g.target <= 0) return;
    goalIds.add(id);
    fin.goals.push({ id, name, year: g.year, target: finCents(g.target) / 100 });
  });
  const fx = raw.fx;
  if (fx && typeof fx === 'object' && typeof fx.rate === 'number' && Number.isFinite(fx.rate) && fx.rate >= 0.5 && fx.rate <= 2
      && finIsDate(fx.date) && finIsDate(fx.fetchedOn) && (fx.source === 'ecb' || fx.source === 'manual')) {
    fin.fx = { rate: fx.rate, date: fx.date, fetchedOn: fx.fetchedOn, source: fx.source };
  }
  return fin;
}
// ═══ FINANCE-CALC-END ═══

// ─── Almacenamiento de Finanzas (clave propia; nunca toca las claves de Trading) ───
const FINANCE_KEY = 'tradelog_finance';
function loadFinance() {
  try {
    const raw = localStorage.getItem(FINANCE_KEY);
    if (!raw) return finEmpty();
    return finSanitize(JSON.parse(raw));
  } catch (e) {
    console.error('Error leyendo Finanzas:', e);
    return finEmpty();
  }
}
function saveFinanceToStorage() {
  try {
    localStorage.setItem(FINANCE_KEY, JSON.stringify(finance));
    return true;
  } catch (e) {
    console.error('Error guardando Finanzas:', e);
    alert(i18n('storage_full_finance'));
    return false;
  }
}
```
Y justo debajo de `let capitalEvents = loadCapitalEvents();` añade `let finance = loadFinance();`. Cargar la app **no escribe** `tradelog_finance` (ni ninguna otra clave).

### Step 8 — Interfaz de Patrimonio y pestañas [AUTHOR]
En `journal.html`, justo **antes** de `function refreshApp() {`, inserta:
```js
// ═══ FINANZAS · interfaz ═══
let mainTab = (() => { try { return localStorage.getItem('tradelog_main_tab') === 'finance' ? 'finance' : 'trading'; } catch (e) { return 'trading'; } })();
let financeTab = 'patrimony';
let financeYear = Number(toDateStr(new Date()).slice(0, 4));
const FIN_EMPTY_HTML = '<span class="fin-cell-empty">—</span>';

function finCurrentMonthKey() { return toDateStr(new Date()).slice(0, 7); }   // fecha LOCAL, nunca toISOString()
// "Marzo 2026"; dentro de una frase en ES va en minúscula ("marzo 2026").
function finMonthLabel(key, inSentence = false) {
  const [y, m] = key.split('-').map(Number);
  const name = MONTH_NAMES_FULL[lang][m - 1];
  return `${inSentence && lang === 'es' ? name.toLowerCase() : name} ${y}`;
}
function finMonthName(key) { const name = MONTH_NAMES_FULL[lang][Number(key.slice(5, 7)) - 1]; return lang === 'es' ? name.toLowerCase() : name; }

// Formato € con separador de miles SIEMPRE y el mismo resultado en todos los navegadores.
function fmtEur(n) {
  const neg = n < 0;
  const cents = Math.round(Math.abs(n) * 100);
  const intStr = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const body = `${intStr},${String(cents % 100).padStart(2, '0')}`;
  return `${neg ? '-' : ''}${body} €`;
}
function fmtEurSigned(n) { return (n > 0 ? '+' : '') + fmtEur(n); }
function fmtPctFin(v, signed) { return (signed && v > 0 ? '+' : '') + fmt(v) + '%'; }   // mismo estilo que Trading: "+12,16%"

function switchMainTab(tab, persist = true) {
  mainTab = tab === 'finance' ? 'finance' : 'trading';
  document.getElementById('area-finance').classList.toggle('active', mainTab === 'finance');
  document.getElementById('area-trading').classList.toggle('active', mainTab === 'trading');
  document.getElementById('main-btn-finance').classList.toggle('active', mainTab === 'finance');
  document.getElementById('main-btn-trading').classList.toggle('active', mainTab === 'trading');
  if (persist) { try { localStorage.setItem('tradelog_main_tab', mainTab); } catch (e) { console.error('Error guardando la pestaña principal:', e); } }
  if (mainTab === 'finance') { renderFinance(); return; }
  // Al volver a Trading, sus gráficos recuperan el ancho real (oculto medían 0).
  if (document.getElementById('tab-stats').classList.contains('active')) { updateStats(); renderChart(); }
  if (document.getElementById('tab-calendar').classList.contains('active')) renderCalendar();
}

function switchFinanceTab(tab) {
  financeTab = tab;
  document.querySelectorAll('.fin-tab-content').forEach(c => c.classList.toggle('active', c.id === 'fin-tab-' + tab));
  document.querySelectorAll('.fin-tab-btn').forEach(b => b.classList.toggle('active', b.id === 'fin-btn-' + tab));
  renderFinance();
}

function renderFinance() {
  if (mainTab !== 'finance') return;
  if (financeTab === 'patrimony') renderPatrimony();
}

// Cambia una copia, la sanea y la guarda; si el guardado falla, todo vuelve a como estaba.
function finMutate(mutator) {
  const previous = finance;
  const next = JSON.parse(JSON.stringify(finance));
  mutator(next);
  finance = finSanitize(next);
  if (!saveFinanceToStorage()) { finance = previous; renderFinance(); return false; }
  renderFinance();
  return true;
}

function finYearBounds(fin) {
  const curY = Number(finCurrentMonthKey().slice(0, 4));
  const ks = finDataMonths(fin);
  return { minY: ks.length ? Math.min(curY, Number(ks[0].slice(0, 4))) : curY, maxY: curY };
}
function changeFinanceYear(delta) {
  const b = finYearBounds(finance);
  financeYear = Math.min(b.maxY, Math.max(b.minY, financeYear + delta));
  renderPatrimony();
}

// Mes que "Empezar <mes>" crearía (copiando el último mes con desglose), o null.
function finStartMonthTarget(fin) {
  const latest = finLatestMonth(fin);
  if (!latest || !finHasBreakdown(fin, latest)) return null;
  const next = finNextMonthKey(latest);
  if (next > finCurrentMonthKey() || finHasData(fin, next)) return null;
  return { from: latest, to: next };
}
function startNextFinanceMonth() {
  const t = finStartMonthTarget(finance);
  if (!t) return;
  if (finMutate(f => { f.months[t.to] = { ...f.months[t.from] }; })) { financeYear = Number(t.to.slice(0, 4)); renderFinance(); }
}

function finCellHtml(acc, key, cur) {
  const m = finance.months[key];
  const v = m && typeof m[acc.id] === 'number' ? m[acc.id] : null;
  const text = v === null ? FIN_EMPTY_HTML : masked(fmtEur(v));
  if (key > cur) return `<td class="fin-cell fin-cell--future" title="${escapeHtml(i18n('fin_future_hint'))}">${text}</td>`;
  if (hideBalance) return `<td class="fin-cell" title="${escapeHtml(i18n('fin_hidden_edit_hint'))}">${text}</td>`;   // no se edita lo que no se ve
  return `<td class="fin-cell fin-cell--editable" data-account="${acc.id}" data-month="${key}" title="${escapeHtml(i18n('fin_edit_hint'))}" onmousedown="finCellMouseDown(event, this)">${text}</td>`;
}

function renderPatrimony() {
  const fin = finance;
  const cur = finCurrentMonthKey();
  const latest = finLatestMonth(fin);
  const b = finYearBounds(fin);
  financeYear = Math.min(b.maxY, Math.max(b.minY, financeYear));

  const hasAnything = fin.accounts.length > 0 || Object.keys(fin.historyTotals).length > 0;
  const emptyEl = document.getElementById('fin-empty');
  emptyEl.style.display = hasAnything ? 'none' : 'block';
  emptyEl.textContent = i18n('fin_empty');

  // Tarjetas: último mes con datos
  const val = (id, text, cls) => { const el = document.getElementById(id); el.textContent = text; if (cls) el.className = 'stat-value ' + cls; };
  const sub = (id, text) => { document.getElementById(id).textContent = text; };
  if (latest) {
    const t = finMonthTotals(fin, latest);
    val('fin-card-patrimony', masked(fmtEur(t.patrimony)));
    sub('fin-card-patrimony-sub', finMonthLabel(latest));
    const liq = finLiquidityPct(fin, latest);
    val('fin-card-liquidity', liq === null ? '—' : fmtPctFin(liq, false));
    sub('fin-card-liquidity-sub', t.breakdown ? i18n('fin_card_liquidity_sub', { amount: masked(fmtEur(t.liquidity)) }) : '—');
    const inc = finIncrement(fin, latest);
    if (inc && inc.pct !== null) val('fin-card-increment', fmtPctFin(inc.pct, true), inc.pct > 0 ? 'positive' : (inc.pct < 0 ? 'negative' : 'neutral'));
    else val('fin-card-increment', '—', 'neutral');
    sub('fin-card-increment-sub', inc ? i18n('fin_card_increment_sub', { amount: masked(fmtEurSigned(inc.delta)), month: finMonthLabel(finPrevMonthKey(latest), true) }) : '—');
  } else {
    val('fin-card-patrimony', '—'); sub('fin-card-patrimony-sub', '—');
    val('fin-card-liquidity', '—'); sub('fin-card-liquidity-sub', '—');
    val('fin-card-increment', '—', 'neutral'); sub('fin-card-increment-sub', '—');
  }

  // Año y "Empezar <mes>"
  document.getElementById('fin-year-label').textContent = String(financeYear);
  document.getElementById('fin-year-prev').disabled = financeYear <= b.minY;
  document.getElementById('fin-year-next').disabled = financeYear >= b.maxY;
  const startBtn = document.getElementById('fin-start-month');
  const target = finStartMonthTarget(fin);
  startBtn.style.display = target ? '' : 'none';
  if (target) {
    startBtn.textContent = '＋ ' + i18n('fin_start_month', { month: finMonthName(target.to) });
    startBtn.title = i18n('fin_start_month_hint', { from: finMonthLabel(target.from, true) });
  }

  // Tabla del año
  const months = Array.from({ length: 12 }, (_, i) => finMonthKey(financeYear, i));
  document.getElementById('fin-table-head').innerHTML = `<tr><th class="fin-col-account">${i18n('fin_col_account')}</th>`
    + months.map((k, i) => `<th class="${k === cur ? 'fin-col-current' : ''}">${MONTH_NAMES_SHORT[lang][i]}</th>`).join('') + '</tr>';
  let rows = '';
  FIN_GROUPS.forEach(g => {
    const label = i18n('fin_group_' + g);
    rows += `<tr class="fin-group-row" data-group="${g}"><td colspan="13">${label}</td></tr>`;
    const accs = fin.accounts.filter(a => a.group === g);
    if (!accs.length) rows += `<tr class="fin-account-row--none"><td class="fin-col-account fin-cell-empty">${i18n('fin_no_group_accounts')}</td>${months.map(() => '<td></td>').join('')}</tr>`;
    accs.forEach(a => {
      rows += `<tr class="fin-account-row" data-account="${a.id}"><td class="fin-col-account">${escapeHtml(a.name)}</td>${months.map(k => finCellHtml(a, k, cur)).join('')}</tr>`;
    });
    rows += `<tr class="fin-total-row" data-group="${g}"><td class="fin-col-account">${escapeHtml(i18n('fin_total_of', { group: label }))}</td>`
      + months.map(k => { const t = finMonthTotals(fin, k); return `<td>${t && t.breakdown ? masked(fmtEur(t[g])) : FIN_EMPTY_HTML}</td>`; }).join('') + '</tr>';
  });
  rows += `<tr class="fin-patrimony-row"><td class="fin-col-account">${i18n('fin_row_patrimony')}</td>` + months.map(k => {
    const t = finMonthTotals(fin, k);
    if (!t) return `<td>${FIN_EMPTY_HTML}</td>`;
    return `<td${t.breakdown ? '' : ` title="${escapeHtml(i18n('fin_history_total_hint'))}"`}>${masked(fmtEur(t.patrimony))}</td>`;
  }).join('') + '</tr>';
  rows += `<tr class="fin-increment-row"><td class="fin-col-account">${i18n('fin_row_increment')}</td>` + months.map(k => {
    const inc = finIncrement(fin, k);
    if (!inc || inc.pct === null) return `<td>${FIN_EMPTY_HTML}</td>`;
    return `<td class="${inc.pct > 0 ? 'positive' : (inc.pct < 0 ? 'negative' : '')}">${fmtPctFin(inc.pct, true)}</td>`;
  }).join('') + '</tr>';
  document.getElementById('fin-table-body').innerHTML = rows;
}

// Edición de una celda: Enter o salir guarda, Escape cancela, vacío borra.
// Se abre con el botón del ratón pulsado (no al soltarlo): así, si hay otra celda en edición, se guarda
// sin perder el clic (al repintar la tabla el navegador descartaría un "clic" que ya estaba en curso).
let finActiveEdit = null;   // edición en curso: { input, commit }
function finCellMouseDown(e, td) {
  if (e.button !== 0 || td.querySelector('input')) return;   // pulsar dentro del campo: comportamiento normal
  e.preventDefault();                                          // evita que el navegador quite el foco al campo recién abierto
  startFinanceCellEdit(td);
}
function finValueForEdit(v) { if (v === null) return ''; return v.toFixed(2).replace('.', ','); }
function startFinanceCellEdit(td) {
  if (td.querySelector('input')) return;
  const accountId = td.dataset.account, key = td.dataset.month;
  if (finActiveEdit && !finActiveEdit.input.isConnected) finActiveEdit = null;   // la tabla se repintó y el campo ya no existe
  if (finActiveEdit) {
    // Otra celda en edición: se guarda primero. Si no es válida, se queda abierta y no se cambia de celda.
    if (!finActiveEdit.commit()) return;
    td = document.querySelector(`td[data-account="${accountId}"][data-month="${key}"]`);   // la tabla se ha repintado
    if (!td) return;
  }
  const m = finance.months[key];
  const v = m && typeof m[accountId] === 'number' ? m[accountId] : null;
  td.innerHTML = `<input class="fin-cell-input" type="text" inputmode="decimal" autocomplete="off" value="${finValueForEdit(v)}">`;
  const input = td.querySelector('input');
  const errorEl = document.getElementById('fin-edit-error');
  let done = false;
  const release = () => { done = true; if (finActiveEdit && finActiveEdit.input === input) finActiveEdit = null; };
  const commit = () => {                       // true = guardado o borrado; false = no válido (no se guarda nada)
    const raw = input.value;
    let next = null;
    if (raw.trim() !== '') {
      next = parseMoneyInput(raw);
      if (Number.isNaN(next)) {
        input.classList.add('fin-cell-input--error');
        errorEl.textContent = i18n('fin_invalid_amount', { value: raw.trim() });
        return false;
      }
    }
    release();
    errorEl.textContent = '';
    finMutate(f => {
      const mm = f.months[key] || (f.months[key] = {});
      if (next === null) delete mm[accountId]; else mm[accountId] = next;
      if (!Object.keys(mm).length) delete f.months[key];
    });
    return true;
  };
  finActiveEdit = { input, commit };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (!done) commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); release(); errorEl.textContent = ''; renderPatrimony(); }
  });
  input.addEventListener('blur', () => {
    if (done) return;
    if (!commit()) { release(); renderPatrimony(); }   // no válido al salir: se conserva el valor anterior y el mensaje sigue visible
  });
  input.focus();
  input.select();
}
```
Conexiones:
- Al final de `refreshApp()`, después de `renderCapitalEventsList();`, añade `renderFinance();` (no hace nada si Finanzas no está visible; así idioma y "ocultar balance" también redibujan Finanzas).
- En `applyLanguage()`, junto a las líneas de las subpestañas de Trading (`document.getElementById('btn-calendar').textContent = …`), añade:
```js
  document.getElementById('main-btn-finance').textContent = '💼 ' + i18n('main_tab_finance');
  document.getElementById('main-btn-trading').textContent = '📈 ' + i18n('main_tab_trading');
  document.getElementById('fin-btn-patrimony').textContent = '🏦 ' + i18n('fin_tab_patrimony');
  document.getElementById('fin-label-patrimony').textContent = i18n('fin_row_patrimony');
  document.getElementById('fin-label-liquidity').textContent = i18n('fin_card_liquidity');
  document.getElementById('fin-label-increment').textContent = i18n('fin_card_increment');
  document.getElementById('fin-year-prev').setAttribute('aria-label', i18n('fin_prev_year'));
  document.getElementById('fin-year-next').setAttribute('aria-label', i18n('fin_next_year'));
```
- En el arranque (`DOMContentLoaded`), sustituye `    applyLanguage(lang);` por `    applyLanguage(lang);\n    switchMainTab(mainTab, false);` (abre la última pestaña principal sin volver a guardarla).

Qué no debe pasar: ninguna función de esta sección llama a `saveTradesToStorage()`, `saveCapitalToStorage()` ni `saveCapitalEventsToStorage()`, ni nombra `tradelog_trades`, `tradelog_initial_cap` o `tradelog_capital_events`; `switchTab()` no cambia.

### Step 9 — Sintaxis [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
node -e "const c=require('fs').readFileSync('journal.html','utf8');const a=c.indexOf('FINANCE-CALC-START'),b=c.indexOf('FINANCE-CALC-END');if(a<0||b<a)throw new Error('marcas');const blk=c.slice(a,b);if(/document\.|localStorage|window\.|\blang\b/.test(blk.replace(/^.*FINANCE-CALC-START.*$/m,'')))throw new Error('bloque no puro');console.log('CALC BLOCK PURE')"
```
Esperado: `JS SYNTAX OK` y `CALC BLOCK PURE`.

### Step 10 — Tests de Patrimonio y pestañas [AUTHOR]
**a) `tests/finance/patrimony.test.js`** (usa `tests/finance/lib.js` y `finance-dataset.js`; "hoy" = 2026-04-15 salvo donde se diga; imprime una línea `PASS`/`FAIL` por id):
- **AC-UC06-1:** sin `tradelog_main_tab` (`mainTab: null`): `#main-btn-finance` contiene "Finanzas" y `#main-btn-trading` "Trading"; al pulsar `#main-btn-finance`, `#area-finance` es visible (`offsetParent !== null`), `#area-trading` no, y solo `#main-btn-finance` tiene `.active`; al pulsar `#main-btn-trading`, al revés.
- **AC-UC06-2:** (i) sin preferencia: Trading activo y `#tab-journal` activo. (ii) pulsar Finanzas → `localStorage.getItem('tradelog_main_tab') === 'finance'`; `page.reload()` → Finanzas activo. (iii) con `extra: { tradelog_main_tab: 'xyz' }` y `mainTab: null` → Trading activo.
- **AC-UC06-3:** con `openApp` de la Fase 1 (hoy = 2026-10-08) y la pestaña principal en Trading: `snapshot()` es idéntico (`firstDiff === null`) a `golden-acbd4c9-none.json` sin eventos y a `golden-acbd4c9-events.json` con `[EV_PAST, EV_REBASE]`; y otra vez con `[EV_PAST, EV_REBASE]` **más** `tradelog_finance` = el conjunto inventado sembrado (`rawStorage`), también idéntico a `golden-acbd4c9-events.json`. Cero `pageerror`.
- **AC-UC06-4:** en Finanzas, `#btn-hide-balance`, `#txt-export` y `#txt-import` son visibles; `#btn-new-trade`, `#btn-journal`, `#btn-stats` y `#btn-calendar` no lo son; en Trading, los cuatro últimos sí. Desde Finanzas: `toggleHideBalance()` enmascara `#fin-card-patrimony` (`***`); Exportar produce una descarga (`page.waitForEvent('download')`).
- **AC-UC06-5:** al abrir Finanzas está activa `#fin-tab-patrimony`. `switchTab('calendar')` en Trading, cambiar a Finanzas, `switchFinanceTab('patrimony')`, volver a Trading → `#tab-calendar` sigue activo y `#fin-tab-patrimony` sigue activo.
- **AC-UC06-6:** guarda las cadenas crudas de `tradelog_trades`, `tradelog_initial_cap` y `tradelog_capital_events` (sembrada con `[EV_PAST]`); edita una celda, introduce un importe no válido, borra un valor, pulsa "Empezar abril", cambia de año y alterna "ocultar balance"; las tres cadenas siguen idénticas.
- **AC-UC06-8 (inspection):** el texto de `switchTab` en la página es igual al de `fixtures/journal.acbd4c9.html` (extraído con una expresión regular del fichero); dentro de `#area-finance` no hay ningún elemento con clase `tab-btn` ni `tab-content`; el código fuente entre `// ═══ FINANZAS · interfaz ═══` y `function refreshApp() {`, y entre `FINANCE-CALC-START` y el final de `saveFinanceToStorage`, no contiene `tradelog_trades`, `tradelog_initial_cap`, `tradelog_capital_events`, `saveTradesToStorage`, `saveCapitalToStorage` ni `saveCapitalEventsToStorage`.
- **AC-UC07-1:** con el conjunto inventado: `#fin-table-head` tiene 13 columnas ("Cuenta" + `Ene`…`Dic`); las filas salen en este orden: grupo Liquidez, Banco Uno, Efectivo bróker, Efectivo, Total Liquidez, grupo Inversiones, Oro físico, Fondo indexado, Cripto, Total Inversiones, grupo Deuda, Préstamo coche, Total Deuda, Patrimonio total, Incremento. `#fin-year-label` = `2026`; `#fin-year-prev` lleva a `2025` y `#fin-year-next` está desactivado en `2026`.
- **AC-UC07-2:** para cada entrada `"1.234,56"`, `"1234,56"`, `"1234.56"`, `"1,234.56"`, `"1.234,56 €"`: clic en la celda Banco Uno/Abr (`[data-account="bank"][data-month="2026-04"]`), escribir y pulsar Enter → `finance.months['2026-04'].bank === 1234.56` y la celda muestra `1.234,56 €`; repetir saliendo del campo (blur) en vez de Enter. Escape tras escribir `"99"` deja el valor anterior. Vaciar el campo y pulsar Enter borra el valor: la celda muestra `—` y `finance.months['2026-04']` ya no existe. Además, en la página, `parseMoneyInput` devuelve: `"1.000.000,50"`→1000000.5, `"6 000"`→6000, `"-150"`→-150, `"€1,234.56"`→1234.56, `"0,1"`→0.1.
- **AC-UC07-3:** para `"abc"`, `"1,2,3"`, `"12.34.56"`, `"6 000x"`, `"1,234,5"`, `"1.234,565"`: escribir en Banco Uno/Mar y pulsar Enter → el campo sigue abierto con clase `fin-cell-input--error`, `#fin-edit-error` = `i18n('fin_invalid_amount', { value })`, `finance.months['2026-03'].bank` sigue siendo 900 y `tradelog_finance` no cambia; después Escape cierra y la celda muestra `900,00 €`.
- **AC-UC07-4:** totales de marzo: Liquidez `1.200,00 €`, Inversiones `7.150,00 €`, Deuda `400,00 €`, Patrimonio `7.950,00 €`; enero: `1.700,30 €`, `7.800,00 €`, `500,00 €`, `9.000,30 €`. Con una app sembrada con solo `{a:0.1, b:0.2}` (dos cuentas de Liquidez) en `2026-01`, Total Liquidez y Patrimonio muestran `0,30 €` y `finMonthTotals(...).patrimony === 0.3`.
- **AC-UC07-5:** abril (vacío) muestra `—` en los tres totales, Patrimonio e Incremento; mayo, igual. En marzo, "Efectivo" vacío se ve `—` y el Total Liquidez es 900 + 300 = `1.200,00 €` (cuenta como 0).
- **AC-UC07-6:** Incremento: feb `+2,77%` (clase `positive`), mar `-14,05%` (clase `negative`), ene `-10,00%` (comparado con dic-2025 que solo tiene total), abr `—`. En 2025: nov `—` (oct no tiene datos), dic `+11,11%`. Con un `historyTotals` de `{'2025-12': 0}` y enero con datos, el incremento de enero es `—`. Ningún texto de la fila contiene `NaN`, `Infinity`, `#DIV` ni `-100`.
- **AC-UC07-7:** `#fin-card-patrimony` = `7.950,00 €` y su sub `Marzo 2026`; `#fin-card-liquidity` = `15,09%` y su sub `Liquidez: 1.200,00 €`; `#fin-card-increment` = `-14,05%` con clase `negative` y su sub `-1.300,00 € respecto a febrero 2026`. Con `finance` vacía: las tres tarjetas y sus subtítulos muestran `—` y `#fin-empty` es visible con `i18n('fin_empty')`.
- **AC-UC07-8:** las celdas de mayo a diciembre de 2026 tienen `fin-cell--future`, sin `onclick`; un clic no crea ningún `input`. Con el reloj en 2026-05-01 00:30 en `Europe/Madrid` (`timezoneId`), mayo pasa a ser editable.
- **AC-UC07-9:** el botón `#fin-start-month` es visible con texto que contiene `Empezar abril`; al pulsarlo, `finance.months['2026-04']` es igual a `finance.months['2026-03']` (sin `cash`) y el botón desaparece. Con el reloj en 2026-03-20 (marzo es el mes actual y ya tiene datos) el botón no aparece; sin datos tampoco; con el último mes solo con total (`historyTotals` y sin `months`) tampoco.
- **AC-UC07-10:** `blockStorageKey(page, 'tradelog_finance')`, editar Banco Uno/Mar a `"950"` + Enter → `alert` con `i18n('storage_full_finance')`, `finance.months['2026-03'].bank === 900` y la celda muestra `900,00 €`.
- **AC-UC07-11:** con `toggleHideBalance()`: todas las celdas con valor, todos los totales, la fila de patrimonio y `#fin-card-patrimony` muestran exactamente `***`; `#fin-card-liquidity-sub` = `Liquidez: ***`; `#fin-card-increment-sub` empieza por `***`; `#fin-card-liquidity` sigue `15,09%` y la fila Incremento sigue mostrando los %; ninguna celda es `fin-cell--editable` y un clic no abre ningún campo. Al desactivar, vuelven los importes.
- **AC-UC07-12:** en la página, `fmtEur(9876.5)` = `9.876,50 €`; `fmtEur(-150)` = `-150,00 €`; `fmtEur(1000000.5)` = `1.000.000,50 €`; `fmtEur(0)` = `0,00 €`.
- **NEG1:** (1) Enter seguido de blur guarda una sola vez (un solo `setItem` de `tradelog_finance`, contado envolviendo `Storage.prototype.setItem`); (2) clic en una celda de total, de patrimonio o de incremento no abre ningún campo; (3) cargar la app con datos de Finanzas no escribe en `localStorage` (contador de `setItem` a 0 tras `openFinance` y 500 ms, sin tocar nada); (4) un `tradelog_finance` corrupto (`"{no json"`) arranca sin `pageerror`, con `#fin-empty` visible y un `console.error`.
- **VIS1:** los estilos calculados del Step 5 (pestaña principal activa/inactiva, `font-family` de una celda contiene `IBM Plex Mono` y `text-align` `right`, fila de total `600` y fondo `rgb(26, 26, 26)`, fila de patrimonio `rgb(201, 162, 75)` y `700`, incremento positivo y negativo, celda futura `rgb(92, 92, 92)` y `cursor` `default`, cabecera de abril `rgb(201, 162, 75)`, primera columna `position: sticky`).

**b) `tests/finance/screenshots.js`** (no comprueba nada; material para `AC-UC07-13`): con el conjunto inventado y "hoy" = 2026-04-15, a 1280×900, escribe en `tests/finance/shots/`: `patrimony-es-1280.png` (Finanzas > Patrimonio), `patrimony-en-1280.png` (en inglés), `patrimony-hidden-1280.png` (con "ocultar balance") y `trading-stats-1280.png` (Trading > Rendimiento, para comparar estilos).

### Step 11 — Sintaxis y todos los tests [EXECUTE]
En el Mac: el `JS SYNTAX OK` y el `CALC BLOCK PURE` del Step 9. Donde haya Chromium:
```bash
node tests/capital-history/engine.test.js
node tests/capital-history/dialog.test.js
node tests/capital-history/history.test.js
node tests/finance/patrimony.test.js
node tests/finance/screenshots.js
```
Esperado: las suites de la Fase 1 siguen con 15, 14 y 11 `PASS`; `patrimony.test.js` imprime `PASS` para cada criterio ejecutable de **Satisfies** (`AC-UC06-1`..`-6`, `AC-UC07-1`..`-12`), para `AC-UC06-8`, `NEG1` y `VIS1`, y ninguna `FAIL`; código 0 en todos; se listan las 4 capturas.

### Step 12 — Alcance del cambio [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
git diff --stat acbd4c9 -- journal.html
git diff acbd4c9 -- journal.html | grep -E '^-' | grep -vE '^---' | head -40
```
Esperado: `git status --short` solo muestra `journal.html`, `tests/finance/` y `docs/`; las líneas borradas del diff son solo las que este spec sustituye (selectores `.tab-btn`/`.tab-content`, la apertura y el cierre del contenedor, `applyLanguage(lang);` del arranque y el final de `refreshApp()`).

---

## Verification (Nora)
- [ ] `AC-UC06-1` (executable) — `node tests/finance/patrimony.test.js` imprime `PASS AC-UC06-1`: las dos pestañas principales existen con su texto en ES y EN y cada una muestra solo su área.
- [ ] `AC-UC06-2` (executable) — `PASS AC-UC06-2`: sin preferencia abre Trading > Historial; la elección se guarda en `tradelog_main_tab` y se restaura; un valor desconocido abre Trading.
- [ ] `AC-UC06-3` (executable) — `PASS AC-UC06-3` (fotos idénticas a `acbd4c9` sin eventos, con eventos y con Finanzas sembrada) y las suites `engine`, `dialog` e `history` terminan con código 0.
- [ ] `AC-UC06-4` (executable) — `PASS AC-UC06-4`: controles de cabecera visibles y operativos en las dos áreas; controles de Trading solo en Trading.
- [ ] `AC-UC06-5` (executable) — `PASS AC-UC06-5`: Finanzas abre en Patrimonio y las subpestañas de un área no cambian las de la otra.
- [ ] `AC-UC06-6` (executable) — `PASS AC-UC06-6`: tras todas las acciones de Finanzas, las tres claves de Trading son idénticas byte a byte.
- [ ] `AC-UC06-8` (inspection) — `PASS AC-UC06-8`: `switchTab` igual que en `acbd4c9`; Finanzas sin `.tab-btn`/`.tab-content`; el código de Finanzas no nombra claves ni guardados de Trading.
- [ ] `AC-UC07-1` (executable) — `PASS AC-UC07-1`: tabla con 13 columnas, filas en el orden de grupos y cuentas, totales, patrimonio e incremento; navegación de año acotada.
- [ ] `AC-UC07-2` (executable) — `PASS AC-UC07-2`: los 5 formatos válidos se guardan como 1234,56 con Enter y con blur; Escape cancela; vacío borra.
- [ ] `AC-UC07-3` (executable) — `PASS AC-UC07-3`: los 6 importes no válidos no se guardan, el campo queda en rojo con el mensaje y se conserva 900.
- [ ] `AC-UC07-4` (executable) — `PASS AC-UC07-4`: totales y patrimonio de enero y marzo exactos; 0,10 + 0,20 = 0,30.
- [ ] `AC-UC07-5` (executable) — `PASS AC-UC07-5`: meses vacíos con "—"; cuenta vacía en mes con datos = 0.
- [ ] `AC-UC07-6` (executable) — `PASS AC-UC07-6`: incrementos +2,77 %, −14,05 %, −10,00 % (contra el total de dic-2025), "—" sin mes anterior o con anterior 0; nunca `NaN`, `#DIV` ni −100.
- [ ] `AC-UC07-7` (executable) — `PASS AC-UC07-7`: tarjetas de marzo 2026 (7.950,00 €; 15,09 %; −14,05 % y −1.300,00 € respecto a febrero 2026); "—" sin datos.
- [ ] `AC-UC07-8` (executable) — `PASS AC-UC07-8`: meses futuros no editables; el mes actual se calcula con la fecha local.
- [ ] `AC-UC07-9` (executable) — `PASS AC-UC07-9`: "Empezar abril" copia marzo y desaparece; no aparece cuando no procede.
- [ ] `AC-UC07-10` (executable) — `PASS AC-UC07-10`: con el almacenamiento bloqueado se avisa y el valor no cambia ni en memoria ni en pantalla.
- [ ] `AC-UC07-11` (executable) — `PASS AC-UC07-11`: importes de Patrimonio como `***`, % visibles y celdas no editables mientras dura el modo.
- [ ] `AC-UC07-12` (executable) — `PASS AC-UC07-12`: formato € con miles y 2 decimales.
- [ ] `AC-UC07-13` (human) — Abre `tests/finance/shots/patrimony-es-1280.png`, `patrimony-en-1280.png` y `trading-stats-1280.png`. Marca sí/no: (1) las tarjetas de Patrimonio usan la misma letra, tamaños y colores que las de Rendimiento; (2) las filas de total y la de patrimonio se distinguen a simple vista de las cuentas; (3) las columnas de mayo a diciembre se ven desactivadas y la de abril destacada; (4) ningún texto se corta ni se solapa. Aprobado solo si los cuatro son "sí".
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG1`: un guardado por edición, totales no editables, cargar no escribe nada, almacenamiento corrupto = Finanzas vacía sin romper la app.
- [ ] UX — las pestañas principales cambian de área y recuerdan la última (`AC-UC06-1`, `AC-UC06-2`).
- [ ] UX — clic → campo; Enter/salir guarda; Escape cancela; vacío borra (`AC-UC07-2`).
- [ ] UX — importe no válido en rojo con mensaje y ejemplos (`AC-UC07-3`).
- [ ] UX — meses futuros no editables (`AC-UC07-8`); "Empezar <mes>" solo cuando procede (`AC-UC07-9`); mensaje de vacío que dice cómo empezar (`AC-UC07-7`).
- [ ] Visual — `VIS1`: pestaña principal activa `rgb(38, 38, 38)` / `rgb(201, 162, 75)` e inactiva `rgb(92, 92, 92)`; cifras en IBM Plex Mono a la derecha; totales 600 sobre `rgb(26, 26, 26)`; patrimonio dorado 700; incremento verde/rojo; futuro `rgb(92, 92, 92)` con cursor por defecto; cabecera del mes actual dorada; columna de cuentas fija.
- [ ] Las cifras de Trading no cambian: `AC-UC06-3` y las suites de la Fase 1 en verde.
- [ ] UX extra (añadido al construir, `UX-EXTRA-*` en `patrimony.test.js`) — con una celda en edición, pulsar otra la guarda y abre la segunda a la primera pulsación; con un importe no válido no se cambia de celda y pulsar dentro del campo no lo cierra. Por eso las celdas editables abren el campo con `onmousedown` (no `onclick`): al repintar la tabla el navegador descartaba el clic en curso.
