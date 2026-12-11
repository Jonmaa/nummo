# Phase 2 — Iteration 4: Objetivos

**Proves:** El usuario fija objetivos de patrimonio (nombre, año y cantidad) y ve, sin hacer nada más, el progreso, lo que le falta y un gráfico hacia cada objetivo; con sus datos reales, los % coinciden con su hoja.

**Satisfies:** AC-UC11-1, AC-UC11-2, AC-UC11-3, AC-UC11-4, AC-UC11-5, AC-UC11-6, AC-UC11-7

**Generic design:** Un objetivo es solo un dato (`{ id, name, year, target }`); el progreso y la serie del gráfico salen de dos funciones puras sobre el patrimonio ya calculado, y el gráfico reutiliza `drawFinanceLineChart()` de la iteración 3.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (HTML, CSS, JS y tests).
- Claude Code ejecuta los pasos [EXECUTE]; los que usan datos reales, solo en el Mac.
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Ajuste de idioma (decisión del 11/12/2026: la app es solo en español)
La iteración 0 (`P2-I0-spanish-only.md`) deja `const lang = 'es'` y quita todo el inglés, y esta iteración se construye después de ella. En este spec: (1) las tablas de textos tienen una columna **EN que se ignora**: solo se añaden las claves a `I18N.es` (no existe `I18N.en`); (2) no se escribe ninguna comprobación con `applyLanguage('en')`, `lang: 'en'` ni textos en inglés; (3) `applyLanguage(lang)` se escribe `applyLanguage()`; (4) donde un snippet tiene una rama `lang === 'en'`, se queda solo la rama española.

## Prerequisites
- Las iteraciones 1 a 3 están construidas, verificadas y commiteadas (`patrimony`, `backup` y `accounts` en verde; `reconcile.mjs --section all` con `0 FAIL` en el Mac).
- Contexto de `journal.html` que se usa aquí (ya existe): el bloque FINANCE-CALC (`finLatestMonth`, `finPatrimony`, `finDataMonths`, `finHasData`, `finMonthKey`, `finCents`, `parseMoneyInput`, y `finSanitize`, que ya sanea `goals`), `finance.goals`, `finMutate()`, `renderFinance()`, `switchFinanceTab()`, `drawFinanceLineChart(canvas, { points, target, targetLabel, height })`, `finCurrentMonthKey()`, `finValueForEdit(v)`, `finNewId(prefix)`, `fmtEur`, `fmtPctFin`, `masked`, `escapeHtml`, `i18n`, `MONTH_NAMES_SHORT`, `CAPITAL_EVENT_TRASH_SVG`, y las clases `.modal-overlay`, `.modal.modal-sm`, `.form-group`, `.form-label`, `.form-input`, `.btn-primary`, `.btn-ghost`, `.row-action-btn`, `.fin-chart`, `.fin-toolbar`, `.fin-empty`, `.fin-edit-error`.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
node tests/finance/reconcile.mjs --section all
```
Donde haya Chromium: `patrimony.test.js`, `backup.test.js`, `accounts.test.js` y las tres suites de `tests/capital-history/`. Esperado: todo en verde. Si algo falla, **para**.

### Step 2 — Funciones puras de objetivos [AUTHOR]
Dentro del bloque FINANCE-CALC, justo antes de `// ═══ FINANCE-CALC-END ═══`, añade:
```js
// Progreso de un objetivo con el patrimonio del último mes con datos. null si no hay datos.
function finGoalProgress(fin, goal) {
  const month = finLatestMonth(fin);
  if (!month) return null;
  const patrimony = finPatrimony(fin, month);
  const missing = (finCents(goal.target) - finCents(patrimony)) / 100;
  return { month, patrimony, pct: patrimony / goal.target * 100, missing, achieved: finCents(patrimony) >= finCents(goal.target) };
}

// Serie del gráfico. Objetivo del año en curso: un punto por mes (ene-dic de ese año).
// Otro año: un punto por año, desde el primer año con datos hasta el del objetivo, con el último mes con datos de cada año.
// currentMonthKey = 'AAAA-MM' local (se pasa como argumento para que la función siga siendo pura).
function finGoalSeries(fin, goal, currentMonthKey) {
  const curYear = Number(currentMonthKey.slice(0, 4));
  if (goal.year === curYear) {
    return { mode: 'monthly', points: Array.from({ length: 12 }, (_, i) => {
      const key = finMonthKey(goal.year, i);
      return { key, value: finHasData(fin, key) ? finPatrimony(fin, key) : null };
    }) };
  }
  const ks = finDataMonths(fin);
  const firstYear = ks.length ? Number(ks[0].slice(0, 4)) : goal.year;
  const fromY = Math.min(firstYear, goal.year), toY = Math.max(firstYear, goal.year);
  const points = [];
  for (let y = fromY; y <= toY; y++) {
    const inY = ks.filter(k => k.startsWith(`${y}-`));
    points.push({ key: String(y), value: inY.length ? finPatrimony(fin, inY[inY.length - 1]) : null });
  }
  return { mode: 'yearly', points };
}
```

