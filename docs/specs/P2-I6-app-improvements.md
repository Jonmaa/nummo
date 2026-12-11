# Phase 2 — Iteration 6: Mejoras de la app actual

**Proves:** La app se usa en un móvil sin que nada se salga ni se corte, todas las ventanas se cierran con Esc, los botones de solo icono tienen nombre y los datos erróneos (fechas imposibles, identificadores repetidos) no se cuelan; el diseño de escritorio no cambia.

**Satisfies:** AC-UC15-1, AC-UC15-2, AC-UC15-3, AC-UC15-4, AC-UC15-5, AC-UC16-1, AC-UC16-2, AC-UC16-3, AC-UC16-4, AC-UC17-1, AC-UC17-2

**Generic design:** Mejoras transversales a toda la app (reglas de CSS para pantalla pequeña, un único manejador de Esc para cualquier ventana, atributos de accesibilidad y un validador de fechas reutilizable), sin tocar ninguna lógica de cálculo ni de datos de Trading o Finanzas.

**Persona responsibilities:**
- Paula (Engineer) escribe los pasos [AUTHOR] (CSS, HTML, JS y tests).
- Claude Code ejecuta los pasos [EXECUTE].
- Nora (Test Manager) owns the verification checklist and the acceptance criteria it cites

---

## Ajuste de idioma (decisión del 11/12/2026: la app es solo en español)
Los textos nuevos de esta iteración van solo en `I18N.es`; no existe `I18N.en`.

## Prerequisites
- Las iteraciones 0 a 5 están construidas, verificadas y commiteadas: las suites `tests/capital-history/*`, `tests/app/spanish.test.js` y `tests/finance/*` en verde.
- Contexto de `journal.html` que se usa aquí (ya existe): `.header`, `.header-meta`, `.container`, `.tab-nav`, `.tab-btn`, `.dashboard-grid`, `.stat-group`, `.stat-card`, `.stat-value`, `.cal-grid`, `.form-grid`, `.modal-overlay`, `.modal`, `.lightbox`, `switchTab()`, `closeAddModal()`, `closeNotesModal()`, `closeCapitalModal()`, `closeCapitalUpdateModal()`, `closeLightbox()`, `sanitizeCapitalEvents(list)`, `i18n(key, vars)`; y, de la Fase 2: `.main-nav`, `.fin-tab-nav`, `.fin-tab-btn`, `switchMainTab()`, las ventanas `#financeAccountsModal` y `#financeGoalModal` y sus funciones de cierre (`closeFinanceAccounts()`, `closeFinanceGoal()`; si se llaman de otra forma en el código construido, usa los nombres reales).
- Decisión sobre lo que NO se cambia (anotada en `PHASE2.md`, Supuestos 8 y 9): el formato de miles de `fmt()`, el aspecto de escritorio y las dependencias. En móvil las tablas anchas se desplazan dentro de su tarjeta; la página no.
- Aislamiento entre tenants: no aplica (app local de un solo usuario, sin servidor ni endpoints).

## Steps

### Step 1 — Comprobar el punto de partida [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
git status --short
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
for t in tests/capital-history/engine tests/capital-history/dialog tests/capital-history/history tests/app/spanish tests/finance/patrimony tests/finance/backup tests/finance/accounts tests/finance/goals tests/finance/link tests/finance/texts; do node $t.test.js | tail -1; done
```
Esperado: `JS SYNTAX OK` y `0 FAIL` en todas. Si algo falla, **para**.

### Step 2 — Reglas para pantalla pequeña [AUTHOR]
**a) Marcado.** Dos cambios sin efecto en escritorio:
- En la pestaña Rendimiento, el `<div>` con `style="display: grid; grid-template-columns: 1fr 2fr; gap: 1.5rem; margin-top: 1.5rem;"` pasa a `<div class="perf-split">` (borra el `style` y añade la regla en el CSS de abajo, con los mismos valores para escritorio).
- En la cabecera, el botón `#btn-optimize-images` pasa su texto a un `<span class="btn-label" id="txt-optimize-images">…</span>` (el id ya existe en el `<span>`; solo añade la clase `btn-label`) y los de Exportar e Importar igual (`class="btn-label"` en `#txt-export` y `#txt-import`). Sin cambios visuales en escritorio.

