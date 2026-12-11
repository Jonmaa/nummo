# Requisitos — Trading Diary (journal.html)

Aplicación de un solo archivo (`journal.html`), 100 % en el navegador del usuario, sin servidor.
Tiene dos áreas: **Trading** (el diario: las cifras de $ por trade, el calendario, el rendimiento en % y R
y la curva de equidad salen de los trades guardados y del capital configurado) y, desde la Fase 2,
**Finanzas** (el patrimonio personal mes a mes, en €).

Los datos reales del usuario (importes, cuentas, objetivos) nunca aparecen en este documento ni en las
specs o los tests: los criterios que comparan con ellos usan ficheros privados que no entran en git.

Tipos de criterio: **executable** (se ejecuta), **inspection** (se mira un artefacto), **human**
(lo juzga una persona). Los IDs `AC-UC<n>-<m>` son la única definición de "hecho": las specs y la
verificación los citan, nunca los reescriben.

---

## UC-01 — Indicar mi capital real
**Qué puede hacer el usuario:** decir "hoy mi capital es X" y que la app registre la diferencia con lo que
esperaba como un *ajuste de capital* con fecha, que **no** es beneficio ni pérdida.
**Por qué importa:** el capital real cambia por motivos que no son operaciones (cambio de moneda,
depósitos, retiradas) y hoy la única forma de reflejarlo es reescribir el capital inicial, lo que
deforma todo el historial.
**Entrega:** iteración 2.

Criterios de aceptación:
- [ ] `AC-UC01-1` (executable) Pulsar la tarjeta "Capital Actual" abre el diálogo "Actualizar capital" con el campo relleno con el capital actual calculado (capital inicial + ajustes + P&L cerrados).
- [ ] `AC-UC01-2` (executable) Al escribir un capital distinto del actual, el diálogo muestra el ajuste, igual a lo escrito menos el capital actual, indicando que no cuenta como beneficio.
- [ ] `AC-UC01-3` (executable) Guardar crea un evento con la fecha de hoy y "Capital Actual" pasa a ser exactamente el valor escrito, al céntimo.
- [ ] `AC-UC01-4` (executable) Un valor vacío, no numérico, cero o negativo muestra el mensaje de número no válido y no guarda nada.
- [ ] `AC-UC01-5` (executable) Si el capital escrito es igual al actual y la casilla de recalcular 1R está desmarcada, el botón Guardar está desactivado.
- [ ] `AC-UC01-6` (executable) Un ajuste sin recalcular el 1R deja idénticos el calendario, los % y los R de todas las fechas.
- [ ] `AC-UC01-7` (executable) Con el reloj del navegador a las 00:30 de Europe/Madrid (fecha UTC = día anterior), el evento se guarda con la fecha local, no la de UTC.
- [ ] `AC-UC01-8` (executable) El modal de "Capital Inicial Base" muestra un aviso que explica que corrige el capital de partida y recalcula todo el historial, y remite a "Capital Actual" para cambios de moneda o crecimiento.
- [ ] `AC-UC01-9` (human) El diálogo se ve coherente con los modales existentes a 1280 px y a 390 px de ancho: sin desbordes, mismos tipos de letra y colores.
- [ ] `AC-UC01-10` (inspection) El diálogo no contiene ningún campo para elegir o cambiar la fecha: un evento siempre se fecha con el día de hoy (fecha local).

## UC-02 — Cambiar el 1R desde una fecha
**Qué puede hacer el usuario:** al actualizar el capital, elegir que el 1R se recalcule como el 1 % del capital
indicado, con efecto desde hoy. Los trades anteriores conservan su 1R.
**Por qué importa:** si el 1R cambia retroactivamente, un +100 $ que era +2,0R pasa a ser +1,43R y el historial deja de ser fiable.
**Entrega:** iteración 1 (motor) e iteración 2 (diálogo).