### Step 3 — HTML [AUTHOR]
**a)** Después del botón `#fin-btn-investments`, añade:
```html
      <button class="fin-tab-btn" id="fin-btn-goals" onclick="switchFinanceTab('goals')">🎯 Objetivos</button>
```
**b)** Después del cierre de `#fin-tab-investments`, añade:
```html
    <!-- FINANZAS · OBJETIVOS -->
    <div id="fin-tab-goals" class="fin-tab-content">
      <div class="fin-toolbar">
        <div class="panel-title" id="fin-goals-title">Objetivos de patrimonio</div>
        <button class="btn btn-primary" id="fin-new-goal" onclick="openFinanceGoal(null)">＋ Nuevo objetivo</button>
      </div>
      <div class="fin-empty" id="fin-goals-empty" style="display:none;"></div>
      <div class="fin-goals-grid" id="fin-goals-list"></div>
    </div>
```
**c)** Después del modal `#financeAccountsModal`, añade:
```html
<!-- ─── MODAL DE OBJETIVO (FINANZAS) ─── -->
<div class="modal-overlay" id="financeGoalModal" onclick="if (event.target.id === 'financeGoalModal') closeFinanceGoal()">
  <div class="modal modal-sm">
    <div class="modal-header">
      <h3 style="font-size:15px;" id="fin-goal-modal-title">Nuevo objetivo</h3>
      <button class="action-btn" onclick="closeFinanceGoal()">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group full">
        <label class="form-label" id="lbl-fin-goal-name" for="fin-goal-name">Nombre</label>
        <input type="text" class="form-input" id="fin-goal-name" maxlength="60" autocomplete="off">
      </div>
      <div class="form-group full" style="margin-top:1rem;">
        <label class="form-label" id="lbl-fin-goal-year" for="fin-goal-year">Año</label>
        <input type="number" class="form-input" id="fin-goal-year" min="2000" max="2100" step="1">
      </div>
      <div class="form-group full" style="margin-top:1rem;">
        <label class="form-label" id="lbl-fin-goal-target" for="fin-goal-target">Cantidad (€)</label>
        <input type="text" class="form-input" id="fin-goal-target" inputmode="decimal" autocomplete="off">
      </div>
      <div class="fin-edit-error" id="fin-goal-error" role="alert" style="margin-top:1rem;"></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-ghost" id="fin-goal-cancel" onclick="closeFinanceGoal()">Cancelar</button>
      <button class="btn btn-primary" id="fin-goal-save" onclick="saveFinanceGoal()">Guardar</button>
    </div>
  </div>
</div>
```

