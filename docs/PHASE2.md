# Fase 2 — Finanzas y Trading

## Por qué existe esta fase
El usuario lleva su patrimonio personal en una hoja de cálculo aparte (saldos mensuales por cuenta,
totales, % de liquidez, incremento, evolución, reparto de inversiones y objetivos) y su trading en esta
app. Quiere las dos cosas en la misma app, con dos pestañas principales, **Finanzas** y **Trading**, sin
que Trading cambie en nada. La línea de su bróker en la hoja es el mismo dinero que el capital de
Trading, así que esa cuenta debe calcularse sola desde Trading, convertida de $ a € con el tipo del día.

La hoja tiene dos fallos que la app corrige: el incremento de enero sale `#DIV/0!` (no mira diciembre del
año anterior) y un mes todavía vacío sale −100 %.

## Destino de la fase (un solo dueño)
- **Artefacto:** la app, `journal.html`.
- **Ruta canónica:** `~/Documents/VSCODE/tradingjournal/journal.html` (repo `Jonmaa/trading-journal`, rama `master`, línea base `acbd4c9`).
- No hay paquetes consumidos. Los tests nuevos viven en `tests/finance/`; los datos reales del usuario, en `private/` (ignorado por git).

## Decisiones del usuario (entrevista del 11/12/2026)
1. Sus datos actuales se traen con un **fichero de importación** generado una vez a partir de su hoja; a partir de ahí los meses nuevos se anotan en la app.
2. La cuenta de su bróker en Finanzas **es** el saldo de Trading: valor = capital actual de Trading ($) × tipo USD→EUR **del día**, recalculado cada vez que cambia el capital de Trading.
3. Alcance: Patrimonio y evolución, Objetivos, Inversiones y Evolución total. Fuera: movimientos con IRPF y referidos/promociones.
4. Revisión de los requisitos de una sola vez (aprobada el 11/12/2026).
5. **La app queda solo en español** (11/12/2026): se quita el selector de idioma y todo el inglés (iteración 0, UC-14). Los specs de las iteraciones 1 a 5 se leen con el "Ajuste de idioma" de su cabecera.
6. **Mejorar lo que se pueda de la app actual** (11/12/2026, carta blanca; se construye de forma continua sin pausas): se decide con la app a la vista y queda en la iteración 6 (UC-15 móvil, UC-16 teclado y accesibilidad, UC-17 datos robustos). Lo que se descarta a propósito se anota en "Supuestos".

## Decisiones de diseño

```
Almacenamiento (aditivo: ninguna clave de Trading cambia de forma ni de nombre)
  tradelog_finance  = { version: 1,
                        accounts:      [ { id, name, group: 'liquidity'|'investments'|'debt', linked } ],
                        months:        { 'YYYY-MM': { <accountId>: importe € } },
                        historyTotals: { 'YYYY-MM': patrimonio € }        // meses sin desglose (historia previa)
                        goals:         [ { id, name, year, target } ],
                        fx:            { rate, date, fetchedOn, source: 'ecb'|'manual' } | null }
  tradelog_main_tab = 'finance' | 'trading'                                // preferencia de pantalla

Cálculo (bloque puro FINANCE-CALC, sin DOM: lo usa la app y tests/finance/reconcile.mjs en el Mac)
  total(grupo, mes)  = Σ céntimos de las cuentas del grupo con valor ese mes
  patrimonio(mes)    = liquidez + inversiones − deuda           si el mes tiene desglose
                     = historyTotals[mes]                         si solo tiene total
                     = sin datos                                  si no tiene nada
  incremento(mes)    = (P(mes) − P(mes anterior)) / P(mes anterior)   "—" si falta uno o P(anterior)=0
  % liquidez(mes)    = liquidez / patrimonio                      "—" si patrimonio ≤ 0
  reparto(mes)       = valor de cada inversión / total inversiones
  progreso(objetivo) = P(último mes con datos) / objetivo

Trading ──(solo lectura: currentCapital() en $)──► cuenta vinculada (mes en curso) ◄── tipo USD→EUR del día
                                                                                       (api.frankfurter.dev, BCE)
Finanzas nunca escribe claves de Trading. Trading no sabe que Finanzas existe.

Pantalla
  [ 💼 Finanzas | 📈 Trading ]           ← pestañas principales (encima de las subpestañas)
   Finanzas: Patrimonio · Evolución · Inversiones · Objetivos
   Trading:  Historial · Rendimiento · Calendario (sin cambios)
   Cabecera común: ocultar balance, idioma, exportar, importar, optimizar imágenes
```

