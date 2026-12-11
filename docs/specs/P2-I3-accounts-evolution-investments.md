# Phase 2 — Iteration 3: Cuentas, evolución e inversiones

**Proves:** El usuario gestiona sus cuentas (añadir, editar, borrar) sin perder datos por error, ve la evolución mensual de su patrimonio desde el primer dato con la variación de cada año, y ve el reparto de sus inversiones en cualquier mes; con sus datos reales, las cifras coinciden con su hoja.

**Satisfies:** AC-UC08-1, AC-UC08-2, AC-UC08-3, AC-UC08-4, AC-UC08-5, AC-UC09-1, AC-UC09-2, AC-UC09-3, AC-UC09-4, AC-UC10-1, AC-UC10-2, AC-UC10-3, AC-UC10-4

**Generic design:** Las tres vistas se construyen solo con funciones puras nuevas del bloque FINANCE-CALC sobre los mismos datos (`accounts`, `months`, `historyTotals`) y con un único dibujante de gráficos de líneas reutilizable; ninguna conoce nombres de cuentas concretos.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (HTML, CSS, JS y tests).
- Claude Code ejecuta los pasos [EXECUTE]; los que usan datos reales, solo en el Mac.
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Ajuste de idioma (decisión del 11/12/2026: la app es solo en español)
La iteración 0 (`P2-I0-spanish-only.md`) deja `const lang = 'es'` y quita todo el inglés, y esta iteración se construye después de ella. En este spec: (1) las tablas de textos tienen una columna **EN que se ignora**: solo se añaden las claves a `I18N.es` (no existe `I18N.en`); (2) no se escribe ninguna comprobación con `applyLanguage('en')`, `lang: 'en'` ni textos en inglés; (3) `applyLanguage(lang)` se escribe `applyLanguage()`; (4) donde un snippet tiene una rama `lang === 'en'`, se queda solo la rama española.

## Prerequisites
- Las iteraciones 1 y 2 están construidas, verificadas y commiteadas: `patrimony.test.js` y `backup.test.js` terminan con código 0, y en el Mac `node tests/finance/reconcile.mjs --section patrimony` termina con `0 FAIL`.
- Existen `private/finanzas-import.json` y `private/finanzas-expected.json` (iteración 2), solo en el Mac.
- Contexto de `journal.html` que se usa aquí (ya existe): el bloque FINANCE-CALC (`finMonthKey`, `finPrevMonthKey`, `finHasBreakdown`, `finMonthTotals`, `finPatrimony`, `finIncrement`, `finDataMonths`, `finCents`, `FIN_GROUPS`, `parseMoneyInput`, `finSanitize`), `finance`, `finMutate(mutator)`, `renderFinance()`, `switchFinanceTab(tab)`, `renderPatrimony()`, `fmtEur`, `fmtEurSigned`, `fmtPctFin`, `finMonthLabel(key, inSentence)`, `masked()`, `escapeHtml()`, `i18n()`, `MONTH_NAMES_SHORT`, `mainTab`, `CAPITAL_EVENT_TRASH_SVG` (icono de papelera), y las clases `.modal-overlay`, `.modal`, `.modal-header`, `.modal-body`, `.modal-footer`, `.form-input`, `.form-select`, `.row-action-btn.danger`, `.panel-card`, `.panel-title`, `.fin-table`, `.fin-toolbar`, `.fin-empty`, `.fin-edit-error`.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
node tests/finance/reconcile.mjs --section patrimony
```
Donde haya Chromium: `patrimony.test.js`, `backup.test.js` y las tres suites de `tests/capital-history/`. Esperado: `journal.html` sin cambios, `JS SYNTAX OK`, `0 FAIL` y todo con código 0. Si algo falla, **para**.

### Step 2 — Funciones puras nuevas [AUTHOR]
En `journal.html`, dentro del bloque FINANCE-CALC, justo **antes** de `// ═══ FINANCE-CALC-END ═══`, añade:
```js
// Serie de evolución: un punto por mes con datos (con desglose o con total), en orden.
function finEvolutionSeries(fin) { return finDataMonths(fin).map(key => ({ key, patrimony: finPatrimony(fin, key) })); }

// Variación de un año: del último mes con datos del año anterior (o, si no hay, del primer mes con datos del año)
// al último mes con datos del año. null si el año no tiene datos.
function finYearSummary(fin, year) {
  const ks = finDataMonths(fin);
  const inYear = ks.filter(k => k.startsWith(`${year}-`));
  if (!inYear.length) return null;
  const prevYear = ks.filter(k => k.startsWith(`${year - 1}-`));
  const from = prevYear.length ? prevYear[prevYear.length - 1] : inYear[0];
  const to = inYear[inYear.length - 1];
  const p0 = finPatrimony(fin, from), p1 = finPatrimony(fin, to);
  const delta = (finCents(p1) - finCents(p0)) / 100;
  return { year, from, to, delta, pct: finCents(p0) === 0 ? null : delta / p0 * 100 };
}

// Meses con algún valor en una cuenta de Inversiones, del más reciente al más antiguo.
function finInvestmentMonths(fin) {
  const inv = fin.accounts.filter(a => a.group === 'investments').map(a => a.id);
  return Object.keys(fin.months).filter(k => inv.some(id => typeof fin.months[k][id] === 'number')).sort().reverse();
}

// Reparto de inversiones de un mes: importe y % de cada cuenta de Inversiones (sin valor = 0), de mayor a menor.
function finInvestmentShares(fin, key) {
  const m = fin.months[key] || {};
  const rows = fin.accounts.filter(a => a.group === 'investments')
    .map(a => ({ id: a.id, name: a.name, value: typeof m[a.id] === 'number' ? m[a.id] : 0 }));
  const totalC = rows.reduce((s, r) => s + finCents(r.value), 0);
  rows.forEach(r => { r.pct = totalC > 0 ? finCents(r.value) / totalC * 100 : null; });
  rows.sort((x, y) => (y.value - x.value) || x.name.localeCompare(y.name));
  return { total: totalC / 100, rows };
}
```

