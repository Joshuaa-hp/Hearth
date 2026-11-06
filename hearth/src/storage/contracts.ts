import type { BudgetSnapshot, BudgetState, HistoryEntry } from '../domain/types';
import { ValidationError } from '../domain/validation';

export class ConflictError extends Error {
  constructor() {
    super('This budget changed in another tab. Reload before saving again.');
    this.name = 'ConflictError';
  }
}

export class StorageError extends Error {
  constructor(
    message = 'The budget could not be saved on this device. Keep this page open and make a recovery file.',
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export interface BudgetRepository {
  load(): Promise<BudgetSnapshot | null>;
  save(state: BudgetState, expectedRevision: number | null): Promise<BudgetSnapshot>;
  restore(input: unknown, expectedRevision: number | null): Promise<BudgetSnapshot>;
  history(): Promise<HistoryEntry[]>;
  recover(revision: number, expectedRevision: number): Promise<BudgetSnapshot>;
  subscribe(listener: () => void): () => void;
  close(): void;
}

export function writeFailure(error: unknown): Error {
  if (error instanceof ValidationError || error instanceof ConflictError) return error;
  if (error instanceof DOMException && error.name === 'QuotaExceededError')
    return new StorageError(
      'This device has no space for the budget save. Keep this page open and export a recovery file.',
    );
  return new StorageError();
}
