# Grid interaction spec: decisions and open questions

## Status

Pilot slice `formula-pointing` is **paused, not finished** (2026-12-10, macOS,
Google Sheets in Chrome, locale en-GB).

- `rules/formula-pointing.jsonl` holds 89 rules: 63 `high` (observed twice,
  identical), 26 `low` (observed once).
- Not yet observed at all, from the planned matrix:
  - after a pointed reference: Enter, Tab, Escape;
  - after a pointed range: arrow, shrinking with Shift+arrow back through the
    anchor, click, Shift+click, Mod+click;
  - after a mouse-pointed reference: Shift+arrow, Shift+click;
  - edges: active cell A1, pointed cell in row 1, last row;
  - boundary controls where pointing should not start: typed `=A1`, `=1`,
    `=SUM(A1)`, `=SUM`, `="a`, `=A1%`, `=A1+ ` with a trailing space.
- Not done: Excel for the web second opinion, comparison with v-sheet,
  Windows/Linux modifiers.

## Rule format: what did not work

1. **`given` cannot describe a pointing state.** Rules that continue after a
   reference was pointed need to say which reference is live. Added to `given`:
   `pointing`, `pointed`, and (hidden state, see FRM-POINT-089) `pointerOrigin`.
   Added to `then`: `anchor` for pointed ranges, `caret`, and `cells` for rules
   that commit.
2. **Hidden state exists.** The keyboard pointing origin survives Escape. A rule
   whose `given` omits it is not reproducible, so `given` is not "the full
   starting state" unless hidden state is named.
3. **"Nothing happens" is rarely nothing.** In non-pointing states ArrowUp leaves
   the text alone but moves the caret to 0. `then` equal to `given` would be
   wrong; these rules assert `editor` and `caret` explicitly.
4. **One rule per trigger is repetitive.** 17 operators behave identically for
   ArrowUp and for click, giving 34 near-duplicate lines. A `"for": ["=", "=(",
   ...]` field that expands one rule over several `given.editor` values would
   cut the pilot to roughly 55 lines without losing coverage.
5. **Drag is three inputs in the format but one gesture in the tooling.** Rules
   record `down`, `move`, `up`, but only the end state was observed.
6. **No field for how the reference is drawn.** The Shift+click range in
   FRM-POINT-057/058 is inserted but not underlined in the editor, unlike every
   other pointed reference. Recorded in `notes` only.

### Format changes made on 2026-12-11

Applied to all 89 rules and to the brief.

- **`given.setup` added.** The rule now records the inputs that produced the
  starting state, so typed text can be told apart from pasted text, and a
  reference pointed by keyboard from one pointed by mouse. For FRM-POINT-064..087
  and 089 the setup was reconstructed from the session notes, not re-observed.
- **`given.cells` replaced by `given.fixture`.** The same seven cells were
  repeated in every rule. They now live once in `rules/fixtures.jsonl`.
- **Cell contents are `{input, display}`.** The old format held only the entered
  text, so a cell showing `#ERROR!` or a computed value could not be asserted.
  Fixtures and `then.cells` use the same shape.

Still to do: `mode` is written with v-sheet names and inferred by the observer.
It needs a stated procedure for inferring it from test results alone.

## Observation protocol: what had to change

1. **Reset must change the selection.** "Click the active cell and press Escape"
   does not clear the pointing origin. Used instead: Escape, click a far cell
   (H11), click the active cell.
2. **Leave a gap after the keystroke that opens the editor.** An arrow whose
   keydown arrives about 7 ms after the first typed character moves the caret
   instead of pointing; at 33 ms and above it points. Only the first character
   matters: once the editor is open, an arrow 9 ms after a typed `+` or `(`
   points normally. No person types that fast, so this is an artefact of
   automated input, not behaviour to copy. The pilot used a 1 second pause,
   which was far more than needed; 50 ms is enough. (Measured 2026-12-11 with a
   key event log: 3 failing and 8 passing runs.)
3. **The sheet was not cleared between rules.** Escape leaves the fixture intact,
   so the fixture was entered once and only the edited cell was cleared after
   rules that commit.
4. **Caret is readable directly** from the DOM selection inside the in-cell
   editor (`#waffle-rich-text-editor`), so the marker-character run is not needed.
   Editor text comes from the same element, the active cell from `#t-name-box`,
   and the pointed reference from the underlined span in the editor.
5. **Text containing `&` cannot be returned by the page reader** (the browser tool
   blocks it as query-string-like data). Those two rules were read from
   screenshots, saved under `evidence/`.

## Open questions

## FRM-POINT-035..038: no pointing after a typed `:`
- Sheets: after `=A1:` or `=SUM(A1:`, an arrow only moves the caret, and a click
  commits the unfinished formula and selects the clicked cell.
- Excel: not observed.
- v-sheet today: not compared.
- Recommendation: get the Excel observation before deciding. Committing a broken
  formula on click looks like something not worth copying.

## FRM-POINT-057, 058: Shift+click with nothing pointed yet
- Sheets: inserts a range from the cell being edited to the clicked cell
  (`=A2:C3` while editing C3), which is a circular reference.
- Excel: not observed.
- v-sheet today: not compared.
- Recommendation: owner decision; treating it as a plain click is defensible.

## FRM-POINT-089: pointing origin survives Escape
- Sheets: after a cancelled formula edit, the next formula's first arrow starts
  from the last pointed cell, not the active cell, until the selection changes.
- Excel: not observed.
- v-sheet today: not compared.
- Recommendation: probably a Sheets quirk; do not copy unless Excel agrees.
  Needs a clean re-observation under the reset protocol first.

## FRM-POINT-085: ArrowUp after Backspace on a pointed reference
- Sheets: text and caret both unchanged, where other non-pointing states move the
  caret to 0. Observed once, unexplained.

## Divergences from v-sheet

Not compared yet.
