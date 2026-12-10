/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { EditorManager } from '../../js/ui/EditorManager.js';

describe('EditorManager caret placement and deleteBackward', () => {
  let editor;
  let em;

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="grid"><div class="cell" data-id="A1"></div></div>
      <div id="cell-editor" contenteditable="true"></div>`;
    editor = document.getElementById('cell-editor');
    const cell = document.querySelector('[data-id="A1"]');
    const grid = document.getElementById('grid');
    em = new EditorManager({ getCellElement: () => cell, cellGridContainer: grid });
  });

  describe('startEdit', () => {
    it('places the caret at the end synchronously (no deferred move)', () => {
      em.startEdit('A1', 'Hello');
      expect(em.getCursorPosition()).toBe(5);

      // A key handled right after startEdit moves the caret; nothing deferred
      // may move it back afterwards.
      em.setCursorPosition(3);
      return new Promise((resolve) => setTimeout(resolve, 10)).then(() => {
        expect(em.getCursorPosition()).toBe(3);
      });
    });

    it('selects all synchronously when asked', () => {
      em.startEdit('A1', 'Hello', null, true);
      expect(window.getSelection().toString()).toBe('Hello');
    });

    it('leaves the selection alone with preserveFocus', () => {
      const outside = document.createElement('input');
      document.body.appendChild(outside);
      window.getSelection().removeAllRanges();
      em.startEdit('A1', 'Hello', null, false, { preserveFocus: true });
      expect(window.getSelection().rangeCount).toBe(0);
    });
  });

  describe('deleteBackward', () => {
    it('removes the character before the caret', () => {
      em.startEdit('A1', 'Test');
      expect(em.deleteBackward()).toBe(true);
      expect(em.getValue()).toBe('Tes');
      expect(em.getCursorPosition()).toBe(3);
    });

    it('works across formatting spans and drops an emptied span', () => {
      em.startEdit('A1', '');
      editor.innerHTML = 'Hi<span style="font-weight: bold;">X</span>';
      em.setCursorPosition(3);
      em.deleteBackward();
      expect(editor.innerHTML).toBe('Hi');
      expect(em.getCursorPosition()).toBe(2);
    });

    it('deletes the selection when there is one', () => {
      em.startEdit('A1', 'Hello', null, true);
      em.deleteBackward();
      expect(em.getValue()).toBe('');
    });

    it('does nothing at the start of the text', () => {
      em.startEdit('A1', 'Hi');
      em.setCursorPosition(0);
      expect(em.deleteBackward()).toBe(false);
      expect(em.getValue()).toBe('Hi');
    });
  });
});
