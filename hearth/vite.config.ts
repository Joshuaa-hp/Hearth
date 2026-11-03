import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Workers use their own response policy. PDF.js needs local WebAssembly
// compilation, but it does not need JavaScript eval or remote assets.
const productionCsp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const productionHeaders = {
  'Content-Security-Policy': productionCsp,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  // Imports use local file input. No app feature uses these device APIs.
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const developmentHeaders = {
  ...productionHeaders,
  'Content-Security-Policy': productionCsp
    .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
    .replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:5173"),
};

export default defineConfig(({ command, isPreview }) => ({
  plugins: [
    react(),
    {
      name: 'local-development-csp',
      transformIndexHtml(html) {
        return command === 'serve' && !isPreview
          ? html
              .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
              .replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:5173")
          : html;
      },
    },
    {
      name: 'offline-hosting-policy-version',
      apply: 'build',
      generateBundle() {
        // Include response-policy changes in the shell content hash. A header
        // change must replace cached responses through the normal shell update.
        // This asset documents the policy; a static host must still set headers.
        this.emitFile({
          type: 'asset',
          name: 'hosting-policy.json',
          source: JSON.stringify(productionHeaders),
        });
      },
    },
  ],
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true, headers: developmentHeaders },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, headers: productionHeaders },
  build: { target: ['chrome110', 'safari16.4'], sourcemap: false },
}));
