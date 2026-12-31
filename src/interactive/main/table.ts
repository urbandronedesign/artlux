// The table in the room: a window of its own with the page of the table, and nothing else. It is an output like a screen, but this app draws it and not the engine, and its touches come back.
// It belongs to the main process: when the window of the app dies, the visitors keep their picture, and it goes on when that one is back.
import { BrowserWindow, ipcMain, screen, WebContentsView } from 'electron';
import type { MessagePortMain, Session, WebContents } from 'electron';
import { MAC, mod } from './os.ts';
import type { Rect } from '@artlux/ix-engine';
import type { TableShow, TableWindow, TableSays } from './outputs.ts';
import { NOTHING, TABLE_PAGE } from './page.ts';
import type { Side } from '../preload/stage.ts';
import { unseen } from './unseen.ts';
import { createLogPace } from './log-pace.ts';

/** To the visit: a page is there and needs a port; it has died and is loaded again; there is no window any more. */
export type TableNews = 'wants' | 'lost' | 'gone';
/**
 * The window can hold two pages. One is seen; while a show plays, the other one stands behind it with the scenes of the next project. They change places in one moment, both of them black: a second window would come and go before the eyes of the visitors.
 * `side`: which of the two. Without a show it is always 0.
 */
export interface TableDoor extends TableWindow { /** A visit has begun, and knows of no page yet. */ ready(side: Side): void; port(side: Side, p: MessagePortMain): void; /** It does not answer: a scene that never ends. */ dead(side: Side): void; /** Another project is about to come: the window stays, black, and nothing of the old one runs any more. `ready` loads the page again. */ empty(): void;
  /** The page behind gets ready for the next project. False: there is no window. */ ahead(side: Side): boolean; /** Nobody will come there after all. */ clear(side: Side): void; /** There is a window, and not only its black. */ readonly stands: boolean; /** This page is the one that is seen; the other one goes. */ swap(side: Side): void; /** 0: black, 1: the picture; in so many ms. Of the page that is seen, and of each one that comes after it. */ fade(to: 0 | 1, ms: number): Promise<void> }
interface Options { hidden: boolean; preload: string; icon: string; session: (side: Side) => Session; on: (e: TableSays) => void; tell: (what: TableNews, side: Side) => void; /** A page of this side has died, also when it was ended for its silence. */ died?: (side: Side) => void; /** The key Escape in that window. */ escape: () => void; /** These keys belong to the app. */ key: (c: 'save' | 'saveAs' | 'undo' | 'redo') => void; /** The app itself is being closed. */ closing: () => boolean }

const MINUTE = 60_000, OFTEN = 3, IDENTIFY = 1600, BLINK = 400, TOGETHER_MS = 120;
const OVER = 'content:"" !important;position:fixed !important;inset:0 !important;z-index:2147483647 !important;pointer-events:none !important;';
/** Black over the page. `::before` is that of `WHITE`. */
const veil = (n: number, from: number, to: number, ms: number) => `html::after{${OVER}background:#000 !important;opacity:${to};animation:ix-veil-${n} ${ms}ms linear both !important}@keyframes ix-veil-${n}{from{opacity:${from}}to{opacity:${to}}}`;
/** Laid over the page by the browser, also when a scene in it hangs. As a style of the page: one of the user (`cssOrigin`) cannot be taken away again. */
const WHITE = `html::before{${OVER}background:#fff !important;opacity:0;animation:ix-identify ${BLINK}ms steps(1,end) infinite !important}@keyframes ix-identify{0%{opacity:1}50%{opacity:0}100%{opacity:0}}`;
const near = (a: Rect, b: Rect) => (['x', 'y', 'width', 'height'] as const).every(k => Math.abs(a[k] - b[k]) <= 2);
/** Electron counts in points, the places are in real pixels, and each monitor has its own scale. */
const points = (r: Rect): Rect => (process.platform === 'win32' ? screen.screenToDipRect(null, r) : r), pixels = (w: BrowserWindow, r: Rect): Rect => (process.platform === 'win32' ? screen.dipToScreenRect(w, r) : r);

