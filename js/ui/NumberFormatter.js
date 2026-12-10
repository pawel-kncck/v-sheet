/**
 * NumberFormatter - pure display-time number formatting.
 *
 * The stored cell value and the value the formula engine sees are never
 * changed; this module only turns a raw/computed value into display text.
 *
 * Format descriptor (stored on the cell style as `style.numberFormat`):
 *   undefined | null | { type: 'general' }        -> value unchanged (default)
 *   { type: 'number',   decimals = 2, thousands = true }   -> 1,234.50
 *   { type: 'percent',  decimals = 2 }                     -> 12.50%  (0.125)
 *   { type: 'currency', decimals = 2, symbol = '$' }       -> $1,234.50 / -$5.00
 *   { type: 'date' }                                       -> YYYY-MM-DD
 *       Accepts a spreadsheet serial number (days since 1899-12-30) or an
 *       ISO date string ("2024-03-05" / "2024-03-05T..."), formatted as ISO date.
 *
 * Non-numeric values (and booleans, empty strings, error strings like
 * "#DIV/0!") pass through unchanged.
 */

const MAX_DECIMALS = 10;

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function clampDecimals(d, fallback = 2) {
  const n = Number.isInteger(d) ? d : fallback;
  return Math.min(MAX_DECIMALS, Math.max(0, n));
}

function formatFixed(n, decimals, thousands) {
  const abs = Math.abs(n).toFixed(decimals);
  let [intPart, frac] = abs.split('.');
  if (thousands) intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body = frac !== undefined ? `${intPart}.${frac}` : intPart;
  // Avoid "-0.00"
  const isNegative = n < 0 && Number(abs) !== 0;
  return { body, isNegative };
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function formatDate(value) {
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(value.trim());
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  }
  const n = toNumber(value);
  if (n === null) return value;
  // Serial: days since 1899-12-30 (Excel/Sheets epoch, accounting for the 1900 leap bug)
  const ms = Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000;
  const d = new Date(ms);
  if (isNaN(d.getTime())) return value;
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * @param {*} value - Raw or computed cell value
 * @param {Object|null|undefined} format - Format descriptor (see header)
 * @returns {*} Display string, or the original value if no formatting applies
 */
export function formatValue(value, format) {
  if (!format || !format.type || format.type === 'general') return value;
  if (typeof value === 'boolean') return value;

  if (format.type === 'date') return formatDate(value);

  const n = toNumber(value);
  if (n === null) return value;

  switch (format.type) {
    case 'number': {
      const { body, isNegative } = formatFixed(n, clampDecimals(format.decimals), format.thousands !== false);
      return isNegative ? `-${body}` : body;
    }
    case 'percent': {
      const { body, isNegative } = formatFixed(n * 100, clampDecimals(format.decimals), false);
      return `${isNegative ? '-' : ''}${body}%`;
    }
    case 'currency': {
      const symbol = format.symbol ?? '$';
      const { body, isNegative } = formatFixed(n, clampDecimals(format.decimals), true);
      return `${isNegative ? '-' : ''}${symbol}${body}`;
    }
    default:
      return value;
  }
}

/**
 * Returns a new descriptor with decimals adjusted by delta (for +/- decimals buttons).
 * General/date formats become a number format first.
 */
export function adjustDecimals(format, delta) {
  const base = format && ['number', 'percent', 'currency'].includes(format.type)
    ? format
    : { type: 'number', decimals: 2, thousands: true };
  const decimals = clampDecimals((Number.isInteger(base.decimals) ? base.decimals : 2) + delta);
  return { ...base, decimals };
}

/** True if a formatted value should be right-aligned (i.e. the raw value is numeric). */
export function isNumericValue(value) {
  return toNumber(value) !== null;
}
