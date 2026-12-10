import { CellHelpers } from './CellHelpers.js';

/**
 * StructuralRewriter
 *
 * Pure string transform that rewrites cell references in a formula after
 * rows/columns are inserted or deleted (Excel / Google Sheets semantics).
 * Safe to use on the main thread: it never evaluates anything.
 *
 * - References at/after an inserted row/col shift by `count`.
 * - Absolute markers ($) do NOT prevent shifting (they are preserved).
 * - Ranges spanning the insertion point grow.
 * - References to deleted cells become #REF!.
 * - Ranges partly deleted shrink; fully deleted ranges become #REF!.
 * - String literals and function names (e.g. LOG10( ) are never touched.
 *
 * All indices are 0-based (row 0 = "1", col 0 = "A").
 */

export const REF_ERROR = '#REF!';

const IDENT_CHAR = /[A-Za-z0-9_$]/;
const CELL_REF = /^\$?[A-Za-z]+\$?[0-9]+$/;

/**
 * Shift a single coordinate. Returns the new coordinate or null if deleted.
 */
export function shiftIndex(value, { type, index, count }) {
  if (type === 'insert') {
    return value >= index ? value + count : value;
  }
  // delete
  if (value < index) return value;
  if (value >= index + count) return value - count;
  return null;
}

/**
 * Shift a [start, end] interval (start <= end). Returns [newStart, newEnd] or null.
 */
export function shiftInterval(start, end, op) {
  const { type, index, count } = op;
  if (type === 'insert') {
    return [shiftIndex(start, op), shiftIndex(end, op)];
  }
  const delEnd = index + count; // exclusive
  const newStart = start < index ? start : start >= delEnd ? start - count : index;
  const newEnd = end < index ? end : end >= delEnd ? end - count : index - 1;
  if (newEnd < newStart) return null;
  return [newStart, newEnd];
}

function rewriteSingle(refText, op) {
  const p = CellHelpers.parseCellRef(refText);
  if (!p) return refText;
  const key = op.axis === 'row' ? 'row' : 'col';
  const shifted = shiftIndex(p[key], op);
  if (shifted === null) return REF_ERROR;
  if (shifted === p[key]) return refText;
  const next = { ...p, [key]: shifted };
  return CellHelpers.buildCellRef(next.row, next.col, p.colAbs, p.rowAbs);
}

function rewriteRange(startText, endText, op) {
  const a = CellHelpers.parseCellRef(startText);
  const b = CellHelpers.parseCellRef(endText);
  if (!a || !b) return `${startText}:${endText}`;
  const key = op.axis === 'row' ? 'row' : 'col';
  // Normalise order on the affected axis (A5:A1 is legal)
  const swapped = a[key] > b[key];
  const lo = swapped ? b : a;
  const hi = swapped ? a : b;
  const res = shiftInterval(lo[key], hi[key], op);
  if (res === null) return REF_ERROR;
  if (res[0] === lo[key] && res[1] === hi[key]) return `${startText}:${endText}`;
  const newLo = { ...lo, [key]: res[0] };
  const newHi = { ...hi, [key]: res[1] };
  const build = (r) => CellHelpers.buildCellRef(r.row, r.col, r.colAbs, r.rowAbs);
  return swapped ? `${build(newHi)}:${build(newLo)}` : `${build(newLo)}:${build(newHi)}`;
}

/**
 * Rewrites a formula for a structural edit.
 *
 * @param {string} formula - e.g. "=SUM(A1:A10)+B2"
 * @param {{type:'insert'|'delete', axis:'row'|'col', index:number, count?:number}} op
 * @returns {string}
 */
export function rewriteFormula(formula, op) {
  if (typeof formula !== 'string' || !formula.startsWith('=')) return formula;
  const fullOp = { count: 1, ...op };
  if (!(fullOp.count > 0)) return formula;

  const src = formula;
  let out = '';
  let i = 0;
  const n = src.length;

  const readRun = (from) => {
    let j = from;
    while (j < n && IDENT_CHAR.test(src[j])) j++;
    return j;
  };

  while (i < n) {
    const ch = src[i];

    // String literal: copy verbatim (mirrors Tokenizer: backslash escapes)
    if (ch === '"') {
      let j = i + 1;
      while (j < n && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < n) j++;
        j++;
      }
      j = Math.min(j + 1, n);
      out += src.slice(i, j);
      i = j;
      continue;
    }

    const prev = i > 0 ? src[i - 1] : '';
    const startsRun = /[A-Za-z$_0-9.]/.test(ch);
    if (startsRun && !IDENT_CHAR.test(prev) && prev !== '.') {
      const j = readRun(i);
      if (j === i) {
        // '.' or similar
        out += ch;
        i++;
        continue;
      }
      const word = src.slice(i, j);
      // Look ahead (skipping whitespace) for '(' -> function name
      let k = j;
      while (k < n && src[k] === ' ') k++;
      const isFunction = src[k] === '(';

      if (!isFunction && CELL_REF.test(word)) {
        // Range?
        if (src[j] === ':') {
          const j2 = readRun(j + 1);
          const word2 = src.slice(j + 1, j2);
          if (CELL_REF.test(word2)) {
            out += rewriteRange(word, word2, fullOp);
            i = j2;
            continue;
          }
        }
        out += rewriteSingle(word, fullOp);
        i = j;
        continue;
      }
      out += word;
      i = j;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

export default { rewriteFormula, shiftIndex, shiftInterval, REF_ERROR };
