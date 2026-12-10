/**
 * CsvController - wires CSV import/export to the spreadsheet (browser side).
 *
 * Export: used range (A1..last non-empty cell) of the current sheet. Formula
 *   cells export their computed value (as Excel/Sheets do), taken from the
 *   values the formula worker last posted (Spreadsheet.computedValues).
 * Import: parsed values are written starting at the active cell (A1 if none)
 *   as ONE UpdateCellsCommand, so it is a single undo step and flows through
 *   the formula worker. Values starting with '=' become formulas, exactly as
 *   if typed. Empty CSV fields leave existing cells untouched. Fields beyond
 *   the fixed grid are dropped and reported in a notice.
 */
import { parseCsv, toCsv } from './csv.js';
import { buildExportRows, buildImportUpdates, csvFileName } from './csvSheet.js';
import { CellHelpers } from '../engine/utils/CellHelpers.js';
import { UpdateCellsCommand } from '../history/commands/UpdateCellsCommand.js';

export class CsvController {
  /** @param {import('../spreadsheet.js').Spreadsheet} spreadsheet */
  constructor(spreadsheet) {
    this.spreadsheet = spreadsheet;
    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = '.csv,text/csv';
    this.fileInput.id = 'csv-import-input';
    this.fileInput.style.display = 'none';
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files && this.fileInput.files[0];
      if (file) {
        file.text().then(text => this.importText(text));
      }
      this.fileInput.value = ''; // allow re-importing the same file
    });
    document.body.appendChild(this.fileInput);
  }

  openImportDialog() {
    this.fileInput.click();
  }

  /**
   * @param {string} text - CSV text
   * @returns {{imported:number, dropped:number}}
   */
  importText(text) {
    const ss = this.spreadsheet;
    const fm = ss.fileManager;
    if (!fm) return { imported: 0, dropped: 0 };

    const rows = parseCsv(text);
    const activeId = ss.selectionManager.getActiveCellId && ss.selectionManager.getActiveCellId();
    const start = (activeId && CellHelpers.parseCellRef(activeId)) || { row: 0, col: 0 };
    const { updates, dropped } = buildImportUpdates(rows, {
      startRow: start.row,
      startCol: start.col,
      maxRows: ss.renderer.ROWS,
      maxCols: ss.renderer.COLS
    });

    if (updates.length > 0) {
      const cellUpdates = updates.map(({ cellId, value }) => ({
        cellId,
        newValue: value,
        oldValue: fm.getRawCellValue(cellId)
      }));
      ss.historyManager.execute(new UpdateCellsCommand({
        cellUpdates,
        fileManager: fm,
        formulaWorker: ss.formulaWorker,
        renderer: ss.renderer
      }));
    }

    let msg = `Imported ${updates.length} cell${updates.length === 1 ? '' : 's'} from CSV.`;
    if (dropped > 0) {
      msg += ` ${dropped} cell${dropped === 1 ? '' : 's'} outside the ${ss.renderer.COLS}×${ss.renderer.ROWS} grid were dropped.`;
    }
    this._notify(msg, dropped > 0);
    return { imported: updates.length, dropped };
  }

  /** @returns {string} CSV text of the current sheet's used range */
  buildCsv() {
    const ss = this.spreadsheet;
    const cells = ss.fileManager?.currentFile?.data?.cells || {};
    const computed = ss.computedValues || new Map();
    return toCsv(buildExportRows(cells, id => computed.get(id)));
  }

  exportCsv() {
    const csv = this.buildCsv();
    const name = csvFileName(this.spreadsheet.fileManager?.currentFile?.name);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _notify(message, isWarning = false) {
    let el = document.getElementById('csv-notice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'csv-notice';
      el.setAttribute('role', 'status');
      Object.assign(el.style, {
        position: 'fixed', bottom: '40px', left: '50%', transform: 'translateX(-50%)',
        padding: '8px 14px', borderRadius: '4px', color: '#fff', zIndex: '10000',
        fontSize: '13px', boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
      });
      document.body.appendChild(el);
    }
    el.style.background = isWarning ? '#b45309' : '#323232';
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => { el.style.display = 'none'; }, 6000);
  }
}
