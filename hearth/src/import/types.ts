export type AccountType = 'bank' | 'card';
export type ImportKind = 'income' | 'expense' | 'refund' | 'transfer';

/** Parsed values and source text stay separate from later user edits. */
export interface ParsedRow {
  date: string;
  description: string;
  cents: number;
  kind: ImportKind;
  sourceLine: number;
  sourceOrdinal: number;
  bankCategory: string;
  reviewReason?: string;
  rawText?: string;
}

export class StatementReadError extends Error {
  constructor(
    message: string,
    public readonly unparsed: readonly string[],
  ) {
    super(message);
    this.name = 'StatementReadError';
  }
}

export interface ParseResult {
  rows: ParsedRow[];
  warnings: string[];
  unparsed: string[];
  accountType: AccountType;
  statementEnd?: string;
  extractedText?: string;
}

export interface StatementPreview extends ParseResult {
  fileHash: string;
  fileName: string;
  parserVersion: string;
}

export interface ParseOptions {
  accountType: AccountType;
  /** Required for a PDF unless a supported statement supplies its own date. */
  statementEnd?: string;
  signal?: AbortSignal;
}
