# Phase 1 — Iteration 1: Motor de capital por fecha

**Proves:** Con y sin eventos de capital guardados, cada trade se mide con el capital y el 1R vigentes en su fecha de cierre, y sin eventos todas las cifras de la app son idénticas a las de la versión `8f58390`.

**Satisfies:** AC-UC01-6, AC-UC02-3, AC-UC02-4, AC-UC02-5, AC-UC02-8, AC-UC03-1, AC-UC03-2, AC-UC03-3, AC-UC03-4, AC-UC03-5, AC-UC03-6, AC-UC05-1, AC-UC05-2, AC-UC05-5

**Generic design:** La base de capital y el 1R son funciones puras de una fecha sobre una lista de eventos, de modo que ni los cálculos ni el almacenamiento dependen de un caso concreto ni de la interfaz que los cree.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (código y tests).
- Claude Code ejecuta los pasos [EXECUTE] en el repo del usuario.
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites.

---

## Prerequisites
- Repo `~/Documents/VSCODE/tradingjournal` en `master` con el commit `8f58390` (o posterior) y `journal.html` sin cambios sin commitear.
- Node 18+ y Playwright con un Chromium disponible (`npx playwright --version`). Si el Chromium no está en la ruta por defecto, exporta `PW_CHROMIUM=/ruta/al/chrome`.
- Contexto: `journal.html` es la app entera (HTML + CSS + JS). Los trades viven en `localStorage` (`tradelog_trades`), el capital inicial en `tradelog_initial_cap`. Funciones que ya existen y se usan aquí: `effectiveDate(t)` (fecha de cierre o, si no hay, la de apertura), `toDateStr(date)` (fecha local `YYYY-MM-DD`), `refreshApp()`, `updateStats()`, `renderCalendar()`, `renderChart()`, `setStatsMode(m)`, `setChartPeriod(p)`.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin endpoints ni servidor).

## Steps

### Step 1 — Preparar el entorno de pruebas [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
mkdir -p tests/capital-history/fixtures
git show 8f58390:journal.html > tests/capital-history/fixtures/journal.8f58390.html
node -e "require('playwright'); console.log('playwright OK')"
```
Esperado: `playwright OK`. Si falla, `npm i -D playwright` y repetir.

### Step 2 — Escribir la librería de pruebas y los datos fijos [AUTHOR]
Crea `tests/capital-history/lib.js` con (CommonJS):
- `APP_URL(file)` → `file://` + ruta absoluta; por defecto `journal.html` de la raíz del repo; `BASELINE_URL` → `fixtures/journal.8f58390.html`.
- `launch()` → Playwright Chromium (usa `PW_CHROMIUM` si existe como `executablePath`).
- `openApp(browser, url, { trades, events, initialCapital, lang })` → crea contexto con `page.clock.install({ time: new Date('2026-10-08T12:00:00') })` (el "hoy" fijo del test es **2026-10-08**; el tiempo sigue avanzando), abre la URL, siembra `tradelog_trades`, `tradelog_initial_cap`, `tradelog_lang` (por defecto `es`) y, si se pasa, `tradelog_capital_events` (JSON), y recarga. Devuelve `page`.
- `snapshot(page)` → objeto JSON con:
  - `history`: texto de `#tradeTableBody` (el conjunto de prueba tiene 15 trades o menos).
  - `stats`: para `usd` y `r` (llamando `setStatsMode(m)` y `updateStats()`): `innerText` de `#stat-initial-cap`, `#stat-current-cap`, `#stat-ytd-pct`, `#stat-ytd-sub`, `#stat-month-pct`, `#stat-month-sub` y `#monthlyTableBody`.
  - `calendar`: para cada mes `2026-08`, `2026-09`, `2026-10` y cada modo (`usd`, `r`): fijar `currentYear`, `currentMonth`, `calendarMode`, llamar `renderCalendar()` y guardar `innerText` de `#calendarGrid` y de `#label-calendar-title-value`.
  - `curves`: para cada periodo (`today`, `week`, `month`, `year`, `all`) y modo (`usd`, `r`): fijar `chartPeriod` con `setChartPeriod(p)` y `statsMode` con `setStatsMode(m)`, y capturar las llamadas a `CanvasRenderingContext2D.prototype.moveTo`, `lineTo` y `fillText` durante `renderChart()` (envolviéndolas en la página antes de llamar), con las coordenadas redondeadas a 3 decimales. Esta captura funciona también contra la versión antigua, que no expone los puntos.
- `assert(id, cond, detail)` imprime `PASS <id>` o `FAIL <id> <detail>` y acumula; al final, `process.exit(1)` si hubo algún `FAIL`.

