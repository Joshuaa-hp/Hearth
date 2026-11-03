import type { BudgetSnapshot, BudgetState, HistoryEntry } from '../domain/types';
import {
  assertNoNewDuplicateFingerprints,
  MAX_STATE_BYTES,
  migrateBackup,
  validRevision,
  validTimestamp,
  validateState,
  ValidationError,
} from '../domain/validation';
import { ConflictError, StorageError, writeFailure } from './contracts';
import type { BudgetRepository } from './contracts';
import { stateFromRecoveryDocument } from './recovery-document';

export type SqlValue = string | number | null;
export interface SqliteDriver {
  execute(statement: string): Promise<void>;
  query(statement: string, values?: SqlValue[]): Promise<Record<string, unknown>[]>;
  run(statement: string, values?: SqlValue[]): Promise<{ changes: number }>;
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  close(): Promise<void>;
}

export interface SqliteRepositoryOptions {
  name: string;
  driverFactory: () => Promise<SqliteDriver>;
  legacyLoader?: () => Promise<BudgetSnapshot | null>;
  now?: () => Date;
}

const queues = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();
const STORAGE_VERSION = 1;
const CHUNK_LENGTH = 65_536;
const MAX_PAYLOAD_LENGTH = MAX_STATE_BYTES;
const SNAPSHOT_COLUMNS = 'revision, saved_at, chunk_count, payload_length';

function exclusive<T>(name: string, operation: () => Promise<T>): Promise<T> {
  const previous = queues.get(name) ?? Promise.resolve();
  const result = previous.catch(() => {}).then(operation);
  queues.set(
    name,
    result.catch(() => {}),
  );
  return result;
}

function encodeState(state: BudgetState): { chunks: string[]; length: number } {
  const payload = JSON.stringify(state);
  if (
    payload.length > MAX_PAYLOAD_LENGTH ||
    new TextEncoder().encode(payload).byteLength > MAX_PAYLOAD_LENGTH
  )
    throw new ValidationError(
      'The native budget exceeds the 64 MB storage limit. Export a recovery file before changing it.',
    );
  const chunks: string[] = [];
  for (let offset = 0; offset < payload.length;) {
    let end = Math.min(offset + CHUNK_LENGTH, payload.length);
    // Keep a Unicode surrogate pair inside one native string value.
    const last = payload.charCodeAt(end - 1);
    if (end < payload.length && last >= 0xd800 && last <= 0xdbff) end--;
    chunks.push(payload.slice(offset, end));
    offset = end;
  }
  return { chunks, length: payload.length };
}

async function writeChunks(
  driver: SqliteDriver,
  revision: number,
  chunks: string[],
): Promise<void> {
  for (let part = 0; part < chunks.length; part++)
    await driver.run('INSERT INTO hearth_payloads (revision, part, payload) VALUES (?, ?, ?);', [
      revision,
      part,
      chunks[part],
    ]);
}

async function snapshotFromRow(
  driver: SqliteDriver,
  row: Record<string, unknown>,
): Promise<BudgetSnapshot> {
  const revision = validRevision(row.revision);
  const count = row.chunk_count,
    length = row.payload_length;
  if (
    typeof count !== 'number' ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > MAX_PAYLOAD_LENGTH / (CHUNK_LENGTH - 1) + 1 ||
    typeof length !== 'number' ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > MAX_PAYLOAD_LENGTH
  )
    throw new ValidationError('The native budget record is invalid. It was not replaced.');
  const parts = await driver.query(
    'SELECT part, payload FROM hearth_payloads WHERE revision = ? ORDER BY part;',
    [revision],
  );
  if (
    parts.length !== count ||
    parts.some(
      (part, index) =>
        part.part !== index ||
        typeof part.payload !== 'string' ||
        part.payload.length > CHUNK_LENGTH,
    )
  )
    throw new ValidationError(
      'The native budget record has missing or invalid parts. It was not replaced.',
    );
  const payload = parts.map((part) => part.payload as string).join('');
  if (payload.length !== length)
    throw new ValidationError(
      'The native budget record has an invalid length. It was not replaced.',
    );
  let state: unknown;
  try {
    state = JSON.parse(payload);
  } catch {
    throw new ValidationError('The native budget record could not be read. It was not replaced.');
  }
  return migrateBackup({ schemaVersion: 2, revision: row.revision, savedAt: row.saved_at, state });
}

async function readCurrent(driver: SqliteDriver): Promise<BudgetSnapshot | null> {
  const rows = await driver.query(`SELECT ${SNAPSHOT_COLUMNS} FROM hearth_budget WHERE id = 1;`);
  if (rows.length > 1)
    throw new ValidationError('The native budget has more than one active record.');
  if (rows.length) return snapshotFromRow(driver, rows[0]);
  await assertEmptyStore(driver);
  return null;
}