### Step 3 — HTML [AUTHOR]
**a)** En `#area-finance`, justo después del botón `#fin-btn-patrimony`, añade:
```html
      <button class="fin-tab-btn" id="fin-btn-evolution" onclick="switchFinanceTab('evolution')">⏳ Evolución</button>
      <button class="fin-tab-btn" id="fin-btn-investments" onclick="switchFinanceTab('investments')">🥧 Inversiones</button>
```
**b)** En `#fin-toolbar-actions`, antes de `#fin-start-month`, añade:
```html
          <button class="btn btn-ghost" id="fin-manage-accounts" onclick="openFinanceAccounts()">⚙ Gestionar cuentas</button>
```
**c)** Justo después del cierre de `#fin-tab-patrimony` (antes de `</div><!-- /area-finance -->`), añade:
```html
    <!-- FINANZAS · EVOLUCIÓN -->
    <div id="fin-tab-evolution" class="fin-tab-content">
      <div class="panel-card">
        <div class="panel-title" id="fin-evolution-title">Evolución del patrimonio</div>
        <canvas id="fin-evolution-chart" class="fin-chart"></canvas>
      </div>
      <div class="fin-empty" id="fin-evolution-empty" style="display:none; margin-top:1.5rem;"></div>
      <div class="table-wrapper" style="margin-top:1.5rem;">
        <table class="fin-table fin-evolution-table">
          <thead id="fin-evolution-head"></thead>
          <tbody id="fin-evolution-body"></tbody>
        </table>
      </div>
    </div>

    <!-- FINANZAS · INVERSIONES -->
    <div id="fin-tab-investments" class="fin-tab-content">
      <div class="fin-toolbar">
        <div class="panel-title" id="fin-investments-title">Reparto de inversiones</div>
        <select class="form-select" id="fin-inv-month" onchange="setFinanceInvestmentsMonth(this.value)"></select>
      </div>
      <div class="panel-card">
        <div id="fin-inv-list"></div>
        <div class="fin-empty" id="fin-inv-empty" style="display:none; margin:0;"></div>
      </div>
    </div>
```
**d)** Justo después del cierre del modal `#capitalUpdateModal`, añade el gestor de cuentas:
```html
<!-- ─── MODAL DE CUENTAS (FINANZAS) ─── -->
<div class="modal-overlay" id="financeAccountsModal" onclick="if (event.target.id === 'financeAccountsModal') closeFinanceAccounts()">
  <div class="modal">
    <div class="modal-header">
      <h3 style="font-size:15px;" id="fin-accounts-title">Cuentas</h3>
      <button class="action-btn" onclick="closeFinanceAccounts()">✕</button>
    </div>
    <div class="modal-body">
      <div id="fin-accounts-list"></div>
      <div class="fin-account-add">
        <input type="text" class="form-input" id="fin-new-account-name" maxlength="40" autocomplete="off" onkeydown="if (event.key === 'Enter') addFinanceAccount()">
        <select class="form-select" id="fin-new-account-group"></select>
        <button class="btn btn-primary" id="fin-add-account-btn" onclick="addFinanceAccount()">＋ Añadir cuenta</button>
      </div>
      <div class="fin-edit-error" id="fin-accounts-error" role="alert"></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" id="fin-accounts-close" onclick="closeFinanceAccounts()">Cerrar</button>
    </div>
  </div>
</div>
```

