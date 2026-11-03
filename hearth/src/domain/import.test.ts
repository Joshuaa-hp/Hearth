import { describe, expect, it } from 'vitest';
import { createEmptyState } from './budget';
import { commitImport, prepareImport, sourceSignature } from './import';
import type { StatementPreview } from '../import/types';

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
    expect(() => commitImport(state, first)).toThrow(/Review/);
    first.rows[0].reviewed = true;
    first.rows[1].include = false;
    const partial = commitImport(state, first);
    expect(partial.added).toBe(1);
    const second = await prepareImport(partial.state, preview(2), 'Everyday');
    expect(second.rows.map((row) => row.include)).toEqual([false, true]);
    second.rows[1].reviewed = true;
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
    expect(() => commitImport(state, draft)).toThrow(/Review/);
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
});
