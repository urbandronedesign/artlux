// The browser that nobody sees: Chrome or Edge without a window, drawn by the processor, closed in: it reaches this PC on three free ports and nothing else.
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { WorldOptions } from './world.ts';
import type { Project } from '@artlux/ix-contracts';

const require = createRequire(import.meta.url), root = path.join(import.meta.dirname, '../../../..'), scene = path.join(root, 'packages/ix-scene');
const { build, card, serve, chrome } = require(path.join(scene, 'test/browser.cjs')) as { build(out: string, page: string, from: string): Promise<void>; card(): string[]; chrome(): string | undefined; serve(built: string, folders: Record<string, string>, also?: (q: unknown, a: { setHeader(k: string, v: string): void }) => boolean, at?: string): Promise<{ url: string; close(): void }> };
/** The files that a task may name. */
export const FILES = path.join(root, 'packages/ix-help/assets');
/** The three pages, built once; several processes may read them at the same time. */
export async function buildPages(dir = mkdtempSync(path.join(tmpdir(), 'chat-goal-pages-'))): Promise<string> {
  for (const [out, from] of [['app', path.join(import.meta.dirname, '../page')], ['studio', path.join(scene, 'src/studio-page')], ['table', path.join(scene, 'src/table-page')]]) await build(path.join(dir, out!), 'index.html', from!);
  return dir;
}
export interface Eye { open(p: Project, o: Omit<WorldOptions, 'draw'>): Promise<void>; call(name: string, args: unknown[]): Promise<unknown>; heard(): Promise<string[]>; see(output: string): Promise<Buffer | null>; table(): Promise<Buffer>; errors: string[]; close(): Promise<void> }
export async function openEye(pages: string): Promise<Eye> {
  // By a name that the type check does not follow: these files need the types of a browser, and here is Node.
  const link = (of: string) => import(new URL(`../../../../packages/ix-scene/src/${of}-page/link.ts`, import.meta.url).href), { studioPolicy } = await link('studio') as { studioPolicy: (page: string, app: string) => string }, { tablePolicy } = await link('table') as { tablePolicy: (page: string, app: string) => string };
  const profile = mkdtempSync(path.join(tmpdir(), 'chat-goal-eye-')), servers: { url: string; close(): void }[] = [], errors: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let browser: any = null;
  const close = async () => { await browser?.close().catch(() => {}); for (const s of servers) s.close(); rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
  try {
    const app = await serve(path.join(pages, 'app'), { assets: FILES }); servers.push(app);
    const closed = async (name: string, policy: (page: string, app: string) => string, at: string) => { let rules = ''; const s = await serve(path.join(pages, name), {}, (_, a) => { a.setHeader('content-security-policy', rules); return false; }, at); servers.push(s); rules = policy(s.url.slice(0, -1), app.url.slice(0, -1)); return `${s.url}index.html`; };
    const studio = await closed('studio', studioPolicy, '127.0.0.2'), table = await closed('table', tablePolicy, '127.0.0.3');
    browser = await require(require.resolve('puppeteer-core', { paths: [scene, root] })).launch({ executablePath: chrome(), headless: true, userDataDir: profile, protocolTimeout: 300_000, defaultViewport: { width: 1280, height: 720 }, args: ['--no-first-run', ...card(), '--site-per-process', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
    const p = await browser.newPage();
    p.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); }); p.on('pageerror', (e: Error) => errors.push(`thrown: ${e.message}`));
    // The processor draws here, ten to a hundred times slower than any graphics card: the measured time would set good shaders aside as too heavy. So how heavy one is cannot be judged here.
    await p.evaluateOnNewDocument('(() => { const g = WebGL2RenderingContext.prototype, real = g.getQueryParameter; g.getQueryParameter = function (q, n) { const v = real.call(this, q, n); return n === this.QUERY_RESULT && typeof v === "number" ? Math.min(v, 100000) : v; }; })()');
    await p.setRequestInterception(true); p.on('request', (r: { url(): string; continue(): Promise<void>; abort(): Promise<void> }) => { if (/^(blob|data):/.test(r.url()) || servers.some(s => r.url().startsWith(s.url))) void r.continue(); else { errors.push('it asks the network'); void r.abort(); } });
    await p.goto(`${app.url}index.html?studio=${encodeURIComponent(studio)}&table=${encodeURIComponent(table)}`); await p.waitForFunction('window.ready === true', { timeout: 30_000 }).catch((e: Error) => { throw new Error([e.message, ...errors].join('\n')); });
    const run = (f: string, ...a: unknown[]) => p.evaluate(`(${f})(window.app, ...${JSON.stringify(a)})`);
    return { errors, close,
      open: async (project, o) => { errors.length = 0; await run('(a, p, o) => a.open(p, o)', project, o); },
      call: (name, args) => run('(a, n, x) => a.call(n, x)', name, args), heard: () => run('a => a.heard()'),
      see: async output => { const r = await run('(a, o) => a.see(o)', output) as { png: string } | null; return r && Buffer.from(r.png.split(',')[1]!, 'base64'); },
      table: async () => { const s = await run('a => a.size()') as { width: number; height: number }, k = Math.min(1280 / s.width, 720 / s.height), w = s.width * k, h = s.height * k; await new Promise(r => setTimeout(r, 150)); return Buffer.from(await p.screenshot({ type: 'png', clip: { x: (1280 - w) / 2, y: (720 - h) / 2, width: w, height: h } })); } };
  } catch (e) { await close(); throw e; }
}
