import { test, expect } from '@playwright/test';

test.describe('Number formats', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForResponse('**/api/recent');
  });

  test('currency/percent formats change display only, support undo, and formulas use raw value', async ({ page }) => {
    const a1 = page.locator('.cell[data-id="A1"]');
    const b1 = page.locator('.cell[data-id="B1"]');

    await a1.click();
    await page.keyboard.type('1234.5');
    await page.keyboard.press('Enter');
    await b1.click();
    await page.keyboard.type('=A1*2');
    await page.keyboard.press('Enter');
    await expect(b1).toHaveText('2469');

    await a1.click();
    await page.click('button[data-id="numfmt-currency"]');
    await expect(a1).toHaveText('$1,234.50');
    await expect(a1).toHaveCSS('text-align', 'right');
    // Stored value is unchanged
    await expect(page.locator('#formula-input')).toHaveValue('1234.5');
    // Dependent formula still sees the raw number
    await expect(b1).toHaveText('2469');

    await page.click('button[data-id="numfmt-dec-decimals"]');
    await expect(a1).toHaveText('$1,234.5');

    // Undo restores previous format, then general
    await page.keyboard.press('Control+z');
    await expect(a1).toHaveText('$1,234.50');
    await page.keyboard.press('Control+z');
    await expect(a1).toHaveText('1234.5');

    // Editing the value re-renders with the format
    await page.click('button[data-id="numfmt-percent"]');
    await expect(a1).toHaveText('123450.00%');
    await a1.click();
    await page.keyboard.type('0.5');
    await page.keyboard.press('Enter');
    await expect(a1).toHaveText('50.00%');
  });
});
