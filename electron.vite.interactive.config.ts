// ArtLux Interactive, the third app of the suite. Apart from electron.vite.config.ts: another main, another window, and nothing of Show in it.
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { cpSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';
import type { Plugin } from 'vite';

const here = (p: string) => resolve(__dirname, 'src/interactive', p);
// In dist/, never in out/: Show packs `out/**`, and would ship this app inside its own.
// Another folder for the tests: the app may be open on this one.
const out = (p: string) => resolve(__dirname, process.env.ARTLUX_IX_OUT ?? 'dist/interactive', p);

/** The page of the table is another origin with another policy, so it is a build of its own, beside that of the window. Served as `app://table/`, also while the app is developed. */
const tablePage = (): Plugin => {
  const page = () => build({ configFile: false, root: resolve(__dirname, 'packages/ix-scene/src/table-page'), base: './', logLevel: 'warn', plugins: [react()], css: { postcss: { plugins: [] } }, build: { outDir: out('table'), emptyOutDir: true, chunkSizeWarningLimit: 4000 } });
  return { name: 'table-page', closeBundle: async () => { await page(); }, configureServer: async () => { await page(); } };
};

/** The films and pictures of the help patches: a part of the app, beside its pages. */
const helpFiles = (): Plugin => { const copy = () => { rmSync(out('help'), { recursive: true, force: true }); cpSync(resolve(__dirname, 'packages/ix-help/assets'), out('help/assets'), { recursive: true }); }; return { name: 'help-files', closeBundle: copy, configureServer: copy }; };

export default defineConfig({
  // `externalizeDeps: false`: the ix-* packages are TypeScript sources, so they must be bundled.
  main: { build: { outDir: out('main'), emptyOutDir: true, externalizeDeps: false, rollupOptions: { input: { index: here('main/index.ts'), /* Runs in a thread of its own, so it is a file of its own. */ simulate: resolve(__dirname, 'packages/ix-mcp/src/worker.ts') } } } },
  preload: { build: { outDir: out('preload'), emptyOutDir: true, externalizeDeps: false, rollupOptions: { input: { index: here('preload/index.ts'), table: here('preload/table.ts') } } } },
  renderer: {
    root: here('renderer'),
    plugins: [react(), tablePage(), helpFiles()],
    // Without this Vite finds the Tailwind of Show at the root.
    css: { postcss: { plugins: [] } },
    build: { outDir: out('renderer'), emptyOutDir: true, rollupOptions: { input: { index: here('renderer/index.html') } } },
    server: { host: '127.0.0.1', port: 5230, fs: { allow: [__dirname] } },
  },
});
