# Phase 2 — Iteration 5: Cuenta vinculada con Trading

> **Sustituida (2026-12-11).** La vinculación va ahora al revés: la cuenta IBKR de Finanzas actualiza el capital de Trading (EUR ÷ tipo USD→EUR), sin casilla y sin tipo manual. Trading ya no escribe en Finanzas. Comportamiento actual: `README.md` y `tests/finance/link.test.js`.

**Proves:** La cuenta del bróker en Finanzas sale sola del capital de Trading convertido a € con el tipo del día, se congela al pasar el mes, y si el tipo de cambio no llega la app avisa, usa el último tipo o el manual, y Trading sigue funcionando igual; además, todos los textos de la fase existen en ES y EN.

**Satisfies:** AC-UC12-1, AC-UC12-2, AC-UC12-3, AC-UC12-4, AC-UC12-5, AC-UC12-6, AC-UC12-7, AC-UC12-8, AC-UC12-9, AC-UC12-10, AC-UC12-11, AC-UC06-7

**Generic design:** La vinculación es un indicador (`linked`) en una cuenta cualquiera de Inversiones y un único punto de lectura de Trading (`currentCapital()`); el tipo de cambio es un dato más de `finance` (`fx`) con su fuente y su fecha, y la petición de red está aislada en una función que puede fallar sin afectar a nada más.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (HTML, CSS, JS y tests).
- Claude Code ejecuta los pasos [EXECUTE]; los tests simulan el servicio de tipos de cambio (no salen a internet).
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Ajuste de idioma (decisión del 11/12/2026: la app es solo en español)
La iteración 0 (`P2-I0-spanish-only.md`) deja `const lang = 'es'` y quita todo el inglés, y esta iteración se construye después de ella. En este spec: (1) las tablas de textos tienen una columna **EN que se ignora**: solo se añaden las claves a `I18N.es` (no existe `I18N.en`); (2) no se escribe ninguna comprobación con `applyLanguage('en')`, `lang: 'en'` ni textos en inglés; (3) `applyLanguage(lang)` se escribe `applyLanguage()`; (4) donde un snippet tiene una rama `lang === 'en'`, se queda solo la rama española.

