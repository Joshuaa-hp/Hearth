export type TransactionKind = 'income' | 'expense' | 'refund' | 'transfer';
export type CategoryKind = 'income' | 'expense';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  parent?: string;
  archived?: boolean;
}

export interface Plan {
  starting: number;
  targets: Record<string, number>;
  excluded?: string[];
}

export interface Transaction {
  id: string;
  date: string;
  description: string;
  cents: number;
  kind: TransactionKind;
  account: string;
  category: string;
  note?: string;
  fingerprint?: string;
  reviewed?: boolean;
}

export interface MerchantRule {
  match: string;
  category: string;
}
export interface ImportRecord {
  hash: string;
  name: string;
  importedAt?: string;
  parserVersion?: string;
}

export interface BudgetState {
  categories: Category[];
  template: Plan;
  months: Record<string, Plan>;
  transactions: Transaction[];
  rules: MerchantRule[];
  imports: ImportRecord[];
  notes: string;
}

export interface BudgetSnapshot {
  schemaVersion: 2;
  revision: number;
  savedAt: string;
  state: BudgetState;
}

export interface HistoryEntry {
  revision: number;
  savedAt: string;
}

export interface MonthSummary {
  income: number;
  expenses: number;
  refunds: number;
  netSpending: number;
  transfers: number;
  starting: number;
  available: number;
  plannedIncome: number;
  plannedExpenses: number;
  uncategorized: number;
  transactionCount: number;
}

export interface ImportSource {
  readonly date: string;
  readonly description: string;
  readonly cents: number;
  readonly kind: TransactionKind;
  readonly rawText?: string;
  readonly sourceLine?: number;
}

export interface ImportIssue {
  kind: 'duplicate' | 'type';
  reason: string;
  matches?: readonly (ImportSource & { readonly saved: boolean })[];
  resolution?: { choice: 'keep-separate' | 'use-type'; identity: string };
}

export interface ImportDraftRow extends Transaction {
  include: boolean;
  duplicate: boolean;
  reviewReason: string;
  original: ImportSource;
  issues: ImportIssue[];
  sourceLine?: number;
  sourceOrdinal?: number;
}

export interface ImportDraft {
  rows: ImportDraftRow[];
  warnings: string[];
  fileHash: string;
  fileName: string;
  account: string;
  extractedText?: string;
  parserVersion?: string;
  unparsed?: string[];
}
