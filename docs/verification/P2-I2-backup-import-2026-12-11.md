# Verificación — Fase 2, iteración 2: copia de seguridad, importación y datos reales (11/12/2026)

Resultado: **verificada** (todos los criterios ejecutables e inspección en verde; la importación real en el navegador del usuario es el paso final que hace él).

Pruebas: `node tests/finance/backup.test.js` → 8 PASS, 0 FAIL. Suites anteriores sin cambios: motor 15, diálogo 14, historial 11, español 7, patrimonio 23 (todas PASS). En el Mac: `node tests/finance/reconcile.mjs --section patrimony` → 60 PASS, 0 FAIL; `node tests/finance/no-real-data.mjs` → `NO REAL DATA OK`.

| Criterio | Tipo | Resultado | Evidencia |
|---|---|---|---|
| AC-UC13-1 | executable | PASS | el JSON exportado trae `finance` igual a la de la app; `trades`, `initialCapital` y `capitalEvents` como siempre; claves de primer nivel exactamente `app`, `exportedAt`, `initialCapital`, `capitalEvents`, `finance`, `trades` |
| AC-UC13-2 | executable | PASS | un fichero solo de Finanzas pide la confirmación de Finanzas ("Trading no se modifica"), sustituye Finanzas y deja las tres claves de Trading idénticas byte a byte |
| AC-UC13-3 | executable | PASS | un backup completo sustituye las dos áreas con la confirmación conjunta y deja Trading idéntico al origen; uno antiguo sin `finance` usa la confirmación de siempre y no toca `tradelog_finance` |
| AC-UC13-4 | executable | PASS | cuentas repetidas, de nombre vacío, de grupo o id no válidos, segunda cuenta vinculada, meses mal formados, importes de texto, objetivo de año imposible y tipo de cambio fuera de rango se descartan; lo válido se conserva (y los céntimos se redondean); un `tradelog_finance` corrupto arranca vacío, con error solo en consola y sin escrituras |
| AC-UC13-5 | executable | PASS | con el guardado de Finanzas bloqueado (Trading ya escrito) o el de cambios de capital bloqueado: un aviso, sin "Importación completada", memoria y las cuatro claves del almacenamiento como estaban |
| AC-UC13-6 | executable | PASS | `reconcile.mjs --section patrimony` en el Mac: 60 comprobaciones (cuentas, liquidez, inversiones, deuda, patrimonio, % de liquidez, incrementos y totales históricos) contra las cifras de la hoja, sin imprimir ningún importe |
| AC-UC13-7 | inspection | PASS | `git check-ignore -v` confirma la regla `private/` para los dos ficheros; `git ls-files private` = 0; `private` no aparece en `git status`; `no-real-data.mjs` limpio; además, un escaneo del árbol de trabajo (código, tests, docs y specs) y de todo el historial de ramas con todas las cifras de la hoja y sus formatos: limpio |
| AC-UC13-8 | executable | PASS | la versión `acbd4c9` abre con `tradelog_finance` y `tradelog_main_tab` sin errores y con las cifras de Trading de siempre |
| NEG2 | negative | PASS | JSON no válido, `{}` y `{ finance: [] }` avisan sin cambiar nada; Cancelar en las tres confirmaciones no cambia ninguna clave; un fichero solo de Finanzas no escribe `tradelog_trades` ni procesa capturas |
| Regresión | executable | PASS | tras importar solo Finanzas, la foto de Trading sigue idéntica a `acbd4c9` y las tres claves de Trading no cambian aunque se edite una celda |

Mutantes (3 de 3 detectados): exportar sin `finance` (AC-UC13-1/3/5), no restaurar el almacenamiento al fallar (AC-UC13-5), importar sin sanear (AC-UC13-4).

## Datos reales

- Los dos ficheros (`private/finanzas-import.json` y `private/finanzas-expected.json`) se generaron en el Mac, nunca pasaron por el área de salidas ni por ningún commit, y la carpeta `private/` está ignorada por git. Tienen cuentas, 11 meses de 2026 con desglose, 3 totales históricos de 2025 y 3 objetivos.
- Supuestos al leer la hoja con el conector de Drive: (1) las filas TOTAL DEUDA, PATRIMONIO TOTAL e INCREMENTO quedaban fuera del rango que devuelve el conector, así que el patrimonio esperado se tomó de las pestañas OBJETIVOS y EVOLUCION TOTAL (la hoja) y los incrementos se calcularon con esos patrimonios; (2) los nombres de los objetivos aparecían cortados ("Objetivo a corto p…"), se importaron como "Objetivo a corto/medio/largo plazo" (se pueden renombrar en la app); (3) diciembre de 2026 no tiene datos y no se importa.
- El escaneo detectó dos importes de ejemplo de los tests/specs que coincidían con cifras reales (un saldo de enero y el total de liquidez de noviembre). Se sustituyeron por valores inventados en el código, los tests, los informes y los documentos, y el commit de la iteración 1 (que aún no se había subido) se reconstruyó con los textos corregidos. Los objetos del commit antiguo siguen en `.git` hasta que git los limpie, pero ningún commit alcanzable los contiene.
- `no-real-data.mjs` ignora los importes redondos (100, 500…, que aparecen en cualquier dato inventado) y los volcados de datos inventados (`golden-*.json`, copia de la versión `acbd4c9`).
