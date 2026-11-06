import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'));
const notices = [
  'Hearth third-party notices\n\nThis file includes notices for production dependencies. Some dependencies support build or optional paths that the browser does not use.\n',
];
for (const [path, metadata] of Object.entries(lock.packages).sort(([a], [b]) =>
  a.localeCompare(b),
)) {
  if (!path || metadata.dev || !path.startsWith('node_modules/')) continue;
  const folder = join(root, path);
  const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  let files;
  try {
    files = await readdir(folder);
  } catch {
    continue;
  }
  notices.push(
    `\n${'='.repeat(72)}\n${name} ${metadata.version ?? ''}\nLicense: ${metadata.license ?? 'See package notice'}\n`,
  );
  for (const file of files.filter((file) =>
    /^(?:licen[cs]e|notice|copying)(?:[._-].*)?$/i.test(file),
  )) {
    try {
      notices.push(`\n--- ${file} ---\n${await readFile(join(folder, file), 'utf8')}\n`);
    } catch {
      /* Directories are not notice files. */
    }
  }
}
notices.push(
  `\n${'='.repeat(72)}\ncore-js 3.47.0 (embedded in PDF.js legacy library and worker)\nLicense: MIT\nSource: https://github.com/zloirock/core-js/tree/v3.47.0\n\n${await readFile(join(root, 'public', 'licenses', 'core-js-3.47.0.txt'), 'utf8')}`,
);
notices.push(
  `\n${'='.repeat(72)}\nNoto Sans font files\nSource: https://github.com/notofonts/noto-fonts\n\n${await readFile(join(root, 'public', 'fonts', 'OFL.txt'), 'utf8')}`,
);
await writeFile(join(root, 'public', 'THIRD_PARTY_NOTICES.txt'), notices.join(''));