Notas de diseño:
- **Un solo bloque de cálculo puro** (`// ═══ FINANCE-CALC-START` … `// ═══ FINANCE-CALC-END`): funciones que reciben los datos como argumento y no tocan el DOM ni variables globales. Así el Mac puede comprobar las cifras reales con Node sin navegador y sin sacar los datos de allí.
- **Importes en céntimos enteros** para sumar; se guardan con 2 decimales tal y como se escriben.
- **Lector de importes estricto** solo para Finanzas (`parseMoneyInput`): acepta separadores de miles coherentes y 1–2 decimales; rechaza lo ambiguo. El lector de Trading no se toca en esta fase.
- **Formato €** propio (`fmtEur`), con separador de miles siempre y el mismo resultado en todos los navegadores: "9.876,50 €". Los % usan el estilo de Trading: "+12,16%".
- **Meses con desglose mandan**: si un mes tiene valores por cuenta, su patrimonio es la suma; `historyTotals` solo cuenta para meses sin desglose (la historia anterior al desglose).
- **Sin datos ≠ 0**: un mes sin nada no cuenta; dentro de un mes con datos, una cuenta vacía vale 0.
- **Meses futuros** (posteriores al mes local actual) no se pueden editar.
- **Backup por secciones**: Trading = `trades` + `initialCapital` + `capitalEvents` (como en la Fase 1); Finanzas = `finance`. Una importación sustituye solo las secciones que trae.
- **Vinculación con Trading**: solo una cuenta de Inversiones; el valor del **mes en curso** se recalcula al final de cada `refreshApp()` (que ya se ejecuta al abrir la app y tras cualquier cambio de Trading) si cambia; los meses anteriores quedan congelados. El tipo se pide a `https://api.frankfurter.dev/v2/rate/usd/eur` (BCE, sin clave): como mucho una vez al día tras un éxito, con 8 s de límite, sin credenciales ni referrer, y como mucho un reintento cada 10 minutos tras un fallo. Si falla: último tipo conocido (avisando de su fecha) o tipo manual.
- **Sin cuenta vinculada no hay ninguna petición de red** nueva.
- **Ocultar balance** enmascara todos los importes de Finanzas (incluidos ejes de gráficos y la vinculación) y deja visibles los % y el tipo de cambio, igual que en Trading.
- **Pestaña principal por defecto**: Trading (como hoy); después se recuerda la última.
- Los gráficos de Finanzas se dibujan en canvas con el mismo estilo que la curva de equidad (sin librerías).

## Plan de iteraciones

| Iter | Nombre | Demuestra | Criterios |
|---|---|---|---|
| 0 | App solo en español | Sin selector ni inglés; ninguna cifra ni fecha cambia; la Fase 1 sigue idéntica | `AC-UC14-1`..`AC-UC14-6` (y se re-ejecutan `AC-UC05-7`, `AC-UC04-6` reformulados) |
| 1 | Pestañas principales y Patrimonio | Dos áreas; el usuario anota sus saldos y ve totales, patrimonio, % de liquidez e incremento exactos; Trading idéntico | `AC-UC06-1`..`AC-UC06-6`, `AC-UC06-8`, `AC-UC07-1`..`AC-UC07-13` |
| 2 | Backup, importación y datos reales | Exportar/importar por secciones sin riesgo para los trades; el fichero con los datos reales reproduce la hoja; vuelta atrás segura | `AC-UC13-1`..`AC-UC13-8` |
| 3 | Cuentas, evolución e inversiones | Gestionar cuentas; evolución multianual; reparto de un mes | `AC-UC08-1`..`AC-UC08-5`, `AC-UC09-1`..`AC-UC09-4`, `AC-UC10-1`..`AC-UC10-4` |
| 4 | Objetivos | Objetivos con progreso, lo que falta y gráfico | `AC-UC11-1`..`AC-UC11-7` |
| 5 | Cuenta vinculada con Trading | La cuenta del bróker sale de Trading con el tipo del día, con degradación segura; todos los textos de la fase existen en español | `AC-UC12-1`..`AC-UC12-11`, `AC-UC06-7` |
| 6 | Mejoras de la app actual | La app se usa en un móvil sin desbordes, las ventanas se cierran con Esc, los botones de icono tienen nombre y los datos erróneos no se cuelan | `AC-UC15-1`..`AC-UC15-5`, `AC-UC16-1`..`AC-UC16-4`, `AC-UC17-1`, `AC-UC17-2` |

