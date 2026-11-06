import { expect, test } from '@playwright/test';
import { restoreSample } from './fixtures';

test('phone entry fields stay readable and reachable in a short viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await restoreSample(page);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add transaction', exact: true });
  await expect(dialog.getByRole('heading', { name: 'Add transaction', exact: true })).toBeFocused();
  const fields = dialog.locator('input:not([type="checkbox"]), select, textarea');
  const undersized = await fields.evaluateAll((elements) =>
    elements
      .filter((element) => parseFloat(getComputedStyle(element).fontSize) < 16)
      .map((element) => element.getAttribute('name') || element.tagName),
  );
  expect(undersized).toEqual([]);
  await dialog.getByLabel('Description', { exact: true }).fill('Small viewport sample');
  await dialog.getByLabel('Amount ($)', { exact: true }).fill('12.34');
  const account = dialog.getByLabel('Account nickname', { exact: true });
  await account.focus();
  await expect(account).toBeFocused();
  await expect
    .poll(async () =>
      account.evaluate((element) => {
        const field = element.getBoundingClientRect();
        const container = element.closest('dialog')!.getBoundingClientRect();
        return field.top >= container.top && field.bottom <= container.bottom;
      }),
    )
    .toBe(true);
  await account.fill('Synthetic checking');
  await dialog.getByRole('button', { name: 'Save transaction', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Small viewport sample', exact: true }),
  ).toBeVisible();
});

test('dialogs contain keyboard focus and return it when closed', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const add = page.getByRole('button', { name: 'Add category', exact: true });
  // Test keyboard activation. WebKit pointer clicks do not always focus a button.
  await add.focus();
  await add.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Add category', exact: true });
  await expect(dialog.getByLabel('Name', { exact: true })).toBeFocused();
  const save = dialog.getByRole('button', { name: 'Save category', exact: true });
  const close = dialog.getByRole('button', { name: 'Close dialog', exact: true });
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(save).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(add).toBeFocused();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  const menu = page.getByText('More actions', { exact: true });
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Clear this month', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Clear this month', exact: true }),
  ).not.toBeVisible();
  await expect(menu).toBeFocused();
});

test('unsaved notes remain after canceled navigation and save after a retry', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page
    .locator('summary')
    .filter({ hasText: /^Household notes$/ })
    .click();
  await page
    .getByRole('textbox', { name: 'Household notes', exact: true })
    .fill('Synthetic note still being edited.');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Budget month', { exact: true }).fill('2026-11');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Household notes', exact: true })).toHaveValue(
    'Synthetic note still being edited.',
  );
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Leave unsaved changes?', exact: true });
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Household notes', exact: true })).toHaveValue(
    'Synthetic note still being edited.',
  );
  await page.getByRole('button', { name: 'Save notes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Notes saved');
  await page.reload();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page
    .locator('summary')
    .filter({ hasText: /^Household notes$/ })
    .click();
  await expect(page.getByRole('textbox', { name: 'Household notes', exact: true })).toHaveValue(
    'Synthetic note still being edited.',
  );
});

test('a month change keeps the import draft and its guarded Back behavior', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Import transactions', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill('Synthetic new account');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'synthetic-draft.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date,Description,Amount\n10/12/2026,SYNTHETIC DRAFT,-3.00\n'),
  });
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Review transactions', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Budget month', { exact: true }).fill('2026-11');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.import-description')).toContainText('SYNTHETIC DRAFT');
  await page.evaluate(() => window.dispatchEvent(new Event('hearth:native-back')));
  const confirm = page.getByRole('dialog', { name: 'Leave unsaved changes?', exact: true });
  await expect(confirm).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('hearth:native-back')));
  await expect(confirm).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Review transactions', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Leave this screen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await expect(page.getByText('0 transactions', { exact: true })).toBeVisible();
});
