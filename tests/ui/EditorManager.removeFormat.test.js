/**
 * @vitest-environment jsdom
 *
 * Toggling a text-level format OFF when the selection lies inside a single
 * styled span (Edit mode: select "World" in "Hello<b> World</b>", Ctrl+B).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { EditorManager } from '../../js/ui/EditorManager.js';

describe('EditorManager.applyFormatToSelection - toggle off inside a span', () => {
  let editor;
  let em;

  const fakeRenderer = { getCellElement: () => null, cellGridContainer: { focus() {} } };

  /** Selects [start, end) within the given text node. */
  const select = (node, start, end) => {
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };

  /** Returns [{ text, bold }] for each top-level piece of editor content. */
  const pieces = () => Array.from(editor.childNodes).map((n) => ({
    text: n.textContent,
    bold: n.nodeType === Node.ELEMENT_NODE && n.style.fontWeight === 'bold',
  }));

  beforeEach(() => {
    document.body.innerHTML = '<div id="cell-editor" contenteditable="true"></div>';
    editor = document.getElementById('cell-editor');
    em = new EditorManager(fakeRenderer);
    editor.innerHTML = '<span>Hello</span><span style="font-weight: bold;"> World</span>';
  });

  it('removes bold from the selected part of a bold span', () => {
    const boldText = editor.childNodes[1].firstChild; // " World"
    select(boldText, 1, 6); // "World"

    em.applyFormatToSelection({ bold: true });

    expect(editor.textContent).toBe('Hello World');
    expect(pieces()).toEqual([
      { text: 'Hello', bold: false },
      { text: ' ', bold: true },
      { text: 'World', bold: false },
    ]);
  });

  it('removes bold when the whole span text is selected via its text node', () => {
    const boldText = editor.childNodes[1].firstChild;
    select(boldText, 0, 6); // " World"

    em.applyFormatToSelection({ bold: true });

    expect(pieces()).toEqual([
      { text: 'Hello', bold: false },
      { text: ' World', bold: false },
    ]);
  });

  it('keeps other styles on the span when removing bold', () => {
    editor.innerHTML = '<span style="font-weight: bold; font-style: italic;">World</span>';
    select(editor.firstChild.firstChild, 0, 5);

    em.applyFormatToSelection({ bold: true });

    const span = editor.querySelector('span');
    expect(span.textContent).toBe('World');
    expect(span.style.fontWeight).toBe('');
    expect(span.style.fontStyle).toBe('italic');
  });

  it('a second toggle re-applies bold to the same selection', () => {
    const boldText = editor.childNodes[1].firstChild;
    select(boldText, 1, 6);

    em.applyFormatToSelection({ bold: true }); // off
    em.applyFormatToSelection({ bold: true }); // on again

    const world = Array.from(editor.querySelectorAll('span')).find((s) => s.textContent === 'World');
    expect(world).toBeDefined();
    expect(world.style.fontWeight).toBe('bold');
  });
});
