import { Command } from '../Command.js';
import { CellHelpers } from '../../engine/utils/CellHelpers.js';
import { rewriteFormula } from '../../engine/utils/StructuralRewriter.js';

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/**
 * InsertDeleteCommand - inserts or deletes rows/columns on the current sheet.
 *
 * Shifts cell entries (value, formula, styleId, richText, ...), shifts
 * columnWidths/rowHeights, rewrites every formula via StructuralRewriter, then
 * asks the host (Spreadsheet) to reload the grid + formula worker.
 *
 * Undo restores an exact snapshot of the cell map and sizes, including
 * content that was pushed past the grid edge (and dropped) on insert.
 */
export class InsertDeleteCommand extends Command {
  /**
   * @param {Object} params
   * @param {'insert'|'delete'} params.type
   * @param {'row'|'col'} params.axis
   * @param {number} params.index - 0-based row/col index
   * @param {number} [params.count=1]
   * @param {FileManager} params.fileManager
   * @param {GridRenderer} [params.renderer] - used for grid size/default sizes
   * @param {Function} params.reload - (data) => void; re-renders grid + reloads worker
   */
  constructor({ type, axis, index, count = 1, fileManager, renderer, reload }) {
    super();
    this.op = { type, axis, index, count };
    this.fileManager = fileManager;
    this.renderer = renderer;
    this.reload = reload;
    this.maxRows = renderer?.ROWS ?? 100;
    this.maxCols = renderer?.COLS ?? 26;
    this._snapshot = null;
  }

  _data() {
    return this.fileManager?.currentFile?.data;
  }

  execute() {
    const data = this._data();
    if (!data) return;

    this._snapshot = {
      cells: clone(data.cells || {}),
      columnWidths: clone(data.columnWidths),
      rowHeights: clone(data.rowHeights),
    };

    data.cells = this._transformCells(data.cells || {});

    if (this.op.axis === 'col') {
      const base = data.columnWidths || this.renderer?.columnWidths;
      if (base) {
        data.columnWidths = this._transformSizes(base, this.maxCols, this.renderer?.DEFAULT_COL_WIDTH ?? 100);
      }
    } else {
      const base = data.rowHeights || this.renderer?.rowHeights;
      if (base) {
        data.rowHeights = this._transformSizes(base, this.maxRows, this.renderer?.DEFAULT_ROW_HEIGHT ?? 20);
      }
    }

    this._commit(data);
  }

  undo() {
    const data = this._data();
    if (!data || !this._snapshot) return;

    data.cells = clone(this._snapshot.cells);
    this._restoreKey(data, 'columnWidths');
    this._restoreKey(data, 'rowHeights');

    this._commit(data);
  }

  _restoreKey(data, key) {
    if (this._snapshot[key] === undefined) {
      delete data[key];
    } else {
      data[key] = clone(this._snapshot[key]);
    }
  }

  _commit(data) {
    this.fileManager.markAsModified?.();
    this.fileManager.queueAutosave?.();
    if (this.reload) this.reload(data);
  }

  /**
   * Returns a new cell map with entries moved and formulas rewritten.
   * @private
   */
  _transformCells(cells) {
    const { type, axis, index, count } = this.op;
    const out = {};
    const limit = axis === 'row' ? this.maxRows : this.maxCols;

    for (const [cellId, cell] of Object.entries(cells)) {
      const parsed = CellHelpers.parseCellRef(cellId);
      if (!parsed) {
        out[cellId] = cell;
        continue;
      }
      const key = axis === 'row' ? 'row' : 'col';
      let pos = parsed[key];
      if (type === 'insert') {
        if (pos >= index) pos += count;
      } else if (pos >= index + count) {
        pos -= count;
      } else if (pos >= index) {
        continue; // deleted
      }
      if (pos >= limit) continue; // pushed off the grid edge

      const next = { ...parsed, [key]: pos };
      const newCell = clone(cell);
      if (newCell && typeof newCell.value === 'string' && newCell.value.startsWith('=')) {
        newCell.value = rewriteFormula(newCell.value, this.op);
      }
      out[CellHelpers.buildCellId(next.row, next.col)] = newCell;
    }
    return out;
  }

  /**
   * Shifts a sizes array (columnWidths / rowHeights), keeping its length fixed.
   * @private
   */
  _transformSizes(sizes, length, defaultSize) {
    const { type, index, count } = this.op;
    const arr = [...sizes];
    while (arr.length < length) arr.push(defaultSize);
    if (type === 'insert') {
      arr.splice(index, 0, ...Array(count).fill(defaultSize));
    } else {
      arr.splice(index, count);
    }
    while (arr.length < length) arr.push(defaultSize);
    return arr.slice(0, length);
  }
}
