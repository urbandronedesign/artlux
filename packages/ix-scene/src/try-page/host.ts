// Runs the closed test in Electron's main process: a window that nobody sees, a process and a session of its own, for one piece of code, and then all of it is thrown away.
// Nobody has accepted this code, so it gets nothing: no network, no storage, no other page, no Node, no port to the app. It may read files inside `assets/` when it knows their names.
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import type { BrowserWindow, Session } from 'electron';
import { readTried } from './say.ts';
import type { Tried, TryScene } from './say.ts';

export type { Tried, TryScene } from './say.ts';
export interface TryOptions {
  /** Given, so that this file needs no Electron of its own. */
  electron: { BrowserWindow: new (o: Electron.BrowserWindowConstructorOptions) => BrowserWindow; session: { fromPartition(name: string): Session } };
  /** The folder of the built page (`src/try-page`). */
  page: string;
  /** A file of the open project, `assets/…`. It throws when there is none. */
  read: (file: string) => Promise<Uint8Array>;
  /** The scheme `app` must be registered as standard and secure, as for the other pages. */
  address?: string;
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const WHOLE_MS = 20_000, SILENT_MS = 5000, ASK_MS = 500, OPEN_MS = 10_000;
const policy = (page: string) => `default-src 'none'; script-src ${page} blob:; style-src ${page} 'unsafe-inline'; font-src ${page} blob: data:; img-src blob: data:; media-src blob:; connect-src ${page}/files/ blob: data:; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; webrtc 'block'; sandbox allow-scripts allow-same-origin`;
const wait = (ms: number) => new Promise<void>(q => setTimeout(q, ms));

export function createTry(o: TryOptions) {
  const address = o.address ?? 'app://try/', origin = address.replace(/\/$/, ''), scheme = address.slice(0, address.indexOf(':'));
  let line: Promise<unknown> = Promise.resolve(), over = false, session: Session | null = null, current: BrowserWindow | null = null;
  const answer = async (q: Request): Promise<Response> => {
    const none = new Response('', { status: 404 }), give = (b: Uint8Array, type: string) => new Response(new Uint8Array(b), { headers: { 'content-type': type, 'content-security-policy': policy(origin), 'x-content-type-options': 'nosniff', 'x-dns-prefetch-control': 'off', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' } });
    try {
      const url = new URL(q.url), path = decodeURIComponent(url.pathname);
      if (q.method !== 'GET' || !q.url.startsWith(address)) return none;
      if (path.startsWith('/files/')) { const name = path.slice(7); return /^assets\/./.test(name) && !/\\|:|(^|\/)\.\.?(\/|$)/.test(name) ? give(await o.read(name), 'application/octet-stream') : none; }
      const file = join(o.page, path === '/' ? 'index.html' : path), type = TYPES[extname(file)];
      return type && file.startsWith(o.page.replace(/[\\/]$/, '') + sep) ? give(await readFile(file), type) : none;
    } catch { return none; }
  };
  /** In memory only (no `persist:`), and shared with no other page. */
  const alone = async (): Promise<Session> => {
    if (!session) {
      const s = session = o.electron.session.fromPartition('ix-try');
      s.protocol.handle(scheme, answer);
      s.setPermissionRequestHandler((_w, _p, say) => say(false)); s.setPermissionCheckHandler(() => false); s.setDevicePermissionHandler(() => false);
      s.setDisplayMediaRequestHandler((_q, say) => say({}));
      s.on('will-download', e => e.preventDefault());
      s.webRequest.onBeforeRequest((d, say) => say({ cancel: !d.url.startsWith(address) && !/^(blob|data):/.test(d.url) }));
      // What does not ask the line above (WebRTC, a name that is looked up in advance) has only a proxy that is nobody.
      await s.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
    }
    // The one before leaves nothing for this one.
    await session.clearStorageData(); await session.clearCache();
    return session;
  };

  async function once(scene: TryScene, signal?: AbortSignal): Promise<Tried> {
    if (signal?.aborted || over) return { ok: false, problems: [{ text: 'The test was stopped.' }] };
    const s = await alone(), w = current = new o.electron.BrowserWindow({ show: false, width: 320, height: 180, frame: false, skipTaskbar: true, focusable: false, paintWhenInitiallyHidden: false, webPreferences: { session: s, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, backgroundThrottling: false, spellcheck: false, disableDialogs: true, navigateOnDragDrop: false } }), c = w.webContents;
    w.setMenu(null);
    c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); c.setWindowOpenHandler(() => ({ action: 'deny' })); c.setAudioMuted(true);
    for (const e of ['will-navigate', 'will-frame-navigate', 'will-redirect'] as const) c.on(e as 'will-navigate', x => { x.preventDefault(); });
    let done = false, heard = Date.now();
    const cut = new Promise<Tried>(end => {
      c.on('render-process-gone', () => end({ ok: false, problems: [{ text: 'The test page has died: the code took too much memory, or the graphics card gave up.' }] }));
      signal?.addEventListener('abort', () => end({ ok: false, problems: [{ text: 'The test was stopped.' }] }), { once: true });
    });
    /** Null: it is not our code that runs, or it does not say. */
    const where = async (): Promise<number | null> => {
      const paused = new Promise<number | null>(q => { c.debugger.on('message', (_e, method, p: { callFrames?: { location: { scriptId: string; lineNumber: number } }[] }) => { if (method === 'Debugger.paused') q((p.callFrames ?? []).find(f => f.location.scriptId === theirs)?.location.lineNumber ?? null); }); });
      hunting = true;
      c.debugger.sendCommand('Debugger.pause').catch(() => {});
      const at = await Promise.race([paused, wait(2000).then(() => null)]);
      return at === null ? null : at + 1;
    };
    let hunting = false, theirs = '';
    /** It answers small questions between two images. A loop that never ends answers none. */
    const watch = async (): Promise<Tried> => {
      const began = Date.now();
      while (!done) {
        void c.executeJavaScript('1').then(() => { heard = Date.now(); }, () => {});
        await wait(ASK_MS);
        const silent = Date.now() - heard > SILENT_MS;
        if (done || !silent && Date.now() - began < WHOLE_MS) continue;
        const at = silent ? await where() : null;
        return { ok: false, problems: [{ text: silent ? at === null ? 'It did not answer for 5 seconds: a loop that never ends, or far too much work in one image.' : 'This never came to an end: it still ran after 5 seconds. Look for a loop that never ends.' : `The test took longer than ${WHOLE_MS / 1000} seconds, so it was ended.`, ...(at !== null && { line: at }) }] };
      }
      return new Promise(() => {});
    };
    try {
      return await Promise.race([cut, (async () => {
        const loaded = await Promise.race([c.loadURL(`${address}index.html`).then(() => true), wait(OPEN_MS).then(() => false)]).catch(() => false);
        if (!loaded) return { ok: false, problems: [{ text: 'The test page could not be opened.' }] };
        // Asked before the code runs: a page that hangs takes no new visitor.
        try { c.debugger.attach('1.3'); c.debugger.on('message', (_e, method, p: { url?: string; scriptId?: string }) => { if (method === 'Debugger.scriptParsed' && p.url === 'code-test/scene.js') theirs = p.scriptId!; if (method === 'Debugger.paused' && !hunting) c.debugger.sendCommand('Debugger.resume').catch(() => {}); }); await c.debugger.sendCommand('Debugger.enable'); } catch { /* Then a loop is found without its line. */ }
        heard = Date.now();
        // The line separators are the only letters that JSON has and a program has not.
        const text = JSON.stringify(scene).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        return Promise.race([watch(), c.executeJavaScript(`window.tryCode(${text})`).then(x => readTried(x, scene), () => ({ ok: false, problems: [{ text: 'The test page did not answer.' }] }))]);
      })()]);
    } finally {
      done = true; current = null;
      // First the process: a page in a loop would not hear that its window is closed.
      if (!c.isDestroyed()) { try { c.debugger.detach(); } catch { /* It was never there. */ } c.forcefullyCrashRenderer(); }
      if (!w.isDestroyed()) w.destroy();
    }
  }
  return {
    /** One at a time; the next waits. It never throws, and ends after 20 s. */
    tryScene(scene: TryScene, signal?: AbortSignal): Promise<Tried> {
      const run = line.then(() => once(scene, signal)).catch((e): Tried => ({ ok: false, problems: [{ text: `The test could not be made: ${e instanceof Error ? e.message : String(e)}` }] }));
      line = run;
      return run;
    },
    stop() { over = true; if (current && !current.isDestroyed()) { current.webContents.forcefullyCrashRenderer(); current.destroy(); } },
  };
}