## Prerequisites
- Las iteraciones 1 a 4 están construidas, verificadas y commiteadas (`patrimony`, `backup`, `accounts` y `goals` en verde; `reconcile.mjs --section all` con `0 FAIL` en el Mac).
- Contexto de `journal.html` que se usa aquí (ya existe): `currentCapital()` (capital actual de Trading en $, Fase 1), `refreshApp()` (se ejecuta al abrir la app y tras cualquier cambio de Trading: guardar, editar o borrar un trade, guardar o borrar un cambio de capital, importar), `fmt()`, `formatDate()`, `toDateStr()`, `finance` (con `fx` ya saneado por `finSanitize`), `finMutate()`, `renderFinance()`, `renderPatrimony()`, `finCellHtml(acc, key, cur)`, `startNextFinanceMonth()`, `finStartMonthTarget()`, `finCurrentMonthKey()`, `finMonthName()`, `renderFinanceAccountsList()`, `finIsDate()`, `masked()`, `i18n()`, y las clases `.fin-account-item`, `.btn-ghost`, `.fin-cell`.
- **Servicio de tipos de cambio:** `https://api.frankfurter.dev/v2/rate/usd/eur` (tipos de referencia del BCE, gratuito y sin clave). Respuesta esperada: `{ "date": "AAAA-MM-DD", "base": "USD", "quote": "EUR", "rate": <número> }`. El BCE publica en días laborables hacia las 16:00 CET; en fin de semana el servicio devuelve el último día laborable.
- **Regla del mes en curso:** el valor de la cuenta vinculada solo se escribe en el mes en curso cuando ese mes ya tiene algún valor en otra cuenta (por ejemplo, tras "Empezar <mes>"). Así la vinculación nunca crea un mes con solo esa cuenta, que se vería como una caída del patrimonio.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
grep -c "fetch(" journal.html
```
Donde haya Chromium: las cuatro suites de `tests/finance/` (`patrimony`, `backup`, `accounts`, `goals`) y las tres de `tests/capital-history/`. Esperado: todo en verde; anota el número de `fetch(` (hoy solo la conversión de capturas, `fetch(dataUrl)`). Si algo falla, **para**.

### Step 2 — HTML y CSS [AUTHOR]
**a)** En `#fin-tab-patrimony`, justo después del cierre de `.fin-toolbar`, añade:
```html
      <div class="fin-fx-status" id="fin-fx-status" style="display:none;">
        <span id="fin-fx-status-text"></span>
        <button class="btn btn-ghost fin-fx-btn" id="fin-fx-retry" style="display:none;" onclick="retryUsdEurRate()">Reintentar</button>
        <button class="btn btn-ghost fin-fx-btn" id="fin-fx-manual" onclick="enterManualUsdEurRate()">Tipo manual</button>
      </div>
```
**b)** CSS, debajo de las reglas de Finanzas:
```css
  .fin-fx-status { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--text-secondary); font-family: var(--mono); margin-bottom: 10px; }
  .fin-fx-status--warn { color: var(--gold); }
  .fin-fx-btn { padding: 4px 10px; font-size: 11px; }
  .fin-cell--linked { color: var(--text-secondary); cursor: default; }
  .fin-link-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-secondary); white-space: nowrap; cursor: pointer; }
  .fin-link-toggle input { accent-color: var(--gold); cursor: pointer; }
```
Y cambia `.fin-account-item, .fin-account-add { … grid-template-columns: 1fr 170px auto; … }` por dos reglas: `.fin-account-item { display: grid; grid-template-columns: 1fr 170px 160px auto; gap: 8px; align-items: center; margin-bottom: 8px; }` y `.fin-account-add { display: grid; grid-template-columns: 1fr 170px auto; gap: 8px; align-items: center; margin-bottom: 8px; }` (la regla `.fin-account-add { margin-top… }` de la iteración 3 se mantiene).

Valores que comprueban los tests (`VIS5`): celda vinculada con texto `rgb(154, 154, 154)` y `cursor: default`; línea de estado con aviso en `rgb(201, 162, 75)`.

### Step 3 — Textos ES/EN [AUTHOR]
Añade a los dos diccionarios, debajo de `fin_goal_target_line`:

| Clave | ES | EN |
|---|---|---|
| `fin_link_label` | `Vincular con Trading` | `Link to Trading` |
| `fin_link_confirm` | `La cuenta «{name}» pasará a calcularse desde Trading: capital actual en $ × tipo USD→EUR del día. Su valor de {month} se sustituirá en cuanto el mes tenga datos; los meses anteriores no cambian. ¿Continuar?` | `The account “{name}” will be calculated from Trading: current capital in $ × the day's USD→EUR rate. Its {month} value will be replaced as soon as the month has data; earlier months don't change. Continue?` |
| `fin_fx_status` | `🔗 {name} = {usd} × {rate} (tipo {source} del {date})` | `🔗 {name} = {usd} × {rate} ({source} rate of {date})` |
| `fin_fx_source_ecb` | `BCE` | `ECB` |
| `fin_fx_source_manual` | `manual` | `manual` |
| `fin_fx_loading` | `Obteniendo el tipo de cambio USD→EUR…` | `Getting the USD→EUR exchange rate…` |
| `fin_fx_stale` | `No se pudo obtener el tipo de hoy (sin conexión o servicio no disponible). Se usa el del {date}.` | `Today's rate couldn't be fetched (offline or service unavailable). Using the one from {date}.` |
| `fin_fx_none` | `No hay tipo de cambio USD→EUR: introdúcelo a mano.` | `There is no USD→EUR rate: enter it by hand.` |
| `fin_fx_waiting_month` | `🔗 {name} se calculará desde Trading cuando empieces {month}.` | `🔗 {name} will be calculated from Trading when you start {month}.` |
| `fin_fx_refresh` | `Reintentar` | `Retry` |
| `fin_fx_manual` | `Tipo manual` | `Manual rate` |
| `fin_fx_manual_prompt` | `Tipo USD→EUR (por ejemplo 0,92):` | `USD→EUR rate (for example 0.92):` |
| `fin_fx_invalid` | `Tipo no válido: debe ser un número entre 0,5 y 2.` | `Invalid rate: it must be a number between 0.5 and 2.` |
| `fin_linked_hint` | `Calculado desde Trading: {usd} × {rate}` | `Calculated from Trading: {usd} × {rate}` |

