import { test, expect } from '@playwright/test';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const cell = (page, id) => page.locator(`[data-id="${id}"]`);

async function setCell(page, id, text) {
  await cell(page, id).click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

async function clickMenu(page, menuLabel, itemLabel) {
  await page.locator('.menu-item', { hasText: menuLabel }).click();
  await page.locator('.menu-dropdown-item', { hasText: itemLabel, exact: true }).click();
}

test.describe('Insert / delete rows and columns', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForResponse('**/api/recent');
    await setCell(page, 'M1', '5');
    await setCell(page, 'M2', '7');
    await setCell(page, 'N3', '=M1+M2');
    await expect(cell(page, 'N3')).toHaveText('12');
  });

  test('insert row above rewrites formula; undo restores', async ({ page }) => {
    const formulaBar = page.locator('#formula-input');

    await cell(page, 'M2').click();
    await clickMenu(page, 'Insert', 'Insert row above');

    await expect(cell(page, 'M2')).toHaveText('');
    await expect(cell(page, 'M3')).toHaveText('7');
    await expect(cell(page, 'N4')).toHaveText('12');
    await cell(page, 'N4').click();
    await expect(formulaBar).toHaveValue('=M1+M3');

    // Changing a precedent at its new location still recalculates
    await setCell(page, 'M3', '10');
    await expect(cell(page, 'N4')).toHaveText('15');

    await page.keyboard.press(`${mod}+Z`); // undo edit
    await page.keyboard.press(`${mod}+Z`); // undo insert
    await expect(cell(page, 'M2')).toHaveText('7');
    await expect(cell(page, 'N3')).toHaveText('12');
    await cell(page, 'N3').click();
    await expect(formulaBar).toHaveValue('=M1+M2');
  });

  test('delete column produces #REF! for deleted precedent', async ({ page }) => {
    await cell(page, 'M1').click();
    await clickMenu(page, 'Insert', 'Delete column');
    await cell(page, 'M3').click();
    await expect(page.locator('#formula-input')).toHaveValue('=#REF!+#REF!');

    await page.keyboard.press(`${mod}+Z`);
    await expect(cell(page, 'N3')).toHaveText('12');
  });
});
