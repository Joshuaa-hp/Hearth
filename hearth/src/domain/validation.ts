import type {
  BudgetSnapshot,
  BudgetState,
  Category,
  CategoryKind,
  Plan,
  Transaction,
  TransactionKind,
} from './types';
import { sourceTrim } from './casefold';

export const MAX_CENTS = 100_000_000_000;
// Reserve metadata space so every accepted state fits a 64 MiB recovery file.
export const MAX_STATE_BYTES = 64 * 1024 * 1024 - 1024;
const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor']);

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function record(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new ValidationError(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

export function knownFields(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  if (Object.keys(value).some((key) => !allowed.includes(key)))
    throw new ValidationError(`${label} contains unsupported fields. No data was replaced.`);
}

function list(value: unknown, label: string, limit: number): unknown[] {
  if (!Array.isArray(value) || value.length > limit)
    throw new ValidationError(`${label} must contain at most ${limit} items.`);
  return value;
}

export function text(value: unknown, label: string, limit: number, empty = false): string {
  if (
    typeof value !== 'string' ||
    value.length > limit ||
    (!empty && !sourceTrim(value)) ||
    value.includes('\u0000')
  )
    throw new ValidationError(`${label} is empty or too long.`);
  return value;
}

function id(value: unknown, label = 'ID'): string {
  const result = text(value, label, 100);
  if (unsafeKeys.has(result)) throw new ValidationError(`${label} is reserved.`);
  return result;
}

export function wholeCents(value: unknown, signed = false): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    Math.abs(value) > MAX_CENTS ||
    (!signed && value < 0)
  )
    throw new ValidationError('Amounts must use whole cents within the supported limit.');
  return value === 0 ? 0 : value;
}

export function validMonth(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(value) ||
    value.startsWith('0000')
  )
    throw new ValidationError('Choose a valid month.');
  return value;
}

export function validDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(value))
    throw new ValidationError('Choose a valid transaction date.');
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || day < 1 || day > days[month - 1])
    throw new ValidationError('Choose a valid transaction date.');
  return value;
}

export function validRevision(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value >= Number.MAX_SAFE_INTEGER
  )
    throw new ValidationError('Invalid budget revision.');
  return value;
}

export function validTimestamp(value: unknown): string {
  const result = text(value, 'Save time', 40);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(result) ||
    !Number.isFinite(Date.parse(result))
  )
    throw new ValidationError('Invalid save time.');
  validDate(result.slice(0, 10));
  return result;
}

