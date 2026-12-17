// Форматирование показателей — как в городе (web/js/core/format.js): нет данных ≠ ноль (FR-RULE11), валюта названа (FR-RULE6a).
const NF = new Intl.NumberFormat('ru-RU');

export function num(n) {
  if (n === null || n === undefined) return null;
  return NF.format(n);
}

// валюты без дробной части (Stripe присылает их суммы целыми единицами: 500 JPY — это 500 ¥, а не 5 ¥)
export const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);

export function money(minor, currency = 'USD') {
  if (minor === null || minor === undefined) return null;
  const v = ZERO_DECIMAL.has(String(currency).toUpperCase()) ? minor : minor / 100;
  try {
    // целые суммы — без «,00» в любой валюте, копейки — только у дробных до 100 (одинаково для $ и €, FR-UI32)
    const d = v >= 100 || Number.isInteger(v) ? 0 : 2;
    return new Intl.NumberFormat('ru-RU', { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  } catch { return NF.format(v) + ' ' + currency; }
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
