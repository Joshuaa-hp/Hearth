import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sampleBackup } from './fixtures';

async function restorePlan(page: Page, backup: ReturnType<typeof sampleBackup>) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Restore a backup', exact: true }).click();
  await page.getByLabel('Backup file', { exact: true }).setInputFiles({
    name: 'synthetic-plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole('button', { name: 'Check backup', exact: true }).click();
  await expect(page.getByText('Valid Hearth backup', { exact: true })).toBeVisible();
  await page.getByLabel('I want to replace the current budget with this backup.').check();
  await page.getByRole('button', { name: 'Replace and restore', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Budget month', { exact: true }).fill('2026-10');
}

async function exportedState(page: Page) {
  await page.getByRole('button', { name: 'Backup & data', exact: true }).click();
  await page.getByRole('button', { name: 'Export backup', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export full backup', exact: true });
  await dialog.getByLabel('Protect this backup with a password', { exact: true }).uncheck();
  const downloadEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export backup', exact: true }).click();
  const download = await downloadEvent;
  const snapshot = JSON.parse(await readFile((await download.path())!, 'utf8'));
  await expect(dialog).toHaveCount(0);
  return snapshot.state;
}

test('plans edit subcategories without a General input and preserve the saved budget', async ({
  page,
}) => {
  await restorePlan(page, sampleBackup());
  const before = await exportedState(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('Housing target in dollars', { exact: true })).toHaveCount(0);
  await expect(page.getByText('General', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Mortgage target in dollars', { exact: true })).toHaveValue(
    '1000.00',
  );
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue(
    '500.00',
  );
  await expect(page.getByLabel('Income target in dollars', { exact: true })).toHaveValue('3000.00');
  await page.getByLabel('Mortgage target in dollars', { exact: true }).fill('1200.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  await page.reload();
  const after = await exportedState(page);
  const expected = structuredClone(before);
  expected.months['2026-10'].targets.mortgage = 120000;
  expect(after).toEqual(expected);

  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Mortgage from this month', exact: true }).click();
  await expect(page.getByLabel('Housing target in dollars', { exact: true })).toHaveCount(0);
  await page.getByText('Add a removed category', { exact: true }).click();
  await page.getByRole('button', { name: 'Add Mortgage', exact: true }).click();
  await expect(page.getByLabel('Mortgage target in dollars', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Housing target in dollars', { exact: true })).toHaveCount(0);
});

test('prior parent amounts remain visible and saved until the user clears a target', async ({
  page,
}) => {
  const backup = sampleBackup();
  backup.state.months['2026-10'].targets.housing = 25000;
  backup.state.categories.push({
    id: 'salary-type',
    name: 'Salary',
    kind: 'income',
    parent: 'income',
  });
  Object.assign(backup.state.months['2026-10'].targets, { 'salary-type': 50000 });
  backup.state.transactions.push({
    id: 'direct-parent',
    date: '2026-10-04',
    description: 'Sample direct housing expense',
    cents: 4000,
    kind: 'expense',
    account: 'Sample card',
    category: 'housing',
    note: '',
  });
  await restorePlan(page, backup);
  const before = await exportedState(page);
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('Housing target in dollars', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Income target in dollars', { exact: true })).toHaveCount(0);
  const housing = page.locator('.plan-group').filter({
    has: page.locator('summary > strong', { hasText: /^Housing$/ }),
  });
  await expect(housing.locator('summary')).toContainText('$1,250.00 planned');
  await expect(housing.locator('.plan-parent-history')).toContainText('A prior target of $250.00');
  await expect(housing.locator('.plan-parent-history')).toContainText(
    'Includes $40.00 recorded directly under Housing',
  );
  await page.getByLabel('Salary target in dollars', { exact: true }).fill('600.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  const expected = structuredClone(before);
  expected.months['2026-10'].targets['salary-type'] = 60000;
  expect(await exportedState(page)).toEqual(expected);

  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByRole('button', { name: 'Clear prior target for Housing', exact: true }).click();
  await expect(housing.locator('summary')).toContainText('$1,000.00 planned');
  await expect(housing.locator('.plan-parent-history')).toContainText('$40.00 recorded directly');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  expected.months['2026-10'].targets.housing = 0;
  expect(await exportedState(page)).toEqual(expected);
});
