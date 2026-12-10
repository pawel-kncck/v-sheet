/**
 * Editing started from the formula bar must leave focus in the formula bar,
 * and Enter/Escape there must go through the active mode.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EditMode } from '../../js/modes/EditMode.js';
import { FormulaMode } from '../../js/modes/FormulaMode.js';
import { ReadyMode } from '../../js/modes/ReadyMode.js';
import { INTENTS, createEditStartContext } from '../../js/modes/Intents.js';

function createContext() {
  const editorManager = {
    startEdit: vi.fn(),
    focus: vi.fn(),
    setCursorPosition: vi.fn(),
    getValue: vi.fn(() => ''),
    getActiveStyle: vi.fn(() => null),
  };
  return {
    editorManager,
    selectionManager: {
      getActiveCellId: vi.fn(() => 'A1'),
      _fillHandle: null,
    },
    historyManager: {},
    fileManager: {
      getRawCellValue: vi.fn(() => ''),
      getCellRichText: vi.fn(() => null),
      getCellStyle: vi.fn(() => null),
      styleManager: null,
    },
    switchMode: vi.fn(),
    updateModeDisplay: vi.fn(),
    updateToolbarState: vi.fn(),
  };
}

describe('Edit modes entered from the formula bar', () => {
  let ctx;

  beforeEach(() => {
    vi.useFakeTimers();
    ctx = createContext();
  });

  it('ReadyMode forwards the EDIT_START source to the edit mode', () => {
    const ready = new ReadyMode(ctx);
    ready._getActiveCellId = () => 'A1';
    ready._getCellValue = () => 'Original';
    ready.handleIntent(INTENTS.EDIT_START, createEditStartContext('formulaBar'));
    expect(ctx.switchMode).toHaveBeenCalledWith('edit', expect.objectContaining({
      cellId: 'A1', initialValue: 'Original', source: 'formulaBar',
    }));
  });

  it('ReadyMode forwards the source for formula cells too', () => {
    const ready = new ReadyMode(ctx);
    ready._getActiveCellId = () => 'A1';
    ready._getCellValue = () => '=1+2';
    ready.handleIntent(INTENTS.EDIT_START, createEditStartContext('formulaBar'));
    expect(ctx.switchMode).toHaveBeenCalledWith('formula', expect.objectContaining({
      cellId: 'A1', triggerKey: '=1+2', source: 'formulaBar',
    }));
  });

  it('EditMode does not focus the cell editor when started from the formula bar', () => {
    const mode = new EditMode(ctx);
    mode.onEnter({ cellId: 'A1', initialValue: 'Original', source: 'formulaBar' });
    vi.runAllTimers();
    expect(ctx.editorManager.startEdit).toHaveBeenCalledWith(
      'A1', 'Original', null, false, expect.objectContaining({ preserveFocus: true })
    );
    expect(ctx.editorManager.focus).not.toHaveBeenCalled();
  });

  it('EditMode still focuses the cell editor for keyboard/mouse edits', () => {
    const mode = new EditMode(ctx);
    mode.onEnter({ cellId: 'A1', initialValue: 'Original', source: 'keyboard' });
    expect(ctx.editorManager.focus).toHaveBeenCalled();
    expect(ctx.editorManager.startEdit.mock.calls[0][4].preserveFocus).toBe(false);
  });

  it('FormulaMode does not focus or move the caret when started from the formula bar', () => {
    const mode = new FormulaMode(ctx);
    mode.onEnter({ cellId: 'A1', triggerKey: '=1+2', startInEditingState: true, source: 'formulaBar' });
    vi.runAllTimers();
    expect(ctx.editorManager.startEdit.mock.calls[0][4]).toEqual({ preserveFocus: true });
    expect(ctx.editorManager.focus).not.toHaveBeenCalled();
    expect(ctx.editorManager.setCursorPosition).not.toHaveBeenCalled();
  });

  it('FormulaMode still focuses the cell editor for F2', () => {
    const mode = new FormulaMode(ctx);
    mode.onEnter({ cellId: 'A1', triggerKey: '=1+2', startInEditingState: true, source: 'keyboard' });
    vi.runAllTimers();
    expect(ctx.editorManager.focus).toHaveBeenCalled();
    expect(ctx.editorManager.setCursorPosition).toHaveBeenCalledWith(4);
  });
});
