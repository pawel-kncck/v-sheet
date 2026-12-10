# 📊 v-sheet: A Modern Web Spreadsheet

**v-sheet** is a powerful, lightweight spreadsheet application built with vanilla JavaScript on the front end and a persistent Python Flask backend for file management. It is designed to be a fast, modern, and extensible platform for data manipulation.

While the project's ultimate goal is to integrate a native AI agent (Gemini API), the current version provides a robust, fully-functional spreadsheet experience, featuring a multi-threaded formula engine, history management, and advanced grid controls.

---

## ✨ Features

This application implements core features expected from a modern spreadsheet.

- **Multi-Threaded Formula Engine:**

  - All calculations run in a dedicated **Web Worker** (`js/engine/formula-worker.js`) to keep the UI fast and responsive.
  - Includes a full **Tokenizer**, **Parser**, and **Evaluator** to handle complex formulas.
  - A robust **Dependency Graph** manages all cell relationships, ensuring only affected cells are recalculated.
  - Ships with 100+ built-in functions across math, logical, text, lookup, date/time and info categories (e.g. `SUM`, `IF`, `VLOOKUP`, `TEXTJOIN`).
  - Absolute/relative references (`$A$1`, `A$1`, `$A1`); press `F4` while building a formula to cycle through them.

- **History Management (Undo/Redo):**

  - Full support for undo (`Ctrl+Z`) and redo (`Ctrl+Y`) for all major actions.
  - Built using the **Command Pattern** to make operations atomic and reversible.
  - Tracks cell edits, multi-cell clears, paste, drag-to-move, fill, resizing, and cell/text/border formatting.

- **Persistent File Management:**

  - A full file-management system powered by a Flask API.
  - Create, rename, and delete spreadsheets.
  - File browser with search and sorting by modification date.
  - Debounced **autosave** ensures changes are saved to the server automatically.
  - Save status indicator (Saved, Unsaved, Saving).

- **Advanced Spreadsheet Grid:**

  - Dynamic grid with 100 rows and 26 columns.
  - **Column and Row Resizing:** Click and drag headers to resize selected or individual columns/rows.
  - **Drag-to-Move:** Drag any selected cell range to a new location.
  - **Advanced Selection:**
    - Click to select a cell.
    - Click-and-drag for range selection.
    - `Shift + Click` to extend selection.
    - `Cmd/Ctrl + Click` to add multiple, non-contiguous selections.
    - Click headers to select entire columns or rows.

- **Formatting:**

  - Cell-level formatting from the toolbar (font, colors, alignment, wrap) and `Ctrl/Cmd + B` / `Ctrl/Cmd + I`.
  - Text-level (rich text) formatting of selected characters while editing a cell.
  - Cell borders via the border menu.
  - **Fill Handle:** drag the handle at the corner of a selection to fill or extend a series.

- **Integrated UI:**

  - **Formula Bar:** Displays the active cell (e.g., `A1`) and its full contents.
  - **In-Place Editing:** Double-click any cell to edit it directly.
  - **Keyboard Navigation:** Use arrow keys, `Enter`, `Tab`, and `Cmd/Ctrl + Arrow` keys for rapid navigation and selection.

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla JavaScript (ES6+), HTML5, CSS3.
- **Backend:** Python 3 with Flask.
- **Data Storage:** Spreadsheets are stored as individual JSON files on the server in the `data/` directory.
- **Testing:**
  - **Unit Testing:** Vitest
  - **End-to-End Testing:** Playwright

---

## ⚙️ Getting Started

### Prerequisites

You will need the following installed on your system:

- Python 3.x
- `pip` (Python package installer)
- Node.js (LTS) and `npm` (for testing)

### 1\. Set Up the Environment

First, set up and activate a Python virtual environment to manage dependencies.

```bash
# Navigate to the project's root directory
cd v-sheet

# Create a virtual environment
python3 -m venv venv

# Activate the environment
# On macOS/Linux:
source venv/bin/activate
# On Windows:
venv\Scripts\activate
```

### 2\. Install Dependencies

Install the required Python packages for the backend server and Node.js packages for the testing framework.

```bash
# Install Python requirements (Flask, Flask-CORS)
pip install -r requirements.txt

# Install Node.js dev dependencies (exact versions from package-lock.json)
npm ci

# Download the Chromium build used by the E2E tests
npx playwright install chromium
```

### 3\. Run the Application

The Python server handles both the backend API and serves the static front-end files (HTML, CSS, JS).

```bash
# Run the Flask server
python server/app.py
```

You should see output indicating the server is running, storing data in the `data/files` directory, and listening on `http://localhost:5000`.

The server reads these optional environment variables:

| Variable          | Default        | Purpose                                              |
| ----------------- | -------------- | ---------------------------------------------------- |
| `PORT`            | `5000`         | Port to listen on.                                   |
| `FLASK_DEBUG`     | `1`            | Set to `0` to disable Flask debug mode/auto-reload.  |
| `VSHEET_DATA_DIR` | `data/`        | Directory where spreadsheet JSON files are stored.   |

