import { describe, expect, it } from 'vitest';
import { monthReport } from '../export';
import { createEmptyState, summarizeMonth } from './budget';
import { validateState } from './validation';
import type { Transaction } from './types';

describe('shared financial meaning across the app and reports', () => {
  it('keeps archived subcategories, uncategorized refunds, and transfers consistent', () => {
    const state = createEmptyState();
    state.categories.push({
      id: 'internet',
      name: 'Internet',
      kind: 'expense',
      parent: 'home',
      archived: true,
    });
    state.months['2026-10'] = {
      starting: 10_000,
      targets: { income: 50_000, home: 15_000, internet: 6000, groceries: 0 },
      excluded: ['groceries'],
    };
    const tx = (
      id: string,
      kind: Transaction['kind'],
      cents: number,
      category = '',
      date = '2026-10-03',
    ): Transaction => ({
      id,
      kind,
      cents,
      category,
      date,
      description: 'Synthetic report row',
      account: 'Everyday',
    });
    state.transactions = [
      tx('income', 'income', 50_000, 'income'),
      tx('home', 'expense', 10_000, 'home'),
      tx('internet', 'expense', 5000, 'internet'),
      tx('uncategorized', 'expense', 2000),
      tx('internet-refund', 'refund', 1000, 'internet'),
      tx('uncategorized-refund', 'refund', 500),
      tx('card-payment', 'transfer', 20_000),
      tx('other-month', 'expense', 500, 'home', '2026-09-03'),
    ];
    const validated = validateState(state),
      app = summarizeMonth(validated, '2026-10'),
      report = monthReport(validated, '2026-10');
    expect(app).toMatchObject({
      income: 50_000,
      expenses: 17_000,
      refunds: 1500,
      netSpending: 15_500,
      transfers: 20_000,
      available: 44_500,
      plannedExpenses: 21_000,
      uncategorized: 2,
      transactionCount: 7,
    });
    expect(report).toMatchObject({
      income: app.income,
      refunds: app.refunds,
      spending: app.netSpending,
      transfers: app.transfers,
      plannedIncome: app.plannedIncome,
      plannedSpending: app.plannedExpenses,
      uncategorized: app.uncategorized,
    });
    expect(report.categories.find((category) => category.id === 'internet')).toMatchObject({
      planned: 6000,
      actual: 4000,
    });
    expect(
      report.categories.find((category) => category.id === 'uncategorized-expense'),
    ).toMatchObject({ planned: 0, actual: 1500 });
    expect(
      report.categories
        .filter((category) => category.kind === 'expense')
        .reduce((sum, category) => sum + category.actual, 0),
    ).toBe(app.netSpending);
  });
});
