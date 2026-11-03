import type { BudgetState, MonthSummary, Plan } from './types';
import { MAX_CENTS, validMonth, wholeCents, ValidationError } from './validation';

export function createEmptyState(): BudgetState {
  const categories = [
    { id: 'income', name: 'Income', kind: 'income' as const },
    { id: 'home', name: 'Home', kind: 'expense' as const },
    { id: 'groceries', name: 'Groceries', kind: 'expense' as const },
    { id: 'transport', name: 'Transport', kind: 'expense' as const },
    { id: 'health', name: 'Health', kind: 'expense' as const },
    { id: 'personal', name: 'Personal', kind: 'expense' as const },
    { id: 'giving', name: 'Giving', kind: 'expense' as const },
    { id: 'savings', name: 'Savings', kind: 'expense' as const },
  ];
  return {
    categories,
    template: {
      starting: 0,
      targets: Object.fromEntries(categories.map((c) => [c.id, 0])),
      excluded: [],
    },
    months: {},
    transactions: [],
    rules: [],
    imports: [],
    notes: '',
  };
}

export function getPlan(state: BudgetState, month: string): Plan {
  return state.months[validMonth(month)] ?? state.template;
}

export function categoryActual(state: BudgetState, categoryId: string, month: string): number {
  validMonth(month);
  return state.transactions.reduce(
    (sum, t) =>
      sum +
      (t.category === categoryId && t.date.startsWith(month)
        ? t.kind === 'refund'
          ? -t.cents
          : t.kind === 'transfer'
            ? 0
            : t.cents
        : 0),
    0,
  );
}

export function summarizeMonth(state: BudgetState, month: string): MonthSummary {
  const plan = getPlan(state, month);
  const rows = state.transactions.filter((t) => t.date.startsWith(month));
  const total = (kind: string) => rows.reduce((sum, t) => sum + (t.kind === kind ? t.cents : 0), 0);
  const income = total('income'),
    expenses = total('expense'),
    refunds = total('refund');
  const excluded = new Set(plan.excluded ?? []);
  const planned = (kind: string) =>
    state.categories.reduce(
      (sum, c) => sum + (c.kind === kind && !excluded.has(c.id) ? (plan.targets[c.id] ?? 0) : 0),
      0,
    );
  return {
    income,
    expenses,
    refunds,
    netSpending: expenses - refunds,
    transfers: total('transfer'),
    starting: plan.starting,
    available: plan.starting + income - expenses + refunds,
    plannedIncome: planned('income'),
    plannedExpenses: planned('expense'),
    uncategorized: rows.filter((t) => t.kind !== 'transfer' && !t.category).length,
    transactionCount: rows.length,
  };
}

export function formatMoney(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new ValidationError('Amount must use whole cents.');
  const magnitude = Math.abs(cents);
  const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(
    Math.floor(magnitude / 100),
  );
  return `${cents < 0 ? '-' : ''}$${whole}.${String(magnitude % 100).padStart(2, '0')}`;
}

export function parseMoney(input: string, signed = false): number {
  const value = input.trim();
  if (!(signed ? /^-?\d+(?:\.\d{1,2})?$/ : /^\d+(?:\.\d{1,2})?$/).test(value))
    throw new ValidationError('Enter an amount with no more than two decimal places.');
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = value.replace(/^-/, '').split('.');
  if (whole.length > 12) throw new ValidationError('Amount is too large.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (cents > MAX_CENTS) throw new ValidationError('Amount is too large.');
  return wholeCents(negative ? -cents : cents, signed);
}

export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function previousMonth(): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