### 4\. Access v-sheet

1.  Open your web browser.
2.  Navigate to **`http://localhost:5000`**.

The application will load, automatically create your first spreadsheet file if one doesn't exist, and be ready to use.

---

## 🧪 Testing

The project is configured with both unit and E2E tests.

- **Unit Tests (Vitest):**

  - Run all unit tests once:
    ```bash
    npm run test:run
    ```
  - Run unit tests in watch mode:
    ```bash
    npm test
    ```
  - Run unit tests in watch mode with a UI:
    ```bash
    npm run test:ui
    ```

- **End-to-End Tests (Playwright):**

  - The Playwright configuration is set up to **automatically start the Flask server** for you, using a fresh temporary data directory for each run (your files in `data/` are never touched).
  - Run all E2E tests (headless Chromium):
    ```bash
    npm run e2e
    ```
  - Optional environment variables:
    - `E2E_PORT` – port for the test server (default `5000`).
    - `E2E_PYTHON` – Python interpreter used to start the server (default `./venv/bin/python` if it exists, otherwise `python3`).
    - `PLAYWRIGHT_CHROMIUM_PATH` – path to a pre-installed Chromium to use instead of Playwright's bundled browser.
  - Outside CI, a server already running on the port is reused.

- **Continuous Integration:** GitHub Actions (`.github/workflows/ci.yml`) runs the unit and E2E suites on every push and pull request.

---

## 🐞 Debugging

The application uses a standardized `Logger` utility that can be controlled from your browser console. By default, only warnings and errors are shown.

**To enable verbose debug logs:**

1.  Open the application in your browser (`http://localhost:5000`).
2.  Open the **Developer Console** (F12 or Ctrl+Shift+I).
3.  Type the following command and press Enter:
    ```javascript
    sessionStorage.setItem('vsheet-debug', 'true');
    ```
4.  Reload the page. You will now see detailed logs from the `FormulaWorker` and other modules.

To disable debug logs, run: `sessionStorage.removeItem('vsheet-debug')` and reload.

---

## 📂 Project Structure

```
v-sheet/
├── .github/workflows/ci.yml  # GitHub Actions: unit + E2E tests
├── css/
│   └── spreadsheet.css       # All styles for the grid and UI
├── data/                     # (Created by server) Default data storage
├── docs/                     # Project documentation (PRDs, Roadmap)
├── e2e/                      # Playwright E2E tests
├── js/
│   ├── engine/               # Core formula engine
│   │   ├── functions/        # Built-in functions by category (math, logical, text, lookup, datetime, info) + register.js
│   │   ├── parser/           # Tokenizer and Parser
│   │   ├── utils/            # CellHelpers, FormulaAdjuster, FillPatternDetector, FormulaErrors, Logger, TypeCoercion
│   │   ├── DependencyGraph.js
│   │   ├── Evaluator.js
│   │   ├── FormulaEngine.js
│   │   ├── FunctionRegistry.js
│   │   └── formula-worker.js # Main worker script
│   ├── history/              # Undo/Redo (Command Pattern)
│   │   └── commands/
│   ├── modes/                # Interaction state machine (Ready, Edit, Enter, Formula modes)
│   ├── ui/                   # Grid rendering, selection, editor, input, clipboard, toolbar, menus
│   ├── spreadsheet.js        # Top-level coordinator wiring the UI modules, modes and worker
│   ├── StyleManager.js       # Shared style palette (Flyweight)
│   ├── file-manager.js       # Client-side API and file state management
│   ├── formula-bar.js        # UI logic for the top bar and file dropdown
│   └── status-bar.js         # Bottom status bar (current mode, selection)
├── server/
│   └── app.py                # Flask backend server (API & file serving)
├── tests/                    # Vitest unit tests
│   ├── engine/
│   ├── history/
│   ├── modes/
│   └── ui/
│
├── .gitignore
├── index.html                # Main application HTML structure and bootstrap script
├── package.json              # Node.js dependencies and scripts
├── package-lock.json
├── playwright.config.js      # E2E test configuration
├── README.md                 # Project documentation (this file)
├── requirements.txt          # Python dependencies
└── vitest.config.js          # Unit test configuration
```

---

## 🗺️ API Endpoints

The backend server provides the following REST API endpoints:

| Method   | Endpoint               | Description                                                                        |
| -------- | ---------------------- | ---------------------------------------------------------------------------------- |
| `GET`    | `/api/files`           | Lists metadata for all available spreadsheets.                                     |
| `POST`   | `/api/files`           | Creates a new, empty spreadsheet file.                                             |
| `GET`    | `/api/files/<file_id>` | Loads the full JSON data for a specific spreadsheet.                               |
| `PUT`    | `/api/files/<file_id>` | Updates (autosaves) a spreadsheet with new data.                                   |
| `DELETE` | `/api/files/<file_id>` | Deletes a specific spreadsheet file.                                               |
| `GET`    | `/api/recent`          | Gets the ID of the most recently viewed file, or creates a new file if none exist. |
| `GET`    | `/health`              | Health check endpoint used by the E2E test runner.                                 |
