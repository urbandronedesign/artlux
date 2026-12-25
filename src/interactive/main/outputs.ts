// The outputs of the room on THIS PC: which screen is a window or a whole monitor, whether the lamps are on, and the engine that plays them.
// The table has the same places and the same rules; only a window of this app shows it (table.ts), and no engine.
// It runs in the main process, so the room goes on when the window of the app dies. No Electron here: a test gives false monitors and a false engine.
import type { Id, Layer, Line, Project, RoomFrame } from '@artlux/ix-contracts';
import type { Calibration, EngineEvent, Painted, Place, Rect, RoomEngine, Sheet } from '@artlux/ix-engine';
import { inputsOf } from '@artlux/ix-contracts';
import { isShown } from '@artlux/ix-canvas/room';
import type { ScreenPlace } from '@artlux/ix-canvas/room';
import type { OutputAct, OutputsNow } from '../preload/bridge.ts';
import { fold } from './os.ts';

type Room = Project['room'];
/** All in real pixels of the desktop. `work`: without the taskbar. */
export interface Monitor { id: string; name: string; bounds: Rect; work: Rect; main: boolean; /** The window of the app is on it. */ app: boolean }
/** `full`: the display, or null for a window at the desk. `wide`: width by height of the table. */
export interface TableShow { place: Rect; full: string | null; title: string; wide: number }
/** null: it is closed. */
export interface TableWindow { show(s: TableShow | null): void; identify(): void; front(): void }
/** `place`: moved by the author; null: closed from its title bar. */
export type TableSays = { kind: 'place'; place: Rect | null } | { kind: 'trouble'; text: string | null };
export interface OutputsOptions {
  table?: (on: (e: TableSays) => void) => TableWindow;
  monitors: () => Monitor[];
  /** null: this PC has none (a test without one). */
  engine: ((o: { folder: string; displays: Record<Id, Place>; on: (e: EngineEvent) => unknown }) => RoomEngine) | null;
  /** For a project without a folder: there are no films in it. */
  nowhere: string;
  kept: (path: string) => unknown; keep: (path: string, places: Record<Id, ScreenPlace>) => void;
  /** The calibration files of the screens. The document names them; `old`: what this PC knows of a project from before they were in it, and `keep` for its new folder. `ready`: `root` null: the file is anywhere on this PC. A text: why not. */
  lines?: { old: (path: string | null) => Record<Id, Line>; keep: (path: string, lines: Record<Id, Line>) => void; ready: (l: Line, root: string | null) => Calibration | string };
  /** Writes a test picture, and says where: each one in a file of its own, because the engine keeps a picture by its path. */
  test?: (png: Uint8Array) => string;
  tell: (now: OutputsNow) => void;
  /** What the hidden page has to draw for the outputs (studio.ts). Null: nothing. */
  sheet?: (s: Sheet | null) => void;
  /** Is there a key that brings the app back from behind a screen? Without one its monitor is not covered. */
  way?: () => boolean;
  /** The app is being closed, with Windows or without: a window that goes now was not closed by the author. */
  closing?: () => boolean;
  now?: () => number;
}
/** Of the title bar of a window, that stands above its picture. */
const NO_WAY = 'Another program uses the key Escape, and only that key would bring this app back. Choose another monitor, or a window';
const TITLE = 40, SHIFT = 32, BLINK = 200, IDENTIFY = 1600;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: string | null, b: string | null) => a === b || (a !== null && b !== null && fold(a) === fold(b));
const own = <T>(r: Record<string, T>, k: string): T | undefined => (Object.hasOwn(r, k) ? r[k] : undefined);