Criterios de aceptación:
- [ ] `AC-UC02-1` (executable) La casilla "Recalcular 1R desde hoy" está desmarcada al abrir el diálogo; marcada muestra "1R: $A → $B (1 % de $C)" y desmarcada "1R se mantiene en $A".
- [ ] `AC-UC02-2` (executable) Con la casilla marcada y capital 7.000, tras guardar, un trade de +$70 cerrado hoy muestra +1,00R y +1,00 %.
- [ ] `AC-UC02-3` (executable) Un trade de +$100 cerrado antes del cambio sigue mostrando +2,00R con el 1R antiguo de $50.
- [ ] `AC-UC02-4` (executable) Un mes con solo trades anteriores al cambio muestra el mismo % que antes del cambio.
- [ ] `AC-UC02-5` (executable) Un evento sin recalcular 1R no cambia el 1R ni la base del % para ninguna fecha, pasada o futura.
- [ ] `AC-UC02-6` (inspection) No existe ningún campo para escribir el 1R: es siempre el 1 % del capital indicado en el evento.
- [ ] `AC-UC02-7` (executable) El tooltip de los botones de modo R muestra el 1R vigente hoy.
- [ ] `AC-UC02-8` (executable) Con dos eventos en el mismo día, los ajustes se suman y la base y el 1R son los del último evento con recalculo.

## UC-03 — El historial no cambia
**Qué puede hacer el usuario:** cambiar su capital y su 1R sin que cambie ninguna cifra anterior a la fecha del cambio.
**Por qué importa:** es la razón de ser de la fase; sin esto el historial no sirve.
**Entrega:** iteración 1.

Criterios de aceptación:
- [ ] `AC-UC03-1` (executable) Con un conjunto de datos fijo se capturan: calendario ($ y R), tabla mensual ($, % y R), % anual y del mes, y los puntos de todas las curvas (Hoy, Semana, Mes, Año, Todo, en $ y en R). Tras añadir un evento con recalculo de 1R fechado hoy, todo lo anterior a su fecha es idéntico.
- [ ] `AC-UC03-2` (executable) La curva de equidad no cambia antes de la fecha del evento y muestra, después de los trades cerrados ese día o antes, un escalón igual al ajuste; los trades posteriores se suman encima.
- [ ] `AC-UC03-3` (executable) El capital actual es capital inicial + suma de ajustes + suma de P&L cerrados, al céntimo, con 0, 1 y 3 eventos y con ajustes positivos y negativos.
- [ ] `AC-UC03-4` (executable) Las curvas y los totales en R no incluyen ningún ajuste.
- [ ] `AC-UC03-5` (executable) Las curvas Hoy, Semana, Mes, Año y Todo reflejan el ajuste en su fecha.
- [ ] `AC-UC03-6` (executable) Tras crear un evento, editar el P&L de un trade antiguo no modifica el ajuste guardado: el capital actual cambia exactamente en la diferencia del P&L editado.

## UC-04 — Ver y deshacer los cambios de capital
**Qué puede hacer el usuario:** ver la lista de cambios de capital y borrar uno; al borrarlo todo vuelve a las cifras que había sin él.
**Por qué importa:** un cambio hecho por error no puede dejar el historial dañado.
**Entrega:** iteración 3.

Criterios de aceptación:
- [ ] `AC-UC04-1` (executable) La lista muestra, la más reciente primero, la fecha, el capital indicado, el ajuste (+/−) y el 1R desde esa fecha (o "—" si no se recalculó).
- [ ] `AC-UC04-2` (executable) Sin eventos, la lista muestra su mensaje de vacío.
- [ ] `AC-UC04-3` (executable) Borrar un evento pide confirmación, y después las cifras son exactamente las de un conjunto de datos que nunca tuvo ese evento.
- [ ] `AC-UC04-4` (executable) Cancelar la confirmación de borrado no cambia nada.
- [ ] `AC-UC04-5` (executable) Con "ocultar balance" activado, los importes de la lista salen enmascarados igual que en el resto de la app.
- [ ] `AC-UC04-6` (human) Los textos se leen con naturalidad en español, sin palabras en inglés.
- [ ] `AC-UC04-7` (executable) Guardar un evento y borrarlo dejan `tradelog_trades` exactamente igual (mismo contenido, byte a byte) que antes de la operación.

## UC-05 — Compatibilidad con mis datos y backups
**Qué puede hacer el usuario:** seguir usando la app como hasta ahora, sin que nada cambie, si nunca usa esta función; y poder volver a la versión anterior.
**Por qué importa:** los datos viven solo en su navegador; no se pueden perder ni deformar.
**Entrega:** iteraciones 1, 2 y 3.