export function validateState(input: unknown): BudgetState {
  const value = record(input, 'Budget');
  const expected = [
    'categories',
    'template',
    'months',
    'transactions',
    'rules',
    'imports',
    'notes',
  ];
  if (
    Object.keys(value).some((key) => !expected.includes(key)) ||
    expected.some((key) => !Object.hasOwn(value, key))
  )
    throw new ValidationError('Invalid budget data structure.');
  const categories: Category[] = list(value.categories, 'Categories', 200).map((raw) => {
    const c = record(raw, 'Category');
    knownFields(c, ['id', 'name', 'kind', 'parent', 'archived'], 'Category');
    if (c.kind !== 'income' && c.kind !== 'expense')
      throw new ValidationError('Invalid category type.');
    if (c.parent !== undefined && typeof c.parent !== 'string')
      throw new ValidationError('Invalid parent category.');
    if (c.archived !== undefined && typeof c.archived !== 'boolean')
      throw new ValidationError('Invalid archived flag.');
    return {
      id: id(c.id),
      name: text(c.name, 'Category name', 100),
      kind: c.kind as CategoryKind,
      ...(c.parent ? { parent: id(c.parent, 'Parent category') } : {}),
      ...(c.archived !== undefined ? { archived: c.archived } : {}),
    };
  });
  const byId = new Map(categories.map((c) => [c.id, c]));
  if (byId.size !== categories.length) throw new ValidationError('Category IDs must be unique.');
  for (const category of categories) {
    if (!category.parent) continue;
    const parent = byId.get(category.parent);
    if (!parent || parent.id === category.id || parent.parent || parent.kind !== category.kind)
      throw new ValidationError('A subcategory needs a top-level parent of the same type.');
  }
  let arithmeticReserve = MAX_CENTS;
  const plan = (raw: unknown): Plan => {
    const p = record(raw, 'Plan');
    knownFields(p, ['starting', 'targets', 'excluded'], 'Plan');
    const rawTargets = record(p.targets, 'Plan targets');
    if (Object.keys(rawTargets).length > 200) throw new ValidationError('Too many plan targets.');
    const targets: Record<string, number> = Object.create(null);
    for (const [key, amount] of Object.entries(rawTargets)) {
      if (!byId.has(key) || unsafeKeys.has(key))
        throw new ValidationError('Unknown plan category.');
      targets[key] = wholeCents(amount);
    }
    const excluded = list(p.excluded ?? [], 'Excluded categories', 200).map((x) => id(x));
    if (excluded.some((key) => !byId.has(key)) || new Set(excluded).size !== excluded.length)
      throw new ValidationError('Invalid excluded plan category.');
    if (excluded.some((key) => (targets[key] ?? 0) !== 0))
      throw new ValidationError('A category outside this plan must have a zero target.');
    const plannedExpenses = Object.entries(targets).reduce(
      (sum, [key, amount]) => sum + (byId.get(key)?.kind === 'expense' ? amount : 0),
      0,
    );
    // Spending left can add a full plan total to a net-refund month.
    arithmeticReserve = Math.max(arithmeticReserve, plannedExpenses);
    return { starting: wholeCents(p.starting, true), targets, excluded };
  };
  const template = plan(value.template);
  const rawMonths = record(value.months, 'Months');
  if (Object.keys(rawMonths).length > 1200) throw new ValidationError('Too many budget months.');
  const months: Record<string, Plan> = Object.create(null);
  for (const [key, p] of Object.entries(rawMonths)) months[validMonth(key)] = plan(p);
  const transactions: Transaction[] = list(value.transactions, 'Transactions', 100_000).map(
    (raw) => {
      const t = record(raw, 'Transaction');
      // V1 stored these preview fields on some rows. They are not budget fields.
      knownFields(
        t,
        [
          'id',
          'date',
          'description',
          'cents',
          'kind',
          'account',
          'category',
          'note',
          'fingerprint',
          'reviewed',
          'source_line',
          'bank_category',
          'duplicate',
          'include',
          'review_reason',
          'sourceLine',
          'sourceOrdinal',
          'reviewReason',
        ],
        'Transaction',
      );
      if (!['income', 'expense', 'refund', 'transfer'].includes(t.kind as string))
        throw new ValidationError('Invalid transaction type.');
      const kind = t.kind as TransactionKind;
      const category =
        t.category === undefined || t.category === '' ? '' : id(t.category, 'Transaction category');
      if (
        category &&
        (kind === 'transfer' ||
          byId.get(category)?.kind !== (kind === 'income' ? 'income' : 'expense'))
      )
        throw new ValidationError('Transaction category does not match its type.');
      if (t.reviewed !== undefined && typeof t.reviewed !== 'boolean')
        throw new ValidationError('Invalid review flag.');
      return {
        id: id(t.id),
        date: validDate(t.date),
        description: text(t.description, 'Description', 1000),
        cents: wholeCents(t.cents),
        kind,
        account: text(t.account, 'Account nickname', 100),
        category,
        note: text(t.note ?? '', 'Transaction note', 2000, true),
        fingerprint: text(t.fingerprint ?? '', 'Source fingerprint', 100, true),
        ...(t.reviewed !== undefined ? { reviewed: t.reviewed } : {}),
      };
    },
  );
  if (new Set(transactions.map((t) => t.id)).size !== transactions.length)
    throw new ValidationError('Transaction IDs must be unique.');
  let totalCents = 0;
  for (const transaction of transactions) {
    totalCents += transaction.cents;
    if (!Number.isSafeInteger(totalCents + arithmeticReserve))
      throw new ValidationError(
        'The combined transaction amounts exceed the exact calculation limit.',
      );
  }
  const rules = list(value.rules, 'Merchant rules', 2000).map((raw) => {
    const r = record(raw, 'Merchant rule');
    knownFields(r, ['match', 'category'], 'Merchant rule');
    const category = id(r.category, 'Rule category');
    if (!byId.has(category)) throw new ValidationError('Unknown merchant rule category.');
    return { match: text(r.match, 'Merchant rule', 100), category };
  });
  const imports = list(value.imports, 'Imports', 10_000).map((raw) => {
    const i = record(raw, 'Import');
    knownFields(i, ['hash', 'name', 'importedAt', 'parserVersion'], 'Import');
    return {
      hash: text(i.hash, 'File hash', 100),
      name: text(i.name, 'File name', 300),
      ...(i.importedAt === undefined ? {} : { importedAt: validTimestamp(i.importedAt) }),
      ...(i.parserVersion === undefined
        ? {}
        : { parserVersion: text(i.parserVersion, 'Parser version', 80) }),
    };
  });
  const result = {
    categories,
    template,
    months,
    transactions,
    rules,
    imports,
    notes: text(value.notes, 'Household notes', 10_000, true),
  };
  const serialized = JSON.stringify(result);
  if (
    serialized.length > MAX_STATE_BYTES ||
    new TextEncoder().encode(serialized).byteLength > MAX_STATE_BYTES
  )
    throw new ValidationError(
      'This budget exceeds the supported recovery file size. No data was replaced.',
    );
  return result;
}

export function migrateBackup(input: unknown): BudgetSnapshot {
  const value = record(input, 'Backup');
  if (value.schemaVersion !== undefined && value.schemaVersion !== 2)
    throw new ValidationError('This backup uses an unsupported schema version.');
  if (
    value.format !== undefined &&
    value.format !== 'hearth-budget-v1' &&
    value.format !== 'hearth-budget-v2'
  )
    throw new ValidationError('This is not a supported Hearth backup.');
  if (Object.hasOwn(value, 'state'))
    knownFields(value, ['format', 'schemaVersion', 'revision', 'savedAt', 'state'], 'Backup');
  if (value.schemaVersion === 2)
    return {
      schemaVersion: 2,
      revision: validRevision(value.revision),
      savedAt: validTimestamp(value.savedAt),
      state: validateState(value.state),
    };
  if (Object.hasOwn(value, 'state'))
    return {
      schemaVersion: 2,
      revision: validRevision(value.revision ?? 0),
      savedAt:
        value.savedAt === undefined ? new Date().toISOString() : validTimestamp(value.savedAt),
      state: validateState(value.state),
    };
  return {
    schemaVersion: 2,
    revision: 0,
    savedAt: new Date().toISOString(),
    state: validateState(value),
  };
}

export function assertNoNewDuplicateFingerprints(
  previous: BudgetState | null,
  next: BudgetState,
): void {
  const counts = (state: BudgetState | null) => {
    const result = new Map<string, number>();
    for (const t of state?.transactions ?? [])
      if (t.fingerprint) result.set(t.fingerprint, (result.get(t.fingerprint) ?? 0) + 1);
    return result;
  };
  const before = counts(previous);
  for (const [fingerprint, count] of counts(next)) {
    if (count > Math.max(1, before.get(fingerprint) ?? 0))
      throw new ValidationError(
        'A saved source row cannot be added again. Reload the import review.',
      );
  }
}
