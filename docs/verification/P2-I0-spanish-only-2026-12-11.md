# Verificación — Fase 2, iteración 0: App solo en español (11/12/2026)

Resultado: **verificada** (5 de 6 criterios nuevos ejecutados y en verde; ningún criterio humano nuevo en esta iteración; `AC-UC04-6` de la Fase 1 sigue pendiente de juicio humano).

| Criterio | Tipo | Resultado | Evidencia |
|---|---|---|---|
| AC-UC14-1 | executable | PASS | `node tests/app/spanish.test.js`: sin `#lang-toggle`, `#lang-btn-es`, `#lang-btn-en` ni botón "EN"/"ES" |
| AC-UC14-2 | executable | PASS | con `tradelog_lang='en'` los textos de las tres pestañas son idénticos a `'es'`; fecha en español; `html lang="es"` |
| AC-UC14-3 | executable | PASS | formatos (`fmt`, `formatDate`, `fmtPrice`) + motor 15 PASS, diálogo 14 PASS, historial 11 PASS (comparan con la referencia `golden-8f58390`) |
| AC-UC14-4 | inspection | PASS | sin `I18N.en`, `'en-US'`, `lang === 'en'`, `applyLanguage('…')`, `lang-btn` ni `tradelog_lang`; `Object.keys(I18N)` = `['es']`; `applyLanguage.length === 0` |
| AC-UC14-5 | executable | PASS | la clave de idioma ausente sigue ausente y `'en'` sigue `'en'` tras usar la app y exportar |
| AC-UC14-6 | executable | PASS | "AVWAP Bounce", "ema pullback", "Momentum Breakout" se ven como "Rebote AVWAP", "Pullback EMA", "Rotura Momentum"; sin duplicados en las sugerencias |
| NEG6 | negative | PASS | copia antigua con `lang`, idioma inventado `xx`, sin `console.error` |
| AC-UC05-7 (reformulado) | executable | PASS | `history.test.js`: textos nuevos presentes y sin marcadores `{…}` sin sustituir |
| AC-UC04-6 (reformulado) | human | PENDIENTE | juicio de una persona; material regenerado en `tests/capital-history/shots/texts-es.txt` |

Visual: cabecera a 1280 px sin selector; altura 64 px; fecha con borde derecho a 1240 px; botones en una fila (tops 16 a 23 por altura de cada elemento).

Mutantes (4 de 4 detectados): reponer el selector (AC-UC14-1), quitar el reconocimiento de patrones ingleses (AC-UC14-6), escribir la clave de idioma (AC-UC14-5), formato de importes en inglés (AC-UC14-3).

Observación: `tests/capital-history/shots/texts-en.txt` queda en el repositorio como resto (ya no se regenera); la sesión no puede borrar archivos del Mac. Se puede quitar con `git rm tests/capital-history/shots/texts-en.txt`.
