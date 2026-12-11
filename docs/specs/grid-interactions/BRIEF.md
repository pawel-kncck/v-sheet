# Brief: Grid Interaction Spec

**Status:** not started. This brief is the starting point for a working session on a
machine that has a browser logged in to Google Sheets.

## Goal

Produce a complete, executable specification of keyboard and mouse interaction in
the v-sheet grid: navigation, selection, and formula typing. The spec is a **table
of transition rules**, not prose. Each rule is confirmed by observing a reference
spreadsheet, and the same table later drives automated tests against v-sheet.

This session covers the first two steps only:

1. Settle the rule format on a pilot slice.
2. Observe Google Sheets and record what it actually does.

Building the test runner and fixing v-sheet come afterwards.

## Why a table

The behaviour is the product of mode × modifiers × key or mouse event × context.
Prose scenario docs (`docs/manuals/test-scenarios/`) cover a sample of that space
and have already drifted from both the code and the tests. A table can be
enumerated, checked for gaps, diffed against the app and executed.

## Rule format

One rule per line in `docs/specs/grid-interactions/rules/<slice>.jsonl`:

```json
{
  "id": "FRM-POINT-012",
  "slice": "formula-pointing",
  "given": {
    "fixture": "base",
    "setup": [{ "type": "=SUM(" }],
    "mode": "formula",
    "active": "C3",
    "selection": ["C3"],
    "editor": "=SUM(",
    "caret": 5
  },
  "when": [{ "key": "ArrowUp" }, { "key": "ArrowUp", "shift": true }],
  "then": {
    "mode": "formula",
    "active": "C3",
    "editor": "=SUM(C1:C2",
    "pointed": "C1:C2"
  },
  "source": "observed:google-sheets",
  "observedOn": "2026-12-10",
  "platform": "mac",
  "confidence": "high",
  "notes": ""
}
```

Field rules:

- **`given`** is the full starting state.
  - **`fixture`** names the sheet contents before the test, defined once in
    `rules/fixtures.jsonl`. Cells the fixture does not list are empty.
  - **`setup`** is the ordered list of inputs that produced the starting state,
    beginning from ready mode with `active` selected. It uses the same vocabulary
    as `when`. It records how the editor text got there: `{ "type": "=A1" }` means
    one keystroke per character, `{ "paste": "=A1" }` means a paste. The other
    `given` fields describe the state the setup must have reached.
- **Cell contents** have one format everywhere, in fixtures (before the test) and
  in `then.cells` (after it): `"C3": { "input": "=A1+A2", "display": "3" }`.
  `input` is what the cell holds, as the formula bar shows it; `display` is what
  the grid shows. `then.cells` lists only cells that changed.
- **`when`** is an ordered list of inputs. Keys use `KeyboardEvent.key` names with
  boolean `ctrl`, `shift`, `alt`, `meta`. Use `"mod": true` for Cmd on macOS and
  Ctrl elsewhere. Mouse inputs are
  `{ "mouse": "down" | "move" | "up" | "click" | "dblclick", "target": "B4", "shift": true }`;
  targets may also be `"header:col:B"`, `"header:row:4"` or `"fill-handle"`.
  Typed text is `{ "type": "SUM(" }`.
- **`then`** lists only what must hold afterwards. Omitted fields are not asserted.
  `selection` is a list of ranges; `anchor` is the fixed corner of the active range.
- **`mode`** uses v-sheet names: `ready`, `enter`, `edit`, `formula`. For the
  formula mode add `"pointing": true | false` when it matters. Sheets does not
  expose modes, so infer the mode from behaviour (see "Reading state").
- **`source`** is one of `observed:google-sheets`, `observed:excel-web`,
  `documented:<url>`, or `decision` (our own choice, with the reason in `notes`).
- **`confidence`** is `high` when observed at least twice with the same result,
  otherwise `low`. Do not record a rule from memory of how spreadsheets work.

Keep one behaviour per rule. If a sequence needs more than about four inputs,
split it and chain through the `given` state.

## Slices

Do the pilot first, review the format, then continue in this order.

