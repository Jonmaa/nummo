# Phase 2 — Iteration 0: App solo en español

**Proves:** La app se ve siempre en español, sin selector ni inglés, y ninguna cifra, fecha ni dato guardado de Trading cambia.

**Satisfies:** AC-UC14-1, AC-UC14-2, AC-UC14-3, AC-UC14-4, AC-UC14-5, AC-UC14-6

**Generic design:** Se elimina una capacidad (elegir idioma) sin tocar la lógica de datos: el idioma pasa a ser una constante y todo lo demás (textos, formatos, cálculos) se queda como estaba en español.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (HTML, JS y tests).
- Claude Code ejecuta los pasos [EXECUTE].
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Prerequisites
- La Fase 1 está construida y commiteada (`acbd4c9`); sus tres suites (`engine`, `dialog`, `history`) dan 15, 14 y 11 `PASS`.
- Cambios que reformulan criterios de la Fase 1 (ya en `REQUIREMENTS.md`): `AC-UC04-6` (solo español) y `AC-UC05-7` (textos nuevos presentes en español, sin marcadores sin sustituir). Se re-ejecutan en esta iteración.
- Decisión de diseño: `lang` pasa a ser `const lang = 'es';`. Así el código existente y los specs 1 a 5 (que escriben `MONTH_NAMES_FULL[lang]`, `applyLanguage(lang)`…) siguen siendo válidos; lo que desaparece son las ramas en inglés. `applyLanguage()` se queda como la función que pinta todos los textos, pero sin argumento.
- Los patrones por defecto en inglés ("AVWAP Bounce", "EMA Pullback", "Momentum Breakout") se siguen **reconociendo** para trades guardados antes (`AC-UC14-6`), pero ya no se ofrecen.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
node tests/capital-history/engine.test.js | tail -1
node tests/capital-history/dialog.test.js | tail -1
node tests/capital-history/history.test.js | tail -1
```
Esperado: `JS SYNTAX OK`; `=== 15 PASS, 0 FAIL ===`, `=== 14 PASS, 0 FAIL ===`, `=== 11 PASS, 0 FAIL ===`. Si algo falla, **para**. (Los tests necesitan Chromium; con `PW_CHROMIUM=/ruta/al/chrome` si hace falta.)

### Step 2 — Quitar el selector de la cabecera [AUTHOR]
En `journal.html`, dentro de `.header-meta`, borra el bloque completo:
```html
    <div class="mode-toggle" id="lang-toggle">
      <button class="mode-btn active" id="lang-btn-es" onclick="applyLanguage('es')">ES</button>
      <button class="mode-btn" id="lang-btn-en" onclick="applyLanguage('en')">EN</button>
    </div>
```
Las clases `.mode-toggle` y `.mode-btn` se quedan: las usa el selector "$ Dólares / R Múltiplos".

### Step 3 — JavaScript: el idioma pasa a ser fijo [AUTHOR]
Todos los cambios son en el único `<script>` de `journal.html`:

1. **Constante de idioma.** Sustituye `let lang = localStorage.getItem('tradelog_lang') || 'es';` (y su comentario `// ─── Internacionalización (ES/EN) ───`) por:
```js
// ─── Textos (la app es solo en español desde el 11/12/2026) ───
// No se lee ni se escribe 'tradelog_lang': si una versión anterior lo guardó, se deja como está.
const lang = 'es';
```
2. **Diccionario.** Borra el bloque `en: { … }` completo de `I18N` (desde la línea `  en: {` hasta la llave `  }` que lo cierra, justo antes de `};`) y quita la coma que queda tras el bloque `es` (`  },` pasa a `  }`).
3. **`i18n()`:** `let s = I18N.es[key] || key;` (sin segunda búsqueda; el resto de la función no cambia).
4. **Formatos.** En `fmt()` y `fmtPrice()`: `const locale = 'es-ES';`. En `updateHeaderDate()` ídem. En `formatDate()`: `return \`${day}/${m}/${yy}\`;` (borra la rama de `en`).
5. **Meses, días y patrones.** Deja solo la clave `es` en `MONTH_NAMES_SHORT`, `MONTH_NAMES_FULL`, `WEEKDAY_LETTERS` y `SETUP_DEFAULTS`. Las etiquetas inglesas se conservan únicamente para reconocer datos antiguos:
```js
// Etiquetas por defecto que guardaron versiones en inglés: solo sirven para reconocerlas (mismo orden que SETUP_DEFAULTS.es).
const SETUP_LEGACY_EN = ["AVWAP Bounce", "EMA Pullback", "Momentum Breakout"];
```
y sustituye la construcción de `SETUP_DEFAULT_INDEX` por:
```js
const SETUP_DEFAULT_INDEX = new Map();
SETUP_DEFAULTS.es.forEach((label, idx) => SETUP_DEFAULT_INDEX.set(label.trim().toLowerCase(), idx));
SETUP_LEGACY_EN.forEach((label, idx) => SETUP_DEFAULT_INDEX.set(label.trim().toLowerCase(), idx));
```
(`localizeSetup(text, targetLang)` no cambia: devuelve `SETUP_DEFAULTS[targetLang][idx]`, o sea la versión en español.) Reescribe el comentario que lo precede para que diga eso.
6. **`applyLanguage`.** Cámbiala a `function applyLanguage()` sin parámetro y borra: `lang = newLang;`, el `try { localStorage.setItem('tradelog_lang', …) }`, y las dos líneas que marcan `lang-btn-es` / `lang-btn-en`. Deja `document.documentElement.lang = lang;` y todas las líneas que pintan textos. En el arranque (`DOMContentLoaded`) llama a `applyLanguage();`.
7. Comprueba con búsqueda que no queda ninguna de estas cadenas: `I18N.en`, `I18N[lang]`, `'en-US'`, `lang === 'en'`, `applyLanguage('`, `lang-btn`, `tradelog_lang`, `Object.keys(SETUP_DEFAULTS)`.

