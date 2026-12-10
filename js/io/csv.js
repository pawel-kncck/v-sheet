/**
 * csv.js - Pure RFC 4180 CSV parsing/serialization (no DOM, no dependencies).
 *
 * parseCsv(text, { delimiter? }) -> string[][]
 *   - Quoted fields, escaped quotes (""), delimiters and newlines inside quotes
 *   - CRLF, LF and lone CR line endings
 *   - A single trailing newline does not create an extra empty row
 *   - Leading UTF-8 BOM is stripped
 *   - If no delimiter is given, auto-detects ',' vs ';' vs '\t' (see detectDelimiter)
 *
 * toCsv(rows, { delimiter? }) -> string
 *   - Fields containing the delimiter, '"', CR or LF (or leading/trailing spaces)
 *     are quoted; quotes are doubled. Rows joined with CRLF (RFC 4180).
 */

const CANDIDATES = [',', ';', '\t'];

/**
 * Picks the candidate delimiter that occurs most often outside quotes in the
 * first few lines. Ties / no occurrences fall back to ','.
 * @param {string} text
 * @returns {string}
 */
export function detectDelimiter(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  let lines = 0;
  // Scan at most ~10 logical lines / 64KB - cheap
  const limit = Math.min(text.length, 65536);
  for (let i = 0; i < limit; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes; // "" toggles twice -> no net change, which is correct
    } else if (!inQuotes) {
      if (ch === '\n') {
        lines++;
        if (lines >= 10) break;
      } else if (ch in counts) {
        counts[ch]++;
      }
    }
  }
  let best = ',';
  for (const c of CANDIDATES) {
    if (counts[c] > counts[best]) best = c;
  }
  return best;
}

/**
 * @param {string} text
 * @param {{delimiter?: string}} [options]
 * @returns {string[][]}
 */
export function parseCsv(text, options = {}) {
  if (text == null) return [];
  text = String(text);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (text.length === 0) return [];

  const delimiter = options.delimiter || detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      // Opening quote (lenient: also accepted mid-field)
      inQuotes = true;
      i++;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
      i++;
    } else if (ch === '\r' || ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
    } else {
      field += ch;
      i++;
    }
  }

  // Final record (only if the text did not end with a newline)
  const endedWithNewline = text[n - 1] === '\n' || text[n - 1] === '\r';
  if (!endedWithNewline || inQuotes || field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * @param {Array<Array<any>>} rows
 * @param {{delimiter?: string}} [options]
 * @returns {string}
 */
export function toCsv(rows, options = {}) {
  const delimiter = options.delimiter || ',';
  return (rows || [])
    .map(row =>
      (row || [])
        .map(value => {
          const s = value === null || value === undefined ? '' : String(value);
          const needsQuotes =
            s.includes(delimiter) ||
            s.includes('"') ||
            s.includes('\n') ||
            s.includes('\r') ||
            /^\s|\s$/.test(s);
          return needsQuotes ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(delimiter)
    )
    .join('\r\n');
}
