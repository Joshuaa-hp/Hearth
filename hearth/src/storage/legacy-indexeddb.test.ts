import { afterEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { legacyDatabaseExists } from './legacy-indexeddb';
import { createRepository } from './repository';
import { createEmptyState } from '../domain/budget';

afterEach(() => vi.restoreAllMocks());

describe('safe native migration source detection', () => {
  it('permits a fresh native start when WebView storage is absent', async () => {
    expect(await legacyDatabaseExists(undefined)).toBe(false);
    const factory = new IDBFactory();
    const open = vi.spyOn(factory, 'open').mockImplementation(() => {
      throw new Error('Optional WebView open unavailable');
    });
    expect(await legacyDatabaseExists(factory)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it('detects an existing readable source without changing its revision', async () => {
    const factory = new IDBFactory(),
      repo = createRepository({
        backend: 'indexeddb',
        indexedDB: factory,
        name: 'hearth-budget-v2',
      });
    const saved = await repo.save(
      { ...createEmptyState(), notes: 'Synthetic WebView source' },
      null,
    );
    expect(await legacyDatabaseExists(factory)).toBe(true);
    expect((await repo.load())?.revision).toBe(saved.revision);
    expect((await repo.load())?.state.notes).toBe('Synthetic WebView source');
    repo.close();
  });

  it('can probe an old WebView without leaving a new database behind', async () => {
    const factory = new IDBFactory();
    vi.spyOn(factory, 'databases').mockRejectedValueOnce(new Error('Enumeration unavailable'));
    expect(await legacyDatabaseExists(factory)).toBe(false);
    expect(await factory.databases()).toEqual([]);
  });

  it('does not treat an unreadable possible source as an empty budget', async () => {
    const factory = new IDBFactory();
    vi.spyOn(factory, 'databases').mockRejectedValue(new Error('Enumeration unavailable'));
    vi.spyOn(factory, 'open').mockImplementation(() => {
      throw new DOMException('Access denied', 'SecurityError');
    });
    await expect(legacyDatabaseExists(factory)).rejects.toMatchObject({ name: 'StorageError' });
  });

  it('refuses a blocked possible source and closes a late successful probe', async () => {
    const close = vi.fn();
    const request = {
      result: { close },
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      onblocked: null,
    } as unknown as IDBOpenDBRequest;
    const factory = { open: vi.fn(() => request) } as unknown as IDBFactory;
    const result = legacyDatabaseExists(factory);
    request.onblocked!.call(request, new Event('blocked') as IDBVersionChangeEvent);
    await expect(result).rejects.toThrow(/storage is busy/);
    request.onsuccess!.call(request, new Event('success'));
    expect(close).toHaveBeenCalledOnce();
  });
});
