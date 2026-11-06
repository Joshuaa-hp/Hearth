import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { createEmptyState } from '../domain/budget';
import { createRepository, type BudgetRepository } from './repository';
import { createUnsavedRecovery } from './backup';

const repositories: BudgetRepository[] = [];
function repository(factory = new IDBFactory(), name = 'synthetic-budget') {
  const result = createRepository({
    name,
    indexedDB: factory,
    now: () => new Date('2026-11-03T10:00:00.000Z'),
  });
  repositories.push(result);
  return result;
}
afterEach(() => {
  repositories.splice(0).forEach((r) => r.close());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('atomic local persistence', () => {
  it('restores an unsaved candidate only through explicit conflict-checked replacement', async () => {
    const repo = repository();
    const initial = await repo.save(createEmptyState(), null);
    const recovery = createUnsavedRecovery(
      { ...initial.state, notes: 'Unsaved candidate' },
      initial.revision,
      '2026-11-03T09:00:00.000Z',
    );
    const newer = await repo.save(
      { ...initial.state, notes: 'Newer saved edit' },
      initial.revision,
    );
    await expect(repo.restore(recovery, initial.revision)).rejects.toMatchObject({
      name: 'ConflictError',
    });
    expect((await repo.load())?.state.notes).toBe('Newer saved edit');
    const restored = await repo.restore(recovery, newer.revision);
    expect(restored.revision).toBe(2);
    expect(restored.savedAt).toBe('2026-11-03T10:00:00.000Z');
    expect(restored.state.notes).toBe('Unsaved candidate');
    expect(recovery.baseRevision).toBe(0);
    expect(recovery).not.toHaveProperty('savedAt');
    expect((await repo.recover(newer.revision, restored.revision)).state.notes).toBe(
      'Newer saved edit',
    );
  });

  it('starts empty and keeps a saved budget across repository instances', async () => {
    const factory = new IDBFactory(),
      first = repository(factory),
      second = repository(factory);
    expect(await first.load()).toBeNull();
    const initial = await first.save(createEmptyState(), null);
    expect(initial.revision).toBe(0);
    expect((await second.load())?.state.categories).toHaveLength(8);
  });

  it('can retry after a browser rejects the first storage open', async () => {
    const factory = new IDBFactory();
    vi.spyOn(factory, 'open').mockImplementationOnce(() => {
      throw new DOMException('Synthetic denied storage', 'SecurityError');
    });
    const repo = repository(factory);
    await expect(repo.load()).rejects.toMatchObject({ name: 'StorageError' });
    expect(await repo.load()).toBeNull();
    expect((await repo.save(createEmptyState(), null)).revision).toBe(0);
  });

  it('allows only one of two concurrent saves from the same revision', async () => {
    const factory = new IDBFactory(),
      first = repository(factory),
      second = repository(factory);
    const initial = await first.save(createEmptyState(), null);
    const outcomes = await Promise.allSettled([
      first.save({ ...initial.state, notes: 'First change' }, 0),
      second.save({ ...initial.state, notes: 'Second change' }, 0),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    const rejected = outcomes.find(
      (outcome) => outcome.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(rejected.reason.name).toBe('ConflictError');
    expect((await first.load())?.revision).toBe(1);
  });

  it('resolves a committed save even when its notification channel closes', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal(
      'BroadcastChannel',
      class {
        onmessage = null;
        postMessage() {
          throw new Error('Channel closed');
        }
        close() {}
      },
    );
    const factory = new IDBFactory(),
      first = repository(factory);
    await first.load();
    const saving = first.save(createEmptyState(), null);
    await Promise.resolve();
    first.close();
    expect((await saving).revision).toBe(0);
    expect((await repository(factory).load())?.revision).toBe(0);
  });

  it('keeps 20 snapshots and recovers as a new revision', async () => {
    const repo = repository();
    let saved = await repo.save(createEmptyState(), null);
    for (let index = 1; index <= 23; index++)
      saved = await repo.save({ ...saved.state, notes: `Change ${index}` }, saved.revision);
    const entries = await repo.history();
    expect(entries).toHaveLength(20);
    expect(entries[0].revision).toBe(22);
    expect(entries[19].revision).toBe(3);
    const recovered = await repo.recover(3, 23);
    expect(recovered.revision).toBe(24);
    expect(recovered.state.notes).toBe('Change 3');
    expect((await repo.history())[0].revision).toBe(23);
    await expect(repo.recover(0, 24)).rejects.toThrow(/no longer available/);
    expect((await repo.load())?.revision).toBe(24);
  });

  it('does not allow a stale restore to overwrite a concurrent save', async () => {
    const factory = new IDBFactory(),
      first = repository(factory),
      second = repository(factory);
    await first.save(createEmptyState(), null);
    const backup = {
      format: 'hearth-budget-v1',
      revision: 7,
      state: { ...createEmptyState(), notes: 'Restored data' },
    };
    const outcomes = await Promise.allSettled([
      first.save({ ...createEmptyState(), notes: 'New edit' }, 0),
      second.restore(backup, 0),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(
      (outcomes.find((outcome) => outcome.status === 'rejected') as PromiseRejectedResult).reason
        .name,
    ).toBe('ConflictError');
    expect((await first.load())?.revision).toBe(1);
    expect((await first.history()).map((entry) => entry.revision)).toEqual([0]);
  });

  it('rolls back the whole save if storage fails after the revision check', async () => {
    const repo = repository();
    await repo.save({ ...createEmptyState(), notes: 'Keep this version' }, null);
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('Synthetic quota error', 'QuotaExceededError');
    });
    await expect(
      repo.save({ ...createEmptyState(), notes: 'Failed edit' }, 0),
    ).rejects.toMatchObject({ name: 'StorageError' });
    expect((await repo.load())?.state.notes).toBe('Keep this version');
    expect((await repo.load())?.revision).toBe(0);
    expect(await repo.history()).toEqual([]);
  });

  it('validates the whole restore and preserves active state after an invalid restore', async () => {
    const repo = repository();
    const saved = await repo.save({ ...createEmptyState(), notes: 'Keep me' }, null);
    await expect(
      repo.restore({ schemaVersion: 99, state: createEmptyState() }, saved.revision),
    ).rejects.toThrow();
    expect((await repo.load())?.state.notes).toBe('Keep me');
    await expect(repo.restore({ state: createEmptyState() }, null)).rejects.toMatchObject({
      name: 'ConflictError',
    });
  });

  it('restores old duplicate fingerprints but rejects a normal increase', async () => {
    const repo = repository();
    const state = createEmptyState();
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
    const restored = await repo.restore({ format: 'hearth-budget-v1', revision: 12, state }, null);
    expect(restored.revision).toBe(0);
    expect(restored.state.transactions).toHaveLength(2);
    const saved = await repo.save({ ...restored.state, notes: 'Edit preserved history' }, 0);
    await expect(
      repo.save(
        { ...saved.state, transactions: [...saved.state.transactions, { ...tx, id: 'three' }] },
        1,
      ),
    ).rejects.toThrow(/cannot be added again/);
    expect((await repo.load())?.state.transactions).toHaveLength(2);
  });

  it('lists history metadata without validating every payload, but rejects corrupt recovery', async () => {
    const factory = new IDBFactory(),
      repo = repository(factory);
    const first = await repo.save(createEmptyState(), null);
    await repo.save({ ...first.state, notes: 'Preserve current state' }, first.revision);
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('synthetic-budget', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result,
          transaction = database.transaction('history', 'readwrite');
        transaction
          .objectStore('history')
          .put({ ...first, state: { unsupported: 'Synthetic corrupt payload' } }, first.revision);
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.onabort = transaction.onerror = () => {
          database.close();
          reject(transaction.error);
        };
      };
    });
    expect(await repo.history()).toEqual([{ revision: 0, savedAt: first.savedAt }]);
    await expect(repo.recover(0, 1)).rejects.toMatchObject({ name: 'ValidationError' });
    expect((await repo.load())?.revision).toBe(1);
    expect((await repo.load())?.state.notes).toBe('Preserve current state');
  });

  it('refuses a new budget when a missing active record leaves recovery data behind', async () => {
    const factory = new IDBFactory(),
      repo = repository(factory);
    const first = await repo.save(createEmptyState(), null);
    await repo.save({ ...first.state, notes: 'Second save' }, 0);
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('synthetic-budget', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result,
          transaction = database.transaction('budget', 'readwrite');
        transaction.objectStore('budget').delete('current');
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.onabort = transaction.onerror = () => {
          database.close();
          reject(transaction.error);
        };
      };
    });
    await expect(repo.load()).rejects.toThrow(/recovery data but no active record/);
    await expect(repo.save(createEmptyState(), null)).rejects.toThrow(
      /recovery data but no active record/,
    );
    expect((await repo.history()).map((entry) => entry.revision)).toEqual([0]);
  });
});
