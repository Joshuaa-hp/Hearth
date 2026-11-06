import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { SqliteDriver, SqlValue } from './sqlite-repository';

// A real SQLite engine runs in an isolated child process. No household file is opened.
// Node 22.12 requires its experimental flag only in that child process.
const worker = `
import { DatabaseSync } from 'node:sqlite';
import { createInterface } from 'node:readline';
const database = new DatabaseSync(process.argv[1] || ':memory:');
const lines = createInterface({ input: process.stdin });
for await (const line of lines) {
  let request;
  try {
    request = JSON.parse(line);
    let result = null;
    const values = request.values || [];
    if (request.method === 'execute') database.exec(request.statement);
    else if (request.method === 'query') result = database.prepare(request.statement).all(...values);
    else if (request.method === 'run') result = { changes: Number(database.prepare(request.statement).run(...values).changes) };
    else if (request.method === 'begin') database.exec('BEGIN IMMEDIATE TRANSACTION;');
    else if (request.method === 'commit') database.exec('COMMIT;');
    else if (request.method === 'rollback') database.exec('ROLLBACK;');
    else if (request.method === 'close') database.close();
    else throw new Error('Unknown test driver operation');
    process.stdout.write(JSON.stringify({ id: request.id, result }) + '\\n');
    if (request.method === 'close') { lines.close(); break; }
  } catch (error) { process.stdout.write(JSON.stringify({ id: request?.id, error: error.message }) + '\\n'); }
}
`;

export function sqliteTestDriver(path = ':memory:') {
  const processHandle = spawn(
    process.execPath,
    ['--experimental-sqlite', '--input-type=module', '-e', worker, path],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  const pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: Error) => void }
  >();
  const output = createInterface({ input: processHandle.stdout });
  let nextId = 0,
    ended = false;
  let errors = '';
  processHandle.stderr.on('data', (chunk) => {
    errors += String(chunk);
  });
  output.on('line', (line) => {
    const response = JSON.parse(line),
      request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (response.error) request.reject(new Error(response.error));
    else request.resolve(response.result);
  });
  const stopPending = (error: Error) => {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  };
  processHandle.on('error', stopPending);
  processHandle.on('exit', (code) => {
    ended = true;
    if (pending.size) stopPending(new Error(`SQLite test process stopped (${code}). ${errors}`));
  });
  async function request<T>(method: string, statement?: string, values?: SqlValue[]): Promise<T> {
    if (ended) throw new Error('The SQLite test process is closed.');
    const id = ++nextId;
    const result = new Promise<T>((resolve, reject) =>
      pending.set(id, { resolve: (value) => resolve(value as T), reject }),
    );
    processHandle.stdin.write(`${JSON.stringify({ id, method, statement, values })}\n`);
    return result;
  }
  let failStatement: RegExp | undefined,
    failCommit = false,
    failAfterCommit = false;
  const driver: SqliteDriver = {
    execute: (statement) => request('execute', statement),
    query: (statement, values) => request('query', statement, values),
    async run(statement, values) {
      if (failStatement?.test(statement)) {
        failStatement = undefined;
        throw new Error('Synthetic SQLite write failure');
      }
      return request('run', statement, values);
    },
    begin: () => request('begin'),
    async commit() {
      if (failCommit) {
        failCommit = false;
        throw new Error('Synthetic commit failure');
      }
      await request('commit');
      if (failAfterCommit) {
        failAfterCommit = false;
        throw new Error('Synthetic lost commit response');
      }
    },
    rollback: () => request('rollback'),
    // The test owns process lifetime. Repositories can share this driver.
    close: async () => {},
  };
  return {
    driver,
    failNextStatement(pattern: RegExp) {
      failStatement = pattern;
    },
    failNextCommit() {
      failCommit = true;
    },
    failAfterNextCommit() {
      failAfterCommit = true;
    },
    async stop() {
      if (ended) return;
      try {
        await request('close');
      } finally {
        processHandle.stdin.end();
        output.close();
      }
    },
  };
}