### Step 4 — CSS [AUTHOR]
Debajo de las reglas `/* ─── FINANZAS ─── */` de la iteración 1 añade:
```css
  .fin-chart { width: 100%; height: 300px; display: block; margin-top: 12px; }
  .fin-account-group-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-secondary); margin: 14px 0 6px; }
  .fin-account-item, .fin-account-add { display: grid; grid-template-columns: 1fr 170px auto; gap: 8px; align-items: center; margin-bottom: 8px; }
  .fin-account-add { margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--border); }
  .fin-year-row td { background: var(--bg-secondary); color: var(--text-primary); font-family: var(--sans); font-weight: 700; text-align: left; }
  .fin-year-summary { font-family: var(--mono); font-weight: 500; color: var(--text-secondary); margin-left: 12px; }
  .fin-evolution-table td.positive { color: var(--green); }
  .fin-evolution-table td.negative { color: var(--red); }
  .fin-inv-row { display: grid; grid-template-columns: minmax(140px, 1.2fr) 2fr 130px 80px; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border-subtle); font-size: 13px; }
  .fin-inv-row--head { font-size: 11px; font-weight: 600; text-transform: uppercase; color: var(--text-muted); }
  .fin-inv-row--zero { opacity: 0.55; }
  .fin-inv-row--total { font-weight: 700; border-bottom: none; border-top: 1px solid var(--border); }
  .fin-inv-amount, .fin-inv-pct { font-family: var(--mono); font-size: 12px; text-align: right; font-variant-numeric: tabular-nums; }
  .fin-inv-bar { height: 8px; background: var(--bg-hover); border-radius: 4px; overflow: hidden; }
  .fin-inv-bar-fill { height: 100%; background: var(--gold); border-radius: 4px; }
```
Valores que comprueban los tests (`VIS3`): barra de 8 px de alto, pista `rgb(38, 38, 38)`, relleno `rgb(201, 162, 75)`; cifras en `IBM Plex Mono` a la derecha; incremento positivo `rgb(87, 185, 138)` y negativo `rgb(199, 84, 80)`.

### Step 5 — Textos ES/EN [AUTHOR]
Añade a los dos diccionarios, justo debajo de `storage_full_finance`:

| Clave | ES | EN |
|---|---|---|
| `fin_tab_evolution` | `Evolución` | `Evolution` |
| `fin_tab_investments` | `Inversiones` | `Investments` |
| `fin_manage_accounts` | `Gestionar cuentas` | `Manage accounts` |
| `fin_accounts_title` | `Cuentas` | `Accounts` |
| `fin_add_account` | `Añadir cuenta` | `Add account` |
| `fin_account_name_placeholder` | `Nombre de la cuenta` | `Account name` |
| `fin_account_name_invalid` | `El nombre debe tener entre 1 y 40 caracteres.` | `The name must be 1 to 40 characters long.` |
| `fin_account_name_taken` | `Ya hay una cuenta llamada «{name}».` | `There is already an account called “{name}”.` |
| `fin_delete_account_hint` | `Borrar esta cuenta` | `Delete this account` |
| `fin_delete_account_confirm` | `¿Borrar la cuenta «{name}»? Se perderán sus {n} valores mensuales y los totales cambiarán. Solo podrás recuperarlos con un backup.` | `Delete the account “{name}”? Its {n} monthly values will be lost and the totals will change. You can only get them back from a backup.` |
| `fin_close` | `Cerrar` | `Close` |
| `fin_evolution_title` | `Evolución del patrimonio` | `Net worth evolution` |
| `fin_evolution_empty` | `Todavía no hay meses con datos.` | `No months with data yet.` |
| `fin_col_month` | `Mes` | `Month` |
| `fin_col_patrimony` | `Patrimonio` | `Net worth` |
| `fin_col_change` | `Incremento` | `Change` |
| `fin_col_change_pct` | `Incremento %` | `Change %` |
| `fin_year_summary` | `{year}: {amount} ({pct}) respecto a {from}` | `{year}: {amount} ({pct}) vs {from}` |
| `fin_investments_title` | `Reparto de inversiones` | `Investment breakdown` |
| `fin_col_amount` | `Importe` | `Amount` |
| `fin_col_share` | `% del total` | `% of total` |
| `fin_total` | `Total` | `Total` |
| `fin_investments_empty` | `Este mes no tiene inversiones registradas.` | `No investments recorded for this month.` |

Y cambia el texto de `fin_empty` (iteración 1) en los dos idiomas:
- ES: `Todavía no hay datos de Finanzas. Usa «Importar» para cargar un backup o «Gestionar cuentas» para crear tus cuentas.`
- EN: `No Finance data yet. Use “Import” to load a backup or “Manage accounts” to create your accounts.`

(`fin_total` es igual en los dos idiomas a propósito.)

