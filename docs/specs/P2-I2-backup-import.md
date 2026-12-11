# Phase 2 — Iteration 2: Backup, importación y datos reales

**Proves:** Exportar e importar guardan y restauran Finanzas por su cuenta, sin poner nunca en riesgo los trades; el fichero generado una vez con los datos reales del usuario reproduce su hoja al céntimo sin salir de su Mac; y volver a la versión anterior de la app sigue funcionando.

**Satisfies:** AC-UC13-1, AC-UC13-2, AC-UC13-3, AC-UC13-4, AC-UC13-5, AC-UC13-6, AC-UC13-7, AC-UC13-8

**Generic design:** El backup es un contrato de dos secciones independientes (Trading y `finance`); la importación decide por la presencia de cada sección y reutiliza el mismo saneado que el arranque, sin saber nada de los datos concretos del usuario.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (JS, scripts y tests).
- Claude Code ejecuta los pasos [EXECUTE]; los que tocan datos reales se ejecutan **solo en el Mac**.
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Ajuste de idioma (decisión del 11/12/2026: la app es solo en español)
La iteración 0 (`P2-I0-spanish-only.md`) deja `const lang = 'es'` y quita todo el inglés, y esta iteración se construye después de ella. En este spec: (1) las tablas de textos tienen una columna **EN que se ignora**: solo se añaden las claves a `I18N.es` (no existe `I18N.en`); (2) no se escribe ninguna comprobación con `applyLanguage('en')`, `lang: 'en'` ni textos en inglés; (3) `applyLanguage(lang)` se escribe `applyLanguage()`; (4) donde un snippet tiene una rama `lang === 'en'`, se queda solo la rama española.

## Prerequisites
- La iteración 1 está construida, verificada y commiteada: `node tests/finance/patrimony.test.js` termina con código 0, y existen `finSanitize()`, `finDataMonths()`, `finMonthTotals()`, `finIncrement()`, `finLiquidityPct()`, `saveFinanceToStorage()`, `finance`, las marcas `// ═══ FINANCE-CALC-START` / `// ═══ FINANCE-CALC-END`, `tests/finance/lib.js` (`openFinance`, `ACBD_URL`) y `tests/finance/fixtures/{finance-dataset.js, journal.acbd4c9.html, golden-acbd4c9-none.json, golden-acbd4c9-events.json}`.
- Contexto de `journal.html` que se usa aquí (ya existe): `exportData()` (construye `payload` con `app`, `exportedAt`, `initialCapital`, `capitalEvents`, `trades`), `importData(event)` (lee el fichero, pide `confirm`, convierte las capturas, sustituye `trades`, `initialCapital` y `capitalEvents`, guarda con `saveTradesToStorage()`, `saveCapitalToStorage()` y `saveCapitalEventsToStorage()` y, si alguno falla, restaura las variables), las claves `import_invalid_json`, `import_invalid_format`, `import_confirm` (`{n}` operaciones) e `import_done`, y `sanitizeCapitalEvents()`.
- **Fuente de los datos reales:** la hoja de Google "FINANZAS" del usuario (pestañas PATRIMONIO TOTAL, OBJETIVOS, INVERSIONES y EVOLUCION TOTAL), que compartió en la conversación del 11/12/2026, o leída con el conector de Google Drive si está disponible. El enlace y las cifras **no se copian** en este documento ni en ningún fichero que entre en git.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
```
Donde haya Chromium: `node tests/finance/patrimony.test.js` y las tres suites de `tests/capital-history/`. Esperado: `journal.html` sin cambios, `JS SYNTAX OK` y todo con código 0. Si algo falla, **para**.

### Step 2 — Exportar Finanzas [AUTHOR]
En `exportData()`, en el objeto `payload`, justo después de `    capitalEvents: capitalEvents.map(ev => ({ ...ev })),` añade:
```js
    finance: finSanitize(finance),            // copia saneada (cuentas, meses, totales históricos, objetivos y tipo de cambio)