### Step 4 — CSS [AUTHOR]
Debajo de las reglas de Finanzas de la iteración 3 añade:
```css
  .fin-goals-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 1.5rem; }
  .fin-goal-card { background: var(--bg-card); border: 1px solid var(--border); border-radius: 12px; padding: 1.5rem; box-shadow: var(--shadow); }
  .fin-goal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .fin-goal-name { font-size: 15px; font-weight: 700; }
  .fin-goal-meta { font-size: 12px; color: var(--text-secondary); margin-top: 2px; font-family: var(--mono); }
  .fin-goal-actions { display: flex; gap: 6px; }
  .fin-goal-pct { font-family: var(--mono); font-size: 26px; font-weight: 700; color: var(--gold); margin: 14px 0 8px; font-variant-numeric: tabular-nums; }
  .fin-goal-bar { height: 8px; background: var(--bg-hover); border-radius: 4px; overflow: hidden; }
  .fin-goal-bar-fill { height: 100%; background: var(--gold); border-radius: 4px; }
  .fin-goal-foot { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; font-size: 12px; color: var(--text-secondary); font-family: var(--mono); }
  .fin-goal-done-badge { color: var(--green); font-weight: 700; font-family: var(--sans); }
  .fin-goal-card--done .fin-goal-pct { color: var(--green); }
  .fin-goal-card--done .fin-goal-bar-fill { background: var(--green); }
  .fin-goal-chart { height: 200px; }
```
Valores que comprueban los tests (`VIS4`): barra de 8 px, relleno `rgb(201, 162, 75)` y `rgb(87, 185, 138)` al conseguirlo; % en `IBM Plex Mono` 26 px; la línea del objetivo en el gráfico se dibuja con `setLineDash([6, 4])` y color `#9A9A9A`.

### Step 5 — Textos ES/EN [AUTHOR]
Añade a los dos diccionarios, debajo de `fin_investments_empty`:

| Clave | ES | EN |
|---|---|---|
| `fin_tab_goals` | `Objetivos` | `Goals` |
| `fin_goals_title` | `Objetivos de patrimonio` | `Net worth goals` |
| `fin_new_goal` | `Nuevo objetivo` | `New goal` |
| `fin_edit_goal` | `Editar objetivo` | `Edit goal` |
| `fin_goal_name` | `Nombre` | `Name` |
| `fin_goal_year` | `Año` | `Year` |
| `fin_goal_target` | `Cantidad (€)` | `Amount (€)` |
| `fin_goal_meta` | `Para {year} · Objetivo {target}` | `By {year} · Target {target}` |
| `fin_goal_have` | `Tienes {amount}` | `You have {amount}` |
| `fin_goal_missing` | `Te faltan {amount}` | `{amount} to go` |
| `fin_goal_done` | `Conseguido` | `Achieved` |
| `fin_goal_no_data` | `Sin datos de patrimonio todavía` | `No net worth data yet` |
| `fin_goals_empty` | `Todavía no tienes objetivos. Crea uno con «Nuevo objetivo».` | `You have no goals yet. Create one with “New goal”.` |
| `fin_goal_invalid_name` | `El nombre debe tener entre 1 y 60 caracteres.` | `The name must be 1 to 60 characters long.` |
| `fin_goal_invalid_year` | `El año debe estar entre 2000 y 2100.` | `The year must be between 2000 and 2100.` |
| `fin_goal_invalid_target` | `La cantidad debe ser un importe mayor que 0 (por ejemplo 50.000).` | `The amount must be greater than 0 (for example 50,000).` |
| `fin_goal_delete_hint` | `Borrar objetivo` | `Delete goal` |
| `fin_goal_delete_confirm` | `¿Borrar el objetivo «{name}»?` | `Delete the goal “{name}”?` |
| `fin_goal_target_line` | `Objetivo {amount}` | `Target {amount}` |

