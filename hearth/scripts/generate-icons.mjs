import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(join(root, 'public', 'icons', 'hearth-maskable.svg'), 'utf8');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  async function png(path, size) {
    await mkdir(dirname(path), { recursive: true });
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>html,body{margin:0;width:100%;height:100%;background:#204b3c}svg{display:block;width:100%;height:100%}</style>${svg}`,
    );
    await page.screenshot({ path, animations: 'disabled' });
  }
  await png(join(root, 'public', 'icons', 'hearth-192.png'), 192);
  await png(join(root, 'public', 'icons', 'hearth-512.png'), 512);
  await png(join(root, 'public', 'icons', 'apple-touch-icon.png'), 180);
  await png(
    join(root, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'),
    1024,
  );
  for (const [density, size] of [
    ['mdpi', 48],
    ['hdpi', 72],
    ['xhdpi', 96],
    ['xxhdpi', 144],
    ['xxxhdpi', 192],
  ]) {
    const folder = join(root, 'android', 'app', 'src', 'main', 'res', `mipmap-${density}`);
    await png(join(folder, 'ic_launcher.png'), size);
    await copyFile(join(folder, 'ic_launcher.png'), join(folder, 'ic_launcher_round.png'));
    await png(join(folder, 'ic_launcher_foreground.png'), Math.round((size * 108) / 48));
  }
} finally {
  await browser.close();
}
console.log('Built raster icon fallbacks from the local Hearth SVG.');
