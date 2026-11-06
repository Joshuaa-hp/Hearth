import type { StatementPreview } from '../import/types';
import type {
  BudgetState,
  ImportDraft,
  ImportDraftRow,
  ImportIssue,
  ImportSource,
  Transaction,
  TransactionKind,
} from './types';
import { casefold, sourceText, sourceTrim } from './casefold';
import { text, validTimestamp, validateState, ValidationError } from './validation';

async function hash(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle)
    throw new ValidationError(
      'Local file checks need a secure browser context. Use localhost or HTTPS.',
    );
  const result = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function sourceSignature(
  t: Pick<Transaction, 'account' | 'date' | 'cents' | 'kind' | 'description'>,
): string {
  return [
    casefold(sourceTrim(t.account)),
    t.date,
    String(t.cents),
    t.kind,
    sourceText(t.description),
  ].join('|');
}

function similarKey(
  t: Pick<Transaction, 'date' | 'cents' | 'kind' | 'description' | 'account'>,
): string {
  let merchant = t.description.toUpperCase();
  if (/\b(?:US\s+)?(?:DEPT|DEPARTMENT)(?:\s+OF)?\s+EDUCATION\b/.test(merchant))
    merchant = 'DEPARTMENT OF EDUCATION';
  else
    merchant = merchant
      .split(/\b(?:PPD|WEB|CCD)\s+ID:/)[0]
      .replace(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\b/g, '')
      .replace(/\d{3}[- ]\d{3}[- ]\d{4}/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  return JSON.stringify([
    casefold(t.account.trim()),
    t.date.slice(0, 7),
    t.cents,
    t.kind,
    merchant,
  ]);
}

function possibleMatchKey(t: Pick<Transaction, 'account' | 'cents' | 'description'>): string {
  return JSON.stringify([casefold(sourceTrim(t.account)), t.cents, sourceText(t.description)]);
}

function dateDay(date: string): number {
  return Math.floor(Date.parse(`${date}T12:00:00Z`) / 86_400_000);
}

function issueIdentity(row: ImportDraftRow): string {
  return JSON.stringify([row.date, row.description, row.cents, row.kind, row.account]);
}

export function unresolvedImportIssues(row: ImportDraftRow): ImportIssue[] {
  return row.issues.filter(
    (issue) =>
      issue.resolution?.identity !== issueIdentity(row) ||
      issue.resolution.choice !== (issue.kind === 'duplicate' ? 'keep-separate' : 'use-type'),
  );
}

export function resolveImportIssue(row: ImportDraftRow, kind: ImportIssue['kind']): ImportDraftRow {
  return {
    ...row,
    issues: row.issues.map((issue) =>
      issue.kind === kind
        ? {
            ...issue,
            resolution: {
              choice: kind === 'duplicate' ? 'keep-separate' : 'use-type',
              identity: issueIdentity(row),
            },
          }
        : issue,
    ),
  };
}

/** A Type edit changes budget effect, never the original source occurrence. */
export function changeImportKind(
  state: BudgetState,
  row: ImportDraftRow,
  kind: TransactionKind,
): ImportDraftRow {
  if (row.duplicate || row.kind === kind) return row;
  const category = state.categories.find((value) => value.id === row.category);
  const next = {
    ...row,
    kind,
    category:
      kind !== 'transfer' && category?.kind === (kind === 'income' ? 'income' : 'expense')
        ? row.category
        : '',
    issues: row.issues.map((issue) => ({ ...issue, resolution: undefined })),
  };
  return resolveImportIssue(next, 'type');
}

function originalValues(row: ImportSource): ImportSource {
  return Object.freeze({
    date: row.date,
    description: row.description,
    cents: row.cents,
    kind: row.kind,
    ...(row.rawText !== undefined ? { rawText: row.rawText } : {}),
    ...(row.sourceLine !== undefined ? { sourceLine: row.sourceLine } : {}),
  });
}

function transactionValues(row: ImportDraftRow): Transaction {
  return {
    id: row.id,
    date: row.date,
    description: row.description,
    cents: row.cents,
    kind: row.kind,
    account: row.account,
    category: row.category,
    note: row.note,
    fingerprint: row.fingerprint,
  };
}

export async function prepareImport(
  state: BudgetState,
  preview: StatementPreview,
  accountInput: string,
): Promise<ImportDraft> {
  validateState(state);
  const account = text(sourceTrim(accountInput), 'Account nickname', 100);
  const fileName = text(preview.fileName, 'File name', 300);
  if (!/^[a-f\d]{64}$/i.test(preview.fileHash))
    throw new ValidationError('Invalid source file hash.');
  if (!Array.isArray(preview.rows) || preview.rows.length === 0 || preview.rows.length > 100_000)
    throw new ValidationError('The statement has no rows or too many rows.');
  const candidates = preview.rows.map((row) => ({ ...row, account }));
  const exactCounts = new Map<string, number>();
  const similarCounts = new Map<string, number>();
  const candidateGroups = new Map<string, number[]>();
  const knownGroups = new Map<string, Transaction[]>();
  function addToGroup<T>(groups: Map<string, T[]>, key: string, value: T) {
    const values = groups.get(key) ?? [];
    // Only the first few source examples are shown. Detection uses the full counts below.
    if (values.length < 6) values.push(value);
    groups.set(key, values);
  }
  candidates.forEach((row, index) => {
    addToGroup(candidateGroups, sourceSignature(row), index);
    addToGroup(candidateGroups, similarKey(row), index);
  });
  for (const saved of state.transactions) {
    addToGroup(knownGroups, similarKey(saved), saved);
    addToGroup(knownGroups, `${possibleMatchKey(saved)}:${dateDay(saved.date)}`, saved);
  }
  for (const row of candidates) {
    const signature = sourceSignature(row);
    exactCounts.set(signature, (exactCounts.get(signature) ?? 0) + 1);
    if (row.kind === 'expense' || row.kind === 'refund') {
      const key = similarKey(row);
      similarCounts.set(key, (similarCounts.get(key) ?? 0) + 1);
    }
  }
  const known = new Set(state.transactions.map((t) => t.fingerprint).filter(Boolean));
  const knownSignatures = new Set(state.transactions.map(sourceSignature));
  const knownSimilar = new Set(
    state.transactions.filter((t) => t.kind === 'expense' || t.kind === 'refund').map(similarKey),
  );
  const possibleMatches = new Map<string, Map<number, Set<string>>>();
  for (const saved of state.transactions) {
    const key = possibleMatchKey(saved);
    let days = possibleMatches.get(key);
    if (!days) {
      days = new Map();
      possibleMatches.set(key, days);
    }
    const day = dateDay(saved.date);
    let kinds = days.get(day);
    if (!kinds) {
      kinds = new Set();
      days.set(day, kinds);
    }
    kinds.add(saved.kind);
  }
  const occurrences = new Map<string, number>();
  const fingerprints = candidates.map((row) => {
    const signature = sourceSignature(row);
    const ordinal = (occurrences.get(signature) ?? 0) + 1;
    occurrences.set(signature, ordinal);
    return hash(`${signature}|${ordinal}`);
  });
  const hashes = await Promise.all(fingerprints);
  const rows: ImportDraftRow[] = candidates.map((row, i) => {
    const signature = sourceSignature(row),
      fingerprint = hashes[i];
    const duplicate =
      known.has(fingerprint) ||
      (knownSignatures.has(signature) && exactCounts.get(signature) === 1);
    const reasons: string[] = [];
    if (duplicate) reasons.push('Matches a saved transaction. Excluded by default.');
    else if ((exactCounts.get(signature) ?? 0) > 1)
      reasons.push('This exact row repeats in the file. Check each occurrence.');
    else if (
      (row.kind === 'expense' || row.kind === 'refund') &&
      ((similarCounts.get(similarKey(row)) ?? 0) > 1 || knownSimilar.has(similarKey(row)))
    )
      reasons.push('A similar merchant and amount repeat this month. Check this row.');
    const possible = possibleMatches.get(possibleMatchKey(row)),
      day = dateDay(row.date);
    if (!duplicate && [...(possible?.get(day) ?? [])].some((kind) => kind !== row.kind))
      reasons.push(
        'A saved row has the same date, amount, and description with a different type. Check for a duplicate.',
      );
    let nearby = false;
    for (let offset = -7; offset <= 7 && !nearby; offset++)
      if (offset && possible?.has(day + offset)) nearby = true;
    if (!duplicate && nearby)
      reasons.push(
        'A saved row has a nearby date and the same amount and description. Statement dates and posting dates can differ.',
      );
    const issues: ImportIssue[] = [];
    if (!duplicate && reasons.length) {
      const matches: (ImportSource & { saved: boolean })[] = [];
      const seen = new Set<string>();
      const addMatch = (key: string, value: ImportSource, saved: boolean) => {
        if (!seen.has(key) && matches.length < 5) {
          seen.add(key);
          matches.push(Object.freeze({ ...originalValues(value), saved }));
        }
      };
      for (const index of [
        ...(candidateGroups.get(signature) ?? []),
        ...(candidateGroups.get(similarKey(row)) ?? []),
      ]) {
        if (index !== i) addMatch(`draft:${index}`, candidates[index], false);
      }
      for (const saved of knownGroups.get(similarKey(row)) ?? []) addMatch(saved.id, saved, true);
      for (let offset = -7; offset <= 7 && matches.length < 5; offset++) {
        for (const saved of knownGroups.get(`${possibleMatchKey(row)}:${day + offset}`) ?? [])
          addMatch(saved.id, saved, true);
      }
      issues.push({
        kind: 'duplicate',
        reason: reasons.join(' '),
        matches: Object.freeze(matches),
      });
    }
    if (row.reviewReason && !duplicate) issues.push({ kind: 'type', reason: row.reviewReason });
    let category = '';
    const requiredKind = row.kind === 'income' ? 'income' : 'expense';
    if (row.kind !== 'transfer') {
      for (const rule of state.rules) {
        const target = state.categories.find((c) => c.id === rule.category);
        if (
          target &&
          !target.archived &&
          target.kind === requiredKind &&
          casefold(row.description).includes(casefold(rule.match))
        ) {
          category = target.id;
          break;
        }
      }
    }
    return {
      id: crypto.randomUUID(),
      date: row.date,
      description: row.description,
      cents: row.cents,
      kind: row.kind,
      account,
      category,
      note: '',
      fingerprint,
      include: !duplicate,
      duplicate,
      reviewReason: [...reasons, ...(row.reviewReason ? [row.reviewReason] : [])].join(' '),
      original: originalValues(row),
      issues,
      sourceLine: row.sourceLine,
      sourceOrdinal: row.sourceOrdinal,
    };
  });
  // Validate the parser output before it reaches an editable preview.
  validateState({ ...state, transactions: rows.map(transactionValues) });
  const fileHash = `v2:${await hash(`${casefold(account)}\u0000${preview.fileHash.toLowerCase()}`)}`;
  const warnings = [...preview.warnings];
  if (state.imports.some((i) => i.hash === fileHash))
    warnings.push(
      'This file was imported before. Saved source rows are excluded. Missing rows can still be saved.',
    );
  return {
    rows,
    warnings,
    fileHash,
    fileName,
    account,
    extractedText: preview.extractedText,
    parserVersion: preview.parserVersion,
    unparsed: [...preview.unparsed],
  };
}

export function commitImport(
  state: BudgetState,
  draft: ImportDraft,
  importedAt = new Date().toISOString(),
): { state: BudgetState; added: number; skipped: number } {
  const existing = validateState(state);
  const importTime = validTimestamp(importedAt);
  text(draft.fileHash, 'File hash', 100);
  text(draft.fileName, 'File name', 300);
  if (draft.unparsed?.length)
    throw new ValidationError(
      'This file has unread rows. Use a CSV file or add the transactions manually.',
    );
  const known = new Set(existing.transactions.map((t) => t.fingerprint).filter(Boolean));
  const ids = new Set(existing.transactions.map((t) => t.id));
  const addedRows: Transaction[] = [];
  let skipped = 0;
  for (const row of draft.rows) {
    if (!row.include || row.duplicate) {
      skipped++;
      continue;
    }
    if (!row.fingerprint) throw new ValidationError('An imported row needs a source fingerprint.');
    if (known.has(row.fingerprint) || ids.has(row.id)) {
      skipped++;
      continue;
    }
    if (unresolvedImportIssues(row).length)
      throw new ValidationError(
        'Resolve the selected duplicate or transaction-type issues before saving.',
      );
    addedRows.push(transactionValues(row));
    known.add(row.fingerprint);
    ids.add(row.id);
  }
  if (!addedRows.length) return { state: existing, added: 0, skipped };
  const imports = existing.imports.some((i) => i.hash === draft.fileHash)
    ? existing.imports
    : [
        ...existing.imports,
        {
          hash: draft.fileHash,
          name: draft.fileName,
          importedAt: importTime,
          ...(draft.parserVersion ? { parserVersion: draft.parserVersion } : {}),
        },
      ];
  return {
    state: validateState({
      ...existing,
      transactions: [...existing.transactions, ...addedRows],
      imports,
    }),
    added: addedRows.length,
    skipped,
  };
}
