import { test, expect } from '@playwright/test';
import fs from 'fs';

async function openFileMenuItem(page, actionId) {
  await page.locator('.menu-item[data-menu-id="file"]').click();
  await page.locator(`.menu-dropdown[data-menu-id="file"] [data-action-id="${actionId}"]`).click();
}

test.describe('CSV import/export', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForResponse('**/api/recent');
  });

  test('imports CSV at the active cell as one undoable step, dropping overflow', async ({ page }) => {
    await page.locator('[data-id="X99"]').click();

    // setInputFiles on the hidden input (equivalent to choosing a file in the picker)
    const csv = 'name,"a, b",=1+2\r\nq,"say ""hi""",4\r\noverflow1,overflow2,overflow3\r\n';
    await page.locator('#csv-import-input').setInputFiles({
      name: 'data.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv)
    });

    await expect(page.locator('[data-id="X99"]')).toHaveText('name');
    await expect(page.locator('[data-id="Y99"]')).toHaveText('a, b');
    await expect(page.locator('[data-id="Z99"]')).toHaveText('3'); // formula evaluated by worker
    await expect(page.locator('[data-id="Y100"]')).toHaveText('say "hi"');
    await expect(page.locator('#csv-notice')).toContainText('Imported 6 cells');
    await expect(page.locator('#csv-notice')).toContainText('3 cells outside');

    // Single undo step removes everything
    await page.locator('[data-id="X99"]').click();
    await page.keyboard.press('Control+z');
    await expect(page.locator('[data-id="X99"]')).toHaveText('');
    await expect(page.locator('[data-id="Z99"]')).toHaveText('');
    await expect(page.locator('[data-id="Y100"]')).toHaveText('');
  });

  test('menu item opens the file picker', async ({ page }) => {
    const chooserPromise = page.waitForEvent('filechooser');
    await openFileMenuItem(page, 'import-csv');
    const chooser = await chooserPromise;
    expect(chooser.isMultiple()).toBe(false);
  });

  test('downloads the sheet as CSV with computed formula values', async ({ page }) => {
    await page.locator('[data-id="S50"]').click();
    await page.keyboard.type('csv,test');
    await page.keyboard.press('Tab');
    await page.keyboard.type('=20*2');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-id="T50"]')).toHaveText('40');

    const downloadPromise = page.waitForEvent('download');
    await openFileMenuItem(page, 'export-csv');
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/\.csv$/);
    const content = fs.readFileSync(await download.path(), 'utf-8');
    const line50 = content.split('\r\n')[49];
    const fields = line50.split(',');
    // S is column 19 (index 18): quoted value with comma, then computed 40
    expect(line50).toContain('"csv,test",40');
    expect(fields.slice(0, 18).every(f => f === '')).toBe(true);
    expect(content).not.toContain('=20*2');
  });
});
