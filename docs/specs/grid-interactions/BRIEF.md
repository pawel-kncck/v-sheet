# Brief: Grid Interaction Spec

**Status (2026-12-11):** pilot done by hand, discovery loop designed but not built.
This brief is the starting point for a session on any machine with Chrome and a
Google account. Read it in full, then read `decisions.md`.

## Goal

Produce a complete, executable specification of keyboard and mouse interaction in
the v-sheet grid: navigation, selection and formula typing. The spec is a small
set of **general rules plus named exceptions**, each backed by logged observations
of Google Sheets. The same rules later drive automated tests against v-sheet.

The rules are not known in advance. They are inferred from tests, in a loop that
corrects itself. Two failure modes shape the whole design:

1. **An artefact becomes a rule.** Automated input can trigger behaviour no person
   would see. Example from the pilot: an arrow key sent 7 ms after the keystroke
   that opens the editor moves the caret instead of pointing. It reproduced three
   times out of three, so repetition alone does not protect against it.
2. **A lookup table passes for a spec.** One rule per case predicts every re-run
   perfectly and explains nothing. We want generalisations.

## What exists now

| Path (under `docs/specs/grid-interactions/`) | What it is |
|---|---|
| `rules/formula-pointing.jsonl` | 89 per-case rules from the pilot: 63 observed twice, 26 once. These are **seed observations**, not the final rules. |
| `rules/fixtures.jsonl` | The `base` fixture: seven cells the pilot sheet held. |
| `evidence/runs/` | Logs and screenshots for 11 runs of FRM-POINT-001..005, plus `session.json`. |
| `tools/page_reader.js` | The code that reads state out of the Sheets page. Used for those runs. |
| `tools/build_report.py` | Deterministic report generator. Regression mode only: it checks runs against existing rules. |
| `reports/*.html` | Generated pages. Do not edit by hand. |
| `analysis/formula-pointing.analysis.json` | Example of the separate, model-written analysis file. |
| `decisions.md` | Format problems, protocol findings, open questions. |

What does **not** exist: a scripted runner, a case generator, an aggregator, the
discovery mode of the report. The pilot runs were driven step by step through a
browser tool and the logs were transcribed by hand. Replacing that is the first
job (see "Order of work").

## Setup on a new machine

```bash
git clone git@github.com:pawel-kncck/v-sheet.git
cd v-sheet
git checkout spec/grid-interactions
npm install
python3 docs/specs/grid-interactions/tools/build_report.py formula-pointing
```

The last command needs only Python 3 and must print five `CONFIRMED` lines. If it
does, the checkout is complete.

For observing Sheets you also need:

- Google Chrome, and a Chrome profile used only for this work. Sign in to Google
  in it once, by hand. Never type credentials from a script.
- A scratch spreadsheet created for this purpose. Put its URL in the environment
  variable `GRID_SPEC_SHEET_URL`. Do not commit the URL or any account detail.
- Sheets language set to English (United Kingdom) or another locale whose
  argument separator is `,`. Record the locale in `session.json`.
- Zoom 100%, default column widths and row heights, no frozen rows.

## Constraints

- Work on `spec/grid-interactions` only. Do not commit to `main`. Do not merge or
  commit to `claude/nifty-franklin-bdbjda`.
- Do not change v-sheet code (`js/`, `server/`, `tests/`, `e2e/`). Everything for
  this work lives under `docs/specs/grid-interactions/`.
- Never open or edit any document other than the scratch spreadsheet.
- Nothing is recorded from memory of how spreadsheets behave. Every observation
  comes from a logged run; every rule cites observations or a documentation URL.
- The repo ignores `*.json`. Run logs, `session.json` and analysis files must be
  added with `git add -f`, or they will be missing on the next machine.
- Scripts decide verdicts. Models write only into `analysis/` and propose changes
  to `cases/` and `rules/`; they never edit `evidence/` or `observations/`.

## Vocabulary

- **Case:** the inputs we choose. Fixture, starting cell, `setup` inputs, `when`
  inputs. No expected result.
- **Run:** one execution of a case under one condition, with its log.
- **Observation:** what the runs of a case showed, with a status computed by script.
- **Rule:** an accepted statement about behaviour. Either a generalisation over
  many cases or a named exception to one.

## The loop

```
cases ──run──▶ evidence/runs ──aggregate──▶ observations
  ▲                                              │
  │                                           analyse (strong model)
  │                                              ▼
  └──── new cases from predictions ◀──── rules + analysis
```

1. **Generate cases** (script) from the slice's state × input matrix.
2. **Run** every case under every condition (script).
3. **Aggregate** runs into observations with a status (script).
4. **Analyse** (strong model): explain flagged observations, write or revise
   generalisations, list exceptions, propose new cases.
