/**
 * csvSheet.js - Pure helpers mapping between sheet cell data and CSV rows.
 * Kept free of DOM/worker access so it can be unit tested.
 */
import { CellHelpers } from '../engine/utils/CellHelpers.js';

/**
 * Builds a 2D array covering the used range A1..(maxRow,maxCol) of the sheet.
 * The used range always starts at A1 (like Excel/Sheets CSV export), so
 * leading blank rows/columns are preserved as empty fields.
 *
 * Formula cells are exported as their computed value (getComputedValue),
 * plain cells as their raw value.
 *
 * @param {Object<string, {value:any, formula?:boolean}>} cells - FileManager cell map
 * @param {(cellId:string) => any} getComputedValue - computed value for formula cells
 * @returns {string[][]}
 */
export function buildExportRows(cells, getComputedValue) {
  let maxRow = -1;
  let maxCol = -1;
  const entries = [];
  for (const [cellId, cell] of Object.entries(cells || {})) {
    if (!cell) continue;
    const raw = cell.value;
    if (raw === undefined || raw === null || raw === '') continue;
    const coords = CellHelpers.parseCellRef(cellId);
    if (!coords) continue;
    const isFormula = cell.formula || String(raw).startsWith('=');
    let value = isFormula ? getComputedValue(cellId) : raw;
    if (value === undefined || value === null) value = '';
    entries.push({ row: coords.row, col: coords.col, value: String(value) });
    if (coords.row > maxRow) maxRow = coords.row;
    if (coords.col > maxCol) maxCol = coords.col;
  }
  if (maxRow < 0) return [];
  const rows = Array.from({ length: maxRow + 1 }, () => Array(maxCol + 1).fill(''));
  for (const { row, col, value } of entries) rows[row][col] = value;
  return rows;
}

/**
 * Maps parsed CSV rows onto cell ids starting at (startRow, startCol).
 * Fields falling outside the grid bounds are dropped and counted.
 * Empty fields are skipped (they do not clear existing cells).
 *
 * @param {string[][]} rows
 * @param {{startRow:number, startCol:number, maxRows:number, maxCols:number}} opts (0-based)
 * @returns {{updates: Array<{cellId:string, value:string}>, dropped: number}}
 */
export function buildImportUpdates(rows, { startRow = 0, startCol = 0, maxRows, maxCols }) {
  const updates = [];
  let dropped = 0;
  rows.forEach((fields, r) => {
    fields.forEach((value, c) => {
      if (value === '') return;
      const row = startRow + r;
      const col = startCol + c;
      if (row >= maxRows || col >= maxCols) {
        dropped++;
        return;
      }
      updates.push({ cellId: CellHelpers.buildCellId(row, col), value });
    });
  });
  return { updates, dropped };
}

/**
 * Turns a spreadsheet name into a safe download file name ending in .csv
 * @param {string} name
 * @returns {string}
 */
export function csvFileName(name) {
  const base = String(name || 'spreadsheet').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim() || 'spreadsheet';
  return base.toLowerCase().endsWith('.csv') ? base : `${base}.csv`;
}
