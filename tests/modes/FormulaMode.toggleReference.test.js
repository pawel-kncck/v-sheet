import { describe, it, expect, beforeEach } from 'vitest';
import { FormulaMode } from '../../js/modes/FormulaMode.js';
import { INTENTS } from '../../js/modes/Intents.js';

/**
 * Minimal fake of EditorManager's text API. Like the real contenteditable
 * editor, setValue() replaces the text node and so drops the caret to 0.
 */
function createFakeEditor(initial = '') {
  return {
    value: initial,
    cursor: initial.length,
    getValue() { return this.value; },
    setValue(v) { this.value = v; this.cursor = 0; },
    getCursorPosition() { return this.cursor; },
    setCursorPosition(p) { this.cursor = p; },
  };
}

describe('FormulaMode F4 (TOGGLE_REFERENCE)', () => {
  let editor;
  let mode;

  const setup = (formula, cursor = formula.length) => {
    editor = createFakeEditor(formula);
    editor.cursor = cursor;
    mode = new FormulaMode({ editorManager: editor, selectionManager: {}, historyManager: {}, switchMode: () => {} });
  };

  const f4 = () => mode.handleIntent(INTENTS.TOGGLE_REFERENCE, null);

  beforeEach(() => setup('=A1'));

  it('cycles a single reference through the full cycle on repeated F4', () => {
    setup('=$A$1');
    const seen = [];
    for (let i = 0; i < 4; i++) {
      expect(f4()).toBe(true);
      seen.push(editor.value);
    }
    expect(seen).toEqual(['=A$1', '=$A1', '=A1', '=$A$1']);
  });

  it('cycles a range reference through the full cycle on repeated F4', () => {
    setup('=B1:B3');
    const seen = [];
    for (let i = 0; i < 4; i++) {
      f4();
      seen.push(editor.value);
    }
    expect(seen).toEqual(['=$B$1:$B$3', '=B$1:B$3', '=$B1:$B3', '=B1:B3']);
  });

  it('leaves the caret at the end of the cycled reference', () => {
    setup('=A1+B2', 3); // caret right after A1
    f4();
    expect(editor.value).toBe('=$A$1+B2');
    expect(editor.cursor).toBe(5);
    f4();
    expect(editor.value).toBe('=A$1+B2');
    expect(editor.cursor).toBe(4);
  });
});