### Step 6 — Interfaz de objetivos [AUTHOR]
Justo antes de `function refreshApp() {` (después del gestor de cuentas de la iteración 3), añade:
```js
// ─── Objetivos ───
function renderGoals() {
  const list = document.getElementById('fin-goals-list');
  const empty = document.getElementById('fin-goals-empty');
  const goals = finance.goals;
  empty.style.display = goals.length ? 'none' : 'block';
  empty.textContent = i18n('fin_goals_empty');
  const cur = finCurrentMonthKey();
  list.innerHTML = goals.map(g => {
    const pr = finGoalProgress(finance, g);
    const done = !!pr && pr.achieved;
    const pctText = pr ? fmtPctFin(pr.pct, false) : '—';
    const width = pr ? Math.max(0, Math.min(100, pr.pct)).toFixed(2) : '0';
    const foot = !pr ? `<span>${i18n('fin_goal_no_data')}</span>`
      : `<span class="fin-goal-have">${i18n('fin_goal_have', { amount: masked(fmtEur(pr.patrimony)) })}</span>`
        + (done ? `<span class="fin-goal-done-badge">✓ ${i18n('fin_goal_done')}</span>`
                : `<span class="fin-goal-missing">${i18n('fin_goal_missing', { amount: masked(fmtEur(pr.missing)) })}</span>`);
    return `<div class="fin-goal-card${done ? ' fin-goal-card--done' : ''}" data-goal="${g.id}">`
      + `<div class="fin-goal-head"><div><div class="fin-goal-name">${escapeHtml(g.name)}</div>`
      + `<div class="fin-goal-meta">${i18n('fin_goal_meta', { year: g.year, target: masked(fmtEur(g.target)) })}</div></div>`
      + `<div class="fin-goal-actions"><button class="row-action-btn" title="${escapeHtml(i18n('fin_edit_goal'))}" onclick="openFinanceGoal('${g.id}')">✎</button>`
      + `<button class="row-action-btn danger" title="${escapeHtml(i18n('fin_goal_delete_hint'))}" onclick="deleteFinanceGoal('${g.id}')">${CAPITAL_EVENT_TRASH_SVG}</button></div></div>`
      + `<div class="fin-goal-pct">${pctText}</div>`
      + `<div class="fin-goal-bar"><div class="fin-goal-bar-fill" style="width:${width}%"></div></div>`
      + `<div class="fin-goal-foot">${foot}</div>`
      + `<canvas class="fin-chart fin-goal-chart" id="fin-goal-chart-${g.id}"></canvas></div>`;
  }).join('');
  goals.forEach(g => {
    const s = finGoalSeries(finance, g, cur);
    const points = s.points.map((p, i) => ({ label: s.mode === 'monthly' ? MONTH_NAMES_SHORT[lang][i] : p.key, value: p.value }));
    drawFinanceLineChart(document.getElementById(`fin-goal-chart-${g.id}`), {
      points, target: g.target, targetLabel: i18n('fin_goal_target_line', { amount: masked(fmtEur(g.target)) }), height: 200
    });
  });
}

let editingGoalId = null;
function openFinanceGoal(id) {
  editingGoalId = id;
  const g = id ? finance.goals.find(x => x.id === id) : null;
  document.getElementById('fin-goal-modal-title').textContent = i18n(g ? 'fin_edit_goal' : 'fin_new_goal');
  document.getElementById('fin-goal-name').value = g ? g.name : '';
  document.getElementById('fin-goal-year').value = g ? g.year : Number(finCurrentMonthKey().slice(0, 4));
  document.getElementById('fin-goal-target').value = g ? finValueForEdit(g.target) : '';
  document.getElementById('fin-goal-error').textContent = '';
  document.getElementById('financeGoalModal').classList.add('open');
  setTimeout(() => document.getElementById('fin-goal-name').focus(), 0);
}
function closeFinanceGoal() {
  if (document.activeElement && document.getElementById('financeGoalModal').contains(document.activeElement)) document.activeElement.blur();
  document.getElementById('financeGoalModal').classList.remove('open');
}
function saveFinanceGoal() {
  if (!document.getElementById('financeGoalModal').classList.contains('open')) return;
  const errorEl = document.getElementById('fin-goal-error');
  const name = document.getElementById('fin-goal-name').value.trim();
  const year = Number(document.getElementById('fin-goal-year').value);
  const target = parseMoneyInput(document.getElementById('fin-goal-target').value);
  if (name.length < 1 || name.length > 60) { errorEl.textContent = i18n('fin_goal_invalid_name'); return; }
  if (!Number.isInteger(year) || year < 2000 || year > 2100) { errorEl.textContent = i18n('fin_goal_invalid_year'); return; }
  if (Number.isNaN(target) || !(target > 0)) { errorEl.textContent = i18n('fin_goal_invalid_target'); return; }
  const ok = finMutate(f => {
    if (editingGoalId) { const g = f.goals.find(x => x.id === editingGoalId); if (g) Object.assign(g, { name, year, target }); }
    else f.goals.push({ id: finNewId('goal'), name, year, target });
  });
  if (ok) closeFinanceGoal();
}
function deleteFinanceGoal(id) {
  const g = finance.goals.find(x => x.id === id);
  if (!g) return;
  if (!confirm(i18n('fin_goal_delete_confirm', { name: g.name }))) return;   // Cancelar: no cambia nada
  finMutate(f => { f.goals = f.goals.filter(x => x.id !== id); });
}
document.addEventListener('keydown', (e) => {
  if (!document.getElementById('financeGoalModal').classList.contains('open')) return;
  if (e.key === 'Escape') closeFinanceGoal();
  else if (e.key === 'Enter' && e.target && e.target.closest && e.target.closest('#financeGoalModal')) { e.preventDefault(); saveFinanceGoal(); }
});
```
En `renderFinance()`, añade la rama `else if (financeTab === 'goals') renderGoals();`.

