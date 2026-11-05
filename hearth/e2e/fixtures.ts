import { expect, type Page } from '@playwright/test';

export async function previewSave(page: Page) {
  await page.getByRole('button', { name: 'Preview save', exact: true }).click();
  const acknowledgment = page
    .getByRole('dialog', { name: 'Save transactions', exact: true })
    .getByRole('checkbox');
  if (await acknowledgment.count()) await acknowledgment.check();
}

export function sampleBackup(count = 3) {
  const transactions = [
    {
      id: 'salary',
      date: '2026-10-01',
      description: 'Sample salary',
      cents: 300000,
      kind: 'income',
      account: 'Sample checking',
      category: 'income',
      note: '',
    },
    {
      id: 'market',
      date: '2026-10-02',
      description: 'Sample market',
      cents: 7500,
      kind: 'expense',
      account: 'Sample card',
      category: 'food',
      note: '',
    },
    {
      id: 'payment',
      date: '2026-10-05',
      description: 'Card payment',
      cents: 7500,
      kind: 'transfer',
      account: 'Sample checking',
      category: '',
      note: '',
    },
  ];
  for (let index = 3; index < count; index++) {
    transactions.push({
      id: `row-${index}`,
      date: '2026-10-03',
      description: `Sample purchase ${index}`,
      cents: 100,
      kind: 'expense',
      account: 'Sample card',
      category: 'food',
      note: '',
    });
  }
  transactions.push({
    id: 'other-month',
    date: '2026-09-02',
    description: 'September purchase',
    cents: 900,
    kind: 'expense',
    account: 'Sample card',
    category: 'food',
    note: '',
  });
  return {
    format: 'hearth-budget-v1',
    revision: 12,
    state: {
      categories: [
        { id: 'income', name: 'Income', kind: 'income' },
        { id: 'housing', name: 'Housing', kind: 'expense' },
        { id: 'mortgage', name: 'Mortgage', kind: 'expense', parent: 'housing' },
        { id: 'food', name: 'Groceries', kind: 'expense' },
      ],
      template: {
        starting: 0,
        targets: { income: 300000, housing: 0, mortgage: 100000, food: 50000 },
      },
      months: {
        '2026-10': {
          starting: 50000,
          targets: { income: 300000, housing: 0, mortgage: 100000, food: 50000 },
        },
      },
      transactions,
      rules: [],
      imports: [],
      notes: 'Synthetic test budget. No household data.',
    },
  };
}

export async function restoreSample(page: Page, count = 3) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Restore a backup', exact: true }).click();
  await page.getByLabel('Backup file', { exact: true }).setInputFiles({
    name: 'synthetic-v1.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(sampleBackup(count))),
  });
  await page.getByRole('button', { name: 'Check backup', exact: true }).click();
  await expect(page.getByText('Valid Hearth backup', { exact: true })).toBeVisible();
  await page.getByLabel('I want to replace the current budget with this backup.').check();
  await page.getByRole('button', { name: 'Replace and restore', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('input[type="month"]').fill('2026-10');
}