```
Nada más cambia: `app`, `exportedAt`, `initialCapital`, `capitalEvents`, `trades` y el nombre del fichero siguen igual.

### Step 3 — Importar por secciones [AUTHOR]
Sustituye **toda** la función `importData(event)` por esta versión (la conversión de capturas a IndexedDB se mantiene tal cual):
```js
function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    let payload;
    try {
      payload = JSON.parse(ev.target.result);
    } catch (e) {
      alert(i18n('import_invalid_json'));
      event.target.value = '';
      return;
    }
    // Dos secciones independientes: Trading (trades + initialCapital + capitalEvents) y Finanzas (finance).
    const hasTrading = !!payload && Array.isArray(payload.trades);
    const hasFinance = !!payload && !!payload.finance && typeof payload.finance === 'object' && !Array.isArray(payload.finance);
    if (!hasTrading && !hasFinance) {
      alert(i18n('import_invalid_format'));
      event.target.value = '';
      return;
    }
    const importedFinance = hasFinance ? finSanitize(payload.finance) : null;
    const finCounts = importedFinance
      ? { accounts: importedFinance.accounts.length, months: finDataMonths(importedFinance).length, goals: importedFinance.goals.length }
      : null;
    const question = hasTrading && hasFinance ? i18n('import_confirm_both', { n: payload.trades.length, ...finCounts })
      : hasTrading ? i18n('import_confirm', { n: payload.trades.length })
      : i18n('import_confirm_finance', finCounts);
    if (!confirm(question)) {
      event.target.value = '';
      return;
    }

    const previousTrades = trades;
    const previousCapital = initialCapital;
    const previousCapitalEvents = capitalEvents;
    const previousFinance = finance;
    const STORAGE_KEYS = ['tradelog_trades', 'tradelog_initial_cap', 'tradelog_capital_events', 'tradelog_finance'];
    const previousStorage = {};
    STORAGE_KEYS.forEach(k => { previousStorage[k] = localStorage.getItem(k); });

    let ok = true;
    if (hasTrading) {
      // El backup trae las capturas en base64 (formato portable); se guardan en
      // IndexedDB igual que las nuevas, y el trade importado solo se queda con
      // el flag "hasImage" para no volver a llenar el localStorage.
      const importedTrades = [];
      for (const t of payload.trades) {
        const clone = { ...t };
        if (typeof clone.image === 'string' && clone.image.startsWith('data:')) {
          try {
            const blob = await dataUrlToBlob(clone.image);
            await idbPutImage(clone.id, blob);
            clone.hasImage = true;
          } catch (e) {
            console.error('No se pudo importar la captura del trade:', clone.id, e);
          }
        }
        delete clone.image;
        importedTrades.push(clone);
      }
      trades = importedTrades;
      if (typeof payload.initialCapital === 'number' && payload.initialCapital > 0) {
        initialCapital = payload.initialCapital;
      }
      // Un backup antiguo no trae cambios de capital: la lista queda vacía. Si trae algo raro, se sanea igual que al arrancar.
      capitalEvents = Array.isArray(payload.capitalEvents) ? sanitizeCapitalEvents(payload.capitalEvents) : [];
      ok = saveTradesToStorage() && saveCapitalToStorage(initialCapital) && saveCapitalEventsToStorage();
    }
    if (ok && hasFinance) {
      finance = importedFinance;
      ok = saveFinanceToStorage();
    }
    if (!ok) {
      // El aviso ya lo ha mostrado la función de guardado que falló. Todo vuelve a como estaba antes de importar.
      trades = previousTrades;
      initialCapital = previousCapital;
      capitalEvents = previousCapitalEvents;
      finance = previousFinance;
      STORAGE_KEYS.forEach(k => {
        try {
          if (previousStorage[k] === null) localStorage.removeItem(k);
          else if (localStorage.getItem(k) !== previousStorage[k]) localStorage.setItem(k, previousStorage[k]);
        } catch (e) { console.error('No se pudo restaurar', k, e); }
      });
      event.target.value = '';
      return;
    }
    refreshApp();
    alert(i18n('import_done'));
    event.target.value = '';
  };
  reader.readAsText(file);
}
```
Qué no debe pasar: un fichero sin `finance` no toca `finance` ni `tradelog_finance`; un fichero sin `trades` no toca `trades`, `initialCapital`, `capitalEvents` ni sus claves, ni procesa capturas. El texto de confirmación de un backup solo de Trading es el de siempre (`import_confirm`).

### Step 4 — Textos ES/EN [AUTHOR]
Añade a `I18N.es` e `I18N.en`, justo debajo de su clave `import_confirm`:

| Clave | ES | EN |
|---|---|---|
| `import_confirm_finance` | `Se sustituirán tus datos de Finanzas por los del fichero ({accounts} cuentas, {months} meses con datos y {goals} objetivos). Trading no se modifica. ¿Continuar?` | `Your Finance data will be replaced with the file's ({accounts} accounts, {months} months with data and {goals} goals). Trading is not modified. Continue?` |
| `import_confirm_both` | `Se importarán {n} operaciones y los datos de Finanzas del fichero ({accounts} cuentas, {months} meses con datos y {goals} objetivos), y sustituirán lo que tienes ahora en Trading y en Finanzas. ¿Continuar?` | `{n} trades and the file's Finance data ({accounts} accounts, {months} months with data and {goals} goals) will be imported and will replace what you have now in Trading and in Finance. Continue?` |

