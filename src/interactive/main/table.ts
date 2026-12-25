// The table in the room: a window of its own with the page of the table, and nothing else. It is an output like a screen, but this app draws it and not the engine, and its touches come back.
// It belongs to the main process: when the window of the app dies, the visitors keep their picture, and it goes on when that one is back.
import { BrowserWindow, ipcMain, screen } from 'electron';
import type { MessagePortMain, Session } from 'electron';
import { MAC, mod } from './os.ts';
import type { Rect } from '@artlux/ix-engine';
import type { TableShow, TableWindow, TableSays } from './outputs.ts';
import { TABLE_PAGE } from './page.ts';
import { stays } from './studio.ts';

/** To the visit: a page is there and needs a port; it has died and is loaded again; there is no window any more. */
export type TableNews = 'wants' | 'lost' | 'gone';
export interface TableDoor extends TableWindow { /** A visit has begun, and knows of no window yet. */ ready(): void; port(p: MessagePortMain): void; /** It does not answer: a scene that never ends. */ dead(): void; /** Another project is about to come: the window stays, black, and nothing of the old one runs any more. `ready` loads the page again. */ empty(): void }
interface Options { hidden: boolean; preload: string; icon: string; session: Session; on: (e: TableSays) => void; tell: (what: TableNews) => void; /** The key Escape in that window. */ escape: () => void; /** These keys belong to the app. */ key: (c: 'save' | 'saveAs' | 'undo' | 'redo') => void; /** The app itself is being closed. */ closing: () => boolean }

const MINUTE = 60_000, OFTEN = 3, IDENTIFY = 1600, BLINK = 400, TOGETHER_MS = 120;
const OVER = 'content:"" !important;position:fixed !important;inset:0 !important;z-index:2147483647 !important;pointer-events:none !important;';
/** Laid over the page by the browser, also when a scene in it hangs. As a style of the page: one of the user (`cssOrigin`) cannot be taken away again. */
const WHITE = `html::before{${OVER}background:#fff !important;opacity:0;animation:ix-identify ${BLINK}ms steps(1,end) infinite !important}@keyframes ix-identify{0%{opacity:1}50%{opacity:0}100%{opacity:0}}`;
const near = (a: Rect, b: Rect) => (['x', 'y', 'width', 'height'] as const).every(k => Math.abs(a[k] - b[k]) <= 2);
/** Electron counts in points, the places are in real pixels, and each monitor has its own scale. */
const points = (r: Rect): Rect => (process.platform === 'win32' ? screen.screenToDipRect(null, r) : r), pixels = (w: BrowserWindow, r: Rect): Rect => (process.platform === 'win32' ? screen.dipToScreenRect(w, r) : r);

/** On a Mac the usual full screen is a desktop of its own, that slides in and lets nothing stay on top. The simple one covers the monitor at once. */
const isFull = (w: BrowserWindow) => (MAC ? w.isSimpleFullScreen() : w.isFullScreen()), setFull = (w: BrowserWindow, on: boolean) => { if (MAC) w.setSimpleFullScreen(on); else w.setFullScreen(on); };

