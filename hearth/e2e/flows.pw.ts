import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { restoreSample } from './fixtures';

test('legacy restore preserves monthly spending and excludes card payments', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sample market', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('input[type="month"]')).toHaveValue('2026-10');
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
});

test('phone, tablet, and desktop layouts keep page content within the viewport', async ({
  page,
}) => {
  await restoreSample(page);
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Month', 'Transactions', 'Plan', 'Settings']) {
      await page.getByRole('button', { name, exact: true }).click();
      const horizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(horizontalOverflow, `${name} at ${width}px`).toBe(false);
    }
  }
});

test('production app reopens offline with its saved budget', async ({ page, context }) => {
  const externalRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.hostname !== '127.0.0.1')
      externalRequests.push(`${url.origin}${url.pathname}`);
  });
  await restoreSample(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.locator('input[type="month"]')).toHaveValue('2026-10');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('input[type="month"]')).toHaveValue('2026-10');
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
  await page.getByText('More actions', { exact: true }).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Monthly PDF report', exact: true }).click();
  const report = await downloadEvent;
  expect(report.suggestedFilename()).toBe('hearth-2026-10.pdf');
  const reportPath = await report.path();
  expect(reportPath).toBeTruthy();
  expect((await readFile(reportPath!)).subarray(0, 5).toString()).toBe('%PDF-');
  expect(externalRequests).toEqual([]);
});

test('manual edit persists and a refund reduces spending', async ({ page }) => {
  await restoreSample(page);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await page.getByRole('button', { name: 'Add transaction', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add transaction', exact: true });
  await dialog.getByLabel('Date', { exact: true }).fill('2026-10-08');
  await dialog.getByLabel('Amount ($)', { exact: true }).fill('15.00');
  await dialog.getByLabel('Description', { exact: true }).fill('Sample refund');
  await dialog.getByRole('combobox', { name: 'Type', exact: true }).selectOption('refund');
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption('food');
  await dialog.getByLabel('Account nickname', { exact: true }).fill('Sample card');
  await dialog.getByRole('button', { name: 'Save transaction', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('$60.00 net spending', { exact: true })).toBeVisible();
  await page.getByLabel('Category for Sample market', { exact: true }).selectOption('mortgage');
  await expect(page.getByRole('status')).toContainText('Category saved');
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByLabel('Category for Sample market', { exact: true })).toHaveValue(
    'mortgage',
  );
});

test('bulk deletion spans pages and leaves other months intact', async ({ page }) => {
  await restoreSample(page, 105);
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await page.getByText('More actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Select transactions', exact: true }).click();
  await page.getByRole('button', { name: 'Select all filtered (105)', exact: true }).click();
  await expect(page.getByText('105 selected', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const checked = await page
    .getByRole('list', { name: 'Saved transactions' })
    .getByRole('checkbox')
    .evaluateAll((inputs) => inputs.every((input) => (input as HTMLInputElement).checked));
  expect(checked).toBe(true);
  await page.getByRole('button', { name: 'Delete selected', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 105 transactions?', exact: true });
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await dialog.getByRole('button', { name: 'Delete 105 transactions', exact: true }).click();
  await expect(page.getByText('0 transactions', { exact: true })).toBeVisible();
  await page.getByLabel('Budget month', { exact: true }).fill('2026-09');
  await expect(page.getByText('1 transaction', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'September purchase', exact: true })).toBeVisible();
});

test('a second tab cannot silently overwrite a newer budget', async ({ page, context }) => {
  await restoreSample(page);
  const second = await context.newPage();
  await second.goto('/');
  await second.getByRole('button', { name: 'Plan', exact: true }).click();
  await second.getByLabel('Groceries target in dollars', { exact: true }).fill('900.00');
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.getByLabel('Groceries target in dollars', { exact: true }).fill('700.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Monthly plan saved');
  await second.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(second.getByRole('alert')).toContainText('Another tab saved a newer budget');
  await page.reload();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue(
    '700.00',
  );
  await second.close();
});
