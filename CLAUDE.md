# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

v-sheet is a modern web spreadsheet application built with vanilla JavaScript and Flask. It features a multi-threaded formula engine, persistent file management, and a sophisticated finite state machine architecture for managing user interactions.

## Development Commands

### Setup

```bash
# Backend (Python 3) - dependencies are in requirements.txt at the repo root
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Frontend test tooling
npm ci
npx playwright install chromium   # only needed for E2E tests
```

### Running the Application

```bash
# Start the Flask server (serves both backend API and frontend)
python server/app.py
```

The application will be available at `http://localhost:5000`. The Flask server automatically serves static files and provides the REST API.

Server environment variables (all optional):
- `PORT` - port to listen on (default `5000`)
- `FLASK_DEBUG` - `1` (default) enables Flask debug/reload, `0` disables it
- `VSHEET_DATA_DIR` - where spreadsheet JSON is stored (default `data/` at the repo root)

### Testing

```bash
# Run unit tests once (Vitest)
npm run test:run

# Run unit tests in watch mode
npm test

# Run unit tests with UI
npm run test:ui

# Run unit tests with coverage
npm run test:coverage

# Run E2E tests (Playwright - automatically starts Flask server)
npm run e2e
```

E2E environment variables (all optional, read by `playwright.config.js`):
- `E2E_PORT` - port for the test server (default `5000`)
- `E2E_PYTHON` - Python interpreter used to start the server (default `./venv/bin/python` if it exists, else `python3`)
- `PLAYWRIGHT_CHROMIUM_PATH` - use a pre-installed Chromium instead of Playwright's bundled one

Each E2E run starts the server with a fresh temporary `VSHEET_DATA_DIR`, so tests never touch files in `data/`. Outside CI an already-running server on the port is reused (and will use its own data directory).

CI (`.github/workflows/ci.yml`) runs the unit and E2E suites on every push and pull request.

### Debugging

Enable verbose debug logs in the browser console:
```javascript
sessionStorage.setItem('vsheet-debug', 'true');
```

Disable with: `sessionStorage.removeItem('vsheet-debug')`

## High-Level Architecture

### 1. Mode System (Finite State Machine) - FULLY IMPLEMENTED

The application uses a **Mode-based FSM** to manage different interaction states. This is the core architectural pattern:

- **ModeManager** (`js/modes/ModeManager.js`) - Central FSM controller that:
  - Registers mode classes
  - Manages mode transitions with lifecycle hooks (`onEnter`, `onExit`)
  - Delegates all intent handling to the current mode
  - Caches mode instances (lazy instantiation)

- **AbstractMode** (`js/modes/AbstractMode.js`) - Base class implementing the Strategy Pattern
  - All modes inherit from this
  - Provides lifecycle hooks and intent handling interface
  - Access to shared services (SelectionManager, EditorManager, etc.)

- **Intent System** (`js/modes/Intents.js`) - Semantic vocabulary layer
  - Decouples raw DOM events from semantic user actions
  - Enables platform-agnostic behavior (e.g., Cmd vs Ctrl)
  - Factory functions create strongly-typed context objects

- **InputController** (`js/ui/InputController.js`) - Event Gateway
  - Single point of contact for DOM keyboard/mouse events
  - Normalizes platform differences (Cmd vs Ctrl)
  - Maps raw events to intents
  - Delegates to ModeManager

- **NavigationMode** (`js/modes/NavigationMode.js`) - Base class for navigable modes
  - Extends AbstractMode
  - Provides common navigation logic (arrow keys, jump to edge, etc.)
  - Handles clipboard operations (copy/paste/cut)
  - Handles undo/redo
  - ReadyMode, EnterMode, and FormulaMode extend this (EditMode extends AbstractMode directly, so arrow keys move the text cursor)

**Implemented Modes:**
Modes are registered in the `Spreadsheet` constructor (`js/spreadsheet.js`) under the names `ready`, `edit`, `enter` and `formula`.

- **ReadyMode** (`js/modes/ReadyMode.js`) - Default idle/navigation state
- **EditMode** (`js/modes/EditMode.js`) - In-cell editing of non-formula content with text cursor movement
- **EnterMode** (`js/modes/EnterMode.js`) - Quick entry mode (arrow keys commit and move)
- **FormulaMode** (`js/modes/FormulaMode.js`) - Formula building and editing. Has two internal states (`_isPointing`):
  - *Pointing*: arrow keys/mouse insert or update cell references
  - *Editing*: arrow keys move the text cursor within the formula

**Key principle**: User interactions flow as: `Raw Event → InputController → Intent + Context → ModeManager → Current Mode → Action`

**Important**: EditorManager is now a "dumb" DOM controller - it only positions and shows/hides the editor. All business logic is handled by modes.

