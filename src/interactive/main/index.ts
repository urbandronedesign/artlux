// ArtLux Interactive: one process for the files, the window and the room.
// The visit is computed in the window (renderer/visit.ts), which hands each image over; the engine that plays it is watched here (outputs.ts), and lives longer than the window.
// The table in the room is a second window of this process (table.ts); its touches go to renderer/visit.ts.
import { APP_NAME } from './identity.ts';
import { mkdirSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, nativeTheme, screen, session, webContents } from 'electron';
import type { Project, RoomFrame } from '@artlux/ix-contracts';
import { readCalibration } from '@artlux/ix-map/calibration';
import { ENDS } from '../preload/bridge.ts';
import type { Boot, Brought, Command, FileKind, Kept, OutputAct, SaveRequest } from '../preload/bridge.ts';
import { createClaude } from './claude.ts';
import { deskOf, endOld, engineFor, monitors } from './desk.ts';
import icon from './icon.ico?asset';
import { hasProject, why } from './files.ts';
import { find, openDropped, openRecovery, openState, openWidgets } from './keep.ts';
import { setMenu } from './menu.ts';
import type { Can } from './menu.ts';
import { createOutputs } from './outputs.ts';
import { createAssets } from './assets.ts';
import { bringIn } from './bring.ts';
import { announce, devUrl, forgetScenes, shut, PAGE, serve, TABLE_PAGE, tableSession } from './page.ts';
import { createProjects } from './projects.ts';
import { createTable } from './table.ts';
import type { TableDoor } from './table.ts';

/** For the tests: the whole app runs, and nothing ever appears on the screen of whoever is working there. */
const HIDDEN = process.env.ARTLUX_IX_HIDDEN === '1';
/** After this many crashes of the window in a row, the project itself may be the reason: then the author is asked first. */
const CRASHES = 3, IN_A_ROW_MS = 60_000;

async function folderIn(argv: string[], cwd: string): Promise<string | null> {
  // Not packaged, the first one is this program.
  const all = argv.slice(1).filter(a => a && !a.startsWith('-')).slice(app.isPackaged ? 0 : 1).map(a => resolve(cwd, a).replace(/[\\/]project\.json$/i, ''));
  for (const dir of all) if (await hasProject(dir)) return dir;
  // Not a project: opening it says why.
  return all[0] ?? null;
}

