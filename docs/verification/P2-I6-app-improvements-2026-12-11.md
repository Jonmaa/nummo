# Verificación — Fase 2, iteración 6: mejoras de la app actual (11/12/2026)

Resultado: **verificada** (todos los criterios ejecutables en verde). La parte visual de móvil se revisó con capturas; lo único que conviene que mires tú es el calendario en el teléfono (se desplaza dentro de su tarjeta, ver "Revisión humana").

Pruebas: `node tests/app/improvements.test.js` → 13 PASS, 0 FAIL. Suites anteriores sobre el nuevo `journal.html`: motor 15, diálogo 14, historial 11, español 7, patrimonio 23, copia de seguridad 8, cuentas/evolución/inversiones 13, objetivos 8, vinculación 12, textos 1 (todas PASS). En el Mac: `reconcile.mjs --section all`, `no-real-data.mjs` y `git ls-files private` (resultados al final).

| Criterio | Tipo | Resultado | Evidencia |
|---|---|---|---|
| AC-UC15-1 | executable | PASS | a 390 px y también a 360 px, en las 7 pantallas (Historial, Rendimiento, Calendario, Patrimonio, Evolución, Inversiones, Objetivos): `scrollWidth` de la página = ancho de la pantalla; las tablas anchas y el calendario se desplazan dentro de su tarjeta, la página no |
| AC-UC15-2 | executable | PASS | a 390 px la cabecera queda en dos filas (logo y fecha arriba; botones debajo), mide como máximo 150 px y todos sus botones están dentro de la pantalla |
| AC-UC15-3 | executable | PASS | pestañas principales y subpestañas dentro de la pantalla (se reparten en dos filas si hace falta) y cada una se puede pulsar y queda con `aria-selected="true"` |
| AC-UC15-4 | executable | PASS | tarjetas de Rendimiento una bajo otra (6, con `top` creciente), de 356 px de ancho y sin cifras cortadas |
| AC-UC15-5 | executable | PASS | a 1280 px: cabecera de 64 px en una sola fila con todos los botones al mismo `top`, tres grupos de tarjetas en una fila y `.perf-split` a 2 columnas |
| AC-UC16-1 | executable | PASS | Esc cierra las 7 ventanas (nuevo trade, notas, capital inicial, actualizar capital, imagen ampliada, cuentas y objetivo nuevo/editar); con la imagen ampliada sobre una ventana, el primer Esc cierra la imagen y el segundo la ventana; con dos ventanas a la vez cierra la de arriba (la última del documento) |
| AC-UC16-2 | executable | PASS | ningún botón visible sin texto carece de `aria-label`: ocultar balance, optimizar imágenes, miniaturas de captura, borrar trade, borrar cambio de capital, borrar cuenta, borrar y editar objetivo, flechas de mes y de año y las ✕ de cerrar, también con las ventanas abiertas |
| AC-UC16-3 | executable | PASS | `role="tablist"` en los tres grupos de pestañas, `role="tab"` en cada botón y exactamente un `aria-selected="true"`, el mismo que tiene la clase `active`; se mueve al pulsar otra pestaña y también al cargar con Finanzas guardada como pestaña principal |
| AC-UC16-4 | executable | PASS | con Tab (25 pulsaciones en Historial, Rendimiento, Calendario y Patrimonio) todo elemento que recibe el foco tiene un contorno de 2 px o más y ninguno es invisible |
| AC-UC17-1 | executable | PASS | `2026-13-99`, `2026-02-30`, `2026-00-10`, `2026-04-31`, `2026-02-29`, `1900-02-29` y formatos raros se descartan; `2028-02-29`, `2026-12-31` y `2000-02-29` se conservan, al llamar a la función, al cargar el almacenamiento y al importar una copia de seguridad |
| AC-UC17-2 | executable | PASS | dos cambios con `id: 5`: se conservan los dos, el primero con el 5 y el segundo con el 6; el capital actual suma los dos ajustes (5000 + 660 + 1000 + 340) y borrar el segundo desde su botón deja solo el primero, tanto con el almacenamiento como importando una copia |
| NEG7 | negative | PASS | abrir pantallas, tabular y pulsar Esc (también sin ventanas abiertas) no escribe nada en el almacenamiento ni da errores de página; la foto de Trading sigue idéntica a `acbd4c9` |
| VIS6 | executable | PASS | las 7 pantallas a 390 px y las de Trading a 1280 px se abren sin errores de la página; además, ninguna etiqueta del eje X de los gráficos de Finanzas se corta por el borde del lienzo (a 390 y a 1280 px) |
| Regresión | executable | PASS | las 11 suites en verde; `AC-UC06-8` de `patrimony.test.js` se ajustó para ignorar los atributos `aria-selected` que ahora añade `switchTab` (la lógica de `switchTab` sigue siendo la de `acbd4c9`); `JS SYNTAX OK`, `CALC BLOCK PURE`; 213 textos en español (83 de la fase; uno más que antes: `view_screenshot`) |