### Step 6 — Gráfico de líneas, Evolución e Inversiones [AUTHOR]
En `journal.html`, justo **antes** de `function refreshApp() {` (después del bloque `// ═══ FINANZAS · interfaz ═══` de la iteración 1), añade:
```js
// ─── Gráfico de líneas de Finanzas (mismo estilo que la curva de equidad) ───
// points: [{ label, value|null }]. Los null cortan la línea (no se dibujan como 0). target: línea discontinua opcional.
function drawFinanceLineChart(canvas, { points, target = null, targetLabel = '', height = 300 }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.offsetWidth, H = height;
  canvas.width = W; canvas.height = H;
  const vals = points.map(p => p.value).filter(v => v !== null);
  if (!W || (!vals.length && target === null)) return;
  const all = target === null ? vals : [...vals, target];
  const min = Math.min(...all), max = Math.max(...all);
  const rawRange = (max - min) || Math.max(Math.abs(max), 1) * 0.1;
  const vMin = min - rawRange * 0.1, vMax = max + rawRange * 0.1, range = (vMax - vMin) || 1;
  ctx.font = '10px "IBM Plex Mono", monospace';
  const yTicks = 4, yLabels = [];
  for (let t = 0; t <= yTicks; t++) yLabels.push(masked(fmtEur(vMin + range * t / yTicks)));
  const padLeft = Math.ceil(Math.max(...yLabels.map(s => ctx.measureText(s).width))) + 14;
  const padRight = 14, padTop = 16, padBottom = 26;
  const cw = W - padLeft - padRight, ch = H - padTop - padBottom;
  const px = i => padLeft + (points.length === 1 ? cw / 2 : (i / (points.length - 1)) * cw);
  const py = v => padTop + ch - ((v - vMin) / range) * ch;

  ctx.strokeStyle = 'rgba(154,154,154,0.15)'; ctx.lineWidth = 1;
  ctx.fillStyle = '#9A9A9A'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let t = 0; t <= yTicks; t++) {
    const y = py(vMin + range * t / yTicks);
    ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(W - padRight, y); ctx.stroke();
    ctx.fillText(yLabels[t], padLeft - 8, y);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const stride = Math.ceil(points.length / Math.max(1, Math.floor(cw / 56)));
  points.forEach((p, i) => { if (i % stride === 0 || i === points.length - 1) ctx.fillText(p.label, px(i), padTop + ch + 8); });

  if (target !== null) {
    ctx.save();
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#9A9A9A'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(padLeft, py(target)); ctx.lineTo(W - padRight, py(target)); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#9A9A9A'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText(targetLabel, W - padRight, py(target) - 4);
  }
  ctx.strokeStyle = '#C9A24B'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  let open = false;
  points.forEach((p, i) => {
    if (p.value === null) { open = false; return; }
    if (!open) { ctx.moveTo(px(i), py(p.value)); open = true; } else ctx.lineTo(px(i), py(p.value));
  });
  ctx.stroke();
  ctx.fillStyle = '#C9A24B';
  points.forEach((p, i) => { if (p.value !== null) { ctx.beginPath(); ctx.arc(px(i), py(p.value), 3, 0, Math.PI * 2); ctx.fill(); } });
}

function finShortMonthLabel(key) { const [y, m] = key.split('-').map(Number); return `${MONTH_NAMES_SHORT[lang][m - 1]} ${String(y).slice(2)}`; }

function renderEvolution() {
  const series = finEvolutionSeries(finance);
  const empty = document.getElementById('fin-evolution-empty');
  empty.style.display = series.length ? 'none' : 'block';
  empty.textContent = i18n('fin_evolution_empty');
  drawFinanceLineChart(document.getElementById('fin-evolution-chart'), { points: series.map(s => ({ label: finShortMonthLabel(s.key), value: s.patrimony })) });

  document.getElementById('fin-evolution-head').innerHTML = `<tr><th class="fin-col-account">${i18n('fin_col_month')}</th><th>${i18n('fin_col_patrimony')}</th><th>${i18n('fin_col_change')}</th><th>${i18n('fin_col_change_pct')}</th></tr>`;
  const years = [...new Set(series.map(s => Number(s.key.slice(0, 4))))].sort((a, b) => b - a);   // el año más reciente primero
  let rows = '';
  years.forEach(year => {
    const sum = finYearSummary(finance, year);
    const text = i18n('fin_year_summary', { year, amount: masked(fmtEurSigned(sum.delta)), pct: sum.pct === null ? '—' : fmtPctFin(sum.pct, true), from: finMonthLabel(sum.from, true) });
    rows += `<tr class="fin-year-row" data-year="${year}"><td colspan="4">${year}<span class="fin-year-summary">${escapeHtml(text.slice(String(year).length + 2))}</span></td></tr>`;
    series.filter(s => s.key.startsWith(`${year}-`)).forEach(s => {
      const inc = finIncrement(finance, s.key);
      const cls = inc && inc.delta !== 0 ? (inc.delta > 0 ? 'positive' : 'negative') : '';
      rows += `<tr data-month="${s.key}"><td class="fin-col-account">${finMonthLabel(s.key)}</td><td>${masked(fmtEur(s.patrimony))}</td>`
        + `<td class="${cls}">${inc ? masked(fmtEurSigned(inc.delta)) : FIN_EMPTY_HTML}</td>`
        + `<td class="${cls}">${inc && inc.pct !== null ? fmtPctFin(inc.pct, true) : FIN_EMPTY_HTML}</td></tr>`;
    });
  });
  document.getElementById('fin-evolution-body').innerHTML = rows;
}

let financeInvMonth = null;
function setFinanceInvestmentsMonth(key) { financeInvMonth = key; renderInvestments(); }
function renderInvestments() {
  const months = finInvestmentMonths(finance);
  if (!months.includes(financeInvMonth)) financeInvMonth = months[0] || null;
  const sel = document.getElementById('fin-inv-month');
  sel.innerHTML = months.map(k => `<option value="${k}"${k === financeInvMonth ? ' selected' : ''}>${finMonthLabel(k)}</option>`).join('');
  sel.style.display = months.length ? '' : 'none';
  const list = document.getElementById('fin-inv-list');
  const empty = document.getElementById('fin-inv-empty');
  const data = financeInvMonth ? finInvestmentShares(finance, financeInvMonth) : null;
  if (!data || finCents(data.total) <= 0) {
    list.innerHTML = '';
    empty.style.display = 'block';
    empty.textContent = i18n('fin_investments_empty');
    return;
  }
  empty.style.display = 'none';
  const head = `<div class="fin-inv-row fin-inv-row--head"><span>${i18n('fin_col_account')}</span><span></span><span class="fin-inv-amount">${i18n('fin_col_amount')}</span><span class="fin-inv-pct">${i18n('fin_col_share')}</span></div>`;
  const rows = data.rows.map(r => `<div class="fin-inv-row${finCents(r.value) === 0 ? ' fin-inv-row--zero' : ''}" data-account="${r.id}">`
    + `<span class="fin-inv-name">${escapeHtml(r.name)}</span>`
    + `<div class="fin-inv-bar"><div class="fin-inv-bar-fill" style="width:${Math.max(0, Math.min(100, r.pct)).toFixed(2)}%"></div></div>`
    + `<span class="fin-inv-amount">${masked(fmtEur(r.value))}</span><span class="fin-inv-pct">${fmtPctFin(r.pct, false)}</span></div>`).join('');
  const total = `<div class="fin-inv-row fin-inv-row--total"><span>${i18n('fin_total')}</span><span></span><span class="fin-inv-amount">${masked(fmtEur(data.total))}</span><span class="fin-inv-pct">${fmtPctFin(100, false)}</span></div>`;
  list.innerHTML = head + rows + total;
}
```
Y en `renderFinance()` sustituye `if (financeTab === 'patrimony') renderPatrimony();` por:
```js
  if (financeTab === 'patrimony') renderPatrimony();
  else if (financeTab === 'evolution') renderEvolution();
  else if (financeTab === 'investments') renderInvestments();
```
Al final del script, junto al `window.addEventListener('resize', …)` existente, añade:
```js
window.addEventListener('resize', () => { if (mainTab === 'finance') renderFinance(); });
```
(La línea de resumen del año se construye con `i18n('fin_year_summary', …)` y se muestra sin el prefijo "`<año>: `", porque el año ya va al principio de la fila.)

