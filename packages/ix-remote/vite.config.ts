import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: here('./src/page'),
  cacheDir: here('./node_modules/.vite'),
  plugins: [react()],
  // Without this Vite finds the Tailwind of Show at the root.
  css: { postcss: { plugins: [] } },
  // No inline script and no `data:` file: the page may load only what its own server gives (server.ts, CSP).
  build: { outDir: here('./node_modules/.page'), emptyOutDir: true, target: ['safari15.4', 'chrome100'], assetsInlineLimit: 0, modulePreload: false },
});
