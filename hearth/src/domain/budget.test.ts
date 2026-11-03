import { describe, expect, it } from 'vitest';
import {
  categoryActual,
  createEmptyState,
  formatMoney,
  getPlan,
  parseMoney,
  summarizeMonth,
} from './budget';
import { migrateBackup, validateState, validDate, MAX_CENTS } from './validation';
import type { Transaction } from './types';

const transaction = (
  id: string,
  kind: Transaction['kind'],
  cents: number,
  category = '',
): Transaction => ({
  id,
  kind,
  cents,
  category,
  date: '2026-10-03',
  description: 'Synthetic transaction',
  account: 'Everyday',
});

describe('whole-cent accounting', () => {
  it('parses decimal input without floating point multiplication errors', () => {
    expect(parseMoney('12.10')).toBe(1210);
    expect(parseMoney('0.29')).toBe(29);
    expect(parseMoney('-12.10', true)).toBe(-1210);
    for (const invalid of ['1.005', '1e2', '$1', '-1', 'NaN', '', '1,200.00'])
      expect(() => parseMoney(invalid)).toThrow();
  });

  it('formats cents exactly even at the safe integer boundary', () => {
    expect(formatMoney(Number.MAX_SAFE_INTEGER)).toBe('$90,071,992,547,409.91');
    expect(formatMoney(-Number.MAX_SAFE_INTEGER)).toBe('-$90,071,992,547,409.91');
    expect(formatMoney(29)).toBe('$0.29');
    expect(Object.is(parseMoney('-0', true), -0)).toBe(false);
  });

  it('subtracts refunds from spending and excludes transfers', () => {
    const state = createEmptyState();
    state.template.starting = 1000;
    state.template.targets.income = 20_000;
    state.template.targets.groceries = 5000;
    state.transactions = [
      transaction('income', 'income', 20_000, 'income'),
      transaction('purchase', 'expense', 5000, 'groceries'),
      transaction('refund', 'refund', 2000, 'groceries'),
      transaction('payment', 'transfer', 5000),
    ];
    expect(summarizeMonth(state, '2026-10')).toEqual({
      income: 20_000,
      expenses: 5000,
      refunds: 2000,
      netSpending: 3000,
      transfers: 5000,
      starting: 1000,
      available: 18_000,
      plannedIncome: 20_000,
      plannedExpenses: 5000,
      uncategorized: 0,
      transactionCount: 4,
    });
    expect(categoryActual(state, 'groceries', '2026-10')).toBe(3000);
    expect(summarizeMonth(state, '2026-09').transactionCount).toBe(0);
  });

  it('supports a net refund month and a separate monthly plan', () => {
    const state = createEmptyState();
    state.months['2026-10'] = { starting: -100, targets: { groceries: 1000 } };
    state.transactions = [transaction('refund', 'refund', 2000, 'groceries')];
    expect(getPlan(state, '2026-10').starting).toBe(-100);
    expect(summarizeMonth(state, '2026-10').netSpending).toBe(-2000);
    expect(summarizeMonth(state, '2026-10').available).toBe(1900);
    expect(getPlan(state, '2026-09')).toBe(state.template);
  });
});

