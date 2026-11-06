import { expect, test, type Page } from '@playwright/test';
import { jsPDF } from 'jspdf';
import { restoreSample, previewSave, sampleBackup } from './fixtures';

async function readSample(page: Page, csv: string) {
  await restoreSample(page);
  await readFile(page, csv);
}

async function readFile(page: Page, csv: string) {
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

test('existing parent assignments and saved categories survive Whole Ledger edits', async ({
  page,
}) => {
  const original = sampleBackup();
  original.state.transactions[1].category = 'housing';
  original.state.template.targets.housing = 12000;
  const backup = {
    ...original,
    state: { ...original.state, rules: [{ match: 'LEGACY GROUP', category: 'housing' }] },
  };
  await page.goto('/');
  await page.getByRole('button', { name: 'Restore a backup', exact: true }).click();
  await page.getByLabel('Backup file', { exact: true }).setInputFiles({
    name: 'synthetic-parent.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole('button', { name: 'Check backup', exact: true }).click();
  await page.getByLabel('I want to replace the current budget with this backup.').check();
  await page.getByRole('button', { name: 'Replace and restore', exact: true }).click();
  await readFile(
    page,
    'Date,Description,Amount\n09/04/2026,LEGACY GROUP,-12.00\n09/04/2026,NEW LEAF,-15.00',
  );
  const legacy = page.getByRole('combobox', { name: 'Category for LEGACY GROUP', exact: true });
  await expect(legacy).toHaveValue('housing');
  await expect(legacy.locator('option[value="housing"]')).toBeDisabled();
  const leaf = page.getByRole('combobox', { name: 'Category for NEW LEAF', exact: true });
  await expect(leaf.locator('option[value="housing"]')).toHaveCount(0);
  await leaf.selectOption('mortgage');
  await page
    .getByRole('combobox', { name: 'Type for LEGACY GROUP', exact: true })
    .selectOption('refund');
  await expect(legacy).toHaveValue('housing');
  await previewSave(page);
  await page.getByRole('button', { name: 'Save 2 transactions', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Export backup', exact: true }).click();
  const exportDialog = page.getByRole('dialog', { name: 'Export full backup', exact: true });
  await exportDialog.getByLabel('Protect this backup with a password', { exact: true }).uncheck();
  const downloadPromise = page.waitForEvent('download');
  await exportDialog.getByRole('button', { name: 'Export backup', exact: true }).click();
  const downloaded = await downloadPromise;
  const stream = await downloaded.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const exported = JSON.parse(Buffer.concat(chunks).toString());
  expect(exported.state.categories).toEqual(backup.state.categories);
  expect(exported.state.template).toEqual({ ...backup.state.template, excluded: [] });
  expect(exported.state.rules).toEqual(backup.state.rules);
  expect(
    exported.state.transactions.find((row: { id: string }) => row.id === 'market').category,
  ).toBe('housing');
  expect(
    exported.state.transactions.find(
      (row: { description: string }) => row.description === 'LEGACY GROUP',
    ).category,
  ).toBe('housing');
});

test('Whole Ledger exposes every page and edits Type with grouped leaf categories', async ({
  page,
}) => {
  await readSample(
    page,
    'Date,Description,Amount\n' +
      Array.from({ length: 60 }, (_, index) => `09/04/2026,Whole Ledger ${index + 1},-10.00`).join(
        '\n',
      ),
  );
  const nav = page.getByRole('navigation', { name: 'Transaction navigation', exact: true });
  const rows = page.locator('.import-ledger-row');
  await expect(nav).toContainText('Rows 1 to 25 of 60');
  expect((await nav.boundingBox())!.y).toBeLessThan((await rows.first().boundingBox())!.y);
  await expect(page.locator('.import-hidden-count')).toHaveText(
    '60 selected, including 35 outside this page',
  );
  await nav.getByLabel('Transaction page').selectOption('2');
  await expect(nav).toContainText('Rows 51 to 60 of 60');
  await expect(rows).toHaveCount(10);
  await expect(page.locator('.import-hidden-count')).toContainText('50 outside this page');
  await page.getByLabel('Search descriptions', { exact: true }).fill('Whole Ledger 60');
  await expect(rows).toHaveCount(1);
  await expect(page.locator('.import-hidden-count')).toContainText('59 outside this page');
  await page.getByLabel('Search descriptions', { exact: true }).fill('');
  const row = rows.first();
  const category = row.getByRole('combobox', { name: /^Category for/ });
  const type = row.getByRole('combobox', { name: /^Type for/ });
  await expect(category.locator('optgroup[label="Housing"] option')).toHaveText(['Mortgage']);
  await expect(category.locator('option[value="housing"]')).toHaveCount(0);
  await category.selectOption('mortgage');
  await type.focus();
  const originalNode = await type.elementHandle();
  await type.selectOption('refund');
  await expect(category).toHaveValue('mortgage');
  await expect(type).toBeFocused();
  expect(await originalNode!.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.locator('.review-totals').getByText('$580.00', { exact: true })).toBeVisible();
  await type.selectOption('income');
  await expect(category).toHaveValue('');
  await expect(category.locator('option[value="mortgage"]')).toHaveCount(0);
  await category.selectOption('income');
  await type.selectOption('transfer');
  await expect(row.getByRole('combobox', { name: /^Category for/ })).toHaveCount(0);
  await expect(page.locator('.review-totals').getByText('$590.00', { exact: true })).toBeVisible();
  await row.locator('.import-description').click();
  const dialog = page.getByRole('dialog', { name: 'Transaction details', exact: true });
  await expect(dialog.locator('.import-original')).toContainText(
    '09/04/2026,Whole Ledger 1,-10.00',
  );
  await expect(dialog.locator('.import-original')).toContainText('Expense');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await type.selectOption('expense');
  await expect(type).toHaveValue('expense');
  await expect(row.getByRole('combobox', { name: /^Category for/ })).toBeVisible();
  expect(
    await type.evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('inline Type resolves its issue but cannot approve a duplicate', async ({ page }) => {
  await readSample(
    page,
    'Date,Description,Amount\n09/04/2026,SYNTHETIC MATCH,-12.34\n09/05/2026,SYNTHETIC MATCH,-12.34\n09/06/2026,ONLINE TRANSFER,-40.00',
  );
  const rows = page.locator('.import-ledger-row');
  await rows
    .nth(0)
    .getByRole('combobox', { name: /^Category for/ })
    .selectOption('food');
  await rows.nth(0).locator('.import-description').click();
  await page.getByRole('button', { name: 'Keep as separate', exact: true }).click();
  await rows
    .nth(0)
    .getByRole('combobox', { name: /^Type for/ })
    .selectOption('refund');
  await rows
    .nth(0)
    .getByRole('combobox', { name: /^Type for/ })
    .selectOption('expense');
  await rows.nth(1).getByRole('checkbox').uncheck();
  await rows
    .nth(2)
    .getByRole('combobox', { name: /^Type for/ })
    .selectOption('transfer');
  await previewSave(page);
  await expect(page.getByRole('dialog')).toContainText('1 selected rows need a duplicate');
  await expect(
    page.getByRole('button', { name: 'Save 2 transactions', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Back to rows', exact: true }).click();
  await rows.nth(0).locator('.import-description').click();
  await page.getByRole('button', { name: 'Keep as separate', exact: true }).click();
  await previewSave(page);
  await page.getByRole('button', { name: 'Save 2 transactions', exact: true }).click();
  await expect(page.getByLabel('Budget month', { exact: true })).toHaveValue('2026-09');
  await expect(page.getByText('$21.34 net spending', { exact: true })).toBeVisible();
});

test('phone row controls keep keyboard focus above the save bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await readSample(
    page,
    'Date,Description,Amount\n' +
      Array.from(
        { length: 30 },
        (_, index) => `09/04/2026,Keyboard sample ${index + 1},-1.00`,
      ).join('\n'),
  );
  await page.getByRole('combobox', { name: 'Review filter', exact: true }).selectOption('selected');
  await expect(page.locator('.import-ledger-row')).toHaveCount(25);
  await page.locator('.import-ledger-row').first().getByRole('checkbox').focus();
  for (let step = 0; step < 48; step++) {
    await page.keyboard.press('Tab');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const active = document.activeElement;
          if (!active?.closest('.import-ledger-row')) return true;
          const bounds = active.getBoundingClientRect();
          const footer = document.querySelector('.review-save-bar')!.getBoundingClientRect();
          return bounds.top >= 0 && bounds.bottom <= footer.top;
        }),
      )
      .toBe(true);
  }
  await page
    .getByRole('navigation', { name: 'Transaction navigation' })
    .getByLabel('Transaction page')
    .selectOption('1');
  await expect(page.locator('.import-ledger-row')).toHaveCount(5);
  await page.locator('.import-description').first().click();
  await expect(
    page.getByRole('dialog', { name: 'Transaction details', exact: true }),
  ).toBeVisible();
});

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
  const category = first.getByRole('combobox', { name: /^Category for/ });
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
  await dialog.getByRole('button', { name: 'Update row', exact: true }).click();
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
