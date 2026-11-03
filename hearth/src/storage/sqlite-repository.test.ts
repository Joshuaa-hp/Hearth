import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyState } from '../domain/budget';
import type { BudgetSnapshot } from '../domain/types';
import { createRepository } from './repository';
import type { BudgetRepository } from './repository';
import { sqliteTestDriver } from './sqlite.test-helper';
import { createUnsavedRecovery } from './backup';

const stores: ReturnType<typeof sqliteTestDriver>[] = [],
  repositories: BudgetRepository[] = [];
let nextDatabase = 0;
function setup(legacyLoader?: () => Promise<BudgetSnapshot | null>) {
  const store = sqliteTestDriver(),
    name = `synthetic_${++nextDatabase}`;
  stores.push(store);
  const make = () => {
    const repo = createRepository({
      name,
      backend: 'sqlite',
      sqliteDriverFactory: async () => store.driver,
      legacyLoader,
      now: () => new Date('2026-11-03T11:00:00.000Z'),
    });
    repositories.push(repo);
    return repo;
  };
  return { store, make, repo: make() };
}
afterEach(async () => {
  repositories.splice(0).forEach((repository) => repository.close());
  await Promise.all(stores.splice(0).map((store) => store.stop()));
});

describe('native repository contract against real SQLite', () => {
  it('restores an unsaved candidate without merging or bypassing current revisions', async () => {
    const { repo } = setup();
    const initial = await repo.save(createEmptyState(), null);
    const recovery = createUnsavedRecovery(
      { ...initial.state, notes: 'Unsaved native candidate' },
      initial.revision,
      '2026-11-03T10:00:00.000Z',
    );
    const newer = await repo.save(
      { ...initial.state, notes: 'Newer native edit' },
      initial.revision,
    );
    await expect(repo.restore(recovery, initial.revision)).rejects.toMatchObject({
      name: 'ConflictError',
    });
    expect((await repo.load())?.state.notes).toBe('Newer native edit');
    const restored = await repo.restore(recovery, newer.revision);
    expect(restored.revision).toBe(2);
    expect(restored.savedAt).toBe('2026-11-03T11:00:00.000Z');
    expect(restored.state.notes).toBe('Unsaved native candidate');
    expect(recovery).not.toHaveProperty('revision');
    expect((await repo.recover(newer.revision, restored.revision)).state.notes).toBe(
      'Newer native edit',
    );
  });

  it('creates native schema with full synchronous writes and persists a snapshot', async () => {
    const { repo, store, make } = setup();
    expect(await repo.load()).toBeNull();
    expect(await store.driver.query('PRAGMA synchronous;')).toEqual([{ synchronous: 2 }]);
    expect(await store.driver.query('PRAGMA busy_timeout;')).toEqual([{ timeout: 5000 }]);
    expect(
      (await repo.save({ ...createEmptyState(), notes: 'Synthetic saved note' }, null)).revision,
    ).toBe(0);
    expect((await make().load())?.state.notes).toBe('Synthetic saved note');
  });

  it('routes a row-returning timeout PRAGMA through query instead of execute', async () => {
    const { repo, store } = setup();
    const execute = store.driver.execute;
    vi.spyOn(store.driver, 'execute').mockImplementation(async (statement) => {
      if (/^PRAGMA busy_timeout/i.test(statement))
        throw new Error('Android execSQL cannot return a row');
      await execute(statement);
    });
    const query = vi.spyOn(store.driver, 'query');
    expect(await repo.load()).toBeNull();
    expect(query).toHaveBeenCalledWith('PRAGMA busy_timeout = 5000;');
  });

  it('checks revisions inside transactions for concurrent repository instances', async () => {
    const { repo, make } = setup();
    await repo.save(createEmptyState(), null);
    const outcomes = await Promise.allSettled([
      repo.save({ ...createEmptyState(), notes: 'One' }, 0),
      make().save({ ...createEmptyState(), notes: 'Two' }, 0),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(
      (outcomes.find((result) => result.status === 'rejected') as PromiseRejectedResult).reason
        .name,
    ).toBe('ConflictError');
    expect((await repo.load())?.revision).toBe(1);
    expect((await repo.history()).map((entry) => entry.revision)).toEqual([0]);
  });

  it('binds the complete payload without interpreting its text as SQL', async () => {
    const { repo, store } = setup();
    const notes = `Synthetic '; DROP TABLE hearth_budget; --`;
    await repo.save({ ...createEmptyState(), notes }, null);
    expect((await repo.load())?.state.notes).toBe(notes);
    expect(await store.driver.query('SELECT COUNT(*) AS count FROM hearth_budget;')).toEqual([
      { count: 1 },
    ]);
  });

  it('keeps 20 prior saves and recovers as a new revision', async () => {
    const { repo, store } = setup();
    let saved = await repo.save(createEmptyState(), null);
    for (let number = 1; number <= 23; number++)
      saved = await repo.save(
        { ...saved.state, notes: `Synthetic change ${number}` },
        saved.revision,
      );
    const history = await repo.history();
    expect(history).toHaveLength(20);
    expect(history.map((entry) => entry.revision)).toEqual(
      Array.from({ length: 20 }, (_, index) => 22 - index),
    );
    const recovered = await repo.recover(3, 23);
    expect(recovered.revision).toBe(24);
    expect(recovered.state.notes).toBe('Synthetic change 3');
    await expect(repo.recover(0, 24)).rejects.toThrow(/no longer available/);
    expect((await repo.load())?.revision).toBe(24);
    expect(
      await store.driver.query('SELECT COUNT(DISTINCT revision) AS count FROM hearth_payloads;'),
    ).toEqual([{ count: 21 }]);
    expect(
      await store.driver.query('SELECT COUNT(*) AS count FROM hearth_payloads WHERE revision < 4;'),
    ).toEqual([{ count: 0 }]);
  });

  it('stores large snapshots in bounded chunks without splitting Unicode pairs', async () => {
    const { repo, store } = setup(),
      state = createEmptyState();
    state.transactions = Array.from({ length: 200 }, (_, index) => ({
      id: `row-${index}`,
      date: '2026-10-01',
      description: '😀'.repeat(500),
      cents: 100,
      kind: 'expense',
      account: 'Everyday',
      category: '',
    }));
    await repo.save(state, null);
    const parts = await store.driver.query(
      'SELECT part, payload FROM hearth_payloads WHERE revision = 0 ORDER BY part;',
    );
    expect(parts.length).toBeGreaterThan(3);
    for (const part of parts) {
      const payload = part.payload as string;
      expect(payload.length).toBeLessThanOrEqual(65_536);
      expect(
        payload.charCodeAt(payload.length - 1) >= 0xd800 &&
          payload.charCodeAt(payload.length - 1) <= 0xdbff,
      ).toBe(false);
    }
    expect((await repo.load())?.state.transactions.map((tx) => tx.description)).toEqual(
      state.transactions.map((tx) => tx.description),
    );
    await store.driver.run('DELETE FROM hearth_payloads WHERE revision = 0 AND part = 1;');
    await expect(repo.load()).rejects.toThrow(/missing or invalid parts/);
  });

  it('rolls back current data and history after a statement failure', async () => {
    const { repo, store } = setup();
    await repo.save({ ...createEmptyState(), notes: 'Original' }, null);
    store.failNextStatement(/^UPDATE hearth_budget/);
    await expect(
      repo.save({ ...createEmptyState(), notes: 'Failed edit' }, 0),
    ).rejects.toMatchObject({ name: 'StorageError' });
    expect((await repo.load())?.state.notes).toBe('Original');
    expect((await repo.load())?.revision).toBe(0);
    expect(await repo.history()).toEqual([]);
  });

  it('rolls back a failed commit and requires reopening before another save', async () => {
    const { repo, store, make } = setup();
    await repo.save(createEmptyState(), null);
    store.failNextCommit();
    await expect(
      repo.save({ ...createEmptyState(), notes: 'Failed commit' }, 0),
    ).rejects.toMatchObject({ name: 'StorageError' });
    await expect(repo.load()).rejects.toThrow(/reopen Hearth/);
    const reopened = make();
    expect((await reopened.load())?.revision).toBe(0);
    expect(await reopened.history()).toEqual([]);
    expect(
      (await reopened.save({ ...createEmptyState(), notes: 'Successful retry' }, 0)).revision,
    ).toBe(1);
  });

  it('does not retry an already committed write after a lost native response', async () => {
    const { repo, store, make } = setup();
    await repo.save(createEmptyState(), null);
    store.failAfterNextCommit();
    // Android can report a successful no-op rollback when no transaction remains.
    vi.spyOn(store.driver, 'rollback').mockResolvedValueOnce(undefined);
    await expect(repo.save({ ...createEmptyState(), notes: 'Committed once' }, 0)).rejects.toThrow(
      /could not be confirmed/,
    );
    await expect(repo.load()).rejects.toThrow(/reopen Hearth/);
    const reopened = make();
    expect((await reopened.load())?.revision).toBe(1);
    expect((await reopened.load())?.state.notes).toBe('Committed once');
    await expect(reopened.save(createEmptyState(), 0)).rejects.toMatchObject({
      name: 'ConflictError',
    });
    expect((await reopened.history()).map((entry) => entry.revision)).toEqual([0]);
  });

  it('makes the repository unusable if a failed transaction cannot roll back', async () => {
    const { repo, store } = setup();
    await repo.save(createEmptyState(), null);
    store.failNextStatement(/^UPDATE hearth_budget/);
    vi.spyOn(store.driver, 'rollback').mockRejectedValueOnce(
      new Error('Synthetic rollback failure'),
    );
    await expect(repo.save({ ...createEmptyState(), notes: 'Failed save' }, 0)).rejects.toThrow(
      /could not be confirmed/,
    );
    await expect(repo.load()).rejects.toThrow(/reopen Hearth/);
  });

  it('rejects a stale restore and a future schema without overwriting data', async () => {
    const { repo, make } = setup();
    await repo.save({ ...createEmptyState(), notes: 'Original' }, null);
    const backup = { format: 'hearth-budget-v1', revision: 99, state: createEmptyState() };
    const outcomes = await Promise.allSettled([
      repo.save({ ...createEmptyState(), notes: 'New edit' }, 0),
      make().restore(backup, 0),
    ]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(
      (outcomes.find((result) => result.status === 'rejected') as PromiseRejectedResult).reason
        .name,
    ).toBe('ConflictError');
    await expect(repo.restore({ schemaVersion: 99, state: createEmptyState() }, 1)).rejects.toThrow(
      /unsupported/,
    );
    expect((await repo.load())?.revision).toBe(1);
  });

  it('restores old duplicate fingerprints while normal saves reject an increase', async () => {
    const { repo } = setup(),
      state = createEmptyState();
    const tx = {
      id: 'one',
      date: '2026-10-01',
      description: 'Synthetic',
      cents: 100,
      kind: 'expense' as const,
      account: 'Everyday',
      category: '',
      fingerprint: 'legacy',
    };
    state.transactions = [tx, { ...tx, id: 'two' }];
    const restored = await repo.restore({ format: 'hearth-budget-v1', revision: 7, state }, null);
    expect(restored.state.transactions).toHaveLength(2);
    expect(restored.revision).toBe(0);
    await expect(
      repo.save(
        {
          ...restored.state,
          transactions: [...restored.state.transactions, { ...tx, id: 'three' }],
        },
        0,
      ),
    ).rejects.toThrow(/cannot be added again/);
    expect((await repo.load())?.state.transactions).toHaveLength(2);
  });

  it('copies an old WebView snapshot without modifying or deleting its source', async () => {
    const original: BudgetSnapshot = {
      schemaVersion: 2,
      revision: 12,
      savedAt: '2026-11-03T10:00:00.000Z',
      state: { ...createEmptyState(), notes: 'Old WebView data' },
    };
    const source = structuredClone(original),
      loader = vi.fn(async () => source);
    const { repo } = setup(loader);
    expect((await repo.load())?.revision).toBe(12);
    expect((await repo.load())?.state.notes).toBe('Old WebView data');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(source).toEqual(original);
    expect((await repo.save({ ...source.state, notes: 'Native change' }, 12)).revision).toBe(13);
    expect((await repo.history()).map((entry) => entry.revision)).toEqual([12]);
    expect(source).toEqual(original);
  });

  it('does not start an empty budget when a known migration source cannot be read', async () => {
    const { repo, store } = setup(async () => {
      throw new Error('Synthetic unreadable WebView source');
    });
    await expect(repo.load()).rejects.toMatchObject({ name: 'StorageError' });
    expect(await store.driver.query('SELECT COUNT(*) AS count FROM hearth_budget;')).toEqual([
      { count: 0 },
    ]);
    expect(await store.driver.query('SELECT COUNT(*) AS count FROM hearth_payloads;')).toEqual([
      { count: 0 },
    ]);
  });

  it('rolls back a failed WebView copy and keeps the original source intact', async () => {
    const source: BudgetSnapshot = {
      schemaVersion: 2,
      revision: 6,
      savedAt: '2026-11-03T10:00:00.000Z',
      state: { ...createEmptyState(), notes: 'Preserve this source' },
    };
    const before = structuredClone(source),
      { repo, store } = setup(async () => source);
    store.failNextStatement(/^INSERT INTO hearth_budget/);
    await expect(repo.load()).rejects.toMatchObject({ name: 'StorageError' });
    expect(await store.driver.query('SELECT COUNT(*) AS count FROM hearth_budget;')).toEqual([
      { count: 0 },
    ]);
    expect(await store.driver.query('SELECT COUNT(*) AS count FROM hearth_payloads;')).toEqual([
      { count: 0 },
    ]);
    expect(source).toEqual(before);
    expect((await repo.load())?.revision).toBe(6);
  });

  it('leaves an existing native budget in control when a WebView budget exists', async () => {
    const source: BudgetSnapshot = {
      schemaVersion: 2,
      revision: 4,
      savedAt: '2026-11-03T10:00:00.000Z',
      state: { ...createEmptyState(), notes: 'Old source' },
    };
    const { repo, store } = setup();
    await repo.save({ ...createEmptyState(), notes: 'Native source' }, null);
    const loader = vi.fn(async () => source);
    const second = createRepository({
      name: `existing_${++nextDatabase}`,
      backend: 'sqlite',
      sqliteDriverFactory: async () => store.driver,
      legacyLoader: loader,
    });
    repositories.push(second);
    expect((await second.load())?.state.notes).toBe('Native source');
    expect(loader).not.toHaveBeenCalled();
  });

  it('does not replace corrupted native data with an empty budget', async () => {
    const { repo, store } = setup();
    await repo.save(createEmptyState(), null);
    await store.driver.run(
      'UPDATE hearth_payloads SET payload = ? WHERE revision = 0 AND part = 0;',
      ['invalid synthetic JSON'],
    );
    await expect(repo.load()).rejects.toThrow(/invalid length/);
    expect(
      await store.driver.query(
        'SELECT payload FROM hearth_payloads WHERE revision = 0 AND part = 0;',
      ),
    ).toEqual([{ payload: 'invalid synthetic JSON' }]);
  });

  it('refuses a new budget when native recovery data has no active record', async () => {
    const { repo, store } = setup();
    await repo.save(createEmptyState(), null);
    await repo.save({ ...createEmptyState(), notes: 'Second save' }, 0);
    await store.driver.run('DELETE FROM hearth_budget WHERE id = 1;');
    await expect(repo.load()).rejects.toThrow(/recovery data but no active record/);
    await expect(repo.save(createEmptyState(), null)).rejects.toThrow(
      /recovery data but no active record/,
    );
    expect((await repo.history()).map((entry) => entry.revision)).toEqual([0]);
    expect(
      await store.driver.query('SELECT COUNT(DISTINCT revision) AS count FROM hearth_payloads;'),
    ).toEqual([{ count: 2 }]);
  });

  it('rejects an unknown native storage schema without destructive migration', async () => {
    const { repo, store } = setup();
    await store.driver.execute(
      'CREATE TABLE hearth_meta (id INTEGER PRIMARY KEY, storage_version INTEGER NOT NULL);',
    );
    await store.driver.run('INSERT INTO hearth_meta (id, storage_version) VALUES (1, 99);');
    await expect(repo.load()).rejects.toThrow(/unsupported storage version/);
    expect(
      await store.driver.query('SELECT storage_version FROM hearth_meta WHERE id = 1;'),
    ).toEqual([{ storage_version: 99 }]);
  });

  it('does not undo a committed save when a subscriber fails', async () => {
    const { repo } = setup();
    repo.subscribe(() => {
      throw new Error('Synthetic observer failure');
    });
    expect((await repo.save(createEmptyState(), null)).revision).toBe(0);
    expect((await repo.load())?.revision).toBe(0);
  });
});