### Step 7 — Gestor de cuentas [AUTHOR]
A continuación del código del Step 6 añade:
```js
// ─── Gestor de cuentas ───
function finNewId(prefix) { return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; }
function finAccountNameError(name, exceptId) {
  const n = String(name).trim();
  if (n.length < 1 || n.length > 40) return i18n('fin_account_name_invalid');
  if (finance.accounts.some(a => a.id !== exceptId && a.name.toLowerCase() === n.toLowerCase())) return i18n('fin_account_name_taken', { name: n });
  return null;
}
function finGroupOptions(selected) {
  return FIN_GROUPS.map(g => `<option value="${g}"${g === selected ? ' selected' : ''}>${i18n('fin_group_' + g)}</option>`).join('');
}
function openFinanceAccounts() {
  document.getElementById('fin-accounts-error').textContent = '';
  document.getElementById('fin-new-account-name').value = '';
  renderFinanceAccountsList();
  document.getElementById('financeAccountsModal').classList.add('open');
  setTimeout(() => document.getElementById('fin-new-account-name').focus(), 0);
}
function closeFinanceAccounts() {
  if (document.activeElement && document.getElementById('financeAccountsModal').contains(document.activeElement)) document.activeElement.blur();
  document.getElementById('financeAccountsModal').classList.remove('open');
}
function renderFinanceAccountsList() {
  document.getElementById('fin-new-account-group').innerHTML = finGroupOptions(document.getElementById('fin-new-account-group').value || 'liquidity');
  document.getElementById('fin-accounts-list').innerHTML = FIN_GROUPS.map(g => {
    const accs = finance.accounts.filter(a => a.group === g);
    return `<div class="fin-account-group-title">${i18n('fin_group_' + g)}</div>` + (accs.length ? accs.map(a =>
      `<div class="fin-account-item" data-account="${a.id}">`
      + `<input type="text" class="form-input fin-account-name" maxlength="40" value="${escapeHtml(a.name)}" onchange="renameFinanceAccount('${a.id}', this.value)" onkeydown="if (event.key === 'Enter') this.blur()">`
      + `<select class="form-select fin-account-group" onchange="setFinanceAccountGroup('${a.id}', this.value)">${finGroupOptions(a.group)}</select>`
      + `<button class="row-action-btn danger" title="${escapeHtml(i18n('fin_delete_account_hint'))}" onclick="deleteFinanceAccount('${a.id}')">${CAPITAL_EVENT_TRASH_SVG}</button>`
      + `</div>`).join('') : `<div class="fin-cell-empty" style="font-size:12px; margin-bottom:8px;">${i18n('fin_no_group_accounts')}</div>`);
  }).join('');
}
function addFinanceAccount() {
  const nameEl = document.getElementById('fin-new-account-name');
  const group = document.getElementById('fin-new-account-group').value;
  const errorEl = document.getElementById('fin-accounts-error');
  const err = finAccountNameError(nameEl.value, null);
  if (err) { errorEl.textContent = err; return; }
  if (!FIN_GROUPS.includes(group)) return;
  if (finMutate(f => { f.accounts.push({ id: finNewId('acc'), name: nameEl.value.trim(), group, linked: false }); })) {
    nameEl.value = '';
    errorEl.textContent = '';
  }
  renderFinanceAccountsList();
}
function renameFinanceAccount(id, value) {
  const errorEl = document.getElementById('fin-accounts-error');
  const err = finAccountNameError(value, id);
  if (err) { errorEl.textContent = err; renderFinanceAccountsList(); return; }   // vuelve a mostrar el nombre guardado
  errorEl.textContent = '';
  finMutate(f => { f.accounts.find(a => a.id === id).name = String(value).trim(); });
  renderFinanceAccountsList();
}
function setFinanceAccountGroup(id, group) {
  if (!FIN_GROUPS.includes(group)) return;
  finMutate(f => { const a = f.accounts.find(x => x.id === id); a.group = group; if (group !== 'investments') a.linked = false; });
  renderFinanceAccountsList();
}
function deleteFinanceAccount(id) {
  const acc = finance.accounts.find(a => a.id === id);
  if (!acc) return;
  const n = Object.values(finance.months).filter(m => typeof m[id] === 'number').length;
  if (!confirm(i18n('fin_delete_account_confirm', { name: acc.name, n }))) return;   // Cancelar: no cambia nada
  finMutate(f => {
    f.accounts = f.accounts.filter(a => a.id !== id);
    Object.keys(f.months).forEach(k => { delete f.months[k][id]; if (!Object.keys(f.months[k]).length) delete f.months[k]; });
  });
  renderFinanceAccountsList();
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.getElementById('financeAccountsModal').classList.contains('open')) closeFinanceAccounts();
});
```
Los ids van entre comillas simples en los `onclick` porque `finSanitize()` solo admite ids con letras, números, `_` y `-`.