describe('validation and migration', () => {
  it('validates real calendar dates', () => {
    expect(validDate('2024-02-29')).toBe('2024-02-29');
    for (const invalid of ['2026-02-29', '2026-04-31', '0000-01-01', '2026-13-01', '2026-01-00'])
      expect(() => validDate(invalid)).toThrow();
  });

  it('rejects inconsistent categories and duplicate IDs', () => {
    const state = createEmptyState();
    state.transactions = [transaction('x', 'income', 100, 'groceries')];
    expect(() => validateState(state)).toThrow(/does not match/);
    state.transactions = [transaction('x', 'transfer', 100, 'groceries')];
    expect(() => validateState(state)).toThrow(/does not match/);
    state.transactions = [transaction('x', 'expense', 100), transaction('x', 'expense', 100)];
    expect(() => validateState(state)).toThrow(/unique/);
  });

  it('limits hierarchy and keeps archived category history valid', () => {
    const state = createEmptyState();
    state.categories[1].archived = true;
    state.transactions = [transaction('old', 'expense', 100, 'home')];
    expect(validateState(state).transactions).toHaveLength(1);
    state.categories.push(
      { id: 'child', name: 'Child', kind: 'expense', parent: 'home' },
      { id: 'grandchild', name: 'Grandchild', kind: 'expense', parent: 'child' },
    );
    expect(() => validateState(state)).toThrow(/top-level/);
  });

  it('rejects prototype keys and nonzero excluded targets', () => {
    const state = createEmptyState();
    state.template.targets = JSON.parse('{"__proto__":1}');
    expect(() => validateState(state)).toThrow(/Unknown plan/);
    state.template.targets = { groceries: 100 };
    state.template.excluded = ['groceries'];
    expect(() => validateState(state)).toThrow(/zero target/);
  });

  it('rejects totals beyond exact integer calculation', () => {
    const state = createEmptyState();
    state.transactions = Array.from({ length: 91_000 }, (_, index) =>
      transaction(String(index), 'expense', MAX_CENTS),
    );
    expect(() => validateState(state)).toThrow(/exact calculation limit/);
  });

  it('reserves exact arithmetic space for planned spending plus net refunds', () => {
    const state = createEmptyState();
    state.categories = Array.from({ length: 200 }, (_, index) => ({
      id: `expense-${index}`,
      name: `Synthetic ${index}`,
      kind: 'expense',
    }));
    state.template = {
      starting: 0,
      targets: Object.fromEntries(state.categories.map((category) => [category.id, MAX_CENTS])),
      excluded: [],
    };
    state.transactions = Array.from({ length: 90_000 }, (_, index) => ({
      ...transaction(`refund-${index}`, 'refund', MAX_CENTS, 'expense-0'),
    }));
    expect(() => validateState(state)).toThrow(/exact calculation limit/);
    // The same transaction total is safe when the actual plan needs no extra reserve.
    state.template.targets = {};
    const validated = validateState(state);
    const summary = summarizeMonth(validated, '2026-10');
    expect(Number.isSafeInteger(summary.plannedExpenses - summary.netSpending)).toBe(true);
    expect(() => formatMoney(summary.plannedExpenses - summary.netSpending)).not.toThrow();
  });

  it('preserves v1 IDs and source fingerprints, including old duplicates', () => {
    const state = createEmptyState();
    state.transactions = [
      { ...transaction('one', 'expense', 100), fingerprint: 'legacy-source' },
      { ...transaction('two', 'expense', 100), fingerprint: 'legacy-source' },
    ];
    const migrated = migrateBackup({ format: 'hearth-budget-v1', revision: 5, state });
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.revision).toBe(5);
    expect(migrated.state.transactions.map((t) => t.fingerprint)).toEqual([
      'legacy-source',
      'legacy-source',
    ]);
  });

  it('rejects future schemas, bad revision metadata, and invalid save dates', () => {
    const snapshot = {
      schemaVersion: 2,
      revision: 1,
      savedAt: '2026-11-03T10:00:00.000Z',
      state: createEmptyState(),
    };
    expect(() => migrateBackup({ ...snapshot, schemaVersion: 3 })).toThrow(/unsupported/);
    expect(() => migrateBackup({ ...snapshot, revision: -1 })).toThrow(/revision/);
    expect(() => migrateBackup({ ...snapshot, savedAt: '2026-02-30T10:00:00.000Z' })).toThrow();
  });

  it('rejects unknown backup and nested fields instead of discarding future data', () => {
    const state = createEmptyState();
    expect(() => migrateBackup({ state, revision: 0, futureAccounts: [] })).toThrow(
      /unsupported fields/,
    );
    expect(() => validateState({ ...state, futureAccounts: [] })).toThrow(/structure/);
    expect(() =>
      validateState({ ...state, categories: [{ ...state.categories[0], futureColor: 'green' }] }),
    ).toThrow(/unsupported fields/);
    expect(() =>
      validateState({ ...state, template: { ...state.template, rollover: 500 } }),
    ).toThrow(/unsupported fields/);
    expect(() =>
      validateState({
        ...state,
        transactions: [{ ...transaction('x', 'expense', 100), splits: [] }],
      }),
    ).toThrow(/unsupported fields/);
  });

  it('accepts known v1 preview metadata without changing financial values', () => {
    const state = createEmptyState();
    const legacy = {
      ...transaction('legacy', 'expense', 100),
      fingerprint: 'source',
      source_line: 2,
      bank_category: 'Food',
      include: true,
      duplicate: false,
      review_reason: '',
      reviewed: true,
    };
    const migrated = migrateBackup({
      format: 'hearth-budget-v1',
      revision: 1,
      state: { ...state, transactions: [legacy] },
    });
    expect(migrated.state.transactions[0]).toMatchObject({
      id: 'legacy',
      cents: 100,
      fingerprint: 'source',
      reviewed: true,
    });
    expect(migrated.state.transactions[0]).not.toHaveProperty('include');
  });
});
