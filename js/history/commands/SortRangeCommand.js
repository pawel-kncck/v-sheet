import { Command } from '../Command.js';
import { UpdateCellsCommand } from './UpdateCellsCommand.js';
import { FormulaAdjuster } from '../../engine/utils/FormulaAdjuster.js';
import { CellHelpers } from '../../engine/utils/CellHelpers.js';

// Rows are 1-based (selection coords / cell IDs); CellHelpers expects 0-based.
const toCellId = (row, col) => CellHelpers.buildCellRef(row - 1, col);

/**
 * SortRangeCommand - Reorders whole rows inside a rectangular range.
 *
 * Only cells inside the range are touched. For every cell the value/formula,
 * cell style and rich text move together. Relative references in moved
 * formulas are shifted by the row offset (same as copy/paste, via
 * FormulaAdjuster). Applying the changes is delegated to UpdateCellsCommand,
 * so FileManager, the formula worker and the renderer are updated exactly as
 * for paste, and undo restores the captured snapshot.
 */
export class SortRangeCommand extends Command {
  /**
   * @param {Object} params
   * @param {{minRow:number,maxRow:number,minCol:number,maxCol:number}} params.range
   *   Rows are 1-based (as in cell IDs / SelectionManager), columns 0-based.
   * @param {number[]} params.order - order[i] = original row index (0-based within
   *   the range) that ends up at row position i (see RangeSorter.sortRowOrder).
   * @param {FileManager} params.fileManager
   * @param {Worker} params.formulaWorker
   * @param {GridRenderer} [params.renderer]
   */
  constructor({ range, order, fileManager, formulaWorker, renderer }) {
    super();
    const height = range.maxRow - range.minRow + 1;
    if (!Array.isArray(order) || order.length !== height) {
      throw new Error('SortRangeCommand requires an order with one entry per row');
    }
    this.range = range;
    this.order = order;

    const cellUpdates = this._buildCellUpdates(fileManager);
    this._inner = cellUpdates.length > 0
      ? new UpdateCellsCommand({ cellUpdates, fileManager, formulaWorker, renderer })
      : null;
  }

  /** True when the sort would not change anything. */
  isNoop() {
    return this._inner === null;
  }

  execute() {
    if (this._inner) this._inner.execute();
  }

  undo() {
    if (this._inner) this._inner.undo();
  }

  _buildCellUpdates(fileManager) {
    const { minRow, maxRow, minCol, maxCol } = this.range;

    // Snapshot every cell of the range
    const snapshot = {};
    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        const id = toCellId(row, col);
        const value = fileManager.getRawCellValue(id);
        snapshot[id] = {
          value: value === undefined || value === null ? '' : value,
          style: fileManager.getCellStyle(id) || null,
          richText: fileManager.getCellRichText(id) || null
        };
      }
    }

    const updates = [];
    this.order.forEach((srcIndex, destIndex) => {
      if (srcIndex === destIndex) return;
      const srcRow = minRow + srcIndex;
      const destRow = minRow + destIndex;
      const rowOffset = destRow - srcRow;

      for (let col = minCol; col <= maxCol; col++) {
        const srcId = toCellId(srcRow, col);
        const destId = toCellId(destRow, col);
        const src = snapshot[srcId];
        const old = snapshot[destId];

        let newValue = src.value;
        if (typeof newValue === 'string' && newValue.startsWith('=')) {
          newValue = FormulaAdjuster.adjustFormula(newValue, rowOffset, 0);
        }

        if (newValue === old.value && src.style === old.style && src.richText === old.richText) {
          continue;
        }

        updates.push({
          cellId: destId,
          newValue,
          oldValue: old.value,
          newStyle: src.style,
          oldStyle: old.style,
          newRichText: src.richText,
          oldRichText: old.richText
        });
      }
    });
    return updates;
  }
}
