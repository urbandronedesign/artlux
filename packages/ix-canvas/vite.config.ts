import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// Only for this PC, and never on another port: the walk must know that it looks at this page.
export default defineConfig({
  root: here('./demo'),
  cacheDir: here('./node_modules/.vite'),
  plugins: [react()],
  // Without this Vite finds the Tailwind of Show at the root.
  css: { postcss: { plugins: [] } },
  server: { host: '127.0.0.1', port: 5199, strictPort: true, fs: { allow: [here('../..')] } },
  preview: { host: '127.0.0.1', port: 5199, strictPort: true },
  build: { outDir: here('./node_modules/.demo'), emptyOutDir: true, target: 'esnext' },
});
