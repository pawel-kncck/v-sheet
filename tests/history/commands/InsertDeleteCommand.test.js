import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InsertDeleteCommand } from '../../../js/history/commands/InsertDeleteCommand.js';

function makeFileManager(data) {
  return {
    currentFile: { data },
    markAsModified: vi.fn(),
    queueAutosave: vi.fn(),
  };
}

const renderer = {
  ROWS: 5,
  COLS: 4,
  DEFAULT_COL_WIDTH: 100,
  DEFAULT_ROW_HEIGHT: 20,
  columnWidths: [100, 100, 100, 100],
  rowHeights: [20, 20, 20, 20, 20],
};

describe('InsertDeleteCommand', () => {
  let data, fm, reload;

  beforeEach(() => {
    data = {
      cells: {
        A1: { value: '1', formula: false, styleId: 's1' },
        A2: { value: '2', formula: false, richText: [{ start: 0, end: 1, styleId: 's2' }] },
        A3: { value: '=A1+A2', formula: true },
        B5: { value: 'edge', formula: false },
      },
      columnWidths: [50, 60, 70, 80],
      rowHeights: [10, 11, 12, 13, 14],
    };
    fm = makeFileManager(data);
    reload = vi.fn();
  });

  const make = (opts) => new InsertDeleteCommand({ fileManager: fm, renderer, reload, ...opts });

  it('inserts a row: shifts cells, rewrites formulas, shifts row heights', () => {
    const cmd = make({ type: 'insert', axis: 'row', index: 1 });
    cmd.execute();
    const cells = fm.currentFile.data.cells;
    expect(cells.A1).toEqual({ value: '1', formula: false, styleId: 's1' });
    expect(cells.A2).toBeUndefined();
    expect(cells.A3.richText).toEqual([{ start: 0, end: 1, styleId: 's2' }]);
    expect(cells.A4.value).toBe('=A1+A3');
    // B5 pushed past the 5-row edge -> dropped
    expect(cells.B6).toBeUndefined();
    expect(cells.B5).toBeUndefined();
    expect(fm.currentFile.data.rowHeights).toEqual([10, 20, 11, 12, 13]);
    expect(reload).toHaveBeenCalledWith(fm.currentFile.data);
    expect(fm.markAsModified).toHaveBeenCalled();
  });

  it('undo restores the exact previous state, including dropped edge content', () => {
    const before = JSON.parse(JSON.stringify(data));
    const cmd = make({ type: 'insert', axis: 'row', index: 0, count: 2 });
    cmd.execute();
    cmd.undo();
    expect(fm.currentFile.data.cells).toEqual(before.cells);
    expect(fm.currentFile.data.rowHeights).toEqual(before.rowHeights);
    expect(fm.currentFile.data.columnWidths).toEqual(before.columnWidths);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('redo after undo produces the same result', () => {
    const cmd = make({ type: 'insert', axis: 'row', index: 1 });
    cmd.execute();
    const afterFirst = JSON.parse(JSON.stringify(fm.currentFile.data));
    cmd.undo();
    cmd.execute();
    expect(fm.currentFile.data).toEqual(afterFirst);
  });

  it('deletes a row: removes cells, #REF! for deleted refs, shifts up', () => {
    const cmd = make({ type: 'delete', axis: 'row', index: 1 });
    cmd.execute();
    const cells = fm.currentFile.data.cells;
    expect(cells.A2.value).toBe('=A1+#REF!');
    expect(cells.B4.value).toBe('edge');
    expect(cells.A3).toBeUndefined();
    expect(fm.currentFile.data.rowHeights).toEqual([10, 12, 13, 14, 20]);
  });

  it('inserts a column: shifts cells and column widths', () => {
    const cmd = make({ type: 'insert', axis: 'col', index: 0 });
    cmd.execute();
    const cells = fm.currentFile.data.cells;
    expect(cells.B1.styleId).toBe('s1');
    expect(cells.B3.value).toBe('=B1+B2');
    expect(cells.C5.value).toBe('edge');
    expect(fm.currentFile.data.columnWidths).toEqual([100, 50, 60, 70]);
  });

  it('deletes a column', () => {
    const cmd = make({ type: 'delete', axis: 'col', index: 0 });
    cmd.execute();
    const cells = fm.currentFile.data.cells;
    expect(cells.A5.value).toBe('edge');
    expect(cells.A1).toBeUndefined();
    expect(fm.currentFile.data.columnWidths).toEqual([60, 70, 80, 100]);
    cmd.undo();
    expect(fm.currentFile.data.cells.A3.value).toBe('=A1+A2');
  });

  it('falls back to renderer sizes when file has none, and undo removes them', () => {
    delete data.rowHeights;
    const cmd = make({ type: 'insert', axis: 'row', index: 0 });
    cmd.execute();
    expect(fm.currentFile.data.rowHeights).toEqual([20, 20, 20, 20, 20]);
    cmd.undo();
    expect(fm.currentFile.data.rowHeights).toBeUndefined();
  });

  it('is a no-op without a current file', () => {
    const cmd = new InsertDeleteCommand({
      type: 'insert', axis: 'row', index: 0, fileManager: { currentFile: null }, renderer, reload,
    });
    expect(() => { cmd.execute(); cmd.undo(); }).not.toThrow();
    expect(reload).not.toHaveBeenCalled();
  });
});
