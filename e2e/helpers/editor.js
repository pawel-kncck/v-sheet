import { expect } from '@playwright/test';

/**
 * Helpers for the in-cell editor (#cell-editor).
 *
 * The cell editor is a contenteditable <div>, not an <input>, so
 * `toHaveValue` / `inputValue` do not apply. These helpers compare the
 * editor's raw `textContent` (the same thing EditorManager.getPlainText()
 * returns and commits), exactly, without the whitespace normalisation
 * that `toHaveText` performs. A missing ':' or a stray space is caught.
 */

export const CELL_EDITOR_SELECTOR = '#cell-editor';

/** Locator for the in-cell editor. */
export function getCellEditor(page) {
  return page.locator(CELL_EDITOR_SELECTOR);
}

/** Read the editor's current plain text (raw textContent). */
export async function getEditorText(page) {
  return getCellEditor(page).evaluate((el) => el.textContent ?? '');
}

/**
 * Assert (with auto-retry) that the editor's plain text equals `expected`
 * exactly. Pass a RegExp to match a pattern instead.
 */
export async function expectEditorText(page, expected, options = {}) {
  const poll = expect.poll(() => getEditorText(page), {
    message: `cell editor text should be ${JSON.stringify(String(expected))}`,
    ...options,
  });
  if (expected instanceof RegExp) {
    await poll.toMatch(expected);
  } else {
    await poll.toBe(expected);
  }
}
