import type { BudgetSnapshot, BudgetState, HistoryEntry } from '../domain/types';
import {
  assertNoNewDuplicateFingerprints,
  migrateBackup,
  record,
  validRevision,
  validTimestamp,
  validateState,
  ValidationError,
} from '../domain/validation';
import { Capacitor } from '@capacitor/core';
import { ConflictError, StorageError, writeFailure } from './contracts';
import type { BudgetRepository } from './contracts';
import { createSqliteRepository } from './sqlite-repository';
import type { SqliteDriver } from './sqlite-repository';
import { legacyDatabaseExists } from './legacy-indexeddb';
import { stateFromRecoveryDocument } from './recovery-document';
export { ConflictError, StorageError } from './contracts';
export type { BudgetRepository } from './contracts';

export interface RepositoryOptions {
  name?: string;
  indexedDB?: IDBFactory;
  now?: () => Date;
  backend?: 'auto' | 'indexeddb' | 'sqlite';
  sqliteDriverFactory?: () => Promise<SqliteDriver>;
  legacyLoader?: () => Promise<BudgetSnapshot | null>;
}

function createIndexedDbRepository(options: RepositoryOptions = {}): BudgetRepository {
  const databaseName = options.name ?? 'hearth-budget-v2';
  const factory = options.indexedDB ?? globalThis.indexedDB;
  const now = options.now ?? (() => new Date());
  const listeners = new Set<() => void>();
  let connection: Promise<IDBDatabase> | undefined;
  let closed = false;
  const channel =
    typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`${databaseName}:updates`)
      : null;
  const notify = () => {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* A listener cannot roll back a completed save. */
      }
    }
  };
  if (channel) channel.onmessage = notify;

  const open = (): Promise<IDBDatabase> => {
    if (closed)
      return Promise.reject(
        new StorageError('The local budget connection is closed. Reload the app.'),
      );
    if (!factory)
      return Promise.reject(
        new StorageError(
          'This browser does not provide local database storage. Use a supported browser.',
        ),
      );
    if (connection) return connection;
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      let abandoned = false;
      const request = factory.open(databaseName, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('budget')) database.createObjectStore('budget');
        if (!database.objectStoreNames.contains('history')) database.createObjectStore('history');
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          connection = undefined;
        };
        if (closed || abandoned) {
          database.close();
          if (!abandoned) reject(new StorageError('The local budget connection is closed.'));
        } else resolve(database);
      };
      request.onerror = () => {
        abandoned = true;
        connection = undefined;
        reject(
          new StorageError('Local storage could not open. Check browser storage permissions.'),
        );
      };
      request.onblocked = () => {
        abandoned = true;
        connection = undefined;
        reject(new StorageError('Close other Hearth tabs and try again.'));
      };
    }).catch((error) => {
      connection = undefined;
      throw error instanceof StorageError
        ? error
        : new StorageError('Local storage could not open. Check browser storage permissions.');
    });
    return connection;
  };

  const readCurrent = async (): Promise<BudgetSnapshot | null> => {
    const database = await open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(['budget', 'history'], 'readonly');
      const request = transaction.objectStore('budget').get('current');
      let snapshot: BudgetSnapshot | null = null;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          snapshot = request.result === undefined ? null : migrateBackup(request.result);
          if (!snapshot) {
            const count = transaction.objectStore('history').count();
            count.onsuccess = () => {
              if (count.result) {
                failure = new ValidationError(
                  'This budget has recovery data but no active record. Its data was not replaced.',
                );
                transaction.abort();
              }
            };
          }
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(snapshot);
      transaction.onerror = transaction.onabort = () =>
        reject(
          failure ??
            new StorageError(
              'The saved budget could not be read. Your stored data was not replaced.',
            ),
        );
    });
  };

  const write = async (
    input: BudgetState,
    expectedRevision: number | null,
    allowRestoredDuplicates: boolean,
  ): Promise<BudgetSnapshot> => {
    const state = validateState(input);
    if (expectedRevision !== null) validRevision(expectedRevision);
    const database = await open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(['budget', 'history'], 'readwrite');
      const budget = transaction.objectStore('budget'),
        history = transaction.objectStore('history');
      const request = budget.get('current');
      let saved: BudgetSnapshot | undefined;
      let failure: unknown;
      const persist = (previous: BudgetSnapshot | null) => {
        try {
          const revision = previous ? validRevision(previous.revision + 1) : 0;
          saved = { schemaVersion: 2, revision, savedAt: now().toISOString(), state };
          if (previous) history.put(previous, previous.revision);
          budget.put(saved, 'current');
          const keys = history.getAllKeys();
          keys.onsuccess = () => {
            const sorted = keys.result.map(Number).sort((a, b) => b - a);
            for (const key of sorted.slice(20)) history.delete(key);
          };
        } catch (error) {
          failure = writeFailure(error);
          transaction.abort();
        }
      };
      request.onsuccess = () => {
        try {
          const previous = request.result === undefined ? null : migrateBackup(request.result);
          if ((previous?.revision ?? null) !== expectedRevision) throw new ConflictError();
          if (!allowRestoredDuplicates)
            assertNoNewDuplicateFingerprints(previous?.state ?? null, state);
          if (previous) persist(previous);
          else {
            const count = history.count();
            count.onsuccess = () => {
              if (count.result) {
                failure = new ValidationError(
                  'This budget has recovery data but no active record. Its data was not replaced.',
                );
                transaction.abort();
              } else persist(null);
            };
          }
        } catch (error) {
          failure = writeFailure(error);
          transaction.abort();
        }
      };
      transaction.oncomplete = () => {
        if (!saved) {
          reject(new StorageError());
          return;
        }
        resolve(saved);
        try {
          channel?.postMessage({ revision: saved.revision });
        } catch {
          /* Cross-tab notice is optional after a committed save. */
        }
        notify();
      };
      transaction.onerror = transaction.onabort = () => reject(failure ?? new StorageError());
    });
  };

  return {
    load: readCurrent,
    save: (state, expectedRevision) => write(state, expectedRevision, false),
    async restore(input, expectedRevision) {
      return write(stateFromRecoveryDocument(input), expectedRevision, true);
    },
    async history() {
      const database = await open();
      return new Promise((resolve, reject) => {
        const transaction = database.transaction('history', 'readonly');
        const request = transaction.objectStore('history').openCursor(null, 'prev');
        const entries: HistoryEntry[] = [];
        let failure: unknown;
        request.onsuccess = () => {
          try {
            const cursor = request.result;
            if (!cursor) return;
            const value = record(cursor.value, 'Recovery entry');
            const revision = validRevision(value.revision);
            if (revision !== cursor.primaryKey)
              throw new ValidationError('A recovery entry has an invalid revision key.');
            entries.push({ revision, savedAt: validTimestamp(value.savedAt) });
            if (entries.length < 20) cursor.continue();
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        transaction.oncomplete = () => resolve(entries);
        transaction.onerror = transaction.onabort = () =>
          reject(failure ?? new StorageError('Save history could not be read.'));
      });
    },
    async recover(revision, expectedRevision) {
      validRevision(revision);
      validRevision(expectedRevision);
      const database = await open();
      const snapshot = await new Promise<BudgetSnapshot>((resolve, reject) => {
        const transaction = database.transaction('history', 'readonly');
        const request = transaction.objectStore('history').get(revision);
        let result: BudgetSnapshot | undefined;
        let failure: unknown;
        request.onsuccess = () => {
          try {
            if (request.result === undefined)
              throw new ValidationError('This recovery revision is no longer available.');
            result = migrateBackup(request.result);
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        transaction.oncomplete = () =>
          result
            ? resolve(result)
            : reject(new StorageError('The recovery revision could not be read.'));
        transaction.onerror = transaction.onabort = () =>
          reject(failure ?? new StorageError('The recovery revision could not be read.'));
      });
      return write(snapshot.state, expectedRevision, true);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close() {
      closed = true;
      channel?.close();
      listeners.clear();
      if (connection)
        void connection.then(
          (database) => database.close(),
          () => {},
        );
    },
  };
}

export function storageEnvironment(): {
  native: boolean;
  platform: string;
  kind: 'indexeddb' | 'sqlite';
  appEncrypted: false;
} {
  const native = Capacitor.isNativePlatform();
  return {
    native,
    platform: Capacitor.getPlatform(),
    kind: native ? 'sqlite' : 'indexeddb',
    appEncrypted: false,
  };
}

export function createRepository(options: RepositoryOptions = {}): BudgetRepository {
  const native =
    options.backend === 'sqlite' ||
    (options.backend !== 'indexeddb' && !options.indexedDB && Capacitor.isNativePlatform());
  if (!native) return createIndexedDbRepository(options);
  const name = options.name ?? 'hearth_budget_v2';
  const driverFactory =
    options.sqliteDriverFactory ??
    (async () => (await import('./native-sqlite')).openNativeSqliteDriver(name));
  const legacyLoader =
    options.legacyLoader ??
    (options.sqliteDriverFactory
      ? undefined
      : async () => {
          if (!(await legacyDatabaseExists(globalThis.indexedDB))) return null;
          const legacy = createIndexedDbRepository({ name: 'hearth-budget-v2' });
          try {
            return await legacy.load();
          } finally {
            legacy.close();
          }
        });
  return createSqliteRepository({ name, driverFactory, legacyLoader, now: options.now });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function localStorageStatus(): Promise<{
  persistent: boolean;
  usage?: number;
  quota?: number;
}> {
  try {
    const persistent = (await navigator.storage?.persisted?.()) ?? false;
    const estimate = await navigator.storage?.estimate?.();
    return { persistent, usage: estimate?.usage, quota: estimate?.quota };
  } catch {
    return { persistent: false };
  }
}
