import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { serviceWorkerSource, shellAssets } from './build-shell.mjs';

test('only built application assets enter the offline cache', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hearth-shell-'));
  try {
    await mkdir(join(root, 'assets'));
    await mkdir(join(root, 'exports'));
    await mkdir(join(root, 'fonts'));
    await Promise.all(
      [
        'index.html',
        'unsupported.html',
        'manifest.webmanifest',
        'offline.js',
        'THIRD_PARTY_NOTICES.txt',
        'fonts/font.ttf',
        'budget.json',
        'transactions.csv',
        'assets/app.js',
        'assets/app.js.map',
        'exports/report.pdf',
      ].map((path) => writeFile(join(root, path), 'synthetic')),
    );
    assert.deepEqual(await shellAssets(root), [
      './THIRD_PARTY_NOTICES.txt',
      './assets/app.js',
      './fonts/font.ttf',
      './index.html',
      './manifest.webmanifest',
      './offline.js',
      './unsupported.html',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('worker handles only same-origin GET requests for its exact shell', async () => {
  const handlers = {};
  const cached = [];
  const context = {
    URL,
    Set,
    Promise,
    self: {
      registration: { scope: 'http://127.0.0.1:4173/hearth/' },
      clients: { claim: async () => {} },
      addEventListener: (name, handler) => {
        handlers[name] = handler;
      },
    },
    caches: {
      open: async () => ({
        addAll: async (urls) => cached.push(...urls),
        match: async (url) => ({ cachedUrl: url }),
      }),
      keys: async () => [],
      delete: async () => true,
    },
    fetch: () => {
      throw new Error('Unexpected network request');
    },
  };
  vm.runInNewContext(serviceWorkerSource(['./index.html', './assets/app.js'], 'test'), context);
  let installed;
  handlers.install({
    waitUntil: (promise) => {
      installed = promise;
    },
  });
  await installed;
  assert.deepEqual(cached, [
    'http://127.0.0.1:4173/hearth/index.html',
    'http://127.0.0.1:4173/hearth/assets/app.js',
  ]);
  for (const request of [
    { url: 'http://127.0.0.1:4173/hearth/api/state', method: 'GET' },
    { url: 'http://127.0.0.1:4173/hearth/exports/report.pdf', method: 'GET' },
    { url: 'http://127.0.0.1:4173/hearth/transactions.csv', method: 'GET' },
    { url: 'http://127.0.0.1:4173/hearth/assets/app.js?private=1', method: 'GET' },
    { url: 'https://example.com/assets/app.js', method: 'GET' },
    { url: 'http://127.0.0.1:4173/hearth/index.html', method: 'POST' },
  ])
    handlers.fetch({
      request,
      respondWith: () => assert.fail(`Cached a non-shell request: ${request.url}`),
    });
  let response;
  handlers.fetch({
    request: { url: 'http://127.0.0.1:4173/hearth/', method: 'GET', mode: 'navigate' },
    respondWith: (promise) => {
      response = promise;
    },
  });
  assert.equal((await response).cachedUrl, 'http://127.0.0.1:4173/hearth/index.html');
});