(`fin_fx_source_manual` es igual en los dos idiomas a propósito.)

### Step 4 — Vinculación y tipo de cambio [AUTHOR]
Justo antes de `function refreshApp() {` (después del código de objetivos), añade:
```js
// ─── Cuenta vinculada con Trading (USD → EUR del día) ───
const FX_URL = 'https://api.frankfurter.dev/v2/rate/usd/eur';
const FX_RETRY_MS = 10 * 60 * 1000;
const fxState = { status: 'idle', lastAttempt: 0, inFlight: null };

function finLinkedAccount() { return finance.accounts.find(a => a.linked) || null; }
// El mes en curso está "empezado" si tiene algún valor en una cuenta que no sea la vinculada.
function finCurrentMonthStarted() {
  const m = finance.months[finCurrentMonthKey()];
  return !!m && finance.accounts.some(a => !a.linked && typeof m[a.id] === 'number');
}
function finFmtRate(r) { return r.toFixed(4).replace('.', ','); }

// Única petición de red de Finanzas: sin credenciales, sin referrer, sin ningún importe; 8 s como máximo.
async function fetchUsdEurRate() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(FX_URL, { method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (!data || typeof data !== 'object') throw new Error('respuesta no válida');
    if ((data.base !== undefined && String(data.base).toUpperCase() !== 'USD') || (data.quote !== undefined && String(data.quote).toUpperCase() !== 'EUR')) throw new Error('par de divisas inesperado');
    const rate = Number(data.rate);
    if (!Number.isFinite(rate) || rate < 0.5 || rate > 2) throw new Error('tipo fuera de rango');
    return { rate, date: finIsDate(data.date) ? data.date : toDateStr(new Date()) };
  } finally {
    clearTimeout(timer);
  }
}

// Escribe en el mes en curso capital de Trading × tipo, si hay tipo y el mes está empezado. Los meses anteriores no se tocan.
function applyLinkedValue() {
  const acc = finLinkedAccount();
  if (!acc || !finance.fx || !finCurrentMonthStarted()) return;
  const key = finCurrentMonthKey();
  const value = Math.round(currentCapital() * finance.fx.rate * 100) / 100;
  if (finance.months[key][acc.id] === value) return;
  finMutate(f => { f.months[key][acc.id] = value; });
}

// Se llama al final de refreshApp(): al abrir la app y tras cualquier cambio de Trading.
function syncLinkedAccount(force = false) {
  const acc = finLinkedAccount();
  if (!acc || !finCurrentMonthStarted()) return;                       // sin cuenta vinculada o mes sin empezar: no hay red
  const today = toDateStr(new Date());
  if (finance.fx && finance.fx.fetchedOn === today) { applyLinkedValue(); return; }   // ya hay tipo de hoy (BCE o manual)
  if (fxState.inFlight) return;
  if (!force && Date.now() - fxState.lastAttempt < FX_RETRY_MS) { applyLinkedValue(); return; }   // tras un fallo: último tipo conocido
  fxState.lastAttempt = Date.now();
  fxState.status = 'loading';
  renderFinance();
  fxState.inFlight = fetchUsdEurRate()
    .then(({ rate, date }) => {
      if (finMutate(f => { f.fx = { rate, date, fetchedOn: toDateStr(new Date()), source: 'ecb' }; })) fxState.status = 'ok';
    })
    .catch((e) => {
      console.error('No se pudo obtener el tipo USD→EUR:', e);
      fxState.status = finance.fx ? 'stale' : 'none';
    })
    .finally(() => { fxState.inFlight = null; applyLinkedValue(); renderFinance(); });
}
function retryUsdEurRate() { syncLinkedAccount(true); }

function enterManualUsdEurRate() {
  const current = finance.fx ? finFmtRate(finance.fx.rate) : '';
  const raw = prompt(i18n('fin_fx_manual_prompt'), current);
  if (raw === null) return;                                            // Cancelar: no cambia nada
  const mm = String(raw).trim().match(/^(\d+)(?:[.,](\d{1,6}))?$/);
  const rate = mm ? Number(`${mm[1]}.${mm[2] || '0'}`) : NaN;
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 2) { alert(i18n('fin_fx_invalid')); return; }
  const today = toDateStr(new Date());
  if (finMutate(f => { f.fx = { rate, date: today, fetchedOn: today, source: 'manual' }; })) { fxState.status = 'ok'; applyLinkedValue(); renderFinance(); }
}

function toggleFinanceLink(id, on) {
  const acc = finance.accounts.find(a => a.id === id);
  if (!acc || acc.group !== 'investments') { renderFinanceAccountsList(); return; }
  if (on) {
    if (!confirm(i18n('fin_link_confirm', { name: acc.name, month: finMonthName(finCurrentMonthKey()) }))) { renderFinanceAccountsList(); return; }
    if (finMutate(f => { f.accounts.forEach(a => { a.linked = a.id === id; }); })) syncLinkedAccount();
  } else {
    finMutate(f => { f.accounts.find(a => a.id === id).linked = false; });
  }
  renderFinanceAccountsList();
}

function renderFxStatus() {
  const box = document.getElementById('fin-fx-status');
  const acc = finLinkedAccount();
  if (!acc) { box.style.display = 'none'; return; }
  box.style.display = '';
  const fx = finance.fx;
  const today = toDateStr(new Date());
  let text, warn = false;
  if (!finCurrentMonthStarted()) text = i18n('fin_fx_waiting_month', { name: acc.name, month: finMonthName(finCurrentMonthKey()) });
  else if (fxState.status === 'loading') text = i18n('fin_fx_loading');
  else if (!fx) { text = i18n('fin_fx_none'); warn = true; }
  else {
    text = i18n('fin_fx_status', { name: acc.name, usd: masked('$' + fmt(currentCapital())), rate: finFmtRate(fx.rate),
      source: i18n(fx.source === 'manual' ? 'fin_fx_source_manual' : 'fin_fx_source_ecb'), date: formatDate(fx.date) });
    if (fx.fetchedOn !== today) { text += ' · ' + i18n('fin_fx_stale', { date: formatDate(fx.date) }); warn = true; }
  }
  document.getElementById('fin-fx-status-text').textContent = text;           // textContent: el nombre de la cuenta nunca se interpreta
  box.classList.toggle('fin-fx-status--warn', warn);
  document.getElementById('fin-fx-retry').style.display = warn ? '' : 'none';
}
```
Conexiones:
- En `refreshApp()`, justo **antes** de `renderFinance();` (añadido en la iteración 1), añade `syncLinkedAccount();`.
- Al final de `renderPatrimony()` añade `renderFxStatus();`.
- En `finCellHtml(acc, key, cur)`, justo después de la línea de los meses futuros (`if (key > cur) return …`), añade:
```js
  if (acc.linked && key === cur) {
    const hint = finance.fx
      ? i18n('fin_linked_hint', { usd: masked('$' + fmt(currentCapital())), rate: finFmtRate(finance.fx.rate) })
      : i18n('fin_fx_none');
    return `<td class="fin-cell fin-cell--linked" title="${escapeHtml(hint)}">🔗 ${text}</td>`;   // calculada: no se edita
  }
```
- En `startNextFinanceMonth()`, sustituye `if (finMutate(f => { f.months[t.to] = { ...f.months[t.from] }; })) { financeYear = Number(t.to.slice(0, 4)); renderFinance(); }` por:
```js
  const ok = finMutate(f => {
    const copy = { ...f.months[t.from] };
    f.accounts.filter(a => a.linked).forEach(a => { delete copy[a.id]; });   // la vinculada no se copia: la calcula la vinculación
    f.months[t.to] = copy;
  });
  if (ok) { financeYear = Number(t.to.slice(0, 4)); syncLinkedAccount(); renderFinance(); }
```
- En `renderFinanceAccountsList()`, dentro de cada `.fin-account-item`, entre el `<select>` y el botón de borrar, añade una celda: para cuentas de Inversiones `<label class="fin-link-toggle"><input type="checkbox" ${a.linked ? 'checked' : ''} onchange="toggleFinanceLink('${a.id}', this.checked)"> 🔗 ${i18n('fin_link_label')}</label>`; para las demás, `<span></span>`.
- En `applyLanguage()`, junto a las líneas de Finanzas, añade:
```js
  document.getElementById('fin-fx-retry').textContent = i18n('fin_fx_refresh');
  document.getElementById('fin-fx-manual').textContent = i18n('fin_fx_manual');
```

