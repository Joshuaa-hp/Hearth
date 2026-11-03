import type { BudgetState, CategoryKind, Transaction } from '../domain/types';
import { Capacitor } from '@capacitor/core';

export interface ReportCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  planned: number;
  actual: number;
  parent?: string;
}

export function monthReport(state: BudgetState, month: string) {
  if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new Error('Choose a valid month in YYYY-MM format.');
  const transactions = state.transactions.filter((row) => row.date.startsWith(`${month}-`));
  const plan = state.months[month] ?? state.template;
  const sum = (kind: Transaction['kind']) =>
    transactions.filter((row) => row.kind === kind).reduce((total, row) => total + row.cents, 0);
  const income = sum('income');
  const refunds = sum('refund');
  const spending = sum('expense') - refunds;
  const categories: ReportCategory[] = [];
  const ordered = state.categories.flatMap((parent) =>
    parent.parent
      ? []
      : [parent, ...state.categories.filter((child) => child.parent === parent.id)],
  );
  for (const category of ordered) {
    const actual = transactions
      .filter(
        (row) =>
          row.category === category.id &&
          (row.kind === category.kind || (category.kind === 'expense' && row.kind === 'refund')),
      )
      .reduce((total, row) => total + (row.kind === 'refund' ? -row.cents : row.cents), 0);
    const planned = plan.targets[category.id] ?? 0;
    if ((category.archived || plan.excluded?.includes(category.id)) && !actual && !planned)
      continue;
    const parent = state.categories.find((item) => item.id === category.parent);
    categories.push({
      id: category.id,
      name: `${parent ? `${parent.name} / ` : ''}${category.name}`,
      kind: category.kind,
      planned,
      actual,
      parent: category.parent,
    });
  }
  const knownIds = new Set(state.categories.map((category) => category.id));
  for (const kind of ['income', 'expense'] as const) {
    const uncategorized = transactions.filter(
      (row) =>
        (!row.category || !knownIds.has(row.category)) &&
        (row.kind === kind || (kind === 'expense' && row.kind === 'refund')),
    );
    if (uncategorized.length)
      categories.push({
        id: `uncategorized-${kind}`,
        name: 'Uncategorized',
        kind,
        planned: 0,
        actual: uncategorized.reduce(
          (total, row) => total + (row.kind === 'refund' ? -row.cents : row.cents),
          0,
        ),
      });
  }
  return {
    month,
    transactions,
    plan,
    categories,
    income,
    refunds,
    spending,
    transfers: sum('transfer'),
    plannedIncome: categories
      .filter((row) => row.kind === 'income')
      .reduce((total, row) => total + row.planned, 0),
    plannedSpending: categories
      .filter((row) => row.kind === 'expense')
      .reduce((total, row) => total + row.planned, 0),
    uncategorized: transactions.filter(
      (row) => row.kind !== 'transfer' && (!row.category || !knownIds.has(row.category)),
    ).length,
  };
}

export function decimalAmount(cents: number): string {
  return `${cents < 0 ? '-' : ''}${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, '0')}`;
}

function csvCell(value: string, protectFormula = true): string {
  const safe = protectFormula && /^[\s\u0000-\u001f]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildMonthCsv(state: BudgetState, month: string): string {
  const { transactions } = monthReport(state, month);
  const names = new Map(
    state.categories.map((category) => {
      const parent = state.categories.find((candidate) => candidate.id === category.parent);
      return [category.id, `${parent ? `${parent.name} / ` : ''}${category.name}`];
    }),
  );
  const rows = [
    [
      'Date',
      'Description',
      'Account',
      'Type',
      'Category',
      'Amount (USD)',
      'Net budget impact (USD)',
      'Note',
      'Reviewed',
    ],
  ];
  for (const row of transactions)
    rows.push([
      row.date,
      row.description,
      row.account,
      row.kind,
      names.get(row.category) ?? '',
      decimalAmount(row.cents),
      decimalAmount(row.kind === 'expense' ? -row.cents : row.kind === 'transfer' ? 0 : row.cents),
      row.note ?? '',
      row.reviewed ? 'Yes' : 'No',
    ]);
  return `\uFEFF${rows.map((row, index) => row.map((cell, column) => csvCell(cell, index === 0 || ![5, 6].includes(column))).join(',')).join('\r\n')}\r\n`;
}

export async function buildMonthPdf(state: BudgetState, month: string): Promise<Blob> {
  const { renderMonthPdf } = await import('./pdf');
  return renderMonthPdf(state, month);
}

export async function downloadBlob(blob: Blob, fileName: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { shareNativeBlob } = await import('./native-download');
    return shareNativeBlob(blob, fileName);
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function cleanupNativeExports(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { cleanupStaleExports } = await import('./native-download');
    await cleanupStaleExports();
  }
}