### Step 5 — Carpeta privada fuera de git [AUTHOR]
Añade al final de `.gitignore` estas dos líneas:
```
# Datos reales del usuario (Finanzas): nunca entran en git
private/
```

### Step 6 — Scripts que trabajan con los datos reales sin sacarlos del Mac [AUTHOR]
Ninguno de estos scripts contiene cifras reales ni las imprime: solo dicen qué comprobación pasa o falla.

**a) `tests/finance/calc.mjs`** — carga el bloque puro de `journal.html` en Node:
```js
// Carga el bloque FINANCE-CALC de journal.html en Node (sin navegador) y devuelve sus funciones.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export function loadFinanceCalc(file = path.join(ROOT, 'journal.html')) {
  const html = fs.readFileSync(file, 'utf8');
  const a = html.indexOf('// ═══ FINANCE-CALC-START');
  const b = html.indexOf('// ═══ FINANCE-CALC-END');
  if (a < 0 || b < a) throw new Error('No encuentro el bloque FINANCE-CALC en journal.html');
  const block = html.slice(a, b);
  const names = [...block.matchAll(/function\s+((?:fin\w+)|parseMoneyInput)\s*\(/g)].map(m => m[1]);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${block}\n;globalThis.__calc = { ${names.join(', ')} };`, ctx);
  return ctx.__calc;
}
```

**b) `tests/finance/reconcile.mjs`** — compara lo que calcula la app con las cifras de la hoja:
```js
// Uso (en el Mac): node tests/finance/reconcile.mjs [--section patrimony|evolution|investments|goals|all]
// Lee private/finanzas-import.json y private/finanzas-expected.json. NUNCA imprime importes.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadFinanceCalc } from './calc.mjs';

const arg = process.argv.indexOf('--section');
const section = arg > 0 ? process.argv[arg + 1] : 'all';
const C = loadFinanceCalc();
const imp = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'finanzas-import.json'), 'utf8'));
const exp = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'finanzas-expected.json'), 'utf8'));
const fin = C.finSanitize(imp.finance);
let pass = 0, fail = 0;
const cents = (n) => Math.round(n * 100);
const pct2 = (n) => Math.round(n * 100);          // % con 2 decimales, como en la hoja
function check(label, got, want, kind = 'money') {
  const ok = got !== null && got !== undefined && (kind === 'money' ? cents(got) === cents(want) : pct2(got) === pct2(want));
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
}
const want = (s) => section === 'all' || section === s;

