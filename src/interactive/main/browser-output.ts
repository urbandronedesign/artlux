// The outputs without the native engine (macOS, Linux; on Windows for tests): a hidden page draws them (packages/ix-browser), and here is what only Electron can do for it: the page itself, its windows on the
// monitors, the addon that speaks to the lamps, and the processes that read HAP films and live pictures. ix-engine watches all of it as it watches the native engine, and starts it again when it dies.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, MessageChannelMain, screen, utilityProcess } from 'electron';
import type { Display, MessagePortMain, Session, UtilityProcess } from 'electron';
import { createBrowserChild } from '@artlux/ix-browser';
import type { FromPage, Host, PortFor, Rect, ToPage, Wanted } from '@artlux/ix-browser';
import type { Child, Painted } from '@artlux/ix-engine';
import { MAC, WIN } from './os.ts';

/** Where nothing else can: the native engine is for Windows only. */
export const BROWSER_OUTPUT = !WIN || process.env.ARTLUX_IX_OUTPUT === 'browser';
export const OUTPUT_PAGE = 'app://output/';
export interface BrowserOutput { /** For ix-engine, in the place of a process. */ spawn(): Child; /** The hidden page of the pictures has one for us, over this way. */ studio(give: (p: MessagePortMain) => void): void; /** Every page and window. Before the app forgets what they kept. */ stop(): void }
interface Options {
  /** A test: no window is ever seen. */
  hidden: boolean; preload: string; icon: string; session: Session; /** False: it lights no lamps, and the addon for them is never loaded. */ lamps?: boolean;
  files(all: ReadonlyMap<number, string>): void;
  feeds: { port(what: Exclude<PortFor, 'studio' | 'hap'>, p: MessagePortMain): void };
  painted(p: Painted): void; /** The images that the page kept are gone with it: a new one counts from 1 again. */ unpainted(): void;
  /** The app is being closed: a window that goes now was not closed by the author. */
  closing(): boolean;
}
interface Lamps { configure(broadcast: boolean, fps: number, keepAlive: boolean, sync: boolean): void; pushFrame(f: Buffer): void; getStats(): { pps: number; universes: number } }
interface Seat { want: Wanted; w: BrowserWindow | null; seen: boolean; stands: string }

const TOGETHER_MS = 120, BLACK_MS = 10_000, FIRST_MS = 4000;
const addon = (dir: string, file: string) => (app.isPackaged ? join(process.resourcesPath, 'addons', file) : join(process.env.ARTLUX_IX_ADDONS ?? join(__dirname, '../../../native', dir), file));
/** One pixel more or less comes from a monitor with another scaling. */
const near = (a: Rect, b: Rect) => (['x', 'y', 'width', 'height'] as const).every(k => Math.abs(a[k] - b[k]) <= 2);
/** Windows counts the places in real pixels (desk.ts); a Mac and Linux know only points, and the picture is made larger by the scale of the monitor. */
const points = (r: Rect): Rect => (WIN ? screen.screenToDipRect(null, r) : r), placeOf = (w: BrowserWindow): Rect => { const r = w.getContentBounds(); return WIN ? screen.dipToScreenRect(w, r) : r; };
const pixels = (r: Rect, d: Display) => (WIN ? { w: r.width, h: r.height } : { w: Math.round(r.width * d.scaleFactor), h: Math.round(r.height * d.scaleFactor) });

