import type { BudgetSnapshot, BudgetState } from '../domain/types';
import {
  knownFields,
  migrateBackup,
  record,
  validRevision,
  validTimestamp,
  validateState,
  ValidationError,
} from '../domain/validation';

/** A candidate that was captured in memory. It does not claim a committed revision. */
export interface UnsavedRecovery {
  format: 'hearth-unsaved-recovery-v1';
  schemaVersion: 2;
  capturedAt: string;
  baseRevision: number | null;
  state: BudgetState;
}

export type RecoveryDocument = BudgetSnapshot | UnsavedRecovery;

export function isUnsavedRecovery(document: RecoveryDocument): document is UnsavedRecovery {
  return 'format' in document && document.format === 'hearth-unsaved-recovery-v1';
}

export function validateUnsavedRecovery(input: unknown): UnsavedRecovery {
  const value = record(input, 'Unsaved recovery file');
  knownFields(
    value,
    ['format', 'schemaVersion', 'capturedAt', 'baseRevision', 'state'],
    'Unsaved recovery file',
  );
  if (value.format !== 'hearth-unsaved-recovery-v1')
    throw new ValidationError('This is not an unsaved recovery file.');
  if (value.schemaVersion !== 2)
    throw new ValidationError('This recovery file uses an unsupported schema version.');
  const baseRevision = value.baseRevision === null ? null : validRevision(value.baseRevision);
  return {
    format: 'hearth-unsaved-recovery-v1',
    schemaVersion: 2,
    capturedAt: validTimestamp(value.capturedAt),
    baseRevision,
    state: validateState(value.state),
  };
}

export function createUnsavedRecovery(
  state: BudgetState,
  baseRevision: number | null,
  capturedAt = new Date().toISOString(),
): UnsavedRecovery {
  return validateUnsavedRecovery({
    format: 'hearth-unsaved-recovery-v1',
    schemaVersion: 2,
    capturedAt,
    baseRevision,
    state,
  });
}

export function parseRecoveryDocument(input: unknown): RecoveryDocument {
  const value = record(input, 'Recovery document');
  return value.format === 'hearth-unsaved-recovery-v1'
    ? validateUnsavedRecovery(value)
    : migrateBackup(value);
}

export function stateFromRecoveryDocument(input: unknown): BudgetState {
  return parseRecoveryDocument(input).state;
}