Criterios de aceptación:
- [ ] `AC-UC05-1` (executable) Sin eventos, todas las cifras de un conjunto de datos fijo (historial, calendario, rendimiento en $ y R, los 5 periodos de la curva) coinciden con las de la versión actual (commit `8f58390`).
- [ ] `AC-UC05-2` (inspection) `tradelog_initial_cap` no se renombra ni se reescribe, los eventos viven en la clave nueva `tradelog_capital_events`, y cargar la app no modifica ningún dato guardado.
- [ ] `AC-UC05-3` (executable) Exportar incluye `capitalEvents` en el JSON; importar esos datos restaura los eventos; importar un backup antiguo sin ese campo funciona y deja la lista de eventos vacía.
- [ ] `AC-UC05-4` (executable) Con eventos ya guardados, abrir la versión anterior (`8f58390`) en el mismo almacenamiento funciona sin errores y muestra las cifras como antes.
- [ ] `AC-UC05-5` (executable) Un almacenamiento de eventos corrupto equivale a "sin eventos": la app arranca y muestra las mismas cifras que sin eventos, con un error solo en consola.
- [ ] `AC-UC05-6` (executable) Con el almacenamiento lleno, guardar un evento avisa con el mismo estilo de alerta que el resto de la app y el evento no queda en memoria ni en pantalla.
- [ ] `AC-UC05-7` (executable) Todos los textos nuevos (diálogo, lista, avisos, tooltips) existen y se muestran en español, sin ningún marcador `{…}` sin sustituir.

## UC-06 — Elegir entre Finanzas y Trading
**Qué puede hacer el usuario:** pasar con un clic entre las dos áreas de la app: Finanzas (su patrimonio) y Trading (el diario de siempre).
**Por qué importa:** quiere llevar sus finanzas personales y su trading en la misma app sin que una parte estorbe ni altere a la otra.
**Entrega:** fase 2, iteración 1 (`AC-UC06-7` en la iteración 5).

Criterios de aceptación:
- [ ] `AC-UC06-1` (executable) Encima de las subpestañas hay dos pestañas principales, "Finanzas" y "Trading"; al pulsar una se muestra solo su área y la pulsada queda marcada como activa.
- [ ] `AC-UC06-2` (executable) Sin preferencia guardada la app abre en Trading > Historial, como hoy; la última pestaña principal elegida se guarda en `tradelog_main_tab` y se restaura al recargar; un valor desconocido en esa clave equivale a Trading.
- [ ] `AC-UC06-3` (executable) Con el conjunto de datos fijo de la Fase 1, con y sin cambios de capital y con datos de Finanzas guardados, todas las cifras de Trading (historial, rendimiento en $ y R, calendario y los 10 trazados de curva) son idénticas a las de la versión `acbd4c9`, y las suites de la Fase 1 siguen pasando.
- [ ] `AC-UC06-4` (executable) Exportar, Importar y Ocultar balance están visibles y funcionan en las dos pestañas principales; "Nuevo Trade" y las subpestañas Historial, Rendimiento y Calendario solo se ven en Trading.
- [ ] `AC-UC06-5` (executable) Finanzas abre en la subpestaña Patrimonio; cambiar de subpestaña en Finanzas no cambia la subpestaña activa de Trading, y al revés.
- [ ] `AC-UC06-6` (executable) Ninguna acción de Finanzas (editar una celda, empezar un mes, gestionar cuentas u objetivos) modifica `tradelog_trades`, `tradelog_initial_cap` ni `tradelog_capital_events`: quedan idénticas byte a byte.
- [ ] `AC-UC06-7` (executable) Todas las claves de texto nuevas de la Fase 2 existen en español y no están vacías; los marcadores `{…}` de cada texto son los que usa el código y ninguno queda sin sustituir en pantalla; y los textos de las pestañas principales y de Finanzas son los esperados.
- [ ] `AC-UC06-8` (inspection) Finanzas usa sus propias clases de subpestaña (no `.tab-btn` ni `.tab-content`) y no modifica `switchTab()`; su código no escribe ninguna clave de Trading y solo lee de Trading `currentCapital()`, y únicamente para la cuenta vinculada (UC-12).

## UC-07 — Registrar el saldo mensual de mis cuentas
**Qué puede hacer el usuario:** anotar cada mes el saldo de cada cuenta (agrupadas en Liquidez, Inversiones y Deuda) y ver los totales, su patrimonio, su % de liquidez y cuánto ha crecido.
**Por qué importa:** es lo que hoy hace en su hoja de cálculo cada mes; la app tiene que dar las mismas cifras, sin los errores de la hoja (`#DIV/0!`, −100 % en meses vacíos).
**Entrega:** fase 2, iteración 1.

