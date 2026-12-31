// ArtLux Interactive: one process for the files, the window and the room.
// The visit is computed in the window (renderer/visit.ts), which hands each image over; the engine that plays it is watched here (outputs.ts), and lives longer than the window.
// The table in the room is a second window of this process (table.ts); its touches go to renderer/visit.ts.
import { APP_NAME } from './identity.ts';
import { cardShare } from './card.ts';
import { mkdirSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, nativeTheme, powerMonitor, safeStorage, screen, session, shell, systemPreferences, utilityProcess, webContents } from 'electron';
import { isReference } from '@artlux/ix-contracts';
import { weighFiles } from '@artlux/ix-files';
import type { Done, Line, Project, RoomFrame, SavedMapping, Weight } from '@artlux/ix-contracts';
import { readCalibration } from '@artlux/ix-map/calibration';
import { ENDS, HELP_FILES, STUDIOS, TRY_FILES } from '../preload/bridge.ts';
import { SHOW_FILES } from '../preload/stage.ts';
import type { ShowAct, Side, StageSaid } from '../preload/stage.ts';
import { FROMS } from '../preload/feeds.ts';
import type { From } from '../preload/feeds.ts';
import type { Boot, Brought, Command, FileKind, Kept, OutputAct, SaveRequest, Who } from '../preload/bridge.ts';
import { createAssistant } from './assistant.ts';
import { createChat } from './chat.ts';
import { createDevices } from './devices.ts';
import { createPdSound } from './pd-sound.ts';
import { soundOf } from './sound-facts.ts';
import { filmSounds, soundIn } from './film-sound.ts';
import { createGiven } from './given.ts';
import { bringReferences, listReferences, readReference, removeReferences } from './references.ts';
import type { ChatAct } from '../preload/chat.ts';
import type { Way } from '../preload/given.ts';
import type { TalkAct, TalkTell } from '../preload/talk.ts';
import type { HearsAsk, HearsPlace, TakeAct } from '../preload/hears.ts';
import { createTold } from '../preload/chat-told.ts';
import { findModels, listenFarms, askFarm } from './models-near.ts';
import { createCheck } from '@artlux/ix-chat';
import { apart } from '@artlux/ix-mcp';
import { BROWSER_OUTPUT, createBrowserOutput } from './browser-output.ts';
import { deskOf, endOld, engineFor, monitors, senderEngine } from './desk.ts';
import ico from './icon.ico?asset';
import png from '../../../build/icon-interactive.png?asset';
import { factsOf, tableOf } from './facts.ts';
import { askBrowser, bringPcFont } from './fonts.ts';
import { createFeeds } from './feeds.ts';
import { createSensorDoor } from './hears.ts';
import { createTakes } from './takes.ts';
import { openProject } from '@artlux/ix-project';
import { usesOf } from '@artlux/ix-content/uses';
import { hasProject, readFolder, why } from './files.ts';
import { find, openDrafts, openDropped, openRecovery, openState, openWidgets, SENSOR_PORT, sensorPlace } from './keep.ts';
import { createLamps, serialPorts } from './lights.ts';
import { createOwnLamps, showFolders } from './own-lamps.ts';
import { createLibraries } from './libraries.ts';
import { setMenu } from './menu.ts';
import type { Can } from './menu.ts';
import { MAC, throughX11, WIN } from './os.ts';
import { createOutputs } from './outputs.ts';
import { createTalk } from './talk.ts';
import { adapters } from '@artlux/ix-remote';
import { createTouch } from './touch.ts';
import { createAssets } from './assets.ts';
import { bringIn, CHOOSE } from './bring.ts';
import { bringLine, lineAt, oldLines } from './lines.ts';
import { mappingIn, mappingOut, SAVED_END } from './saved.ts';
import { bringAll, bringLight, keepPicture, keptPicture, kindOf, listContent, makeFolder, move, pathOf, remove, replace, tidyPictures } from './content.ts';
import { announce, devUrl, forgetScenes, outputSession, showFiles, shut, PAGE, serve, studioSession, TABLE_PAGE, tableSession } from './page.ts';
import { createProjects } from './projects.ts';
import { createShow } from './show.ts';
import type { Show } from './show.ts';
import { createStage, WHOSE } from './stage.ts';
import { createStudio } from './studio.ts';
import { createLook, createTry } from '@artlux/ix-scene/try';
import type { Studio } from './studio.ts';
import { createTable } from './table.ts';
import { watchKeys } from './keys.ts';
import { unseen } from './unseen.ts';
import type { TableDoor } from './table.ts';
import { createWake } from './wake.ts';
import type { Wake } from './wake.ts';