/** Comes from the page, or from a file of this PC. */
export function placeOf(v: unknown): ScreenPlace | null {
  if (!isObj(v) || typeof v.open !== 'boolean') return null;
  if (v.as === 'full') return typeof v.display === 'string' ? { open: v.open, as: 'full', display: v.display } : null;
  if (v.as !== 'window') return null;
  // Each pair for itself: the page asks for a size before the window has a place.
  const pair = (a: unknown, b: unknown, least: number): [number, number] | null => (typeof a === 'number' && typeof b === 'number' && [a, b].every(n => n >= least && n < 1e5) ? [Math.round(a), Math.round(b)] : null), at = pair(v.x, v.y, -1e5), size = pair(v.width, v.height, 1);
  return { open: v.open, as: 'window', ...(size && { width: size[0], height: size[1] }), ...(at && size && { x: at[0], y: at[1] }) };
}
/** The size a window gets: the proportions of its picture, and no larger than the screen. */
const sized = (o: { width: number; height: number }, width: number, room: Rect) => { const k = Math.min(width / o.width, room.width * 0.9 / o.width, (room.height - TITLE) * 0.9 / o.height); return { width: Math.max(1, Math.round(o.width * k)), height: Math.max(1, Math.round(o.height * k)) }; };
/** In the middle, a little further for each window that is there already. */
function middle(size: { width: number; height: number }, { x, y, width, height }: Rect, n: number): Rect {
  const at = (from: number, room: number, need: number) => { const free = Math.max(0, room - need); return Math.round(from + (free / 2 + n * SHIFT) % (free + 1)); };
  return { x: at(x, width, size.width), y: at(y + TITLE, height - TITLE, size.height), ...size };
}
/** Enough of it, and of its title bar, to take it with the mouse. */
const reachable = (r: Rect, all: Monitor[]) => all.some(({ bounds: b }) => Math.min(r.x + r.width, b.x + b.width) - Math.max(r.x, b.x) >= Math.min(80, r.width) && r.y - TITLE / 2 >= b.y && r.y <= b.y + b.height - 20);