Criterios de aceptación:
- [ ] `AC-UC07-1` (executable) La subpestaña Patrimonio muestra, para el año elegido, una fila por cuenta agrupadas en Liquidez, Inversiones y Deuda (en el orden guardado), una fila de total por grupo y las filas "Patrimonio total" e "Incremento", con columnas de enero a diciembre; las flechas ‹ › cambian de año.
- [ ] `AC-UC07-2` (executable) Al pulsar una celda de un mes pasado o del mes actual aparece un campo; "1.234,56", "1234,56", "1234.56", "1,234.56" y "1.234,56 €" se guardan como 1234,56 al pulsar Enter o al salir del campo; Escape cancela; dejarlo vacío borra el valor y la celda muestra "—".
- [ ] `AC-UC07-3` (executable) Un importe no válido ("abc", "1,2,3", "12.34.56", "6 000x", "1,234,5") no se guarda: el campo queda marcado en rojo, aparece el mensaje de importe no válido y se conserva el valor anterior.
- [ ] `AC-UC07-4` (executable) Cada total de grupo es la suma de sus cuentas y el patrimonio es liquidez + inversiones − deuda, exactos al céntimo (0,10 + 0,20 da 0,30).
- [ ] `AC-UC07-5` (executable) Un mes sin ningún valor muestra "—" en totales, patrimonio e incremento y no cuenta para nada; en un mes con algún valor, una cuenta vacía cuenta como 0.
- [ ] `AC-UC07-6` (executable) El incremento de un mes es (patrimonio del mes − patrimonio del mes anterior) / patrimonio del mes anterior, también entre años (enero se compara con diciembre del año anterior, aunque ese mes solo tenga el total); si falta alguno de los dos meses o el anterior es 0, se muestra "—", nunca un error ni −100 %.
- [ ] `AC-UC07-7` (executable) Las tarjetas muestran el patrimonio total del último mes con datos (con el nombre del mes y el año), el % de liquidez de ese mes (liquidez / patrimonio) y su incremento en % y en € respecto al mes anterior; sin datos muestran "—".
- [ ] `AC-UC07-8` (executable) Las celdas de los meses posteriores al mes actual no se pueden editar.
- [ ] `AC-UC07-9` (executable) Si el mes siguiente al último mes con datos no es futuro y está vacío, el botón "Empezar <mes>" copia en él los valores de todas las cuentas del último mes; si no se cumple, el botón no aparece.
- [ ] `AC-UC07-10` (executable) Si el almacenamiento falla al guardar, se avisa y el valor no queda guardado ni en pantalla.
- [ ] `AC-UC07-11` (executable) Con "Ocultar balance", todos los importes de Patrimonio (celdas, totales y tarjetas) salen como `***` y los porcentajes siguen visibles.
- [ ] `AC-UC07-12` (executable) Los importes en € llevan siempre separador de miles y dos decimales: "9.876,50 €".
- [ ] `AC-UC07-13` (human) Patrimonio (tarjetas y tabla) a 1280 px se ve coherente con Rendimiento: mismos tipos de letra, colores y espaciados; los totales y el patrimonio se distinguen de las cuentas y las celdas de meses futuros se ven desactivadas.

## UC-08 — Gestionar mis cuentas
**Qué puede hacer el usuario:** añadir una cuenta nueva, cambiarle el nombre o el grupo y borrarla.
**Por qué importa:** sus cuentas cambian con el tiempo (abre un bróker nuevo, cierra un banco) y la tabla tiene que seguirle.
**Entrega:** fase 2, iteración 3.

Criterios de aceptación:
- [ ] `AC-UC08-1` (executable) "Añadir cuenta" con nombre y grupo crea la cuenta al final de su grupo, con todos los meses vacíos.
- [ ] `AC-UC08-2` (executable) Cambiar el nombre o el grupo de una cuenta conserva todos sus valores mensuales y los totales se recalculan con el grupo nuevo.
- [ ] `AC-UC08-3` (executable) El nombre (sin espacios al principio ni al final) debe tener entre 1 y 40 caracteres y no repetir el de otra cuenta (sin distinguir mayúsculas); si no, aparece el mensaje correspondiente y no se guarda nada.
- [ ] `AC-UC08-4` (executable) Borrar una cuenta pide confirmación con su nombre y el número de valores mensuales que se perderán; Cancelar no cambia nada; Aceptar borra la cuenta y sus valores y los totales se recalculan.
- [ ] `AC-UC08-5` (executable) Los nombres se muestran siempre como texto: un nombre como `<img src=x onerror=alert(1)>` se ve tal cual en la tabla, el gestor, Inversiones y las confirmaciones, y no ejecuta nada.