Crea `tests/capital-history/fixtures/dataset.js` exportando el **conjunto de prueba fijo**:
- Capital inicial **5000**.
- Trades cerrados (campos `id`, `date`, `symbol`, `direction`, `setup`, `pnl` como string, `entry`/`stop`/`exit` vacíos, `notes` vacío, `closeDate`, `hasImage:false`):
  - `2026-08-10` +100 · `2026-08-20` +50 · `2026-09-05` −30 · `2026-09-28` +120 · `2026-10-02` +80 · `2026-10-06` −40
  - Uno abierto el `2026-09-30` y cerrado el `2026-10-05`: `date:'2026-09-30'`, `closeDate:'2026-10-05'`, +60.
- Un trade abierto sin P&L: `date:'2026-10-07'`, `pnl:''`.
- Capital actual esperado sin eventos: 5000 + 100 + 50 − 30 + 120 + 80 − 40 + 60 = **5340**.
- Eventos de prueba (con `id` numéricos crecientes):
  - `EV_REBASE`: `{id:1, date:'2026-10-08', capital:6000, adjustment:660, rebase:true}`
  - `EV_ADJ_ONLY`: `{id:2, date:'2026-10-08', capital:6000, adjustment:660, rebase:false}`
  - `EV_REBASE_2`: `{id:3, date:'2026-10-08', capital:6500, adjustment:500, rebase:true}`
  - `EV_PAST`: `{id:4, date:'2026-09-01', capital:5200, adjustment:200, rebase:false}`
  - `EV_NEG`: `{id:5, date:'2026-09-20', capital:5000, adjustment:-150, rebase:true}`

### Step 3 — Capturar la "foto" de la versión actual (red de seguridad) [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
node -e "
const {launch,openApp,snapshot,BASELINE_URL}=require('./tests/capital-history/lib');
const ds=require('./tests/capital-history/fixtures/dataset');
(async()=>{const b=await launch();const p=await openApp(b,BASELINE_URL,{trades:ds.trades,initialCapital:5000});
require('fs').writeFileSync('tests/capital-history/fixtures/golden-8f58390.json',JSON.stringify(await snapshot(p),null,1));
await b.close();console.log('golden written');})();"
```
Esperado: `golden written`, y el fichero `golden-8f58390.json` existe y tiene las secciones `history`, `stats`, `calendar`, `curves`.

### Step 4 — Añadir el almacenamiento y las funciones por fecha en `journal.html` [AUTHOR]
Justo debajo de `let initialCapital = loadInitialCapital();` añade `let capitalEvents = loadCapitalEvents();` y, junto a `loadInitialCapital`/`saveCapitalToStorage`, estas funciones (no cambies ninguna de las existentes salvo lo indicado en los pasos 5 y 6; no reescribas nunca `tradelog_initial_cap` ni `tradelog_trades`):

```js
const CAPITAL_EVENTS_KEY = 'tradelog_capital_events';

function sanitizeCapitalEvents(list) {
  return list
    .filter(ev => ev && /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
      && Number.isFinite(Number(ev.capital)) && Number(ev.capital) > 0
      && Number.isFinite(Number(ev.adjustment))
      && ev.id !== null && ev.id !== '' && Number.isFinite(Number(ev.id)))
    .map(ev => ({ id: Number(ev.id), date: ev.date, capital: Number(ev.capital),
                  adjustment: Number(ev.adjustment), rebase: ev.rebase === true }))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.id - b.id));
}

