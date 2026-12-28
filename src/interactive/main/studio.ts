// The studio: a page that nobody sees, where the nodes that draw make their pictures (plans/artlux-interactive/draw.md §3, code-node.md §3).
// The same page draws the pictures for the outputs: they stand on its canvas where the sheet of ix-engine says, the window is as large as that sheet, and each of its paints goes to the engine as a texture of the graphics card.
// It runs code of the project, so it has a process, a session and a policy of its own, as the table in the room (table.ts), and gets nothing but a port to the visit. It stands only while a project draws something.
import { BrowserWindow, ipcMain } from 'electron';
import type { MessagePortMain, Session } from 'electron';
import type { Painted, Sheet } from '@artlux/ix-engine';
import { STUDIO_PAGE } from './page.ts';
import { unseen } from './unseen.ts';

/** To the visit: a page is there and needs a port; it has died and is loaded again. */
export type StudioNews = 'wants' | 'lost';
export interface Studio { /** The project has nodes that draw, or none any more. Also said by a visit that has just begun: then a page that stands already asks again. */ want(on: boolean): void; port(p: MessagePortMain): void; /** The page of the outputs takes the sheet over this way (browser-output.ts), and no paint of the window. `sent`: the one that draws for other programs, beside it. */ out(p: MessagePortMain, sent?: boolean): void; /** It does not answer: code that never ends. */ dead(): void; /** What the outputs need now; null: nobody but the app looks. */ sheet(s: Sheet | null): void; /** Another project is about to come: the page goes, and nothing of the old one is written any more. The next `want` opens a new one. */ stop(): void }

const MINUTE = 60_000, OFTEN = 3, FPS = 60;

/** Only this app loads it, also again: `location.reload` in the code of a project would begin all of it anew, for ever. (`window.close` cannot be refused here: the page itself takes it away, ix-scene, and a window that is gone all the same comes back.) */
export function stays(w: BrowserWindow): void {
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.on('will-frame-navigate', e => e.preventDefault());
}
/** A page of the project's code in a window of its own: it never leads anywhere else, and opens nothing. Also for the closed test (`tryScene`) and the pictures for the engine. */
export function closed(w: BrowserWindow): void {
  const c = w.webContents;
  w.setMenu(null);
  c.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  c.setWindowOpenHandler(() => ({ action: 'deny' }));
  stays(w);
}

/** One for the piece, and one for the help, whose patches play beside it. */
export function createStudio(o: { preload: string; session: Session; tell: (what: StudioNews) => void; /** Each paint, while there is a sheet. `release` must be called. */ painted?: (p: Painted) => void; /** Its window or its process is gone. */ gone?: () => void; /** Not because we closed it, but also when it was ended for its silence. */ died?: () => void; /** The page stands and knows nothing yet. */ ready?: () => void }): Studio {
  let w: BrowserWindow | null = null, wanted = false, hello = false, ended = false, crashes: number[] = [], sheet: Sheet | null = null;
  /** Without a sheet nothing is painted: the previews travel by another way. */
  const fit = () => { if (!w) return; const c = w.webContents; if (sheet && o.painted) { const [x, y] = w.getContentSize(); if (x !== sheet.width || y !== sheet.height) w.setContentSize(sheet.width, sheet.height); if (!c.isPainting()) c.startPainting(); } else if (c.isPainting()) c.stopPainting(); };
  const load = () => { void w?.loadURL(STUDIO_PAGE).catch(() => { /* did-fail-load says it */ }); };
  const close = () => { const t = w; w = null; hello = ended = false; crashes = []; if (t) { t.destroy(); o.gone?.(); } };
  /** The link knows who stops it (ix-scene), and asks for a new page itself. Counted is only a page that dies alone, perhaps before it has said a word. */
  const died = (why: string) => { if (!ended) { console.error(`[studio] died: ${why}`); crashes = [...crashes.filter(x => Date.now() - x < MINUTE), Date.now()]; } hello = ended = false; o.gone?.(); o.died?.(); };
  const again = (f: () => void) => { setTimeout(f, crashes.length > OFTEN ? 5000 : 50); };
  const open = () => {
    // `useContentSize`, no frame, and a scale of 1 whatever the monitor has: one pixel of the sheet is one of the texture.
    const t = w = new BrowserWindow({ show: false, width: 320, height: 180, useContentSize: true, frame: false, transparent: true, enableLargerThanScreen: true, skipTaskbar: true, focusable: false,
      webPreferences: { preload: o.preload, session: o.session, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, disableDialogs: true, offscreen: { useSharedTexture: true, deviceScaleFactor: 1 } } });
    closed(t);
    // A page can close its window, and Electron does not ask. Then it is one that has died.
    t.on('closed', () => { if (w !== t) return; w = null; const told = hello && !ended; died('closed'); if (told) o.tell('lost'); again(() => { if (!w && wanted) open(); }); });
    const c = t.webContents;
    unseen(c); c.setAudioMuted(true); c.setFrameRate(FPS);
    c.on('paint', e => {
      const x = e.texture, h = x?.textureInfo.handle.ntHandle;
      if (!x) return;
      if (w !== t || !sheet || !h || x.textureInfo.widgetType !== 'frame' || !o.painted) { x.release(); return; }
      const { width, height } = x.textureInfo.codedSize;
      o.painted({ handle: h, width, height, release: () => x.release() });
    });
    c.on('did-fail-load', (_e, code, text, url, main) => { if (main && code !== -3) { console.error(`[studio] ${url}: ${text} (${code})`); setTimeout(() => { if (w === t) load(); }, 1000); } });
    c.on('render-process-gone', (_e, d) => {
      if (w !== t) return;
      // The one that was ended for its silence is known already.
      const told = hello && !ended;
      died(d.reason);
      if (told) o.tell('lost');
      again(() => { if (w === t) load(); });
    });
    fit(); load();
  };
  ipcMain.on('ix-studio:hello', e => { if (w && e.sender === w.webContents && e.senderFrame === e.sender.mainFrame) { hello = true; o.ready?.(); o.tell('wants'); } });
  return {
    want(on) { wanted = on; if (!on) close(); else if (!w) open(); else if (hello) o.tell('wants'); },
    port(p) { if (w && hello) w.webContents.postMessage('ix-studio:port', null, [p]); else p.close(); },
    out(p, sent) { if (w && hello) w.webContents.postMessage(sent ? 'ix-studio:sent' : 'ix-studio:out', null, [p]); else p.close(); },
    dead() { if (w && hello) { ended = true; hello = false; w.webContents.forcefullyCrashRenderer(); } },
    sheet(s) { sheet = s; fit(); },
    stop() { wanted = false; close(); },
  };
}