README: si `README.md` menciona el cambio de idioma ES/EN, quítalo y di que la app está en español.

### Step 4 — Pruebas de la Fase 1 que usaban el inglés [AUTHOR]
- `tests/capital-history/dialog.test.js`, bloque `AC-UC01-8`: borra la línea `await p.evaluate(() => applyLanguage('en'));`, la constante `en` y sus dos comprobaciones (`en.includes(...)`). Se queda: el texto ES coincide con `capital_initial_warning` y contiene "corrige el capital de partida", "recalcula todo el historial" y "Capital Actual".
- `tests/capital-history/history.test.js`, bloque `AC-UC05-7`: (a) la comprobación del diccionario compara ya solo `I18N.es`: cada clave nueva existe, no está vacía y sus marcadores `{…}` aparecen todos en el texto de la pantalla donde se usan (sin `en`, sin `SAME_ALLOWED`); (b) el bucle `for (const lng of ['es','en','es'])` pasa a una sola vuelta, sin `applyLanguage`: se mantienen las comprobaciones de que cada texto de pantalla es el `i18n(...)` esperado y de que el `confirm` de borrado es el esperado; se borran `seen` y las comparaciones ES≠EN y `/Update capital/`.
- `tests/capital-history/texts-dump.js`: deja solo `es` (genera `texts-es.txt`); borra `shots/texts-en.txt`.
- `tests/capital-history/lib.js`: no cambia (seguir sembrando `tradelog_lang` es inofensivo y lo necesitan los tests de `AC-UC14-2` y `AC-UC14-5`).

### Step 5 — Pruebas nuevas de esta iteración [AUTHOR]
Crea `tests/app/spanish.test.js` (CommonJS; usa `../capital-history/lib` y `../capital-history/fixtures/dataset`; mismo estilo `assert(id, cond, detail)` / `guard()` que las suites de la Fase 1; imprime `PASS`/`FAIL <id>` y `=== N PASS, M FAIL ===`; `process.exit(1)` si hay algún `FAIL`). "Hoy" = 2026-10-08 12:00.

