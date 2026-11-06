import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SqliteDriver } from './sqlite-repository';

const bridge = vi.hoisted(() => ({
  native: true,
  available: true,
  database: {
    execute: vi.fn(),
    query: vi.fn(),
    run: vi.fn(),
    beginTransaction: vi.fn(),
    commitTransaction: vi.fn(),
    rollbackTransaction: vi.fn(),
    isDBOpen: vi.fn(),
    open: vi.fn(),
  },
  manager: {
    checkConnectionsConsistency: vi.fn(),
    isConnection: vi.fn(),
    retrieveConnection: vi.fn(),
    createConnection: vi.fn(),
    closeConnection: vi.fn(),
  },
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => bridge.native,
    isPluginAvailable: () => bridge.available,
    getPlatform: () => (bridge.native ? 'ios' : 'web'),
  },
}));
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class {
    constructor() {
      return bridge.manager;
    }
  },
}));

import { openNativeSqliteDriver } from './native-sqlite';
import { createRepository, storageEnvironment } from './repository';

const drivers: SqliteDriver[] = [];
let sequence = 0;
const acquire = async () => {
  const driver = await openNativeSqliteDriver(`bridge_test_${++sequence}`);
  drivers.push(driver);
  return driver;
};
beforeEach(() => {
  vi.clearAllMocks();
  bridge.native = true;
  bridge.available = true;
  bridge.manager.checkConnectionsConsistency.mockResolvedValue({ result: true });
  bridge.manager.isConnection.mockResolvedValue({ result: false });
  bridge.manager.createConnection.mockResolvedValue(bridge.database);
  bridge.manager.retrieveConnection.mockResolvedValue(bridge.database);
  bridge.manager.closeConnection.mockResolvedValue(undefined);
  bridge.database.isDBOpen.mockResolvedValue({ result: false });
  bridge.database.open.mockResolvedValue(undefined);
  for (const method of [
    'execute',
    'run',
    'beginTransaction',
    'commitTransaction',
    'rollbackTransaction',
  ] as const)
    bridge.database[method].mockResolvedValue({ changes: { changes: 0 } });
  bridge.database.query.mockResolvedValue({ values: [] });
});
afterEach(async () => {
  await Promise.all(drivers.splice(0).map((driver) => driver.close()));
  vi.unstubAllGlobals();
});

describe('official native SQLite bridge wiring', () => {
  it('selects a native, unencrypted, read-write version-one connection', async () => {
    await acquire();
    expect(bridge.manager.createConnection).toHaveBeenCalledWith(
      expect.stringMatching(/^bridge_test_/),
      false,
      'no-encryption',
      1,
      false,
    );
    expect(bridge.database.open).toHaveBeenCalledOnce();
    expect(storageEnvironment()).toEqual({
      native: true,
      platform: 'ios',
      kind: 'sqlite',
      appEncrypted: false,
    });
  });

  it('passes transaction:false inside explicit native transactions', async () => {
    const driver = await acquire();
    await driver.begin();
    await driver.execute('CREATE TABLE synthetic (id INTEGER);');
    await driver.run('INSERT INTO synthetic VALUES (?);', [1]);
    await driver.commit();
    await driver.rollback();
    expect(bridge.database.execute).toHaveBeenCalledWith(
      'CREATE TABLE synthetic (id INTEGER);',
      false,
    );
    expect(bridge.database.run).toHaveBeenCalledWith(
      'INSERT INTO synthetic VALUES (?);',
      [1],
      false,
    );
    expect(bridge.database.beginTransaction).toHaveBeenCalledOnce();
    expect(bridge.database.commitTransaction).toHaveBeenCalledOnce();
    expect(bridge.database.rollbackTransaction).toHaveBeenCalledOnce();
  });

  it('rejects invalid operation results rather than reporting success', async () => {
    const driver = await acquire();
    bridge.database.execute.mockResolvedValueOnce({ changes: { changes: -1 } });
    await expect(driver.execute('synthetic')).rejects.toMatchObject({ name: 'StorageError' });
    bridge.database.run.mockResolvedValueOnce({});
    await expect(driver.run('synthetic')).rejects.toMatchObject({ name: 'StorageError' });
    bridge.database.execute.mockResolvedValueOnce(undefined);
    await expect(driver.execute('synthetic')).rejects.toMatchObject({ name: 'StorageError' });
    bridge.database.beginTransaction.mockResolvedValueOnce({ changes: { changes: Number.NaN } });
    await expect(driver.begin()).rejects.toMatchObject({ name: 'StorageError' });
    bridge.database.query.mockResolvedValueOnce({});
    await expect(driver.query('synthetic')).rejects.toMatchObject({ name: 'StorageError' });
  });

  it('keeps a shared connection open until all leases close', async () => {
    const name = `bridge_shared_${++sequence}`;
    const first = await openNativeSqliteDriver(name),
      second = await openNativeSqliteDriver(name);
    drivers.push(first, second);
    expect(bridge.manager.createConnection).toHaveBeenCalledOnce();
    await first.close();
    expect(bridge.manager.closeConnection).not.toHaveBeenCalled();
    await second.close();
    expect(bridge.manager.closeConnection).toHaveBeenCalledWith(name, false);
    await second.close();
    expect(bridge.manager.closeConnection).toHaveBeenCalledOnce();
  });

  it('retrieves an existing connection and does not reopen it', async () => {
    bridge.manager.isConnection.mockResolvedValue({ result: true });
    bridge.database.isDBOpen.mockResolvedValue({ result: true });
    await acquire();
    expect(bridge.manager.retrieveConnection).toHaveBeenCalledOnce();
    expect(bridge.manager.createConnection).not.toHaveBeenCalled();
    expect(bridge.database.open).not.toHaveBeenCalled();
  });

  it('fails native startup without a WebView-storage fallback when the plugin is missing', async () => {
    bridge.available = false;
    const open = vi.fn();
    vi.stubGlobal('indexedDB', { open });
    const repo = createRepository();
    await expect(repo.load()).rejects.toMatchObject({ name: 'StorageError' });
    expect(open).not.toHaveBeenCalled();
    expect(bridge.manager.createConnection).not.toHaveBeenCalled();
    repo.close();
  });
});