Total: 77 criterios (71 executable, 3 inspection, 3 human), cada uno en exactamente una iteración.
`AC-UC06-3` y `AC-UC06-6` se vuelven a ejecutar como regresión en las iteraciones 2 a 6; las pruebas de la Fase 1 se ejecutan en todas.
Orden de construcción: 0, 1, 2, 3, 4, 5, 6. La iteración 0 va primero para que el resto no escriba ni pruebe inglés.

## Archivos nuevos y cambiados
- `journal.html` (cambia): pestañas principales y áreas, subpestañas de Finanzas, bloque FINANCE-CALC, almacenamiento de Finanzas, Patrimonio, gestor de cuentas, Evolución, Inversiones, Objetivos, vinculación con tipo de cambio, export/import por secciones, i18n ES/EN y CSS.
- `.gitignore` (cambia): añade `private/`.
- `private/finanzas-import.json`, `private/finanzas-expected.json` (nuevos, **solo en el Mac, nunca en git**): datos reales y cifras de la hoja.
- `tests/finance/lib.js`, `make-golden.js`, `patrimony.test.js`, `backup.test.js`, `accounts.test.js`, `goals.test.js`, `link.test.js`, `reconcile.mjs`, `no-real-data.mjs`, `screenshots.js` (nuevos).
- `tests/app/spanish.test.js` (iteración 0) y `tests/app/improvements.test.js` (iteración 6) (nuevos).
- `tests/finance/fixtures/finance-dataset.js` (datos inventados), `journal.acbd4c9.html`, `golden-acbd4c9-none.json`, `golden-acbd4c9-events.json` (nuevos).
- `docs/REQUIREMENTS.md` (UC-06 a UC-13), `docs/PHASE2.md`, `docs/specs/P2-I0..I6-*.md` (nuevos).

## Registro de restricciones

| ID | Restricción | Dueño | Criterios |
|---|---|---|---|
| CR-09 | Finanzas nunca escribe claves de Trading; de Trading solo lee `currentCapital()` y solo para la cuenta vinculada | Signe | `AC-UC06-6`, `AC-UC06-8` |
| CR-10 | El backup tiene dos secciones independientes; una importación sustituye solo las que trae | Signe | `AC-UC13-2`, `AC-UC13-3` |
| CR-11 | Los totales se calculan en céntimos enteros desde los valores guardados | Pilar | `AC-UC07-4` |
| CR-12 | Un mes sin datos no es 0; el incremento nunca divide entre un mes que falta o vale 0 | Pilar | `AC-UC07-5`, `AC-UC07-6` |
| CR-13 | Un mes con desglose usa la suma de sus cuentas; los totales históricos solo cuentan para meses sin desglose | Pilar | `AC-UC13-6`, `AC-UC09-3` |
| CR-14 | Los importes se leen con un lector estricto: nada ambiguo se guarda sin avisar | Pilar, Sigrid | `AC-UC07-2`, `AC-UC07-3` |
| CR-15 | Los datos reales del usuario solo viven en `private/` (ignorado por git) y en su navegador; ningún test, fixture, doc ni spec contiene importes reales | Rosa | `AC-UC13-7` |
| CR-16 | La petición del tipo de cambio no lleva datos personales: GET, sin credenciales, sin referrer, sin importes | Rosa, Elena | `AC-UC12-4` |
| CR-17 | El texto libre (nombres de cuentas y objetivos) se muestra siempre escapado | Elena | `AC-UC08-5`, `AC-UC11-4` |
| CR-18 | La sección `finance` importada o leída se sanea: lo no válido se descarta | Elena | `AC-UC13-4` |
| CR-19 | La respuesta del tipo de cambio se valida (número finito entre 0,5 y 2) antes de usarla | Elena, Pilar | `AC-UC12-6` |
| CR-20 | Un fallo del tipo de cambio degrada al último tipo o al manual y nunca bloquea ni rompe un guardado de Trading; como mucho una petición correcta al día y un reintento cada 10 min | Tone | `AC-UC12-4`, `AC-UC12-6` |
| CR-21 | Los meses anteriores de la cuenta vinculada quedan congelados | Pilar, Sigrid | `AC-UC12-5` |
| CR-22 | Sin cuenta vinculada no hay peticiones de red nuevas | Tone, Rosa | `AC-UC12-8` |
| CR-23 | Se puede volver a la versión anterior con el almacenamiento nuevo | Tone | `AC-UC13-8` |
| CR-24 | Las cifras de Trading son idénticas a las de `acbd4c9` | Sigrid | `AC-UC06-3` |
| CR-25 | "Ocultar balance" cubre todos los importes de Finanzas | Rosa | `AC-UC07-11`, `AC-UC09-4`, `AC-UC10-4`, `AC-UC11-5`, `AC-UC12-9` |
| CR-26 | Si el almacenamiento falla, se avisa y todo vuelve al estado anterior | Tone | `AC-UC07-10`, `AC-UC13-5` |
| CR-27 | Quitar el inglés no cambia ninguna cifra ni fecha de Trading | Sigrid | `AC-UC14-3` |
| CR-28 | La app no escribe ni borra `tradelog_lang` (si existe, es dato del usuario y se deja como está) | Tone | `AC-UC14-5` |
| CR-29 | Las reglas para móvil no cambian el diseño de escritorio | Clara | `AC-UC15-5` |
| CR-30 | Los datos erróneos (fechas imposibles, identificadores repetidos) se reparan o descartan sin perder ni inventar cambios de capital | Pilar | `AC-UC17-1`, `AC-UC17-2` |

