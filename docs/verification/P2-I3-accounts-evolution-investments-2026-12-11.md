# Verificación — Fase 2, iteración 3: cuentas, evolución e inversiones (11/12/2026)

Resultado: **verificada** (todos los criterios ejecutables en verde; las dos comprobaciones visuales quedan para que las mire una persona, ver el final).

Pruebas: `node tests/finance/accounts.test.js` → 13 PASS, 0 FAIL. Suites anteriores sin cambios: motor 15, diálogo 14, historial 11, español 7, patrimonio 23, copia de seguridad 8 (todas PASS). En el Mac: `node tests/finance/reconcile.mjs --section all` y `node tests/finance/no-real-data.mjs` (ver "Datos reales").

| Criterio | Tipo | Resultado | Evidencia |
|---|---|---|---|
| AC-UC08-1 | executable | PASS | la cuenta nueva ("Bróker nuevo", Inversiones) existe con id `^[A-Za-z0-9_-]{1,40}$`, es la última fila de Inversiones (tras Cripto), sus 12 celdas muestran `—` y `tradelog_finance` la contiene |
| AC-UC08-2 | executable | PASS | renombrar "Cripto" conserva los valores de `crypto`; mover "Efectivo" a Inversiones conserva sus valores y recalcula Total Liquidez (`1.500,30 €`), Total Inversiones (`8.000,00 €`) sin cambiar el patrimonio (`9.000,30 €`) |
| AC-UC08-3 | executable | PASS | nombre vacío, de espacios o de 41 caracteres (asignado por script, el campo recorta a 40) → mensaje de nombre no válido; "banco uno" repetido y renombrar a "CRIPTO" → mensaje de nombre repetido (sin distinguir mayúsculas) y el campo vuelve al nombre guardado; `tradelog_finance` idéntico byte a byte |
| AC-UC08-4 | executable | PASS | el `confirm` es exactamente el texto con nombre y número de valores (3); Cancelar no cambia nada; Aceptar quita la cuenta y sus valores y Total Inversiones de enero pasa a `3.800,00 €` |
| AC-UC08-5 | executable | PASS | un nombre con `"><img src=x onerror=alert(1)>` se ve literal en la fila de Patrimonio, el campo del gestor, la fila de Inversiones y el `confirm`; no hay ningún `img` en `#area-finance` ni en el gestor y no se lanza ningún `alert` |
| AC-UC09-1 | executable | PASS | el canvas dibuja 5 puntos (nov-25 … mar-26) de izquierda a derecha con sus etiquetas; quitando febrero, 4 puntos y sin etiqueta de febrero; ningún punto con valor 0 |
| AC-UC09-2 | executable | PASS | primero 2026 y luego 2025; `-2.050,00 € (-20,50%) respecto a diciembre 2025` y `+1.000,00 € (+11,11%) respecto a noviembre 2025`; filas de mes con patrimonio e incrementos esperados; noviembre 2025 con `—` en los dos incrementos |
| AC-UC09-3 | executable | PASS | `reconcile.mjs --section evolution` en el Mac, 0 FAIL (ver "Datos reales") |
| AC-UC09-4 | executable | PASS | con el balance oculto, importes de la tabla, de las filas de año y etiquetas del eje Y = `***`; los % siguen visibles |
| AC-UC10-1 | executable | PASS | selector `Marzo 2026`, `Febrero 2026`, `Enero 2026` empezando en marzo; filas ordenadas de mayor a menor con importe y %, barra con ancho = %, fila de total `100,00%`; febrero suma 100 ±0,01 |
| AC-UC10-2 | executable | PASS | `reconcile.mjs --section investments` en el Mac, 0 FAIL, y los importes de noviembre coinciden con la pestaña INVERSIONES de la hoja (8 comprobaciones) |
| AC-UC10-3 | executable | PASS | mes con total 0 o sin cuentas de Inversiones → mensaje de vacío, sin filas ni barras y sin `NaN`/`Infinity`; la función pura devuelve `null` en los % cuando el total es 0; con ninguna cuenta de Inversiones el selector se oculta |
| AC-UC10-4 | executable | PASS | con el balance oculto, importes y total `***`, % visibles |
| NEG3 | negative | PASS | grupo no válido (`setFinanceAccountGroup('bank', 'otros')`) no cambia nada; Escape cierra el gestor; añadir, renombrar, cambiar de grupo y borrar cuentas no toca ninguna clave de Trading; la foto de Trading sigue idéntica a `acbd4c9` |
| VIS3 | executable | PASS | barra de 8 px sobre `rgb(38, 38, 38)` con relleno dorado `rgb(201, 162, 75)`; cifras en IBM Plex Mono alineadas a la derecha; incrementos verde `rgb(87, 185, 138)` y rojo `rgb(199, 84, 80)` |
| Regresión | executable | PASS | motor, diálogo, historial, español, patrimonio y copia de seguridad en verde sobre el nuevo `journal.html`; `JS SYNTAX OK`, `CALC BLOCK PURE`; la app tiene ahora 179 textos en español (51 de Finanzas) |

Mutantes (11 de 11 detectados): año con la base equivocada (AC-UC09-2), reparto sin ordenar (AC-UC10-1), borrar sin confirmar (AC-UC08-4), nombre sin escapar en el campo del gestor (AC-UC08-5), nombre repetido sensible a mayúsculas (AC-UC08-3), importe sin ocultar en Evolución (AC-UC09-4), grupo no válido aceptado (NEG3), serie en orden inverso (AC-UC09-1), % sin protección con total 0 (AC-UC10-3, tras reforzar el test con la función pura), % redondeado a décimas (AC-UC10-1) y años en orden ascendente (AC-UC09-2). Dos de ellos sobrevivieron al principio (nombre sin escapar solo con `<img>` sin comillas, y la protección de total 0 que la interfaz tapa antes); se reforzaron los tests con un nombre que rompe el atributo y con una llamada directa a la función pura, y ahora los detectan.

## Datos reales

- En el Mac, con los ficheros ya guardados (hash de `journal.html` igual al de la copia verificada): `reconcile.mjs --section all` → 246 PASS, 0 FAIL (patrimonio 60, evolución 21, inversiones 165); `no-real-data.mjs` → `NO REAL DATA OK`; `git ls-files private` → 0 y nada de `private/` en `git status`. Ningún script imprime importes. En esta iteración `journal.html` suma 318 líneas y cambia 1 (el texto de "sin cuentas").
- `private/finanzas-expected.json` ganó las claves `evolution` (patrimonio de 14 meses y variación de 2025 y 2026, calculadas a mano en céntimos) e `investments` (11 meses: total de la hoja, importe y % por cuenta). La suma de cuentas coincide con TOTAL INVERSIONES en los 11 meses.
- Esta vez el conector devolvió toda la hoja, así que se pudo contrastar el patrimonio esperado con la fila PATRIMONIO TOTAL: los 11 meses coinciden. Un mes (enero) difiere por céntimos entre las pestañas PATRIMONIO TOTAL y EVOLUCION TOTAL; se usa PATRIMONIO TOTAL (la suma de las cuentas) y queda anotado en `corrections`, dentro de `private/`.
- La hoja tiene una cuenta de deuda "Coche" con todos los meses a cero que no se importó; se puede crear desde "Gestionar cuentas".