function loadCapitalEvents() {
  try {
    const raw = localStorage.getItem(CAPITAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('capital events is not an array');
    return sanitizeCapitalEvents(parsed);
  } catch (e) {
    console.error('Error leyendo cambios de capital:', e);
    return [];
  }
}

function saveCapitalEventsToStorage() {
  try {
    localStorage.setItem(CAPITAL_EVENTS_KEY, JSON.stringify(capitalEvents));
    return true;
  } catch (e) {
    console.error('Error guardando cambios de capital:', e);
    alert(i18n('storage_full_capital_events'));
    return false;
  }
}

// Base de capital vigente en una fecha: la del último evento con rebase y fecha <= D
// (capitalEvents va ordenado por fecha y luego id); si no hay, el capital inicial.
function baseCapitalForDate(dateStr) {
  let base = initialCapital;
  for (const ev of capitalEvents) {
    if (ev.date > dateStr) break;
    if (ev.rebase) base = ev.capital;
  }
  return base;
}
function oneRForDate(dateStr) { return baseCapitalForDate(dateStr) * 0.01; }
function adjustmentsBefore(dateStr) { return capitalEvents.reduce((s, ev) => ev.date <  dateStr ? s + ev.adjustment : s, 0); }
function adjustmentsOn(dateStr)     { return capitalEvents.reduce((s, ev) => ev.date === dateStr ? s + ev.adjustment : s, 0); }

// Capital actual. Sin eventos devuelve exactamente lo que se calculaba antes (finalCap del último trade cerrado).
function currentCapital() {
  const closed = computedTrades.filter(t => t.pnl !== '' && t.pnl !== null);
  if (!capitalEvents.length) return closed.length ? closed[closed.length - 1].finalCap : initialCapital;
  return initialCapital
    + capitalEvents.reduce((s, ev) => s + ev.adjustment, 0)
    + closed.reduce((s, t) => s + parseFloat(t.pnl), 0);
}

// Rentabilidad % de un conjunto de trades: suma de pnl/base agrupando por base vigente en la fecha de cada trade.
// Con una sola base (sin eventos) es exactamente (suma de pnl / capital inicial) * 100, como antes.
function pctReturn(tradeList) {
  const byBase = new Map();
  tradeList.forEach(t => {
    const b = baseCapitalForDate(effectiveDate(t));
    byBase.set(b, (byBase.get(b) || 0) + parseFloat(t.pnl));
  });
  let pct = 0;
  byBase.forEach((pnlSum, base) => { pct += (pnlSum / base) * 100; });
  return pct;
}
```
Cambia las funciones existentes así:
- `oneRValue()` → `return oneRForDate(toDateStr(new Date()));`
- `calcFixedR(pnlDollars)` → `calcFixedR(pnlDollars, dateStr)`: `const oneR = dateStr ? oneRForDate(dateStr) : oneRValue();` (el resto igual).
- `calcFixedRForTrade(t)` → llama `calcFixedR(parseFloat(t.pnl), effectiveDate(t))`.
- `balanceBeforeDate(closed, dateStr)` → devuelve `bal + adjustmentsBefore(dateStr)`.
- Añade a los diccionarios `I18N` (ES y EN) la clave `storage_full_capital_events`: ES "No se pudo guardar el cambio de capital (almacenamiento lleno o bloqueado). No se ha guardado."; EN "The capital change couldn't be saved (storage full or blocked). It was not saved."

### Step 5 — Hacer que estadísticas y calendario usen la base de cada fecha [AUTHOR]
- `updateStats()`: sustituye `currentCap` por `currentCapital()`. En la vista en $, al recorrer `closed` acumula también las listas de trades (`ytdTrades`, `monthTrades` y `monthlyData[monthKey].trades`) y calcula `ytdPct = pctReturn(ytdTrades)`, `monthPct = pctReturn(monthTrades)` y, en la tabla mensual, `pctRentabilidad = pctReturn(data.trades)`. No toques `ytdPnl`, `monthPnl` ni los importes en $. La vista en R ya usa `calcFixedRForTrade`, que ahora tiene en cuenta la fecha.
- `renderCalendar()`: en modo R, `calcFixedR(dayPnl)` pasa a `calcFixedR(dayPnl, dStr)`. El tooltip del botón R sigue usando `oneRValue()`.
- `computeCalendarMonthTotal()`: el total en R usa `calcFixedR(parseFloat(t.pnl), effectiveDate(t))` por trade.

### Step 6 — Curvas de equidad con base por fecha y escalones de ajuste [AUTHOR]
- Extrae de `renderChart()` el bloque inicial que calcula `points`, `baseline` y `labels` a una función `buildEquityPoints(period, mode)` que devuelve `{ points, baseline, labels }`, o `null` en los casos en que hoy `renderChart()` hace `canvas.width = ...; return;` (sin datos). `renderChart()` la llama con `chartPeriod` y `statsMode` y sigue dibujando igual.
- Modo `all` en $: si `capitalEvents` está vacío, `points = [initialCapital, ...closed.map(t => t.finalCap)]` (igual que ahora). Si hay eventos: **se mantiene el orden actual de `closed`** (no se reordena, para que todos los puntos anteriores al evento sean idénticos a los de sin evento, `AC-UC03-1`); recorre sumando `pnl` y coloca cada evento justo **después del último trade de esa lista cuya `effectiveDate <= ev.date`** (o antes del primero si no hay ninguno), sumando `ev.adjustment` como un punto nuevo (un evento con ajuste 0 no añade punto); `points` empieza en `initialCapital`.
- Modo `all` en R: igual que ahora (suma de `calcFixedRForTrade`), sin ajustes.
- `buildTodaySeries(closed)`: cada punto pasa a `{ value, label:null, rValue }` donde `rValue` es la suma acumulada de `calcFixedRForTrade` de los trades de hoy. Tras los trades de hoy, si `adjustmentsOn(todayStr) !== 0`, añade un punto `{ value: <saldo + ajuste>, label:null, rValue:<mismo acumulado>, isAdjustment:true }`. `baselineBalance` ya incluye los ajustes anteriores a hoy vía `balanceBeforeDate`.
- `buildWindowSeries(period, closed)`: añade un `Map` `dailyAdj` (ajustes por fecha) y un `Map` `dailyR` (suma de `calcFixedRForTrade` por `effectiveDate`); en cada día o bloque de 7 días suma `dailyPnl + dailyAdj` al saldo y `dailyR` al acumulado de R; cada punto es `{ value, rValue, label }`.
- En las ramas de `today` y de ventana (semana/mes/año) de `buildEquityPoints`: en `$`, `points = [baseline, ...winPoints.map(p => p.value)]`; en `r`, `points = [0, ...winPoints.filter(p => !p.isAdjustment).map(p => p.rValue)]` y `baseline = 0` (ya no se convierte la curva en $ dividiendo por `oneRValue()`).
- No toques los ejes, colores, degradado ni el dibujado.

### Step 7 — Escribir las pruebas del motor [AUTHOR]
Crea `tests/capital-history/engine.test.js` que usa `lib.js` y `dataset.js` y, con `assert(<AC-ID>, ...)`:
- **AC-UC05-1:** abre la versión nueva sin eventos y la antigua con los mismos datos; `snapshot()` de ambas es idéntico (`JSON.stringify` igual).
- **AC-UC05-2 (apoyo):** tras cargar la app sin eventos, `localStorage.getItem('tradelog_initial_cap')` y `tradelog_trades` son iguales a los sembrados y no existe la clave `tradelog_capital_events`.
- **AC-UC05-5:** sembrando `tradelog_capital_events` con `'{{{'`, con `'{"a":1}'` y con un array cuyo único evento no tiene `id` (`[{"date":"2026-10-08","capital":6000,"adjustment":660,"rebase":true}]`), la app arranca y `snapshot()` es idéntico al de sin eventos; en los dos primeros el error solo aparece en la consola, y en el tercero el evento sin `id` se descarta (`capitalEvents.length === 0`).
- **AC-UC03-1:** `snapshot()` sin eventos frente a con `EV_REBASE`: para los meses `2026-08` y `2026-09` el calendario ($ y R) y la tabla mensual de agosto y septiembre son idénticos; en las curvas `week`/`month`/`year` los puntos anteriores al último (usando `buildEquityPoints`) son idénticos; en `all` los primeros `n+1` puntos (n = trades cerrados con fecha < 2026-10-08) son idénticos.
- **AC-UC02-3:** con `EV_REBASE`, el día 2026-08-10 del calendario en R muestra `+2,00R` y el R del trade de agosto es el calculado con 1R = 50 (`oneRForDate('2026-08-10') === 50`).
- **AC-UC02-4:** con `EV_REBASE`, la fila de agosto de la tabla mensual muestra `+3,00%` (150/5000).
- **AC-UC02-5:** con `EV_ADJ_ONLY`, `oneRForDate(d)` y `baseCapitalForDate(d)` para `2026-08-10`, `2026-10-08` y `2026-12-31` valen 50 y 5000.
- **AC-UC02-8:** con `EV_REBASE` + `EV_REBASE_2`, `baseCapitalForDate('2026-10-08') === 6500`, `oneRForDate('2026-10-08') === 65`, y `currentCapital() === 5340 + 660 + 500`.
- **AC-UC01-6:** `snapshot()` con solo `EV_ADJ_ONLY` frente a sin eventos: `calendar`, `history` y `stats` son idénticos salvo `#stat-current-cap`.
- **AC-UC03-2:** con `EV_REBASE`, la curva `all` en $ es `[5000, 5100, 5150, 5120, 5240, 5300, 5380, 5340, 6000]` y termina con un escalón de 660; la curva `month` del mes en curso termina en 6000 y sus puntos anteriores a hoy no cambian; con un evento de ajuste 100 fechado el `2026-09-29`, la curva `all` es `[5000, 5100, 5150, 5120, 5240, 5340, 5400, 5480, 5440]` (los trades posteriores se suman encima del escalón).
- **AC-UC03-3:** `currentCapital()` es 5340 con 0 eventos, 6000 con `EV_REBASE`, y con `EV_PAST`+`EV_NEG`+`EV_REBASE` es `5340 + 200 − 150 + 660` (diferencia < 0,005 en todos los casos).
- **AC-UC03-4:** con `EV_REBASE`, `buildEquityPoints('all','r')` y `buildEquityPoints('month','r')` son iguales a los de sin eventos (mismo largo y mismos valores) y la curva `today` en R no tiene puntos con `isAdjustment`.
- **AC-UC03-5:** con `EV_REBASE`, `buildEquityPoints(p,'usd')` termina en 6000 para `today`, `week`, `month`, `year` y `all`; con `EV_PAST` (01/09, anterior al inicio de las ventanas hoy/semana/mes) todos los puntos de `today`, `week` y `month` suben exactamente 200 respecto a sin eventos, y en `year` el último punto sube 200 con un escalón de 200 en la semana del 01/09.
- **AC-UC03-6:** con `EV_REBASE`, edita en la página el P&L del trade de 2026-08-10 de 100 a 130 (`openEditModal` + `#f-pnl` + `saveTrade()`); `capitalEvents[0].adjustment` sigue siendo 660 en memoria y en `localStorage`, y `currentCapital()` pasa de 6000 a 6030.

### Step 8 — Ejecutar el motor y los tests [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
node tests/capital-history/engine.test.js
```
Esperado: `JS SYNTAX OK`, una línea `PASS AC-UC..` por cada criterio de la sección Satisfies y ninguna `FAIL`; código de salida 0.

---

## Verification (Nora)
- [ ] `AC-UC05-1` (executable) — `node tests/capital-history/engine.test.js` imprime `PASS AC-UC05-1`: los `snapshot()` de la versión nueva (sin eventos) y de `8f58390` son idénticos en historial, estadísticas en $ y R, calendario de agosto a octubre en ambos modos, y los 10 trazados de curva.
- [ ] `AC-UC05-2` (inspection) — `git diff 8f58390 -- journal.html` no contiene ninguna escritura sobre `tradelog_initial_cap` ni `tradelog_trades` nuevas; la única clave nueva es `tradelog_capital_events`; la prueba confirma que cargar la app no crea ni modifica ninguna clave.
- [ ] `AC-UC05-5` (executable) — `PASS AC-UC05-5`: con `'{{{'`, con `'{"a":1}'` y con un evento sin `id` el snapshot coincide con el de sin eventos y la app no lanza error de página.
- [ ] `AC-UC01-6` (executable) — `PASS AC-UC01-6`: con un solo evento sin recalculo, calendario, historial y `%`/R son idénticos a los de sin eventos.
- [ ] `AC-UC02-3` (executable) — `PASS AC-UC02-3`: el trade de +100 del 2026-08-10 sigue en +2,00R con 1R = 50 tras `EV_REBASE`.
- [ ] `AC-UC02-4` (executable) — `PASS AC-UC02-4`: agosto muestra +3,00 % antes y después.
- [ ] `AC-UC02-5` (executable) — `PASS AC-UC02-5`: con un evento sin recalculo base 5000 y 1R 50 en las tres fechas probadas.
- [ ] `AC-UC02-8` (executable) — `PASS AC-UC02-8`: con dos eventos de recalculo el mismo día, base 6500, 1R 65 y capital actual 6500.
- [ ] `AC-UC03-1` (executable) — `PASS AC-UC03-1`: tras añadir `EV_REBASE`, todo lo anterior a 2026-10-08 es idéntico (calendario, tabla mensual, puntos previos de las curvas).
- [ ] `AC-UC03-2` (executable) — `PASS AC-UC03-2`: la curva `all` acaba en un escalón de 660 después del último trade cerrado hasta esa fecha.
- [ ] `AC-UC03-3` (executable) — `PASS AC-UC03-3`: capital actual 5340, 6000 y 5340+200−150+660 con 0, 1 y 3 eventos.
- [ ] `AC-UC03-4` (executable) — `PASS AC-UC03-4`: las curvas en R son iguales con y sin eventos.
- [ ] `AC-UC03-5` (executable) — `PASS AC-UC03-5`: las cinco curvas en $ terminan en 6000.
- [ ] `AC-UC03-6` (executable) — `PASS AC-UC03-6`: editar un trade antiguo cambia el capital actual en 30 y deja el ajuste en 660.
- [ ] Negative test: `AC-UC03-4` y `AC-UC05-5` son los casos que solo pasan si el sistema rechaza lo incorrecto (un ajuste que no entra en R; un almacenamiento corrupto que no rompe la app).
- [ ] Ninguna iteración posterior ha modificado este conjunto: `git diff --stat` solo muestra `journal.html` y `tests/capital-history/`.
