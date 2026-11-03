import { defineConfig } from '@playwright/test';

const browser =
  process.env.HEARTH_TEST_BROWSER === 'webkit'
    ? 'webkit'
    : process.env.HEARTH_TEST_BROWSER === 'firefox'
      ? 'firefox'
      : 'chromium';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    browserName: browser,
    channel: browser === 'chromium' && !process.env.CI ? 'chrome' : undefined,
    headless: true,
    viewport: { width: 1440, height: 1000 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
