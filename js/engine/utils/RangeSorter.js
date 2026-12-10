/**
 * RangeSorter
 *
 * Pure helper that computes the new row order for a "sort range" operation.
 * It knows nothing about the grid, the worker or the history system.
 *
 * Ordering (ascending), following Excel / Google Sheets:
 *   numbers < text (case-insensitive) < booleans (FALSE < TRUE) < errors < blanks
 * Descending reverses the order of the non-blank groups, but blanks always
 * stay last. The sort is stable (ties keep their original relative order).
 */

const ERROR_RE = /^#(DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!|ERROR!?|SPILL!|CALC!|CIRCULAR!?)$/i;
const NUMERIC_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

const RANK = { number: 0, text: 1, boolean: 2, error: 3, blank: 4 };

/**
 * Classify a displayed/computed cell value.
 * @param {*} value
 * @returns {{ type: 'number'|'text'|'boolean'|'error'|'blank', key: number|string }}
 */
export function classifyValue(value) {
  if (value === null || value === undefined) return { type: 'blank', key: 0 };
  if (typeof value === 'number') {
    return Number.isFinite(value) ? { type: 'number', key: value } : { type: 'error', key: String(value) };
  }
  if (typeof value === 'boolean') return { type: 'boolean', key: value ? 1 : 0 };

  const str = String(value);
  const trimmed = str.trim();
  if (trimmed === '') return { type: 'blank', key: 0 };
  if (NUMERIC_RE.test(trimmed)) return { type: 'number', key: parseFloat(trimmed) };
  const upper = trimmed.toUpperCase();
  if (upper === 'TRUE') return { type: 'boolean', key: 1 };
  if (upper === 'FALSE') return { type: 'boolean', key: 0 };
  if (ERROR_RE.test(trimmed)) return { type: 'error', key: upper };
  return { type: 'text', key: str.toLowerCase() };
}

/**
 * Compare two values for an ascending sort (blanks handled by caller).
 * @returns {number}
 */
export function compareValues(a, b) {
  const ca = classifyValue(a);
  const cb = classifyValue(b);
  if (ca.type !== cb.type) return RANK[ca.type] - RANK[cb.type];
  if (ca.type === 'text') return ca.key < cb.key ? -1 : ca.key > cb.key ? 1 : 0;
  if (ca.type === 'error') return 0; // errors are not ordered among themselves
  return ca.key - cb.key;
}

/**
 * Compute the sorted row order.
 *
 * @param {Array<*>} keyValues - Display value of the key column for each row,
 *   in original order (index 0 = first row of the range).
 * @param {'asc'|'desc'} [direction='asc']
 * @returns {number[]} order - order[i] is the original index of the row that
 *   ends up at position i.
 */
export function sortRowOrder(keyValues, direction = 'asc') {
  const sign = direction === 'desc' ? -1 : 1;
  const indexed = keyValues.map((value, index) => ({
    value,
    index,
    blank: classifyValue(value).type === 'blank'
  }));

  indexed.sort((a, b) => {
    if (a.blank !== b.blank) return a.blank ? 1 : -1;
    if (!a.blank) {
      const cmp = compareValues(a.value, b.value) * sign;
      if (cmp !== 0) return cmp;
    }
    return a.index - b.index; // stability
  });

  return indexed.map(item => item.index);
}

export const RangeSorter = { classifyValue, compareValues, sortRowOrder };
