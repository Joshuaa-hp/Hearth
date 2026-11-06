import { cp, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
for (const folder of ['cmaps', 'standard_fonts', 'wasm']) {
  const target = join(root, 'public', 'pdfjs', folder);
  await mkdir(target, { recursive: true });
  await cp(join(root, 'node_modules', 'pdfjs-dist', folder), target, { recursive: true });
}
await cp(
  join(root, 'node_modules', 'pdfjs-dist', 'LICENSE'),
  join(root, 'public', 'pdfjs', 'LICENSE'),
);