export function createTable(o: Options): TableDoor {
  let w: BrowserWindow | null = null, now: TableShow | null = null, hello = false, ended = false, empty = false, crashes: number[] = [], /** Where it stands: a display, or a place at the desk. */ stands = '', seen = false;

  /** On its display, or at its place. Only when that is another one: a window under the hand of the author is left alone. */
  const put = () => {
    if (!w || !now) return;
    const { full, place, wide } = now, at = full !== null ? `full ${full} ${JSON.stringify(place)}` : 'window';
    w.setTitle(now.title);
    if (full !== null) {
      const d = screen.getAllDisplays().find(d => String(d.id) === full);
      if (at === stands || !d) return;
      if (w.isMinimized()) w.restore();
      if (isFull(w)) setFull(w, false);
      w.setAspectRatio(0); w.setBounds(d.bounds);
      // Before it is shown it must not be full screen: Windows would show it at once, and take the focus from the app.
      if (o.hidden || !seen) return;
      setFull(w, true); w.setAlwaysOnTop(true, 'screen-saver'); stands = at;
      return;
    }
    if (stands !== at) { w.setAlwaysOnTop(false); if (isFull(w)) setFull(w, false); }
    w.setAspectRatio(wide);
    if (stands !== at || !near(place, pixels(w, w.getContentBounds()))) { const r = points(place); w.setContentBounds(r); /* On a monitor with another scaling the first one gives another size. */ if (!near(place, pixels(w, w.getContentBounds()))) w.setContentBounds(r); }
    stands = at;
  };
  const load = () => { void w?.loadURL(TABLE_PAGE).catch(() => { /* did-fail-load says it */ }); };
  const open = () => {
    const t = w = new BrowserWindow({ show: false, title: now!.title, icon: o.icon, backgroundColor: '#000000', width: 960, height: 540, useContentSize: true, maximizable: false, autoHideMenuBar: true, skipTaskbar: o.hidden,
      webPreferences: { preload: o.preload, session: o.session, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, disableDialogs: true, offscreen: o.hidden } });
    t.setMenu(null);
    seen = false; stands = '';
    // Three ways, as for the window of the app: `ready-to-show` does not always come in a packaged one. Without the focus: the author is working in the app.
    const first = () => { if (seen || w !== t) return; seen = true; if (!o.hidden) t.showInactive(); put(); };
    t.once('ready-to-show', first); t.webContents.once('did-finish-load', first); setTimeout(first, 4000);
    const moved = () => { if (w !== t || !now || now.full !== null || stands !== 'window' || t.isMinimized() || isFull(t)) return; const r = pixels(t, t.getContentBounds()); if (!near(r, now.place)) { now = { ...now, place: r }; o.on({ kind: 'place', place: r }); } };
    t.on('move', moved); t.on('resize', moved);
    t.on('page-title-updated', e => e.preventDefault());
    t.on('close', e => {
      e.preventDefault();
      // Over a whole display it has no title bar: a close there is Alt+F4 of somebody who thinks to be in the app, or of a visitor. Escape and the app are the ways out.
      if (now?.full !== null) return;
      // When the whole app is closed, each window hears it, in any order: then the table was not what the author closed.
      setTimeout(() => { if (w === t && !o.closing()) o.on({ kind: 'place', place: null }); }, TOGETHER_MS);
    });
    const c = t.webContents;
    c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    c.setWindowOpenHandler(() => ({ action: 'deny' }));
    stays(t);
    // A page can close its window, and Electron does not ask. Then it is one that has died.
    t.on('closed', () => { if (w !== t) return; w = null; const told = hello && !ended; hello = ended = false; console.error('[table] died: closed'); if (told) o.tell('lost'); setTimeout(() => { if (!w && now) open(); }, 1000); });
    c.on('before-input-event', (e, i) => { if (i.type !== 'keyDown') return;
      if (i.key === 'Escape') o.escape();
      // A touch may have taken the keyboard from the app.
      const k = i.key.toLowerCase(), c = !mod(i) || i.alt ? null : k === 's' ? (i.shift ? 'saveAs' : 'save') : k === 'z' ? (i.shift ? 'redo' : 'undo') : k === 'y' ? 'redo' : null;
      if (c) { e.preventDefault(); if (!i.isAutoRepeat || c === 'undo' || c === 'redo') o.key(c); }
    });
    c.on('did-fail-load', (_e, code, text, url, main) => { if (main && code !== -3) { console.error(`[table] ${url}: ${text} (${code})`); setTimeout(() => { if (w === t) load(); }, 1000); } });
    c.on('render-process-gone', (_e, d) => {
      if (w !== t) return;
      console.error(`[table] died: ${d.reason}`);
      // The one that was ended for its silence is known already.
      if (hello && !ended) o.tell('lost');
      if (!ended) crashes = [...crashes.filter(x => Date.now() - x < MINUTE), Date.now()];
      hello = ended = false;
      if (empty) return;
      const often = crashes.length > OFTEN;
      if (often) o.on({ kind: 'trouble', text: 'The page of the table stops again and again. It is started again each time' });
      setTimeout(() => { if (w === t) load(); }, often ? 5000 : 50);
      setTimeout(() => { if (w === t && !crashes.some(x => Date.now() - x < MINUTE)) o.on({ kind: 'trouble', text: null }); }, MINUTE + 100);
    });
    put(); if (!empty) load();
  };
  ipcMain.on('ix-table:hello', e => { if (w && e.sender === w.webContents && e.senderFrame === e.sender.mainFrame) { hello = true; o.tell('wants'); } });

  return {
    show(s) {
      now = s;
      if (!s) { const t = w; if (!t) return; w = null; hello = empty = false; crashes = []; t.destroy(); o.tell('gone'); return; }
      if (!w) open(); else put();
    },
    identify() { const c = w?.webContents; if (c) void c.insertCSS(WHITE).then(k => new Promise(r => setTimeout(r, IDENTIFY)).then(() => { if (w?.webContents === c) return c.removeInsertedCSS(k); })).catch(() => { /* It was closed. */ }); },
    front() { if (w && !o.hidden) { if (w.isMinimized()) w.restore(); w.moveTop(); } },
    ready() { if (!w) return; if (empty) { empty = false; load(); } else if (hello) o.tell('wants'); },
    empty() { if (w && !empty) { empty = true; hello = false; void w.loadURL('about:blank').catch(() => { /* The page of the next one comes anyway. */ }); } },
    port(p) { if (w && hello) w.webContents.postMessage('ix-table:port', null, [p]); else p.close(); },
    dead() { if (w && hello) { ended = true; hello = false; w.webContents.forcefullyCrashRenderer(); } },
  };
}
