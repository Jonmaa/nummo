# Fase 1 — Historial de capital

## Por qué existe esta fase
Hoy la app guarda **un único número de capital** (`initialCapital`, en `localStorage` bajo
`tradelog_initial_cap`) y todo se calcula a partir de él, también hacia atrás:

| Cifra | Cómo depende hoy del capital |
|---|---|
| Curva de equidad y "Capital Actual" | `refreshApp()` recorre todos los trades desde `initialCapital` (`runningCap` / `finalCap`) |
| 1R | `oneRValue()` = `initialCapital * 0.01`, aplicado a **todos** los trades en el calendario R, Rendimiento R y la curva R |
| % del mes, % del año, tabla mensual | `pnl / initialCapital` con el capital de hoy |

Cambiar el capital reescribe el pasado: los $ por trade no cambian, pero sí la curva, los R y los %.
Tampoco existe un "capital actual" editable. El usuario necesita reflejar cambios reales (cambio de
moneda, crecimiento) y re-basar su 1R cuando él decida, sin perder el historial.

## Destino de la fase (un solo dueño)
- **Artefacto:** la app, `journal.html`.
- **Ruta canónica:** `~/Documents/VSCODE/tradingjournal/journal.html` (repo `Jonmaa/trading-journal`, rama `master`, línea base `8f58390`).
- No hay paquetes consumidos. Los tests nuevos viven en `tests/capital-history/`.

## Decisiones de diseño
Decisiones del usuario (confirmadas en la entrevista): el ajuste de capital es **aparte, no es beneficio**;
el 1R es **siempre exactamente el 1 %** del capital indicado (sin campo editable); la fecha del cambio es
**siempre hoy**.

```
Almacenamiento (aditivo; tradelog_initial_cap y tradelog_trades no se tocan)
  tradelog_capital_events = [ { id, date:'YYYY-MM-DD', capital, adjustment, rebase } ]

Reglas (por fecha de cierre efectiva = effectiveDate(trade))
  base(D)      = capital del último evento con rebase=true y date <= D; si no hay, initialCapital
  1R(D)        = 0,01 x base(D)
  % de trade   = pnl / base(fecha del trade)        R de trade = pnl / 1R(fecha del trade)
  capital(D)   = initialCapital + suma(adjustment con date <= D) + suma(P&L cerrados con fecha <= D)
  adjustment   = capital indicado - capital(hoy) en el momento de guardar   (importe fijo)

  trades ──► effectiveDate ──► base(D) / 1R(D) ──► calendario, % mensual/anual, R, curvas
  eventos ─► capital(D) ────► curva ($) y "Capital Actual"      (nunca entran en R, % ni calendario)
```

Notas de diseño:
- Un evento se aplica desde el **inicio** de su fecha para base y 1R; para el saldo, **después** de los trades cerrados ese mismo día.
- Dos eventos el mismo día: los ajustes se suman; gana la base del último con `rebase=true` (orden por `id`).
- La curva "Todo" conserva siempre el orden actual de los trades (así todo lo anterior al evento queda idéntico); con eventos, el escalón del ajuste se coloca justo después del último trade cuya fecha de cierre efectiva es anterior o igual a la del evento.
- Los % y R se calculan agrupando por base vigente (suma de `pnl/base` por grupo), de forma que sin eventos el cálculo coincide exactamente con el actual.
- Las curvas en R se construyen con la suma de R por trade, no convirtiendo la curva en $.
- Los eventos se pueden **borrar**, no editar.
- La fecha es la local (`toDateStr(new Date())`), nunca `toISOString()` (bug ya corregido en `47ba12c`).

## Plan de iteraciones

| Iter | Nombre | Demuestra | Criterios |
|---|---|---|---|
| 1 | Motor de capital por fecha | Las cifras son idénticas sin eventos y con eventos sembrados en el almacenamiento; sin interfaz nueva | `AC-UC01-6`, `AC-UC02-3`, `AC-UC02-4`, `AC-UC02-5`, `AC-UC02-8`, `AC-UC03-1`..`AC-UC03-6`, `AC-UC05-1`, `AC-UC05-2`, `AC-UC05-5` |
| 2 | Diálogo "Actualizar capital" | El usuario puede indicar su capital real y recalcular el 1R desde hoy | `AC-UC01-1`..`AC-UC01-5`, `AC-UC01-7`..`AC-UC01-10`, `AC-UC02-1`, `AC-UC02-2`, `AC-UC02-6`, `AC-UC02-7`, `AC-UC05-6` |
| 3 | Historial, borrado y backup | Se ven y se deshacen los cambios; export/import y vuelta atrás seguros; textos ES/EN | `AC-UC04-1`..`AC-UC04-7`, `AC-UC05-3`, `AC-UC05-4`, `AC-UC05-7` |