5. **Predict** (script): expand each generalisation into cases not yet run, with
   the result it predicts. Run them. Score.
6. Repeat from 2 until the stop condition holds.

### 1. Cases

`cases/<slice>.jsonl`, one per line:

```json
{
  "id": "FRM-POINT-C0012",
  "slice": "formula-pointing",
  "fixture": "base",
  "active": "C3",
  "setup": [{ "type": "=SUM(" }],
  "when": [{ "key": "ArrowUp" }],
  "origin": "matrix",
  "holdout": false
}
```

- `setup` and `when` share one input vocabulary:
  - `{ "type": "=A1" }` types one keystroke per character.
  - `{ "paste": "=A1" }` pastes.
  - `{ "key": "ArrowUp", "shift": true }` uses `KeyboardEvent.key` names with
    boolean `ctrl`, `shift`, `alt`, `meta`; `"mod": true` means Cmd on macOS and
    Ctrl elsewhere.
  - `{ "mouse": "click" | "dblclick" | "down" | "move" | "up", "target": "B4" }`
    with the same modifier flags. Targets may also be `"header:col:B"`,
    `"header:row:4"` or `"fill-handle"`.
- `origin` is `matrix` (enumerated), `prediction:<rule-id>` (generated from a
  generalisation) or `probe` (proposed by the analyst to investigate something).
- `holdout` is set by the generator, deterministically: a case is held out when
  the SHA-1 of its id, read as a number, is divisible by 5.
- Every matrix entry is emitted at **two starting cells** (C3 and E5) and, where
  cell contents could matter, with **two fixtures**. A rule that only holds at C3
  is not a rule.
- Combinations expected to do nothing are still cases.
- First task for this file: convert the 89 pilot rules into cases by dropping
  everything except `fixture`, `active`, `setup` and `when`.

### 2. Runs

Each case runs under each **condition**, twice. Conditions vary things that
should not matter:

| Condition | Gap between inputs | Tab |
|---|---|---|
| `c1` | 50 ms | reused |
| `c2` | 150 ms | reused |
| `c3` | 400 ms | freshly loaded |

So one case is six runs. The **human envelope** is: no two inputs closer than
30 ms. The runner never goes below 50 ms. Anything learned from faster input goes
into `decisions.md` as a harness note and never into a rule.

Per run, in order:

1. Reset: press Escape, click a far cell (H11), click the case's `active` cell.
   Changing the selection is required; it clears hidden pointing state.
2. `__begin(caseId, run)`. Abort the run as `invalid` if the Name box does not
   show the `active` cell.
3. Perform `setup`. `await __before()`. Screenshot.
4. Perform `when`. `await __after()`. Screenshot.
5. Press Escape. If the case committed anything, restore the fixture cells it
   changed and read back the committed cell first (select it, record formula bar
   text as `input`; the grid text for `display` comes from the screenshot until a
   DOM source is found).
6. Write the log to disk directly from the script.

Log, `evidence/runs/<case-id>/<condition>-r<n>.json`, with
`<condition>-r<n>-before.png` and `-after.png` beside it:

```json
{
  "schema": 2,
  "caseId": "FRM-POINT-C0012",
  "condition": "c1",
  "run": 1,
  "startedAt": "2026-12-11T10:46:16.208Z",
  "ready":  { "nameBox": "C3", "editor": "", "formulaBar": "", "caret": 0, "focus": "cell", "underlined": [] },
  "before": { "nameBox": "C3", "editor": "=SUM(", "formulaBar": "=SUM(", "caret": 5, "focus": "cell", "underlined": [] },
  "after":  { "nameBox": "C3", "editor": "=SUM(C2", "formulaBar": "=SUM(C2", "caret": 7, "focus": "cell", "underlined": ["C2"] },
  "cells": {},
  "events": ["+0 keydown =", "+3 input insertText", "+455 keydown ArrowUp"],
  "screenshots": { "before": "c1-r1-before.png", "after": "c1-r1-after.png" }
}
```

`evidence/runs/session.json` records the environment once per session: date,
platform, user agent, locale, viewport, runner version, fixture contents.

The existing logs under `evidence/runs/FRM-POINT-00x/` use schema 1 (no
condition, `rN.json` names). Keep them; the report must go on reading both.

### 3. Observations

`observations/<slice>.jsonl`, written only by the aggregator:

```json
{
  "caseId": "FRM-POINT-C0012",
  "status": "stable",
  "runs": 6,
  "reached": { "editor": "=SUM(", "caret": 5, "underlined": [] },
  "result": { "nameBox": "C3", "editor": "=SUM(C2", "caret": 7, "underlined": ["C2"], "cells": {} },
  "sensitiveTo": []
}
```

Status, in this order of precedence:

- **`invalid`**: a run did not start from the intended cell, or the page reader
  returned nothing. Says nothing about behaviour. Re-run.
