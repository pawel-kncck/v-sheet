/**
 * @vitest-environment jsdom
 *
 * While the active cell is being edited from the formula bar, Enter/Escape in
 * the formula input must be handled by the current mode (so it commits through
 * its command and returns to Ready) instead of bypassing it.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FormulaBar } from '../../js/formula-bar.js';
import { INTENTS, COMMIT_MOVES } from '../../js/modes/Intents.js';

describe('FormulaBar Enter/Escape routing', () => {
  let fileManager, spreadsheet, bar, input;

  const keydown = (key, opts = {}) => {
    const e = new KeyboardEvent('keydown', { key, cancelable: true, ...opts });
    input.dispatchEvent(e);
    return e;
  };

  beforeEach(() => {
    document.body.innerHTML = `
      <button id="file-selector-button"></button>
      <span id="current-file-name"></span>
      <div id="file-dropdown" class="hidden">
        <input id="file-search" />
        <button id="new-file-btn"></button>
        <button id="rename-file-btn"></button>
        <button id="delete-file-btn"></button>
        <div id="file-list"></div>
      </div>
      <div id="cell-reference"></div>
      <input id="formula-input" />
    `;
    fileManager = {
      files: [],
      currentFile: null,
      getCurrentFileId: vi.fn(),
      getCurrentFileName: vi.fn(() => 'File'),
      updateCellData: vi.fn(),
    };
    spreadsheet = {
      modeManager: { handleIntent: vi.fn(() => true) },
      editor: { isEditing: true, setValue: vi.fn() },
      setCellValue: vi.fn(),
      getCellValue: vi.fn(() => 'Original'),
    };
    bar = new FormulaBar(fileManager, spreadsheet);
    bar.updateCellReference('A1');
    input = document.getElementById('formula-input');
    spreadsheet.modeManager.handleIntent.mockClear(); // ignore focus-triggered calls
  });

  it('Enter dispatches COMMIT (move down) to the mode manager', () => {
    const e = keydown('Enter');
    expect(e.defaultPrevented).toBe(true);
    expect(spreadsheet.modeManager.handleIntent).toHaveBeenCalledWith(
      INTENTS.COMMIT, { moveDirection: COMMIT_MOVES.DOWN }
    );
    expect(spreadsheet.setCellValue).not.toHaveBeenCalled();
    expect(fileManager.updateCellData).not.toHaveBeenCalled();
  });

  it('Shift+Enter commits without moving', () => {
    keydown('Enter', { shiftKey: true });
    expect(spreadsheet.modeManager.handleIntent).toHaveBeenCalledWith(
      INTENTS.COMMIT, { moveDirection: COMMIT_MOVES.NONE }
    );
  });

  it('Escape dispatches CANCEL and restores the cell value in the input', () => {
    bar.isEditingFormula = true;
    input.value = 'Modified';
    keydown('Escape');
    expect(spreadsheet.modeManager.handleIntent).toHaveBeenCalledWith(INTENTS.CANCEL, null);
    expect(input.value).toBe('Original');
  });

  it('falls back to direct commit when no cell edit is active', () => {
    spreadsheet.editor.isEditing = false;
    input.value = 'Typed';
    keydown('Enter');
    expect(spreadsheet.modeManager.handleIntent).not.toHaveBeenCalled();
    expect(spreadsheet.setCellValue).toHaveBeenCalledWith('A1', 'Typed');
  });
});