## Comprobaciones de UX y visuales por iteración

**Iteración 0 — UX**
- [ ] La cabecera no muestra ningún selector de idioma y el resto de botones no se desplazan de forma rara.
- [ ] Todos los textos siguen en español, sin ningún "EN" ni texto en inglés visible.

**Iteración 0 — Visual**
- [ ] La cabecera conserva el mismo espacio entre botones, y la fecha sigue alineada a la derecha.

**Iteración 1 — UX**
- [ ] Las pestañas principales cambian de área con un clic y recuerdan la última.
- [ ] Clic en una celda → campo; Enter o salir guarda; Escape cancela; vacío borra.
- [ ] Un importe no válido se marca en rojo con un mensaje que da ejemplos válidos.
- [ ] Los meses futuros no se pueden editar.
- [ ] "Empezar <mes>" solo aparece cuando tiene sentido.
- [ ] Sin datos, Patrimonio muestra un mensaje que dice cómo empezar.

**Iteración 1 — Visual**
- [ ] Pestaña principal activa: fondo `rgb(38, 38, 38)` y texto `rgb(201, 162, 75)`; inactiva: texto `rgb(92, 92, 92)`.
- [ ] Cifras de la tabla en `IBM Plex Mono`, alineadas a la derecha.
- [ ] Filas de total en negrita (600) con fondo `rgb(26, 26, 26)`; fila de patrimonio en dorado `rgb(201, 162, 75)` y 700.
- [ ] Incremento positivo `rgb(87, 185, 138)`, negativo `rgb(199, 84, 80)`.
- [ ] Celdas futuras con texto `rgb(92, 92, 92)` y cursor por defecto; columna del mes actual con cabecera dorada.
- [ ] La columna de cuentas queda fija al desplazar la tabla en horizontal.

**Iteración 3 — UX**
- [ ] El gestor de cuentas valida el nombre y explica el error.
- [ ] Borrar una cuenta dice cuántos valores se pierden.
- [ ] Inversiones empieza en el último mes con datos.

**Iteración 3 — Visual**
- [ ] Barras del reparto en dorado `rgb(201, 162, 75)` sobre `rgb(38, 38, 38)`, de 8 px de alto.
- [ ] Gráfico de evolución con el mismo estilo de ejes y rejilla que la curva de equidad.

**Iteración 4 — UX**
- [ ] El formulario de objetivo valida los tres campos.
- [ ] "Conseguido" sustituye a lo que falta.

**Iteración 4 — Visual**
- [ ] Barra de progreso de 8 px, dorada; verde `rgb(87, 185, 138)` al conseguirlo.
- [ ] Línea del objetivo discontinua y gris, con su etiqueta.

**Iteración 5 — UX**
- [ ] Vincular pide confirmación y dice qué cambia.
- [ ] La línea de estado dice de dónde sale el tipo, de qué fecha, y qué hacer si falla.

**Iteración 5 — Visual**
- [ ] La celda vinculada lleva 🔗 y texto `rgb(154, 154, 154)`, sin cursor de edición.