export function createOutputs(o: OutputsOptions) {
  const now = o.now ?? (() => performance.now());
  let session = -1, path: string | null = null, room: Room | null = null, places: Record<Id, ScreenPlace> = {}, live = false, dark = false, frame: RoomFrame | null = null;
  let running: RoomEngine | null = null, born = 0, sentTo = '', ending: Promise<void> | null = null, over = false, /** The lamps have had something from us: they go black before the engine ends. */ lit = false, stub: { room: Room; live: boolean; is: Project } | null = null, told = '', desk = '', /** The monitor of the app. */ appOn: string | null = null, blocked = false;
  let tableTrouble: string | null = null;
  /** The windows that stand somewhere. While the author pulls one out of sight, nobody pulls it back. */
  const seated = new Set<Id>();
  /** The shape that the window of the table has. */
  let shape = 0;
  let engine: { up: boolean; trouble: string | null; owns: string | null; refused: Record<Id, string> } = { up: false, trouble: null, owns: null, refused: {} }, problems: Record<Id, string> = {};
  /** The places of the screens that were removed. */
  const left = new Map<Id, { is: string; place: ScreenPlace | null }>();
  let old: Record<Id, Line> = {}, lines: Record<Id, Line & { root: string | null }> = {}, linesAre = '{}', ready: Record<Id, Calibration> = {}, tests: Record<Id, { path: string; over?: number; piece?: string }> = {}, /** Why a test picture or a calibration file is not used. */ unfit: Record<Id, string> = {};
  const lights = new Map<Id, [number, number, number]>(), blinks = new Map<Id, number>();

  const screens = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (x.kind === 'screen' && x.width >= 1 && x.height >= 1 ? [{ id, ...x }] : []));
  /** Its size in mm is its shape: a window needs no more. */
  const table = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (o.table && x.kind === 'table' && x.widthMm >= 1 && x.heightMm >= 1 ? [{ id, name: x.name, width: x.widthMm, height: x.heightMm }] : [])).slice(0, 1);
  /** Everything that has a place on this PC. */
  const boards = () => [...screens(), ...table()];
  const strips = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (x.kind === 'strip' ? [{ id, ...x }] : []));
  /** The rule of the page, so what it says is what is there. */
  const open = (id: Id, all: Monitor[]) => isShown({ places, displays: all.map(m => ({ id: m.id, name: m.name, width: m.bounds.width, height: m.bounds.height, app: m.app })), live }, id);

  const onApp = (id: Id, all: Monitor[]) => { const p = own(places, id); return p?.as === 'full' && p.open && all.some(m => m.app && m.id === p.display); };
  const shown = (id: Id, all: Monitor[]) => open(id, all) && !(blocked && onApp(id, all));
  /** Without *Send to the room* an output may cover the app only because the author has just asked for it: not when a project opens, nor when the app is pulled to the monitor where a screen waits. */
  const noSurprise = (all: Monitor[]): boolean => { let any = false; if (!live) for (const [id, p] of Object.entries(places)) if (onApp(id, all)) { places[id] = { ...p, open: false }; any = true; } return any; };

  /** Where each screen opens now. A window gets its place here when it has none, or none that can be reached. */
  const wanted = (): Record<Id, Place> => {
    const all = o.monitors(), main = all.find(m => m.main) ?? all[0], desk = all.find(m => m.app) ?? main, to: Record<Id, Place> = {}, board = table()[0]?.id;
    if (!main || !desk) return to;
    for (const id of seated) if (!shown(id, all) || places[id]!.as !== 'window') seated.delete(id);
    for (const s of boards()) {
      const p = own(places, s.id);
      if (!shown(s.id, all)) continue;
      if (p!.as === 'full') { to[s.id] = all.find(m => m.id === p!.display)!.bounds; continue; }
      let r: Rect;
      if (p!.width === undefined || p!.height === undefined) r = middle(sized(s, s.width / 2, desk.work), desk.work, Object.keys(to).length);
      // A size that was asked for, such as the real one, is given also when the screen is smaller.
      else if (p!.x === undefined || p!.y === undefined) r = middle({ width: p!.width, height: p!.height }, desk.work, Object.keys(to).length);
      else {
        r = { x: p!.x, y: p!.y, width: p!.width, height: p!.height };
        // The mm of the table were changed: its window follows, as those of the screens do in the room engine.
        if (s.id === board && seated.has(s.id) && shape && Math.abs(s.width / s.height - shape) > 1e-6) { r = { ...r, height: Math.max(1, Math.round(r.width * s.height / s.width)) }; if (r.height > desk.work.height - TITLE) r = middle(sized(s, r.width, desk.work), desk.work, 0); }
        // The author gave the picture another shape since it was open. While it is, the room engine follows, and says so.
        if (!seated.has(s.id) && Math.abs(r.width * s.height / s.width - r.height) > 2) r = { ...r, height: Math.max(1, Math.round(r.width * s.height / s.width)) };
        if (!seated.has(s.id) && !reachable(r, all)) r = middle(sized(s, r.width, main.work), main.work, 0);
      }
      seated.add(s.id); if (s.id === board) shape = s.width / s.height;
      places[s.id] = { open: true, as: 'window', ...r };
      to[s.id] = { ...r, window: true };
    }
    return to;
  };
  /** The same, told apart: what the engine opens, and the table. */
  const seats = () => { const to = wanted(), t = table()[0], at = t && own(to, t.id); if (t) delete to[t.id]; const p = t && own(places, t.id); return { to, seat: t && at ? { place: { x: at.x, y: at.y, width: at.width, height: at.height }, full: p?.as === 'full' ? p.display : null, title: t.name, wide: t.width / t.height } satisfies TableShow : null }; };
  const covered = (): boolean => { const all = o.monitors(); return table().some(t => shown(t.id, all) && onApp(t.id, all)) || running !== null && engine.up && screens().some(s => own(engine.refused, s.id) === undefined && shown(s.id, all) && onApp(s.id, all)); };
  /** A copy: after *Save As* the places of the old project stay as they were. */
  const save = () => { if (path !== null) o.keep(path, structuredClone(places)); };
  /** The engine wants the whole list each time, and forgets it when it ends. A test picture lies over everything, so a blackout takes it away. */
  const give = () => { const r = running; if (r) unfit = { ...unread, ...r.calibrations(ready), ...r.aids(dark ? {} : tests) }; };
  /** Read once: a file has some megabytes. */
  let unread: Record<Id, string> = {};
  const readLines = (again: boolean) => {
    lines = {};
    for (const s of screens()) { const l = s.calibrated === true ? own(old, s.id) : s.calibrated; if (l) lines[s.id] = { ...l, root: s.calibrated === true ? null : path ?? o.nowhere }; }
    const is = JSON.stringify(lines);
    if (is === linesAre && !again) return;
    linesAre = is; ready = {}; unread = {}; for (const [id, l] of Object.entries(lines)) { const r = o.lines?.ready({ file: l.file, region: l.region }, l.root) ?? 'There is no reader for calibration files'; if (typeof r === 'string') unread[id] = r; else ready[id] = r; }
    unfit = unread; give();
  };

  /** What the engine is told of the project: its outputs, and the lamps only once they may be lit. */
  const project = (): Project => {
    if (stub?.room !== room || stub.live !== live) {
      const outputs = live ? room!.outputs : Object.fromEntries(Object.entries(room!.outputs).filter(([, x]) => x.kind !== 'strip'));
      stub = { room: room!, live, is: { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { ...room!, outputs } } };
    }
    return stub.is;
  };
  const white = (on: boolean): Layer[] => [{ key: 'fill:identify', picture: { kind: 'fill', colour: on ? { r: 1, g: 1, b: 1 } : { r: 0, g: 0, b: 0 } }, opacity: 1 }];
  const dressed = (f: RoomFrame): RoomFrame => {
    for (const [id, t] of blinks) if (now() - t > IDENTIFY) blinks.delete(id);
    const plain = (count: number, order: string, c: Record<string, number>) => Array.from({ length: count * 3 }, (_, i) => Math.round(255 * Math.min(1, Math.max(0, c[order[i % 3]!] ?? 0))));
    const blink = (id: Id) => { const t = blinks.get(id); return t === undefined ? null : Math.floor((now() - t) / BLINK) % 2 === 0; };
    // The objects of a screen have pictures of their own, and its place in `screens` is empty. Left out: dark.
    const { pieces, ...rest } = f, objects = screens().flatMap(({ id, pieces: all }) => { const has = own(pieces ?? {}, id), b = blink(id); return dark || !all ? [] : [[id, b !== null ? Object.fromEntries(inputsOf(all).map(k => [k, white(b)])) : has ?? {}] as const]; });
    return { ...rest, ...objects.length && { pieces: Object.fromEntries(objects) },
      screens: Object.fromEntries(screens().map(({ id }) => { const b = blink(id); return [id, dark ? [] : b !== null ? white(b) : own(f.screens, id) ?? []]; })),
      // A picture lies over the colours below: it would shine through a blackout, and hide a test.
      sampled: dark ? {} : Object.fromEntries(Object.entries(f.sampled ?? {}).filter(([id]) => blink(id) === null && !lights.has(id))),
      strips: Object.fromEntries(strips().map(({ id, count, order }) => { const b = blink(id), c = lights.get(id), v = b ? 1 : 0; return [id, dark ? plain(count, order, {}) : b !== null ? plain(count, order, { r: v, g: v, b: v }) : c ? plain(count, order, { r: c[0], g: c[1], b: c[2] }) : own(f.strips, id) ?? plain(count, order, {})]; })) };
  };
  /** True: the page has something new to say. */
  const show = (): boolean => {
    if (!running || !room) return false;
    const said: Record<Id, string> = {};
    const all = running.show(project(), dressed(frame ?? { t: 0, screens: {}, strips: {}, problems: [] }));
    // What is broken comes before what is only worse than asked for.
    for (const level of ['error', 'warning'] as const) for (const p of all) if (p.output !== undefined && p.level === level) said[p.output] ??= p.text;
    const news = JSON.stringify(said) !== JSON.stringify(problems);
    problems = said;
    paper();
    return news;
  };
  let sheet: Sheet | null = null;
  const paper = () => { const s = running?.scenes?.sheet ?? null; if (s !== sheet) { sheet = s; o.sheet?.(s); } };

  const side = (): OutputsNow => {
    const all = o.monitors(), states: OutputsNow['states'] = {}, needed = running !== null || ending !== null;
    for (const s of screens()) if (shown(s.id, all)) { const text = own(unread, s.id) ?? own(problems, s.id) ?? engine.trouble ?? own(engine.refused, s.id) ?? own(unfit, s.id); if (text) states[s.id] = { state: 'problem', text }; } else if (blocked && onApp(s.id, all)) states[s.id] = { state: 'problem', text: NO_WAY };
    if (live) for (const s of strips()) { const text = own(problems, s.id) ?? engine.trouble ?? engine.owns; if (text) states[s.id] = { state: 'problem', text }; else if (engine.up) states[s.id] = { state: 'sending' }; }
    for (const t of table()) if (shown(t.id, all)) { if (tableTrouble !== null) states[t.id] = { state: 'problem', text: tableTrouble }; } else if (blocked && onApp(t.id, all)) states[t.id] = { state: 'problem', text: NO_WAY };
    return { displays: all.map(m => ({ id: m.id, name: m.name, width: m.bounds.width, height: m.bounds.height, ...(m.app && { app: true }) })), places: { ...places }, live, dark, states, wants: needed, lines: Object.fromEntries(Object.entries(lines).map(([id, l]) => [id, l.file.split(/[\\/]/).at(-1)!])) };
  };
  const tell = () => { const s = side(), t = JSON.stringify([s, covered()]); if (t !== told) { told = t; o.tell(s); } };

  const window = o.table?.(e => {
    const t = table()[0], p = t && own(places, t.id);
    if (e.kind === 'trouble') tableTrouble = e.text;
    else if (!t || !p?.open || over) return;
    else if (!e.place) { places[t.id] = { ...p, open: false }; save(); refresh(); }
    else if (p.as === 'window') { places[t.id] = { open: true, as: 'window', ...e.place }; save(); }
    tell();
  });
  const heard = (e: EngineEvent): void => {
    if (e.kind === 'place') {
      const p = own(places, e.screen);
      if (p?.as !== 'window' || !p.open || (!e.place && o.closing?.())) return;
      places[e.screen] = e.place ? { open: true, as: 'window', ...e.place } : { ...p, open: false };
      save();
      // The room engine keeps this place itself: what it knows and what we would send are the same again.
      sentTo = JSON.stringify(seats().to);
      // It may say this in the middle of `show`, so nothing is shown from here. The last window that closes ends the engine.
      if (!e.place) refresh();
    } else if (e.kind === 'state') engine = { ...engine, up: e.state === 'up', trouble: e.state === 'up' || e.state === 'starting' || e.state === 'off' ? null : e.state === 'missing' ? 'The engine that plays the outputs is not installed' : e.text, ...(e.state === 'up' && { owns: null, refused: {} }) };
    else if (e.kind === 'lamps') engine = { ...engine, owns: e.owns ? null : e.text };
    else if (e.kind === 'screens') engine = { ...engine, refused: Object.fromEntries(e.refused.map(id => [id, e.text || 'This screen cannot be opened'])) };
    else console.error('[engine]', e.text);
    tell();
  };
  /** Never two engines: both would speak to the same lamps. */
  const end = (darken: boolean): Promise<void> => {
    const r = running;
    running = null; born++; seated.clear(); sentTo = ''; engine = { up: false, trouble: null, owns: null, refused: {} }; problems = {}; blinks.clear(); lights.clear(); paper();
    if (r) ending = Promise.resolve(ending).then(() => r.stop({ dark: darken })).catch(e => console.error('[engine]', e)).then(() => { ending = null; if (!over) refresh(); });
    return ending ?? Promise.resolve();
  };
  /** After anything that may change what is open. */
  function refresh(): void {
    if (over) return;
    { const all = o.monitors(); blocked = boards().some(s => open(s.id, all) && onApp(s.id, all)) && !(o.way?.() ?? true); }
    const { to, seat } = seats(), text = JSON.stringify(to), need = Object.keys(to).length > 0 || (live && strips().length > 0);
    if (!seat) tableTrouble = null;
    window?.show(seat);
    if (!need) { if (running) void end(lit); lit = false; } else if (!running && !ending && o.engine && room) {
      sentTo = text;
      // It may speak before it is given back, and after it was left.
      const me = ++born;
      running = o.engine({ folder: path ?? o.nowhere, displays: to, on: e => { if (me === born) heard(e); } });
      give();
    } else if (running && text !== sentTo) { sentTo = text; running.displays(to); }
    if (live && running) lit = true;
    show();
    tell();
  }
  /** Its calibration file is in the document, and comes and goes with it. A place belongs to one output, not to its id: another one may get the same id later. Only the same one, back by undo, finds its place again, and closed. */
  const follow = (r: Room): boolean => {
    const was = room?.outputs, screen = (all: Room['outputs'] | undefined, id: Id) => { const x = own(all ?? {}, id); return x && x.kind !== 'strip' ? x : undefined; };
    let any = false;
    for (const id of [...lights.keys(), ...blinks.keys()]) if (!own(r.outputs, id)) { lights.delete(id); blinks.delete(id); }
    for (const id of new Set([...Object.keys(places), ...Object.keys(tests)])) if (!screen(r.outputs, id)) {
      const x = screen(was, id), p = own(places, id);
      if (x) left.set(id, { is: JSON.stringify(x), place: p ? { ...p, open: false } : null });
      delete places[id]; delete tests[id]; seated.delete(id); any = true; give();
    }
    if (was) for (const id of Object.keys(r.outputs)) { const x = screen(r.outputs, id), l = left.get(id); if (!x || !l || screen(was, id)) continue; left.delete(id); if (l.is === JSON.stringify(x)) { if (l.place) places[id] = l.place; any = true; } }
    return any;
  };
  const reset = () => { places = {}; left.clear(); tests = {}; old = o.lines?.old(path) ?? {}; readLines(true); const k = path === null ? null : o.kept(path); if (isObj(k)) for (const [id, v] of Object.entries(k)) { const p = placeOf(v); if (p) places[id] = p; } live = dark = false; const all = o.monitors(); appOn = all.find(m => m.app)?.id ?? null; noSurprise(all); };

  return {
    /** `again`: the same project, after only the window of the app has died. The room never stopped. */
    opened(n: number, to: string | null, again: boolean) {
      session = n; lights.clear();
      if (again && same(to, path)) return;
      if (running) void end(lit);
      lit = false; path = to; room = null; frame = null; reset(); refresh();
    },
    /** It has a new folder, with its films. */
    moved(to: string) { if (same(to, path)) return; path = to; save(); if (Object.keys(old).length) o.lines?.keep(to, structuredClone(old)); readLines(true); if (running) void end(lit); },
    room(n: number, r: Room) { if (n !== session) return; const changed = follow(r); room = r; readLines(false); refresh(); if (changed) save(); },
    /** The hidden page: it painted; it has drawn by the sheet `n`; it is gone. */
    painted(p: Painted) { if (running?.scenes) running.scenes.painted(p); else p.release(); }, drew(n: number) { running?.scenes?.drew(n); }, unpainted() { running?.scenes?.closed(); },
    get sheet() { return sheet; },
    frame(n: number, f: RoomFrame) { if (n !== session) return; frame = f; if (show()) tell(); },
    act(n: number, a: OutputAct) {
      if (n !== session) return;
      const x = 'output' in a ? own(room?.outputs ?? {}, a.output) : undefined;
      if ('output' in a && !x) return;
      if (a.do === 'place') {
        const p = placeOf(a.place);
        if (!p || x!.kind === 'strip') return;
        // One monitor shows one output.
        if (p.open && p.as === 'full') for (const [id, q] of Object.entries(places)) if (id !== a.output && q.open && q.as === 'full' && q.display === p.display) places[id] = { ...q, open: false };
        places[a.output] = p; refresh(); save();
      } else if (a.do === 'live') { live = a.on === true; if (!live) lights.clear(); refresh(); }
      else if (a.do === 'dark') { dark = a.on === true; give(); refresh(); }
      else if (a.do === 'test') {
        const t = a.test, png = t?.png;
        if (x!.kind !== 'screen' || (t && !(png instanceof Uint8Array && png.length < 3e7))) return;
        delete tests[a.output];
        if (png && o.test) tests[a.output] = { path: o.test(png), ...(typeof t!.over === 'number' && Number.isFinite(t!.over) && { over: Math.min(1, Math.max(0, t!.over)) }), ...(typeof t!.piece === 'string' && { piece: t!.piece }) };
        give(); show(); tell();
      }
      else if (a.do === 'identify' && x!.kind === 'table') window?.identify();
      else if (a.do === 'front' && x!.kind === 'table') window?.front();
      else if (a.do === 'identify') { blinks.set(a.output, now()); show(); }
      else if (a.do === 'front') running?.front(a.output);
      else if (a.do === 'light') { if (a.rgb && live && x!.kind === 'strip' && a.rgb.length === 3 && a.rgb.every(Number.isFinite)) lights.set(a.output, a.rgb); else lights.delete(a.output); show(); }
    },
    /** Something in `assets` is new, or gone: a calibration file that was missing may be back. */
    files(n: number, all: readonly string[]) {
      if (n !== session || !Object.values(lines).some(l => l.root !== null && all.some(f => fold(l.file) === fold(f) || fold(l.file).startsWith(`${fold(f)}/`)))) return;
      readLines(true); show(); tell();
    },
    /** A monitor came or went, or the window of the app is on another one. */
    monitors() {
      const all = o.monitors(), now = JSON.stringify(all.map(m => m.bounds)), on = all.find(m => m.app)?.id ?? null;
      if (on !== appOn) { appOn = on; if (noSurprise(all)) save(); }
      if (now !== desk) { desk = now; seated.clear(); }
      refresh();
    },
    /** One output covers the window of the app, and nothing of it can be clicked. */
    covered,
    /** The way out. */
    uncover() { const all = o.monitors(); for (const s of boards()) if (onApp(s.id, all)) places[s.id] = { ...places[s.id]!, open: false }; refresh(); save(); },
    /** For a window that has just begun: it knows nothing yet. */
    hello() { told = ''; if (Object.keys(tests).length) { tests = {}; give(); show(); } tell(); },
    async stop() { over = true; window?.show(null); const e = end(lit); await Promise.race([e, new Promise(r => setTimeout(r, 3000))]); },
  };
}