Qué no debe pasar: sin ninguna cuenta vinculada no se llama nunca a `fetchUsdEurRate()`; ningún importe va en la URL, en cabeceras ni en el cuerpo; un fallo de la petición no lanza nada fuera de `syncLinkedAccount()` (los guardados de Trading ya han terminado cuando se llama); los meses anteriores al mes en curso no se escriben nunca desde aquí.

### Step 5 — Sintaxis [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
grep -n "fetch(" journal.html
grep -c "api.frankfurter.dev" journal.html
```
Esperado: `JS SYNTAX OK`; dos `fetch(` (la conversión de capturas y `fetch(FX_URL, …)`); la URL del servicio aparece una sola vez (en `FX_URL`).

### Step 6 — Tests de la vinculación y de textos [AUTHOR]
**a) `tests/finance/link.test.js`.** Todas las peticiones a `https://api.frankfurter.dev/**` se interceptan con `page.route` (nunca salen a internet); el test cuenta cada petición (`page.on('request')`) y guarda método, URL y cabeceras. Por defecto la ruta responde `{ "date": "2026-10-15", "base": "USD", "quote": "EUR", "rate": 0.9 }`. "Hoy" = 2026-10-15 12:00. Datos inventados:
```js
const LINK_FIN = {
  version: 1,
  accounts: [
    { id: 'bank',   name: 'Banco Uno', group: 'liquidity',   linked: false },
    { id: 'broker', name: 'Bróker',    group: 'investments', linked: true  },
    { id: 'gold',   name: 'Oro físico', group: 'investments', linked: false }
  ],
  months: { '2026-09': { bank: 1000, broker: 4000, gold: 500 }, '2026-10': { bank: 1100, broker: 4100, gold: 500 } },
  historyTotals: {}, goals: [], fx: null
};
// Trading: conjunto fijo de la Fase 1 (capital actual 5340 $). Esperado en octubre: 5340 × 0,9 = 4806,00 €.
```
- **AC-UC12-1:** con la cuenta `broker` sin vincular, en el gestor la casilla "Vincular con Trading" aparece solo en `broker` y `gold`; marcarla en `gold` con `accept: false` → el `confirm` es `i18n('fin_link_confirm', { name: 'Oro físico', month: 'octubre' })` y nada cambia (casilla desmarcada); con `accept: true` → `gold` queda vinculada; después vincular `broker` desvincula `gold` (solo una con `linked: true`). Cambiar `broker` al grupo Liquidez la desvincula.
- **AC-UC12-2:** con `LINK_FIN`: tras cargar, `finance.months['2026-10'].broker === 4806` y la celda Bróker/Oct muestra `🔗 4.806,00 €`, con clase `fin-cell--linked`, sin `onclick`, y su `title` = `i18n('fin_linked_hint', { usd: '$' + fmt(5340), rate: '0,9000' })`; `#fin-fx-status-text` = `🔗 Bróker = $5340,00 × 0,9000 (tipo BCE del 15/10/26)`; el patrimonio de octubre es 1100 + 4806 + 500 = `6.406,00 €`.
- **AC-UC12-3:** (i) guardar un cambio de capital de Trading a 6000 $ por el diálogo "Actualizar capital" → sin más acciones, `finance.months['2026-10'].broker === 5400`; (ii) borrar ese cambio de capital → vuelve a `4806`; (iii) borrar un trade de +80 $ con su botón de la tabla (confirm aceptado) → `(5340 − 80) × 0,9 = 4734`; (iv) importar un backup solo de Trading con un capital inicial distinto → se recalcula; (v) recargar la página con otro capital guardado → se recalcula al abrir. En ningún caso cambia `finance.months['2026-09']`.
- **AC-UC12-4:** abrir la app → exactamente 1 petición, con método `GET`, URL exactamente `https://api.frankfurter.dev/v2/rate/usd/eur`, sin cabecera `cookie` ni `referer`, sin cuerpo; guardar 3 cambios de Trading y recargar → sigue en 1 petición; `page.clock.setSystemTime('2026-10-16T12:00:00')` y recargar → 2 peticiones. Inspección: el código de `fetchUsdEurRate` contiene `credentials: 'omit'` y `referrerPolicy: 'no-referrer'`.
- **AC-UC12-5:** con `LINK_FIN` y tipo de hoy: `finance.months['2026-09'].broker` sigue `4000` tras todos los cambios de AC-UC12-3; la celda Bróker/Sep es editable (`fin-cell--editable`) y escribir `"4.050,00"` la guarda; con el reloj en 2026-11-02 y "Empezar noviembre", octubre queda con su último valor calculado y no vuelve a cambiar al modificar Trading.
- **AC-UC12-6:** para cada fallo — `route.abort()`, estado 500, cuerpo `"no json"`, `{ rate: 5 }`, `{ base: 'EUR', quote: 'USD', rate: 1.1 }` y una ruta que no responde (el test avanza el reloj con `page.clock.fastForward(9000)`) — con `fx: null` en los datos: `#fin-fx-status-text` = `i18n('fin_fx_none')`, la línea tiene `fin-fx-status--warn`, `#fin-fx-retry` y `#fin-fx-manual` visibles y `finance.months['2026-10'].broker` sigue `4100`; con un `fx` anterior `{ rate: 0.8, date: '2026-10-10', fetchedOn: '2026-10-10', source: 'ecb' }`: se usa 0,8 (`broker` = 4272), el texto contiene `i18n('fin_fx_stale', { date: '10/10/26' })`. En todos los casos: cero `pageerror`, guardar un cambio de capital de Trading termina y se ve en "Capital Actual"; un segundo cambio de Trading antes de 10 minutos no hace otra petición, y tras `page.clock.fastForward(11 * 60 * 1000)` el siguiente cambio sí la hace. "Reintentar" hace una petición aunque no hayan pasado 10 minutos.
- **AC-UC12-7:** "Tipo manual" con `prompt` respondido `"0,92"` → `finance.fx` = `{ rate: 0.92, date: '2026-10-15', fetchedOn: '2026-10-15', source: 'manual' }`, `broker` = 4912,80 y la línea dice `tipo manual del 15/10/26`; con `"0.92"`, igual; con `"abc"`, `"3"` o `"0,4"` → `alert` con `i18n('fin_fx_invalid')` y nada cambia; Cancelar en el `prompt` no cambia nada. Con tipo manual de hoy, un cambio de Trading no hace ninguna petición.
- **AC-UC12-8:** con el conjunto de `finance-dataset.js` (ninguna vinculada) y con `LINK_FIN` con `broker.linked = false`: abrir, editar celdas, empezar un mes, cambiar Trading, cambiar de idioma y de pestaña → 0 peticiones al servicio. También 0 con `LINK_FIN` vinculada pero con el mes en curso sin empezar (sin `2026-10`), y entonces la línea dice `i18n('fin_fx_waiting_month', { name: 'Bróker', month: 'octubre' })`.
- **AC-UC12-9:** con "ocultar balance": la celda vinculada muestra `🔗 ***`, su `title` contiene `***` y no `5340`; la línea de estado contiene `***` en lugar de `$5340,00`; el tipo `0,9000` sigue visible.
- **AC-UC12-11:** con el reloj en 2026-11-02 y `LINK_FIN`, "Empezar noviembre" → `finance.months['2026-11']` tiene `bank` y `gold` copiados de octubre y `broker` = capital × tipo de ese día (la ruta responde `rate: 0.95` con fecha `2026-11-02` → `5340 × 0,95 = 5073`), no el 4806 de octubre.
- **NEG5:** (1) desmarcar la vinculación deja el valor del mes en curso tal cual y la celda vuelve a ser editable; (2) `toggleFinanceLink('bank', true)` (Liquidez) no vincula nada; (3) una cuenta vinculada importada en un mes con solo esa cuenta no crea el mes en curso; (4) regresión de `AC-UC06-6` (la vinculación escribe solo `tradelog_finance`; las claves de Trading quedan idénticas byte a byte) y de `AC-UC06-3`; (5) con los suites de la Fase 1, ninguna petición al servicio.
- **VIS5:** estilos del Step 2 (celda vinculada `rgb(154, 154, 154)` con cursor por defecto; línea de aviso `rgb(201, 162, 75)`).

**b) `tests/finance/texts.test.js` — `AC-UC06-7`.** `NEW_KEYS` = las 83 claves nuevas de la fase: las de las tablas de textos de P2-I1 (25), P2-I2 (2), P2-I3 (23), P2-I4 (19) y P2-I5 (14), es decir, todas las que empiezan por `main_tab_` o `fin_` más `import_confirm_finance` e `import_confirm_both`. El test las obtiene recorriendo `I18N.es` con ese criterio y comprueba que son exactamente 83 (si alguien añade una clave sin texto, falla). Para cada una: existe en `I18N.es`, no está vacía y no es igual a su propia clave. Para cada marcador `{nombre}` que aparece en un texto, el código lo sustituye al usarlo: en la interfaz, con `finance-dataset.js` + un objetivo + `LINK_FIN` (en otra página), ningún texto visible de Finanzas contiene `{` ni `}` (`document.querySelector('#area-finance').innerText`, con cada subpestaña activa y con los diálogos de cuentas y objetivos abiertos). Y el texto de `#main-btn-finance`, `#main-btn-trading`, `#fin-btn-patrimony`, `#fin-btn-evolution`, `#fin-btn-investments`, `#fin-btn-goals`, `#fin-label-patrimony`, `#fin-label-liquidity`, `#fin-label-increment`, `#fin-manage-accounts`, `#fin-evolution-title`, `#fin-investments-title`, `#fin-goals-title`, `#fin-new-goal`, `#fin-accounts-title`, `#fin-add-account-btn`, `#fin-accounts-close`, `#lbl-fin-goal-name`, `#lbl-fin-goal-year`, `#lbl-fin-goal-target`, `#fin-fx-manual`, la primera celda de `#fin-table-head` y las filas de grupo de la tabla es el `i18n(...)` de su clave.

