import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SortRangeCommand } from '../../../js/history/commands/SortRangeCommand.js';

function makeFileManager(initial) {
  const cells = JSON.parse(JSON.stringify(initial));
  const styles = {};
  return {
    cells,
    getRawCellValue: vi.fn(id => cells[id]?.value ?? ''),
    getCellStyle: vi.fn(id => cells[id]?.style ?? null),
    getCellRichText: vi.fn(id => cells[id]?.richText ?? null),
    updateCellData: vi.fn((id, v) => { cells[id] = { ...(cells[id] || {}), value: v }; }),
    updateCellFormat: vi.fn((id, s) => { cells[id] = { ...(cells[id] || {}), style: s }; }),
    updateCellRichText: vi.fn((id, r) => { cells[id] = { ...(cells[id] || {}), richText: r }; }),
    styleManager: styles
  };
}

const bold = { font: { bold: true } };

describe('SortRangeCommand', () => {
  let fm;
  let worker;
  let initial;

  beforeEach(() => {
    initial = {
      A1: { value: 'header-outside' },
      A2: { value: 'c' }, B2: { value: '=A2*2', style: bold },
      A3: { value: 'a' }, B3: { value: 'x', richText: [{ start: 0, end: 1, styleId: 's1' }] },
      A4: { value: 'b' }, B4: { value: '=$A$1' },
      C3: { value: 'outside-col' },
      A5: { value: 'below-outside' }
    };
    fm = makeFileManager(initial);
    worker = { postMessage: vi.fn() };
  });

  const range = { minRow: 2, maxRow: 4, minCol: 0, maxCol: 1 };
  const order = [1, 2, 0]; // a, b, c

  it('validates order length', () => {
    expect(() => new SortRangeCommand({ range, order: [0], fileManager: fm, formulaWorker: worker })).toThrow();
  });

  it('moves rows with values, styles, rich text and adjusts relative refs', () => {
    const cmd = new SortRangeCommand({ range, order, fileManager: fm, formulaWorker: worker });
    cmd.execute();

    expect(fm.cells.A2.value).toBe('a');
    expect(fm.cells.B2.value).toBe('x');
    expect(fm.cells.B2.style).toBeNull();
    expect(fm.cells.B2.richText).toEqual([{ start: 0, end: 1, styleId: 's1' }]);

    expect(fm.cells.A3.value).toBe('b');
    expect(fm.cells.B3.value).toBe('=$A$1'); // absolute ref unchanged
    expect(fm.cells.B3.richText).toBeNull();

    expect(fm.cells.A4.value).toBe('c');
    expect(fm.cells.B4.value).toBe('=A4*2'); // relative ref shifted by +2 rows
    expect(fm.cells.B4.style).toEqual(bold);

    // Untouched outside the range
    expect(fm.cells.A1.value).toBe('header-outside');
    expect(fm.cells.A5.value).toBe('below-outside');
    expect(fm.cells.C3.value).toBe('outside-col');
    const touched = fm.updateCellData.mock.calls.map(c => c[0]);
    expect(touched.every(id => ['A2', 'A3', 'A4', 'B2', 'B3', 'B4'].includes(id))).toBe(true);

    // Worker notified through the standard UpdateCellsCommand path
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'setFormula', payload: { cellId: 'B4', formulaString: '=A4*2' } });
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'setCellValue', payload: { cellId: 'A2', value: 'a' } });
  });

  it('undo restores the original state', () => {
    const cmd = new SortRangeCommand({ range, order, fileManager: fm, formulaWorker: worker });
    cmd.execute();
    cmd.undo();
    for (const id of ['A2', 'A3', 'A4', 'B2', 'B3', 'B4']) {
      expect(fm.cells[id].value).toBe(initial[id].value);
      expect(fm.cells[id].style ?? null).toEqual(initial[id].style ?? null);
      expect(fm.cells[id].richText ?? null).toEqual(initial[id].richText ?? null);
    }
  });

  it('identity order is a no-op', () => {
    const cmd = new SortRangeCommand({ range, order: [0, 1, 2], fileManager: fm, formulaWorker: worker });
    expect(cmd.isNoop()).toBe(true);
    cmd.execute();
    expect(fm.updateCellData).not.toHaveBeenCalled();
  });

  it('moves blank cells into place (clears destination)', () => {
    fm = makeFileManager({ A1: { value: '' }, A2: { value: 'z' } });
    const cmd = new SortRangeCommand({ range: { minRow: 1, maxRow: 2, minCol: 0, maxCol: 0 }, order: [1, 0], fileManager: fm, formulaWorker: worker });
    cmd.execute();
    expect(fm.cells.A1.value).toBe('z');
    expect(fm.cells.A2.value).toBe('');
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'clearCell', payload: { cellId: 'A2' } });
  });
});
