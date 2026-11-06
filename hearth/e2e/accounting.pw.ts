import { expect, test, type Page } from '@playwright/test';
import { previewSave } from './fixtures';

async function importRows(
  page: Page,
  nickname: string,
  accountType: 'bank' | 'card',
  csv: string,
  count: number,
) {
  const monthImport = page.getByRole('button', { name: 'Import transactions', exact: true });
  if (await monthImport.isVisible()) await monthImport.click();
  else await page.getByRole('button', { name: 'Import file', exact: true }).click();
  await page.getByLabel('Account nickname', { exact: true }).fill(nickname);
  await page.getByRole('combobox', { name: 'Account type', exact: true }).selectOption(accountType);
  await page.locator('input[type="file"]').setInputFiles({
    name: `synthetic-${accountType}.csv`,
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await page.getByRole('button', { name: 'Review file', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Review transactions', exact: true }),
  ).toBeVisible();
  // These two loan payments are separate real occurrences in the synthetic file.
  const loans = page
    .locator('.import-description')
    .filter({ hasText: 'SAMPLE STUDENT LOAN PAYMENT' });
  for (let index = 0; index < (await loans.count()); index++) {
    await loans.nth(index).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Keep as separate', exact: true })
      .click();
  }
  await previewSave(page);
  await page.getByRole('button', { name: `Save ${count} transactions`, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
}

test('two accounts count card purchases once and keep legitimate repeated loan payments', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Start my budget', exact: false }).click();
  await page.getByLabel('Budget month', { exact: true }).fill('2026-10');
  const card = [
    'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
    '09/01/2026,09/02/2026,SAMPLE MARKET,Groceries,Sale,-100.00,',
    '09/02/2026,09/03/2026,SAMPLE HARDWARE,Home,Sale,-250.00,',
    '09/02/2026,09/03/2026,SAMPLE FUEL,Transport,Sale,-50.00,',
    '09/04/2026,09/05/2026,SAMPLE RETURN,Home,Return,20.00,',
    '09/05/2026,09/06/2026,PAYMENT THANK YOU,,Payment,400.00,',
  ].join('\r\n');
  await importRows(page, 'Sample card', 'card', card, 5);
  await expect(page.getByLabel('Budget month', { exact: true })).toHaveValue('2026-09');
  await expect(page.getByText('$380.00 net spending', { exact: true })).toBeVisible();
  const bank = [
    'Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #',
    'CREDIT,09/01/2026,SAMPLE PAYROLL,2000.00,ACH_CREDIT,2000.00,,',
    'DEBIT,09/05/2026,CHASE CREDIT CRD EPAY,-400.00,ACH_DEBIT,1600.00,,',
    'DEBIT,09/15/2026,SAMPLE STUDENT LOAN PAYMENT,-50.00,ACH_DEBIT,1550.00,,',
    'DEBIT,09/16/2026,SAMPLE STUDENT LOAN PAYMENT,-50.00,ACH_DEBIT,1500.00,,',
    'DEBIT,09/17/2026,TRANSFER FEE,-5.00,FEE_TRANSACTION,1495.00,,',
  ].join('\r\n');
  await importRows(page, 'Sample checking', 'bank', bank, 5);
  await expect(page.getByText('10 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$485.00 net spending', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'SAMPLE STUDENT LOAN PAYMENT', exact: true }),
  ).toHaveCount(2);
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  await expect(
    page
      .locator('.stat')
      .filter({ has: page.locator('span', { hasText: /^Income$/ }) })
      .locator('strong'),
  ).toHaveText('$2,000.00');
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('$485.00 net spending', { exact: true })).toBeVisible();
});