## Supuestos (a confirmar)
1. La deuda se anota en positivo y se resta.
2. La primera vez la app abre en Trading.
3. Las cuentas se ordenan por grupo y por orden de creación (la importación conserva el orden de la hoja).
4. El "tipo del día" es el último tipo de referencia del BCE publicado (días laborables hacia las 16:00 CET; en fin de semana, el del viernes).
5. Los meses pasados de la cuenta vinculada se pueden corregir a mano; el mes en curso no.
6. La hoja de "Evolución total" y la de patrimonio difieren en 2 céntimos en un mes; manda la suma por cuentas.
7. **Idioma (decidido el 11/12/2026).** La app queda solo en español. En la iteración 0 se queda `const lang = 'es'` como constante para que el resto del código y de los specs siga siendo válido; las ramas en inglés desaparecen. La clave `tradelog_lang` de versiones anteriores se ignora y no se toca. Los specs de las iteraciones 1 a 5 conservan sus tablas con columna EN: se ignora esa columna (ver el "Ajuste de idioma" de cada spec).
8. **Mejoras descartadas a propósito:** (a) el formato de miles de `fmt()` (es-ES no agrupa los números de 4 cifras: "$5000,00" y "$12.000,00") no se toca, porque cambia todas las cifras de Trading y rompe la referencia de regresión de la Fase 1; (b) no se añade ninguna dependencia ni fuente nueva; (c) no se rediseña el aspecto de escritorio.
9. En móvil, las tablas anchas del Historial se desplazan dentro de su propia tarjeta (scroll interno); lo que no puede ocurrir es que la página entera se desplace en horizontal.

## Reviewed by

| Persona | Por qué corrió | Resultado |
|---|---|---|
| Lucía | floor: siempre | 8 casos de uso, UC-06 a UC-13; alcance sin movimientos/IRPF ni referidos |
| Marta | floor: tecnología nueva en la pila (API de tipos de cambio) | API sin clave del BCE vía Frankfurter; bloque de cálculo puro; un solo `tradelog_finance` |
| Signe | floor: separación de dominios Finanzas/Trading y contrato del backup | CR-09, CR-10 |
| Vera | floor: flujos de usuario nuevos | comprobaciones de UX de las iteraciones 1, 3, 4 y 5 |
| Clara | floor: superficie visual nueva | comprobaciones visuales de las iteraciones 1, 3, 4 y 5 |
| Elena | added: texto libre mostrado en pantalla, JSON importado y primera llamada de red con datos | CR-16 a CR-19 |
| Rosa | floor: datos personales (patrimonio) | CR-15, CR-16, CR-22, CR-25 |
| Pilar | floor: cifras en las que se apoya el usuario | CR-11 a CR-14, CR-19, CR-21; la hoja cuadra al céntimo en los 11 meses de 2026 |
| Sigrid | floor: una importación podría borrar los trades; un tipo erróneo deformaría el patrimonio | CR-14, CR-21, CR-24 |
| Tone | floor: nueva dependencia de red y llamada saliente | CR-20, CR-22, CR-23, CR-26 |
| Nora | floor: siempre | 77 criterios (71 executable, 3 inspection, 3 human) |
| re-review: Lucía, Vera | el plan pasa de 4 a 5 iteraciones (la importación se separa de Patrimonio) | confirman; ningún caso de uso cambia |
| re-review: Lucía, Nora | la app queda solo en español (UC-14) y entran las mejoras UC-15 a UC-17; se reformulan `AC-UC04-6`, `AC-UC05-7`, `AC-UC06-1`, `AC-UC06-4`, `AC-UC06-7`, `AC-UC07-12` | confirman; solo se quita inglés, ningún criterio se vuelve más laxo |
| Clara | added: reglas nuevas para pantallas pequeñas | CR-29 |
| Tone | added: se deja de escribir `tradelog_lang` | CR-28 |

## Comprobaciones de UX y visuales de la iteración 6
**UX**
- [ ] A 390 px se puede usar todo con el pulgar: cabecera, pestañas, tarjetas, tablas y ventanas.
- [ ] Esc cierra la ventana abierta sin dejar nada a medias.
- [ ] El foco del teclado se ve siempre.

**Visual**
- [ ] A 390 px la cabecera se reparte en dos filas ordenadas (marca y botones; fecha debajo o escondida) sin texto partido letra a letra.
- [ ] A 390 px las tarjetas de Rendimiento se apilan con el mismo estilo que en escritorio.
- [ ] A 1280 px la app se ve exactamente igual que antes de esta iteración.