**b) CSS.** Al final del `<style>`, **después** de todas las reglas de la app y de la Fase 2 (para ganar por orden), añade:
```css
  /* ─── ESCRITORIO (valores que ya tenía el inline que se quita) ─── */
  .perf-split { display: grid; grid-template-columns: 1fr 2fr; gap: 1.5rem; margin-top: 1.5rem; }

  /* ─── PANTALLA PEQUEÑA ─── */
  @media (max-width: 640px) {
    .header { height: auto; min-height: 56px; padding: 8px 1rem; flex-wrap: wrap; row-gap: 8px; }
    .header-meta { display: contents; }
    .header-meta > #currentDate { order: 1; margin-left: auto; font-size: 10px; text-align: right; white-space: nowrap; }
    .header-meta > .btn, .header-meta > label.btn { order: 2; }
    .header-meta > #btn-optimize-images .btn-label { display: none; }
    .container { padding: 1rem 1rem 3rem; }
    .tab-nav, .main-nav, .fin-tab-nav { flex-wrap: wrap; gap: 6px; }
    .tab-btn, .fin-tab-btn { padding: 8px 12px; font-size: 13px; }
    .dashboard-grid { grid-template-columns: 1fr; gap: 1rem; }
    .stat-group { grid-template-columns: 1fr; }
    .stat-card { padding: 1.25rem; }
    .stat-value { font-size: 22px; overflow-wrap: anywhere; }
    .perf-split { grid-template-columns: 1fr; }
    .form-grid { grid-template-columns: 1fr; }
    .cal-grid { gap: 4px; }
    .modal { max-width: 100vw; }
  }
```
Después, mira la app a 390 px (`tests/app/screenshots.js`, Step 5) y ajusta **solo dentro de este `@media`** lo que aún se salga: el calendario (`.cal-day`, `.cal-week-cell`: menos padding, fuente de 10 px, ocultar el texto "Trades: n"), las tarjetas de Finanzas (`#fin-card-*`), `.fin-table-wrap` y `#fin-chart`/lienzos (ancho 100 %), y la barra de filtros del Historial. Las tablas anchas (`Historial`, `#fin-table`) quedan dentro de su contenedor con `overflow-x: auto`; si el contenedor no lo tiene, añádeselo dentro del `@media`.

### Step 3 — Teclado y accesibilidad [AUTHOR]
**a) Esc cierra cualquier ventana.** Sustituye el `document.addEventListener('keydown', …)` que solo cierra `capitalUpdateModal` por:
```js
// Esc cierra la ventana que esté arriba: la imagen ampliada primero, luego cualquier .modal-overlay abierto.
const OVERLAY_CLOSERS = {
  addModal: () => closeAddModal(),
  notesModal: () => closeNotesModal(),
  capitalModal: () => closeCapitalModal(),
  capitalUpdateModal: () => closeCapitalUpdateModal(),
  financeAccountsModal: () => closeFinanceAccounts(),
  financeGoalModal: () => closeFinanceGoal()
};
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const lb = document.getElementById('lightbox');
  if (lb && lb.classList.contains('open')) { closeLightbox(); return; }
  const open = [...document.querySelectorAll('.modal-overlay.open')];
  if (!open.length) return;
  const top = open[open.length - 1];
  const close = OVERLAY_CLOSERS[top.id];
  if (close) close(); else top.classList.remove('open');
});
```
Si un campo de una celda de Finanzas ya gestiona Esc (cancelar la edición), no cambia: ese manejador llama a `preventDefault()` o no hay ninguna ventana abierta.

**b) Nombres para los botones de icono.** Añade `aria-label`:
- `#btn-hide-balance`: `aria-label="Ocultar balance"` (y `aria-pressed` en `toggleHideBalance()`: `btn.setAttribute('aria-pressed', String(hideBalance))`).
- `#btn-optimize-images`: `aria-label="Optimizar imágenes"`.
- Botón de borrar de la tabla del Historial (`.row-action-btn.danger`): `aria-label="${i18n('delete_label')}"` junto a su `title`.
- Botones de miniatura (`.thumb-btn`): `aria-label="${i18n('view_screenshot')}"` (clave nueva `view_screenshot`: `Ver captura`).
- Botón de cerrar de la imagen ampliada (`.lightbox-close`): `aria-label="Cerrar"`.
- Botón de borrar evento de capital (`.capital-event-row .row-action-btn`): `aria-label="${i18n('capital_event_delete_hint')}"`.
- Cualquier otro botón de la Fase 2 que solo tenga icono (borrar cuenta, borrar objetivo, flechas de año `‹ ›`, cerrar): `aria-label` con su texto de `title` o con `Cerrar`, `Año anterior`, `Año siguiente`, `Borrar` (textos nuevos: `fin_prev_year` y `fin_next_year` ya existen y se usan; añade `close_label`: `Cerrar` y `view_screenshot`).