En `applyLanguage()`, junto a las líneas de Finanzas de la iteración 1, añade:
```js
  document.getElementById('fin-btn-evolution').textContent = '⏳ ' + i18n('fin_tab_evolution');
  document.getElementById('fin-btn-investments').textContent = '🥧 ' + i18n('fin_tab_investments');
  document.getElementById('fin-manage-accounts').textContent = '⚙ ' + i18n('fin_manage_accounts');
  document.getElementById('fin-evolution-title').textContent = i18n('fin_evolution_title');
  document.getElementById('fin-investments-title').textContent = i18n('fin_investments_title');
  document.getElementById('fin-accounts-title').textContent = i18n('fin_accounts_title');
  document.getElementById('fin-add-account-btn').textContent = '＋ ' + i18n('fin_add_account');
  document.getElementById('fin-new-account-name').placeholder = i18n('fin_account_name_placeholder');
  document.getElementById('fin-accounts-close').textContent = i18n('fin_close');
  if (document.getElementById('financeAccountsModal').classList.contains('open')) renderFinanceAccountsList();
```

### Step 8 — Conciliación de evolución e inversiones con la hoja [AUTHOR]
**a)** En `tests/finance/reconcile.mjs`, sustituye la línea `// Las secciones evolution, investments y goals se añaden en las iteraciones 3 y 4.` por:
```js
if (want('evolution')) {
  for (const [key, v] of Object.entries(exp.evolution.months)) check(`evolution/${key}`, C.finPatrimony(fin, key), v);
  const series = C.finEvolutionSeries(fin);
  check('evolution/points', series.length, Object.keys(exp.evolution.months).length);
  for (const [year, e] of Object.entries(exp.evolution.years)) {
    const s = C.finYearSummary(fin, Number(year));
    check(`evolution/${year}/from-to`, s && (s.from === e.from && s.to === e.to ? 1 : 0), 1);
    check(`evolution/${year}/delta`, s && s.delta, e.delta);
    check(`evolution/${year}/pct`, s && s.pct, e.pct, 'pct');
  }
}
if (want('investments')) {
  for (const [key, e] of Object.entries(exp.investments)) {
    const d = C.finInvestmentShares(fin, key);
    check(`investments/${key}/total`, d.total, e.total);
    for (const [id, r] of Object.entries(e.rows)) {
      const row = d.rows.find(x => x.id === id);
      check(`investments/${key}/${id}/value`, row && row.value, r.value);
      check(`investments/${key}/${id}/pct`, row && row.pct, r.pct, 'pct');
    }
  }
}
// La sección goals se añade en la iteración 4.
```
**b)** Paso de datos (se ejecuta en el Step 9, solo en el Mac): `private/finanzas-expected.json` gana dos claves, sacadas de la hoja:
- `evolution`: `months` = para cada mes de EVOLUCION TOTAL, su patrimonio; en los meses con desglose se usa la fila PATRIMONIO TOTAL de la pestaña de patrimonio (si las dos pestañas difieren, se añade el mes a `corrections`); `years` = para cada año, `{ from, to, delta, pct }` calculados a mano desde esas cifras con la regla de `AC-UC09-2` (`pct` con 2 decimales).
- `investments`: para cada mes con desglose, `{ total, rows }` con `total` = TOTAL INVERSIONES y `rows` = `{ <id de cuenta>: { value, pct } }`, donde `value` es la fila de la cuenta y `pct` = `value / total * 100` con 2 decimales; para el último mes, los importes también deben coincidir con la pestaña INVERSIONES.

