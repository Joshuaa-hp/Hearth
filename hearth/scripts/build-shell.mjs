import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function shellAssets(dist) {
  const paths = [];
  async function visit(folder, prefix = '') {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const name = `${prefix}${entry.name}`;
      if (
        entry.isDirectory() &&
        ['assets/', 'icons/', 'fonts/', 'licenses/', 'pdfjs/'].some((allowed) =>
          `${name}/`.startsWith(allowed),
        )
      )
        await visit(join(folder, entry.name), `${name}/`);
      else if (
        entry.isFile() &&
        ([
          'index.html',
          'unsupported.html',
          'manifest.webmanifest',
          'offline.js',
          'THIRD_PARTY_NOTICES.txt',
        ].includes(name) ||
          /^(?:assets|icons|fonts|licenses|pdfjs)\//.test(name)) &&
        !name.endsWith('.map')
      )
        paths.push(`./${name}`);
    }
  }
  await visit(dist);
  return paths.sort();
}

export function serviceWorkerSource(paths, version) {
  return `// Generated from build assets. Never add user files or API responses here.
const CACHE_PREFIX = 'hearth-shell-';
const CACHE_NAME = CACHE_PREFIX + ${JSON.stringify(version)};
const SHELL_PATHS = ${JSON.stringify(paths)};
const SHELL_URLS = new Set(SHELL_PATHS.map(path => new URL(path, self.registration.scope).href));
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
const ROOT_URL = new URL('./', self.registration.scope);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([...SHELL_URLS])));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT_URL.origin) return;
  let cachedUrl;
  if (request.mode === 'navigate' && (url.pathname === ROOT_URL.pathname || url.pathname === new URL(INDEX_URL).pathname)) cachedUrl = INDEX_URL;
  else if (!url.search && SHELL_URLS.has(url.href)) cachedUrl = url.href;
  if (!cachedUrl) return;
  event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(cachedUrl)).then(response => response || fetch(request)));
});
`;
}

export async function buildShell(dist = join(projectRoot, 'dist')) {
  const register = `// Native bundles already contain the app assets.
if ('serviceWorker' in navigator && !window.Capacitor?.isNativePlatform?.()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), {scope: './'}).catch(() => {
      // The app remains usable. No financial records are sent or logged.
    });
  });
}
`;
  await writeFile(join(dist, 'offline.js'), register);
  let html = await readFile(join(dist, 'index.html'), 'utf8');
  if (!html.includes('src="./offline.js"'))
    html = html.replace('</body>', '  <script src="./offline.js" defer></script>\n  </body>');
  await writeFile(join(dist, 'index.html'), html);
  const paths = await shellAssets(dist);
  const hash = createHash('sha256');
  for (const path of paths) {
    hash.update(path);
    hash.update(await readFile(join(dist, path)));
  }
  const version = hash.digest('hex').slice(0, 20);
  await writeFile(join(dist, 'sw.js'), serviceWorkerSource(paths, version));
  await writeFile(
    join(dist, 'hearth-app.json'),
    JSON.stringify({ app: 'hearth-v2', version: '2.0.0', build: version }),
  );
  console.log(`Built offline shell with ${paths.length} local assets.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await buildShell();