if (want('patrimony')) {
  // Cuentas y meses: la importación no pierde nada
  check('patrimony/accounts-count', fin.accounts.length, exp.accountsCount, 'money');
  for (const [key, e] of Object.entries(exp.months)) {
    const t = C.finMonthTotals(fin, key);
    check(`patrimony/${key}/liquidity`, t && t.liquidity, e.liquidity);
    check(`patrimony/${key}/investments`, t && t.investments, e.investments);
    check(`patrimony/${key}/debt`, t && t.debt, e.debt);
    check(`patrimony/${key}/patrimony`, t && t.patrimony, e.patrimony);
    if (e.liquidityPct !== undefined) check(`patrimony/${key}/liquidity-pct`, C.finLiquidityPct(fin, key), e.liquidityPct, 'pct');
    if (e.incrementPct !== undefined) { const inc = C.finIncrement(fin, key); check(`patrimony/${key}/increment-pct`, inc && inc.pct, e.incrementPct, 'pct'); }
  }
  for (const [key, v] of Object.entries(exp.historyTotals)) check(`patrimony/${key}/history-total`, C.finPatrimony(fin, key), v);
}
// Las secciones evolution, investments y goals se añaden en las iteraciones 3 y 4.

console.log(`\n=== ${pass} PASS, ${fail} FAIL ===`);
process.exit(fail > 0 ? 1 : 0);
```

**c) `tests/finance/no-real-data.mjs`** — busca cifras reales en los ficheros que git sigue:
```js
// Uso (en el Mac): node tests/finance/no-real-data.mjs
// Busca en los ficheros seguidos por git cualquier importe real del usuario (en sus formatos habituales).
// Imprime solo nombres de fichero, nunca importes.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { ROOT } from './calc.mjs';

const imp = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'finanzas-import.json'), 'utf8')).finance;
const amounts = new Set();
Object.values(imp.months || {}).forEach(m => Object.values(m).forEach(v => amounts.add(v)));
Object.values(imp.historyTotals || {}).forEach(v => amounts.add(v));
(imp.goals || []).forEach(g => amounts.add(g.target));
const variants = (n) => {
  const [i, d] = Math.abs(n).toFixed(2).split('.');
  const g = (sep) => i.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return [`${i}.${d}`, `${i},${d}`, `${g('.')},${d}`, `${g(',')}.${d}`];
};
// Los importes redondos (700, 240, 42000…) aparecen en cualquier dato inventado y no identifican nada: solo se buscan los demás.
const isRound = (n) => Number.isInteger(n) && n % 10 === 0;
const needles = [...amounts].filter(v => Math.abs(v) >= 100 && !isRound(v)).flatMap(variants);
// Volcados de datos inventados (coordenadas de gráficos) y la copia de una versión anterior de la app: no contienen cifras del usuario.
const SKIP = /(^|\/)(golden-[^/]*\.json|journal\.[0-9a-f]{7}\.html)$/;
const files = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean)
  .filter(f => !/\.(png|jpg|jpeg|gif|ico|pdf)$/i.test(f) && !SKIP.test(f));