## UC-09 — Ver la evolución total de mi patrimonio
**Qué puede hacer el usuario:** ver en un gráfico y en una tabla cómo ha cambiado su patrimonio mes a mes desde el primer dato, y cuánto ha crecido cada año.
**Por qué importa:** sustituye a su pestaña "Evolución total", que incluye meses anteriores al desglose por cuentas.
**Entrega:** fase 2, iteración 3.

Criterios de aceptación:
- [ ] `AC-UC09-1` (executable) El gráfico tiene un punto por cada mes con datos, del primero al último y en orden (incluidos los meses que solo tienen el total); los meses sin datos no se dibujan como 0.
- [ ] `AC-UC09-2` (executable) La tabla, agrupada por año, muestra cada mes con su patrimonio y su incremento en € y en %, y una línea por año con la variación respecto al último mes con datos del año anterior (o respecto al primer mes del año si el año anterior no tiene datos).
- [ ] `AC-UC09-3` (executable) Con los datos reales importados, el patrimonio de cada mes y la variación de cada año coinciden con la hoja del usuario al céntimo, salvo las correcciones documentadas (se ejecuta en su Mac con los ficheros privados).
- [ ] `AC-UC09-4` (executable) Con "Ocultar balance", los importes de la tabla y de los ejes y etiquetas del gráfico salen como `***`; los % siguen visibles.

## UC-10 — Ver el reparto de mis inversiones
**Qué puede hacer el usuario:** elegir un mes y ver cuánto tiene en cada inversión y qué % del total supone.
**Por qué importa:** sustituye a su pestaña "Inversiones" y le deja ver cualquier mes, no solo el último.
**Entrega:** fase 2, iteración 3.

Criterios de aceptación:
- [ ] `AC-UC10-1` (executable) El selector lista los meses con inversiones, del más reciente al más antiguo, y empieza en el último; cada cuenta de Inversiones aparece con su importe, su % del total y una barra proporcional, de mayor a menor, con una fila de total; los % suman 100 (±0,01 por redondeo).
- [ ] `AC-UC10-2` (executable) Con los datos reales importados, los importes y los % de cada mes coinciden con la hoja del usuario (se ejecuta en su Mac con los ficheros privados).
- [ ] `AC-UC10-3` (executable) Un mes sin inversiones o con total 0 muestra el mensaje de vacío, sin barras y sin dividir entre 0.
- [ ] `AC-UC10-4` (executable) Con "Ocultar balance", los importes salen como `***` y los % siguen visibles.

## UC-11 — Seguir mis objetivos de patrimonio
**Qué puede hacer el usuario:** fijar objetivos (nombre, año y cantidad), ver cuánto le falta y cómo va con un gráfico.
**Por qué importa:** sustituye a su pestaña "Objetivos" y se actualiza solo con cada mes que anota.
**Entrega:** fase 2, iteración 4.

Criterios de aceptación:
- [ ] `AC-UC11-1` (executable) Crear y editar un objetivo pide nombre (1 a 60 caracteres), año (2000 a 2100) y cantidad (mayor que 0, con el mismo lector de importes); un dato no válido muestra su mensaje y no guarda nada.
- [ ] `AC-UC11-2` (executable) Cada objetivo muestra el progreso (patrimonio del último mes con datos / objetivo, con 2 decimales), el patrimonio actual y lo que falta (objetivo − patrimonio); al llegar al 100 % muestra "Conseguido", no muestra lo que falta y la barra se queda en el 100 %. Con los datos reales importados, los % coinciden con la hoja (en su Mac, con los ficheros privados).
- [ ] `AC-UC11-3` (executable) El gráfico de un objetivo del año en curso tiene un punto por mes con datos de enero a diciembre de ese año; el de un objetivo de otro año tiene un punto por año, desde el primer año con datos hasta el año del objetivo, con el último mes con datos de cada año; los dos llevan una línea discontinua en el objetivo, y los meses o años sin datos no tienen punto.
- [ ] `AC-UC11-4` (executable) Borrar un objetivo pide confirmación con su nombre; Cancelar no cambia nada; los nombres se muestran siempre como texto.
- [ ] `AC-UC11-5` (executable) Con "Ocultar balance", el objetivo, el patrimonio actual, lo que falta y los ejes del gráfico salen como `***`; el % sigue visible.
- [ ] `AC-UC11-6` (human) Las tarjetas de objetivos y sus gráficos a 1280 px se leen bien: la línea del objetivo se distingue de la curva y el estado "Conseguido" se distingue del resto.
- [ ] `AC-UC11-7` (executable) Sin objetivos, la subpestaña muestra su mensaje de vacío y el botón "Nuevo objetivo".