### Step 9 — Actualizar las cifras esperadas y conciliar [EXECUTE]
Solo en el Mac: añade `evolution` e `investments` a `private/finanzas-expected.json` tal y como dice el Step 8b (con un script que se quede en `private/`), y después:
```bash
cd ~/Documents/VSCODE/tradingjournal
node tests/finance/reconcile.mjs --section all
node tests/finance/no-real-data.mjs
git ls-files private | wc -l
```
Esperado: `=== N PASS, 0 FAIL ===` sin importes impresos; `NO REAL DATA OK`; `0`.

### Step 10 — Tests de cuentas, evolución e inversiones [AUTHOR]
**`tests/finance/accounts.test.js`** (conjunto inventado; "hoy" = 2026-04-15):
- **AC-UC08-1:** en el gestor, nombre `"Bróker nuevo"` y grupo Inversiones → "Añadir cuenta": la cuenta aparece en `finance.accounts` con un id que cumple `^[A-Za-z0-9_-]{1,40}$`, en la tabla de Patrimonio es la última fila de Inversiones (después de Cripto) y sus 12 celdas de 2026 muestran `—`; `tradelog_finance` la contiene.
- **AC-UC08-2:** renombrar "Cripto" a "Criptomonedas" (escribir en su campo y salir) conserva `finance.months[*].crypto`; cambiar el grupo de "Efectivo" a Inversiones: sus valores siguen (enero 200), Total Liquidez de enero pasa a `1.500,30 €` y Total Inversiones de enero a `8.000,00 €`, y el patrimonio de enero no cambia (`9.000,30 €`).
- **AC-UC08-3:** añadir con nombre `""`, `"   "` o de 41 caracteres → `#fin-accounts-error` = `i18n('fin_account_name_invalid')` y no se añade nada; añadir `"banco uno"` → `i18n('fin_account_name_taken', { name: 'banco uno' })`; renombrar "Oro físico" a `"CRIPTO"` → mensaje de nombre repetido y el campo vuelve a mostrar "Oro físico". En ningún caso cambia `tradelog_finance`.
- **AC-UC08-4:** borrar "Fondo indexado" con `watchDialogs(page, { accept: false })` → el `confirm` es exactamente `i18n('fin_delete_account_confirm', { name: 'Fondo indexado', n: 3 })` y nada cambia; con `accept: true` → la cuenta desaparece de `finance.accounts`, `finance.months['2026-01']` ya no tiene `etf`, y Total Inversiones de enero pasa a `3.800,00 €`.
- **AC-UC08-5:** añadir una cuenta llamada `<img src=x onerror=alert(1)>` en Inversiones con un valor en marzo: el texto de su fila en Patrimonio, el valor de su campo en el gestor, su fila en Inversiones (marzo) y el texto del `confirm` al borrarla contienen literalmente `<img src=x onerror=alert(1)>`; no existe ningún elemento `img` dentro de `#area-finance` ni de `#financeAccountsModal`, y no aparece ningún `alert` con texto `1`.
- **AC-UC09-1:** en Evolución, interceptando `arc` y `fillText` del canvas durante `renderFinance()` (como hace `snapshot()`): 5 puntos dibujados (nov-25, dic-25, ene-26, feb-26, mar-26) en orden de izquierda a derecha y ninguno con valor 0; con un mes intermedio sin datos (quitar `2026-02`), 4 puntos y ninguno con valor 0.
- **AC-UC09-2:** la tabla tiene primero la fila del año 2026 y luego la de 2025; la fila de 2026 contiene `-2.050,00 € (-20,50%) respecto a diciembre 2025`; la de 2025 contiene `+1.000,00 € (+11,11%) respecto a noviembre 2025`; las filas de mes de 2026 son Enero 2026, Febrero 2026, Marzo 2026 con patrimonio `9.000,30 €`, `9.250,00 €`, `7.950,00 €` e incremento `-999,70 €` / `-10,00%`, `+249,70 €` / `+2,77%`, `-1.300,00 €` / `-14,05%`; Noviembre 2025 muestra `—` en los dos incrementos.
- **AC-UC09-4:** con "ocultar balance": todas las celdas de importe y los importes de las filas de año son `***`, los % siguen; las etiquetas del eje Y del gráfico (`fillText` interceptado) son todas `***`.
- **AC-UC10-1:** el selector lista `Marzo 2026`, `Febrero 2026`, `Enero 2026` en ese orden y empieza en marzo; filas de marzo: Fondo indexado `4.100,00 €` `57,34%`, Oro físico `3.050,00 €` `42,66%`, Cripto `0,00 €` `0,00%` (con clase `fin-inv-row--zero`); total `7.150,00 €` y `100,00%`; el ancho de cada barra es su %; elegir febrero → Fondo indexado `52,83%`, Oro físico `38,99%`, Cripto `8,18%` y la suma de los tres % está a ±0,01 de 100.
- **AC-UC10-3:** con un mes `2026-02: { gold: 0, etf: 0 }` como único mes con inversiones: `#fin-inv-empty` visible con `i18n('fin_investments_empty')`, sin filas ni barras y sin `NaN`/`Infinity` en la página; sin ninguna cuenta de Inversiones, igual y el selector oculto.
- **AC-UC10-4:** con "ocultar balance", importes y total `***`; los % siguen.
- **NEG3:** (1) Cancelar el borrado no cambia nada (ya en `AC-UC08-4`); (2) cambiar el grupo de una cuenta a un valor no válido con `setFinanceAccountGroup('bank', 'otros')` no hace nada; (3) Escape cierra el gestor; (4) regresión de `AC-UC06-6`: añadir, renombrar, cambiar de grupo y borrar cuentas no modifica ninguna clave de Trading; (5) regresión de `AC-UC06-3`.
- **VIS3:** estilos del Step 4 (altura 8 px y colores de la barra; cifras en IBM Plex Mono a la derecha; incrementos verde/rojo en la tabla de evolución).

