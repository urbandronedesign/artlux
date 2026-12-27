import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
// Only for this PC, and on a port of its own: the demo of the canvas may be open beside it.
export default defineConfig({
  root: here('./demo'),
  cacheDir: here('./node_modules/.vite'),
  plugins: [react()],
  // Without this Vite finds the Tailwind of Show at the root.
  css: { postcss: { plugins: [] } },
  server: { host: '127.0.0.1', port: 5254, strictPort: true, fs: { allow: [here('../..')] } },
  worker: { format: 'es' },
  build: { outDir: here('./node_modules/.demo'), emptyOutDir: true, target: 'esnext' },
});