En `applyLanguage()`, junto a las líneas de Finanzas, añade:
```js
  document.getElementById('fin-btn-goals').textContent = '🎯 ' + i18n('fin_tab_goals');
  document.getElementById('fin-goals-title').textContent = i18n('fin_goals_title');
  document.getElementById('fin-new-goal').textContent = '＋ ' + i18n('fin_new_goal');
  document.getElementById('lbl-fin-goal-name').textContent = i18n('fin_goal_name');
  document.getElementById('lbl-fin-goal-year').textContent = i18n('fin_goal_year');
  document.getElementById('lbl-fin-goal-target').textContent = i18n('fin_goal_target');
  document.getElementById('fin-goal-cancel').textContent = i18n('cancel');
  document.getElementById('fin-goal-save').textContent = i18n('save');
  if (document.getElementById('financeGoalModal').classList.contains('open')) {
    document.getElementById('fin-goal-modal-title').textContent = i18n(editingGoalId ? 'fin_edit_goal' : 'fin_new_goal');
  }
```

### Step 7 — Conciliación de objetivos con la hoja [AUTHOR]
**a)** En `tests/finance/reconcile.mjs`, sustituye `// La sección goals se añade en la iteración 4.` por:
```js
if (want('goals')) {
  check('goals/count', fin.goals.length, exp.goals.length);
  exp.goals.forEach((e) => {
    const g = fin.goals.find(x => x.id === e.id);
    const p = g && C.finGoalProgress(fin, g);
    check(`goals/${e.id}/pct`, p && p.pct, e.pct, 'pct');
    check(`goals/${e.id}/missing`, p && p.missing, e.missing);
    check(`goals/${e.id}/year-target`, g && (g.year === e.year && Math.round(g.target * 100) === Math.round(e.target * 100) ? 1 : 0), 1);
  });
}
```
**b)** Paso de datos (Step 8, solo en el Mac): `private/finanzas-expected.json` gana `goals` = una entrada por objetivo de la pestaña OBJETIVOS con `{ id, year, target, pct, missing }`, donde `pct` es el % que muestra la hoja (2 decimales) y `missing` = objetivo − patrimonio total de la hoja.

### Step 8 — Actualizar las cifras esperadas y conciliar [EXECUTE]
Solo en el Mac: añade `goals` a `private/finanzas-expected.json` (Step 7b) y ejecuta:
```bash
cd ~/Documents/VSCODE/tradingjournal
node tests/finance/reconcile.mjs --section all
node tests/finance/no-real-data.mjs
```
Esperado: `0 FAIL` sin importes impresos y `NO REAL DATA OK`.

