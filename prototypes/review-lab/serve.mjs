import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(dirname(fileURLToPath(import.meta.url)));
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.webp', 'image/webp'],
]);
const withinRoot = path => {
  const part = relative(root, path);
  return part !== '..' && !part.startsWith(`..${sep}`) && !isAbsolute(part);
};
const server = createServer(async (req, res) => {
  const headers = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'",
  };
  try {
    if (!['GET', 'HEAD'].includes(req.method)) throw new Error('Not found');
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (path.includes('\\') || path.split('/').some(part => part.startsWith('.'))) throw new Error('Not found');
    let file = resolve(root, `.${path}`);
    if (!withinRoot(file)) throw new Error('Not found');
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
    file = await realpath(file);
    if (!withinRoot(file) || !mime.has(extname(file))) throw new Error('Not found');
    const content = await readFile(file);
    res.writeHead(200, { ...headers, 'Content-Type': mime.get(extname(file)) });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(req.method === 'HEAD' ? undefined : 'Prototype file not found.');
  }
});
server.on('error', error => { console.error(`Review lab: ${error.code}`); process.exitCode = 1; });
server.listen(4176, '127.0.0.1', () => console.log('Hearth review lab: http://127.0.0.1:4176/'));
