import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { restoreSample } from './fixtures';

test('a cached app update waits for open work and retains the budget', async ({
  page,
  context,
}) => {
  const workerPath = new URL('../dist/sw.js', import.meta.url);
  const original = await readFile(workerPath, 'utf8');
  const cacheName = `hearth-shell-synthetic-update-${Date.now()}`;
  const updated = original.replace(
    /const CACHE_NAME = CACHE_PREFIX \+ "[a-f0-9]+";/,
    `const CACHE_NAME = ${JSON.stringify(cacheName)};`,
  );
  expect(updated).not.toBe(original);
  try {
    await restoreSample(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.getByRole('button', { name: 'Plan', exact: true }).click();
    await page.getByLabel('Groceries target in dollars', { exact: true }).fill('777.00');
    await writeFile(workerPath, updated);
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await expect
      .poll(() =>
        page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting),
      )
      .toBe(true);
    await expect(page.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue(
      '777.00',
    );
    await expect(page.getByText('Unsaved changes', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Save plan', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Monthly plan saved');
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto('/');
    await expect(reopened.getByLabel('Budget month', { exact: true })).toHaveValue('2026-10');
    await expect
      .poll(() =>
        reopened.evaluate(async (name) => (await caches.keys()).includes(name), cacheName),
      )
      .toBe(true);
    await reopened.getByRole('button', { name: 'Plan', exact: true }).click();
    await expect(reopened.getByLabel('Groceries target in dollars', { exact: true })).toHaveValue(
      '777.00',
    );
    await reopened.getByRole('button', { name: 'Transactions', exact: true }).click();
    await expect(reopened.getByText('$75.00 net spending', { exact: true })).toBeVisible();
    await reopened.close();
  } finally {
    await writeFile(workerPath, original);
  }
});