**c) Pestañas con rol.** `.tab-nav`, `.main-nav` y `.fin-tab-nav` llevan `role="tablist"`; cada `.tab-btn`, `#main-btn-*` y `.fin-tab-btn` lleva `role="tab"` y `aria-selected="true|false"` (el inicial coincide con la clase `active`). Las funciones que cambian la clase `active` (`switchTab`, `switchMainTab` y la de las subpestañas de Finanzas) actualizan también `aria-selected` en el mismo bucle.

**d) Foco visible.** Al final del `<style>` (antes del `@media`):
```css
  button:focus-visible, a:focus-visible, select:focus-visible, textarea:focus-visible,
  input:focus-visible, label.btn:focus-within, [tabindex]:focus-visible {
    outline: 2px solid var(--gold) !important; outline-offset: 2px;
  }
```
(La regla `.upload-zone:focus … outline: none` no se toca: la zona de subida ya muestra el borde dorado.)

### Step 4 — Datos más robustos [AUTHOR]
En el `<script>`, justo antes de `sanitizeCapitalEvents`, añade y usa:
```js
// Una fecha 'YYYY-MM-DD' que existe de verdad (no '2026-13-99', '2026-02-30' ni '2026-02-29').
function isRealDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return d <= days;
}
```
Reescribe `sanitizeCapitalEvents(list)` completa así (usa `isRealDate` en lugar de la expresión regular y repara los identificadores repetidos conservando el primero en orden de entrada):
```js
function sanitizeCapitalEvents(list) {
  const valid = list
    .filter(ev => ev && isRealDate(ev.date)
      && Number.isFinite(Number(ev.capital)) && Number(ev.capital) > 0
      && Number.isFinite(Number(ev.adjustment))
      && ev.id !== null && ev.id !== '' && Number.isFinite(Number(ev.id)))
    .map(ev => ({ id: Number(ev.id), date: ev.date, capital: Number(ev.capital),
                  adjustment: Number(ev.adjustment), rebase: ev.rebase === true }));
  // Dos eventos con el mismo id no se pisan: el primero (en orden de entrada) conserva el suyo,
  // el resto recibe ids nuevos a partir del mayor que existe.
  const seen = new Set();
  let nextId = valid.reduce((m, ev) => Math.max(m, ev.id), 0) + 1;
  valid.forEach(ev => {
    if (seen.has(ev.id)) ev.id = nextId++;
    seen.add(ev.id);
  });
  return valid.sort((a, b) => a.date.localeCompare(b.date) || (a.id - b.id));
}
```
(Los ids de los eventos ya guardados no cambian: solo se renumeran los repetidos. El resto del código de la Fase 1 no cambia.)

