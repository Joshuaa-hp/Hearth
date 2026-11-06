import { describe, expect, it } from 'vitest';
import { createEmptyState } from './budget';
import {
  commitImport,
  changeImportKind,
  prepareImport,
  resolveImportIssue,
  sourceSignature,
  unresolvedImportIssues,
} from './import';
import type { StatementPreview } from '../import/types';
import type { ImportDraftRow } from './types';

function preview(count = 1): StatementPreview {
  return {
    rows: Array.from({ length: count }, (_, index) => ({
      date: '2026-10-01',
      description: 'Corner Shop',
      cents: 1299,
      kind: 'expense',
      sourceLine: index + 2,
      sourceOrdinal: index + 1,
      bankCategory: '',
    })),
    warnings: [],
    unparsed: [],
    accountType: 'bank',
    fileHash: 'a'.repeat(64),
    fileName: 'synthetic.csv',
    parserVersion: 'test-1',
  };
}

describe('safe import commit', () => {
  it('changes Type without changing the source, and resolves only the Type issue', async () => {
    const state = createEmptyState();
    state.categories = [
      { id: 'food', name: 'Food', kind: 'expense' },
      { id: 'salary', name: 'Salary', kind: 'income' },
    ];
    state.template.targets = { food: 0, salary: 0 };
    const draft = await prepareImport(state, preview(), 'Everyday');
    let row: ImportDraftRow = {
      ...draft.rows[0],
      category: 'food',
      note: 'Keep this note',
      issues: [
        { kind: 'duplicate' as const, reason: 'Possible match' },
        { kind: 'type' as const, reason: 'Uncertain source' },
      ],
    };
    row = resolveImportIssue(resolveImportIssue(row, 'duplicate'), 'type');
    const refund = changeImportKind(state, row, 'refund');
    expect(refund.category).toBe('food');
    expect(refund.cents).toBe(row.cents);
    expect(refund.original).toBe(row.original);
    expect(refund.fingerprint).toBe(row.fingerprint);
    expect(refund.note).toBe(row.note);
    expect(unresolvedImportIssues(refund).map((issue) => issue.kind)).toEqual(['duplicate']);
    const back = changeImportKind(state, refund, 'expense');
    expect(unresolvedImportIssues(back).map((issue) => issue.kind)).toEqual(['duplicate']);
    expect(changeImportKind(state, back, 'income').category).toBe('');
    expect(changeImportKind(state, back, 'transfer').category).toBe('');
    expect(changeImportKind(state, row, row.kind)).toBe(row);
    const saved = { ...row, duplicate: true };
    expect(changeImportKind(state, saved, 'refund')).toBe(saved);
    expect(row.category).toBe('food');
    expect(unresolvedImportIssues(row)).toHaveLength(0);
  });

  it('keeps the same candidate metadata on an unchanged import retry', async () => {
    const state = createEmptyState();
    const draft = await prepareImport(state, preview(), 'Everyday');
    const importedAt = '2026-11-03T12:00:00.000Z';
    const first = commitImport(state, draft, importedAt);
    const retry = commitImport(state, draft, importedAt);
    expect(retry.state).toEqual(first.state);
    expect(retry.state.imports[0].importedAt).toBe(importedAt);
    expect(retry.state.transactions[0].fingerprint).toBe(draft.rows[0].fingerprint);
    expect(() => commitImport(state, draft, '2026-02-30T12:00:00.000Z')).toThrow();
    expect(state.transactions).toHaveLength(0);
  });

  it('uses the legacy source signature and SHA-256 occurrence fingerprint', async () => {
    const draft = await prepareImport(createEmptyState(), preview(), 'Everyday');
    expect(draft.rows[0].fingerprint).toBe(
      '9acfbad1bd3593149eec7fa72b7e96b8aeb4cb8469a5563daad19d9943bf9602',
    );
    expect(
      sourceSignature({
        account: 'Straße',
        date: '2026-10-01',
        description: '  STRAẞE   Σς ',
        cents: 100,
        kind: 'expense',
      }),
    ).toBe('strasse|2026-10-01|100|expense|strasse σσ');
  });

  it('matches Python whitespace rules for legacy source fingerprints', async () => {
    const parsed = preview();
    parsed.rows[0].description = '\u001cCorner\u0085Shop\u001f';
    const draft = await prepareImport(createEmptyState(), parsed, '\u0085Everyday\u0085');
    expect(draft.rows[0].fingerprint).toBe(
      '9acfbad1bd3593149eec7fa72b7e96b8aeb4cb8469a5563daad19d9943bf9602',
    );
    expect(
      sourceSignature({
        account: 'Everyday',
        date: '2026-10-01',
        description: '\ufeffCorner Shop\ufeff',
        cents: 1299,
        kind: 'expense',
      }),
    ).toBe('everyday|2026-10-01|1299|expense|\ufeffcorner shop\ufeff');
  });

  it('keeps legitimate equal occurrences and supports an incomplete file import', async () => {
    const state = createEmptyState();
    const first = await prepareImport(state, preview(2), 'Everyday');
    expect(first.rows[0].fingerprint).not.toBe(first.rows[1].fingerprint);
    expect(() => commitImport(state, first)).toThrow(/Resolve/);
    first.rows[0] = resolveImportIssue(first.rows[0], 'duplicate');
    first.rows[1].include = false;
    const partial = commitImport(state, first);
    expect(partial.added).toBe(1);
    const second = await prepareImport(partial.state, preview(2), 'Everyday');
    expect(second.rows.map((row) => row.include)).toEqual([false, true]);
    second.rows[1] = resolveImportIssue(second.rows[1], 'duplicate');
    const complete = commitImport(partial.state, second);
    expect(complete.added).toBe(1);
    expect(complete.state.transactions).toHaveLength(2);
    const third = await prepareImport(complete.state, preview(2), 'Everyday');
    expect(third.rows.every((row) => !row.include)).toBe(true);
    expect(commitImport(complete.state, third).added).toBe(0);
  });

  it('retains source identity when the preview is corrected', async () => {
    const state = createEmptyState();
    const draft = await prepareImport(state, preview(), 'Everyday');
    const original = draft.rows[0].fingerprint;
    draft.rows[0].description = 'Corrected description';
    draft.rows[0].cents = 1400;
    const saved = commitImport(state, draft);
    expect(saved.state.transactions[0].fingerprint).toBe(original);
    const repeat = await prepareImport(saved.state, preview(), 'Everyday');
    expect(repeat.rows[0].include).toBe(false);
  });

  it('requires review when a legacy inferred type differs', async () => {
    const state = createEmptyState();
    state.transactions.push({
      id: 'legacy',
      account: 'Everyday',
      date: '2026-10-01',
      description: 'Corner Shop',
      cents: 1299,
      kind: 'transfer',
      category: '',
      fingerprint: 'old-transfer',
    });
    const draft = await prepareImport(state, preview(), 'Everyday');
    expect(draft.rows[0].include).toBe(true);
    expect(draft.rows[0].reviewReason).toContain('different type');
    expect(() => commitImport(state, draft)).toThrow(/Resolve/);
  });

  it('flags nearby statement and posting dates without deleting a row', async () => {
    const state = createEmptyState();
    state.transactions.push({
      id: 'saved',
      account: 'Everyday',
      date: '2026-10-03',
      description: 'Corner Shop',
      cents: 1299,
      kind: 'expense',
      category: '',
    });
    const draft = await prepareImport(state, preview(), 'Everyday');
    expect(draft.rows[0].include).toBe(true);
    expect(draft.rows[0].reviewReason).toContain('nearby date');
  });

  it('preserves parser ambiguity review and ignores archived merchant rules', async () => {
    const state = createEmptyState();
    state.categories.find((c) => c.id === 'groceries')!.archived = true;
    state.rules.push({ match: 'Corner', category: 'groceries' });
    const parsed = preview();
    parsed.rows[0].reviewReason = 'Check an ambiguous transfer description.';
    const draft = await prepareImport(state, parsed, 'Everyday');
    expect(draft.rows[0].category).toBe('');
    expect(draft.rows[0].reviewReason).toContain('ambiguous transfer');
  });

  it('rejects a partial statement at the core commit boundary', async () => {
    const state = createEmptyState(),
      parsed = preview();
    parsed.unparsed = ['10/02 Unread synthetic source row'];
    const draft = await prepareImport(state, parsed, 'Everyday');
    expect(() => commitImport(state, draft)).toThrow(/unread rows/);
    expect(state.transactions).toHaveLength(0);
  });

  it('requires separate duplicate and type decisions; an old reviewed flag cannot bypass them', async () => {
    const state = createEmptyState();
    const parsed = preview(2);
    parsed.rows[0].reviewReason = 'Choose a transaction type.';
    const draft = await prepareImport(state, parsed, 'Everyday');
    draft.rows[1].include = false;
    draft.rows[0].reviewed = true;
    expect(() => commitImport(state, draft)).toThrow(/Resolve/);
    draft.rows[0] = resolveImportIssue(draft.rows[0], 'duplicate');
    expect(unresolvedImportIssues(draft.rows[0]).map((issue) => issue.kind)).toEqual(['type']);
    expect(() => commitImport(state, draft)).toThrow(/Resolve/);
    draft.rows[0] = resolveImportIssue(draft.rows[0], 'type');
    expect(commitImport(state, draft).added).toBe(1);
  });

  it('invalidates a decision when source identity fields change, but keeps note and category edits', async () => {
    const draft = await prepareImport(createEmptyState(), preview(2), 'Everyday');
    const row = resolveImportIssue(draft.rows[0], 'duplicate');
    expect(unresolvedImportIssues({ ...row, category: 'groceries', note: 'Keep note' })).toEqual(
      [],
    );
    for (const change of [
      { date: '2026-10-02' },
      { description: 'New merchant' },
      { cents: 1300 },
      { account: 'Other' },
      { kind: 'transfer' as const },
    ]) {
      expect(unresolvedImportIssues({ ...row, ...change })).toHaveLength(1);
    }
  });

  it('keeps immutable original source and matching rows only in the draft', async () => {
    const state = createEmptyState();
    const parsed = preview(2);
    parsed.rows[0].rawText = '10/01/2026,"Corner Shop",-12.99';
    const draft = await prepareImport(state, parsed, 'Everyday');
    const original = draft.rows[0].original;
    expect(Object.isFrozen(original)).toBe(true);
    expect(draft.rows[0].issues[0].matches?.[0]).toMatchObject({ sourceLine: 3, saved: false });
    draft.rows[0].description = 'Edited merchant';
    draft.rows[0].cents = 2000;
    draft.rows[0].note = 'A household note';
    draft.rows[0] = resolveImportIssue(draft.rows[0], 'duplicate');
    draft.rows[1].include = false;
    expect(original.description).toBe('Corner Shop');
    expect(original.cents).toBe(1299);
    const saved = commitImport(state, draft).state.transactions[0];
    expect(saved).toMatchObject({
      description: 'Edited merchant',
      cents: 2000,
      note: 'A household note',
    });
    for (const key of ['original', 'rawText', 'issues', 'resolution', 'reviewed', 'sourceLine'])
      expect(saved).not.toHaveProperty(key);
  });

  it('cannot force an already saved source occurrence back into the budget', async () => {
    const state = createEmptyState();
    const draft = await prepareImport(state, preview(), 'Everyday');
    const saved = commitImport(state, draft).state;
    // Older imports can have a different fingerprint with the same source signature.
    saved.transactions[0].fingerprint = 'legacy-fingerprint';
    const repeat = await prepareImport(saved, preview(), 'Everyday');
    expect(repeat.rows[0].duplicate).toBe(true);
    repeat.rows[0].include = true;
    repeat.rows[0].reviewed = true;
    expect(commitImport(saved, repeat).added).toBe(0);
    expect(saved.transactions).toHaveLength(1);
  });
});