Total: 38 criterios, cada uno en exactamente una iteración.

## Archivos nuevos y cambiados
- `journal.html` (cambia): motor de eventos y funciones por fecha, consumidores (`refreshApp`, `updateStats`, `renderCalendar`, `computeCalendarMonthTotal`, `renderChart` y sus constructores de series), modal nuevo, lista, export/import, i18n ES/EN, CSS.
- `tests/capital-history/lib.js` (incluye `snapshot()`), `engine.test.js`, `dialog.test.js`, `history.test.js`, `screenshots.js`, `texts-dump.js` (nuevos).
- `tests/capital-history/fixtures/` (datos fijos del conjunto de prueba, nuevos).
- `docs/REQUIREMENTS.md`, `docs/PHASEX.md`, `docs/specs/P1-I1..I3-*.md` (nuevos).

## Registro de restricciones

| ID | Restricción | Dueño | Criterios |
|---|---|---|---|
| CR-01 | El capital actual es siempre capital inicial + ajustes + P&L cerrados, exacto al céntimo | Pilar | `AC-UC03-3` |
| CR-02 | Un ajuste nunca entra en P&L, calendario, R ni % | Pilar | `AC-UC01-6`, `AC-UC03-4` |
| CR-03 | Todo se calcula desde los números guardados, no desde los redondeados que se ven | Pilar | `AC-UC03-3`, `AC-UC01-3` |
| CR-04 | El ajuste es un importe fijo: no se recalcula si se edita un trade antiguo | Pilar | `AC-UC03-6` |
| CR-05 | Pruebas "foto" antes/después con igualdad exacta de las cifras anteriores a la fecha del cambio | Sigrid | `AC-UC03-1`, `AC-UC05-1` |
| CR-06 | Guardar o borrar un evento no modifica ningún trade | Sigrid | `AC-UC04-7` |
| CR-07 | La fecha del evento es siempre hoy y es la fecha local, no UTC | Sigrid | `AC-UC01-7`, `AC-UC01-10` |
| CR-08 | Almacenamiento aditivo y reversible a la versión anterior | Sigrid | `AC-UC05-2`, `AC-UC05-4` |

## Comprobaciones de UX y visuales por iteración

**Iteración 2 — UX**
- [ ] La tarjeta "Capital Actual" abre el diálogo con el capital calculado.
- [ ] La línea de ajuste cambia al escribir.
- [ ] La casilla de 1R está desmarcada al abrir.
- [ ] Guardar está desactivado cuando no hay nada que registrar.
- [ ] Enter guarda y Escape cierra.
- [ ] El modal de capital inicial muestra el aviso.

**Iteración 2 — Visual**
- [ ] La tarjeta "Capital Actual" muestra cursor de mano y fondo al pasar el ratón, como la inicial.
- [ ] El ajuste positivo es verde y el negativo rojo.
- [ ] Guardar desactivado tiene opacidad 0,4.
- [ ] El diálogo no desborda a 390 px de ancho.

**Iteración 3 — UX**
- [ ] Lista vacía con mensaje.
- [ ] Borrar pide confirmación.
- [ ] Cancelar no cambia nada.

**Iteración 3 — Visual**
- [ ] Los importes de la lista salen enmascarados con "ocultar balance".

## Supuestos (a confirmar)
1. La casilla de recalcular 1R viene desmarcada por defecto.
2. El cambio cuenta desde el inicio de su fecha para base y 1R.
3. Un evento se sitúa después de los trades cerrados ese mismo día en el saldo.
4. Los eventos solo se borran, no se editan.
5. La lista muestra "capital indicado" y "ajuste", no un antes/después derivado.

## Reviewed by

| Persona | Por qué corrió | Resultado |
|---|---|---|
| Lucía | floor: siempre | 5 casos de uso, UC-01 a UC-05 |
| Vera | floor: flujo nuevo de usuario | comprobaciones de UX de las iteraciones 2 y 3 |
| Clara | floor: superficie visual nueva | comprobaciones visuales de las iteraciones 2 y 3 |
| Pilar | floor: cifras en las que se apoya el usuario | CR-01 a CR-04 |
| Sigrid | added: el historial podría mostrarse mal sin aviso | CR-05 a CR-08 |
| Nora | floor: siempre | 38 criterios (33 executable, 3 inspection, 2 human) |
| re-review: Pilar, Sigrid | Nora añadió `AC-UC03-6`, `AC-UC04-7` y `AC-UC01-10` para dar criterio propio a CR-04, CR-06 y CR-07 | confirman que los criterios nuevos hacen cumplir sus restricciones; ninguna restricción nueva |