- **AC-UC14-1:** `document.getElementById('lang-toggle')`, `'lang-btn-es'` y `'lang-btn-en'` son `null`; ningún `.header button` ni `.header label` tiene `textContent.trim() === 'EN'` o `'ES'`.
- **AC-UC14-2:** abre la app dos veces con el dataset de la Fase 1: con `lang: 'es'` y con `lang: 'en'` (`openApp` siembra `tradelog_lang`). En cada una guarda `innerText` de `#tab-journal`, `#tab-stats` y `#tab-calendar` (tras `switchTab` a cada una) y de `#currentDate`. Los tres textos de pestañas son idénticos entre las dos aperturas; `#currentDate` casa con `/^(lunes|martes|miércoles|jueves|viernes|sábado|domingo), \d{1,2} de [a-záéíóú]+$/i`; `document.documentElement.lang === 'es'`; no hay `pageerror`.
- **AC-UC14-3:** el test no repite la comparación: la cumplen las tres suites de la Fase 1 (que comparan con `golden-8f58390.json` en español). Aquí solo comprueba que `fmt(1234.5) === '1234,50'`, `fmt(-5) === '-5,00'`, `formatDate('2026-10-08') === '08/10/26'` y `fmtPrice('1.08123') === '1,08123'`.
- **AC-UC14-4:** lee `journal.html` con `fs` y comprueba que no casa ninguno de `/I18N\.en\b/`, `/'en-US'/`, `/lang\s*===\s*'en'/`, `/applyLanguage\(\s*'/`, `/lang-btn/`, `/tradelog_lang/`; y en la página `Object.keys(I18N)` es `['es']` y `typeof applyLanguage === 'function'` con `applyLanguage.length === 0`.
- **AC-UC14-5:** dos casos. (A) Sin `tradelog_lang` (`rawStorage` sin esa clave): abre, cambia a Rendimiento y Calendario, abre y cierra el diálogo de capital y llama a `exportData()` con la descarga interceptada (`page.waitForEvent('download')`); `localStorage.getItem('tradelog_lang') === null`. (B) Con `tradelog_lang = 'en'`: tras lo mismo sigue siendo `'en'`.
- **AC-UC14-6:** trades inventados con `setup` `'AVWAP Bounce'`, `'ema pullback'` (minúsculas), `'Momentum Breakout'`, `'Rebote AVWAP'` y `'Mi patrón'`. En `#tradeTableBody` los textos de los `.tag-pill` son `Rebote AVWAP`, `Pullback EMA`, `Rotura Momentum`, `Rebote AVWAP`, `Mi patrón` (por orden de la lista); en las sugerencias del formulario (`#setup-list` o el `datalist` de patrones que use el formulario; localízalo con `document.querySelector('datalist')`) no aparece ninguno de los tres textos ingleses y `Rebote AVWAP` aparece una sola vez; al editar el primer trade (`editTrade(id)`) `#f-setup.value === 'Rebote AVWAP'`.
- **NEG6:** (1) una copia de seguridad antigua con `lang: 'en'` dentro del JSON se importa sin error (`importData` con `setInputFiles`, `confirm` aceptado) y los trades quedan; (2) con `tradelog_lang = 'xx'` (valor inventado) la app arranca igual en español, sin `pageerror`; (3) sin ningún `console.error` al cargar.

### Step 6 — Sintaxis y pruebas [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
grep -nE "I18N\.en|I18N\[lang\]|'en-US'|lang === 'en'|applyLanguage\('|lang-btn|tradelog_lang" journal.html || echo "SIN INGLES OK"
node tests/capital-history/engine.test.js | tail -1
node tests/capital-history/dialog.test.js | tail -1
node tests/capital-history/history.test.js | tail -1
node tests/app/spanish.test.js
```
Esperado: `JS SYNTAX OK`; `SIN INGLES OK`; `15 PASS, 0 FAIL`, `14 PASS, 0 FAIL`, `11 PASS, 0 FAIL`; el de `tests/app` imprime `PASS` para `AC-UC14-1`..`AC-UC14-6` y `NEG6`, y `=== 7 PASS, 0 FAIL ===`.

---

## Verification (Nora)
- [ ] `AC-UC14-1` (executable) — `node tests/app/spanish.test.js` imprime `PASS AC-UC14-1`: sin `#lang-toggle`, `#lang-btn-es`, `#lang-btn-en` ni botón "EN"/"ES" en la cabecera.
- [ ] `AC-UC14-2` (executable) — `PASS AC-UC14-2`: con `tradelog_lang = 'en'` la app es idéntica a con `'es'`, fecha en español y `html lang="es"`.
- [ ] `AC-UC14-3` (executable) — `PASS AC-UC14-3` (formatos) y las tres suites de la Fase 1 con `0 FAIL` (15, 14 y 11), que comparan con la referencia en español.
- [ ] `AC-UC14-4` (inspection) — `grep` del Step 6 imprime `SIN INGLES OK`, `PASS AC-UC14-4`, y `I18N` solo tiene `es`.
- [ ] `AC-UC14-5` (executable) — `PASS AC-UC14-5`: `tradelog_lang` ausente sigue ausente y `'en'` sigue `'en'` tras usar la app.
- [ ] `AC-UC14-6` (executable) — `PASS AC-UC14-6`: los patrones ingleses antiguos se muestran en español y no se repiten en las sugerencias.
- [ ] `AC-UC04-6` (human, reformulado en la Fase 1) — lo sigue juzgando una persona: los textos se leen con naturalidad en español. Aquí solo se vuelve a generar `tests/capital-history/shots/texts-es.txt` como material.
- [ ] `AC-UC05-7` (executable, reformulado en la Fase 1) — `node tests/capital-history/history.test.js` imprime `PASS AC-UC05-7`.
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG6`: copia antigua con `lang`, valor de idioma inventado y ningún `console.error` al cargar.
- [ ] UX — la cabecera no muestra ningún selector de idioma y no se ve ningún texto en inglés (`AC-UC14-1`, `AC-UC14-2`).
- [ ] Visual — la cabecera conserva el espacio entre botones y la fecha sigue a la derecha: `screenshots` a 1280 px con `tests/app/spanish.test.js` no tiene `pageerror`; comprobación por medición: `#currentDate` tiene `right` ≥ 1230 px y los botones de la cabecera están en una fila (misma `top` ±2 px).