- **`unstable`**: runs under the *same* condition ended differently.
- **`sensitive`**: runs agree within each condition but differ between
  conditions. `sensitiveTo` names the factor (`gap`, `tab`). Treated as a
  suspected artefact.
- **`stable`**: all valid runs reached the same state and ended in the same state.

Only `stable` observations can support a rule. Held-out observations go to
`observations/<slice>.heldout.jsonl`, which the analyst does not read.

**Mode is not recorded by the runner.** Sheets exposes no mode. The aggregator
derives labels from what was observed: editor closed is `ready`; editor open with
text starting `=` is `formula`; a non-empty `underlined` list means pointing.
Telling `enter` from `edit` needs a probe (does an arrow commit, or move the
caret?). Writing that procedure down is an open task; until it is done, do not
put `enter` or `edit` in a rule.

### 4. Analysis

The strong model reads `observations/<slice>.jsonl`, the flagged runs and the
current rules, and writes `analysis/<slice>.round-<n>.json`. It does four things.

1. **Explains every non-stable observation**: harness fault, timing artefact, or
   something that needs a probe case.
2. **Writes generalisations** (format below).
3. **Lists exceptions**, each attached to the generalisation it departs from.
4. **Proposes cases**: probes for anything unexplained, and boundary cases around
   each exception.

Quarantine: a stable observation that contradicts an accepted generalisation is
not promoted on the script's word alone. It goes into `decisions.md` under "Open
questions" and needs a second kind of evidence before it becomes an exception:
the owner reproducing it by hand, a documentation URL, or the same behaviour in
Excel for the web. The colon behaviour (pilot rules 035..038) is in quarantine now.

### Rule format

`rules/<slice>.rules.jsonl`. A generalisation:

```json
{
  "id": "FRM-POINT-G01",
  "kind": "general",
  "slice": "formula-pointing",
  "for": {
    "trigger": ["=", "=(", "=-", "=SUM(", "=SUM(A1,", "=A1+"],
    "dir": ["Up", "Down", "Left", "Right"],
    "cell": "any"
  },
  "given": { "active": "{cell}", "setup": [{ "type": "{trigger}" }] },
  "when": [{ "key": "Arrow{dir}" }],
  "then": {
    "editor": "{trigger}{offset(cell, dir)}",
    "underlined": ["{offset(cell, dir)}"],
    "caret": "{len(editor)}"
  },
  "exceptions": ["FRM-POINT-X01"],
  "source": "observed:google-sheets",
  "platform": "mac",
  "support": { "round": 1, "visible": 34, "heldOut": 9, "predicted": 12, "failed": 0 },
  "notes": ""
}
```

An exception has `"kind": "exception"`, an `"exceptTo"` field naming the
generalisation, concrete `given` / `when` / `then`, and a `"confirmedBy"` field
(`owner`, `documented:<url>` or `observed:excel-web`).

- The expression vocabulary is deliberately tiny: `{variable}`,
  `offset(cell, dir)`, `len(text)`. Extend it only when a round needs it, and
  record the addition in `decisions.md`. This format is provisional until one
  full round has used it.
- Cell contents, where a rule asserts them, are `{ "input": "=A1+A2", "display": "3" }`
  in rules and fixtures alike. `input` is what the formula bar shows, `display`
  what the grid shows.
- A rule with no variables that covers a single case is not a generalisation. It
  must be filed as an exception, or left as an unexplained observation.
- `source` is `observed:google-sheets`, `observed:excel-web`, `documented:<url>`
  or `decision` (our own choice, with the reason in `notes`).
- The 89-line `rules/formula-pointing.jsonl` stays as the pilot record and as
  regression expectations. New rules go in the `.rules.jsonl` file.

### 5. Prediction and scoring

The prediction script expands each generalisation over its `for` values and the
second starting cell, drops cases already run, and writes the rest to `cases/`
with `origin: "prediction:<rule-id>"` and the predicted result kept in a separate
file, `cases/<slice>.predictions.jsonl`. After the run, the scorer reports per
round:

- **Held-out accuracy**: share of held-out stable observations predicted correctly.
- **Prediction accuracy**: the same for the newly generated cases.
- **Coverage**: share of all stable observations predicted by some rule.
- **Size**: number of generalisations, number of exceptions, number of
  unexplained observations.

Between two rule sets with the same accuracy and coverage, the smaller wins. A
failed prediction is a finding: the rule is wrong, or there is a boundary nobody
enumerated. Either way it goes back to the analyst.

### Stop condition for a slice

A round in which no prediction failed, the analyst proposed no new cases, coverage
of stable observations is 100% (rules plus confirmed exceptions), and nothing is
left `unstable` or `sensitive` without an explanation in `decisions.md`.