### Step 9 — Tests de objetivos [AUTHOR]
**a) `tests/finance/goals.test.js`** (conjunto inventado de `finance-dataset.js` + objetivos inventados; "hoy" = 2026-04-15; patrimonio del último mes con datos = 7.950,00 € de marzo):
```js
const GOALS = [
  { id: 'g1', name: 'Corto plazo', year: 2026, target: 10000 },   // 79,50 % · faltan 2.050,00 €
  { id: 'g2', name: 'Medio plazo', year: 2027, target: 15900 },   // 50,00 % · faltan 7.950,00 €
  { id: 'g3', name: 'Conseguido',  year: 2025, target: 5000 }     // 159,00 % · conseguido
];
```
- **AC-UC11-1:** "Nuevo objetivo" con nombre `"Viaje"`, año `2028` y cantidad `"20.000"` → `finance.goals` gana `{ name: 'Viaje', year: 2028, target: 20000 }` con id válido y aparece su tarjeta; editar `g1` (botón ✎) muestra sus datos (`10000,00` en el campo de cantidad) y cambiar el año a 2027 lo guarda; con nombre vacío o de 61 caracteres → `i18n('fin_goal_invalid_name')`; año `1999`, `2101` o `2026.5` → `i18n('fin_goal_invalid_year')`; cantidad `"0"`, `"-5"`, `"abc"` o `"1,2,3"` → `i18n('fin_goal_invalid_target')`; en esos casos `tradelog_finance` no cambia y el diálogo sigue abierto.
- **AC-UC11-2:** tarjeta `g1`: `.fin-goal-pct` = `79,50%`, `.fin-goal-have` = `Tienes 7.950,00 €`, `.fin-goal-missing` = `Te faltan 2.050,00 €`, ancho de la barra `79.50%`; `g2`: `50,00%` y `Te faltan 7.950,00 €`; `g3`: `159,00%`, clase `fin-goal-card--done`, `✓ Conseguido`, sin `.fin-goal-missing` y barra al `100.00%`. Con `finance` sin meses, la tarjeta muestra `—` y `Sin datos de patrimonio todavía`.
- **AC-UC11-3:** interceptando `arc`, `lineTo`, `setLineDash` y `fillText` del canvas durante `renderFinance()`: el gráfico de `g1` tiene 12 etiquetas (`Ene`…`Dic`) y 3 puntos (ene, feb, mar); el de `g2` tiene las etiquetas `2025`, `2026`, `2027` y 2 puntos (2025 con el total de diciembre de 2025 y 2026 con marzo); el de `g3` tiene una etiqueta `2025` y 1 punto; los tres llaman a `setLineDash([6, 4])` y escriben `Objetivo …` con su importe. En la página, `finGoalSeries(finance, g2, '2026-04').points` es `[{key:'2025', value:10000}, {key:'2026', value:7950}, {key:'2027', value:null}]`.
- **AC-UC11-4:** borrar `g2` con `accept: false` → el `confirm` es `i18n('fin_goal_delete_confirm', { name: 'Medio plazo' })` y nada cambia; con `accept: true` → desaparece. Un objetivo llamado `<b onclick=alert(1)>x</b>` se ve literal en su tarjeta y en el `confirm`, sin ningún elemento `b` dentro de `#fin-goals-list`.
- **AC-UC11-5:** con "ocultar balance": `.fin-goal-meta` contiene `Objetivo ***`, `.fin-goal-have` = `Tienes ***`, `.fin-goal-missing` = `Te faltan ***`, las etiquetas del eje Y y la del objetivo (`fillText`) son `***` / `Objetivo ***`; `.fin-goal-pct` sigue `79,50%`.
- **AC-UC11-7:** sin objetivos, `#fin-goals-empty` visible con `i18n('fin_goals_empty')`, `#fin-goals-list` vacío y `#fin-new-goal` visible.
- **NEG4:** (1) Cancelar el borrado no cambia nada; (2) Escape cierra el diálogo sin guardar; (3) pulsar Enter dos veces seguidas en el diálogo crea un solo objetivo; (4) llamar a `saveFinanceGoal()` con el diálogo cerrado no hace nada; (5) regresión de `AC-UC06-6` (crear, editar y borrar objetivos no toca ninguna clave de Trading) y de `AC-UC06-3`.
- **VIS4:** estilos del Step 4 (barra 8 px dorada y verde al conseguirlo; % en IBM Plex Mono 26 px; `setLineDash([6, 4])` y `#9A9A9A` en la línea del objetivo).

