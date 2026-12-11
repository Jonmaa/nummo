# nummo

Finanzas personales y diario de trading en un único archivo HTML, sin backend ni proceso de build. *Nummus* es «moneda» en latín.

## Descripción

nummo es una aplicación web de una sola página con dos áreas:

- **Finanzas**: tu patrimonio mes a mes, repartido en cuentas de liquidez, inversiones y deuda.
- **Trading**: tu diario de operaciones, con estadísticas y calendario.

No requiere servidor ni instalación. Todos los datos se guardan en tu navegador.

## Características

### Finanzas

- **Patrimonio**: una tabla del año con todas tus cuentas, agrupadas en Liquidez, Inversiones y Deuda. Muestra el total de cada grupo, el patrimonio total y el incremento mensual en %. Los importes van con dos decimales y la cabecera indica que son euros. Para editar un importe, haz clic en su celda.
  - **Empezar <mes>** copia los saldos del último mes, para que solo cambies lo que se ha movido.
  - **Eliminar <mes>** borra el mes más reciente (por ejemplo, uno empezado sin querer). Pide confirmación.
- **Evolución**: gráfico de líneas del patrimonio y una tabla mes a mes con el cambio en € y en %.
- **Inversiones**: gráfico de quesito con el reparto del último mes y una lista con el importe y el % de cada cuenta.
- **Objetivos**: metas de patrimonio por año con su progreso.
- **Gestionar cuentas**: crear, renombrar, cambiar de grupo o borrar cuentas.

### IBKR actualiza Trading

La cuenta de Inversiones llamada **IBKR** está vinculada con Trading de forma automática, sin ninguna casilla. Cuando cambias su importe en el **último mes con datos**, el capital de Trading se actualiza:

1. El importe en euros se pasa a dólares con el tipo USD→EUR del día, que se pide al BCE.
2. Se guarda un ajuste de capital en Trading, igual que con «Actualizar capital».

Los meses anteriores, guardar el mismo importe o vaciar la celda no cambian Trading. Si no hay conexión, se usa el último tipo conocido. Si no hay ninguno, el cambio queda pendiente y se completa solo al volver la conexión (o con «Reintentar»). Trading nunca escribe en Finanzas.

### Trading

- **Registro de operaciones**: fecha, símbolo, dirección (long/short), patrón/setup, precio de entrada, stop, salida, P&L y notas de gestión/emociones.
- **Capturas de gráfico**: sube una imagen o pégala directamente con `Ctrl+V` / `⌘V`. Por ejemplo, cópiala desde TradingView con el icono de cámara → «Copiar imagen». Se comprimen al guardarlas. Las guardadas con versiones antiguas se comprimen una sola vez al abrir la app.
- **Rendimiento**: capital inicial y actual, rentabilidad YTD y mensual, win rate, racha actual, desglose mensual y curva de equidad, en $ o en múltiplos R.
- **Calendario**: vista mensual con el resultado de cada día y un resumen semanal.

### General

- **Copia de seguridad**: un solo botón con dos opciones. **Descargar copia** guarda Trading y Finanzas en un archivo JSON. **Restaurar desde archivo…** carga una copia y pide confirmación. Las copias de la versión anterior (Trading Diary) se siguen pudiendo importar.
- **Ocultar importes**: el botón del ojo oculta todas las cantidades.
- **Solo en español**: la interfaz, los importes (1.234,56) y las fechas (dd/mm/aa).

## Uso

1. Descarga o clona este repositorio.
2. Abre `journal.html` en tu navegador (doble clic, o `open journal.html`).
3. Usa **Copia de seguridad → Descargar copia** de vez en cuando para guardar tus datos.

No hace falta instalar dependencias ni levantar ningún servidor.

## Estructura del proyecto

```
journal.html   → HTML + CSS + JavaScript de toda la aplicación
tests/         → pruebas automáticas con Playwright (Node 18+)
docs/          → requisitos, especificaciones y verificaciones por iteración
```

Las únicas dependencias externas son las tipografías (Manrope e IBM Plex Mono), que se cargan desde Google Fonts.

## Pruebas

Las pruebas necesitan Playwright con Chromium. Cada archivo se ejecuta por separado, por ejemplo:

```
node tests/finance/link.test.js
```

## Datos y privacidad

Todos los datos (operaciones, capital, capturas y Finanzas) se guardan solo en tu navegador, en `localStorage` e IndexedDB. La única petición de red es la del tipo de cambio USD→EUR a `api.frankfurter.dev`, que no envía ningún importe ni dato tuyo y se hace solo al actualizar IBKR. Si limpias los datos del navegador o cambias de navegador o de equipo, se pierden. Por eso conviene descargar copias periódicamente.
