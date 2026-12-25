// The closed test of own code (packages/ix-scene/src/try-page) in the browser that nobody sees, for a chat that is tried without the app. The code is of a model: it reaches its own page and nothing else.
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { See, TryCode } from '@artlux/ix-mcp';
import { readSeen } from '../../../../packages/ix-scene/src/try-page/host.ts';
import { readTried } from '../../../../packages/ix-scene/src/try-page/say.ts';
import { FILES } from './eye.ts';

const require = createRequire(import.meta.url), root = path.join(import.meta.dirname, '../../../..'), scene = path.join(root, 'packages/ix-scene'), WHOLE_MS = 60_000;
/** `stop` ends the browser. It opens with the first code. */
export function createTrial(): { tryCode: TryCode; see: See; stop(): Promise<void> } {
  const { card, serve, chrome } = require(path.join(scene, 'test/browser.cjs')), dir = mkdtempSync(path.join(tmpdir(), 'chat-goal-try-'));
  let opened: Promise<{ url: string; close(): void; browser: any }> | null = null;   // eslint-disable-line @typescript-eslint/no-explicit-any
  const open = async () => {
    const { build } = await import('vite'), one = (from: string, to: string) => build({ root: path.join(root, from), base: './', configFile: false, logLevel: 'error', css: { postcss: { plugins: [] } }, esbuild: { jsx: 'automatic' }, build: { outDir: path.join(dir, 'page', to), emptyOutDir: true, target: 'esnext', minify: false, chunkSizeWarningLimit: 9999 } });
    await one('packages/ix-scene/src/try-page', 'try'); await one('src/interactive/look', 'look'); for (const n of ['studio', 'table']) await one(`packages/ix-scene/src/${n}-page`, `look/${n}`); let own = '';
    const s = await serve(path.join(dir, 'page'), { assets: FILES }, (q: { url?: string }, a: { setHeader(k: string, v: string): void }) => { /* The frames of the code have no origin: they may load our program, and no file. */ if (!/\/files\//.test(q.url ?? '')) a.setHeader('access-control-allow-origin', '*'); a.setHeader('content-security-policy', `default-src 'none'; script-src ${own} blob:; style-src ${own} 'unsafe-inline'; font-src ${own} blob: data:; img-src ${own} blob: data:; media-src blob:; frame-src ${own}; connect-src ${own} blob: data:; webrtc 'block'`); q.url = q.url!.replace(/^\/(try|look)\/files\//, '/files/'); return false; }, '127.0.0.4'); own = s.url.replace(/\/$/, '');
    return { ...s, browser: await require(require.resolve('puppeteer-core', { paths: [scene, root] })).launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), args: ['--no-first-run', ...card(), '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] }) };
  };
  return {
    async see(v, signal) {
      const no = (refused: string) => ({ text: '', says: [], problems: [], refused });
      try {
        const { url, browser } = await (opened ??= open()), c = await browser.createBrowserContext(), p = await c.newPage(); await p.setViewport({ width: 960, height: 540 });
        await p.setRequestInterception(true); p.on('request', (r: { url(): string; continue(): Promise<void>; abort(): Promise<void> }) => { void (/^(blob|data):/.test(r.url()) || r.url().startsWith(url) ? r.continue() : r.abort()); });
        if (process.env.LOOK_LOG) { p.on('console', (m: { text(): string }) => console.log('page:', m.text())); p.on('pageerror', (e: Error) => console.log('page:', e.message)); }
        try {
          await p.goto(`${url}look/index.html`); await p.waitForFunction('typeof window.lookAt === "function"', { timeout: 15_000 });
          // The processor draws here, so it is given longer than on a card.
          const r = await Promise.race([p.evaluate(`window.lookAt(${JSON.stringify(v)})`), new Promise(q => setTimeout(() => q({ refused: 'It took longer than 170 s: far too much work in one image.' }), 170_000)), new Promise(q => signal?.addEventListener('abort', () => q({ refused: 'stopped' }), { once: true }))]) as { refused?: string; table?: { width: number; height: number } | null };
          if (r.refused !== undefined) return no(r.refused);
          const t = r.table ? await p.screenshot({ encoding: 'base64', clip: { x: 0, y: 0, ...r.table } }) : null;
          const png = await p.evaluate((x: string | null) => (globalThis as unknown as { sheet(p: string | null): Promise<string | null> }).sheet(x), t), says = await p.evaluate(() => (globalThis as unknown as { tableSays(): string | null }).tableSays());
          return readSeen({ ...r, says: [...((r as { says?: string[] }).says ?? []), ...(says ? [says] : [])] }, png);
        } finally { await c.close().catch(() => {}); }
      } catch (e) { return no(`It could not be drawn: ${e instanceof Error ? e.message : String(e)}`); }
    },
    async tryCode(s, signal) {
      const { url, browser } = await (opened ??= open()), c = await browser.createBrowserContext(), p = await c.newPage();
      await p.setRequestInterception(true); p.on('request', (r: { url(): string; continue(): Promise<void>; abort(): Promise<void> }) => { void (/^(blob|data):/.test(r.url()) || r.url().startsWith(url) ? r.continue() : r.abort()); });
      try {
        await p.goto(`${url}try/index.html`); await p.waitForFunction('typeof window.tryCode === "function"', { timeout: 15_000 });
        const no = (text: string) => ({ ok: false, problems: [{ text }] }), r = readTried(await Promise.race([p.evaluate(`window.tryCode(${JSON.stringify(s)})`), new Promise(q => setTimeout(() => q(no(`The test took longer than ${WHOLE_MS / 1000} seconds: a loop that never ends, or far too much work.`)), WHOLE_MS)), new Promise(q => signal?.addEventListener('abort', () => q(no('The test was stopped.')), { once: true }))]), s);
        // The processor draws here: how long an image takes says nothing about a graphics card.
        return { ...r, problems: r.problems.filter(x => !x.text.startsWith('It is slow')) };
      } catch (e) { return { ok: false, problems: [{ text: `The test could not be made: ${e instanceof Error ? e.message : String(e)}` }] }; } finally { await c.close().catch(() => {}); }
    },
    async stop() { const o = await opened?.catch(() => null); await o?.browser.close().catch(() => {}); o?.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); },
  };
}
