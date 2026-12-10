import { defineConfig } from '@playwright/test';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Port and interpreter are overridable so several runs can coexist
// (E2E_PORT) and so CI does not need a ./venv (E2E_PYTHON).
const port = process.env.E2E_PORT || '5000';
const python =
  process.env.E2E_PYTHON ||
  (existsSync('./venv/bin/python') ? './venv/bin/python' : 'python3');

// Each run gets a throwaway data directory so tests never touch real files.
// The config is re-evaluated in worker processes, so the path is pinned in
// the environment the first time it is computed.
if (!process.env.E2E_DATA_DIR) {
  process.env.E2E_DATA_DIR = mkdtempSync(join(tmpdir(), 'v-sheet-e2e-'));
}

export default defineConfig({
  testDir: './e2e',

  // One retry in CI so a trace is recorded for anything that fails twice.
  retries: process.env.CI ? 1 : 0,

  reporter: process.env.CI
    ? [['dot'], ['html', { open: 'never' }]]
    : 'list',

  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'on-first-retry',
    // Use a pre-installed Chromium when the bundled one is unavailable.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : {},
  },

  // Starts the Flask backend, which also serves the frontend.
  webServer: {
    command: `${python} server/app.py`,
    url: `http://127.0.0.1:${port}/health`,
    timeout: 30 * 1000,
    reuseExistingServer: !process.env.CI,
    env: {
      PORT: port,
      FLASK_DEBUG: '0',
      VSHEET_DATA_DIR: process.env.E2E_DATA_DIR,
    },
  },
});