const hits = new Set();
for (const f of files) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (needles.some(n => text.includes(n))) hits.add(f);
}
if (hits.size) { console.log('FAIL ficheros con posibles importes reales:'); [...hits].forEach(f => console.log('  ' + f)); process.exit(1); }
console.log(`NO REAL DATA OK (${needles.length} formatos comprobados en ${files.length} ficheros)`);
```

### Step 7 — Generar los ficheros privados con los datos reales [EXECUTE]
**Solo en el Mac**, dentro de `~/Documents/VSCODE/tradingjournal/private/` (créala si no existe). Escribe los dos ficheros a partir de la hoja del usuario con un script que se ejecute allí; el script (si se guarda) también va en `private/`. Ni los ficheros ni sus cifras pasan por `docs/`, `tests/`, el área de salidas compartidas ni ningún commit.

`private/finanzas-import.json` — un backup **solo de Finanzas** (sin `trades`):
- `app: "Trading Diary"`, `exportedAt` con la hora actual en ISO, y `finance` con `version: 1`.
- `accounts`: una por cada fila de cuenta de los bloques LIQUIDEZ, INVERSIONES y DEUDA de la pestaña PATRIMONIO TOTAL, en el orden de la hoja (sin las filas de TOTAL), con `name` = el nombre de la hoja, `group` = `liquidity` / `investments` / `debt` según el bloque, `linked: false`, e `id` = el nombre en minúsculas, sin acentos y con cualquier carácter que no sea letra o número cambiado por `-` (por ejemplo "Índices" → `indices`).
- `months`: para cada mes del año de la hoja cuya fila TOTAL LIQUIDEZ tenga valor, `"AAAA-MM"` → el importe de cada cuenta como número (también los `0,00 €`). Los meses vacíos no se escriben.
- `historyTotals`: cada mes de la pestaña EVOLUCION TOTAL que **no** tenga desglose en PATRIMONIO TOTAL, `"AAAA-MM"` → su patrimonio.
- `goals`: uno por cada objetivo de la pestaña OBJETIVOS, con `id` `goal-1`, `goal-2`…, `name` = el texto de la hoja (con su emoji), `year` = su año y `target` = su cantidad.
- `fx: null`.

`private/finanzas-expected.json` — las cifras **tal como las muestra la hoja** (no recalculadas por la app):
- `accountsCount`: número de cuentas.
- `months`: para cada mes con desglose, `{ liquidity, investments, debt, patrimony }` = las filas TOTAL LIQUIDEZ, TOTAL INVERSIONES, TOTAL DEUDA y PATRIMONIO TOTAL; `incrementPct` = la fila INCREMENTO (en %, con 2 decimales) en los meses en que la hoja muestra un número; para el primer mes del año (la hoja muestra `#DIV/0!`) se escribe el valor corregido (patrimonio del mes contra el último mes del año anterior de EVOLUCION TOTAL, redondeado a 2 decimales) y se añade a `corrections`; `liquidityPct` solo en el último mes, con el "PORCENTAJE DE LIQUIDEZ TOTAL" de la hoja.
- `historyTotals`: los mismos meses y valores que en el fichero de importación.
- `corrections`: lista de textos que describen cada corrección documentada (incremento del primer mes; mes vacío sin −100 %; si EVOLUCION TOTAL y PATRIMONIO TOTAL difieren en un mes con desglose, manda PATRIMONIO TOTAL).

Comprueba después, en el Mac:
```bash
cd ~/Documents/VSCODE/tradingjournal
git check-ignore -v private/finanzas-import.json private/finanzas-expected.json
git ls-files private | wc -l
git status --short | grep -c private || true
```
Esperado: `git check-ignore` muestra la regla `.gitignore:…:private/` para los dos ficheros; `git ls-files private | wc -l` = `0`; `private` no aparece en `git status --short` (la última orden imprime `0`).

### Step 8 — Conciliación con la hoja y búsqueda de datos reales [EXECUTE]
En el Mac:
```bash
cd ~/Documents/VSCODE/tradingjournal
node tests/finance/reconcile.mjs --section patrimony
node tests/finance/no-real-data.mjs
```
Esperado: `reconcile.mjs` termina con `=== N PASS, 0 FAIL ===` y código 0 (una línea por cuenta/mes/campo, sin ningún importe impreso); `no-real-data.mjs` imprime `NO REAL DATA OK (…)`. Si la conciliación falla, se revisa el fichero de importación contra la hoja (no se cambia el cálculo para que cuadre).