const NO_FOLDER = 'This project has no folder yet. Save it first: the file is copied into its folder.';
/** Linux cannot read an .ico. A Mac takes the one of the app itself. */
const icon = WIN ? ico : png;
/** For the tests: the whole app runs, and nothing ever appears on the screen of whoever is working there. */
const HIDDEN = process.env.ARTLUX_IX_HIDDEN === '1';
/** With this a second start of the app asks the first one whether it lives: it makes an empty file of that name. */
const SEEN = /^seen \d+$/, mine = { seen: `seen ${process.pid}` };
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
  // Electron would open a box, and everything stands still behind it: also the room, with nobody there to press OK. What it says is in the log, and the app goes on, as after that button.
  process.on('uncaughtException', e => console.error('[main]', e));
  // Nobody hears a test, whatever else goes wrong.
  if (HIDDEN) app.commandLine.appendSwitch('mute-audio');
  await app.whenReady();
  // Before the first window: each one is heard from its beginning.
  const toWindow = () => (win && !win.isDestroyed() ? win.webContents : null);
  watchKeys({ app: toWindow, give: m => toWindow()?.send('ix:key', m), hidden: HIDDEN });
  const helpRoot = join(__dirname, '../help'), assets = createAssets(helpRoot, (n, files, folders) => { outputs.files(n, [...files, ...folders]); win?.webContents.send('ix:assets', { session: n, files, folders }); }, (n, file) => given.real(n, file)), given = createGiven({ root: n => assets.root(n) });
  serve(join(__dirname, '..'), assets.at, key => libraries.picture(key), project => show?.picture(project) ?? Promise.resolve(null));
  nativeTheme.themeSource = 'dark';
  // `shut` has closed the door for the page of the table; this one opens it to cameras and microphones, and only while a node needs them.
  const ourPage = (u: string) => { const dev = devUrl(); return u.startsWith('app://interactive/') || (!!dev && u.startsWith(dev)); };
  const devices = createDevices({ session: session.defaultSession, ours: ourPage, fake: app.commandLine.hasSwitch('use-fake-device-for-media-stream'), hidden: HIDDEN, mac: MAC ? systemPreferences : null });
  shut(devices.check);
  const userData = app.getPath('userData'), keeper = await openState(userData), widgets = await openWidgets(userData), drafts = await openDrafts(userData), recovery = openRecovery(userData, w => { trouble = w; win?.webContents.send('ix:trouble', w); });
  let wake: Wake | null = null, win: BrowserWindow | null = null, desk: number | null = null, can: Can = { save: false, undo: false, redo: false }, boots = 0, answers = false, leaving = false, asked = false, crashes: number[] = [], unanswered = false, trouble: string | null = null;
  let toOpen = await folderIn(process.argv, process.cwd()), waiting: ReturnType<typeof setTimeout> | undefined;

  const tests = join(app.getPath('temp'), `artlux-interactive-${process.pid}`);
  let testPictures = 0;
  process.once('exit', () => rmSync(tests, { recursive: true, force: true }));
  /** A file that is being copied into the project. */
  let bringing: { stop: AbortController; root: string; over: Promise<unknown> } | null = null;
  let table: TableDoor | null = null, closedAt = -Infinity;
  /** Somebody closes the app, or Windows ends: also when the question comes and is answered with *Cancel*, so it does not last. */
  const closing = () => leaving || performance.now() - closedAt < 1000, closes = () => { closedAt = performance.now(); };
  let studios: Record<Who, Studio> | null = null, /** Whose pictures the outputs show. */ air: Who = 'piece', show: Show | null = null, /** What the author has open, also while a show has the room. */ open_: { n: number; path: string | null; name: string } = { n: -1, name: '', path: null };
  /** In a test NDI is a file that says it is one. */
  const fake = HIDDEN ? { ndi: process.env.ARTLUX_IX_FAKE_NDI || null } : null;
  /** The outputs take the live pictures as large as they come; the previews do not. So each has its own. */
  const large = BROWSER_OUTPUT ? createFeeds(fake, 4096) : null;
  const browser = large && createBrowserOutput({ hidden: HIDDEN, preload: join(__dirname, '../preload/output.js'), icon, session: outputSession(), files: showFiles, feeds: large, painted: p => outputs.painted(p), unpainted: () => outputs.unpainted(), closing });
  /** What goes to other programs is drawn by a page of its own on every system: the engine of the screens draws only what is in a window. */
  const forSend = createFeeds(fake, 4096, s => outputs.sent(s)), sender = createBrowserOutput({ hidden: HIDDEN, preload: join(__dirname, '../preload/output.js'), icon, session: outputSession(1), lamps: false, files: all => showFiles(all, 1), feeds: forSend, painted: p => outputs.paintedOut(p), unpainted: () => outputs.unpaintedOut(), closing });
  const SOUND_EXE = WIN ? 'artlux-sound.exe' : 'artlux-sound', patches = createPdSound({ places: app.isPackaged ? [join(process.resourcesPath, SOUND_EXE)] : [join(__dirname, '../../../native/pd-sound', SOUND_EXE)], silent: HIDDEN, tell: w => { win?.webContents.send('ix:patches-wrong', w); } });
  const outputs = createOutputs({ send: { engine: senderEngine(sender), end: () => forSend.unsend(), no: { ...(HIDDEN && !fake?.ndi ? { ndi: 'A test sends nothing to the network' } : !WIN && !MAC && !HIDDEN ? { ndi: 'NDI does not work on Linux yet' } : {}), ...!WIN && { spout: 'Spout exists only on Windows' } } }, ndi: HIDDEN ? 'A test sends nothing to the network' : BROWSER_OUTPUT ? 'Only the app on Windows can send NDI for now' : null, table: on => (table = createTable({ hidden: HIDDEN, preload: join(__dirname, '../preload/table.js'), icon, session: tableSession, key: c => send(c === 'undo' || c === 'redo' ? { step: c } : c), closing, on, tell: (what, side) => win?.webContents.send('ix:table-page', { side, what }), died: side => stage.died(side), escape: () => { if (outputs.covered()) uncover(); } })), closing, monitors: () => monitors(win), engine: engineFor(HIDDEN, join(userData, 'engine.json'), browser), nowhere: join(userData, 'no project'), kept: p => find(keeper.state.rooms, p), keep: (p, places) => keeper.room(p, places), ports: { of: () => keeper.state.boxes, set: (box, port) => keeper.box(box, port) },
    lines: { old: p => oldLines(keeper.state.lines, p), keep: (p, l) => keeper.lines(p, l), ready: (l, root) => { let file: string; try { file = root === null ? l.file : lineAt(root, l.file); } catch (e) { return e instanceof Error && !('code' in e) ? e.message : why(e); } const r = readCalibration(file); return r.ok ? r.ready(l.region, join(userData, 'calibration')) : r.reason; } },
    test: png => { mkdirSync(tests, { recursive: true }); const f = join(tests, `${++testPictures}.png`); writeFileSync(f, png); return f; },
    // A moment later: the engine may still be reading it.
    untest: f => { setTimeout(() => rmSync(f, { force: true }), 5000).unref(); },
    tell: now => { win?.webContents.send('ix:outputs', now); talk.changed(); wayOut(); }, hush: (to, ms) => { win?.webContents.send('ix:hush', { to, ms }); patches.hush(to, ms); }, touch: createTouch, fingers: (n, f) => { win?.webContents.send('ix:fingers', { session: n, ...f }); },
    sheet: sheet => { studios?.[air].sheet(sheet); win?.webContents.send('ix:studio-sheet', { who: air, sheet }); },
    way: () => { if (HIDDEN || globalShortcut.isRegistered('Escape')) return true; const ok = escape(); if (ok) globalShortcut.unregister('Escape'); return ok; } });
  const toBrowser = () => { browser?.studio(p => { if (studios) studios[air].out(p); else p.close(); }); sender.studio(p => { if (studios) studios[air].out(p, true); else p.close(); }); };
  /** Boards and programs in the room. In a test nothing is ever opened to the network. */
  const talk = createTalk({ live: () => outputs.live, allowed: p => find(keeper.state.nets, p), allow: (p, grant) => keeper.nets(p, grant), give: b => win?.webContents.send('ix:talk', b), tell: (session, now) => win?.webContents.send('ix:devices-now', { session, now }), log: t => console.error(`[devices] ${t}`), mine: () => adapters().map(a => a.address), ...(HIDDEN && { wide: '127.0.0.1' }) });
  studios = Object.fromEntries(STUDIOS.map(who => [who, createStudio({ preload: join(__dirname, '../preload/studio.js'), session: studioSession(who === 'next' ? 1 : 0), tell: what => { win?.webContents.send('ix:studio-page', { who, what }); if (who === air && what === 'wants') win?.webContents.send('ix:studio-sheet', { who, sheet: outputs.sheet }); },
    // Only the piece reaches the room, or that project of a show which plays.
    ...(who !== 'help' && { died: () => stage.died(who === 'next' ? 1 : 0), gone: () => { if (who === air) outputs.unpainted(); }, ready: () => { if (who === air) toBrowser(); }, ...(!browser && { painted: (p: Parameters<typeof outputs.painted>[0]) => { if (who === air) outputs.painted(p); else p.release(); } }) }) })])) as Record<Who, Studio>;
  /** Live pictures for the previews. */
  const feeds = createFeeds(fake);
  /** The devices of the room that has the room now: whose ports the sensor must not take. */
  let devicesNow: Project['room']['devices'];
  /** Of a project that was never saved. */
  const unsaved = new Map<number, HearsPlace>();
  /** The door for sensors. Closed until a visit with people asks for it, or the page *Sensor* is seen. */
  const takes = createTakes({ root: n => assets.root(n), current: () => open_.n, shows: () => stage.plays, ear: () => hears,
    // The recycle bin belongs to whoever works on this PC, not to a test.
    trash: p => trash(p),
    async choose() { const r = await dialog.showOpenDialog(win!, { title: 'A take of the sensor, from this app or from ArtLux Show', buttonLabel: 'Copy into the project', filters: [{ name: 'Takes', extensions: ['lblob'] }], properties: ['openFile'] }); return r.canceled ? null : r.filePaths[0] ?? null; } });
  const hears = createSensorDoor({ takes, start: arg => utilityProcess.fork(join(__dirname, 'hears.js'), [arg], { serviceName: 'ArtLux Interactive sensors', stdio: 'inherit' }),
    placeOf: n => {
      const path = n === open_.n ? open_.path : assets.root(n);
      // A project without a folder yet: what was chosen for it stays while the app runs, and is kept when it has one.
      const loose = unsaved.get(n);
      if (loose && path !== null) { if (!keeper.sensorChosen(path)) keeper.sensor(path, loose); unsaved.delete(n); }
      const chosen = keeper.sensorChosen(path) || (path === null && !!loose), p = path === null && loose ? loose : keeper.sensorAt(path);
      // In a test nothing is ever opened to the network, and no port that another program may use: a free one, or the one that the walk gives.
      if (!HIDDEN) return { place: p, chosen };
      const given = Number(process.env.ARTLUX_IX_SENSOR);
      return { place: { ...p, card: null, port: chosen && p.port !== SENSOR_PORT ? p.port : Number.isInteger(given) && given > 0 && given < 65536 ? given : 0 }, chosen };
    },
    setPlace: (n, place) => { const path = n === open_.n ? open_.path : assets.root(n); if (path === null) unsaved.set(n, sensorPlace(place)); else keeper.sensor(path, place); },
    cardList: () => Object.entries(networkInterfaces()).flatMap(([name, l]) => { const a = l?.find(x => x.family === 'IPv4' && !x.internal); return a ? [{ name, address: a.address }] : []; }),
    devices: () => Object.values(devicesNow ?? {}).flatMap(d => (d.kind === 'osc' && d.listen !== undefined ? [{ port: d.listen, name: d.name }] : [])),
    give: m => win?.webContents.send('ix:hears', m), log: t => console.error(`[sensors] ${t}`) });
  // The clipboard belongs to whoever works on this PC, not to a test.
  /** Code that an assistant has written, before anybody accepts it: it runs in a page of its own and is thrown away. */
  const tries = createTry({ electron: { BrowserWindow, session }, page: join(__dirname, '../try'), read: file => assets.read(assets.session, file) });
  /** The same for a whole piece that is only proposed: it is played there, and pictures are taken. */
  /** A sketch is given to this page alone, which keeps it from the code of the piece. */
  const sketch = (file: string) => readReference(assets.root(assets.session), file);
  const looks = createLook({ electron: { BrowserWindow, session }, page: join(__dirname, '../look'), read: file => (isReference(file) ? sketch(file) : assets.read(assets.session, file)) });
  /** For the programs outside: they do not see what was given in the chat. A page of theirs is only made when one asks. */
  const outside = { read: (file: string) => assets.readOwn(assets.session, file) }, outTries = createTry({ electron: { BrowserWindow, session }, page: join(__dirname, '../try'), ...outside }), outLooks = createLook({ electron: { BrowserWindow, session }, page: join(__dirname, '../look'), read: file => (isReference(file) ? sketch(file) : outside.read(file)) });
  /** The blocks that come with the app, those of this PC, and those of the team. */
  const libraries = createLibraries({ artlux: join(__dirname, '../library'), mine: join(userData, 'library'), team: { get: () => keeper.state.team, set: t => keeper.team(t) }, tell: views => win?.webContents.send('ix:library', views),
    choose: async () => { const f = await dialog.showOpenDialog(win!, { title: 'The folder of the team: a place that all of you can reach', buttonLabel: 'Use this folder', properties: ['openDirectory', 'createDirectory'] }); return f.canceled ? null : f.filePaths[0] ?? null; },
    make: async name => HIDDEN || (await dialog.showMessageBox(win!, { type: 'question', message: `"${name}" is not a library yet.`, detail: 'Make one in this folder? Nothing that is in it is changed.', buttons: ['Make a library', 'Cancel'], cancelId: 1, noLink: true })).response === 0 });
  const assistant = createAssistant({ given, show: () => show?.inside ?? null, tryCode: tries.tryScene, see: looks.look, picture: (picture, stop) => looks.look({ picture }, stop), outside: { tryCode: outTries.tryScene, see: outLooks.look, picture: (picture, stop) => outLooks.look({ picture }, stop) }, file: join(userData, 'assistant.json'), worker: join(__dirname, 'simulate.js'), copy: t => { if (!HIDDEN) clipboard.writeText(t); }, ask: q => win?.webContents.send('ix:assistant-ask', q), tell: now => win?.webContents.send('ix:assistant', now) });
  /** Linux without a keyring has only a password that everybody knows: that is no seal. */
  const seals = safeStorage.isEncryptionAvailable() && (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
  /** In a test: what stands in for the models. */
  const fakes = HIDDEN ? (process.env.ARTLUX_IX_LLM ?? '').split(' ').filter(Boolean) : null;
  const news = createTold(), chat = createChat({ given, file: join(userData, 'chat.json'), seal: seals ? { close: t => safeStorage.encryptString(t).toString('base64'), open: s => safeStorage.decryptString(Buffer.from(s, 'base64')) } : null, inside: assistant.inside, decideShow: assistant.decideShow, drop: assistant.drop, check: createCheck(apart(join(__dirname, 'simulate.js'))), tell: now => win?.webContents.send('ix:chat', news(now)),
    // A hidden window hears nobody but the test, unless that asks for the real network.
    listen: listenFarms(HIDDEN && process.env.ARTLUX_IX_EARS !== 'network' ? { port: Number(process.env.ARTLUX_IX_EARS) || 0, own: null, only: true, chat: null } : { own: 'http://127.0.0.1:41997/lol/self' }),
    ...(HIDDEN ? process.env.ARTLUX_IX_SELF && { ask: askFarm({ port: Number(process.env.ARTLUX_IX_SELF), chat: null }) } : { ask: askFarm() }),
    find: findModels(fakes ? fakes.map(url => ({ name: 'Test', url })) : [{ name: 'Ollama', url: 'http://127.0.0.1:11434/v1' }, { name: 'LM Studio', url: 'http://127.0.0.1:1234/v1' }]), ...(HIDDEN && process.env.ARTLUX_IX_CLAUDE && { claude: process.env.ARTLUX_IX_CLAUDE }) });
  /** What the scenes of the project before have kept is gone before the window gets the next one: they would find it, or lose what they have just written. */
  let clean: Promise<unknown> = Promise.resolve();
  const cleaned = async <T>(r: T): Promise<T> => { await Promise.race([clean, new Promise(ok => setTimeout(ok, 3000))]); return r; };
  const rooms = { opened(n: number, path: string | null, again: boolean, name: string) { open_ = { n, path, name }; bringing?.stop.abort(); if (!again) { devicesNow = undefined; /* Their pages go first: a scene that still runs could write once more. */ for (const who of STUDIOS) studios?.[who].stop(); table?.empty(); clean = forgetScenes(); } assets.opened(n, path); outputs.opened(n, path, again); talk.opened(n, path, again, name); chat.opened(n, path); }, moved(path: string, name: string) { open_.path = path; open_.name = name; chat.moved(path); if (bringing && bringing.root !== path) bringing.stop.abort(); /* A save that was still running when a show began. */ if (stage.plays) { outputs.asideMoved(path); return; } assets.moved(path); outputs.moved(path); talk.moved(path, name); } };
  const projects = createProjects(keeper, recovery, openDropped(userData), rooms, () => (stage.plays ? 'A show has started. Stop it first: what you had open comes back then.' : null));
  const stage = createStage({ outputs: { swap(n, p, r, first, name) { outputs.swap(n, p, r, first); talk.opened(n, p, false, name, r); devicesNow = r.devices; }, fade: outputs.fade, waits: outputs.waits, dark: outputs.dark }, assets, table: () => table, known: path => find(keeper.state.tables, path) ?? null,
    clean: side => { studios?.[WHOSE[side]].stop(); return forgetScenes(side); },
    air(who) { if (who === air) return; const was = air; air = who; studios?.[was].sheet(null); win?.webContents.send('ix:studio-sheet', { who: was, sheet: null }); outputs.unpainted(); studios?.[who].sheet(outputs.sheet); win?.webContents.send('ix:studio-sheet', { who, sheet: outputs.sheet }); toBrowser(); },
    tell(now) { if (now?.before) void chat.act('stop'); win?.webContents.send('ix:stage', now); }, said: what => show?.said(what), broken: (row, reason) => show?.broken(row, reason) });
  /** A small picture of a project: of the first film or picture that it uses, as the page Content has kept it. Nothing is written. */
  const pictureOf = async (dir: string) => {
    const r = openProject(await readFolder(dir));
    if (!r.ok) return null;
    for (const f of [...new Set(usesOf(r.project).map(u => u.file))].slice(0, 20)) { const p = await keptPicture(dir, f).catch(() => null); if (p?.picture) return { type: 'image/webp', bytes: p.picture }; }
    return null;
  };
  show = await createShow({ file: join(userData, 'show.json'), page: join(__dirname, '../remote'), stage, tell: s => win?.webContents.send('ix:show', s), picture: pictureOf, copying: (done, total) => win?.webContents.send('ix:bringing', { done, total }), room: () => open_.n >= 0,
    browse: url => { if (HIDDEN) console.log(`[show] opens ${url}`); else void shell.openExternal(url).catch(e => console.error('[show]', e)); },
    log: t => console.log(`[show] ${t}`), ...(HIDDEN && { listen: { port: 0, host: '127.0.0.1' } }),
    ended() { devicesNow = undefined; outputs.opened(-1, null, false); talk.opened(-1, null, false); assets.opened(-1, null); },
    async choose(what) {
      if (what === 'make') { const r = await dialog.showSaveDialog(win!, { title: 'A new show: a folder with this name', buttonLabel: 'Make the show', defaultPath: join(app.getPath('documents'), 'Show') }); return r.canceled || !r.filePath ? null : r.filePath; }
      const r = await dialog.showOpenDialog(win!, { title: what === 'open' ? 'Open a show: choose its folder' : 'A project for this show: choose its folder', buttonLabel: what === 'open' ? 'Open' : 'Add', properties: ['openDirectory'] });
      return r.canceled ? null : r.filePaths[0] ?? null;
    } });
  const uncover = () => { outputs.uncover(); reveal(); }, escape = () => globalShortcut.register('Escape', uncover);
  /** A screen on the monitor of this window hides it. The engine takes no keys, so while that lasts Escape is asked of Windows. */
  const wayOut = () => { const on = !HIDDEN && !leaving && outputs.covered(); if (on === globalShortcut.isRegistered('Escape')) return; if (on) { if (!escape()) uncover(); } else globalShortcut.unregister('Escape'); };

  const send = (c: Command) => { win?.webContents.send('ix:command', c); };
  const menu = () => setMenu({ ...can, back: projects.canBringBack() }, keeper.state.recent, send, () => { keeper.forget(null); menu(); });
  const reveal = () => { if (HIDDEN || !win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); if (!win.isVisible()) win.show(); win.focus(); };

  /** Windows gives a second or two: the window tells what it has not told yet. */
  let told: (() => void) | null = null;
  const last = async () => { send('last'); await Promise.race([new Promise<void>(r => { told = r; }), new Promise(r => setTimeout(r, 400))]); await leave(true, true); };
  /** How long each step of the end takes: written when it is slow, and always in a test. */
  let began = 0;
  const steps: string[] = [], mark = (what: string) => { const ms = Date.now() - began; steps.push(`${what} ${ms}`); if (HIDDEN) writeSync(2, `[end] ${what} ${ms}\n`); else if (what === 'quit' && ms > 2000) console.error(`[end] slow: ${steps.join(', ')}`); };
  /** The end. `keep`: something may be unsaved, so the next start must find it. */
  const leave = async (keep: boolean, /** The PC goes down, and nobody has closed the app. */ down = false) => {
    if (leaving) return;
    leaving = true; wake?.stop();
    began = Date.now();
    app.once('will-quit', () => mark('will-quit')); app.once('quit', () => mark('quit')); process.once('exit', () => mark('exit'));
    clearTimeout(waiting);
    chat.stop(); assistant.stop(); tries.stop(); looks.stop(); outTries.stop(); outLooks.stop(); assets.stop(); feeds.stop(); patches.stop(); large?.stop(); forSend.unsend(); libraries.stop(); for (const who of STUDIOS) studios?.[who].stop(); bringing?.stop.abort();
    noteWindow();
    // The state of the window is worth a second at most. The lamps go dark first, so the engine may take three.
    const done = <T>(what: string, p: Promise<T>) => p.then(() => mark(what));
    await Promise.all([done('show', show!.stop(!down)), done('devices', talk.stop()), done('sensors', takes.stop().then(() => hears.stop())), done('room', outputs.stop().then(() => { browser?.stop(); sender.stop(); forSend.stop(); })), done('state', Promise.race([Promise.all([keeper.flush(), drafts.flush(), bringing?.over]), new Promise(r => setTimeout(r, 1000))])), done('recovery', keep ? recovery.settle() : recovery.clear())]);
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
        // A show that starts by itself sounds, and nobody has clicked before.
        autoplayPolicy: 'no-user-gesture-required',
        // A window that is never shown draws no image, and the visit goes with the images: for the tests they are drawn beside the screen.
        offscreen: HIDDEN },
    });
    if (keeper.state.window?.maximized && !HIDDEN) w.maximize();
    // Three ways, because `ready-to-show` does not always come in a packaged app (CLAUDE.md). Once shown, `did-finish-load` after a crash must not steal the focus.
    let shown = false;
    const first = () => { if (!shown) { shown = true; reveal(); } };
    // Its page tells when it has made its first picture; until then somebody watches.
    wake = createWake(w, { load: () => load(w), ask: why => sick(w, why), dev: !!devUrl(), hidden: HIDDEN });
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
    w.webContents.on('did-fail-load', (_e, code, text, url, main) => { if (main && code !== -3) { console.error(`[window] ${url}: ${text} (${code})`); wake?.failed('missing', `Its page cannot be loaded: ${text}.`); } });
    unseen(w.webContents);
    w.webContents.on('render-process-gone', (_e, d) => {
      if (leaving) return;
      console.error(`[window] died: ${d.reason}`);
      answers = false; stage.lost(); devices.lost(); patches.silence();
      crashes = [...crashes.filter(t => Date.now() - t < IN_A_ROW_MS), Date.now()];
      wake?.failed('dead', `Its process ended: ${d.reason}.`);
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
    // The same on macOS and Linux, which say it only once.
    if (!WIN) { const off = () => { closes(); send('last'); void last(); }; powerMonitor.on('shutdown', off); w.on('closed', () => powerMonitor.off('shutdown', off)); }
    load(w);
  };
  /** Its page has failed three times before one could see anything. Windows itself asks, for no page of ours can. */
  const sick = async (w: BrowserWindow, why: string): Promise<boolean> => {
    // In a show there may be nobody to press a button: it is tried again and again, and the room keeps its last picture.
    if (show?.plays) { console.error(`[window] once more: ${why}`); await new Promise(r => setTimeout(r, 10_000)); return !leaving; }
    if (HIDDEN) { console.error(`[window] asks: ${why}`); return true; }
    reveal();
    // Another way of drawing is only worth a try when it is not the one of now.
    const plain = app.commandLine.hasSwitch('disable-gpu'), buttons = ['Try again', ...plain ? [] : ['Start without the graphics card'], 'Close the app'];
    const r = await dialog.showMessageBox(w, { type: 'error', message: `${APP_NAME} cannot show its window.`, detail: `${why}\n\nYour work is safe: what was not saved is kept, and offered at the next start.`, buttons, defaultId: 0, cancelId: 0, noLink: true });
    if (r.response === 0 || leaving) return !leaving;
    if (r.response === 1 && !plain) app.relaunch({ args: [...process.argv.slice(1), '--disable-gpu'] });
    await leave(true);
    return false;
  };
  const load = (w: BrowserWindow) => { wake?.loading(); const dev = devUrl(); void w.loadURL(dev ?? PAGE).catch(() => { /* did-fail-load says it */ }); };

  // Only our own page may ask: whatever else gets into this window has no hands.
  const ours = (e: { senderFrame: Electron.WebFrameMain | null }) => ourPage(e.senderFrame?.url ?? '');
  const answer = <A extends unknown[], R>(name: string, f: (...a: A) => R) => ipcMain.handle(`ix:${name}`, (e, ...a) => { if (!ours(e)) throw new Error('not allowed'); return f(...a as A); });
  const hear = <A extends unknown[]>(name: string, f: (...a: A) => void) => ipcMain.on(`ix:${name}`, (e, ...a) => { if (ours(e) && !leaving) f(...a as A); });
  /** The engine of an app that was killed. It is looked for while the window opens already: that may take seconds, and nothing of the room starts before it is gone. */
  const old = endOld(join(userData, 'engine.json')).catch(e => console.error('[engine]', e));
  const card = cardShare(); answer('card', () => card);
  answer('devices', (need: unknown) => devices.need(need));
  answer('midi', (need: unknown) => devices.midi(need));
  hear('patches', (l: unknown) => patches.orders(l)); patches.sound(keeper.state.sound); patches.hush(outputs.hush, 0);
  answer('sound', (set: unknown) => { if (set !== null) { keeper.sound(set); patches.sound(keeper.state.sound); } return { ...keeper.state.sound, quiet: HIDDEN, hush: outputs.hush }; });
  answer('film-sound', async (n: number, file: string) => filmSounds.look(await assets.at(n, file)).catch(() => null));
  answer('film-sound-part', async (n: number, file: string, from: number, to: number) => filmSounds.read(await assets.at(n, file), from, to).catch(() => null));
  answer('boot', async (): Promise<Boot> => {
    bringing?.stop.abort();
    answers = true;
    // It goes on with the show, and the work of the author is asked for when that is over.
    if (stage.plays) { await old; outputs.hello(); return { recent: keeper.state.recent, lost: null, open: null, lessons: keeper.state.lessons, drafts: drafts.text, stage: stage.now(), show: show!.says() }; }
    const again = boots++ > 0, open = toOpen;
    toOpen = null;
    const lost = await projects.lost(again && !unanswered && crashes.filter(t => Date.now() - t < IN_A_ROW_MS).length < CRASHES);
    unanswered = lost !== null;
    // The window that died had a project with nothing to recover: this one begins at the start page, and nobody could switch the room off there.
    if (again && !lost) { outputs.opened(-1, null, false); talk.opened(-1, null, false); }
    if (trouble !== null) win?.webContents.send('ix:trouble', trouble);
    await old; outputs.hello();
    return { recent: keeper.state.recent, lost, open, lessons: keeper.state.lessons, drafts: drafts.text, stage: null, show: show!.says() };
  });
  answer('show', (a: ShowAct) => show!.act(a));
  answer('unpark', async (n: number) => { if (!stage.plays && n === open_.n) await cleaned(rooms.opened(n, open_.path, false, open_.name)); });
  hear('stage-said', (n: number, s: StageSaid) => stage.said(n, s));
  answer('recover', async (auto: boolean) => { const r = await cleaned(await projects.recover(auto)); if (r.ok) { unanswered = false; menu(); } return r; });
  answer('discard', async () => {
    // The show has the room, and what a crash left is offered after it.
    if (stage.plays) return;
    unanswered = false; outputs.opened(-1, null, false); talk.opened(-1, null, false); await projects.discard(); await recovery.clear(); });
  answer('drop', (n: number, p: Project) => projects.drop(n, p));
  answer('back', (n: number) => projects.bringBack(n));
  answer('start', async (what: 'new' | 'bare' | 'example') => { const r = await cleaned(await projects.start(what)); menu(); return r; });
  answer('open', async (path: string | null) => {
    if (path === null) {
      const r = await dialog.showOpenDialog(win!, { title: 'Open a project: choose its folder', properties: ['openDirectory'] });
      if (r.canceled || !r.filePaths[0]) return { ok: false, reason: '' };
      path = r.filePaths[0];
    }
    const r = await cleaned(await projects.open(path));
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
  /** `choose`: where it comes from; null: the author gave up. */
  const bring = async (n: number, choose: () => Promise<{ from: string; kind: FileKind } | null>): Promise<{ ok: true; file: string; kind: FileKind } | { ok: false; reason: string }> => {
    return copying(n, choose, ({ root, signal, progress }, f) => bringIn({ root, ...f, signal, progress }).then(r => (r.ok ? { ...r, kind: f.kind } : r)));
  };
  interface Copying { root: string; signal: AbortSignal; progress(done: number, total: number, what?: string): void }
  /** Everything that copies into the project, one at a time. `choose`: null: the author gave up. */
  const copying = async <F, T extends object>(n: number, choose: () => Promise<F | null>, go: (c: Copying, f: F) => Promise<Done<T>>): Promise<Done<T>> => {
    const root = assets.root(n), no = (reason: string) => ({ ok: false as const, reason });
    if (root === null) return no(NO_FOLDER);
    if (bringing) return no('Another file is being chosen or copied. One after the other.');
    const stop = new AbortController(), copy = async (): Promise<Done<T>> => {
      const f = await choose();
      if (f === null || stop.signal.aborted) return no('');
      const r = await go({ root, signal: stop.signal, progress: (done, total, what) => win?.webContents.send('ix:bringing', { done, total, what }) }, f), now = assets.root(n);
      // *Save As* in the middle of it: what was copied last is only in the folder of before.
      return now !== null && now !== root ? no('The project has another folder now. Choose the file again.') : r;
    }, over = copy();
    bringing = { stop, root, over };
    try { return await over; } finally { bringing = null; }
  };
  answer('bring', async (n: number, kind: FileKind): Promise<Brought> => (Object.hasOwn(ENDS, kind) ? bring(n, async () => {
    const f = await dialog.showOpenDialog(win!, { title: { film: 'A film for this project', image: 'An image for this project', drawing: 'An SVG drawing for this project', sound: 'A sound for this project', model: 'A 3D model for this project', font: 'A font for this project', sky: 'A sky for this project', table: 'A table for this project', scene: 'A 3D scene: choose its scene.json' }[kind], buttonLabel: 'Copy into the project', filters: [{ name: { film: 'Films', image: 'Images', drawing: 'SVG drawings', sound: 'Sounds', model: '3D models', font: 'Fonts', sky: 'Skies', table: 'Tables (CSV)', scene: 'scene.json' }[kind], extensions: [...CHOOSE[kind]] }], properties: ['openFile'] }), from = f.filePaths[0];
    return f.canceled || !from ? null : { from, kind };
  }) : { ok: false, reason: '' }));
  answer('drop-in', async (n: number, path: unknown) => {
    if (typeof path !== 'string' || !path) return { ok: false, reason: 'This is not a file of this PC.' };
    const at = await stat(path).catch(() => null), from = at?.isDirectory() ? join(path, 'scene.json') : path, end = extname(from).slice(1).toLowerCase(), kind = (Object.keys(ENDS) as FileKind[]).find(k => ENDS[k].includes(end)) ?? (kindOf(from) === 'table' ? 'table' as const : undefined);
    if (at?.isDirectory() && !(await stat(from).catch(() => null))) return { ok: false, reason: `"${basename(path)}" is a folder without a scene.json. Drop the files themselves.` };
    if (!kind) return { ok: false, reason: `"${basename(path)}" cannot be used: a film ends with ${ENDS.film.map(x => `.${x}`).join(', ')}, an image with ${ENDS.image.map(x => `.${x}`).join(', ')}, a drawing with .svg, a 3D model with ${ENDS.model.map(x => `.${x}`).join(', ')}, a font with ${ENDS.font.map(x => `.${x}`).join(', ')}, a sound with ${ENDS.sound.map(x => `.${x}`).join(', ')}, a sky with .hdr, a table with .csv.` };
    return bring(n, async () => ({ from, kind }));
  });
  hear('stop-bring', () => bringing?.stop.abort());
  // The recycle bin belongs to whoever works on this PC, not to a test.
  const trash = HIDDEN ? async (p: string) => { const to = join(tests, 'bin'); await mkdir(to, { recursive: true }); await rename(p, join(to, `${Date.now()}-${basename(p)}`)); } : (p: string) => shell.trashItem(p);
  const inProject = <T extends object>(n: number, f: (root: string) => Promise<Done<T>>): Promise<Done<T>> => { const root = assets.root(n); return root === null ? Promise.resolve({ ok: false, reason: NO_FOLDER }) : f(root); };
  /** The picture files of each project are looked through once. */
  let tidied = -1;
  answer('content-list', async (n: number) => {
    if (n === HELP_FILES) return listContent(helpRoot);
    // Of a block that is tried, and of a project in a show: only its films, for their lengths, its tables, and which images there are. Nothing is written there.
    if (n >= SHOW_FILES) { const all = await assets.list(n, 'assets').catch(() => []); return { items: await Promise.all(all.flatMap(f => { const end = extname(f).slice(1).toLowerCase(), kind = (['film', 'image', 'sound', 'table'] as const).find(k => ENDS[k].includes(end)); return kind ? [{ f, kind }] : []; }).map(async ({ f, kind }) => { const p = await assets.at(n, `assets/${f}`), s = await stat(p); return { file: `assets/${f}`, kind, size: s.size, modified: s.mtimeMs, ...await (kind === 'image' ? {} : kind === 'film' ? factsOf(p) : kind === 'table' ? tableOf(p) : soundOf(p)), ...(kind === 'film' && { sound: await soundIn(p) }) }; })), folders: [] }; }
    const root = assets.root(n);
    if (root === null) return { items: [], folders: [] };
    const all = await listContent(root, () => win?.webContents.send('ix:assets', { session: n, files: [], folders: [] }));
    if (tidied !== n) { tidied = n; void tidyPictures(root, all.items).catch(e => console.error('[content]', e)); }
    return all;
  });
  answer('content-folder', (n: number, folder: string) => inProject(n, root => makeFolder(root, folder)));
  answer('content-move', (n: number, from: string, to: string) => inProject(n, async root => {
    const r = await move(root, from, to);
    if (!r.ok || r.from === r.to) return r;
    const saved = await projects.renamed(n, r.from, r.to);
    if (saved.ok) return r;
    const back = await move(root, r.to, r.from);
    return back.ok ? saved : { ok: false, reason: `${saved.reason} And the file did not get its old name back: ${back.reason}` };
  }));
  answer('content-named', (n: number, from: string, to: string) => projects.renamed(n, from, to));
  answer('content-remove', (n: number, files: string[]) => inProject(n, root => remove(root, files, trash)));
  answer('reference-list', async (n: number) => { const root = assets.root(n); return root === null ? [] : listReferences(root); });
  answer('reference-bring', (n: number, from: string[] | null) => copying(n, async () => {
    if (from) return from.filter(Boolean);
    const f = await dialog.showOpenDialog(win!, { title: 'A sketch to build from: a picture or an SVG drawing', buttonLabel: 'Copy into the project', filters: [{ name: 'Pictures and SVG drawings', extensions: [...ENDS.image, ...ENDS.drawing] }], properties: ['openFile', 'multiSelections'] });
    return f.canceled || !f.filePaths.length ? null : f.filePaths;
  }, (c, paths) => bringReferences({ ...c, paths })));
  answer('reference-remove', (n: number, files: string[]) => inProject(n, root => removeReferences(root, files, trash)));
  /** For its small picture on the page Content, and for nothing else. */
  answer('reference-picture', (n: number, file: string) => readReference(assets.root(n), String(file)).catch(() => null));
  answer('content-bring', (n: number, folder: string, from: string[] | null) => copying(n, async () => {
    if (from) return from.filter(Boolean);
    const f = await dialog.showOpenDialog(win!, { title: 'Films, images, SVG drawings, sounds, 3D models, 3D scenes, fonts and tables for this project', buttonLabel: 'Copy into the project', filters: [{ name: 'Films, images, SVG drawings, sounds, 3D models, 3D scenes, fonts and tables', extensions: Object.values(CHOOSE).flat().filter(x => x !== 'txt') }], properties: ['openFile', 'multiSelections'] });
    return f.canceled || !f.filePaths.length ? null : f.filePaths;
  }, (c, paths) => bringAll({ ...c, folder, paths })));
  answer('given-bring', (n: number, files: unknown) => copying(n, async () => (Array.isArray(files) ? files.map(String) : []), ({ signal, progress }, f) => given.bring(n, f, signal, progress)));
  answer('content-weigh', async (n: number, file: string) => { const root = assets.root(n); return root === null ? null : (await weighFiles(root, [String(file)]).catch(() => ({} as Record<string, Weight>)))[file] ?? null; });
  answer('content-light', (n: number, to: string, bytes: Uint8Array) => copying(n, async () => bytes, (c, b) => bringLight({ ...c, to: String(to), bytes: b })));
  answer('content-replace', (n: number, file: string, from: string | null) => copying(n, async () => {
    if (from !== null) return from || null;
    const kind = (Object.keys(ENDS) as FileKind[]).find(k => ENDS[k].includes(extname(file).slice(1).toLowerCase())) ?? (kindOf(file) === 'table' ? 'table' : 'scene');
    const f = await dialog.showOpenDialog(win!, { title: `Another version of "${basename(file)}"`, buttonLabel: 'Replace', filters: [{ name: { film: 'Films', image: 'Images', drawing: 'SVG drawings', sound: 'Sounds', model: '3D models', font: 'Fonts', sky: 'Skies', table: 'Tables (CSV)', scene: 'scene.json' }[kind], extensions: [...CHOOSE[kind]] }], properties: ['openFile'] });
    return f.canceled ? null : f.filePaths[0] ?? null;
  }, (c, path) => replace({ ...c, file, from: path, trash })));
  const fontsAsked = new Map<number, (good: boolean) => void>();
  let fontsMade = 0;
  askBrowser(font => new Promise(res => { if (!win || win.isDestroyed()) return res(true); const n = ++fontsMade, late = setTimeout(() => end(true), 8000), end = (good: boolean) => { clearTimeout(late); fontsAsked.delete(n); res(good); }; fontsAsked.set(n, end); win.webContents.send('ix:font-try', { n, font }); }));
  hear('font-tried', (n: number, good: unknown) => fontsAsked.get(n)?.(good !== false));
  answer('content-font', (n: number, font: unknown) => copying(n, async () => font, (c, f) => bringPcFont(f, async path => { const r = await bringAll({ ...c, folder: 'assets', paths: [path] }); return r.ok ? { ok: true, file: r.files[0]! } : r; })));
  answer('content-kept', async (n: number, file: string) => { const root = assets.root(n); return root === null ? null : keptPicture(root, file).catch(() => null); });
  hear('content-keep', (n: number, file: string, stamp: string, webp: Uint8Array) => { const root = assets.root(n); if (root !== null) void keepPicture(root, file, stamp, webp).catch(e => console.error('[content]', e)); });
  hear('content-reveal', (n: number, file: string) => { const root = assets.root(n); if (root !== null) void pathOf(root, file).then(p => { if (!HIDDEN) shell.showItemInFolder(p); }, () => {}); });
  answer('widgets', widgets);
  answer('library-look', (on: unknown) => libraries.look(on === true)); answer('library-keep', libraries.keep); answer('library-remove', libraries.remove); answer('library-back', libraries.back); answer('library-old', libraries.old); answer('library-team', libraries.chooseTeam); hear('library-forget', () => { void libraries.forgetTeam(); });
  hear('library-folder', (l: string, b?: string) => { const p = libraries.folder(l, b); if (p !== null && !HIDDEN) void shell.openPath(p); });
  hear('library-trying', (n: unknown, l: string, b: string) => { if (Number.isSafeInteger(n) && (n as number) >= TRY_FILES) assets.trying(n as number, libraries.folder(l, b)); }); hear('library-tried', (n: number) => assets.tried(n));
  /** The file goes into the project; which screen has it is said by the document. */
  answer('calibrate', (n: number): Promise<Done<Line>> => copying(n, async (): Promise<Line | { no: string } | null> => {
    const f = await dialog.showOpenDialog(win!, { title: 'The calibration file of this projector', buttonLabel: 'Copy into the project', filters: [{ name: 'Calibration', extensions: ['mpcdi'] }], properties: ['openFile'] }), file = f.filePaths[0];
    if (f.canceled || !file) return null;
    const r = readCalibration(file);
    if (!r.ok) return { no: r.reason };
    let region = r.regions[0]!.id;
    if (r.regions.length > 1) {
      const all = r.regions.slice(0, 12), c = await dialog.showMessageBox(win!, { type: 'question', message: 'Which projector of this file is it?', buttons: [...all.map(x => `${x.id} (${x.width} × ${x.height})`), 'Cancel'], cancelId: all.length, noLink: true });
      if (c.response >= all.length) return null;
      region = all[c.response]!.id;
    }
    const ready = r.ready(region, join(userData, 'calibration'));
    return typeof ready === 'string' ? { no: ready } : { file, region };
  }, async (c, f) => {
    if ('no' in f) return { ok: false, reason: f.no };
    const r = await bringLine(c.root, f.file, c.signal, c.progress);
    return r.ok ? { ok: true, file: r.file, region: f.region } : r;
  }));
  const MAPPINGS = [{ name: 'Mapping of ArtLux Interactive', extensions: [SAVED_END] }];
  answer('mapping-out', async (n: number, m: SavedMapping): Promise<Done> => {
    const root = assets.root(n), f = await dialog.showSaveDialog(win!, { title: 'This mapping as one file, for another project or another PC', buttonLabel: 'Export', defaultPath: join(app.getPath('documents'), `${m.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-')}.${SAVED_END}`), filters: MAPPINGS });
    return f.canceled || !f.filePath ? { ok: false, reason: '' } : mappingOut(root, m, f.filePath);
  });
  answer('mapping-in', async (n: number): Promise<Done<{ mapping: SavedMapping }>> => {
    const choose = async () => { const f = await dialog.showOpenDialog(win!, { title: 'A mapping that was exported', buttonLabel: 'Import', filters: MAPPINGS, properties: ['openFile'] }); return f.canceled ? null : f.filePaths[0] ?? null; };
    // Without a folder there is no place for a calibration file, but a mapping without one is welcome.
    if (assets.root(n) === null) { const from = await choose(); return from === null ? { ok: false, reason: '' } : mappingIn(null, from); }
    return copying(n, choose, (c, from) => mappingIn(c.root, from, c.signal));
  });
  answer('end-table', async () => {
    const all = webContents.getAllWebContents(), pages = new Set(all.map(c => c.mainFrame.osProcessId)), hung = new Set(all.flatMap(c => c.mainFrame.framesInSubtree).filter(f => f.origin === 'app://table').map(f => f.osProcessId));
    for (const pid of hung) if (pid > 0 && pid !== process.pid && !pages.has(pid)) try { process.kill(pid); } catch { /* It went by itself. */ }
    // Chromium must have seen it, or the next frame gets the same one.
    await new Promise(r => setTimeout(r, 150));
  });
  // What was copied out of another program is a file from here on, as any other: in the profile, until the app starts again.
  const pastes = join(userData, 'pasted'); let pastedOnes = 0; rmSync(pastes, { recursive: true, force: true });
  const pasted = async (b: Uint8Array): Promise<string> => { const f = join(pastes, `pasted-${++pastedOnes}.${b[0] === 0xff ? 'jpg' : b[0] === 0x52 ? 'webp' : 'png'}`); await mkdir(pastes, { recursive: true }); await writeFile(f, b); return f; };
  answer('chat-picture', (id: unknown) => given.read(open_.n, String(id)));
  answer('chat-give', async (from: (string | Uint8Array)[] | null, talk: string) => {
    if (stage.plays) return chat.act('state');
    if (from) {
      const all = await Promise.all(from.slice(0, 100).map(async (f): Promise<[string, Way]> => (f instanceof Uint8Array ? [await pasted(f), 'paste'] : [String(f), 'file'])));
      return chat.act({ give: all.map(x => x[0]), way: all.map(x => x[1]), talk });
    }
    const f = await dialog.showOpenDialog(win!, { title: 'Films, images, SVG drawings, sounds, 3D models, 3D scenes, fonts and tables for the chat', buttonLabel: 'Add', filters: [{ name: 'Films, images, SVG drawings, sounds, 3D models, 3D scenes, fonts and tables', extensions: Object.values(CHOOSE).flat().filter(x => x !== 'txt') }], properties: ['openFile', 'multiSelections'] });
    return chat.act(f.canceled ? 'state' : { give: f.filePaths, way: 'file', talk });
  });
  /* While a show plays, the public is there: nothing is asked then. */ answer('chat', (a: ChatAct) => chat.act(stage.plays && a !== 'open' && a !== 'close' ? 'state' : a)); answer('assistant', assistant.act); hear('assistant-said', assistant.heard);
  hear('room', (n: number, r: Project['room']) => { outputs.room(n, r); talk.room(n, r); devicesNow = r?.devices; });
  hear('hears', (m: HearsAsk) => hears.hear(m));
  answer('take', (n: number, a: TakeAct) => takes.act(n, a));
  hear('talk', (t: TalkTell) => talk.hear(t)); hear('device', (n: number, a: TalkAct) => talk.act(n, a));
  hear('frame', (n: number, f: RoomFrame) => outputs.frame(n, f));
  hear('output', (n: number, a: OutputAct) => outputs.act(n, a));
  // A test has a folder of its own in the place of that of ArtLux Show, or none.
  const own = createOwnLamps(HIDDEN ? (process.env.ARTLUX_IX_SHOW_LAMPS ? [process.env.ARTLUX_IX_SHOW_LAMPS] : []) : showFolders(app.getPath('appData')), join(userData, 'fixture-profiles'));
  const lamps = createLamps(app.isPackaged ? join(process.resourcesPath, 'fixture-library') : join(__dirname, '../../../resources/fixture-library'), own.all);
  // Null: the person chooses the file. Else it was dropped on the search.
  answer('lamp-bring', async (from: unknown) => {
    if (from !== null) return own.bring(from);
    const f = await dialog.showOpenDialog(win!, { title: 'A lamp from its maker', buttonLabel: 'Import', filters: [{ name: 'GDTF lamp', extensions: ['gdtf'] }], properties: ['openFile'] });
    return f.canceled || !f.filePaths[0] ? null : own.bring(f.filePaths[0]);
  });
  // A test never looks at what is plugged into this PC.
  answer('lamps', (id: unknown) => (id === null ? lamps.list() : lamps.get(id))); answer('serial', () => (HIDDEN ? ['COM250'] : serialPorts()));
  hear('table', (n: number, t: unknown) => projects.table(n, t));
  hear('table-ready', (side: Side) => table?.ready(side === 1 ? 1 : 0)); hear('table-dead', (side: Side) => table?.dead(side === 1 ? 1 : 0));
  ipcMain.on('ix:table-port', (e, side: Side) => { const [p] = e.ports; if (p) { if (ours(e) && !leaving && table) table.port(side === 1 ? 1 : 0, p); else p.close(); } });
  hear('studio', (who: Who, on: unknown) => { if (STUDIOS.includes(who) && !leaving) studios![who].want(on === true); }); hear('studio-dead', (who: Who) => { if (STUDIOS.includes(who)) studios![who].dead(); }); hear('studio-drew', (who: Who, n: number) => { if (who === air) outputs.drew(n); });
  ipcMain.on('ix:studio-port', (e, who: Who) => { const [p] = e.ports; if (p) { if (ours(e) && !leaving && STUDIOS.includes(who)) studios![who].port(p); else p.close(); } });
  answer('senders', (from: From) => (FROMS.includes(from) ? feeds.senders(from) : { names: [], why: '' }));
  ipcMain.on('ix:feeds-port', (e, from: From) => { const [p] = e.ports; if (p) { if (ours(e) && !leaving && FROMS.includes(from)) feeds.port(from, p); else p.close(); } });
  hear('drafts', (t: unknown) => drafts.put(t)); hear('shown', () => { wake?.shown(); show?.seen(); }); hear('load-again', () => { if (win) load(win); });
  hear('menu', (c: Can) => { can = c; menu(); });
  hear('heard', () => { clearTimeout(waiting); waiting = undefined; });
  hear('leave', (keep: unknown) => { void leave(unanswered || keep === true); });

  app.on('second-instance', async (_e, argv, cwd, data) => {
    const seen = (data as { seen?: unknown } | null)?.seen;
    if (typeof seen === 'string' && SEEN.test(seen)) await writeFile(join(userData, seen), '').catch(() => {});
    const dir = await folderIn(argv, cwd);
    if (dir !== null) { if (boots) send({ open: dir }); else toOpen = dir; }
    reveal();
  });
  screen.on('display-added', outputs.monitors); screen.on('display-removed', outputs.monitors); screen.on('display-metrics-changed', outputs.monitors);
  app.on('window-all-closed', () => app.quit());
  // *Quit* closes every window by itself, the table too. Only the one of the app is asked: it may say no.
  app.on('before-quit', e => { if (leaving || !win || win.isDestroyed()) return; e.preventDefault(); win.close(); });
  // Chromium starts the graphics again by itself; whether the window shows something after it, nobody tells.
  app.on('child-process-gone', (_e, d) => { if (d.type !== 'GPU' || leaving) return; console.error(`[graphics] ${d.reason} (${d.exitCode})`); wake?.look(); });
  menu();
  open();
  void show.open().catch(e => console.error('[show]', e));
}

/** The one that is open shows itself. When it hangs, or never made a window, whoever clicks the icon would see nothing at all: then this one says so. */
async function second(): Promise<void> {
  const file = join(app.getPath('userData'), mine.seen);
  for (let i = 0; i < 80; i++) { if (await stat(file).then(() => true, () => false)) { await rm(file, { force: true }).catch(() => {}); return; } await new Promise(r => setTimeout(r, 100)); }
  console.error('[start] the app is open already and does not answer');
  if (!HIDDEN) dialog.showErrorBox(`${APP_NAME} is open already`, `It did not come to the front. Look for it in the ${MAC ? 'Dock' : 'taskbar'}.\n\nIf it is not there, end "${APP_NAME}" in the ${WIN ? 'Task Manager' : MAC ? 'Activity Monitor' : 'system monitor'} and start it again. What was not saved is kept.`);
}

// One at a time: two would write the same recovery files. The second gives its project to the first, and ends.
announce();
const x11 = throughX11(process.platform, process.env, process.argv);
// Before the lock: this one must not hold it while the next one asks.
if (x11) { app.relaunch({ execPath: process.env.APPIMAGE ?? process.execPath, args: x11 }); app.exit(0); } else if (app.requestSingleInstanceLock(mine)) start().catch(e => { console.error(e); if (!HIDDEN) dialog.showErrorBox(APP_NAME, String(e)); app.exit(1); });
else void second().finally(() => app.quit());