async function assertEmptyStore(driver: SqliteDriver): Promise<void> {
  const count = await driver.query(
    'SELECT (SELECT COUNT(*) FROM hearth_history) + (SELECT COUNT(*) FROM hearth_payloads) AS records;',
  );
  if (count[0]?.records !== 0)
    throw new ValidationError(
      'This native budget has recovery data but no active record. Its data was not replaced.',
    );
}

export function createSqliteRepository(options: SqliteRepositoryOptions): BudgetRepository {
  const key = `sqlite:${options.name}`;
  const now = options.now ?? (() => new Date());
  let connection: Promise<SqliteDriver> | undefined;
  let closed = false,
    unusable = false;
  const ownListeners = new Set<() => void>();
  let group = listeners.get(key);
  if (!group) {
    group = new Set();
    listeners.set(key, group);
  }
  const notify = () => {
    for (const listener of group!) {
      try {
        listener();
      } catch {
        /* Storage already committed. */
      }
    }
  };

  async function rollback(driver: SqliteDriver): Promise<void> {
    try {
      await driver.rollback();
    } catch {
      unusable = true;
      try {
        await driver.close();
      } catch {
        /* Reopen requires a new repository. */
      }
      throw new StorageError(
        'The native save result could not be confirmed. Close and reopen Hearth before you continue.',
      );
    }
  }

  const open = (): Promise<SqliteDriver> => {
    if (unusable)
      return Promise.reject(
        new StorageError('Close and reopen Hearth before you use native storage again.'),
      );
    if (connection) return connection;
    connection = (async () => {
      const driver = await options.driverFactory();
      try {
        await driver.execute('PRAGMA synchronous = FULL;');
        const timeout = await driver.query('PRAGMA busy_timeout = 5000;');
        if (timeout[0]?.timeout !== 5000)
          throw new StorageError('The native database could not confirm its lock timeout.');
        await driver.begin();
        try {
          await driver.execute(
            'CREATE TABLE IF NOT EXISTS hearth_meta (id INTEGER PRIMARY KEY CHECK (id = 1), storage_version INTEGER NOT NULL);',
          );
          const meta = await driver.query('SELECT storage_version FROM hearth_meta WHERE id = 1;');
          if (meta.length && meta[0].storage_version !== STORAGE_VERSION)
            throw new ValidationError('This native database uses an unsupported storage version.');
          await driver.execute(
            'CREATE TABLE IF NOT EXISTS hearth_budget (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL CHECK (revision >= 0), saved_at TEXT NOT NULL, chunk_count INTEGER NOT NULL CHECK (chunk_count > 0), payload_length INTEGER NOT NULL CHECK (payload_length > 0));',
          );
          await driver.execute(
            'CREATE TABLE IF NOT EXISTS hearth_history (revision INTEGER PRIMARY KEY CHECK (revision >= 0), saved_at TEXT NOT NULL, chunk_count INTEGER NOT NULL CHECK (chunk_count > 0), payload_length INTEGER NOT NULL CHECK (payload_length > 0));',
          );
          await driver.execute(
            'CREATE TABLE IF NOT EXISTS hearth_payloads (revision INTEGER NOT NULL, part INTEGER NOT NULL CHECK (part >= 0), payload TEXT NOT NULL, PRIMARY KEY (revision, part));',
          );
          if (!meta.length)
            await driver.run('INSERT INTO hearth_meta (id, storage_version) VALUES (1, ?);', [
              STORAGE_VERSION,
            ]);
          await driver.commit();
        } catch (error) {
          await rollback(driver);
          throw error;
        }
        // Copy an old v2 WebView budget only when the durable database is empty.
        // Keep the source database intact so a failed copy cannot destroy it.
        if (options.legacyLoader && !(await readCurrent(driver))) {
          const candidate = await options.legacyLoader();
          if (candidate) {
            const legacy = migrateBackup(candidate);
            const encoded = encodeState(legacy.state);
            await driver.begin();
            try {
              if (!(await readCurrent(driver))) {
                await writeChunks(driver, legacy.revision, encoded.chunks);
                await driver.run(
                  'INSERT INTO hearth_budget (id, revision, saved_at, chunk_count, payload_length) VALUES (1, ?, ?, ?, ?);',
                  [legacy.revision, legacy.savedAt, encoded.chunks.length, encoded.length],
                );
              }
              await driver.commit();
            } catch (error) {
              await rollback(driver);
              throw error;
            }
          }
        }
        return driver;
      } catch (error) {
        try {
          await driver.close();
        } catch {
          /* Preserve the original error. */
        }
        throw error instanceof ValidationError || error instanceof StorageError
          ? error
          : new StorageError(
              'The native database could not open. No browser-storage fallback was used.',
            );
      }
    })().catch((error) => {
      connection = undefined;
      throw error;
    });
    return connection;
  };

  function operation<T>(action: (driver: SqliteDriver) => Promise<T>): Promise<T> {
    if (closed)
      return Promise.reject(
        new StorageError('The native budget connection is closed. Reopen Hearth.'),
      );
    return exclusive(key, async () => action(await open()));
  }

  async function write(
    driver: SqliteDriver,
    input: BudgetState,
    expectedRevision: number | null,
    allowRestoredDuplicates: boolean,
  ): Promise<BudgetSnapshot> {
    const state = validateState(input);
    const encoded = encodeState(state);
    if (expectedRevision !== null) validRevision(expectedRevision);
    await driver.begin();
    let saved: BudgetSnapshot;
    let commitAttempted = false;
    try {
      const previousRows = await driver.query(
        `SELECT ${SNAPSHOT_COLUMNS} FROM hearth_budget WHERE id = 1;`,
      );
      if (previousRows.length > 1)
        throw new ValidationError('The native budget has more than one active record.');
      if (!previousRows.length) await assertEmptyStore(driver);
      const previous = previousRows.length ? await snapshotFromRow(driver, previousRows[0]) : null;
      if ((previous?.revision ?? null) !== expectedRevision) throw new ConflictError();
      if (!allowRestoredDuplicates)
        assertNoNewDuplicateFingerprints(previous?.state ?? null, state);
      saved = {
        schemaVersion: 2,
        revision: previous ? validRevision(previous.revision + 1) : 0,
        savedAt: now().toISOString(),
        state,
      };
      if (previous)
        await driver.run(
          'INSERT INTO hearth_history (revision, saved_at, chunk_count, payload_length) VALUES (?, ?, ?, ?);',
          [
            previous.revision,
            previous.savedAt,
            previousRows[0].chunk_count as number,
            previousRows[0].payload_length as number,
          ],
        );
      await writeChunks(driver, saved.revision, encoded.chunks);
      const result = previous
        ? await driver.run(
            'UPDATE hearth_budget SET revision = ?, saved_at = ?, chunk_count = ?, payload_length = ? WHERE id = 1 AND revision = ?;',
            [
              saved.revision,
              saved.savedAt,
              encoded.chunks.length,
              encoded.length,
              expectedRevision,
            ],
          )
        : await driver.run(
            'INSERT INTO hearth_budget (id, revision, saved_at, chunk_count, payload_length) VALUES (1, ?, ?, ?, ?);',
            [saved.revision, saved.savedAt, encoded.chunks.length, encoded.length],
          );
      if (result.changes !== 1) throw new ConflictError();
      await driver.run(
        'DELETE FROM hearth_history WHERE revision NOT IN (SELECT revision FROM hearth_history ORDER BY revision DESC LIMIT 20);',
      );
      await driver.run(
        'DELETE FROM hearth_payloads WHERE revision NOT IN (SELECT revision FROM hearth_history UNION SELECT revision FROM hearth_budget);',
      );
      commitAttempted = true;
      await driver.commit();
    } catch (error) {
      await rollback(driver);
      if (commitAttempted) {
        unusable = true;
        try {
          await driver.close();
        } catch {
          /* Reopening must establish the committed revision. */
        }
        throw new StorageError(
          'The native save result could not be confirmed. Close and reopen Hearth before you continue.',
        );
      }
      throw writeFailure(error);
    }
    notify();
    return saved;
  }

  return {
    load: () => operation(readCurrent),
    save: (state, expectedRevision) =>
      operation((driver) => write(driver, state, expectedRevision, false)),
    restore: (input, expectedRevision) =>
      operation((driver) =>
        write(driver, stateFromRecoveryDocument(input), expectedRevision, true),
      ),
    history: () =>
      operation(async (driver) => {
        const rows = await driver.query(
          `SELECT ${SNAPSHOT_COLUMNS} FROM hearth_history ORDER BY revision DESC LIMIT 20;`,
        );
        return rows.map(
          (row) =>
            ({
              revision: validRevision(row.revision),
              savedAt: validTimestamp(row.saved_at),
            }) satisfies HistoryEntry,
        );
      }),
    recover: (revision, expectedRevision) =>
      operation(async (driver) => {
        validRevision(revision);
        validRevision(expectedRevision);
        const rows = await driver.query(
          `SELECT ${SNAPSHOT_COLUMNS} FROM hearth_history WHERE revision = ?;`,
          [revision],
        );
        if (!rows.length)
          throw new ValidationError('This recovery revision is no longer available.');
        return write(
          driver,
          (await snapshotFromRow(driver, rows[0])).state,
          expectedRevision,
          true,
        );
      }),
    subscribe(listener) {
      ownListeners.add(listener);
      group!.add(listener);
      return () => {
        ownListeners.delete(listener);
        group!.delete(listener);
      };
    },
    close() {
      if (closed) return;
      closed = true;
      for (const listener of ownListeners) group!.delete(listener);
      ownListeners.clear();
      void exclusive(key, async () => {
        if (connection) {
          const driver = await connection;
          await driver.close();
          connection = undefined;
        }
      }).catch(() => {});
    },
  };
}