### Step 9 — Tests de backup [AUTHOR]
**`tests/finance/backup.test.js`** (usa `tests/finance/lib.js`, `finance-dataset.js` y `downloadExport` / `writeTempJSON` / `importFile` de la librería de la Fase 1; "hoy" = 2026-04-15; solo datos inventados):
- **AC-UC13-1:** app con Trading (conjunto fijo + `[EV_PAST]`) y Finanzas = `FINANCE` → `downloadExport`: `json.finance` es igual (`deepStrictEqual`) a `FINANCE`; `json.trades.length === 8`, `json.initialCapital === 5000`, `json.capitalEvents` igual a `[EV_PAST]`, y las claves de primer nivel son exactamente `app`, `exportedAt`, `initialCapital`, `capitalEvents`, `finance`, `trades`.
- **AC-UC13-2:** fichero `{ app, exportedAt, finance: F2 }` (F2 = `FINANCE` con otro nombre en una cuenta y sin `2026-03`) importado en una app con Trading + `[EV_PAST]` + Finanzas = `FINANCE`: el `confirm` es exactamente `i18n('import_confirm_finance', { accounts: 7, months: 4, goals: 0 })` y contiene "Trading no se modifica"; tras aceptar, `finance` es igual a `finSanitize(F2)`, `readLS('tradelog_finance')` también, y las cadenas crudas de `tradelog_trades`, `tradelog_initial_cap` y `tradelog_capital_events` son idénticas a las de antes; `#tradeTableBody` tiene el mismo texto; el último diálogo es `import_done`.
- **AC-UC13-3:** (i) backup completo exportado de la app A (Trading + `[EV_PAST, EV_REBASE]` + `FINANCE`) e importado en la app B (un solo trade, capital 4000, sin eventos, Finanzas = F2): el `confirm` es `i18n('import_confirm_both', { n: 8, accounts: 7, months: 5, goals: 0 })`; después `finance` de B es igual a `FINANCE` y `snapshot()` de Trading de B es idéntico al de A (con la pestaña principal en Trading). (ii) el mismo backup **sin** `finance` importado en una app con Finanzas = `FINANCE`: el `confirm` es exactamente `i18n('import_confirm', { n: 8 })` y `tradelog_finance` queda idéntica byte a byte.
- **AC-UC13-4:** importar `{ finance: X }` donde X tiene: cuentas `{id:'a',name:'Uno',group:'liquidity'}`, `{id:'a',name:'Repetida',group:'liquidity'}` (id repetido), `{id:'b',name:'   ',group:'investments'}` (nombre vacío), `{id:'c',name:'Tres',group:'otros'}` (grupo inválido), `{id:'d',name:'Cuatro',group:'investments',linked:true}`, `{id:'e',name:'Cinco',group:'investments',linked:true}` (segunda vinculada), `{id:'f g',name:'Seis',group:'debt'}` (id inválido); meses `'2026-13': {a:1}`, `'2026-1': {a:1}`, `'2026-02': {a:'12', d:5, zz:3, e:'x'}` (texto, cuenta desconocida y valor no numérico), `'2026-03': {a:10.006}` (se redondea a céntimos); `historyTotals` `{'2025-12': 100, '2025-00': 5}`; objetivos uno válido y uno con `year: 1999`; `fx: { rate: 5, … }`. Resultado: cuentas `a`, `d` (vinculada), `e` (no vinculada); `months` = `{'2026-02': {d:5}, '2026-03': {a:10.01}}`; `historyTotals` = `{'2025-12': 100}`; un objetivo; `fx` null; sin `pageerror`. Además: con `tradelog_finance` = `"{no json"` al arrancar, `finance` está vacía, `#fin-empty` es visible, hay un `console.error` y no se ha escrito ninguna clave (contador de `setItem` a 0).
- **AC-UC13-5:** (i) `blockStorageKey(page, 'tradelog_finance')` e importar el backup completo de AC-UC13-3: aparece `alert` con `i18n('storage_full_finance')` y no aparece `import_done`; en memoria `trades`, `initialCapital`, `capitalEvents` y `finance` son iguales que antes, y las cuatro claves crudas del almacenamiento son idénticas a las de antes (aunque Trading se llegó a escribir). (ii) con `blockStorageKey(page, 'tradelog_capital_events')` y el mismo backup: alerta `storage_full_capital_events`; `tradelog_finance` no se ha escrito (idéntica) y todo vuelve a como estaba.
- **AC-UC13-8:** abrir `ACBD_URL` (versión `acbd4c9`) con `rawStorage` = Trading del conjunto fijo + `[EV_PAST, EV_REBASE]` + `tradelog_finance` = `FINANCE` + `tradelog_main_tab` = `'finance'` y "hoy" = 2026-10-08: cero `pageerror` y cero `console.error` (ignorando "Failed to load resource" de las fuentes), `snapshot()` idéntico a `golden-acbd4c9-events.json`, y `tradelog_finance` y `tradelog_main_tab` siguen siendo las mismas cadenas.
- **NEG2:** (1) un JSON no válido → alerta `import_invalid_json` y nada cambia; (2) `{}` o `{ finance: [] }` → alerta `import_invalid_format`; (3) Cancelar en cualquiera de las tres confirmaciones no cambia ninguna de las cuatro claves; (4) importar un fichero solo de Finanzas no procesa capturas ni llama a `saveTradesToStorage` (contador de `setItem('tradelog_trades')` a 0).
- **Regresión:** el test vuelve a ejecutar las comprobaciones de `AC-UC06-3` (fotos de Trading) y `AC-UC06-6` tras importar solo Finanzas.