## UC-12 — Mi cuenta de trading dentro del patrimonio
**Qué puede hacer el usuario:** vincular una cuenta de Inversiones (su bróker) con Trading, para que su saldo del mes en curso sea el capital actual de Trading en $ convertido a € con el tipo de cambio del día.
**Por qué importa:** la cuenta de su bróker y el capital de Trading son el mismo dinero; no quiere anotarlo dos veces ni que no cuadren.
**Entrega:** fase 2, iteración 5.

Criterios de aceptación:
- [ ] `AC-UC12-1` (executable) En el gestor de cuentas, una cuenta de Inversiones se puede vincular con Trading (solo una a la vez: vincular otra desvincula la anterior); vincular pide confirmación avisando de que se sustituirá el valor del mes en curso; Cancelar no cambia nada.
- [ ] `AC-UC12-2` (executable) El valor del mes en curso de la cuenta vinculada es el capital actual de Trading en $ por el tipo USD→EUR, redondeado al céntimo; la celda no se puede editar, lleva el icono 🔗 y su texto de ayuda muestra la operación; una línea de estado muestra "$X × tipo (fuente, fecha)".
- [ ] `AC-UC12-3` (executable) El valor se actualiza solo, sin que el usuario haga nada, tras cualquier cambio del capital de Trading (guardar, editar o borrar un trade, guardar o borrar un cambio de capital, importar) y al abrir la app.
- [ ] `AC-UC12-4` (executable) El tipo se pide como mucho una vez al día tras obtenerlo bien (el resto del día se reutiliza), a exactamente `https://api.frankfurter.dev/v2/rate/usd/eur`, con GET, sin credenciales, sin referrer y sin ningún importe en la petición.
- [ ] `AC-UC12-5` (executable) Los meses anteriores al mes en curso no se recalculan nunca (quedan congelados) y se pueden corregir a mano.
- [ ] `AC-UC12-6` (executable) Si el tipo no se puede obtener (sin conexión, más de 8 s, error HTTP, respuesta no válida o tipo fuera de 0,5–2), la línea de estado lo dice; si hay un tipo anterior se usa ese (y se indica su fecha) y si no, se conserva el valor que había y se pide el tipo a mano; los guardados de Trading terminan con normalidad y sin errores; no se reintenta más de una vez cada 10 minutos.
- [ ] `AC-UC12-7` (executable) El tipo manual acepta "0,92" o "0.92" entre 0,5 y 2, recalcula el valor y se muestra como "manual" con la fecha de hoy; un tipo no válido muestra su mensaje y no cambia nada.
- [ ] `AC-UC12-8` (executable) Sin ninguna cuenta vinculada, la app no hace ninguna petición de tipo de cambio.
- [ ] `AC-UC12-9` (executable) Con "Ocultar balance", los importes en $ y en € de la vinculación (celda, texto de ayuda y línea de estado) salen como `***`; el tipo sigue visible.
- [ ] `AC-UC12-10` (human) En el navegador del usuario y con conexión, al abrir la app la línea de estado muestra la fuente BCE con la fecha de hoy o del último día laborable, y el valor de la cuenta vinculada es el capital de Trading por ese tipo.
- [ ] `AC-UC12-11` (executable) "Empezar <mes>" no copia el valor de la cuenta vinculada: su valor del mes nuevo sale de la vinculación.

## UC-13 — Traer mis datos y hacer copias de seguridad
**Qué puede hacer el usuario:** cargar en la app los datos que ya tiene en su hoja (con un fichero que se genera una vez) y que Exportar/Importar guarden y restauren también Finanzas, sin poner en riesgo sus trades.
**Por qué importa:** los datos viven solo en su navegador; una importación de Finanzas nunca debe borrar su historial de trading, y volver a la versión anterior de la app tiene que seguir funcionando.
**Entrega:** fase 2, iteración 2.