### Step 5 — Pruebas y capturas [AUTHOR]
**a) `tests/app/improvements.test.js`** (CommonJS; usa `../capital-history/lib` y `../finance/lib` (`openFinance`); mismo estilo `assert(id, cond, detail)` / `guard()`; `=== N PASS, M FAIL ===` y `process.exit(1)` si hay algún `FAIL`). "Hoy" = 2026-10-08 12:00 (Trading) y 2026-04-15 (Finanzas, como en `finance-dataset.js`). Pantallas a medir: Trading `journal`, `stats`, `calendar` (dataset de la Fase 1, más un trade con captura: `image` = un `data:image/png;base64,…` de 1×1 px, para que haya `.thumb-btn`) y Finanzas `patrimony`, `evolution`, `investments`, `goals` (conjunto inventado + un objetivo, con `switchMainTab('finance')` y la subpestaña por su botón `#fin-btn-*`).
- **AC-UC15-1:** a 390×844, en cada pantalla, `document.documentElement.scrollWidth <= window.innerWidth`; el detalle de cada fallo incluye el selector del elemento más ancho (`[...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth)`, el primero).
- **AC-UC15-2:** a 390 px, todos los `.header button, .header label.btn` tienen `left >= 0` y `right <= 390` y `.header` mide `<= 150` px.
- **AC-UC15-3:** a 390 px, en cada pantalla, todos los `.tab-btn`, `.main-btn` (o `#main-btn-finance`, `#main-btn-trading`) y `.fin-tab-btn` visibles tienen `right <= 390` y `left >= 0`, y se puede hacer clic en cada uno (`page.click` sin error y la pestaña pasa a tener `aria-selected="true"`).
- **AC-UC15-4:** a 390 px, en Rendimiento: las `.stat-card` están una bajo otra (`top` estrictamente creciente), cada una con `width >= 300`, y para cada `.stat-value`, `scrollWidth <= clientWidth`.
- **AC-UC15-5:** a 1280×800: `.header` mide `<= 80` px de alto y todos sus botones tienen el mismo `top` (±2 px); en Rendimiento hay 3 `.stat-group` en una fila (mismo `top` ±2 px) y `.perf-split` tiene 2 columnas (`getComputedStyle(...).gridTemplateColumns.split(' ').length === 2`).
- **AC-UC16-1:** abre cada ventana con su función y comprueba que `page.keyboard.press('Escape')` deja todas sin `open`: `openAddModal()`, `showNotes(id)` de un trade con notas, `configurarCapital()`, `abrirActualizarCapital()`, `openLightbox(id)` del trade con captura, y en Finanzas `openFinanceAccounts()` y `openFinanceGoal()` (usa el nombre real de cada función de apertura). Con dos abiertas a la vez (`addModal` y la imagen ampliada), un Esc cierra solo la imagen y el segundo cierra la ventana.
- **AC-UC16-2:** en cada pantalla (y con las ventanas abiertas), todo `button` con `innerText.trim() === ''` tiene `getAttribute('aria-label')` no vacío; incluye la tabla del Historial con el trade con captura (`.thumb-btn`) y su botón de borrar.
- **AC-UC16-3:** `.tab-nav`, `.main-nav` y `.fin-tab-nav` tienen `role="tablist"`; cada botón de pestaña tiene `role="tab"`; en cada contenedor exactamente un botón tiene `aria-selected="true"` y es el de la clase `active`; tras pulsar otra pestaña, `aria-selected` se mueve.
- **AC-UC16-4:** a 1280 px, `page.keyboard.press('Tab')` hasta 25 veces desde el principio de cada una de las tres pantallas de Trading y de Patrimonio; tras cada pulsación, el elemento activo (si es visible) cumple `parseFloat(getComputedStyle(el).outlineWidth) >= 2` y `outlineStyle !== 'none'`.
- **AC-UC17-1:** con `sanitizeCapitalEvents` en la página: `2026-13-99`, `2026-02-30`, `2026-00-10`, `2026-04-31` y `2026-02-29` se descartan; `2028-02-29`, `2026-12-31`, `2000-02-29` se conservan y `1900-02-29` se descarta; lo mismo sembrando `tradelog_capital_events` con esas fechas (la lista de la pantalla solo tiene las válidas) y con `importData` de una copia de seguridad con esos eventos.
- **AC-UC17-2:** sembrando `tradelog_capital_events` con dos eventos con `id: 5` (fechas distintas, `capital` 6000 y 7000, `adjustment` 660 y 1000): al cargar, `capitalEvents.length === 2`, los ids son distintos, el primero conserva el 5 y el segundo recibe el 6, `currentCapital()` suma los dos ajustes (`inicial + 660 + 1000 + P&L`), y borrar el segundo desde su botón (confirm aceptado) deja solo el primero; y lo mismo con una copia de seguridad importada.
- **NEG7:** (1) los datos de Trading y de Finanzas guardados no cambian por abrir pantallas, pulsar Esc y tabular (`localStorage` idéntico antes y después); (2) un Esc sin ventanas abiertas no hace nada (sin `pageerror`); (3) regresión: `AC-UC06-3` y `AC-UC06-6` (Trading idéntico a `acbd4c9`; Finanzas no escribe claves de Trading) se re-ejecutan con `tests/finance/patrimony.test.js`.
- **VIS6:** capturas a 390 y a 1280 (Step 5b) sin `pageerror`.

