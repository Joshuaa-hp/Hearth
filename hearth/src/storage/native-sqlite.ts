import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import { StorageError } from './contracts';
import type { SqliteDriver } from './sqlite-repository';

const manager = new SQLiteConnection(CapacitorSQLite);
const pool = new Map<string, { promise: Promise<SQLiteDBConnection>; users: number }>();

function assertChanges(result: { changes?: { changes?: number } } | null | undefined): number {
  const changes = result?.changes?.changes;
  if (changes === undefined || !Number.isSafeInteger(changes) || changes < 0)
    throw new StorageError(
      'The native database rejected an operation. No browser-storage fallback was used.',
    );
  return changes;
}

export async function openNativeSqliteDriver(name: string): Promise<SqliteDriver> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('CapacitorSQLite'))
    throw new StorageError(
      'Native database support is unavailable. Reinstall a complete Hearth build.',
    );
  if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name))
    throw new StorageError('The native database name is invalid.');
  let entry = pool.get(name);
  if (!entry) {
    const promise = (async () => {
      await manager.checkConnectionsConsistency();
      const exists = (await manager.isConnection(name, false)).result;
      const database = exists
        ? await manager.retrieveConnection(name, false)
        : await manager.createConnection(name, false, 'no-encryption', 1, false);
      if (!(await database.isDBOpen()).result) await database.open();
      return database;
    })();
    entry = { promise, users: 0 };
    pool.set(name, entry);
  }
  entry.users++;
  let database: SQLiteDBConnection;
  try {
    database = await entry.promise;
  } catch (error) {
    entry.users--;
    pool.delete(name);
    throw error;
  }
  let released = false;
  return {
    async execute(statement) {
      assertChanges(await database.execute(statement, false));
    },
    async query(statement, values = []) {
      const result = await database.query(statement, values);
      if (!Array.isArray(result.values))
        throw new StorageError('The native database query returned no result.');
      return result.values as Record<string, unknown>[];
    },
    async run(statement, values = []) {
      return { changes: assertChanges(await database.run(statement, values, false)) };
    },
    async begin() {
      assertChanges(await database.beginTransaction());
    },
    async commit() {
      assertChanges(await database.commitTransaction());
    },
    async rollback() {
      assertChanges(await database.rollbackTransaction());
    },
    async close() {
      if (released) return;
      released = true;
      entry!.users--;
      if (!entry!.users) {
        pool.delete(name);
        await manager.closeConnection(name, false);
      }
    },
  };
}