## Building the runner

Write it under `docs/specs/grid-interactions/tools/`. Suggested: Node with
Playwright, which the repo already has as a dev dependency.

- Drive a real Chrome with the dedicated profile. Two ways; try them in this
  order and record which worked in `decisions.md`:
  1. `chromium.launchPersistentContext(profileDir, { channel: 'chrome', headless: false })`.
  2. Start Chrome yourself with `--remote-debugging-port=9222
     --user-data-dir=<profileDir>` and attach with `chromium.connectOverCDP`.
  Neither has been tried yet. Google may refuse sign-in in an automated browser;
  if so, sign in with Chrome started normally on that profile, then attach.
- Inject `tools/page_reader.js` after every page load.
- **Calibrate before running.** The grid is a canvas, so mouse targets are pixel
  positions. Pilot values at a 1920×992 viewport, as starting guesses only: cell
  A1 centre near (95, 175) CSS pixels, columns about 101 px apart, rows about
  21 px. Click each cell the cases need, read the Name box, and refuse to start
  if any does not match. A misplaced click produced the one invalid run in the
  pilot evidence.
- Enter the fixture at the start of a session and verify it by selecting each
  cell and reading the formula bar.
- Text containing `&` could not be returned through the browser tool used in the
  pilot. A script writing its own logs does not have this limit; make sure such
  cases are covered.
- A drag is `down`, `move`, `up` as separate inputs with the condition's gap
  between them, and a snapshot after `move` as well as after `up`.

### Reading state

Selectors as of 2026-12-11; they are Google's and can change.

| State | Source |
|---|---|
| Active cell or range | `#t-name-box` value |
| In-cell editor text | `#waffle-rich-text-editor` inner text |
| Formula bar text | `#t-formula-bar-input .cell-input` inner text |
| Caret | DOM selection focus, counted from the start of the focused editor |
| Pointed reference | underlined leaf `span` inside the in-cell editor |
| Dashed outlines, multi-range highlight, displayed cell values | screenshot only |

## Reports

`tools/build_report.py <slice>` writes three layouts of the same data: matrix,
case cards, exceptions first. Everything above the "AI analysis" section is
computed from logs; that section is copied from the analysis file and cannot
change a verdict. Two builds from the same inputs must be byte-identical.

To add: a **discovery mode** that needs no rules. It shows each case's runs side
by side, the computed status, and what differed between conditions. The
exceptions-first layout is the default view; the matrix is the index.

## Roles

- **Scripts** generate cases, run them, aggregate, predict, score and build
  reports. No model is needed for any of this.
- **A cheap or local model**, if used at all, is an operator: start the runner,
  re-run `invalid` cases, report that a round finished. It does not interpret
  results.
- **A strong model** does step 4 only, and only through files in `analysis/` and
  proposed edits to `cases/` and `rules/`.
- **The owner** confirms quarantined exceptions and decides, per exception,
  whether v-sheet should copy Sheets.

## Order of work for the next session

1. Run the setup check. Open the scratch sheet, inject `page_reader.js`, confirm
   `__snap()` returns sensible values.
2. Build the runner. Acceptance: it reproduces the existing evidence for
   FRM-POINT-001..005 (same `before` and `after` states as the schema 1 logs)
   under all three conditions, with logs written by the script.
3. Convert the pilot rules to `cases/formula-pointing.jsonl`; write the case
   generator for the rest of the matrix (the gaps are listed under "Status" in
   `decisions.md`), at two starting cells.
4. Write the aggregator and the report's discovery mode.
5. Run round 1 on `formula-pointing`: aggregate, analyse, predict, score.
6. **Stop and report to the owner**: the scores, the generalisations, the
   quarantine list, and what in this brief did not work. Do not start another
   slice until the owner confirms.

## Slices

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

## Later, not in the next session

- **Excel for the web** as a second reference, used first for quarantined
  exceptions. Record with `source: "observed:excel-web"`.
- **Windows or Linux** for modifier behaviour, as separate observations.
- **Comparing with v-sheet**: run the same cases against v-sheet
  (`python server/app.py`, then `http://localhost:5000`) and record differences in
  `decisions.md` under "Divergences". v-sheet state is easy to read: cells are DOM
  elements with `data-id`, the status bar shows the mode and selection, and
  `#cell-editor` holds the editor text. Relevant code for vocabulary:
  `js/modes/Intents.js`, `js/ui/InputController.js`, the mode classes in
  `js/modes/`, `js/ui/SelectionManager.js`. The prose scenarios in
  `docs/manuals/test-scenarios/` are hints, not truth.

## Out of scope

- Multiple sheets, cross-sheet references, named ranges.
- Touch input and screen readers.
- Formatting shortcuts, context menus, find/replace.
- Fixing v-sheet.