### 2. Formula Engine Architecture

The formula engine runs in a **Web Worker** (`js/engine/formula-worker.js`) for non-blocking calculations:

- **FormulaEngine** (`js/engine/FormulaEngine.js`) - Main facade coordinating all subsystems
- **Tokenizer** (`js/engine/parser/Tokenizer.js`) - Lexical analysis (string → tokens)
- **Parser** (`js/engine/parser/Parser.js`) - Syntactic analysis (tokens → AST)
  - Uses recursive descent for operator precedence
  - Grammar: `parsePrimary → parseUnary → parsePower → parseMultiplication → parseAddition → parseConcatenation → parseComparison`
- **Evaluator** (`js/engine/Evaluator.js`) - Walks AST and computes results
- **DependencyGraph** (`js/engine/DependencyGraph.js`) - Tracks cell relationships and ensures correct recalculation order
- **FunctionRegistry** (`js/engine/FunctionRegistry.js`) - Dynamic function lookup (universal parser doesn't hardcode function names)
- **Function library** (`js/engine/functions/`) - Implementations grouped by category in `math.js`, `logical.js`, `text.js`, `lookup.js`, `datetime.js` and `info.js`; `register.js` registers them all with the FunctionRegistry
- **Utilities** (`js/engine/utils/`) - `CellHelpers`, `FormulaAdjuster`, `FillPatternDetector`, `FormulaErrors`, `Logger`, `TypeCoercion` (also imported by main-thread code)

**Key principle**: The parser is universal - it recognizes `IDENTIFIER` tokens as potential function names without knowing what they are. The FunctionRegistry provides the implementation at evaluation time.

### 3. Module Structure

- **Spreadsheet** (`js/spreadsheet.js`) - Top-level coordinator
  - Wires together all UI modules
  - Manages file loading/persistence
  - Handles worker results (`updates` messages)
  - Constructed by the bootstrap `<script type="module">` in `index.html`, which is the application entry point (it creates the formula worker, `FileManager`, `FormulaBar`, `Toolbar` and `TopBarMenu` and wires them to the `Spreadsheet`)

- **Other top-level modules** (`js/`)
  - `formula-bar.js` - Formula bar (cell name box, contents input) and file dropdown
  - `status-bar.js` - Bottom status bar showing current mode and selection

- **UI Modules** (`js/ui/`)
  - `GridRenderer` - DOM-based grid rendering (headers and cells are `div` elements; no canvas)
  - `SelectionManager` - Cell/range selection state and rendering
  - `EditorManager` - In-cell editing lifecycle
  - `InputController` - Keyboard/mouse event gateway (see Mode System)
  - `GridResizer` - Column/row resize interactions
  - `ClipboardManager` - Copy/paste operations (includes styles)
  - `FillHandle` - Fill handle rendering and drag-to-fill interaction
  - `FormulaHighlighter` - Colored reference highlighting while building formulas
  - `BorderMenu` - Border formatting menu (position, color, style, thickness)
  - `BorderResolver` - Converts border positions (all/outer/inner/...) into per-cell border changes
  - `Toolbar` - Formatting controls (font, colors, alignment)
  - `TopBarMenu` - Menu bar (File, Edit, Format, Data, Insert dropdowns) above the toolbar
  - `NumberFormatter` - Pure display formatting for `style.numberFormat` (applied in `GridRenderer` only; stored values are untouched)

- **Styling** (`js/`)
  - `StyleManager` - Flyweight pattern for style deduplication (central palette)

- **History** (`js/history/`)
  - `HistoryManager` - Undo/redo stack
  - `Command` - Base class using Command Pattern
  - `commands/` - Concrete commands:
    - `UpdateCellsCommand` - Cell value changes (with optional styles)
    - `MoveRangeCommand` - Drag-to-move cells (preserves styles)
    - `FormatRangeCommand` - Cell formatting changes (undo-able)
    - `FormatTextCommand` - Text-level (rich text) formatting within a cell
    - `BorderFormatCommand` - Cell border changes
    - `FillRangeCommand` - Fill handle drag-to-fill
    - `ResizeCommand` - Column/row resizing
    - `SortRangeCommand` - Sorts rows within a range (delegates writes to `UpdateCellsCommand`)
    - `InsertDeleteCommand` - Insert/delete rows and columns; rewrites formulas via `js/engine/utils/StructuralRewriter.js` and reloads the worker

- **Import/Export** (`js/io/`)
  - `csv.js` - Pure CSV parser/serialiser
  - `csvSheet.js`, `CsvController.js` - CSV import (one undoable step) and export of computed values

- **File Management**
  - `js/file-manager.js` - Client-side API wrapper and state
  - `server/app.py` - Flask REST API for persistence
  - Data stored as JSON in `data/files/` (or `$VSHEET_DATA_DIR/files/`)

### 4. Data Flow

**Cell Update Flow**:
1. User edits cell → Mode handles commit intent
2. UpdateCellsCommand created and executed
3. Command updates FileManager state
4. Command posts a message to the FormulaWorker (`setFormula`, `setCellValue` or `clearCell`)
5. Worker parses, evaluates, updates dependency graph
6. Worker posts results back to main thread
7. UI updates with new values
8. Autosave triggers (debounced) → Flask API

**Selection Flow**:
1. User clicks cell → InputController creates CELL_SELECT intent
2. ModeManager delegates to current mode
3. Mode calls SelectionManager methods
4. SelectionManager updates state and triggers render
5. GridRenderer draws selection borders

**Formatting Flow**:
1. User selects cells → Clicks toolbar button (or Ctrl+B/I)
2. `Spreadsheet.applyRangeFormat()` called with style changes
3. FormatRangeCommand created and executed
4. StyleManager adds/retrieves style ID (deduplication)
5. FileManager updates cell's `styleId` reference
6. GridRenderer.updateCellStyle() applies CSS
7. Autosave triggers → Flask API persists styles palette

## Testing Philosophy

- **Unit tests** (`tests/`) use Vitest with jsdom
  - Test individual modules in isolation
  - Mock dependencies where needed
  - Focus on parser, evaluator, and utility logic

- **E2E tests** (`e2e/`) use Playwright
  - Test full user workflows
  - Playwright config automatically starts/stops Flask server
  - Test cross-component interactions

## Important Implementation Notes

### Mode System and State Transitions

**Mode Transitions:**
```
Ready → Enter: User types regular character
Ready → Formula: User types formula trigger (=, +, -)
Ready → Edit: User presses F2 or double-clicks a non-formula cell
Ready → Formula (editing state): User presses F2 or double-clicks a formula cell

Enter → Ready: User commits with Enter/Tab, or cancels with Escape
Enter → Edit: User presses F2 for fine-tuning
Enter → Ready (via navigation): Arrow keys commit then move

Edit → Ready: User commits with Enter/Tab (or clicks another cell), or cancels with Escape
Edit → Formula: User types a formula trigger into an empty editor

Formula → Ready: User commits with Enter/Tab, or cancels with Escape
Formula (internal states, no mode switch):
  pointing → editing: User types letters/numbers (e.g. function names)
  editing → pointing: User types an operator (+ - * / ( , : < > = & ^)
  pointing ↔ editing: F2 toggles
  pointing: Arrow keys/mouse insert or update formula references
```

**When adding new interaction behaviors:**
1. Check if it fits an existing mode or requires a new mode
2. Define new intents in `Intents.js` if needed
3. Update mode's `handleIntent()` method
4. Follow lifecycle: `onEnter()` for setup, `onExit()` for cleanup
5. Modes access services through `this._context` (selectionManager, editorManager, etc.)

**Important architectural rules:**
- InputController handles ALL keyboard events - don't add event listeners elsewhere
- EditorManager is a "dumb" DOM controller - no business logic
- Modes are stateless between activations (state is in EditorManager, SelectionManager, etc.)
- Always use `this._requestModeSwitch()` to change modes, never set state directly

### Formula Parsing
The tokenizer/parser system is designed to be the foundation for future features like:
- Live formula preview (Epic 7 - Formula Building UX)
- Syntax highlighting

Reference highlighting with colored borders is already implemented by `FormulaHighlighter` (`js/ui/FormulaHighlighter.js`), which extracts references with its own lightweight matching rather than the engine's parser.

When working with formulas, always use the Web Worker API - never parse formulas on the main thread.

### Commands and History
All state-changing operations MUST use the Command Pattern:
1. Create a Command subclass implementing `execute()` and `undo()`
2. Execute via `HistoryManager.execute(command)`
3. Never modify state directly outside commands

### Web Worker Communication
The FormulaWorker uses a message-passing protocol:
All messages have the shape `{ type, payload }`.

- Main thread → Worker:
  - `setDebugFlag` - `{ isEnabled }` (sent from `index.html` on startup)
  - `load` - `{ fileCellData }` (full cell map when a file is loaded)
  - `setFormula` - `{ cellId, formulaString }`
  - `setCellValue` - `{ cellId, value }`
  - `clearCell` - `{ cellId }`
- Worker → Main thread:
  - `ready` - worker has loaded (handled in `index.html`)
  - `updates` - `{ updates: { [cellId]: value } }` (recalculated values)
  - `loadComplete` - sent after the `updates` for a `load`
  - `error` - `{ message, stack }`

Always handle worker responses asynchronously.

### Absolute References
- `$` prefix locks column/row during copy-paste
- F4 cycles: A1 → $A$1 → A$1 → $A1 → A1
- FormulaAdjuster utility handles paste adjustments

### Cell Formatting

**Keyboard shortcuts:**
- `Ctrl+B` / `Cmd+B` - Toggle bold
- `Ctrl+I` / `Cmd+I` - Toggle italic

**Style structure:**
```javascript
{
  font: { bold, italic, underline, strikethrough, color, size, family },
  fill: { color },
  align: { h: 'left'|'center'|'right', v: 'top'|'middle'|'bottom' },
  wrap: boolean,
  numberFormat: { type: 'general'|'number'|'percent'|'currency'|'date', decimals, thousands, symbol }
}
```

**Architecture (Flyweight Pattern):**
- `StyleManager` maintains a central palette of unique styles
- Cells store `styleId` references, not full style objects
- Identical styles across cells share one palette entry
- `FormatRangeCommand` handles undo/redo with deep merge

**Key files:**
- `js/StyleManager.js` - Flyweight palette with deduplication
- `js/ui/Toolbar.js` - Formatting UI controls
- `js/history/commands/FormatRangeCommand.js` - Undo-able formatting
- `js/ui/GridRenderer.js` - `updateCellStyle()` applies CSS

### Text-Level Formatting (Rich Text)

v-sheet supports character-level formatting within cells, allowing different styles for different portions of text.

**Data model:**
```javascript
{
  "A1": {
    value: "Hello World",        // Plain text value
    styleId: "abc123",           // Cell-level style (inheritance source)
    richText: [                  // Optional: text-level formatting runs
      { start: 0, end: 5, styleId: "def456" },   // "Hello" - styled
      { start: 6, end: 11, styleId: null }       // "World" - inherits cell style
    ]
  }
}
```

**Mode-specific behavior:**
- **Ready mode:** Formatting applies to entire cell (cell-level), clears any rich text
- **Edit mode (with selection):** Formatting applies to selected text only (text-level)
- **Edit/Enter mode (cursor only):** Toggles active style for new text
- **Formula mode:** Formatting is disabled (formulas can't have text-level styles)

**Style inheritance:**
Text-level styles only store *overrides* from cell-level style. The effective style is computed by merging:
```javascript
StyleManager.resolveStyle(cellStyle, textRunStyle)
```

**WYSIWYG editing:**
- In-cell editor uses `contenteditable` div for live formatting preview
- Formula bar shows plain text only (no rich text rendering)
- Cell display renders rich text with spans

**Key files:**
- `js/ui/EditorManager.js` - WYSIWYG contenteditable editor with active style
- `js/history/commands/FormatTextCommand.js` - Undo-able text formatting
- `js/StyleManager.js` - `resolveStyle()` for style inheritance
- `docs/specs/text-level-formatting.md` - Full feature specification

## File API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/files` | List all spreadsheets |
| POST | `/api/files` | Create new spreadsheet |
| GET | `/api/files/<id>` | Load spreadsheet data |
| PUT | `/api/files/<id>` | Update spreadsheet (autosave) |
| DELETE | `/api/files/<id>` | Delete spreadsheet |
| GET | `/api/recent` | Get most recently modified file |
| GET | `/health` | Health check for E2E tests |

## Common Development Workflows

### Running a Single Test

```bash
# Unit test - Vitest allows filtering by file or test name
npm run test:run -- Tokenizer.test.js

# E2E test - Playwright supports --grep
npm run e2e -- --grep "formula calculation"
```

### Adding a New Formula Function

1. Add implementation to the matching category file in `js/engine/functions/`: `math.js`, `logical.js`, `text.js`, `lookup.js`, `datetime.js` or `info.js`
2. Register it by name in `registerFunctions()` in `js/engine/functions/register.js` (`registry.register('NAME', categoryFunctions.NAME)`)
3. Add tests in `tests/engine/functions/`
4. No parser changes needed (universal parser)

### Adding a New Mode

1. Create class extending `AbstractMode` (or `NavigationMode` if navigation is needed) in `js/modes/`
2. Implement `getName()` and `handleIntent()`
3. Implement `onEnter()` and `onExit()` if setup/cleanup is needed
4. Register with `this.modeManager.registerMode('<name>', YourMode)` in the `Spreadsheet` constructor (`js/spreadsheet.js`)
5. Add tests in `tests/modes/`

### Debugging the Mode System

Enable debug logging to see mode transitions and intent handling:
```javascript
sessionStorage.setItem('vsheet-debug', 'true');
```

This will show:
- Mode transitions: "Entering mode", "Exiting mode"
- Intent handling: Key presses → Intent names → Mode responses
- Formula updates in FormulaMode
- Selection changes

The ModeManager also exposes `getCurrentModeName()` which can be called from the console to check the current state.