**c)** En `tests/finance/screenshots.js` añade `link-es-1280.png` (Patrimonio con `LINK_FIN`, tipo simulado y la línea de estado), material de apoyo para `AC-UC12-10`.

### Step 7 — Sintaxis y todos los tests [EXECUTE]
En el Mac: `JS SYNTAX OK`, `CALC BLOCK PURE`, `node tests/finance/reconcile.mjs --section all` y `node tests/finance/no-real-data.mjs`. Donde haya Chromium:
```bash
node tests/capital-history/engine.test.js
node tests/capital-history/dialog.test.js
node tests/capital-history/history.test.js
node tests/finance/patrimony.test.js
node tests/finance/backup.test.js
node tests/finance/accounts.test.js
node tests/finance/goals.test.js
node tests/finance/link.test.js
node tests/finance/texts.test.js
node tests/finance/screenshots.js
```
Esperado: todo con código 0; `link.test.js` imprime `PASS` para `AC-UC12-1`..`-9`, `AC-UC12-11`, `NEG5` y `VIS5`; `texts.test.js` imprime `PASS AC-UC06-7`; ninguna `FAIL`.

## Después de la iteración (lo hace el usuario)
En su navegador, con conexión: Finanzas > Patrimonio > "Gestionar cuentas", marcar "Vincular con Trading" en la cuenta de su bróker y, si el mes en curso aún no tiene datos, pulsar "Empezar <mes>". La línea de estado debe mostrar la fuente BCE y la fecha de hoy o del último día laborable (`AC-UC12-10`).