| # | Slice | Covers |
|---|-------|--------|
| 0 | **Pilot: `formula-pointing`** | After `=`, `(`, `,`, `:`, `+`, `-` and other operators: arrows, Shift+arrows, Mod+arrows, click, drag, Shift+click, Mod+click |
| 1 | `nav-keys` | Arrows, Tab, Shift+Tab, Enter, Shift+Enter, Home, End, PageUp, PageDown, Mod+arrows, Mod+Home/End, at grid edges and across empty/filled runs |
| 2 | `select-keys` | Shift+arrows, Mod+Shift+arrows, Mod+A, Shift+Space, Ctrl+Space, shrinking a selection back through the anchor |
| 3 | `select-mouse` | Click, drag, Shift+click, Mod+click, Mod+drag, header click and drag, select-all corner, release outside the grid |
| 4 | `mouse-keys-mixed` | Keyboard after mouse and the reverse: which cell is the anchor, which is active, what Shift extends from |
| 5 | `enter-mode` | Typing over a cell, arrows commit and move, Tab/Enter direction, Escape, Backspace, Delete, clicking another cell |
| 6 | `edit-mode` | F2, double-click, caret movement, Home/End, Shift+arrows select text, Enter, Alt+Enter, Escape, click elsewhere |
| 7 | `formula-typing` | What follows a function name, `(`, `,`, `:`, `)`, a completed reference; when arrows point versus move the caret; F2 toggle; F4 cycling; autocomplete popups |
| 8 | `formula-mouse` | Click and drag while typing, on the same sheet; click on a referenced cell; click into the formula bar; replace versus append a reference |
| 9 | `enter-tab-in-range` | Enter and Tab cycling inside a multi-cell selection; Enter after a Tab run returns to the starting column |
| 10 | `clipboard-history` | Copy/cut/paste and undo/redo effects on selection and active cell only |

For each slice, start by enumerating the state × input matrix, then observe. Mark
combinations that do nothing as rules too (`then` equals `given`), since "nothing
happens" is behaviour we must match.

## Observation protocol (Google Sheets)

1. Use a scratch spreadsheet created for this purpose. Never use a document that
   holds real data.
2. Before each rule, reset: clear the sheet, enter the `given.cells`, then click
   the `given.active` cell and press Escape.
3. Perform the `when` inputs one at a time with a short pause between them.
4. Read the resulting state (next section) and write the rule.
5. Repeat once. If the two results differ, record `confidence: "low"` and describe
   both outcomes in `notes`.
6. Record the platform. Modifier behaviour differs between macOS and
   Windows/Linux; where possible observe both, as separate rules with the same id
   suffixed `-mac` / `-win`.

### Reading state

Sheets draws the grid on a canvas, so cells cannot be read from the DOM.

- **Active cell and selection:** the Name box (top left) shows `A1` or `A1:B3`.
  For multi-range selections and to tell the active cell from the anchor, take a
  screenshot and read the highlight.
- **Editor text:** the formula bar mirrors the in-cell editor while editing.
- **Caret position:** type a marker character such as `|`, read the formula bar,
  then undo the marker with Backspace. Do this as a separate confirming run, not
  inside the run that records the rule.
- **Mode:** inferred. If an arrow key changes the editor text, the app is
  pointing. If it moves the caret, it is editing. If it commits and moves the
  active cell, it is the quick-entry (`enter`) mode.
- **Pointed reference:** the reference with the dashed/coloured outline; confirm
  from the formula bar text before and after one more arrow press.

Save screenshots for any rule that relies on them under
`docs/specs/grid-interactions/evidence/<rule-id>.png`.

## Second opinion

Where a rule looks surprising, or where it would be costly for v-sheet to match,
observe Excel for the web as well and record it as a separate rule with
`source: "observed:excel-web"`. Disagreements between the two go into
`docs/specs/grid-interactions/decisions.md` as open questions for the owner:

```
## FRM-POINT-031: arrow after a closing bracket
- Sheets: ...
- Excel: ...
- v-sheet today: ...
- Recommendation: ...
```

## Comparing with v-sheet

Once a slice is observed, run the same inputs against v-sheet
(`python server/app.py`, then `http://localhost:5000`) and record only the
differences in `decisions.md` under "Divergences". v-sheet state is easy to read:
cells are DOM elements with `data-id`, the status bar shows the mode and
selection, and `#cell-editor` holds the editor text. Do not change v-sheet code in
this session.

Relevant code, for vocabulary and current behaviour:

- `js/modes/Intents.js` — the semantic inputs the app recognises
- `js/ui/InputController.js` — how raw keys and mouse events map to intents
- `js/modes/ReadyMode.js`, `EnterMode.js`, `EditMode.js`, `FormulaMode.js`,
  `NavigationMode.js` — per-mode behaviour
- `js/ui/SelectionManager.js` — anchor, active cell and ranges
- `docs/manuals/test-scenarios/*.scenarios.md` — existing prose scenarios; treat
  as hints, not as truth

## Deliverables for this session

1. `rules/formula-pointing.jsonl` — the pilot slice, fully observed.
2. A short note at the top of `decisions.md` on anything in the rule format that
   did not work and how it was changed. Update this brief to match.
3. As many further slices as time allows, in table order.
4. `decisions.md` — open questions and v-sheet divergences.

## Working with agents

- Run one agent per slice; slices are independent apart from the shared format.
- Give a second agent the finished rules for a slice and ask it to **refute**
  them by re-observing a random sample. Rules that fail go back to `low`.
- Agents must not fill in expected behaviour from prior knowledge. Every rule
  needs an observation or a documentation URL.

## Out of scope

- Multiple sheets, cross-sheet references, named ranges.
- Touch input and screen readers.
- Formatting shortcuts, context menus, find/replace.
- The test runner and the model-based tests that will consume these rules.