Mutantes de `improvements.test.js` (32 roturas intencionadas, 31 detectadas y 1 equivalente): Esc sin tratar primero la imagen ampliada, Esc que cierra la primera ventana en vez de la de arriba y Esc que no hace nada; sin `aria-label` en ocultar balance, en la miniatura de captura (las dos ramas: captura guardada en el navegador y captura en la propia fila), en borrar trade, en borrar cambio de capital y en borrar objetivo; sin `role="tablist"` en Finanzas y sin actualizar `aria-selected` en las pestañas de Trading, las principales y las de Finanzas; sin contorno de foco y sin ocultar las ventanas cerradas; año bisiesto mal calculado y días hasta 31 en cualquier mes; ids repetidos sin reparar y reparados quitándole el suyo al primero; sin la regla de pantalla pequeña, cuadrículas de Rendimiento sin `minmax(0, 1fr)` (solo se nota a 360 px), calendario sin desplazamiento, tarjetas en dos columnas, cabecera sin igualar la altura de los botones, `.perf-split` a una columna en escritorio, pestañas sin saltar de fila, cabecera que no baja los botones, reparto de inversiones y objetivos sin adaptar y etiqueta del gráfico sin acotar. Tres sobrevivieron al principio y se endurecieron los tests: la miniatura (el test usaba la rama de captura ya migrada al navegador y el mutante tocaba la otra), las cuadrículas `1fr` (ahora AC-UC15-1 también mide a 360 px) y la etiqueta del gráfico (se añadió la comprobación a VIS6). El equivalente: aceptar mes 13 en adelante, porque la tabla de días del mes ya rechaza esos meses por no tener valor.

## Desviaciones respecto al spec

- **Cabecera en móvil:** además de `display: contents` en `.header-meta`, un pseudo-elemento fuerza el salto de fila (los botones llevan `order: 3` y el salto `order: 2`); con el `order: 2` del spec, el primer botón se colaba en la fila del logo.
- **Calendario en móvil:** no cabe un mes de 7 días más la columna semanal con importes legibles en 390 px, así que la cuadrícula se desplaza lateralmente dentro de su tarjeta (columnas de 54 px y 72 px, sin el texto "Trades: n", fuente de 10 px). La página no se desplaza. Es la decisión que el spec permitía ("las tablas anchas se desplazan dentro de su tarjeta") y es lo que más conviene que mires.
- **Reglas extra en `@media`:** tarjetas de Finanzas, reparto de inversiones (la barra pasa a su propia fila), objetivos, cuentas y gráficos a una columna; `.panel-card` y `.container` con menos margen (el spec dejaba ajustar "lo que aún se salga").
- **Ventanas cerradas fuera de la tabulación:** `.modal-overlay` y `.lightbox` sin la clase `open` llevan `visibility: hidden`. Antes, con Tab se llegaba a campos invisibles de las ventanas cerradas (se vio al probar AC-UC16-4).
- **Foco visible también en `div`:** las zonas con desplazamiento (tablas, calendario) reciben el foco con Tab en Chrome y también llevan el contorno.
- **Esc en un único sitio:** se quitaron los manejadores de Esc que tenían por separado las ventanas de cuentas y de objetivos (el de Enter del objetivo se mantiene), para que un Esc cierre solo una ventana.
- **Cabecera de escritorio:** `.header-meta` pasa a `align-items: stretch` para que todos los botones tengan la misma altura (antes había hasta 3 px de diferencia entre sus bordes superiores); el resto del escritorio no cambia.
- **Textos:** no se añadió `close_label`: las ✕ llevan `aria-label="Cerrar"` fijo (la app es solo en español) y la imagen ampliada usa el texto que ya tenía; sí se añadió `view_screenshot`. También se pusieron etiquetas a las flechas del calendario, a las ✕ de cerrar y al botón de editar objetivo.
- **Tests:** AC-UC15-1 mide además a 360 px; AC-UC16-2 cuenta solo los botones que se ven (el botón "Empezar mes" oculto no tiene texto hasta que se muestra); AC-UC06-8 ignora los `aria-selected` (ver arriba).
- **Gráficos de Finanzas:** la última etiqueta del eje X se cortaba por el borde del lienzo (en móvil se leía "Mar 2…"); ahora se desplaza lo justo hacia dentro. No es una función nueva: es un fallo visto en las capturas y corregido con su comprobación en VIS6.

## Revisión humana

No hay un criterio humano numerado en esta iteración; las comprobaciones visuales del spec se revisaron con las capturas `tests/app/shots/*-390.png` y `*-1280.png`: a 390 px la cabecera queda en dos filas ordenadas sin texto partido, las tarjetas apiladas conservan su estilo y a 1280 px la app se ve igual que antes. Conviene que mires en tu teléfono el calendario (`calendar-390.png`): se ven seis columnas y el resto se alcanza deslizando dentro de la tarjeta.

## Datos reales

Esta iteración no usa ni escribe ningún dato real: los tests y las capturas usan operaciones, cuentas e importes inventados.

## Comprobaciones en el Mac

`JS SYNTAX OK`; `node tests/finance/reconcile.mjs --section all` → 256 PASS, 0 FAIL (sin imprimir importes); `node tests/finance/no-real-data.mjs` → `NO REAL DATA OK` (396 formatos, 37 ficheros); `git ls-files private` → 0 ficheros.