**b) `tests/app/screenshots.js`** (no comprueba nada; material de apoyo): a 390×844 y 1280×800, `fullPage: true`, escribe en `tests/app/shots/`: `journal-390.png`, `stats-390.png`, `calendar-390.png`, `fin-patrimony-390.png`, `fin-evolution-390.png`, `fin-investments-390.png`, `fin-goals-390.png`, `journal-1280.png`, `stats-1280.png`.

### Step 6 — Sintaxis y todas las pruebas [EXECUTE]
```bash
cd ~/Documents/VSCODE/tradingjournal
node -e "const fs=require('fs');const c=fs.readFileSync('journal.html','utf8');const m=c.match(/<script>([\s\S]*)<\/script>/);new Function(m[1]);console.log('JS SYNTAX OK')"
node tests/finance/reconcile.mjs --section all
node tests/finance/no-real-data.mjs
for t in tests/capital-history/engine tests/capital-history/dialog tests/capital-history/history tests/app/spanish tests/app/improvements tests/finance/patrimony tests/finance/backup tests/finance/accounts tests/finance/goals tests/finance/link tests/finance/texts; do echo "== $t"; node $t.test.js | tail -1; done
node tests/app/screenshots.js
```
Esperado: `JS SYNTAX OK`, `0 FAIL` en todas, y `improvements.test.js` imprime `PASS` para `AC-UC15-1`..`AC-UC15-5`, `AC-UC16-1`..`AC-UC16-4`, `AC-UC17-1`, `AC-UC17-2`, `NEG7` y `VIS6`.

---

## Verification (Nora)
- [ ] `AC-UC15-1` (executable) — `node tests/app/improvements.test.js` imprime `PASS AC-UC15-1`: sin scroll horizontal de página a 390 px en las 7 pantallas.
- [ ] `AC-UC15-2` (executable) — `PASS AC-UC15-2`: botones de la cabecera dentro de la pantalla y cabecera de 150 px como máximo.
- [ ] `AC-UC15-3` (executable) — `PASS AC-UC15-3`: pestañas principales y subpestañas dentro de la pantalla y pulsables.
- [ ] `AC-UC15-4` (executable) — `PASS AC-UC15-4`: tarjetas de Rendimiento apiladas, de 300 px o más y sin cifras cortadas.
- [ ] `AC-UC15-5` (executable) — `PASS AC-UC15-5`: a 1280 px, cabecera de 80 px como máximo en una sola fila y tres grupos de tarjetas en una fila.
- [ ] `AC-UC16-1` (executable) — `PASS AC-UC16-1`: Esc cierra las 7 ventanas (y la imagen ampliada primero si hay dos).
- [ ] `AC-UC16-2` (executable) — `PASS AC-UC16-2`: ningún botón sin texto carece de `aria-label`.
- [ ] `AC-UC16-3` (executable) — `PASS AC-UC16-3`: `role="tablist"`, `role="tab"` y `aria-selected` correctos y actualizados.
- [ ] `AC-UC16-4` (executable) — `PASS AC-UC16-4`: contorno de 2 px o más en cada elemento al que se llega con Tab.
- [ ] `AC-UC17-1` (executable) — `PASS AC-UC17-1`: fechas imposibles descartadas, reales conservadas, también al cargar y al importar.
- [ ] `AC-UC17-2` (executable) — `PASS AC-UC17-2`: ids repetidos conservados con ids distintos; borrar uno no borra el otro.
- [ ] Cross-tenant: no aplica (app local de un solo usuario, sin servidor ni endpoints).
- [ ] Negative test — `NEG7`: almacenamiento intacto tras abrir/Esc/Tab, Esc sin ventanas no hace nada, y `AC-UC06-3`/`AC-UC06-6` siguen en verde.
- [ ] UX — a 390 px todo se alcanza y se pulsa (`AC-UC15-3`); Esc cierra sin dejar nada a medias (`AC-UC16-1`); el foco se ve siempre (`AC-UC16-4`).
- [ ] Visual — a 390 px la cabecera queda en dos filas ordenadas, sin texto partido (`AC-UC15-2` y capturas `tests/app/shots/*-390.png`); las tarjetas apiladas conservan el estilo (`AC-UC15-4`); a 1280 px la app se ve igual que antes (`AC-UC15-5`).
- [ ] Las iteraciones anteriores siguen intactas: las 11 suites del Step 6 en verde.
