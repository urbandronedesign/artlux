// Runs the closed test in Electron's main process: a window that nobody sees, a process and a session of its own, for one piece of code, and then all of it is thrown away.
// Nobody has accepted this code, so it gets nothing: no network, no storage, no other page, no Node, no port to the app. It runs in a frame that has no origin, and the page around it is ours: that one asks for files, and takes the pictures.
// What the code can still read, of the files in `assets/` that it names (given.ts): of a picture only the pixels; a film, a font and a model whole, also what is written in them beside the pixels (a place, a date, a name). What it reads it can paint, and whoever asked for the test sees that.
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import type { BrowserWindow, Session } from 'electron';
import { kindOf, READ_MOST } from './given.ts';
import { readThings } from '../things-read.ts';
import type { Thing } from '../things-read.ts';
import { readTried } from './say.ts';
import type { Tried, TryScene } from './say.ts';

export type { Tried, TryScene } from './say.ts';
export interface TryOptions {
  /** Given, so that this file needs no Electron of its own. */
  electron: { BrowserWindow: (new (o: Electron.BrowserWindowConstructorOptions) => BrowserWindow) & Pick<typeof BrowserWindow, 'fromWebContents'>; session: { fromPartition(name: string): Session } };
  /** The folder of the built page (`src/try-page`). */
  page: string;
  /** A file of the open project, `assets/…`. It throws when there is none. */
  read: (file: string) => Promise<Uint8Array>;
  /** The scheme `app` must be registered as standard and secure, as for the other pages. */
  address?: string;
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const WHOLE_MS = 20_000, SILENT_MS = 5000, ASK_MS = 500, OPEN_MS = 30_000, READ_MS = 15_000;
/** `inner`: the frame with the code. Without `allow-same-origin` it is a stranger to the page around it, to `/files/`, and to everything that is kept; Chromium gives it a process of its own. */
const policy = (page: string, inner: boolean) => `default-src 'none'; script-src ${page} blob:; style-src ${page} 'unsafe-inline'; font-src ${page} blob: data:; img-src blob: data:; media-src blob:; connect-src ${inner ? '' : `${page}/files/ `}blob: data:; frame-src ${inner ? "'none'" : page}; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors ${inner ? page : "'none'"}; webrtc 'block'; sandbox allow-scripts${inner ? '' : ' allow-same-origin'}`;
const wait = (ms: number) => new Promise<void>(q => setTimeout(q, ms));

interface Closed<S, R> {
  /** Of its session in memory: two of these share nothing. */
  name: string; address: string; width: number; height: number; wholeMs: number; silentMs: number;
  /** Its window itself is photographed: drawn without a screen, for a hidden one has no surface. */
  seen?: boolean;
  /** The pages for its frames, where the code runs. */
  inner(url: URL): boolean;
  /** `text` is a program: the scene as JSON, safe to put into a call. */
  run(c: Electron.WebContents, text: string, scene: S): Promise<R>;
  failed(text: string, line?: number): R;
}
/** One page after the other, each in a window that nobody sees and a process of its own, which then ends. */
function createClosed<S, R>(o: Pick<TryOptions, 'electron' | 'page' | 'read'>, w0: Closed<S, R>) {
  const { address } = w0, origin = address.replace(/\/$/, ''), scheme = address.slice(0, address.indexOf(':'));
  let line: Promise<unknown> = Promise.resolve(), over = false, session: Session | null = null, current: BrowserWindow | null = null;
  /** One file after the other, and not more than so much for each test: all of it goes through the memory of the app. */
  let files: Promise<unknown> = Promise.resolve(), sum = 0, test = 0;
  const fileOf = (name: string): Promise<Response> => {
    const mine = test, turn = files.then(async () => {
      if (mine !== test) return new Response('', { status: 404 });
      if (sum > READ_MOST) return new Response('', { status: 413 });
      // A drive that does not answer holds up neither the other files nor the next test.
      const b = await Promise.race([o.read(name), wait(READ_MS).then(() => null)]);
      if (mine !== test) return new Response('', { status: 404 });
      if (!b) return new Response('', { status: 504 });
      if ((sum += b.length) > READ_MOST) return new Response('', { status: 413 });
      return kindOf(name, b) ? new Response(b as Uint8Array<ArrayBuffer>, { headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } }) : new Response('', { status: 415 });
    });
    files = turn.catch(() => {});
    return turn;
  };
  const answer = async (q: Request): Promise<Response> => {
    const none = new Response('', { status: 404 }), give = (b: Uint8Array, type: string, inner = false, build = false) => new Response(new Uint8Array(b), { headers: { 'content-type': type, 'content-security-policy': policy(origin, inner), /* A frame without an origin may load our own program, and nothing else. */ ...(build && { 'access-control-allow-origin': '*' }), 'x-content-type-options': 'nosniff', 'x-dns-prefetch-control': 'off', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' } });
    try {
      const url = new URL(q.url), path = decodeURIComponent(url.pathname);
      if (q.method !== 'GET' || !q.url.startsWith(address)) return none;
      if (path.startsWith('/files/')) {
        const name = path.slice(7);
        if (!/^assets\/./.test(name) || /\\|:|(^|\/)\.\.?(\/|$)/.test(name)) return none;
        return await fileOf(name);
      }
      const file = join(o.page, path === '/' ? 'index.html' : path), type = TYPES[extname(file)];
      return type && file.startsWith(o.page.replace(/[\\/]$/, '') + sep) ? give(await readFile(file), type, w0.inner(url), !type.startsWith('text/html')) : none;
    } catch { return none; }
  };
  /** In memory only (no `persist:`), and shared with no other page. */
  const alone = async (): Promise<Session> => {
    if (!session) {
      const s = session = o.electron.session.fromPartition(w0.name);
      s.protocol.handle(scheme, answer);
      s.setPermissionRequestHandler((_w, _p, say) => say(false)); s.setPermissionCheckHandler(() => false); s.setDevicePermissionHandler(() => false);
      s.setDisplayMediaRequestHandler((_q, say) => say({}));
      s.on('will-download', e => e.preventDefault());
      s.webRequest.onBeforeRequest((d, say) => say({ cancel: !d.url.startsWith(address) && !/^(blob|data):/.test(d.url) || /* Only the page around the frame asks for files. */ d.url.startsWith(`${origin}/files/`) && !!d.frame?.parent }));
      // What does not ask the line above (WebRTC, a name that is looked up in advance) has only a proxy that is nobody.
      await s.setProxy({ mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:9', proxyBypassRules: '<-loopback>' });
    }
    // The one before leaves nothing for this one.
    await session.clearStorageData(); await session.clearCache();
    return session;
  };

  async function once(scene: S, signal?: AbortSignal): Promise<R> {
    if (signal?.aborted || over) return w0.failed('The test was stopped.');
    test++; sum = 0; files = Promise.resolve();
    const s = await alone(), w = current = new o.electron.BrowserWindow({ show: false, width: w0.width, height: w0.height, useContentSize: true, frame: false, skipTaskbar: true, focusable: false, paintWhenInitiallyHidden: !!w0.seen, webPreferences: { session: s, ...(w0.seen && { offscreen: true }), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, backgroundThrottling: false, spellcheck: false, disableDialogs: true, navigateOnDragDrop: false } }), c = w.webContents;
    w.setMenu(null);
    c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp'); c.setWindowOpenHandler(() => ({ action: 'deny' })); c.setAudioMuted(true);
    for (const e of ['will-navigate', 'will-frame-navigate', 'will-redirect'] as const) c.on(e as 'will-navigate', x => { /* Our page opens its frames; a frame goes nowhere by itself. */ const y = x as unknown as { url?: string; isMainFrame?: boolean; initiator?: Electron.WebFrameMain | null }; if (y.isMainFrame === false && y.url?.startsWith(address) && !y.initiator?.parent) return; x.preventDefault(); });
    let done = false;
    /** Each frame may be a process of its own: when it was heard last, and which process it is. */
    const heard = new Map<string, number>(), processes = new Set<number>();
    const frames = (): Electron.WebFrameMain[] => { try { const all = c.isDestroyed() ? [] : c.mainFrame.framesInSubtree; for (const f of all) processes.add(f.osProcessId); return all; } catch { return []; } };
    const cut = new Promise<R>(end => {
      c.on('render-process-gone', () => end(w0.failed('The test page has died: the code took too much memory, or the graphics card gave up.')));
      signal?.addEventListener('abort', () => end(w0.failed('The test was stopped.')), { once: true });
    });
    /** Null: it is not our code that runs, or it does not say. */
    const where = async (): Promise<number | null> => {
      const paused = new Promise<number | null>(q => { c.debugger.on('message', (_e, method, p: { callFrames?: { location: { scriptId: string; lineNumber: number } }[] }, id0: string) => { if (method !== 'Debugger.paused') return; /* The page around it stops too, and is not asked. */ const at = (p.callFrames ?? []).find(f => theirs.has(`${id0 || undefined} ${f.location.scriptId}`)); if (at) q(at.location.lineNumber); }); });
      hunting = true;
      for (const id of sessions) c.debugger.sendCommand('Debugger.pause', undefined, id).catch(() => {});
      const at = await Promise.race([paused, wait(2000).then(() => null)]);
      return at === null ? null : at + 1;
    };
    let hunting = false; const theirs = new Set<string>(), sessions = new Set<string | undefined>([undefined]);
    /** It answers small questions between two images. A loop that never ends answers none. */
    const watch = async (): Promise<R> => {
      const began = Date.now();
      while (!done) {
        const here = frames().map(f => { const key = `${f.processId}/${f.routingId}`; if (!heard.has(key)) heard.set(key, Date.now()); void f.executeJavaScript('1').then(() => { heard.set(key, Date.now()); }, () => {}); return key; });
        for (const k of heard.keys()) if (!here.includes(k)) heard.delete(k);
        await wait(ASK_MS);
        // A frame that goes elsewhere is stopped on the way, and stands empty: nothing more will come.
        if (!done && frames().some(f => f.parent && !f.parent.parent && f.url && !f.url.startsWith(address) && f.url !== 'about:blank')) return w0.failed('The code tried to open another address in its page. That is not possible, so the test was ended.');
        const silent = [...heard.values()].some(at => Date.now() - at > w0.silentMs);
        if (done || !silent && Date.now() - began < w0.wholeMs) continue;
        const at = silent ? await where() : null;
        return w0.failed(silent ? at === null ? `It did not answer for ${w0.silentMs / 1000} seconds: a loop that never ends, or far too much work in one image.` : `This never came to an end: it still ran after ${w0.silentMs / 1000} seconds. Look for a loop that never ends.` : `The test took longer than ${w0.wholeMs / 1000} seconds, so it was ended.`, at ?? undefined);
      }
      return new Promise(() => {});
    };
    try {
      return await Promise.race([cut, (async () => {
        const loaded = await Promise.race([c.loadURL(`${address}index.html`).then(() => true), wait(OPEN_MS).then(() => false)]).catch(() => false);
        if (!loaded) return w0.failed('The test page could not be opened.');
        // Asked before the code runs: a page that hangs takes no new visitor.
        if (!await Promise.race([c.executeJavaScript('window.opened.then(() => true)'), wait(OPEN_MS).then(() => false)])) return w0.failed('The test page could not be opened.');
        try {
          c.debugger.attach('1.3');
          const ready: Promise<unknown>[] = [], hear = (id?: string) => c.debugger.sendCommand('Debugger.enable', undefined, id);
          c.debugger.on('message', (_e, method, p: { url?: string; scriptId?: string; sessionId?: string }, id0: string) => {
            const id = id0 || undefined;
            if (method === 'Target.attachedToTarget' && p.sessionId) { sessions.add(p.sessionId); ready.push(hear(p.sessionId)); }
            if (method === 'Debugger.scriptParsed' && p.url === 'code-test/scene.js') theirs.add(`${id} ${p.scriptId}`);
            if (method === 'Debugger.paused' && !hunting) c.debugger.sendCommand('Debugger.resume', undefined, id).catch(() => {});
          });
          await hear(); await c.debugger.sendCommand('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }); await Promise.race([Promise.all(ready), wait(2000)]);
        } catch { /* Then a loop is found without its line. */ }
        // The line separators are the only letters that JSON has and a program has not.
        const text = JSON.stringify(scene).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        return Promise.race([watch(), w0.run(c, text, scene).catch((e: unknown) => w0.failed(`The test page did not answer${e instanceof Error && e.message ? ` (${e.message.slice(0, 200)})` : ''}.`))]);
      })()]);
    } finally {
      done = true; current = null; test++;
      // First the process: a page in a loop would not hear that its window is closed.
      frames();
      const own = c.isDestroyed() ? 0 : c.getOSProcessId();
      if (!c.isDestroyed()) { try { c.debugger.detach(); } catch { /* It was never there. */ } c.forcefullyCrashRenderer(); }
      if (!w.isDestroyed()) w.destroy();
      // Those of the frames, which only this session has: one in a loop would go on.
      for (const id of processes) if (id > 0 && id !== own && id !== process.pid) try { process.kill(id); } catch { /* It has ended. */ }
    }
  }
  return {
    /** One at a time; the next waits. It never throws, and ends. */
    run(scene: S, signal?: AbortSignal): Promise<R> {
      const run = line.then(() => once(scene, signal)).catch((e): R => w0.failed(`The test could not be made: ${e instanceof Error ? e.message : String(e)}`));
      line = run;
      return run;
    },
    stop() { over = true; if (current && !current.isDestroyed()) { current.webContents.forcefullyCrashRenderer(); current.destroy(); } },
  };
}
export function createTry(o: TryOptions) {
  const c = createClosed<TryScene, Tried>(o, { name: 'ix-try', address: o.address ?? 'app://try/', width: 320, height: 180, inner: u => u.search === '?scene', wholeMs: WHOLE_MS, silentMs: SILENT_MS, failed: (text, line) => ({ ok: false, problems: [{ text, ...(line !== undefined && { line }) }] }), run: async (w, text, scene) => readTried(await w.executeJavaScript(`window.tryCode(${text})`), scene) });
  return { tryScene: c.run, stop: c.stop };
}

/** What came back from a page that has played a visit and looked at the screens. `png`: all pictures on one sheet. */
export interface Seen { text: string; says: string[]; problems: string[]; png?: Uint8Array; /** Of that picture, in pixels. */ width?: number; height?: number; /** Counted in the last second by the page that draws: all renderers and shadows together, and the bytes on the graphics card. */ drawn?: { calls: number; triangles: number; bytes?: number }; /** It was not played, and why. */ refused?: string; /** What lay on the table at each look, when that was asked for. */ listed?: Listed[] }
export interface Listed { t: number; things: Thing[]; cut: boolean; /** So many fingers were taken by a thing since the look before. */ taken: number; /** Events of own code since then: "node.Pin". */ said: string[] }
/** Nothing of the page is believed: its code may have written the answer. */
export function readSeen(x: unknown, png: unknown): Seen {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>, words = (v: unknown, n: number, l: number) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string').slice(0, n).map(s => s.slice(0, l)) : []);
  const bytes = typeof png === 'string' && png.length < 4e6 ? new Uint8Array(Buffer.from(png, 'base64')) : null;
  const d = (typeof o.drawn === 'object' && o.drawn !== null ? o.drawn : {}) as Record<string, unknown>, count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const listed = (Array.isArray(o.listed) ? o.listed as Record<string, unknown>[] : []).slice(0, 60).map(l => ({ t: count(l?.t) ? l.t : 0, ...readThings(l), taken: count(l?.taken) ? l.taken : 0, said: words(l?.said, 40, 200) }));
  return { ...(listed.length && { listed }), text: typeof o.text === 'string' ? o.text.slice(0, 40_000) : '', says: words(o.says, 40, 60_000), problems: words(o.problems, 20, 400), ...(bytes?.length && { png: bytes, ...(Number.isInteger(o.width) && Number.isInteger(o.height) && { width: o.width as number, height: o.height as number }) }), ...(count(d.calls) && count(d.triangles) && { drawn: { calls: d.calls, triangles: d.triangles, ...(count(d.bytes) && { bytes: d.bytes }) } }), ...(typeof o.refused === 'string' && { refused: o.refused.slice(0, 4000) }) };
}
/** The page that looks (src/interactive/look): a whole piece with its code, on a copy. `scene`: { project, script, maxMs }, with `eye` one output large or close; or { picture }: one file of the project, without any code. */
export function createLook(o: TryOptions) {
  const c = createClosed<object, Seen>(o, { name: 'ix-look', address: o.address ?? 'app://look/', width: 960, height: 540, inner: u => /^\/(studio|table)\//.test(u.pathname), seen: true, wholeMs: 90_000, silentMs: 20_000, failed: text => ({ text: '', says: [], problems: [], refused: text }),
    async run(w, text) {
      // Right after its window has grown there may be no surface for a moment (UnknownVizError).
      const capture = async (r: Electron.Rectangle) => { for (let n = 0; ; n++) try { return await w.capturePage(r); } catch (e) { if (n >= 4 || w.isDestroyed()) throw e; w.invalidate(); await wait(200 * (n + 1)); } };
      let r = await w.executeJavaScript(`window.lookAt(${text})`) as { table?: { width: number; height: number } | null; refused?: string; png?: unknown; photo?: { width: number; height: number } } | null;
      // The page says which part of itself it wants photographed: once for each thing it names, and a few more.
      for (let n = 0; r?.photo && n < 40; n++) {
        const side = (v: unknown) => Math.min(1600, Math.max(1, Math.round(Number(v)) || 1)), width = side(r.photo.width), height = side(r.photo.height), win = o.electron.BrowserWindow.fromWebContents(w);
        if (win && (win.getContentSize()[0]! < width || win.getContentSize()[1]! < height)) { win.setContentSize(Math.max(960, width), Math.max(540, height)); await wait(150); w.invalidate(); await wait(150); }
        const t = await capture({ x: 0, y: 0, width, height }); r = await w.executeJavaScript(`window.photoed(${t.isEmpty() ? 'null' : JSON.stringify(t.toPNG().toString('base64'))})`) as typeof r;
      }
      if (r?.photo) r = { refused: 'It wanted too many pictures of the table. Look at a part, or without "things".' };
      if (!r || r.refused !== undefined || typeof r.png === 'string' || !('table' in r)) return readSeen(r, r?.png);
      const t = r.table ? await capture({ x: 0, y: 0, width: Math.round(Number(r.table.width)) || 960, height: Math.round(Number(r.table.height)) || 540 }) : null;
      const png = await w.executeJavaScript(`window.sheet(${t && !t.isEmpty() ? JSON.stringify(t.toPNG().toString('base64')) : 'null'})`), says = await w.executeJavaScript('window.tableSays()') as unknown;
      return readSeen({ ...r, says: [...(Array.isArray((r as { says?: unknown }).says) ? (r as { says: unknown[] }).says : []), ...(typeof says === 'string' ? [says] : [])] }, png);
    } });
  return { look: c.run, stop: c.stop };
}
