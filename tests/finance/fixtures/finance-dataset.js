// Conjunto inventado de la Fase 2. "Hoy" en los tests de Finanzas = 2026-04-15 (abril es el mes actual).
// Ningún importe de este fichero es un dato real del usuario.
const ACCOUNTS = [
  { id: 'bank',        name: 'Banco Uno',        group: 'liquidity',   linked: false },
  { id: 'broker-cash', name: 'Efectivo bróker',  group: 'liquidity',   linked: false },
  { id: 'cash',        name: 'Efectivo',         group: 'liquidity',   linked: false },
  { id: 'gold',        name: 'Oro físico',       group: 'investments', linked: false },
  { id: 'etf',         name: 'Fondo indexado',   group: 'investments', linked: false },
  { id: 'crypto',      name: 'Cripto',           group: 'investments', linked: false },
  { id: 'loan',        name: 'Préstamo coche',   group: 'debt',        linked: false }
];
const MONTHS = {
  '2026-01': { bank: 1000.10, 'broker-cash': 500.20, cash: 200, gold: 3000, etf: 4000, crypto: 800, loan: 500 },
  '2026-02': { bank: 1100, 'broker-cash': 450, cash: 200, gold: 3100, etf: 4200, crypto: 650, loan: 450 },
  '2026-03': { bank: 900, 'broker-cash': 300, gold: 3050, etf: 4100, crypto: 0, loan: 400 }   // "cash" vacío: cuenta como 0
};
const HISTORY_TOTALS = { '2025-11': 9000, '2025-12': 10000 };   // meses sin desglose
const FINANCE = { version: 1, accounts: ACCOUNTS, months: MONTHS, historyTotals: HISTORY_TOTALS, goals: [], fx: null };
const FIN_NOW = '2026-04-15T12:00:00';
// Cifras esperadas (calculadas a mano):
//   ene: liquidez 1700,30 · inversiones 7800 · deuda 500 · patrimonio 9000,30 · incremento vs dic-2025 (10000) = -9,997 % -> "-10,00%"
//   feb: 1750 · 7950 · 450 · 9250 · +2,77%     mar: 1200 · 7150 · 400 · 7950 · -14,05% · liquidez 15,09%
//   dic-2025 vs nov-2025: +11,11%
module.exports = { ACCOUNTS, MONTHS, HISTORY_TOTALS, FINANCE, FIN_NOW, clone: (o) => JSON.parse(JSON.stringify(o)) };
