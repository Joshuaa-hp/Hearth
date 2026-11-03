import { expect, test } from '@playwright/test';
import { restoreSample } from './fixtures';

test('an unsupported runtime stops before the budget opens and preserves saved data', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('synthetic-missing-runtime') === 'yes') {
      Object.defineProperty(window, 'structuredClone', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    }
  });
  await restoreSample(page);
  await page.evaluate(() => sessionStorage.setItem('synthetic-missing-runtime', 'yes'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Update Hearth', exact: true })).toBeVisible();
  await expect(
    page.getByText('Your saved budget has not been changed.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start my budget', exact: true })).toHaveCount(0);
  await page.evaluate(() => sessionStorage.removeItem('synthetic-missing-runtime'));
  await page.reload();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('3 transactions', { exact: true })).toBeVisible();
  await expect(page.getByText('$75.00 net spending', { exact: true })).toBeVisible();
});