### Step 10 — Sintaxis y todos los tests [EXECUTE]
En el Mac: `JS SYNTAX OK` (orden del Step 1), y otra vez `node tests/finance/reconcile.mjs --section patrimony` y `node tests/finance/no-real-data.mjs`. Donde haya Chromium:
```bash
node tests/capital-history/engine.test.js
node tests/capital-history/dialog.test.js
node tests/capital-history/history.test.js
node tests/finance/patrimony.test.js
node tests/finance/backup.test.js
```
Esperado: todo con código 0; `backup.test.js` imprime `PASS` para `AC-UC13-1`, `-2`, `-3`, `-4`, `-5`, `-8`, `NEG2` y la regresión, y ninguna `FAIL`.

### Step 11 — Alcance del cambio [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
git diff --stat
```
Esperado: solo `journal.html`, `.gitignore`, `tests/finance/` y `docs/`; nada bajo `private/`.

## Después de la iteración (lo hace el usuario)
Abrir la app en su navegador, pulsar **Importar** y elegir `private/finanzas-import.json`. La confirmación dirá que Trading no se modifica. Después, Finanzas > Patrimonio muestra sus meses.

---

## Verification (Nora)
- [ ] `AC-UC13-1` (executable) — `node tests/finance/backup.test.js` imprime `PASS AC-UC13-1`: el JSON exportado trae `finance` igual a la de la app y los campos de Trading de siempre.
- [ ] `AC-UC13-2` (executable) — `PASS AC-UC13-2`: un fichero solo de Finanzas pide la confirmación de Finanzas, sustituye Finanzas y deja las tres claves de Trading idénticas byte a byte.
- [ ] `AC-UC13-3` (executable) — `PASS AC-UC13-3`: un backup completo sustituye las dos áreas tras la confirmación conjunta; uno antiguo sin `finance` usa la confirmación de siempre y deja `tradelog_finance` idéntica.
- [ ] `AC-UC13-4` (executable) — `PASS AC-UC13-4`: lo no válido de `finance` se descarta y lo válido se conserva; un `tradelog_finance` corrupto arranca vacío, con error solo en consola y sin escrituras.
- [ ] `AC-UC13-5` (executable) — `PASS AC-UC13-5`: con el almacenamiento bloqueado en Finanzas o en Trading, se avisa y memoria y almacenamiento vuelven a como estaban.
- [ ] `AC-UC13-6` (executable) — En el Mac, `node tests/finance/reconcile.mjs --section patrimony` termina con `0 FAIL` y código 0.
- [ ] `AC-UC13-7` (inspection) — En el Mac: `git check-ignore -v` confirma la regla para los dos ficheros de `private/`; `git ls-files private | wc -l` = 0; `node tests/finance/no-real-data.mjs` imprime `NO REAL DATA OK`; y una lectura de `tests/finance/fixtures/finance-dataset.js` y de `docs/specs/P2-*.md` confirma que solo hay datos inventados.
- [ ] `AC-UC13-8` (executable) — `PASS AC-UC13-8`: la versión `acbd4c9` abre con el almacenamiento nuevo sin errores y con las cifras de Trading de siempre.
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG2`: JSON no válido, formato sin secciones, Cancelar y fichero solo de Finanzas sin tocar Trading.
- [ ] Regresión — `AC-UC06-3` y `AC-UC06-6` siguen pasando tras importar.
- [ ] Privacidad — ni `reconcile.mjs` ni `no-real-data.mjs` imprimen importes; `private/` no aparece en `git status`.
