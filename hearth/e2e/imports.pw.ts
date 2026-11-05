import { expect, test } from '@playwright/test';
import { previewSave, restoreSample } from './fixtures';

const csv = Buffer.from(
  'Posting Date,Description,Amount\n' +
    Array.from(
      { length: 200 },
      (_, index) => `08/12/2026,Synthetic import ${index + 1},-1.25`,
    ).join('\n'),
);

test('200-row import keeps review position, chooses its month, and skips a repeated save', async ({
  page,
}) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Import transactions', exact: true }).click();
  await expect(page.getByLabel('Account nickname', { exact: true })).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Account type', exact: true })).toHaveValue('');
  await page.getByLabel('Account nickname', { exact: true }).fill('Import test checking');
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'synthetic.csv', mimeType: 'text/csv', buffer: csv });
  await expect(page.getByRole('button', { name: 'Review file', exact: true })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Review transactions', exact: true }),
  ).toBeVisible();
  const row = page.locator('.import-ledger-row').nth(19);
  await row.scrollIntoViewIfNeeded();
  const category = row.getByRole('combobox', {
    name: 'Category for Synthetic import 20',
    exact: true,
  });
  await category.focus();
  const before = await page.locator('.import-ledger-scroll').evaluate((el) => el.scrollTop);
  await category.selectOption('food');
  const after = await page.locator('.import-ledger-scroll').evaluate((el) => el.scrollTop);
  expect(Math.abs(after - before)).toBeLessThan(3);
  await expect(category).toBeFocused();
  await page.getByText('Change selected rows', { exact: true }).click();
  await page
    .locator('.bulk-controls')
    .getByRole('combobox', { name: 'Category', exact: true })
    .selectOption('food');
  await page.getByRole('button', { name: 'Apply category', exact: true }).click();
  await previewSave(page);
  const saveImport = page.getByRole('button', { name: 'Save 200 transactions', exact: true });
  await expect(saveImport).toBeEnabled();
  // Trigger both handlers before React can render the disabled state.
  await saveImport.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Budget month', { exact: true })).toHaveValue('2026-08');
  await expect(page.getByText('200 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$250.00 net spending', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Import file', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill('Import test checking');
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'synthetic.csv', mimeType: 'text/csv', buffer: csv });
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(page.getByText('0 of 200', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Select all', exact: true }).click();
  await expect(page.getByText('0 of 200', { exact: true })).toBeVisible();
  await expect(page.locator('.import-ledger-row input[type="checkbox"]').first()).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Preview save', exact: true })).toBeDisabled();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('200 transactions', { exact: true })).toBeVisible();
});

test('create a subcategory and use it in a monthly plan', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Add category', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add category', exact: true });
  await dialog.getByLabel('Name', { exact: true }).fill('HOA');
  await dialog.getByRole('combobox', { name: 'Parent', exact: true }).selectOption('housing');
  await dialog.getByRole('button', { name: 'Save category', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByLabel('HOA target in dollars', { exact: true }).fill('100.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  await page.reload();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('HOA target in dollars', { exact: true })).toHaveValue('100.00');
});

test('capture representative layouts for visual review', async ({ page }, info) => {
  await restoreSample(page);
  for (const [name, width] of [
    ['desktop', 1440],
    ['phone', 390],
    ['tablet', 820],
  ] as const) {
    await page.setViewportSize({ width, height: 1000 });
    for (const view of ['Month', 'Transactions', 'Plan', 'Settings']) {
      await page.getByRole('button', { name: view, exact: true }).click();
      await page.screenshot({
        path: info.outputPath(`${name}-${view.toLowerCase()}.png`),
        fullPage: true,
      });
    }
  }
});
