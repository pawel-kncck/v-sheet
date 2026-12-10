import { test, expect } from '@playwright/test';

const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const cell = (page, id) => page.locator(`[data-id="${id}"]`);

async function setCell(page, id, text) {
  await cell(page, id).click();
  if (text === '') {
    await page.keyboard.press('Delete');
    return;
  }
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

async function clickMenu(page, menuLabel, itemLabel) {
  await page.locator('.menu-item', { hasText: menuLabel }).click();
  await page.locator('.menu-dropdown-item', { hasText: itemLabel }).click();
}

test.describe('Sort range', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForResponse('**/api/recent');
    // Column H holds the key, column I a tag that must travel with its row
    const rows = [['banana', 'r1'], ['10', 'r2'], ['Apple', 'r3'], ['', 'r4'], ['=1+1', 'r5']];
    for (let i = 0; i < rows.length; i++) {
      await setCell(page, `H${i + 1}`, rows[i][0]);
      await setCell(page, `I${i + 1}`, rows[i][1]);
    }
    await setCell(page, 'H6', 'outside');
  });

  test('sorts A→Z, Z→A, and undo restores', async ({ page }) => {
    await cell(page, 'H1').click();
    await cell(page, 'I5').click({ modifiers: ['Shift'] });

    await clickMenu(page, 'Data', 'Sort range A → Z');
    const expectCol = async (col, values) => {
      for (let i = 0; i < values.length; i++) {
        await expect(cell(page, `${col}${i + 1}`)).toHaveText(values[i]);
      }
    };
    await expectCol('H', ['2', '10', 'Apple', 'banana', '']);
    await expectCol('I', ['r5', 'r2', 'r3', 'r1', 'r4']);
    await expect(cell(page, 'H6')).toHaveText('outside');

    await clickMenu(page, 'Data', 'Sort range Z → A');
    await expectCol('H', ['banana', 'Apple', '10', '2', '']);
    await expectCol('I', ['r1', 'r3', 'r2', 'r5', 'r4']);

    await page.keyboard.press(`${mod}+Z`);
    await page.keyboard.press(`${mod}+Z`);
    await expectCol('H', ['banana', '10', 'Apple', '', '2']);
    await expectCol('I', ['r1', 'r2', 'r3', 'r4', 'r5']);
  });
});