Criterios de aceptación:
- [ ] `AC-UC13-1` (executable) Exportar añade al JSON la sección `finance` (cuentas, meses, totales históricos, objetivos y tipo de cambio) y deja igual los campos de Trading.
- [ ] `AC-UC13-2` (executable) Importar un fichero que solo trae `finance` muestra la confirmación de Finanzas (que dice que Trading no se modifica); tras aceptar, Finanzas es igual a la del fichero y `tradelog_trades`, `tradelog_initial_cap` y `tradelog_capital_events` quedan idénticas byte a byte.
- [ ] `AC-UC13-3` (executable) Importar un backup completo sustituye las dos áreas tras la confirmación conjunta; importar un backup antiguo sin `finance` sustituye solo Trading (con la confirmación de siempre) y deja Finanzas idéntica byte a byte.
- [ ] `AC-UC13-4` (executable) Los datos no válidos de `finance` (mes inexistente como "2026-13", cuenta desconocida en un mes, importe no numérico, id repetido, nombre vacío, más de una cuenta vinculada) se descartan y se conservan los válidos; un `tradelog_finance` corrupto al arrancar equivale a Finanzas vacía, con un error solo en consola, y arrancar no escribe nada.
- [ ] `AC-UC13-5` (executable) Si el almacenamiento falla durante la importación, se avisa y las dos áreas vuelven a como estaban antes (en memoria y en el almacenamiento).
- [ ] `AC-UC13-6` (executable) En el Mac del usuario, el fichero de importación generado a partir de su hoja reproduce la hoja: para cada mes con desglose, cada total de grupo, el patrimonio, el % de liquidez y el incremento coinciden al céntimo, salvo las correcciones documentadas (`node tests/finance/reconcile.mjs`).
- [ ] `AC-UC13-7` (inspection) Los datos reales del usuario solo existen en `private/`, que git ignora (`git check-ignore` lo confirma y `git ls-files private` está vacío); ningún importe real aparece en tests, fixtures, docs ni specs.
- [ ] `AC-UC13-8` (executable) Con `tradelog_finance` y `tradelog_main_tab` guardados, abrir la versión anterior (`acbd4c9`) funciona sin errores y muestra Trading como antes.

---

## UC-14 — La app solo en español
**Qué puedo hacer:** abrir la app y verla siempre en español, sin selector de idioma.
**Por qué importa:** Jon solo la usa en español (decisión del 11/12/2026); mantener el inglés duplicaba cada texto y cada prueba.
**Entrega:** fase 2, iteración 0.

- [ ] `AC-UC14-1` (executable) La cabecera no tiene selector de idioma: no existen `#lang-toggle`, `#lang-btn-es` ni `#lang-btn-en` y ningún botón de la cabecera muestra el texto "EN".
- [ ] `AC-UC14-2` (executable) Con `tradelog_lang = 'en'` guardado por una versión anterior, la app se muestra igual que con `'es'`: los textos de Historial, Rendimiento y Calendario son idénticos en los dos casos, la fecha de la cabecera está en español y `document.documentElement.lang` es `es`.
- [ ] `AC-UC14-3` (executable) Ninguna cifra ni fecha cambia respecto a la versión anterior: las pruebas de la Fase 1 (motor, diálogo, historial) siguen pasando y la comparación con la referencia en español es idéntica.
- [ ] `AC-UC14-4` (inspection) `journal.html` no contiene `I18N.en`, `'en-US'`, `lang === 'en'`, `applyLanguage('en')` ni `lang-btn-en`; el diccionario `I18N` solo tiene la clave `es`.
- [ ] `AC-UC14-5` (executable) La app no crea, cambia ni borra la clave `tradelog_lang`: tras usar Historial, Rendimiento, Calendario, el diálogo de capital y Exportar, su valor es el mismo que antes (o sigue sin existir).
- [ ] `AC-UC14-6` (executable) Los trades guardados por una versión anterior con un patrón por defecto en inglés ("AVWAP Bounce", "EMA Pullback", "Momentum Breakout") se muestran en el Historial y en el formulario como su versión en español ("Rebote AVWAP", "Pullback EMA", "Rotura Momentum") y las sugerencias de patrón no los repiten.

## UC-15 — Usar la app cómodamente en el móvil
**Qué puedo hacer:** abrir la app en un móvil (390 px de ancho) y usar todas las pantallas sin que nada se salga ni se corte.
**Por qué importa:** hoy no hay ninguna regla para pantallas pequeñas: la cabecera y las tarjetas desbordan y la página se desplaza en horizontal.
**Entrega:** fase 2, iteración 6.

