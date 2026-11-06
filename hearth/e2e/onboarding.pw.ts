import { expect, test } from '@playwright/test';

test('an empty phone month exposes its next actions and becomes a saved budget', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Start my budget', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Your month starts here', exact: true }),
  ).toBeVisible();
  const month = await page.getByLabel('Budget month', { exact: true }).inputValue();
  const expectedMonth = await page.evaluate(() => {
    const previous = new Date();
    previous.setDate(1);
    previous.setMonth(previous.getMonth() - 1);
    return `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
  });
  expect(month).toBe(expectedMonth);

  for (const name of ['Import transactions', 'Add a transaction', 'Set monthly targets']) {
    const action = page.getByRole('button', { name, exact: true });
    await expect(action).toHaveCount(1);
    const bounds = await action.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThan(760);
  }

  await page.getByRole('button', { name: 'Set monthly targets', exact: true }).click();
  await page.getByLabel('Groceries target in dollars', { exact: true }).fill('100.00');
  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page.locator('.save-state')).toContainText('Saved plan');
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  await expect(page.getByText('Spending left', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Your month starts here', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Add a transaction', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Add transaction', exact: true });
  await dialog.getByLabel('Date', { exact: true }).fill(`${month}-01`);
  await dialog.getByLabel('Description', { exact: true }).fill('Quick start sample');
  await dialog.getByLabel('Amount ($)', { exact: true }).fill('25.00');
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption('groceries');
  await dialog.getByLabel('Account nickname', { exact: true }).fill('Synthetic checking');
  await dialog.getByRole('button', { name: 'Save transaction', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Budget month', { exact: true })).toHaveValue(month);
  await expect(page.getByText('$75.00', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Transactions', exact: true }).click();
  await expect(page.getByText('1 transaction', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Quick start sample', exact: true })).toBeVisible();
});
