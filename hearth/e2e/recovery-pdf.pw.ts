import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { jsPDF } from 'jspdf';
import { previewSave, restoreSample } from './fixtures';

test('an encrypted backup restores the budget after month deletion', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Export backup', exact: true }).click();
  const backupDialog = page.getByRole('dialog', { name: 'Export full backup', exact: true });
  await backupDialog.getByLabel('Backup password', { exact: true }).fill('synthetic test password');
  await backupDialog.getByLabel('Repeat password', { exact: true }).fill('synthetic test password');
  const downloadEvent = page.waitForEvent('download');
  await backupDialog.getByRole('button', { name: 'Export backup', exact: true }).click();
  const download = await downloadEvent;
  const raw = await readFile((await download.path())!, 'utf8');
  expect(JSON.parse(raw).format).toBe('hearth-encrypted-backup');
  expect(raw).not.toContain('Sample salary');
  await expect(backupDialog).toHaveCount(0);

  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await page.getByText('More actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Clear this month', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Clear this month?', exact: true })
    .getByRole('button', { name: 'Delete 3 transactions', exact: true })
    .click();
  await expect(page.getByText('0 transactions', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  const restore = page.getByRole('dialog', { name: 'Restore a backup', exact: true });
  await restore.getByLabel('Backup file', { exact: true }).setInputFiles({
    name: 'encrypted-synthetic.json',
    mimeType: 'application/json',
    buffer: Buffer.from(raw),
  });
  await restore.getByLabel('Backup password', { exact: true }).fill('wrong test password');
  await restore.getByRole('button', { name: 'Check backup', exact: true }).click();
  await expect(restore.getByRole('alert')).toContainText('passphrase is incorrect');
  await restore.getByLabel('Backup password', { exact: true }).fill('synthetic test password');
  await restore.getByRole('button', { name: 'Check backup', exact: true }).click();
  await restore.getByLabel('I want to replace the current budget with this backup.').check();
  await restore.getByRole('button', { name: 'Replace and restore', exact: true }).click();
  await expect(restore).toHaveCount(0);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
});

test('a real PDF file is parsed with local worker assets and legacy Promise support', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Safari 16.4 lacks this API. PDF.js must provide its own local compatibility code.
    Object.defineProperty(Promise, 'withResolvers', {
      value: undefined,
      configurable: true,
      writable: true,
    });
  });
  const document = new jsPDF();
  document.text('ELECTRONIC WITHDRAWALS', 20, 30);
  document.text('10/04 SAMPLE UTILITY 42.50 100.00', 20, 40);
  const pdf = Buffer.from(document.output('arraybuffer'));
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.hostname !== '127.0.0.1') external.push(url.origin);
  });
  await restoreSample(page);
  await page.getByRole('button', { name: 'Import transactions', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill('PDF sample checking');
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'synthetic-statement.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByLabel('Statement ending date', { exact: true }).fill('2026-10-31');
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Review transactions', exact: true }),
  ).toBeVisible();
  await page.locator('.import-description').click();
  const editor = page.getByRole('dialog', { name: 'Transaction details', exact: true });
  await expect(editor.getByRole('textbox', { name: 'Description', exact: true })).toHaveValue(
    'SAMPLE UTILITY',
  );
  await expect(editor.getByRole('textbox', { name: 'Amount ($)', exact: true })).toHaveValue(
    '42.50',
  );
  await expect(editor.locator('.import-original pre')).toContainText(
    '10/04 SAMPLE UTILITY 42.50 100.00',
  );
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await previewSave(page);
  await page.getByRole('button', { name: 'Save 1 transaction', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await expect(page.getByText('$117.50 net spending', { exact: true })).toBeVisible();
  expect(external).toEqual([]);
});