async function start(): Promise<void> {
  await app.whenReady();
  const assets = createAssets(join(__dirname, '../help'), (n, files) => win?.webContents.send('ix:assets', { session: n, files }));
  serve(join(__dirname, '..'), assets.at); shut();
  nativeTheme.themeSource = 'dark';
  session.defaultSession.setPermissionRequestHandler((_w, _p, answer) => answer(false));
  const userData = app.getPath('userData'), keeper = await openState(userData), widgets = await openWidgets(userData), recovery = openRecovery(userData, w => { trouble = w; win?.webContents.send('ix:trouble', w); });
  let win: BrowserWindow | null = null, desk: number | null = null, can: Can = { save: false, undo: false, redo: false }, boots = 0, answers = false, leaving = false, asked = false, crashes: number[] = [], unanswered = false, trouble: string | null = null;
  let toOpen = await folderIn(process.argv, process.cwd()), waiting: ReturnType<typeof setTimeout> | undefined;

  const tests = join(app.getPath('temp'), `artlux-interactive-${process.pid}`);
  let testPictures = 0;
  process.once('exit', () => rmSync(tests, { recursive: true, force: true }));
  /** A file that is being copied into the project. */
  let bringing: { stop: AbortController; root: string; over: Promise<unknown> } | null = null;
  let table: TableDoor | null = null, closedAt = -Infinity;
  /** Somebody closes the app, or Windows ends: also when the question comes and is answered with *Cancel*, so it does not last. */
  const closing = () => leaving || performance.now() - closedAt < 1000, closes = () => { closedAt = performance.now(); };
  const outputs = createOutputs({ table: on => (table = createTable({ hidden: HIDDEN, preload: join(__dirname, '../preload/table.js'), icon, session: tableSession(), key: c => send(c === 'undo' || c === 'redo' ? { step: c } : c), closing, on, tell: what => win?.webContents.send('ix:table-page', what), escape: () => { if (outputs.covered()) uncover(); } })), closing, monitors: () => monitors(win), engine: engineFor(HIDDEN, join(userData, 'engine.json')), nowhere: join(userData, 'no project'), kept: p => find(keeper.state.rooms, p), keep: (p, places) => keeper.room(p, places),
    lines: { kept: p => find(keeper.state.lines, p), keep: (p, l) => keeper.lines(p, l), ready: l => { const r = readCalibration(l.file); return r.ok ? r.ready(l.region, join(userData, 'calibration')) : r.reason; } },
    test: png => { mkdirSync(tests, { recursive: true }); const f = join(tests, `${++testPictures}.png`); writeFileSync(f, png); return f; },
    tell: now => { win?.webContents.send('ix:outputs', now); wayOut(); },
    way: () => { if (HIDDEN || globalShortcut.isRegistered('Escape')) return true; const ok = escape(); if (ok) globalShortcut.unregister('Escape'); return ok; } });
  // The clipboard belongs to whoever works on this PC, not to a test.
  const claude = createClaude({ file: join(userData, 'claude.json'), worker: join(__dirname, 'simulate.js'), copy: t => { if (!HIDDEN) clipboard.writeText(t); }, ask: q => win?.webContents.send('ix:claude-ask', q), tell: now => win?.webContents.send('ix:claude', now) });
  const projects = createProjects(keeper, recovery, openDropped(userData), { opened(n, path, again) { bringing?.stop.abort(); if (!again) void forgetScenes(); assets.opened(n, path); outputs.opened(n, path, again); }, moved(path) { if (bringing && bringing.root !== path) bringing.stop.abort(); assets.moved(path); outputs.moved(path); } });
  const uncover = () => { outputs.uncover(); reveal(); }, escape = () => globalShortcut.register('Escape', uncover);
  /** A screen on the monitor of this window hides it. The engine takes no keys, so while that lasts Escape is asked of Windows. */
  const wayOut = () => { const on = !HIDDEN && !leaving && outputs.covered(); if (on === globalShortcut.isRegistered('Escape')) return; if (on) { if (!escape()) uncover(); } else globalShortcut.unregister('Escape'); };

  const send = (c: Command) => { win?.webContents.send('ix:command', c); };
  const menu = () => setMenu({ ...can, back: projects.canBringBack() }, keeper.state.recent, send, () => { keeper.forget(null); menu(); });
  const reveal = () => { if (HIDDEN || !win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); if (!win.isVisible()) win.show(); win.focus(); };

  /** Windows gives a second or two: the window tells what it has not told yet. */
  let told: (() => void) | null = null;
  const last = async () => { send('last'); await Promise.race([new Promise<void>(r => { told = r; }), new Promise(r => setTimeout(r, 400))]); await leave(true); };
  /** How long each step of the end takes: written when it is slow, and always in a test. */
  let began = 0;
  const steps: string[] = [], mark = (what: string) => { const ms = Date.now() - began; steps.push(`${what} ${ms}`); if (HIDDEN) writeSync(2, `[end] ${what} ${ms}\n`); else if (what === 'quit' && ms > 2000) console.error(`[end] slow: ${steps.join(', ')}`); };
  /** The end. `keep`: something may be unsaved, so the next start must find it. */
  const leave = async (keep: boolean) => {
    if (leaving) return;
    leaving = true;
    began = Date.now();
    app.once('will-quit', () => mark('will-quit')); app.once('quit', () => mark('quit')); process.once('exit', () => mark('exit'));
    clearTimeout(waiting);
    claude.stop(); assets.stop(); bringing?.stop.abort();
    noteWindow();
    // The state of the window is worth a second at most. The lamps go dark first, so the engine may take three.
    const done = <T>(what: string, p: Promise<T>) => p.then(() => mark(what));
    await Promise.all([done('room', outputs.stop()), done('state', Promise.race([Promise.all([keeper.flush(), bringing?.over]), new Promise(r => setTimeout(r, 1000))])), done('recovery', keep ? recovery.settle() : recovery.clear())]);
    win?.destroy(); mark('window');
    app.quit();
  };
  const noteWindow = () => { if (win && !win.isDestroyed()) keeper.state.window = { ...win.getNormalBounds(), maximized: win.isMaximized() }; };

  /** The place of last time, if a screen is still there. */
  const place = (w: Electron.Rectangle | null, width: number, height: number): Partial<Electron.Rectangle> => {
    const seen = w && screen.getAllDisplays().some(({ workArea: a }) => Math.min(a.x + a.width, w.x + w.width) - Math.max(a.x, w.x) > 120 && w.y >= a.y - 10 && w.y < a.y + a.height - 60);
    return seen ? { x: w.x, y: w.y, width: w.width, height: w.height } : { width, height };
  };
  const open = () => {
    const w = win = new BrowserWindow({
      ...place(keeper.state.window, 1440, 900), minWidth: 960, minHeight: 600, show: false, title: APP_NAME, icon, backgroundColor: '#0d0d0d', skipTaskbar: HIDDEN,
      // The visit runs in this window: its clock must go on behind another one, and when it is minimised (renderer/visit.ts).
      webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false,
        // A window that is never shown draws no image, and the visit goes with the images: for the tests they are drawn beside the screen.
        offscreen: HIDDEN },
    });
    if (keeper.state.window?.maximized && !HIDDEN) w.maximize();
    // Three ways, because `ready-to-show` does not always come in a packaged app (CLAUDE.md). Once shown, `did-finish-load` after a crash must not steal the focus.
    let shown = false;
    const first = () => { if (!shown) { shown = true; reveal(); } };
    w.once('ready-to-show', first); w.webContents.once('did-finish-load', first); setTimeout(first, 4000);
    const moved = () => { noteWindow(); keeper.later(); const now = deskOf(w); if (now !== desk) { desk = now; outputs.monitors(); } };
    desk = deskOf(w); outputs.monitors();
    w.on('resize', moved); w.on('move', moved);
    // It may still have the focus, although one does not see it.
    w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape' && outputs.covered()) { e.preventDefault(); uncover(); } });
    // Nothing leads out of this page.
    w.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', e => e.preventDefault());
    // A scene of the project must not turn its frame into something else either.
    w.webContents.on('will-frame-navigate', e => { if (!e.isMainFrame && e.url !== TABLE_PAGE) e.preventDefault(); });
    w.webContents.on('did-fail-load', (_e, code, text, url, main) => { if (main && code !== -3) { console.error(`[window] ${url}: ${text} (${code})`); if (!HIDDEN) dialog.showErrorBox(APP_NAME, `The window cannot be loaded: ${text}`); } });
    w.webContents.on('render-process-gone', (_e, d) => {
      if (leaving) return;
      console.error(`[window] died: ${d.reason}`);
      answers = false;
      crashes = [...crashes.filter(t => Date.now() - t < IN_A_ROW_MS), Date.now()];
      load(w);
    });
    w.on('close', e => {
      closes();
      if (leaving) return;
      e.preventDefault();
      // Nobody is there to be asked: not yet, or not again after a crash.
      if (!answers) { void leave(true); return; }
      send('close');
      // A page that hangs can never answer, and the author must still get out.
      waiting ??= setTimeout(async () => {
        waiting = undefined;
        if (asked || leaving) return;
        asked = true;
        const r = HIDDEN ? { response: 0 } : await dialog.showMessageBox(w, { type: 'warning', message: `${APP_NAME} does not answer.`, detail: 'What was not saved is kept, and offered at the next start.', buttons: ['Close it', 'Wait'], defaultId: 1, cancelId: 1 });
        asked = false;
        if (r.response === 0) void leave(true);
      }, 3000);
    });
    // Windows ends the session: there is no time for a question, so the recovery files stay.
    w.on('query-session-end', () => { closes(); send('last'); });
    w.on('session-end', () => { void last(); });
    load(w);
  };
  const load = (w: BrowserWindow) => { const dev = devUrl(); void w.loadURL(dev ?? PAGE).catch(() => { /* did-fail-load says it */ }); };

  // Only our own page may ask: whatever else gets into this window has no hands.
  const ours = (e: { senderFrame: Electron.WebFrameMain | null }) => { const u = e.senderFrame?.url ?? '', dev = devUrl(); return u.startsWith('app://interactive/') || (!!dev && u.startsWith(dev)); };
  const answer = <A extends unknown[], R>(name: string, f: (...a: A) => R) => ipcMain.handle(`ix:${name}`, (e, ...a) => { if (!ours(e)) throw new Error('not allowed'); return f(...a as A); });
  const hear = <A extends unknown[]>(name: string, f: (...a: A) => void) => ipcMain.on(`ix:${name}`, (e, ...a) => { if (ours(e) && !leaving) f(...a as A); });
  answer('boot', async (): Promise<Boot> => {
    const again = boots++ > 0, open = toOpen;
    bringing?.stop.abort();
    answers = true;
    toOpen = null;
    const lost = await projects.lost(again && !unanswered && crashes.filter(t => Date.now() - t < IN_A_ROW_MS).length < CRASHES);
    unanswered = lost !== null;
    // The window that died had a project with nothing to recover: this one begins at the start page, and nobody could switch the room off there.
    if (again && !lost) outputs.opened(-1, null, false);
    if (trouble !== null) win?.webContents.send('ix:trouble', trouble);
    outputs.hello();
    return { recent: keeper.state.recent, lost, open, lessons: keeper.state.lessons };
  });
  answer('recover', async (auto: boolean) => { const r = await projects.recover(auto); if (r.ok) { unanswered = false; menu(); } return r; });
  answer('discard', async () => { unanswered = false; outputs.opened(-1, null, false); await projects.discard(); await recovery.clear(); });
  answer('drop', (n: number, p: Project) => projects.drop(n, p));
  answer('back', (n: number) => projects.bringBack(n));
  answer('start', async (what: 'new' | 'example') => { const r = await projects.start(what); menu(); return r; });
  answer('open', async (path: string | null) => {
    if (path === null) {
      const r = await dialog.showOpenDialog(win!, { title: 'Open a project: choose its folder', properties: ['openDirectory'] });
      if (r.canceled || !r.filePaths[0]) return { ok: false, reason: '' };
      path = r.filePaths[0];
    }
    const r = await projects.open(path);
    menu();
    return r;
  });
  answer('save', async (q: SaveRequest) => {
    let to: string | null = null;
    if (!q.without && await projects.gone()) return { ok: false, reason: '', gone: true };
    if (q.as) {
      const r = await dialog.showSaveDialog(win!, { title: 'Save the project: a new folder with this name', buttonLabel: 'Save', defaultPath: join(app.getPath('documents'), q.project.name) });
      if (r.canceled || !r.filePath) return { ok: false, reason: '' };
      to = r.filePath;
    }
    const r = await projects.save(q, to);
    menu();
    return r;
  });
  answer('forget', (path: string) => { keeper.forget(path); menu(); return keeper.state.recent; });
  hear('keep', (k: Kept) => { projects.keep(k); if (k.project !== undefined && k.visit !== undefined) told?.(); });
  hear('view', (n: number, v: unknown) => projects.view(n, v));
  hear('lessons', (done: unknown) => keeper.lessons(done));
  answer('asset', async (what: 'read' | 'list' | 'look' | 'files', n: number, name: string) => { try { return { ok: true, is: what === 'look' ? await assets.look(n, name) : what === 'list' ? await assets.list(n, name) : what === 'files' ? await assets.files(n) : await assets.read(n, name) }; } catch (e) { return { ok: false, reason: e instanceof Error && !('code' in e) ? e.message : why(e) }; } });
  answer('bring', async (n: number, kind: FileKind): Promise<Brought> => {
    const root = assets.root(n), no = (reason: string): Brought => ({ ok: false, reason });
    if (!Object.hasOwn(ENDS, kind)) return no('');
    if (root === null) return no('This project has no folder yet. Save it first: the file is copied into its folder.');
    if (bringing) return no('Another file is being chosen or copied. One after the other.');
    const stop = new AbortController(), copy = async (): Promise<Brought> => {
      const f = await dialog.showOpenDialog(win!, { title: { film: 'A film for this project', image: 'An image for this project', scene: 'A 3D scene: choose its scene.json' }[kind], buttonLabel: 'Copy into the project', filters: [{ name: { film: 'Films', image: 'Images', scene: 'scene.json' }[kind], extensions: [...ENDS[kind]] }], properties: ['openFile'] }), from = f.filePaths[0];
      if (f.canceled || !from || stop.signal.aborted) return no('');
      const r = await bringIn({ root, from, kind, signal: stop.signal, progress: (done, total) => win?.webContents.send('ix:bringing', { done, total }) }), now = assets.root(n);
      // *Save As* in the middle of it: what was copied last is only in the folder of before.
      return now !== null && now !== root ? no('The project has another folder now. Choose the file again.') : r;
    }, over = copy();
    bringing = { stop, root, over };
    try { return await over; } finally { bringing = null; }
  });
  hear('stop-bring', () => bringing?.stop.abort());
  answer('widgets', widgets);
  answer('calibrate', async (n: number, id: string, want: 'choose' | 'remove') => {
    if (want === 'remove') { outputs.line(n, id, null); return { ok: true }; }
    const f = await dialog.showOpenDialog(win!, { title: 'The calibration file of this projector', filters: [{ name: 'Calibration', extensions: ['mpcdi'] }], properties: ['openFile'] }), file = f.filePaths[0];
    if (f.canceled || !file) return { ok: false, reason: '' };
    const r = readCalibration(file);
    if (!r.ok) return r;
    let region = r.regions[0]!.id;
    if (r.regions.length > 1) {
      const all = r.regions.slice(0, 12), c = await dialog.showMessageBox(win!, { type: 'question', message: 'Which projector of this file is it?', buttons: [...all.map(x => `${x.id} (${x.width} × ${x.height})`), 'Cancel'], cancelId: all.length, noLink: true });
      if (c.response >= all.length) return { ok: false, reason: '' };
      region = all[c.response]!.id;
    }
    const ready = r.ready(region, join(userData, 'calibration'));
    if (typeof ready === 'string') return { ok: false, reason: ready };
    return outputs.line(n, id, { file, region }) ? { ok: true } : { ok: false, reason: '' };
  });
  answer('end-table', async () => {
    const all = webContents.getAllWebContents(), pages = new Set(all.map(c => c.mainFrame.osProcessId)), hung = new Set(all.flatMap(c => c.mainFrame.framesInSubtree).filter(f => f.origin === 'app://table').map(f => f.osProcessId));
    for (const pid of hung) if (pid > 0 && pid !== process.pid && !pages.has(pid)) try { process.kill(pid); } catch { /* It went by itself. */ }
    // Chromium must have seen it, or the next frame gets the same one.
    await new Promise(r => setTimeout(r, 150));
  });
  answer('claude', claude.act); hear('claude-said', claude.heard);
  hear('room', (n: number, r: Project['room']) => outputs.room(n, r));
  hear('frame', (n: number, f: RoomFrame) => outputs.frame(n, f));
  hear('output', (n: number, a: OutputAct) => outputs.act(n, a));
  hear('table', (n: number, t: unknown) => projects.table(n, t));
  hear('table-ready', () => table?.ready()); hear('table-dead', () => table?.dead());
  ipcMain.on('ix:table-port', e => { const [p] = e.ports; if (p) { if (ours(e) && !leaving && table) table.port(p); else p.close(); } });
  hear('menu', (c: Can) => { can = c; menu(); });
  hear('heard', () => { clearTimeout(waiting); waiting = undefined; });
  hear('leave', () => { void leave(unanswered); });

  app.on('second-instance', async (_e, argv, cwd) => {
    const dir = await folderIn(argv, cwd);
    if (dir !== null) { if (boots) send({ open: dir }); else toOpen = dir; }
    reveal();
  });
  screen.on('display-added', outputs.monitors); screen.on('display-removed', outputs.monitors); screen.on('display-metrics-changed', outputs.monitors);
  app.on('window-all-closed', () => app.quit());
  // *Quit* closes every window by itself, the table too. Only the one of the app is asked: it may say no.
  app.on('before-quit', e => { if (leaving || !win || win.isDestroyed()) return; e.preventDefault(); win.close(); });
  menu();
  await endOld(join(userData, 'engine.json'));
  open();
}

// One at a time: two would write the same recovery files. The second gives its project to the first, and ends.
announce();
if (app.requestSingleInstanceLock()) start().catch(e => { console.error(e); if (!HIDDEN) dialog.showErrorBox(APP_NAME, String(e)); app.exit(1); });
else app.quit();
