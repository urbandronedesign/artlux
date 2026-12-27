// The MCP server of one project folder, as packages/ix-mcp/bin/ix-mcp.ts, but it also sees: `see`, `picture` and `trace` in a hidden Electron. For work on a piece without the app, and for our tests. Edits are written into the folder at once.
//   node scripts/ix-mcp-eyes.mts <folder> [--new "Name"]        IX_ANGLE=d3d11 draws on the graphics card; without it the processor does.
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { newPiece, openFolder } from '../packages/ix-mcp/bin/folder.ts';
import { overStdio } from '../packages/ix-mcp/bin/stdio.ts';
import { apart, createTools, rehearseApart, withoutPaths } from '../packages/ix-mcp/src/index.ts';
import type { Host, Pictured, Seen } from '../packages/ix-mcp/src/index.ts';

const here = dirname(fileURLToPath(import.meta.url)), repo = join(here, '..'), need = createRequire(import.meta.url);
/** The page is built at the first look, which takes about 20 s. Nothing of it stays. */
export function openEyes(root: string): { see: NonNullable<Host['see']>; picture: NonNullable<Host['picture']>; end(): void } {
  let child: ChildProcess | null = null, starting: Promise<ChildProcess> | null = null, dir: string | null = null, ids = 0, over = false; const waits = new Map<number, (r: Seen & Pictured) => void>();
  const none = (refused: string): Seen & Pictured => ({ text: '', says: [], problems: [], refused });
  const start = async (): Promise<ChildProcess> => {
    dir = mkdtempSync(join(tmpdir(), 'ix-eyes-')); const page = join(dir, 'look'), { build } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
    const one = (from: string, to: string) => build({ configFile: false, root: join(repo, from), base: './', logLevel: 'silent', plugins: [react()], css: { postcss: { plugins: [] } }, build: { outDir: to, emptyOutDir: true, chunkSizeWarningLimit: 9999 } });
    await one('src/interactive/look', page); for (const n of ['studio', 'table']) await one(`packages/ix-scene/src/${n}-page`, join(page, n));
    await (await import('esbuild')).build({ entryPoints: [join(here, 'ix-eyes-main.mts')], bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: join(dir, 'main.cjs'), logLevel: 'error' });
    if (over) throw new Error('It has ended.');
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const c = spawn(need('electron') as unknown as string, [`--user-data-dir=${join(dir, 'profile')}`, join(dir, 'main.cjs'), page, root], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env, windowsHide: true }); child = c;
    c.on('exit', () => { child = null; starting = null; for (const w of waits.values()) w(none('The page that draws has ended. Try once more.')); waits.clear(); });
    await new Promise<void>((yes, no) => { const late = setTimeout(no, 30_000, new Error('The page that draws did not start.')); c.on('message', x => { const m = x as { ready?: true; id: number; is: Seen & Pictured & { png?: unknown } }; if (m.ready) { clearTimeout(late); yes(); return; } waits.get(m.id)?.({ ...m.is, ...(typeof m.is.png === 'string' && { png: new Uint8Array(Buffer.from(m.is.png, 'base64')) }) } as Seen & Pictured); waits.delete(m.id); }); });
    return c;
  };
  const ask = async (what: object, signal?: AbortSignal): Promise<Seen & Pictured> => {
    try {
      const c = await (starting ??= start().catch(e => { starting = null; throw e; })), id = ++ids;
      return await new Promise(yes => { waits.set(id, yes); signal?.addEventListener('abort', () => c.connected && c.send({ id, stop: true }), { once: true }); c.send({ id, ask: what }); });
    } catch (e) { return none(withoutPaths(e instanceof Error ? e.message : String(e))); }
  };
  return {
    see: ask, picture: (picture, s) => ask({ picture }, s),
    end() { over = true; const c = child; if (c?.connected) c.disconnect(); const gone = () => { if (dir) try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows clears its folder for such things by itself. */ } }; if (c) { const t = setTimeout(() => c.kill(), 4000); c.once('exit', () => { clearTimeout(t); gone(); }); } else gone(); },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), n = args.indexOf('--new'), folder = args.find((a, i) => !a.startsWith('--') && (n < 0 || i !== n + 1)), stop = (t: string): never => { process.stderr.write(`${t}\n`); process.exit(1); };
  if (!folder) stop('Say which project folder: node scripts/ix-mcp-eyes.mts <folder> [--new "Name of a new piece"]');
  try {
    const at = resolve(folder!); if (n >= 0) await newPiece(at, args[n + 1] ?? basename(at));
    const host = openFolder(at), eyes = openEyes(at); await host.project();
    // What a build says must not stand between the messages.
    console.log = console.info = console.warn = (...a) => { process.stderr.write(`${a.join(' ')}\n`); };
    overStdio(createTools({ ...host, see: eyes.see, picture: eyes.picture }, { simulate: apart(new URL('../packages/ix-mcp/src/worker.ts', import.meta.url)), rehearse: rehearseApart(new URL('../packages/ix-mcp/src/worker.ts', import.meta.url)) }), eyes.end);
  } catch (e) { stop(`"${folder}": ${(e as Error).message}`); }
}
