import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { restoreSample } from './fixtures';

async function failBudgetWrites(page: Page) {
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    const controls = window as typeof window & { failSyntheticBudgetWrite: boolean };
    controls.failSyntheticBudgetWrite = true;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'budget' && controls.failSyntheticBudgetWrite)
        throw new DOMException('Synthetic storage failure', 'QuotaExceededError');
      return original.call(this, value, key);
    };
  });
}

test('a failed save can export its captured changes without losing later edits', async ({
  page,
}) => {
  await restoreSample(page);
  await failBudgetWrites(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  const target = page.getByLabel('Groceries target in dollars', { exact: true });
  await target.fill('777.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Your changes have not been saved');
  const recovery = page.getByRole('region', { name: 'Unsaved recovery available', exact: true });
  await expect(recovery).toBeVisible();

  await target.fill('888.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('A failed save is waiting');
  await recovery.getByRole('button', { name: 'Export unsaved recovery', exact: true }).click();
  const exporter = page.getByRole('dialog', { name: 'Export unsaved recovery', exact: true });
  await expect(
    exporter.getByLabel('Protect this recovery file with a password', { exact: true }),
  ).toBeChecked();
  await exporter
    .getByLabel('Recovery file password', { exact: true })
    .fill('synthetic recovery password');
  await exporter.getByLabel('Repeat password', { exact: true }).fill('synthetic recovery password');
  const downloadEvent = page.waitForEvent('download');
  await exporter.getByRole('button', { name: 'Export recovery file', exact: true }).click();
  const download = await downloadEvent;
  const raw = await readFile((await download.path())!, 'utf8');
  expect(JSON.parse(raw).format).toBe('hearth-encrypted-backup');
  expect(raw).not.toContain('Sample salary');
  await expect(exporter).toHaveCount(0);
  await expect(target).toHaveValue('888.00');
  await expect(recovery).toBeVisible();

  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(target).toHaveValue('500.00');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  const restore = page.getByRole('dialog', { name: 'Restore a backup', exact: true });
  await restore.getByLabel('Backup file', { exact: true }).setInputFiles({
    name: 'synthetic-unsaved-recovery.json',
    mimeType: 'application/json',
    buffer: Buffer.from(raw),
  });
  await restore.getByLabel('Backup password', { exact: true }).fill('synthetic recovery password');
  await restore.getByRole('button', { name: 'Check backup', exact: true }).click();
  await expect(restore).toContainText(/unsaved/i);
  await restore.getByLabel('I want to replace the current budget with this backup.').check();
  await restore.getByRole('button', { name: 'Replace and restore', exact: true }).click();
  await expect(restore).toHaveCount(0);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(target).toHaveValue('777.00');
});

test('an import retries after storage failure without changing its captured row identity', async ({
  page,
}) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Import transactions', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill('Retry sample checking');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'synthetic-retry.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'Posting Date,Description,Amount\n10/12/2026,Synthetic retry purchase,-12.34',
    ),
  });
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Review transactions', exact: true }),
  ).toBeVisible();
  await page.getByLabel('I checked the selected rows, totals, and affected months.').check();
  await failBudgetWrites(page);
  await page.getByRole('button', { name: 'Save 1 transaction', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Unsaved recovery available', exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    (window as typeof window & { failSyntheticBudgetWrite: boolean }).failSyntheticBudgetWrite =
      false;
  });
  await page.getByRole('button', { name: 'Save 1 transaction', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Unsaved recovery available', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText('4 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$87.34 net spending', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('4 transactions', { exact: true })).toBeVisible();
});

test('retrying an unchanged form after a failed write clears its recovery copy', async ({
  page,
}) => {
  await restoreSample(page);
  await failBudgetWrites(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  const target = page.getByLabel('Groceries target in dollars', { exact: true });
  await target.fill('777.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Unsaved recovery available', exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    (window as typeof window & { failSyntheticBudgetWrite: boolean }).failSyntheticBudgetWrite =
      false;
  });
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.locator('.save-state')).toHaveText('Saved plan');
  await expect(
    page.getByRole('region', { name: 'Unsaved recovery available', exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(target).toHaveValue('777.00');
});
