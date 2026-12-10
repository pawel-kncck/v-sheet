import { describe, it, expect, vi } from 'vitest';
import { EnterMode } from '../../js/modes/EnterMode.js';
import { INTENTS, createDeleteContext } from '../../js/modes/Intents.js';

function createMode({ value = 'Test', cursor = value.length, selection = false } = {}) {
  const editorManager = {
    deleteBackward: vi.fn(() => true),
    getValue: vi.fn(() => value),
    getCursorPosition: vi.fn(() => cursor),
    hasSelection: vi.fn(() => selection),
  };
  const mode = new EnterMode({
    editorManager,
    selectionManager: {},
    historyManager: {},
    switchMode: vi.fn(),
  });
  return { mode, editorManager };
}

describe('EnterMode DELETE intent', () => {
  it('Delete at the end of the text removes the last character (Scenario 4.2)', () => {
    const { mode, editorManager } = createMode();
    const handled = mode.handleIntent(INTENTS.DELETE, createDeleteContext('Delete'));
    expect(handled).toBe(true);
    expect(editorManager.deleteBackward).toHaveBeenCalledTimes(1);
  });

  it('Delete with text after the caret is a normal forward delete (browser)', () => {
    const { mode, editorManager } = createMode({ cursor: 0 });
    expect(mode.handleIntent(INTENTS.DELETE, createDeleteContext('Delete'))).toBe(false);
    expect(editorManager.deleteBackward).not.toHaveBeenCalled();
  });

  it('Delete with a selection is left to the browser', () => {
    const { mode, editorManager } = createMode({ selection: true });
    expect(mode.handleIntent(INTENTS.DELETE, createDeleteContext('Delete'))).toBe(false);
    expect(editorManager.deleteBackward).not.toHaveBeenCalled();
  });

  it('Backspace is left to the contenteditable', () => {
    const { mode, editorManager } = createMode();
    expect(mode.handleIntent(INTENTS.DELETE, createDeleteContext('Backspace'))).toBe(false);
    expect(editorManager.deleteBackward).not.toHaveBeenCalled();
  });
});