---

## Verification (Nora)
- [ ] `AC-UC12-1` (executable) — `node tests/finance/link.test.js` imprime `PASS AC-UC12-1`: solo cuentas de Inversiones, una a la vez, con confirmación; Cancelar no cambia nada.
- [ ] `AC-UC12-2` (executable) — `PASS AC-UC12-2`: valor = 5340 × 0,9 = 4.806,00 € en el mes en curso, celda no editable con 🔗 y ayuda; línea de estado con $, tipo, fuente y fecha.
- [ ] `AC-UC12-3` (executable) — `PASS AC-UC12-3`: se recalcula solo tras cambios de capital, borrar un trade, importar y abrir la app.
- [ ] `AC-UC12-4` (executable) — `PASS AC-UC12-4`: una petición GET al día a la URL exacta, sin cookies, sin referrer y sin importes.
- [ ] `AC-UC12-5` (executable) — `PASS AC-UC12-5`: los meses anteriores no cambian y se pueden corregir a mano.
- [ ] `AC-UC12-6` (executable) — `PASS AC-UC12-6`: los 6 tipos de fallo avisan, usan el último tipo o piden el manual, no rompen Trading y reintentan como mucho cada 10 minutos.
- [ ] `AC-UC12-7` (executable) — `PASS AC-UC12-7`: el tipo manual válido recalcula y se marca "manual"; el no válido avisa y no cambia nada.
- [ ] `AC-UC12-8` (executable) — `PASS AC-UC12-8`: sin cuenta vinculada (o sin mes empezado) no hay ninguna petición.
- [ ] `AC-UC12-9` (executable) — `PASS AC-UC12-9`: importes de la vinculación como `***`; el tipo visible.
- [ ] `AC-UC12-10` (human) — En el navegador del usuario y con conexión: tras vincular la cuenta de su bróker con el mes en curso empezado, marca sí/no: (1) la línea de estado dice "tipo BCE del …" con la fecha de hoy o del último día laborable; (2) el valor de la cuenta es su "Capital Actual" de Trading multiplicado por ese tipo (comprobado con una calculadora, al céntimo); (3) al guardar un trade, el valor cambia sin recargar. Aprobado solo si los tres son "sí". Apoyo: `tests/finance/shots/link-es-1280.png`.
- [ ] `AC-UC12-11` (executable) — `PASS AC-UC12-11`: "Empezar <mes>" no copia la cuenta vinculada; su valor sale del tipo de ese día.
- [ ] `AC-UC06-7` (executable) — `node tests/finance/texts.test.js` imprime `PASS AC-UC06-7`: las 83 claves existen en español, no quedan marcadores `{…}` sin sustituir en pantalla y los textos de las pestañas son los esperados.
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG5`: desvincular, vincular una cuenta de Liquidez, mes con solo la vinculada, claves de Trading intactas y ninguna petición en las suites de la Fase 1.
- [ ] UX — vincular pide confirmación y dice qué cambia (`AC-UC12-1`); la línea de estado dice de dónde sale el tipo, de qué fecha y qué hacer si falla (`AC-UC12-2`, `AC-UC12-6`).
- [ ] Visual — `VIS5`: celda vinculada `rgb(154, 154, 154)` con 🔗 y sin cursor de edición.
- [ ] Privacidad — `no-real-data.mjs` sigue en `NO REAL DATA OK`; la petición no lleva importes (`AC-UC12-4`).
- [ ] Las iteraciones anteriores siguen intactas: todas las suites de `tests/finance/` y de la Fase 1 en verde.