- [ ] `AC-UC15-1` (executable) A 390 px de ancho ninguna pantalla (Historial, Rendimiento, Calendario y las subpestañas de Finanzas) tiene scroll horizontal de página: `document.documentElement.scrollWidth` no supera `window.innerWidth`.
- [ ] `AC-UC15-2` (executable) A 390 px todos los botones de la cabecera están dentro de la pantalla (`left >= 0` y `right <= 390`) y la cabecera mide como máximo 150 px de alto.
- [ ] `AC-UC15-3` (executable) A 390 px las pestañas principales y las subpestañas están dentro de la pantalla y se pueden pulsar todas (ninguna con `right > 390`).
- [ ] `AC-UC15-4` (executable) A 390 px las tarjetas de Rendimiento se apilan una bajo otra, cada una ocupa al menos 300 px de ancho y ningún texto de cifra queda cortado (`scrollWidth <= clientWidth`).
- [ ] `AC-UC15-5` (executable) A 1280 px el diseño de escritorio no cambia: la cabecera mide como máximo 80 px de alto con todos sus botones en una sola fila y las tarjetas de Rendimiento siguen en una sola fila.

## UC-16 — Teclado y accesibilidad básica
**Qué puedo hacer:** cerrar las ventanas con Esc, moverme con el teclado viendo dónde está el foco, y que los botones de solo icono tengan nombre.
**Por qué importa:** hoy solo una de las ventanas se cierra con Esc y los botones de icono no tienen nombre para lectores de pantalla.
**Entrega:** fase 2, iteración 6.

- [ ] `AC-UC16-1` (executable) Pulsar Esc cierra cualquier ventana abierta de la app (trade, capital inicial, actualizar capital, cuentas y objetivos): tras Esc ninguna ventana tiene la clase `open`.
- [ ] `AC-UC16-2` (executable) Todo botón sin texto visible (ocultar balance, borrar, cerrar…) tiene `aria-label` no vacío, también los que se crean al dibujar la tabla del Historial.
- [ ] `AC-UC16-3` (executable) Las pestañas principales, las subpestañas de Finanzas y las de Trading están dentro de un contenedor con `role="tablist"`, cada botón tiene `role="tab"` y `aria-selected="true"` solo en la activa; al cambiar de pestaña `aria-selected` se actualiza.
- [ ] `AC-UC16-4` (executable) Al llegar con el teclado (Tab) a un botón, enlace o campo se ve un contorno de al menos 2 px (`outline-width >= 2px` y `outline-style` distinto de `none`).

## UC-17 — Datos guardados más robustos
**Qué puedo hacer:** importar o abrir datos con errores sin que se pierda un cambio de capital ni se acepte una fecha que no existe.
**Por qué importa:** la verificación de la Fase 1 dejó dos observaciones: se aceptaban fechas imposibles (`2026-13-99`) y dos eventos con el mismo identificador se pisaban.
**Entrega:** fase 2, iteración 6.

- [ ] `AC-UC17-1` (executable) Un cambio de capital con fecha imposible (`2026-13-99`, `2026-02-30`, `2026-00-10`, `2026-04-31`) se descarta al cargar o importar; las fechas reales (`2028-02-29`, `2026-12-31`) se conservan; `2026-02-29` se descarta.
- [ ] `AC-UC17-2` (executable) Si dos cambios de capital comparten identificador (en el almacenamiento o en una copia de seguridad) se conservan los dos con identificadores distintos; el capital actual suma los dos y borrar uno no borra el otro.

---

## Out of scope
Fase 1:
- Conversión automática de divisas en Trading (el capital y el P&L de Trading siguen en $; la Fase 2 solo convierte a € el saldo de la cuenta vinculada de Finanzas).
- Depósitos y retiradas como categorías contables propias (se anotan como un ajuste de capital).
- Editar un evento ya guardado (se borra y se crea otro) y elegir una fecha de vigencia distinta de hoy.
- Marcar los cambios de capital en las celdas del calendario.
- Un 1R que no sea el 1 % del capital indicado.

Fase 2:
- Movimientos de inversión cerrados con su PnL e IRPF, y referidos/promociones.
- Pegar tablas copiadas de Google Sheets en la app (la migración se hace una vez con un fichero de importación).
- Cuentas en otras monedas distintas de la cuenta vinculada con Trading, y elegir otra fuente de tipos de cambio.
- Inglés: la app es solo en español desde el 11/12/2026 (UC-14).
- Reordenar cuentas a mano (se ordenan por grupo y por orden de creación).
- Recalcular meses pasados de la cuenta vinculada con el tipo de su fecha.