/** On a Mac the usual full screen is a desktop of its own, that slides in and lets nothing stay on top. The simple one covers the monitor at once. */
const isFull = (w: BrowserWindow) => (MAC ? w.isSimpleFullScreen() : w.isFullScreen()), setFull = (w: BrowserWindow, on: boolean) => { if (MAC) w.setSimpleFullScreen(on); else w.setFullScreen(on); };

interface Pane { c: WebContents; view: WebContentsView | null; hello: boolean; ended: boolean; /** Black, without the page. */ empty: boolean; crashes: number[]; /** The key of the black that lies on it. */ css: string | null }

export function createTable(o: Options): TableDoor {
  let w: BrowserWindow | null = null, now: TableShow | null = null, /** Where it stands: a display, or a place at the desk. */ stands = '', seen = false, front: Side = 0, /** Of the black: 1 is no picture at all. */ dark = 0, veils = 0;
  const panes: [Pane | null, Pane | null] = [null, null];
  /** A page that cannot load or dies again and again is tried for ever, and must not fill the log. */
  const fault = createLogPace();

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
  const other = (side: Side): Side => (side ? 0 : 1), live = (p: Pane | null): p is Pane => p !== null && !p.c.isDestroyed();
  const load = (p: Pane) => { void p.c.loadURL(TABLE_PAGE).catch(() => { /* did-fail-load says it */ }); };
  const away = (p: Pane) => { p.empty = true; p.hello = false; p.css = null; void p.c.loadURL(NOTHING).catch(() => { /* The page of the next one comes anyway. */ }); };
  /** As a style of the page, laid on by the browser: also when a scene in it hangs. The old one goes when the new one lies. */
  const cover = async (p: Pane, from: number, to: number, ms: number) => { const old = p.css, key = await p.c.insertCSS(veil(++veils, from, to, ms)).catch(() => null); if (key === null) return; if (p.css === old) p.css = key; if (old !== null) await p.c.removeInsertedCSS(old).catch(() => { /* Another page by now. */ }); };
  const wire = (side: Side, c: WebContents, view: WebContentsView | null): Pane => {
    const p: Pane = panes[side] = { c, view, hello: false, ended: false, empty: true, crashes: [], css: null };
    const mine = () => panes[side] === p;
    unseen(c);
    c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    c.setWindowOpenHandler(() => ({ action: 'deny' }));
    c.on('will-navigate', e => e.preventDefault()); c.on('will-frame-navigate', e => e.preventDefault());
    // Each new page begins under the black that is there now; the one behind is always black.
    c.on('dom-ready', () => { p.css = null; if (mine() && !p.empty && (dark || side !== front)) void cover(p, 1, side === front ? dark : 1, 0); });
    c.on('before-input-event', (e, i) => { if (i.type !== 'keyDown') return;
      if (i.key === 'Escape') o.escape();
      // A touch may have taken the keyboard from the app.
      const k = i.key.toLowerCase(), c = !mod(i) || i.alt ? null : k === 's' ? (i.shift ? 'saveAs' : 'save') : k === 'z' ? (i.shift ? 'redo' : 'undo') : k === 'y' ? 'redo' : null;
      if (c) { e.preventDefault(); if (!i.isAutoRepeat || c === 'undo' || c === 'redo') o.key(c); }
    });
    c.on('did-fail-load', (_e, code, text, url, main) => { if (main && code !== -3) { fault(`[table] ${url}: ${text} (${code})`); setTimeout(() => { if (mine() && !p.empty) load(p); }, 1000); } });
    c.on('render-process-gone', (_e, d) => {
      if (!mine()) return;
      fault(p.ended ? '[table] ended by the app: it was silent for too long' : `[table] died: ${d.reason}`);
      if (!p.empty) o.died?.(side);
      // The one that was ended for its silence is known already.
      if (p.hello && !p.ended) o.tell('lost', side);
      if (!p.ended) p.crashes = [...p.crashes.filter(x => Date.now() - x < MINUTE), Date.now()];
      p.hello = p.ended = false; p.css = null;
      if (p.empty) return;
      const often = p.crashes.length > OFTEN;
      if (often && side === front) o.on({ kind: 'trouble', text: 'The page of the table stops again and again. It is started again each time' });
      setTimeout(() => { if (mine() && !p.empty) load(p); }, often ? 5000 : 50);
      setTimeout(() => { if (mine() && !p.crashes.some(x => Date.now() - x < MINUTE)) o.on({ kind: 'trouble', text: null }); }, MINUTE + 100);
    });
    return p;
  };
  const web = (side: Side) => ({ preload: o.preload, session: o.session(side), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, disableDialogs: true, offscreen: o.hidden });
  /** The page of this side, made when it is needed first: side 1 lies over side 0. */
  const paneOf = (side: Side): Pane | null => {
    if (live(panes[side]) || !w) return panes[side];
    const t = w, view = new WebContentsView({ webPreferences: web(side) }), [width, height] = t.getContentSize();
    view.setBackgroundColor('#000000'); view.setVisible(false); t.contentView.addChildView(view); view.setBounds({ x: 0, y: 0, width: width!, height: height! });
    const p = wire(side, view.webContents, view);
    // A page can close itself, and Electron does not ask. Then it is one that has died.
    view.webContents.on('destroyed', () => { if (panes[side] !== p || w !== t) return; panes[side] = null; t.contentView.removeChildView(view); fault('[table] died: closed'); if (!p.empty) o.died?.(side); if (p.hello && !p.ended) o.tell('lost', side); if (!p.empty) setTimeout(() => { if (w === t && !panes[side]) { const q = paneOf(side); if (q) { q.empty = false; load(q); if (side === front) q.view?.setVisible(true); } } }, 1000); });
    return p;
  };
  const open = () => {
    const t = w = new BrowserWindow({ show: false, title: now!.title, icon: o.icon, backgroundColor: '#000000', width: 960, height: 540, useContentSize: true, maximizable: false, autoHideMenuBar: true, skipTaskbar: o.hidden, webPreferences: web(0) });
    t.setMenu(null);
    seen = false; stands = '';
    // Three ways, as for the window of the app: `ready-to-show` does not always come in a packaged one. Without the focus: the author is working in the app.
    const first = () => { if (seen || w !== t) return; seen = true; if (!o.hidden) t.showInactive(); put(); };
    t.once('ready-to-show', first); t.webContents.once('did-finish-load', first); setTimeout(first, 4000);
    const moved = () => { if (w !== t || !now || now.full !== null || stands !== 'window' || t.isMinimized() || isFull(t)) return; const r = pixels(t, t.getContentBounds()); if (!near(r, now.place)) { now = { ...now, place: r }; o.on({ kind: 'place', place: r }); } };
    t.on('move', moved); t.on('resize', () => { const [width, height] = t.getContentSize(); panes[1]?.view?.setBounds({ x: 0, y: 0, width: width!, height: height! }); moved(); });
    t.on('page-title-updated', e => e.preventDefault());
    t.on('close', e => {
      e.preventDefault();
      // Over a whole display it has no title bar: a close there is Alt+F4 of somebody who thinks to be in the app, or of a visitor. Escape and the app are the ways out.
      if (now?.full !== null) return;
      // When the whole app is closed, each window hears it, in any order: then the table was not what the author closed.
      setTimeout(() => { if (w === t && !o.closing()) o.on({ kind: 'place', place: null }); }, TOGETHER_MS);
    });
    panes[1] = null;
    const base = wire(0, t.webContents, null);
    // A page can close its window, and Electron does not ask. Then it is one that has died.
    t.on('closed', () => { if (w !== t) return; w = null; const told = panes.flatMap((p, i) => (p && p.hello && !p.ended ? [i as Side] : [])), was = panes.map(p => p !== null && !p.empty); panes[0] = panes[1] = null; fault('[table] died: closed'); if (was[front]) o.died?.(front); for (const s of told) o.tell('lost', s); setTimeout(() => { if (!w && now) { open(); if (was[other(front)]) me.ahead(other(front)); } }, 1000); });
    put();
    if (blank) { away(base); return; }
    if (front) { away(base); const p = paneOf(1)!; p.empty = false; load(p); p.view!.setVisible(true); } else { base.empty = false; load(base); }
  };
  /** The next project is not there yet: what opens now is black. */
  let blank = false;
  ipcMain.on('ix-table:hello', e => { const i = panes.findIndex(p => live(p) && !p.empty && e.sender === p.c); if (w && i >= 0 && e.senderFrame === e.sender.mainFrame) { panes[i]!.hello = true; o.tell('wants', i as Side); } });

  const me: TableDoor = {
    show(s) {
      now = s;
      if (!s) { const t = w; if (!t) return; w = null; blank = false; const had = panes.map(p => p !== null), upper = panes[1]; panes[0] = panes[1] = null; /* The page over the first one goes by itself: Electron does not take it along, and falls over it. */ if (upper?.view) { t.contentView.removeChildView(upper.view); if (!upper.c.isDestroyed()) upper.c.close(); } t.destroy(); for (const side of [0, 1] as const) if (had[side]) o.tell('gone', side); return; }
      if (!w) open(); else put();
    },
    identify() { const c = w && panes[front]?.c; if (c) void c.insertCSS(WHITE).then(k => new Promise(r => setTimeout(r, IDENTIFY)).then(() => { if (!c.isDestroyed()) return c.removeInsertedCSS(k); })).catch(() => { /* It was closed. */ }); },
    front() { if (w && !o.hidden) { if (w.isMinimized()) w.restore(); w.moveTop(); } },
    ready(side) { if (side === front) blank = false; if (!w) return; const p = side === front ? paneOf(side) : panes[side]; if (!live(p)) return; if (p.empty && side === front) { p.empty = false; if (p.view) p.view.setVisible(true); load(p); } else if (p.hello) o.tell('wants', side); },
    empty() { blank = w !== null; for (const p of panes) if (live(p) && !p.empty) away(p); },
    port(side, port) { const p = panes[side]; if (live(p) && p.hello) p.c.postMessage('ix-table:port', null, [port]); else port.close(); },
    dead(side) { const p = panes[side]; if (live(p) && p.hello) { p.ended = true; p.hello = false; p.c.forcefullyCrashRenderer(); } },
    ahead(side) { const p = w && paneOf(side); if (!p) return false; p.empty = false; p.hello = false; load(p); return true; },
    get stands() { const p = panes[front]; return w !== null && live(p) && !p.empty; },
    clear(side) { const p = panes[side]; if (live(p) && !p.empty) away(p); },
    swap(side) {
      blank = false; if (side === front) return;
      const old = panes[front]; front = side;
      if (w) { const p = paneOf(side)!; if (p.empty) { p.empty = false; load(p); } (panes[1]?.view)?.setVisible(side === 1); }
      if (live(old)) away(old);
    },
    async fade(to, ms) { const from = dark, p = panes[front]; dark = 1 - to; if (from === dark) return; if (w && live(p) && !p.empty) { void cover(p, from, dark, ms); await new Promise(r => setTimeout(r, ms)); /* Nothing lies over the picture for hours. */ if (!dark && p.css !== null && live(p)) { const k = p.css; p.css = null; await p.c.removeInsertedCSS(k).catch(() => { /* Another page by now. */ }); } } },
  };
  return me;
}
