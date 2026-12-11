# Verificación — Fase 2, iteración 1: pestañas principales y Finanzas > Patrimonio (11/12/2026)

Resultado: **verificada** (todos los criterios ejecutables e inspección en verde; queda 1 criterio humano, `AC-UC07-13`).

Pruebas: `node tests/finance/patrimony.test.js` → 23 PASS, 0 FAIL. Suites anteriores sin cambios: motor 15 PASS, diálogo 14 PASS, historial 11 PASS, español 7 PASS. Sintaxis del JS: `JS SYNTAX OK`; bloque de cálculo: `CALC BLOCK PURE`.

| Criterio | Tipo | Resultado | Evidencia |
|---|---|---|---|
| AC-UC06-1 | executable | PASS | dos pestañas principales "Finanzas" y "Trading"; cada una muestra solo su área y solo ella queda `.active` |
| AC-UC06-2 | executable | PASS | sin preferencia abre Trading > Historial; la elección se guarda en `tradelog_main_tab` y se restaura al recargar; un valor desconocido abre Trading |
| AC-UC06-3 | executable | PASS | fotos de Trading idénticas a `acbd4c9` sin eventos, con eventos y con `tradelog_finance` sembrado; cero `pageerror` |
| AC-UC06-4 | executable | PASS | ocultar balance, Exportar e Importar visibles en las dos áreas; los controles de Trading solo en Trading; Exportar descarga un JSON |
| AC-UC06-5 | executable | PASS | Finanzas abre en Patrimonio; las subpestañas de un área no cambian las del otro |
| AC-UC06-6 | executable | PASS | tras editar, importe no válido, borrar, "Empezar abril", cambio de año y ocultar/mostrar, las claves `tradelog_trades`, `tradelog_initial_cap` y `tradelog_capital_events` quedan idénticas byte a byte |
| AC-UC06-8 | inspection | PASS | `switchTab` idéntico al de `acbd4c9`; sin `.tab-btn`/`.tab-content` dentro de `#area-finance`; el código de Finanzas no nombra claves ni guardados de Trading |
| AC-UC07-1 | executable | PASS | 13 columnas (Cuenta, Ene…Dic), 15 filas en el orden de grupos y cuentas, año 2026 con "siguiente" desactivado y "anterior" que llega a 2025 y se desactiva |
| AC-UC07-2 | executable | PASS | los 5 formatos válidos guardan 1234,56 con Enter y con blur; Escape cancela; vacío borra; `parseMoneyInput` con 5 entradas extra |
| AC-UC07-3 | executable | PASS | los 6 importes no válidos no se guardan; el campo queda en rojo con el mensaje; se conserva 900 y `tradelog_finance` no cambia |
| AC-UC07-4 | executable | PASS | totales de enero y marzo exactos; 0,10 + 0,20 = 0,30 |
| AC-UC07-5 | executable | PASS | meses sin datos con "—"; cuenta vacía en mes con datos cuenta como 0 |
| AC-UC07-6 | executable | PASS | +2,77 %, −14,05 %, −10,00 % (contra el total de dic-2025), "—" sin mes anterior o con anterior 0; sin `NaN`, `Infinity`, `#DIV` ni −100 |
| AC-UC07-7 | executable | PASS | tarjetas de marzo 2026; "—" y mensaje de vacío sin datos |
| AC-UC07-8 | executable | PASS | meses futuros no editables y sin `onclick`; con el reloj a las 00:30 del 1 de mayo en Madrid, mayo ya es editable (fecha local) |
| AC-UC07-9 | executable | PASS | "Empezar abril" copia marzo (sin la cuenta vacía) y desaparece; no aparece con el mes actual con datos, sin datos ni con último mes solo con total |
| AC-UC07-10 | executable | PASS | con el almacenamiento bloqueado: un solo aviso, el valor no cambia ni en memoria ni en pantalla |
| AC-UC07-11 | executable | PASS | 32 importes como `***`, % visibles, celdas no editables mientras dura el modo; al desactivar vuelven |
| AC-UC07-12 | executable | PASS | `9.876,50 €`, `-150,00 €`, `1.000.000,50 €`, `0,00 €` |
| AC-UC07-13 | human | PENDIENTE | capturas en `tests/finance/shots/patrimony-es-1280.png`, `patrimony-hidden-1280.png` y `trading-stats-1280.png` (la captura en inglés ya no existe: la app es solo en español) |
| NEG1 | negative | PASS | un solo guardado por edición (Enter + blur); totales/patrimonio/incremento no se editan; cargar no escribe; `tradelog_finance` corrupto arranca sin `pageerror`, con mensaje de vacío y un `console.error` |
| VIS1 | visual | PASS | colores, tipografía, alineación, negritas, columna de cuentas fija y cabecera del mes actual en dorado según el Step 5 |

## Cambio respecto al spec (mejora hecha al construir)

Probando en navegador se vio que, con una celda en edición, pulsar otra celda guardaba la primera pero **se perdía la pulsación** (al repintar la tabla el navegador descartaba el clic en curso). Las celdas editables abren ahora el campo con `onmousedown` (`finCellMouseDown`) en lugar de `onclick`, y si hay otra celda en edición se guarda antes; si su importe no es válido, esa celda sigue abierta y no se cambia de celda. Pruebas añadidas: `UX-EXTRA-cambiar-de-celda` y `UX-EXTRA-importe-no-valido-bloquea-cambio` (PASS). El spec queda actualizado.

## Mutantes (7 de 7 detectados)

Mes actual con fecha UTC (AC-UC07-8), suma en coma flotante sin céntimos (AC-UC07-4), quitar la vuelta atrás al fallar el guardado (AC-UC07-10), dividir por un patrimonio anterior 0 (AC-UC07-6), permitir editar con el balance oculto (AC-UC07-11), escribir una clave de Trading desde Finanzas (AC-UC06-8) y no marcar la edición como terminada tras guardar (NEG1 y AC-UC07-10 detectan el doble guardado).

## Datos

Todos los importes de las pruebas y de las capturas son inventados (`tests/finance/fixtures/finance-dataset.js`). Ningún dato real de Finanzas del usuario entra en el repositorio.