export function createBrowserOutput(o: Options): BrowserOutput {
  let lamps: Lamps | null | undefined, lampsWhy = '';
  /** Its sender cannot be started twice in one program: it is loaded when the first room needs it, and then stays. */
  const sender = () => { if (o.lamps === false) return null; if (lamps === undefined) try { lamps = createRequire(__filename)(addon('output-engine', 'output-engine.node')) as Lamps; } catch (e) { lamps = null; lampsWhy = 'a part of the app is missing (output-engine). Install the app again'; console.error('[browser-output] lamps:', e); } return lamps; };
  let page: BrowserWindow | null = null, hello: (() => void) | null = null, seats = new Map<string, Seat>(), old: BrowserWindow[] = [], hap: UtilityProcess | null = null, files: [string, string][] = [], give: ((p: MessagePortMain) => void) | null = null, wayTo: ((what: PortFor, p: MessagePortMain) => void) | null = null;
  const away = (w: BrowserWindow | null | undefined) => { if (w && !w.isDestroyed()) w.destroy(); };
  ipcMain.on('ix-output:hello', e => { if (page && !page.isDestroyed() && e.sender === page.webContents && e.senderFrame === e.sender.mainFrame) hello?.(); });

  /** On its monitor, or at its place. Only when that is another one: a window under the hand of the author is left alone. */
  const put = (s: Seat) => {
    const { w, want } = s; if (!w || w.isDestroyed()) return;
    const at = `${want.window} ${JSON.stringify(want.window ? null : want.place)}`; w.setTitle(want.title);
    if (!want.window) {
      if (s.stands === at) return;
      s.stands = at; w.setBounds(points(want.place));
      // Not before it is seen: Windows would show it at once.
      if (o.hidden || !s.seen) { s.stands = ''; return; }
      // The usual full screen of a Mac is a desktop of its own, that slides in and lets nothing stay on top.
      if (MAC) w.setSimpleFullScreen(true); else w.setFullScreen(true);
      w.setAlwaysOnTop(true, 'screen-saver'); return;
    }
    s.stands = at; w.setAspectRatio(want.place.width / want.place.height);
    // The second time: on a monitor with another scaling the first one gives another size.
    for (let i = 0; i < 2 && !near(want.place, placeOf(w)); i++) w.setContentBounds(points(want.place));
  };
  const show = (s: Seat) => { if (s.seen || !s.w || s.w.isDestroyed()) return; s.seen = true; if (!o.hidden) s.w.showInactive(); put(s); };

  const host: Host = {
    hidden: o.hidden, log: l => console.error(l),
    page(on) {
      let port: MessagePortMain | null = null, over = false, last = '';
      const gone = (why: string) => { if (!over) { over = true; on.gone(why); } };
      // Drawn beside the screen: the images of its films would not come in a window that is only hidden.
      const w = page = new BrowserWindow({ show: false, width: 64, height: 64, skipTaskbar: true, focusable: false, webPreferences: { preload: o.preload, session: o.session, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, disableDialogs: true, offscreen: true } }), c = w.webContents;
      w.setMenu(null); c.setAudioMuted(true); c.setFrameRate(60); c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
      c.on('will-navigate', e => e.preventDefault()); c.on('will-frame-navigate', e => e.preventDefault());
      c.setWindowOpenHandler(({ url, frameName }) => {
        const s = [...seats.values()].find(x => x.want.name === frameName);
        if (!s || url !== 'about:blank') return { action: 'deny' };
        // On the whole monitor it takes no key and no click from whoever works in the app.
        return { action: 'allow', overrideBrowserWindowOptions: { show: false, title: s.want.title, icon: o.icon, backgroundColor: '#000000', useContentSize: true, frame: s.want.window, focusable: s.want.window, maximizable: false, minimizable: true, autoHideMenuBar: true, enableLargerThanScreen: true, skipTaskbar: o.hidden || !s.want.window, roundedCorners: s.want.window, hasShadow: s.want.window,
          webPreferences: { session: o.session, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: false } } };
      });
      c.on('did-create-window', (t, { frameName }) => {
        const s = [...seats.values()].find(x => x.want.name === frameName);
        // It was closed in the same moment.
        if (!s) return away(t);
        s.w = t; s.seen = false; s.stands = ''; t.setMenu(null);
        t.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); t.webContents.on('will-navigate', e => e.preventDefault()); t.on('page-title-updated', e => e.preventDefault());
        put(s);
        // Its first picture shows it. Should none come, it is black, and still covers the desktop.
        setTimeout(() => show(s), FIRST_MS);
        const id = s.want.id, mine = () => seats.get(id) === s && s.w === t, moved = () => { if (!mine() || !s.want.window || t.isMinimized()) return; const r = placeOf(t); if (near(r, s.want.place)) return; s.want = { ...s.want, place: r }; places?.(id, r, pixels(r, screen.getDisplayMatching(t.getBounds()))); };
        t.on('move', moved); t.on('resize', moved);
        t.on('close', e => {
          e.preventDefault();
          // Over a whole monitor it has no title bar: a close there is Alt+F4 of somebody who thinks to be in the app.
          if (!s.want.window) return;
          setTimeout(() => { if (mine() && !o.closing()) { seats.delete(id); away(t); places?.(id, null, null); } }, TOGETHER_MS);
        });
      });
      c.on('console-message', e => { if (e.level === 'error') { last = e.message; console.error(`[browser-output] page: ${e.message}`); } });
      c.on('render-process-gone', (_e, d) => gone(`The page of the outputs ended: ${d.reason}.`)); w.on('closed', () => gone('The page of the outputs was closed.'));
      c.on('did-fail-load', (_e, code, text, _u, main) => { if (main && code !== -3) gone(`The page of the outputs cannot be loaded: ${text}.`); });
      const { port1, port2 } = new MessageChannelMain(); port = port1;
      port1.on('message', e => { if (!over) on.say(e.data as FromPage); }); port1.start();
      hello = () => { hello = null; c.postMessage('ix-output:port', null, [port2]); };
      const ways = wayTo = (what: PortFor, p: MessagePortMain) => { if (over || !port) p.close(); else port.postMessage({ kind: 'port', for: what }, [p]); };
      void w.loadURL(OUTPUT_PAGE + (process.env.ARTLUX_IX_SOFTWARE === '1' ? '?software' : '')).catch(e => gone(`The page of the outputs cannot be loaded: ${last || String(e)}.`));
      // Pictures of the studio may come at any time.
      if (give) studio();
      return {
        post(m) { if (!over) port?.postMessage(m); },
        port(what) {
          if (what === 'studio') return;
          const { port1: a, port2: b } = new MessageChannelMain(); ways(what, a);
          if (what !== 'hap') { o.feeds.port(what, b); return; }
          if (!hap) { const p = hap = utilityProcess.fork(join(__dirname, 'hap.js'), [JSON.stringify([addon('hap', 'hap.node')])], { serviceName: 'ArtLux Interactive HAP films', stdio: 'inherit' }); p.on('exit', code => { /* One that we end is not `hap` any more. A process that is killed has no code on every system. */ const died = hap === p; if (died) hap = null; if (died && !over) { console.error(`[browser-output] hap ended: ${code}`); /* The page stays, asks for a new one and finds the film that does this (page/hap-turns.ts). */ port?.postMessage({ kind: 'hapGone' } satisfies ToPage); } }); p.postMessage({ files }); }
          hap.postMessage({}, [b]);
        },
        close() { over = true; o.unpainted(); if (page === w) { page = null; wayTo = null; hello = null; } port?.close(); port = null; const h = hap; hap = null; h?.kill(); if (!w.isDestroyed()) { /* One that hangs would live on. */ try { c.forcefullyCrashRenderer(); } catch { /* It is gone already. */ } away(w); } },
      };
    },
    windows: {
      set(list, on) {
        places = on.place; const sizes: Record<string, { w: number; h: number }> = {}, refused: Record<string, string> = {}, next = new Map<string, Seat>();
        for (const want of list) {
          // Somebody may just have pulled the cable; the app then gives other places in a moment.
          const d = screen.getDisplayMatching(points(want.place)), had = seats.get(want.id), same = had && had.want.name === want.name && had.want.window === want.window ? had : null;
          sizes[want.id] = pixels(want.place, d);
          const s = same ?? { want, w: null, seen: false, stands: '' }; s.want = want; next.set(want.id, s);
          if (same) put(s);
        }
        const before = seats; seats = next;
        for (const [id, s] of before) if (next.get(id) !== s) away(s.w);
        return { sizes, refused };
      },
      first(name) { const s = [...seats.values()].find(x => x.want.name === name); if (s) show(s); if ([...seats.values()].every(x => x.seen)) for (const w of old.splice(0)) away(w); },
      front(id) { const w = seats.get(id)?.w; if (w && !w.isDestroyed() && !o.hidden) { if (w.isMinimized()) w.restore(); w.moveTop(); } },
      close(soon) {
        const all = [...seats.values()].flatMap(s => (s.w && !s.w.isDestroyed() ? [s.w] : [])); seats = new Map(); places = null;
        if (!soon) { for (const w of [...all, ...old.splice(0)]) away(w); return; }
        // Their page is gone, so they are black: they cover the desktop until the new ones stand.
        old.push(...all); setTimeout(() => { for (const w of all) away(w); old = old.filter(w => !all.includes(w)); }, BLACK_MS);
      },
    },
    lamps: {
      get push() { const l = sender(); return l ? (f: Uint8Array) => l.pushFrame(Buffer.from(f.buffer, f.byteOffset, f.byteLength)) : null; }, get why() { sender(); return lampsWhy; },
      configure(fps, keepAlive, sync) { sender()?.configure(false, fps, keepAlive, sync); }, stats: () => (lamps ? lamps.getStats() : { pps: 0, universes: 0 }),
    },
    files(all) { files = [...all].map(([k, path]) => [`${OUTPUT_PAGE}file/${k}`, path]); o.files(all); hap?.postMessage({ files }); },
    painted: o.painted,
  };
  let places: ((id: string, r: Rect | null, size: { w: number; h: number } | null) => void) | null = null;
  const studio = () => { if (!give || !wayTo) return; const { port1, port2 } = new MessageChannelMain(); wayTo('studio', port1); give(port2); };
  return {
    spawn: () => createBrowserChild(host),
    studio(f) { give = f; studio(); },
    stop() { for (const w of old.splice(0)) away(w); host.windows.close(false); away(page); page = null; hap?.kill(); hap = null; },
  };
}
