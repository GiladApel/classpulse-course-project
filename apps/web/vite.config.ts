import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** What nginx sends in production, plus PocketBase, which has an address of its own here. */
const securityHeaders = Object.fromEntries(
  [...readFileSync(new URL('../../deploy/security-headers.conf', import.meta.url), 'utf8').matchAll(/^add_header (\S+) "?(.*?)"? always;/gm)].map(([, name, value]) => [name, value.replace(/(img|connect)-src 'self'/g, "$1-src 'self' http://127.0.0.1:8090")]),
);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': { target: process.env.API_PROXY ?? 'http://127.0.0.1:8787', rewrite: (p) => p.replace(/^\/api/, '') } } },
  preview: { headers: securityHeaders },
});
