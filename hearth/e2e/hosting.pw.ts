import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

// Inspect fresh HTTP responses. An old shell cache must not supply this test.
test.use({ serviceWorkers: 'block' });

function checkHeaders(headers: Record<string, string>, development = false): void {
  const csp = headers['content-security-policy'];
  expect(csp).toBeTruthy();
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("'wasm-unsafe-eval'");
  expect(csp).not.toContain("'unsafe-eval'");
  const directive = (name: string) => csp.split(';').find((part) => part.trim().startsWith(name));
  expect(directive('connect-src')?.trim()).toBe(
    development ? "connect-src 'self' ws://127.0.0.1:5173" : "connect-src 'self'",
  );
  expect(directive('script-src')?.trim()).toBe(
    development
      ? "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'"
      : "script-src 'self' 'wasm-unsafe-eval'",
  );
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
}

async function workerPath(): Promise<string> {
  const assets = await readdir(resolve('dist/assets'));
  const worker = assets.find((name) => /^pdf\.worker\.min-[\w-]+\.mjs$/.test(name));
  expect(worker).toBeTruthy();
  return `/assets/${worker!}`;
}

async function checkFrameRejection(page: Page, origin: string, development = false): Promise<void> {
  await page.goto(origin);
  await expect(page.getByRole('button', { name: 'Start my budget', exact: true })).toBeVisible();

  // A same-origin parent is deliberate. Without the response frame policy,
  // this parent can read #root and the test must fail.
  const probe = `${origin}/__hearth_frame_probe__`;
  await page.route(probe, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><title>Local frame test</title><iframe id="probe" src="${origin}/?frame-test=1" onload="document.documentElement.dataset.frameLoaded='yes'"></iframe>`,
    }),
  );
  const responsePromise = page.waitForResponse(`${origin}/?frame-test=1`);
  await page.goto(probe);
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  checkHeaders(response.headers(), development);
  await expect(page.locator('html')).toHaveAttribute('data-frame-loaded', 'yes');
  const containsApp = await page.evaluate(() => {
    try {
      const frame = document.querySelector<HTMLIFrameElement>('#probe')!;
      return Boolean(frame.contentDocument?.getElementById('root'));
    } catch {
      return false;
    }
  });
  expect(containsApp).toBe(false);
}

test('preview serves document, PDF worker, and WASM response policies', async ({ request }) => {
  const html = await request.get('/');
  expect(html.ok()).toBe(true);
  checkHeaders(html.headers());
  const worker = await request.get(await workerPath());
  expect(worker.ok()).toBe(true);
  checkHeaders(worker.headers());
  expect(worker.headers()['content-type']).toMatch(/(?:java|ecma)script/);
  const wasm = await request.get('/pdfjs/wasm/qcms_bg.wasm');
  expect(wasm.ok()).toBe(true);
  checkHeaders(wasm.headers());
  expect(wasm.headers()['content-type']).toContain('application/wasm');

  const assets = await readdir(resolve('dist/assets'));
  const policy = assets.find((name) => /^hosting-policy-[\w-]+\.json$/.test(name));
  expect(policy).toBeTruthy();
  const savedPolicy = await request.get(`/assets/${policy!}`);
  const savedHeaders = (await savedPolicy.json()) as Record<string, string>;
  expect(savedHeaders['Content-Security-Policy']).toBe(html.headers()['content-security-policy']);
});

test('preview refuses a same-origin iframe', async ({ page, baseURL }) => {
  await checkFrameRejection(page, baseURL!);
});

test('PDF worker response allows local fetch and WASM but blocks remote fetch', async ({
  page,
  context,
}) => {
  const remoteRequests: string[] = [];
  await context.route('https://hearth-csp-probe.invalid/**', (route) => {
    remoteRequests.push(route.request().url());
    return route.fulfill({ body: 'This response must be blocked before network access.' });
  });
  const worker = await workerPath();
  await page.route(`**${worker}`, async (route) => {
    const response = await route.fetch();
    checkHeaders(response.headers());
    // Append a test-only probe to the actual worker response. Keep its served
    // CSP. No production code or worker protocol is changed.
    await route.fulfill({
      response,
      body: `${await response.text()}
        Promise.all([
          fetch('/manifest.webmanifest').then(response => response.ok),
          fetch('https://hearth-csp-probe.invalid/denied').then(() => false, () => true),
          WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])).then(() => true, () => false)
        ]).then(result => self.postMessage({ hearthPolicyProbe: result }));`,
    });
  });
  await page.goto('/');
  const result = await page.evaluate(
    (path) =>
      new Promise<boolean[]>((resolveProbe, reject) => {
        const probe = new Worker(path, { type: 'module' });
        const timeout = setTimeout(() => {
          probe.terminate();
          reject(new Error('Worker policy probe timed out.'));
        }, 10_000);
        probe.addEventListener('message', (event) => {
          if (!event.data.hearthPolicyProbe) return;
          clearTimeout(timeout);
          probe.terminate();
          resolveProbe(event.data.hearthPolicyProbe as boolean[]);
        });
        probe.addEventListener('error', () => {
          clearTimeout(timeout);
          probe.terminate();
          reject(new Error('Worker policy probe failed.'));
        });
      }),
    worker,
  );
  expect(result).toEqual([true, true, true]);
  expect(remoteRequests).toEqual([]);
});

test('development keeps refresh exceptions and refuses an iframe', async ({ page }) => {
  const server = await createServer({
    root: resolve('.'),
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 5175, strictPort: true, hmr: false },
  });
  try {
    await server.listen();
    const response = await page.request.get('http://127.0.0.1:5175/');
    expect(response.ok()).toBe(true);
    checkHeaders(response.headers(), true);
    const html = await response.text();
    expect(html).toContain("script-src 'self' 'unsafe-inline'");
    expect(html).toContain("connect-src 'self' ws://127.0.0.1:5173");
    await checkFrameRejection(page, 'http://127.0.0.1:5175', true);
  } finally {
    await server.close();
  }
});
