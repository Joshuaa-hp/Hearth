import { expect, test } from '@playwright/test';
import { restoreSample, sampleBackup } from './fixtures';

test('one invalid CSV row blocks the whole import', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Import transactions', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill('Sample checking');
  const csv =
    'Posting Date,Description,Amount\r\n10/01/2026,Valid purchase,-20.00\r\n02/30/2026,Invalid date,-30.00\r\n';
  await page.locator('input[type="file"]').setInputFiles({
    name: 'invalid-synthetic.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Nothing imported');
  await expect(page.getByRole('heading', { name: 'Review transactions', exact: true })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Back to transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
});

test('an unsupported backup cannot replace the current budget', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Restore a backup', exact: true });
  const future = { ...sampleBackup(), schemaVersion: 999 };
  await dialog.getByLabel('Backup file', { exact: true }).setInputFiles({
    name: 'future-synthetic.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(future)),
  });
  await dialog.getByRole('button', { name: 'Check backup', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('unsupported schema version');
  await expect(
    dialog.getByRole('button', { name: 'Replace and restore', exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
});

test('a failed browser storage write retains edits and the last saved budget', async ({ page }) => {
  await restoreSample(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'budget')
        throw new DOMException('Synthetic storage failure', 'QuotaExceededError');
      return original.call(this, value, key);
    };
  });
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByLabel('Groceries target in dollars', { exact: true }).fill('777.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your changes have not been saved');
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue(
    '777.00',
  );
  await expect(page.getByText('Unsaved changes', { exact: true })).toBeVisible();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue(
    '500.00',
  );
});

test('local recovery restores a deleted month through the user interface', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await page.getByText('More actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Clear this month', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Clear this month?', exact: true })
    .getByRole('button', { name: 'Delete 3 transactions', exact: true })
    .click();
  await expect(page.getByText('0 transactions', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByText('View prior saves (1)', { exact: true }).click();
  await page.locator('.history-row').getByRole('button', { name: 'Restore', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Restore save 0?', exact: true });
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Restore this save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
});

test('removed plan targets stay zero and copying targets preserves the starting balance', async ({
  page,
}) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Groceries from this month', exact: true }).click();
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.locator('.save-state')).toHaveText('Saved plan');
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue('0.00');
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toBeDisabled();
  await page.getByLabel('Budget month', { exact: true }).fill('2026-11');
  await page.getByLabel('Starting balance in dollars', { exact: true }).fill('77.00');
  await page.getByRole('button', { name: 'Copy previous targets', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Copy previous targets?', exact: true })
    .getByRole('button', { name: 'Copy targets', exact: true })
    .click();
  await expect(page.getByLabel('Starting balance in dollars', { exact: true })).toHaveValue(
    '77.00',
  );
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.locator('.save-state')).toHaveText('Saved plan');
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  await page.reload();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('Starting balance in dollars', { exact: true })).toHaveValue(
    '77.00',
  );
  await expect(page.getByLabel('Mortgage target in dollars', { exact: true })).toHaveValue(
    '1000.00',
  );
  await page.getByLabel('Budget month', { exact: true }).fill('2026-10');
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toBeDisabled();
});

test('a large ledger keeps selection across a search without rendering every row', async ({
  page,
}) => {
  await restoreSample(page, 5000);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('5000 transactions', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Saved transactions' }).getByRole('listitem'),
  ).toHaveCount(50);
  await page.getByText('More actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Select transactions', exact: true }).click();
  await page.getByRole('button', { name: 'Select all filtered (5000)', exact: true }).click();
  await expect(page.getByText('5000 selected', { exact: true })).toBeVisible();
  await page
    .getByRole('searchbox', { name: 'Search transactions', exact: true })
    .fill('Sample market');
  await expect(
    page.getByText('5000 selected, including 4999 hidden', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Saved transactions' }).getByRole('listitem'),
  ).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(page.getByText('0 selected', { exact: true })).toBeVisible();
});
