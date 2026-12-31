// The outputs of the room on THIS PC: which screen is a window or a whole monitor, whether the lamps are on, and the engine that plays them.
// The table has the same places and the same rules; only a window of this app shows it (table.ts), and no engine.
// It runs in the main process, so the room goes on when the window of the app dies. No Electron here: a test gives false monitors and a false engine.
import type { Id, Layer, Line, Output, Project, RoomFrame, SendBy } from '@artlux/ix-contracts';
import type { Calibration, EngineEvent, Painted, Place, Rect, RoomEngine, Sheet } from '@artlux/ix-engine';
import { inputsOf, litLight, sentNames } from '@artlux/ix-contracts';
import { atRest, dimmed, isLamps } from '@artlux/ix-room';
import type { Lamps } from '@artlux/ix-room';
import { isShown } from '@artlux/ix-canvas/room';
import type { ScreenPlace } from '@artlux/ix-canvas/room';
import type { OutputAct, OutputsNow } from '../preload/bridge.ts';
import type { Sent } from './feeds.ts';
import { fold } from './os.ts';
import { isPort } from './lights.ts';
import type { createTouch, Fingers } from './touch.ts';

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
  engine: ((o: { folder: string; numbers?: { n: number }; displays: Record<Id, Place>; on: (e: EngineEvent) => unknown }) => RoomEngine) | null;
  /** For a project without a folder: there are no films in it. */
  nowhere: string;
  kept: (path: string) => unknown; keep: (path: string, places: Record<Id, ScreenPlace>) => void;
  /** The calibration files of the screens. The document names them; `old`: what this PC knows of a project from before they were in it, and `keep` for its new folder. `ready`: `root` null: the file is anywhere on this PC. A text: why not. */
  lines?: { old: (path: string | null) => Record<Id, Line>; keep: (path: string, lines: Record<Id, Line>) => void; ready: (l: Line, root: string | null) => Calibration | string };
  /** The DMX boxes on USB: the serial port of each, by the name it has in a room. They belong to this PC, as its monitors do. */
  ports?: { of: () => Record<string, string>; set: (box: string, port: string | null) => void };
  /** Writes a test picture, and says where: each one in a file of its own, because the engine keeps a picture by its path. */
  test?: (png: Uint8Array) => string;
  /** Why no picture can go out as NDI here. Null or absent: it can. */
  ndi?: string | null;
  /** What goes to other programs (NDISender, SpoutSender). `engine`: another one, beside that of the screens: it draws them and has no windows and no lamps. `follow`: the sheet of the one of the screens, while that says one. `no`: why a way does not work here. `end`: nothing goes out any more, at once. */
  send?: { engine: (o: { folder: string; numbers: { n: number }; follow: () => Sheet | null; on: (e: EngineEvent) => unknown }) => RoomEngine; no: Partial<Record<SendBy, string>>; end: () => void };
  /** Nothing shows this test picture any more. Without this a long day of mapping fills the disk. */
  untest?: (path: string) => void;
  tell: (now: OutputsNow) => void;
  /** The sound goes with the light of the room: to nothing (0) or back (1), in `ms`. It is not Mute: the piece goes on unheard, and nothing begins anew. */
  hush?: (to: number, ms: number) => void;
  /** What the hidden page has to draw for the outputs (studio.ts). Null: nothing. */
  sheet?: (s: Sheet | null) => void;
  /** Is there a key that brings the app back from behind a screen? Without one its monitor is not covered. */
  way?: () => boolean;
  /** The app is being closed, with Windows or without: a window that goes now was not closed by the author. */
  closing?: () => boolean;
  now?: () => number;
  /** The fingers on the screens of the project `n`, each time they change. `touch`: who works out what lies under them. */
  touch?: typeof createTouch; fingers?: (n: number, f: Fingers) => void;
}
/** Of the title bar of a window, that stands above its picture. */
const NO_WAY = 'Another program uses the key Escape, and only that key would bring this app back. Choose another monitor, or a window';
/** So long the window of before stays under the one that takes its place. */
const UNDER = 1500;
/** Ms. Blackout at the desk cuts the picture at once. A sound that is cut clicks and frightens. */
const HUSH = 400;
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
const equal = (a: Rect, b: Rect) => (['x', 'y', 'width', 'height'] as const).every(k => Math.abs(a[k] - b[k]) <= 2);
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
  let engine: { up: boolean; /** There is none, and none will come. */ none?: boolean; trouble: string | null; owns: string | null; refused: Record<Id, string> } = { up: false, trouble: null, owns: null, refused: {} }, problems: Record<Id, string> = {};
  /** The places of the screens that were removed. */
  const left = new Map<Id, { is: string; place: ScreenPlace | null }>();
  let old: Record<Id, Line> = {}, lines: Record<Id, Line & { root: string | null }> = {}, linesAre = '{}', ready: Record<Id, Calibration> = {}, tests: Record<Id, { path: string; over?: number; piece?: string; whole?: true }> = {}, /** Why a test picture or a calibration file is not used. */ unfit: Record<Id, string> = {};
  // While a show plays (stage.ts), projects come and go and the windows stay. The engine knows a window by a name, and two projects may give one name to two places, or two names to one place: so here a window has a name of its own.
  let holding = false, made = 0, as = new Map<Id, Id>(), /** What the engine has open, by those names. */ stands: Record<Id, Place> = {}, /** Of these, the ones that the project of now has no output for: black. */ held: Record<Id, Place> = {}, /** Of those, the ones that go in a moment. */ leaving = new Set<Id>(), /** The table of the show, while a project has none. */ heldSeat: TableShow | null = null, /** Where the last project of the show had it. */ lastSeat: TableShow | null = null;
  /** 1: the room as it is; 0: black. */
  let level = 1, fading: { from: number; to: number; at: number; ms: number; done: (() => void)[]; timer: ReturnType<typeof setInterval> } | null = null;
  const nameOf = (id: Id): Id => { if (!holding) return id; let n = as.get(id); if (n === undefined) as.set(id, n = isLamps(room?.outputs[id]) ? `lamps~${id}` : `show~${++made}`); return n; };
  const idOf = (name: Id): Id | undefined => (holding ? [...as].find(([, n]) => n === name)?.[0] : name);
  const named = <T>(r: Record<Id, T>): Record<Id, T> => (holding ? Object.fromEntries(Object.entries(r).map(([id, x]) => [nameOf(id), x])) : r);
  const unnamed = <T>(r: Record<Id, T>): Record<Id, T> => (holding ? Object.fromEntries(Object.entries(r).flatMap(([n, x]) => { const id = idOf(n); return id === undefined ? [] : [[id, x]]; })) : r);
  const /** Of the sheets of both. */ numbers = { n: 0 };
  /** Beside `running`: the one for other programs, and what is heard of it. `by`: how it goes with each name. */
  const out: { running: RoomEngine | null; born: number; ending: Promise<void> | null; trouble: string | null; problems: Record<Id, string>; by: Map<string, string | null>; stub: { room: Room; is: Project } | null } = { running: null, born: 0, ending: null, trouble: null, problems: {}, by: new Map(), stub: null };
  const lights = new Map<Id, { rgb: [number, number, number]; /** This one of the row. */ at?: number }>(), blinks = new Map<Id, number>();

  const screens = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (x.kind === 'screen' && x.width >= 1 && x.height >= 1 ? [{ id, ...x }] : []));
  /** Its size in mm is its shape: a window needs no more. */
  const table = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (o.table && x.kind === 'table' && x.widthMm >= 1 && x.heightMm >= 1 ? [{ id, name: x.name, width: x.widthMm, height: x.heightMm }] : [])).slice(0, 1);
  /** Everything that has a place on this PC. */
  const boards = () => [...screens(), ...table()];
  const strips = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (isLamps(x) ? [{ id, is: x }] : []));
  const senders = () => Object.entries(room?.outputs ?? {}).flatMap(([id, x]) => (x.kind === 'sender' ? [{ id, ...x }] : []));
  /** Those that go out now, by the names that others see. */
  const sends = (): Record<Id, { by: SendBy; name: string }> => { if (!live || !o.send || !room) return {}; const names = { ndi: sentNames(room.outputs, 'ndi'), spout: sentNames(room.outputs, 'spout') }; return Object.fromEntries(senders().filter(s => !o.send!.no[s.by]).map(s => [s.id, { by: s.by, name: names[s.by][s.id]! }])); };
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
  const onDesk = (r: Rect, full: boolean, all: Monitor[]) => full && all.some(m => m.app && equal(m.bounds, r));
  const covered = (): boolean => { const all = o.monitors(); return Object.values(held).some(p => onDesk(p, !p.window, all)) || (heldSeat !== null && onDesk(heldSeat.place, heldSeat.full !== null, all)) || table().some(t => shown(t.id, all) && onApp(t.id, all)) || running !== null && engine.up && screens().some(s => own(engine.refused, s.id) === undefined && shown(s.id, all) && onApp(s.id, all)); };
  /** A copy: after *Save As* the places of the old project stay as they were. */
  const save = () => { if (path !== null) o.keep(path, structuredClone(places)); };
  const untested = (id: Id) => { const t = own(tests, id); if (t) o.untest?.(t.path); delete tests[id]; };
  /** The engine wants the whole list each time, and forgets it when it ends. A test picture lies over everything, so a blackout takes it away. */
  const give = () => { const r = running; if (r) unfit = { ...unread, ...unnamed(r.calibrations(named(ready))), ...unnamed(r.aids(dark ? {} : named(tests))) }; };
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

  /** To the network only with *Send to the room*, and only where it can. */
  const quiet = (x: Output): Output => { if (x.kind !== 'screen' || !x.ndi || (live && !o.ndi)) return x; const { ndi: _, ...rest } = x; return rest; };
  /** What the engine is told of the project: its outputs, and the lamps only once they may be lit. */
  const project = (): Project => {
    if (stub?.room !== room || stub.live !== live) {
      const outputs: Room['outputs'] = named(Object.fromEntries(Object.entries(room!.outputs).filter(([, x]) => (isLamps(x) ? live : !holding || x.kind === 'screen')).map(([id, x]) => [id, quiet(x)])));
      for (const [id, p] of Object.entries(held)) outputs[id] = { kind: 'screen', name: ' ', width: p.width, height: p.height };
      stub = { room: room!, live, is: { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { ...room!, outputs } } };
    }
    return stub.is;
  };
  /** The senders, as screens without a window. */
  const outProject = (): Project => {
    if (out.stub?.room !== room) out.stub = { room: room!, is: { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { ...room!, outputs: Object.fromEntries(senders().map(s => [s.id, { kind: 'screen' as const, name: s.name, width: s.width, height: s.height }])) } } };
    return out.stub.is;
  };
  const outFrame = (f: RoomFrame): RoomFrame => {
    const mine = sends(), need = new Set<string>(), screens = Object.fromEntries(senders().map(({ id }) => { const has = own(mine, id) ? own(f.screens, id) ?? [] : [], b = blink(id); for (const { picture: p } of has) if (p.kind === 'scene') need.add(`${p.run}/${p.node}`); return [id, dark ? [] : under(b !== null ? white(b) : has)]; }));
    return { t: f.t, screens, strips: {}, scenes: (f.scenes ?? []).filter(s => need.has(s.key)), problems: [] };
  };
  const white = (on: boolean): Layer[] => [{ key: 'fill:identify', picture: { kind: 'fill', colour: on ? { r: 1, g: 1, b: 1 } : { r: 0, g: 0, b: 0 } }, opacity: 1 }];
  const blink = (id: Id) => { const t = blinks.get(id); return t === undefined ? null : Math.floor((now() - t) / BLINK) % 2 === 0; };
  /** Black that comes over everything. */
  const veil = (): Layer[] => (level < 1 ? [{ key: 'fill:veil', picture: { kind: 'fill', colour: { r: 0, g: 0, b: 0 } }, opacity: 1 - level }] : []), under = (l: Layer[]) => { const v = l.length ? veil() : []; return v.length ? [...l, ...v] : l; };
  const dressed = (f: RoomFrame): RoomFrame => {
    const plain = (count: number, order: string, c: Record<string, number>) => Array.from({ length: count * 3 }, (_, i) => Math.round(255 * Math.min(1, Math.max(0, c[order[i % 3]!] ?? 0))));
    /** All in one colour. Of a light only what gives light: its head stays where it is. */
    const all = (x: Lamps, bytes: number[], [r, g, b]: readonly number[], at?: number) => (x.kind === 'light' ? litLight(x, bytes, { r: r!, g: g!, b: b! }, at) : plain(x.count, x.order, { r: r!, g: g!, b: b! }));
    /** What the page sent, and for a light only if it was made for the mode of now: in another one each byte means something else. */
    const bytesOf = (id: Id, x: Lamps) => { const has = own(f.strips, id); return x.kind === 'strip' ? has ?? plain(x.count, x.order, {}) : has?.length === atRest(x).length ? has : atRest(x); };
    // The objects of a screen have pictures of their own, and its place in `screens` is empty. Left out: dark.
    const { pieces, ...rest } = f, objects = screens().flatMap(({ id, pieces: all }) => { const has = own(pieces ?? {}, id), b = blink(id); return dark || !all ? [] : [[id, b !== null ? Object.fromEntries(inputsOf(all).map(k => [k, white(b)])) : has ?? {}] as const]; });
    // A strip that reads no picture is only its bytes.
    const less = (id: Id, x: Lamps, l: number[]) => (level < 1 && !own(f.sampled ?? {}, id)?.layers.length ? dimmed(x, l, level) : l);
    const whole: RoomFrame = { ...rest, ...objects.length && { pieces: Object.fromEntries(objects.map(([id, all]) => [id, level < 1 ? Object.fromEntries(Object.entries(all).map(([k, l]) => [k, under(l)])) : all])) },
      // What only goes to other programs is not drawn before it goes there.
      ...f.scenes && !out.running && { scenes: f.scenes.filter(s => !s.sent) },
      screens: Object.fromEntries(screens().map(({ id }) => { const b = blink(id); return [id, dark ? [] : under(b !== null ? white(b) : own(f.screens, id) ?? [])]; })),
      // A picture lies over the colours below: it would shine through a blackout, and hide a test.
      sampled: dark ? {} : Object.fromEntries(Object.entries(f.sampled ?? {}).filter(([id]) => blink(id) === null && !lights.has(id)).map(([id, s]) => [id, level < 1 ? { ...s, layers: under(s.layers) } : s])),
      strips: Object.fromEntries(strips().map(({ id, is }) => { const b = blink(id), c = lights.get(id), has = bytesOf(id, is); return [id, dark || b === false ? dimmed(is, is.kind === 'strip' ? plain(is.count, is.order, {}) : has, 0) : b ? all(is, has, [1, 1, 1]) : c ? all(is, has, c.rgb, c.at) : less(id, is, has)]; })) };
    return holding ? { ...whole, screens: named(whole.screens), strips: named(whole.strips), ...whole.sampled && { sampled: named(whole.sampled) }, ...whole.pieces && { pieces: named(whole.pieces) } } : whole;
  };
  /** True: the page has something new to say. */
  const show = (): boolean => {
    fadeOn();
    for (const [id, t] of blinks) if (now() - t > IDENTIFY) blinks.delete(id);
    if (!room) return false;
    // First that of the screens: the other one looks where its pictures stand.
    const a = showRoom(), b = showOut();
    paper();
    return a || b;
  };
  const showOut = (): boolean => {
    if (!out.running) return false;
    const said: Record<Id, string> = {};
    for (const p of out.running.show(outProject(), outFrame(frame ?? { t: 0, screens: {}, strips: {}, problems: [] }))) if (p.output !== undefined && (p.level === 'error' || p.level === 'warning')) said[p.output] ??= p.text;
    const news = JSON.stringify(said) !== JSON.stringify(out.problems);
    out.problems = said;
    return news;
  };
  const showRoom = (): boolean => {
    if (!running) return false;
    const said: Record<Id, string> = {};
    const all = running.show(project(), dressed(frame ?? { t: 0, screens: {}, strips: {}, problems: [] }));
    // What is broken comes before what is only worse than asked for.
    for (const level of ['error', 'warning'] as const) for (const p of all) { const id = p.output === undefined || p.level !== level ? undefined : idOf(p.output); if (id !== undefined) said[id] ??= p.text; }
    const news = JSON.stringify(said) !== JSON.stringify(problems);
    problems = said;
    return news;
  };
  let sheet: Sheet | null = null;
  const touch = o.touch?.(f => o.fingers?.(session, f));
  const paper = () => { const s = running?.scenes?.sheet ?? out.running?.scenes?.sheet ?? null; if (s !== sheet) { sheet = s; o.sheet?.(s); } };

  const side = (): OutputsNow => {
    const all = o.monitors(), states: OutputsNow['states'] = {}, needed = running !== null || ending !== null || out.running !== null || out.ending !== null;
    for (const s of screens()) if (shown(s.id, all)) { const text = own(unread, s.id) ?? own(problems, s.id) ?? engine.trouble ?? own(engine.refused, s.id) ?? own(unfit, s.id); if (text) states[s.id] = { state: 'problem', text }; } else if (blocked && onApp(s.id, all)) states[s.id] = { state: 'problem', text: NO_WAY };
    if (live) for (const s of strips()) { const text = own(problems, s.id) ?? engine.trouble ?? engine.owns; if (text) states[s.id] = { state: 'problem', text }; else if (engine.up) states[s.id] = { state: 'sending' }; }
    if (live) { const mine = sends(); for (const s of senders()) { const m = own(mine, s.id), how = m && out.by.get(`${m.by} ${m.name}`), text = o.send?.no[s.by] ?? own(out.problems, s.id) ?? out.trouble ?? how; if (text) states[s.id] = { state: 'problem', text }; else if (how === null) states[s.id] = { state: 'sending' }; } }
    for (const t of table()) if (shown(t.id, all)) { if (tableTrouble !== null) states[t.id] = { state: 'problem', text: tableTrouble }; } else if (blocked && onApp(t.id, all)) states[t.id] = { state: 'problem', text: NO_WAY };
    return { displays: all.map(m => ({ id: m.id, name: m.name, width: m.bounds.width, height: m.bounds.height, ...(m.app && { app: true }) })), places: { ...places }, live, dark, states, wants: needed, lines: Object.fromEntries(Object.entries(lines).map(([id, l]) => [id, l.file.split(/[\\/]/).at(-1)!])), ports: o.ports?.of() ?? {}, ...(o.ndi && { noNdi: o.ndi }), ...(o.send && Object.keys(o.send.no).length && { noSend: o.send.no }) };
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
    if (e.kind === 'fingers') {
      const id = idOf(e.screen), s = id === undefined ? undefined : screens().find(x => x.id === id);
      // On a dark screen there is nothing to touch, and a screen that only says its name has no picture of the piece.
      if (s && !dark && level > 0.5 && !blinks.has(s.id)) touch?.heard(e.screen, s.id, room!.outputs[s.id] as typeof s, own(ready, s.id), e.points, e.ups); else touch?.none(e.screen, e.points);
      return;
    }
    if (e.kind === 'place') {
      const id = idOf(e.screen); if (!e.place) touch?.gone(e.screen);
      if (e.place) { if (own(stands, e.screen)) stands = { ...stands, [e.screen]: { ...e.place, window: true } }; } else if (!o.closing?.()) { const { [e.screen]: _, ...rest } = stands; stands = rest; }
      // A window that is only kept black.
      if (id === undefined) { if (own(held, e.screen)) { if (e.place) held[e.screen] = { ...e.place, window: true }; else if (!o.closing?.()) delete held[e.screen]; sentTo = JSON.stringify(engineSeats(seats().to)); stub = null; } return; }
      const p = own(places, id);
      if (p?.as !== 'window' || !p.open || (!e.place && o.closing?.())) return;
      places[id] = e.place ? { open: true, as: 'window', ...e.place } : { ...p, open: false };
      save();
      // The room engine keeps this place itself: what it knows and what we would send are the same again.
      sentTo = JSON.stringify(engineSeats(seats().to));
      // It may say this in the middle of `show`, so nothing is shown from here. The last window that closes ends the engine.
      if (!e.place) refresh();
    } else if (e.kind === 'state') { if (e.state !== 'up') touch?.gone(); engine = { ...engine, up: e.state === 'up', none: e.state === 'missing' || e.state === 'refused', trouble: e.state === 'up' || e.state === 'starting' || e.state === 'off' ? null : e.state === 'missing' ? 'The engine that plays the outputs is not installed' : e.text, ...(e.state === 'up' && { owns: null, refused: {} }) }; }
    else if (e.kind === 'lamps') engine = { ...engine, owns: e.owns ? null : e.text };
    else if (e.kind === 'screens') engine = { ...engine, refused: Object.fromEntries(e.refused.flatMap(n => { const id = idOf(n); return id === undefined ? [] : [[id, e.text || 'This screen cannot be opened']]; })) };
    else console.error('[engine]', e.text);
    tell();
  };
  /** Never two engines: both would speak to the same lamps. */
  const end = (darken: boolean): Promise<void> => {
    const r = running; touch?.gone();
    running = null; born++; seated.clear(); sentTo = ''; stands = {}; engine = { up: false, trouble: null, owns: null, refused: {} }; problems = {}; blinks.clear(); lights.clear(); paper();
    if (r) ending = Promise.resolve(ending).then(() => r.stop({ dark: darken })).catch(e => console.error('[engine]', e)).then(() => { ending = null; if (!over) refresh(); });
    return ending ?? Promise.resolve();
  };
  const endOut = (): Promise<void> => {
    const r = out.running; out.running = null; out.born++; out.trouble = null; out.problems = {}; out.by.clear(); paper();
    if (r) { o.send!.end(); out.ending = Promise.resolve(out.ending).then(() => r.stop()).catch(e => console.error('[senders]', e)).then(() => { out.ending = null; if (!over) refresh(); }); }
    return out.ending ?? Promise.resolve();
  };
  /** It runs while something can go out. */
  const refreshOut = () => {
    const mine = sends();
    if (!Object.keys(mine).length) { if (out.running) void endOut(); return; }
    if (!out.running) {
      if (out.ending) return;
      const me = ++out.born;
      out.running = o.send!.engine({ folder: path ?? o.nowhere, numbers, follow: () => running?.scenes?.sheet ?? null, on: e => {
        if (me !== out.born) return;
        if (e.kind === 'state') { out.trouble = e.state === 'up' || e.state === 'starting' || e.state === 'off' ? null : e.state === 'missing' ? 'A part of the app is missing. Install the app again' : e.text; tell(); } else if (e.kind === 'problem' || e.kind === 'failed') console.error('[senders]', e.text);
      } });
    }
    out.running.sends?.(mine);
    const names = new Set(Object.values(mine).map(m => `${m.by} ${m.name}`)); for (const k of out.by.keys()) if (!names.has(k)) out.by.delete(k);
  };
  const engineSeats = (to: Record<Id, Place>): Record<Id, Place> => ({ ...named(to), ...held });
  /** The clock of a fade goes on also when no image comes: the page that makes them may just have died. */
  const fadeOn = () => { const f = fading; if (!f) return; const k = f.ms > 0 ? Math.min(1, (now() - f.at) / f.ms) : 1; level = f.from + (f.to - f.from) * k; if (k >= 1) { level = f.to; clearInterval(f.timer); fading = null; for (const d of f.done) d(); } };
  let hush = 1;
  /** What is heard: nothing on Blackout, else what the fade of a show leads to. */
  const hushes = (ms: number) => { const to = dark ? 0 : fading?.to ?? level; if (to !== hush) { hush = to; o.hush?.(to, ms); } };
  const unheld = () => { holding = false; as = new Map(); held = {}; leaving.clear(); heldSeat = lastSeat = null; stub = null; if (fading) { clearInterval(fading.timer); const { done } = fading; fading = null; for (const d of done) d(); } level = 1; };
  /** After anything that may change what is open. */
  function refresh(): void {
    if (over) return;
    { const all = o.monitors(); blocked = boards().some(s => open(s.id, all) && onApp(s.id, all)) && !(o.way?.() ?? true); }
    const { to: outs, seat } = seats(), to = engineSeats(outs), text = JSON.stringify(to), need = Object.keys(to).length > 0 || (live && strips().length > 0) || (holding && running !== null);
    if (!seat) tableTrouble = null; else if (holding) { lastSeat = seat; heldSeat = null; }
    window?.show(seat ?? heldSeat);
    if (!need) { if (running) void end(lit); lit = false; } else if (!running && !ending && o.engine && room) {
      sentTo = text; stands = to;
      // It may speak before it is given back, and after it was left.
      const me = ++born;
      running = o.engine({ folder: path ?? o.nowhere, numbers, displays: to, on: e => { if (me === born) heard(e); } });
      running.ports?.(o.ports?.of() ?? {}); give();
    } else if (running && text !== sentTo) { sentTo = text; stands = to; running.displays(to); }
    if (live && running) lit = true;
    refreshOut();
    hushes(HUSH);
    show();
    tell();
  }
  /** Its calibration file is in the document, and comes and goes with it. A place belongs to one output, not to its id: another one may get the same id later. Only the same one, back by undo, finds its place again, and closed. */
  const follow = (r: Room): boolean => {
    const was = room?.outputs, screen = (all: Room['outputs'] | undefined, id: Id) => { const x = own(all ?? {}, id); return isLamps(x) ? undefined : x; };
    let any = false;
    for (const id of [...lights.keys(), ...blinks.keys()]) if (!own(r.outputs, id)) { lights.delete(id); blinks.delete(id); }
    for (const id of new Set([...Object.keys(places), ...Object.keys(tests)])) if (!screen(r.outputs, id)) {
      const x = screen(was, id), p = own(places, id);
      if (x) left.set(id, { is: JSON.stringify(x), place: p ? { ...p, open: false } : null });
      delete places[id]; untested(id); seated.delete(id); any = true; give();
    }
    if (was) for (const id of Object.keys(r.outputs)) { const x = screen(r.outputs, id), l = left.get(id); if (!x || !l || screen(was, id)) continue; left.delete(id); if (l.is === JSON.stringify(x)) { if (l.place) places[id] = l.place; any = true; } }
    return any;
  };
  /** `sent`: a show plays, and all of it goes to the room. */
  /** Of the project of the author, while a show has the room: one that was never saved has them nowhere else. */
  let aside: { n: number; path: string | null; places: Record<Id, ScreenPlace>; old: Record<Id, Line> } | null = null;
  const putAside = () => { if (session >= 0) aside = { n: session, path, places: structuredClone(places), old: structuredClone(old) }; };
  const reset = (sent = false) => { places = {}; left.clear(); Object.keys(tests).forEach(untested); old = o.lines?.old(path) ?? {}; readLines(true); const k = path === null ? null : o.kept(path); if (isObj(k)) for (const [id, v] of Object.entries(k)) { const p = placeOf(v); if (p) places[id] = p; } live = sent; dark = false; const all = o.monitors(); appOn = all.find(m => m.app)?.id ?? null; noSurprise(all); };

  return {
    /** `again`: the same project, after only the window of the app has died. The room never stopped. */
    opened(n: number, to: string | null, again: boolean) {
      touch?.away(); session = n; lights.clear();
      if (again && same(to, path)) return;
      unheld();
      if (running) void end(lit);
      if (out.running) void endOut();
      lit = false; path = to; room = null; frame = null; reset();
      // Another project has come: nobody asks for these any more. Between a show and the project there is none for a moment.
      if (aside && n >= 0) { if (aside.n === n) { places = aside.places; if (Object.keys(aside.old).length) { old = aside.old; readLines(true); } } aside = null; }
      refresh();
    },
    /**
     * The next project of a show, or none (`r`: no outputs). The engine stays, and so does each window: the next project gets the one that stands where it wants one, what it has no output for stays black, and only what stands nowhere yet is opened.
     * `first`: what was open before belongs to the editor, and is not kept. The room is told here and not by the page: nothing of the old one may be seen in between, not even when that page has just died.
     */
    swap(n: number, to: string | null, r: Room, first: boolean) {
      const before = { ...stands, ...held }, whose = new Map(holding ? [...as].map(([id, name]) => [name, id]) : Object.keys(stands).map(id => [id, id])), maps = Object.fromEntries(Object.entries(ready).map(([id, c]) => [nameOf(id), c.key])), night = dark, was = level;
      if (first) { putAside(); unheld(); level = was; }
      leaving.clear();
      touch?.away(); session = n; lights.clear(); blinks.clear(); seated.clear(); path = to; frame = null; problems = {}; engine = { ...engine, refused: {} }; as = new Map(); held = {}; holding = true; room = r;
      // Nothing is told to the engine before all of it is known.
      const old = running; running = null; reset(true); dark = night; running = old;
      const { to: want, seat } = seats(), free = new Map(Object.entries(before));
      const take = (id: Id, fits: (name: Id, p: Place) => boolean) => {
        const hit = as.has(id) ? undefined : [...free].find(([name, p]) => !p.window === !want[id]!.window && fits(name, p));
        if (!hit) return;
        const [name, p] = hit, x = r.outputs[id]; free.delete(name);
        if (x?.kind !== 'screen' || x.pieces || maps[name] === own(ready, id)?.key) { as.set(id, name); return; }
        // For another calibration file the engine closes a window and opens it anew. So the new one opens over it, and the old one goes when nobody sees it any more.
        nameOf(id); held[name] = p; leaving.add(name); setTimeout(() => { if (leaving.delete(name)) { delete held[name]; stub = null; refresh(); } }, UNDER);
      };
      for (const id of Object.keys(want)) take(id, (_name, p) => equal(p, want[id]!));
      for (const id of Object.keys(want)) if (want[id]!.window) take(id, name => whose.get(name) === id);
      const taken: Rect[] = [...Object.values(want).filter(p => !p.window), ...(seat && seat.full !== null ? [seat.place] : [])], away = (p: Rect, full: boolean) => full && taken.some(t => equal(t, p));
      if (!first) { for (const [name, p] of free) if (!away(p, !p.window)) held[name] = p; heldSeat = !seat && lastSeat && !away(lastSeat.place, lastSeat.full !== null) ? lastSeat : null; }
      stub = null; running?.folder(path ?? o.nowhere); out.running?.folder(path ?? o.nowhere); out.problems = {}; give(); refresh();
    },
    /** To black (0) or back to the picture (1): screens and lamps. Done when it is there, whether an engine runs or not. */
    fade(to: number, ms: number): Promise<void> {
      fadeOn();
      return new Promise(done => {
        const others = fading?.done ?? [], step = () => { fadeOn(); if (show()) tell(); };
        if (fading) clearInterval(fading.timer);
        fading = { from: level, to, at: now(), ms: ms * Math.abs(to - level), done: [...others, done], timer: setInterval(step, 16) };
        hushes(fading.ms);
        step();
      });
    },
    /** What cannot be seen yet of the last image, for a log. Empty: all is there, or there is no engine that would show it. */
    waits: (): readonly string[] => (running && !engine.none ? frame ? running.waits : ['the first image'] : ending ? ['the engine'] : []),
    /** Of a show: everything black, until it is said otherwise. */
    dark(on: boolean) { if (dark === on) return; dark = on; give(); refresh(); },
    /** Its first save ended while the show plays. */
    asideMoved(to: string) { if (!aside || same(to, aside.path)) return; aside.path = to; o.keep(to, structuredClone(aside.places)); if (Object.keys(aside.old).length) o.lines?.keep(to, structuredClone(aside.old)); },
    /** It has a new folder, with its films. */
    moved(to: string) { if (same(to, path)) return; path = to; save(); if (Object.keys(old).length) o.lines?.keep(to, structuredClone(old)); readLines(true); if (running) void end(lit); if (out.running) void endOut(); },
    room(n: number, r: Room) { if (n !== session) return; const changed = follow(r); room = r; readLines(false); refresh(); if (changed) save(); },
    /** The hidden page: it painted; it has drawn by the sheet `n`; it is gone. */
    painted(p: Painted) { if (running?.scenes) running.scenes.painted(p); else p.release(); }, drew(n: number) { running?.scenes?.drew(n); out.running?.scenes?.drew(n); }, unpainted() { running?.scenes?.closed(); out.running?.scenes?.closed(); },
    /** The page that draws for other programs has an image of the hidden page; it is gone, and its images with it. */
    paintedOut(p: Painted) { if (out.running?.scenes) out.running.scenes.painted(p); else p.release(); }, unpaintedOut() { out.running?.scenes?.closed(); },
    /** How it goes with a picture for another program. */
    sent(s: Sent) { if (!out.running) return; if (s.name === null) { for (const k of [...out.by.keys()]) if (k.startsWith(`${s.by} `)) out.by.delete(k); } else if (s.why !== null || s.n > 0) out.by.set(`${s.by} ${s.name}`, s.why); tell(); },
    get sheet() { return sheet; }, /** *Send to the room* is on. */ get live() { return live; }, get hush() { return hush; },
    frame(n: number, f: RoomFrame) { if (n !== session) return; frame = f; if (show()) tell(); },
    act(n: number, a: OutputAct) {
      if (n !== session) return;
      const x = 'output' in a ? own(room?.outputs ?? {}, a.output) : undefined;
      if ('output' in a && !x) return;
      if (a.do === 'place') {
        const p = placeOf(a.place);
        if (!p || isLamps(x) || x!.kind === 'sender') return;
        // One monitor shows one output.
        if (p.open && p.as === 'full') for (const [id, q] of Object.entries(places)) if (id !== a.output && q.open && q.as === 'full' && q.display === p.display) places[id] = { ...q, open: false };
        places[a.output] = p; refresh(); save();
      } else if (a.do === 'live') { live = a.on === true; if (!live) lights.clear(); refresh(); }
      else if (a.do === 'port') { if (typeof a.box === 'string' && a.box && a.box.length <= 100 && (a.port === null || isPort(a.port))) { o.ports?.set(a.box, a.port); running?.ports?.(o.ports?.of() ?? {}); show(); tell(); } }
      else if (a.do === 'dark') { dark = a.on === true; give(); refresh(); }
      else if (a.do === 'test') {
        const t = a.test, png = t?.png;
        if (x!.kind !== 'screen' || (t && !(png instanceof Uint8Array && png.length < 3e7))) return;
        untested(a.output);
        if (png && o.test) tests[a.output] = { path: o.test(png), ...(typeof t!.over === 'number' && Number.isFinite(t!.over) && { over: Math.min(1, Math.max(0, t!.over)) }), ...(typeof t!.piece === 'string' && { piece: t!.piece }), ...(t!.whole === true && { whole: true as const }) };
        give(); show(); tell();
      }
      else if (a.do === 'identify' && x!.kind === 'table') window?.identify();
      else if (a.do === 'front' && x!.kind === 'table') window?.front();
      else if (a.do === 'identify') { blinks.set(a.output, now()); show(); }
      else if (a.do === 'front') running?.front(nameOf(a.output));
      else if (a.do === 'light') { if (a.rgb && live && isLamps(x) && a.rgb.length === 3 && a.rgb.every(Number.isFinite)) lights.set(a.output, { rgb: a.rgb, ...(Number.isInteger(a.at) && { at: a.at! }) }); else lights.delete(a.output); show(); }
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
    uncover() { const all = o.monitors(); for (const s of boards()) if (onApp(s.id, all)) places[s.id] = { ...places[s.id]!, open: false }; for (const [n, p] of Object.entries(held)) if (onDesk(p, !p.window, all)) { delete held[n]; stub = null; } if (heldSeat && onDesk(heldSeat.place, heldSeat.full !== null, all)) heldSeat = lastSeat = null; refresh(); save(); },
    /** For a window that has just begun: it knows nothing yet. */
    hello() { told = ''; if (Object.keys(tests).length) { Object.keys(tests).forEach(untested); give(); show(); } tell(); },
    async stop() { over = true; if (fading) clearInterval(fading.timer); window?.show(null); const e = Promise.all([end(lit), endOut()]); await Promise.race([e, new Promise(r => setTimeout(r, 3000))]); },
  };
}
