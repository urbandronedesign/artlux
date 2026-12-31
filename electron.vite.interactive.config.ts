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

/** The page of the table, the studio and the test page are other origins with other policies, so each is a build of its own, beside that of the window. The third one tries code that nobody has accepted yet. The one that looks plays a whole piece that is only proposed, with a studio and a table of its own in it. The last one draws the outputs without the native engine. Served as `app://table/`, `app://studio/`, `app://try/` and `app://output/`, also while the app is developed. */
const projectPages = (): Plugin => {
  const one = (name: string, from = `packages/ix-scene/src/${name}-page`) => build({ configFile: false, root: resolve(__dirname, from), base: './', logLevel: 'warn', plugins: [react()], css: { postcss: { plugins: [] } }, build: { outDir: out(name), emptyOutDir: true, chunkSizeWarningLimit: 4000 } });
  const page = async () => { for (const n of ['table', 'studio', 'try']) await one(n); await one('look', 'src/interactive/look'); for (const n of ['table', 'studio']) await one(`look/${n}`, `packages/ix-scene/src/${n}-page`); await one('output', 'packages/ix-browser/src/page'); /* The show on phones and tablets: served over the local network, and never to this app. */ await build({ configFile: resolve(__dirname, 'packages/ix-remote/vite.config.ts'), logLevel: 'warn', build: { outDir: out('remote') } }); };
  return { name: 'project-pages', closeBundle: async () => { await page(); }, configureServer: async () => { await page(); } };
};

/** The films and pictures of the help patches, and the library of building blocks: a part of the app, beside its pages. */
const ourFiles = (): Plugin => { const copy = () => { rmSync(out('library'), { recursive: true, force: true }); cpSync(resolve(__dirname, 'packages/ix-blocks/library'), out('library'), { recursive: true }); rmSync(out('help'), { recursive: true, force: true }); cpSync(resolve(__dirname, 'packages/ix-help/assets'), out('help/assets'), { recursive: true }); }; return { name: 'our-files', closeBundle: copy, configureServer: copy }; };

/** The credit of NVIDIA DLSS (shared/credits.ts) stands in the app exactly when the package carries it: package-interactive.cjs says so. */
const define = { __ARTLUX_DLSS__: JSON.stringify(process.env.ARTLUX_DLSS === '1') };

export default defineConfig({
  // `externalizeDeps: false`: the ix-* packages are TypeScript sources, so they must be bundled.
  main: { define, build: { outDir: out('main'), emptyOutDir: true, externalizeDeps: false, rollupOptions: { input: { index: here('main/index.ts'), /* These run in a process or a thread of their own, so each is a file of its own. */ feeds: here('main/feeds.worker.ts'), hears: here('main/hears.worker.ts'), hap: here('main/hap.worker.ts'), library: here('main/library.worker.ts'), simulate: resolve(__dirname, 'packages/ix-mcp/src/worker.ts') } } } },
  preload: { build: { outDir: out('preload'), emptyOutDir: true, externalizeDeps: false, rollupOptions: { input: { index: here('preload/index.ts'), table: here('preload/table.ts'), studio: here('preload/studio.ts'), output: here('preload/output.ts') } } } },
  renderer: {
    define,
    root: here('renderer'),
    plugins: [react(), projectPages(), ourFiles()],
    // Without this Vite finds the Tailwind of Show at the root.
    css: { postcss: { plugins: [] } },
    build: { outDir: out('renderer'), emptyOutDir: true, rollupOptions: { input: { index: here('renderer/index.html') } } },
    server: { host: '127.0.0.1', port: 5230, fs: { allow: [__dirname] } },
  },
});