### Step 11 — Sintaxis y todos los tests [EXECUTE]
En el Mac: `JS SYNTAX OK`, `CALC BLOCK PURE` (orden del Step 9 de P2-I1) y `node tests/finance/reconcile.mjs --section all`. Donde haya Chromium:
```bash
node tests/capital-history/engine.test.js
node tests/capital-history/dialog.test.js
node tests/capital-history/history.test.js
node tests/finance/patrimony.test.js
node tests/finance/backup.test.js
node tests/finance/accounts.test.js
```
Esperado: todo con código 0; `accounts.test.js` imprime `PASS` para `AC-UC08-1`..`-5`, `AC-UC09-1`, `-2`, `-4`, `AC-UC10-1`, `-3`, `-4`, `NEG3` y `VIS3`, y ninguna `FAIL`.

---

## Verification (Nora)
- [ ] `AC-UC08-1` (executable) — `node tests/finance/accounts.test.js` imprime `PASS AC-UC08-1`: la cuenta nueva aparece al final de su grupo con los meses vacíos.
- [ ] `AC-UC08-2` (executable) — `PASS AC-UC08-2`: renombrar y cambiar de grupo conservan los valores y recalculan los totales.
- [ ] `AC-UC08-3` (executable) — `PASS AC-UC08-3`: nombres vacíos, largos o repetidos se rechazan con su mensaje y sin cambios.
- [ ] `AC-UC08-4` (executable) — `PASS AC-UC08-4`: el borrado pide confirmación con nombre y número de valores; Cancelar no cambia nada; Aceptar borra cuenta y valores.
- [ ] `AC-UC08-5` (executable) — `PASS AC-UC08-5`: un nombre con HTML se ve literal en todas partes y no ejecuta nada.
- [ ] `AC-UC09-1` (executable) — `PASS AC-UC09-1`: un punto por mes con datos, en orden, sin ceros por meses vacíos.
- [ ] `AC-UC09-2` (executable) — `PASS AC-UC09-2`: tabla por años (el más reciente primero) con meses, incrementos y la variación anual con la regla acordada.
- [ ] `AC-UC09-3` (executable) — En el Mac, `node tests/finance/reconcile.mjs --section evolution` termina con `0 FAIL`.
- [ ] `AC-UC09-4` (executable) — `PASS AC-UC09-4`: importes de la tabla y del eje Y como `***`; % visibles.
- [ ] `AC-UC10-1` (executable) — `PASS AC-UC10-1`: selector del más reciente al más antiguo, filas de mayor a menor con %, barra proporcional y total; los % suman 100.
- [ ] `AC-UC10-2` (executable) — En el Mac, `node tests/finance/reconcile.mjs --section investments` termina con `0 FAIL`.
- [ ] `AC-UC10-3` (executable) — `PASS AC-UC10-3`: mes con total 0 o sin inversiones → mensaje de vacío, sin barras ni divisiones entre 0.
- [ ] `AC-UC10-4` (executable) — `PASS AC-UC10-4`: importes `***` y % visibles.
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG3`: cancelar, grupo no válido, Escape y ninguna clave de Trading modificada.
- [ ] UX — el gestor valida y explica el error (`AC-UC08-3`); borrar dice cuántos valores se pierden (`AC-UC08-4`); Inversiones empieza en el último mes (`AC-UC10-1`).
- [ ] Visual — `VIS3`: barras doradas de 8 px sobre `rgb(38, 38, 38)`; gráfico de evolución con los ejes y la rejilla de la curva de equidad.
- [ ] Privacidad — `no-real-data.mjs` sigue en `NO REAL DATA OK` y `private/` sigue fuera de git.
- [ ] Las iteraciones anteriores siguen intactas: `patrimony.test.js`, `backup.test.js` y las suites de la Fase 1 en verde.
