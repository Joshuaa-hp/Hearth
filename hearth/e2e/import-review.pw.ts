import { expect, test, type Page } from '@playwright/test';
import { jsPDF } from 'jspdf';
import { restoreSample, previewSave } from './fixtures';

async function readSample(page: Page, csv: string) {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Import transactions', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill('Synthetic checking');
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption('bank');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'synthetic-review.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
}

test('compact rows and original source work at desktop, tablet, and phone widths', async ({
  page,
}, info) => {
  const csv =
    'Date,Description,Amount\n' +
    Array.from(
      { length: 30 },
      (_, index) => `09/04/2026,"Synthetic merchant ${index + 1}, west",-12.34`,
    ).join('\n');
  await readSample(page, csv);
  const first = page.locator('.import-ledger-row').first();
  expect((await first.boundingBox())!.height).toBeLessThanOrEqual(58);
  await expect(page.getByText('I reviewed this transaction', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Reviewed', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Mark.*reviewed/ })).toHaveCount(0);
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect((await first.boundingBox())!.height).toBeLessThanOrEqual(58);
    const scrollBox = await page.locator('.import-ledger-scroll').boundingBox();
    expect(scrollBox!.height).toBeGreaterThan(300);
    await page.screenshot({ path: info.outputPath(`review-${width}.png`), fullPage: true });
  }
  await first.locator('.import-description').click();
  const dialog = page.getByRole('dialog', { name: 'Transaction details', exact: true });
  const source = dialog.locator('.import-original');
  await expect(source.locator('pre')).toHaveText('09/04/2026,"Synthetic merchant 1, west",-12.34');
  expect(await source.evaluate((el) => el.closest('details'))).toBeNull();
  await page.screenshot({ path: info.outputPath('source-phone.png'), fullPage: true });
  const original = await source.innerText();
  await dialog.getByLabel('Description', { exact: true }).fill('Edited merchant');
  await dialog.getByLabel('Date', { exact: true }).fill('2026-09-05');
  await dialog.getByLabel('Amount ($)', { exact: true }).fill('15.20');
  await dialog.getByText('Note', { exact: true }).click();
  await dialog
    .getByRole('textbox', { name: 'Note (optional)', exact: true })
    .fill('Keep this household note.');
  await dialog.getByRole('button', { name: 'Update row', exact: true }).click();
  await expect(first.locator('.import-description')).toBeFocused();
  await first.locator('.import-description').click();
  expect(await source.innerText()).toBe(original);
  await expect(dialog.getByLabel('Description', { exact: true })).toHaveValue('Edited merchant');
  await dialog.getByText('Note', { exact: true }).click();
  await expect(dialog.getByRole('textbox', { name: 'Note (optional)', exact: true })).toHaveValue(
    'Keep this household note.',
  );
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole('group', { name: 'Review filter', exact: true })
    .getByRole('button', { name: /^Needs attention/ })
    .click();
  const category = first.getByRole('combobox');
  await category.focus();
  await category.selectOption('food');
  await expect(page.locator('.import-description').first()).toBeFocused();
  await expect(page.locator('.import-description').first()).toContainText('Synthetic merchant 2');
});

test('specific decisions replace general review and only selected rows are saved', async ({
  page,
}, info) => {
  await readSample(
    page,
    'Date,Description,Amount\n09/04/2026,SYNTHETIC MARKET,-12.34\n09/05/2026,SYNTHETIC MARKET,-12.34\n09/06/2026,ONLINE TRANSFER,-40.00',
  );
  const rows = page.locator('.import-ledger-row');
  const dialog = page.getByRole('dialog', { name: 'Transaction details', exact: true });
  await previewSave(page);
  await expect(
    page.getByRole('button', { name: 'Save 3 transactions', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Back to rows', exact: true }).click();
  await rows.nth(0).locator('.import-description').click();
  await expect(dialog.locator('.import-match')).toContainText('09/05/2026,SYNTHETIC MARKET,-12.34');
  await page.screenshot({ path: info.outputPath('duplicate-decision.png'), fullPage: true });
  await dialog.getByRole('button', { name: 'Keep as separate', exact: true }).click();
  await rows.nth(0).getByRole('checkbox').uncheck();
  await rows.nth(0).getByRole('checkbox').check();
  await rows.nth(0).locator('.import-description').click();
  await expect(dialog.getByRole('button', { name: 'Keep as separate', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep as separate', exact: true }).click();
  await rows.nth(1).locator('.import-description').click();
  await dialog.getByRole('button', { name: 'Exclude row', exact: true }).click();
  await expect(rows.nth(1).getByRole('checkbox')).not.toBeChecked();
  await rows.nth(2).locator('.import-description').click();
  await dialog.getByRole('radio', { name: 'Transfer / payment', exact: true }).check();
  await dialog.getByRole('button', { name: 'Use Transfer / payment', exact: true }).click();
  await previewSave(page);
  await page.getByRole('button', { name: 'Save 2 transactions', exact: true }).click();
  await expect(page.getByLabel('Budget month', { exact: true })).toHaveValue('2026-09');
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$21.34 net spending', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
});

test('unread CSV and PDF lines stay visible and cannot be saved as partial imports', async ({
  page,
}) => {
  await readSample(
    page,
    'Date,Description,Amount\n09/04/2026,SYNTHETIC VALID,-12.34\n09/05/2026,SYNTHETIC UNREAD,???',
  );
  const unread = page.getByRole('region', { name: 'Unread source rows', exact: true });
  await expect(unread).toContainText('09/05/2026,SYNTHETIC UNREAD,???');
  expect(await unread.evaluate((el) => el.closest('details'))).toBeNull();
  await expect(page.getByRole('button', { name: 'Preview save', exact: true })).toHaveCount(0);
  const pdf = new jsPDF();
  pdf.text('ELECTRONIC WITHDRAWALS', 20, 30);
  pdf.text('09/04 SYNTHETIC VALID 12.34', 20, 40);
  pdf.text('09/05 SYNTHETIC UNREAD ???', 20, 50);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'synthetic-partial.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf.output('arraybuffer')),
  });
  await page.getByLabel('Statement ending date', { exact: true }).fill('2026-09-30');
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(unread).toContainText('09/05 SYNTHETIC UNREAD ???');
  await previewSave(page);
  await expect(
    page.getByRole('button', { name: 'Save 1 transaction', exact: true }),
  ).toBeDisabled();
});