**b)** En `tests/finance/screenshots.js` añade `goals-es-1280.png` (Finanzas > Objetivos con `GOALS`, a 1280×900) y `goals-hidden-1280.png` (igual con "ocultar balance"), material de `AC-UC11-6`.

### Step 10 — Sintaxis y todos los tests [EXECUTE]
En el Mac: `JS SYNTAX OK`, `CALC BLOCK PURE` y `node tests/finance/reconcile.mjs --section all`. Donde haya Chromium:
```bash
node tests/capital-history/engine.test.js
node tests/capital-history/dialog.test.js
node tests/capital-history/history.test.js
node tests/finance/patrimony.test.js
node tests/finance/backup.test.js
node tests/finance/accounts.test.js
node tests/finance/goals.test.js
node tests/finance/screenshots.js
```
Esperado: todo con código 0; `goals.test.js` imprime `PASS` para `AC-UC11-1`..`-5`, `AC-UC11-7`, `NEG4` y `VIS4`, y ninguna `FAIL`; se listan las capturas de objetivos.

---

## Verification (Nora)
- [ ] `AC-UC11-1` (executable) — `node tests/finance/goals.test.js` imprime `PASS AC-UC11-1`: crear y editar validan nombre, año y cantidad; lo no válido no se guarda.
- [ ] `AC-UC11-2` (executable) — `PASS AC-UC11-2` (79,50 %, 50,00 % y 159,00 % con "Conseguido"; lo que falta; barra acotada al 100 %) y, en el Mac, `node tests/finance/reconcile.mjs --section goals` con `0 FAIL`.
- [ ] `AC-UC11-3` (executable) — `PASS AC-UC11-3`: gráfico mensual para el año en curso, anual para otros años, línea discontinua del objetivo y sin puntos en meses/años sin datos.
- [ ] `AC-UC11-4` (executable) — `PASS AC-UC11-4`: borrar pide confirmación con el nombre; Cancelar no cambia nada; nombres siempre como texto.
- [ ] `AC-UC11-5` (executable) — `PASS AC-UC11-5`: importes `***` (también en el gráfico) y % visible.
- [ ] `AC-UC11-6` (human) — Abre `tests/finance/shots/goals-es-1280.png` y `goals-hidden-1280.png`. Marca sí/no: (1) la línea discontinua del objetivo se distingue de la curva dorada; (2) la tarjeta "Conseguido" se distingue de las demás (verde y con la marca ✓); (3) el % y lo que falta se leen sin esfuerzo; (4) ningún texto se corta ni se solapa con el gráfico. Aprobado solo si los cuatro son "sí".
- [ ] `AC-UC11-7` (executable) — `PASS AC-UC11-7`: sin objetivos, mensaje de vacío y botón "Nuevo objetivo".
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG4`: cancelar, Escape, doble Enter, guardar con el diálogo cerrado y ninguna clave de Trading modificada.
- [ ] UX — el formulario valida los tres campos (`AC-UC11-1`); "Conseguido" sustituye a lo que falta (`AC-UC11-2`).
- [ ] Visual — `VIS4`: barra de 8 px dorada (verde al conseguirlo); línea del objetivo discontinua y gris con su etiqueta.
- [ ] Privacidad — `no-real-data.mjs` sigue en `NO REAL DATA OK`.
- [ ] Las iteraciones anteriores siguen intactas: `patrimony`, `backup`, `accounts` y las suites de la Fase 1 en verde.
