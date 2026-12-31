// The room → what the native engine reads (engine/artlux-engine/src/runtime.rs). Pure: no clock, no disk, no process.
//   doc   which screens, films and lamps there are. Opens and closes decoders, so it is made again only when that changes.
//   tick  one frame: the time of each film, the opacity of each layer, the bytes of each strip.
// A screen is a `comp` (the engine's timeline composite): its layers are hidden sources `layer:…`, drawn bottom first, each
// stretched over the whole screen. What is not ready is skipped, never waited for.
// Of a stack, a layer that lies on others (`over`) has nothing under it: where it is transparent, faded or not there, they are seen.
// A strip that reads a picture has a small `comp` of its own, read by its lights (strip.ts).
import { atRest, dimmed, isLamps, toUniverses } from '@artlux/ix-room';
import type { Lamps } from '@artlux/ix-room';
import { inputOf, inputsOf, isReference, ndiNames, ndiSize, PICTURE, pictureSize } from '@artlux/ix-contracts';
import type { Id, Layer, Mapping, Ms, Piece, Problem, Project, RoomFrame, Sampled, SendBy } from '@artlux/ix-contracts';
import { enlarged, placeOf } from './place.ts';
import { GAMMA, place, reading } from './strip.ts';
import type { Reading } from './strip.ts';
import type { SceneState } from './scenes.ts';

export interface Rect { x: number; y: number; width: number; height: number }
/** A whole monitor, or (`window`) an ordinary window that one can move and resize: the rect is then its picture, without the frame. */
export interface Place extends Rect { window?: boolean }
export interface Media {
  /** Absolute. */
  path: string; kind: 'mp4' | 'hap' | 'image';
  /** May be transparent somewhere: it then gets black behind it. */
  alpha: boolean;
  /** The last moment that still has a picture. A HAP file asked for more starts again from its first image. */
  lastMs?: number;
  /** Goes up each time the file is replaced: it is then another picture, although its name is the same. */
  version?: number;
  /** Width divided by height. Unknown: 16:9. */
  wide?: number;
}
/** A path inside the project folder → the file, or why it cannot be shown. */
export type MediaOf = (file: string) => Media | string;
/** A test picture on a real screen: a PNG of the size of its window or monitor, so that one of its pixels is one of the projector's. Another picture has another path. */
export interface Aid { path: string;
  /** Absent: it stands alone on black and is not bent, so that it shows where the light of the machine really falls. A number from 0 to 1: it follows the mapping, over the piece darkened by that much. */
  over?: number;
  /** Of a screen with several objects: the one it follows. */
  piece?: string;
  /** With `over`: it lies on the whole picture, before that is cut, so every slice of it shows its own part. `piece` is then not asked. */
  whole?: true }
/** A calibration file, already taken apart: for each pixel of the projector the place on the picture, three 32-bit numbers (x, y, share), NaN where there is nothing; as ArtLux Show's files have them, the lowest row first and y upwards. It replaces the mapping's corners and curve. `key` changes with the file. */
export interface Calibration { key: string; w: number; h: number; uv: string; alpha?: { w: number; h: number; file: string } }
export interface EngineOptions {
  media: MediaOf;
  /** What the author of a mapping needs on the real screens. Of this PC, never of the project. */
  aids?: Record<Id, Aid>;
  calibrations?: Record<Id, Calibration>;
  /** What is known of a picture that a hidden page draws, by `<run>/<node>` (scenes.ts). Absent: no page draws any. */
  scenes?: (key: string) => SceneState;
  /** What the running engine says it can: `pieces`, `mask`, `live`, `scene`. Absent: not known yet, all is sent. */
  can?: readonly string[];
  /** Where each screen opens, in real pixels of the desktop. A screen that is not here opens NO window: it is only computed. */
  displays?: Record<Id, Place>;
  artnetPort?: number;
  /** What goes to other programs, by screen. */
  sends?: Record<Id, { by: SendBy; name: string }>;
  /** The serial port of each DMX box on USB, by the name it has in the room. Of this PC. */
  ports?: Record<string, string>;
  /** While nothing new comes, the last light is said again so many times a second. No limit: new light goes out at once. */
  lampFps?: number;
  /** The engine does not say when a film has its first image. For this long after it appears, what was there before stays under it. */
  settleMs?: Ms;
}
export interface OutputMessage { type: 'output'; broadcast: false; fps: number; keepAlive: true; sync: false }
interface Json { [k: string]: unknown }
/** All that depends on the project alone. */
/** One picture to compose: that of a screen, or of one input of a screen with several objects. `id` is then `<screen>/<input>`; neither has a `/`. `cut`: only this part of it, stretched over all: under a test picture that lies on one slice. */
export interface Canvas { id: Id; of: Id; input?: string; cut?: readonly [number, number, number, number]; width: number; height: number; aid?: Aid & { width: number; height: number } }
export interface Base { /** Without any picture: strips read none either. */ bare?: boolean; screens: Canvas[]; /** The outputs that have a window, however many objects are on them. */ walls: { id: Id; width: number; height: number }[]; strips: { id: Id; output: Lamps; /** Where it goes: an address, or the serial port of a box on USB. */ to: string; count: number }[]; fixed: Json; output: OutputMessage; problems: Problem[];
  /** Black for lamps that left the room, by light. */
  black?: Record<string, number[]> }
/** Channels of one lamp box that we send to. */
export interface Wire { light: string; protocol: string; ip: string; universe: number; start: number; length: number; until: Ms; /** What is dark there; absent: 0. The lens of some lamps is open at 0. */ dark?: readonly number[] }

/** One layer as drawn. `path`, `at` (µs): a film or an image. `colour`: a plain colour. `black`: put black behind it first. */
interface Drawn { key: string; kind: Media['kind'] | 'fill' | 'live'; path: string; at: number; colour: readonly number[]; black: boolean; opacity: number; wide?: number;
  /** A live feed, or a picture that a hidden page draws. */ feed?: Feed;
  /** It lies on others of its stack. */ over?: true;
  /** Its Transform, 16 numbers. It then does not fill the screen, not even when these say so: what is moving must not change the document each time it comes to rest. */ m?: readonly number[] }
interface Feed { kind: 'ndi' | 'spout' | 'scene'; name: string }
type Line = Pick<Sampled, 'from' | 'to' | 'width'>;
/** What a strip shows: each picture's share of the light, bottom first; the rest is the colour, `bytes`. */
interface Look { parts: readonly { d: Drawn; share: number }[]; bytes: readonly number[]; line: Line }
/** A film on a strip. `share`: what the mix gives it; `shown`: what it has, less while it opens (`late`) and until it has caught up.
 * `rate`: the fastest that its share grew, per ms. `before`: what the strip showed when it came; that has the missing part. */
interface Coming { share: number; shown: number; rate: number; late: boolean; before: Look | null }
interface Read { t: Ms; /** All it was given, also what is still opening. */ asked: readonly Drawn[]; look: Look; films: ReadonlyMap<string, Coming> }
/** Goes from one frame to the next; nothing in it is changed in place. */
export interface Memory {
  readonly base: Base | null; readonly rev: number; readonly shape: string;
  /** When each film appeared in a document, by key and file. */
  readonly born: ReadonlyMap<string, Ms>;
  /** Who uses each colour source. */
  readonly slots: readonly (string | null)[];
  readonly shown: Readonly<Record<Id, readonly Drawn[]>>;
  readonly read: Readonly<Record<Id, Read>>;
  /** The films whose first picture the engine has, as it told: source and file. */
  readonly ready: ReadonlySet<string>;
  /** The films that it cannot open, and why. */
  readonly failed: ReadonlyMap<string, string>;
  /** The live feeds in the document, by source, and when each was last asked for. */
  readonly feeds: ReadonlyMap<string, { feed: Feed; at: Ms }>;
  /** Those without a picture, as the engine told, and why. */
  readonly absent: ReadonlyMap<string, string>;
}
export interface FrameMessages { memory: Memory; doc: { type: 'doc'; doc: Json } | null; tick: Json & { type: 'tick'; rev: number }; problems: Problem[] }

/** The black between the piece and a test picture. */
const AID = { key: '~aid' };
/** After this long a film that has not opened is said. The engine tells by itself of one that never will; it opens two at a time, so many at once take longer. */
const LONG: Ms = 10_000;
/** A receiver that nothing shows any more stays so long: the next clip often has the same feed, and finding an NDI source again takes seconds. */
const KEEP: Ms = 10_000;
const SETTLE: Ms = 3000, MAX_UNDER = 8, SLOTS = 8, OPAQUE = 0.95, BLACK = [0, 0, 0];
// A plain colour is a shader of one pixel whose colour comes with each tick. The engine compiles one when a source appears, on
// the thread that draws, so a few are made at the start and lent out: a new colour then costs nothing. `still`: it is drawn again only when its colour changes.
const FILL = { kind: 'shader', source: 'vec4 shaderColor(vec2 uv) { return vec4(ixColour.rgb, 1.0); }', inputs: [{ name: 'ixColour', glsl: 'vec4' }], lastFrame: false, still: true, w: 1, h: 1 };
/** The largest picture the graphics device is opened for. One pixel more and the engine dies, again at each start. */
export const LARGEST = 8192;
const byName = <T>(r: Record<string, T>): [string, T][] => Object.entries(r).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
const whole = (n: unknown, least: number, most: number): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= most;
// The engine asks Windows for the address of a NAME at every packet, on the thread that sends: all lamps would wait for it.
const isAddress = (h: unknown) => typeof h === 'string' && /^\d{1,3}(\.\d{1,3}){3}$/.test(h) && h.split('.').every(n => Number(n) < 256);

/** What ArtLux Show's nativeLink.ts sends for the same settings (`projectorEntry`), field by field: the engine then draws the same picture. A mask is not among them: it draws none. */
const outputOf = ({ cornerPin, warp, softEdge, gamma, colorGain, blackLift }: Mapping): Json => ({ cornerPin, warp: warp ?? null, ...softEdge && { softEdge }, ...gamma !== undefined && { gamma }, ...colorGain && { colorGain }, ...blackLift && { blackLift } });
/** The light of a test picture is never faded nor corrected: it is held against the one of the other projector. */
/** What belongs to the machine, once for all its objects. */
const machineOf = ({ gamma, colorGain, blackLift }: Partial<Mapping>): Json => ({ ...gamma !== undefined && { gamma }, ...colorGain && { colorGain }, ...blackLift && { blackLift } });
const pieceOf = (surfaceId: string, part: Piece['part'], { name, cornerPin, warp, softEdge, projMask }: Piece, mask: boolean): Json => ({ id: name, surfaceId, ...part && { crop: part }, cornerPin, warp: warp ?? null, ...softEdge && { softEdge }, ...mask && projMask?.polys.length && { mask: projMask } });
/** The layers of a canvas. */
export const layersOn = (f: RoomFrame, s: Canvas): readonly Layer[] => { const all = s.input === undefined ? f.screens : f.pieces?.[s.of], k = s.input ?? s.id; return all && Object.hasOwn(all, k) ? all[k]! : []; };
const lays = (m: Mapping | undefined, aid: Aid | undefined): Json => aid ? aid.over !== undefined && m ? outputOf({ cornerPin: m.cornerPin, warp: m.warp ?? null }) : {} : m ? outputOf(m) : {};

export function toEngine(project: Project, options: EngineOptions): Base {
  const base: Base = { screens: [], walls: [], strips: [], fixed: {}, problems: [], output: { type: 'output', broadcast: false, fps: options.lampFps ?? 44, keepAlive: true, sync: false } };
  const surfaces: Json[] = [], fixtures: Json[] = [], controllers: Json[] = [], projectors: Json[] = [];
  const can = (what: string) => !options.can || options.can.includes(what);
  const say = (output: Id, text: string) => base.problems.push({ level: 'error', text, output });
  const sends = ndiNames(project.room.outputs);
  for (const [id, o] of byName(project.room.outputs)) {
    if (o.kind === 'screen') {
      if (!whole(o.width, 1, LARGEST) || !whole(o.height, 1, LARGEST)) { say(id, `"${o.name}" has a size of ${o.width} × ${o.height}: a screen has 1 to ${LARGEST} pixels each way. It stays black.`); continue; }
      const size = pictureSize(o); if (!whole(size.width, 1, LARGEST) || !whole(size.height, 1, LARGEST)) { say(id, `"${o.name}" has pictures of ${size.width} × ${size.height}: a picture has 1 to ${LARGEST} pixels each way. It stays black.`); continue; }
      const at = options.displays?.[id], given = at && options.aids?.[id], file = options.calibrations?.[id], seen = o.pieces?.filter(p => !p.hidden) ?? [];
      // It follows an object that has no light: then it is seen nowhere, and never on another one.
      const aid = given?.over !== undefined && given.piece !== undefined && o.pieces && !seen.some(p => p.name === given.piece) ? undefined : given, alone = !!aid && aid.over === undefined, laid = aid && at && { aid: { ...aid, width: at.width, height: at.height } };
      const canvas = (c: Canvas) => { base.screens.push(c); surfaces.push({ id: `screen:${c.id}`, name: o.name, x: 0, y: 0, width: 1, height: 1, content: { type: 'LAYER' } }); };
      base.walls.push({ id, width: o.width, height: o.height });
      // A mask or several objects, and an engine that does not know them: said, and shown as well as it can.
      if (!can('mask') && (o.pieces ? seen.some(p => p.projMask?.polys.length) : o.mapping?.projMask?.polys.length)) say(id, `This engine cannot draw masks: "${o.name}" is lit without them.`);
      // The object that a test picture lies on, else the one that an engine without objects lights.
      // A test picture of the whole lies on the picture that is named so, else on the one in front.
      const entire = !!aid?.whole && !alone, held = (entire ? seen.find(p => inputOf(p) === PICTURE) : seen.find(p => p.name === aid?.piece)) ?? seen[0], reads = held && inputOf(held);
      // The test picture lies whole on it, and other slices may show the same places of the same picture: then it gets a picture of its own.
      const apart = !!aid && !alone && !entire && !!held && (!!held.part || seen.some(p => p !== held && inputOf(p) === reads)), surface = (p: Piece) => `screen:${id}/${inputOf(p)}${apart && p === held ? '/test' : ''}`;
      if (o.pieces) {
        // The hidden ones too: their films stay ready.
        for (const k of inputsOf(o.pieces)) canvas({ id: `${id}/${k}`, of: id, input: k, ...size, ...!alone && !apart && k === reads && laid });
        if (apart) canvas({ id: `${id}/${reads}/test`, of: id, input: reads!, ...held!.part && { cut: held!.part }, ...size, ...laid });
        if (alone || !seen.length) canvas({ id, of: id, ...size, ...laid });
      } else canvas({ id, of: id, ...size, ...laid });
      if (at) {
        if (o.calibrated && !file && !o.pieces) say(id, `"${o.name}" was calibrated with a file that is not on this PC: its picture does not lie where it should. Choose the file again, or remove it.`);
        const { window, ...rect } = at, many = can('pieces');
        if (held && file) say(id, `The calibration file of "${o.name}" is left out: it cannot be used with several objects.`);
        if (held && !many && seen.length > 1) say(id, `This engine cannot light several objects: only "${held.name}" is on "${o.name}".`);
        if (held?.part && !many) say(id, `This engine cannot cut a picture: "${held.name}" on "${o.name}" shows all of it.`);
        // While a test picture is on, the light is as the machine gives it.
        const shows: Json = alone || !o.pieces ? { output: { ...lays(o.mapping, aid), ...!aid && can('mask') && o.mapping?.projMask?.polys.length && { projMask: o.mapping.projMask } }, ...file && !alone && { baked: file } }
          : !held ? { output: {} } : many ? { output: aid ? {} : machineOf(o.mapping ?? {}), pieces: seen.map(({ softEdge, ...p }) => pieceOf(surface(p.name === held.name ? held : p), apart && p.name === held.name ? undefined : p.part, { ...p, ...softEdge && !(aid && !entire && p.name === held.name) && { softEdge } }, can('mask'))) }
            : { surfaceId: surface(held), output: lays({ ...machineOf(o.mapping ?? {}), ...held } as Mapping, aid) };
        // The engine makes a window that sends exactly this large inside, whatever its size at the desk is.
        const net = o.ndi && ndiSize(o);
        projectors.push({ id, name: o.name, surfaceId: `screen:${id}`, ...net && { ndi: { name: sends[id], maxW: net.width, maxH: net.height } }, ...window ? { window: rect, title: o.name } : { bounds: rect }, css: [at.width, at.height], ...shows });
      }
    } else if (isLamps(o)) {
      const usb = o.protocol === 'enttec', to = usb ? (options.ports && Object.hasOwn(options.ports, o.host) ? options.ports[o.host]! : '') : o.host;
      if (usb && !to) { say(id, `"${o.name}" goes to the USB box "${o.host}", and nobody has said yet which one that is on this PC.`); continue; }
      if (!usb && !isAddress(o.host)) { say(id, `"${o.name}" has no valid address ("${o.host}"): it needs four numbers, like 192.168.1.40.`); continue; }
      controllers.push({ id, protocol: o.protocol, ip: to, ...usb && { port: to }, broadcast: false });
      // As LIGHTS: the engine puts the bytes of a light on the wire as they come. A pixel fixture would be sampled and gamma-corrected.
      const rest = atRest(o);
      base.strips.push({ id, output: o, to, count: rest.length / 3 });
      toUniverses(o, rest).forEach((u, i) => fixtures.push({ id: `${id}:${i}`, name: o.name, controllerId: id, universe: u.universe, startAddress: u.start, ledCount: 1, x: 0, y: 0, width: 0, height: 0 }));
    }
  }
  const sent = Object.entries(options.sends ?? {}).filter(([id]) => base.screens.some(s => s.id === id)).map(([id, s]) => ({ id, surface: `screen:${id}`, ...s }));
  base.fixed = { ...sent.length && { sends: sent }, surfaces, fixtures, controllers, projectors, lights: fixtures.map(f => f.id), defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: GAMMA, filmReady: true, windowsAsAsked: true, port: options.artnetPort ?? 6454, outputEnabled: true };
  return base;
}

/** The longer side of the smallest window: one that is smaller cannot be found any more. */
const LEAST = 160;
/** What becomes of a window that somebody made `r`: the proportions of `size`, so the picture is never stretched. One edge pulled: that
 * side decides. A corner, or a maximised window: the largest that goes inside. The edges that nobody moved stay where they were. */
export function fit(r: Rect, size: { width: number; height: number }, was: Rect): Rect {
  const wide = size.width / size.height, w = r.width !== was.width, h = r.height !== was.height;
  if (!w && !h) return r;   // only moved
  let width = w === h ? Math.min(r.width, r.height * wide) : w ? r.width : r.height * wide;
  width = Math.max(width, LEAST * Math.min(1, wide));
  const height = Math.max(1, Math.round(width / wide)); width = Math.max(1, Math.round(width));
  // One pixel more or less is no other shape. Without this, a window could shrink a little at each answer.
  if (Math.abs(width - r.width) <= 1 && Math.abs(height - r.height) <= 1) return r;
  const right = r.x + r.width, bottom = r.y + r.height;
  return { x: r.x !== was.x && right === was.x + was.width ? right - width : r.x, y: r.y !== was.y && bottom === was.y + was.height ? bottom - height : r.y, width, height };
}

/** All channels that a room sends to. `now`: what is sent, so that a head goes dark where it stands. */
export const wires = (b: Base, until: Ms, now: RoomFrame['strips'] = {}): Wire[] => b.strips.flatMap(({ id, output: o, to }) => toUniverses(o, dimmed(o, now[id]?.length === atRest(o).length ? now[id] : atRest(o), 0)).map((u, i) => ({ light: `${id}:${i}`, protocol: o.protocol, ip: to, universe: u.universe, start: u.start, length: u.bytes.length, until, ...o.kind === 'light' && { dark: u.bytes } })));
/** What of `old` nobody sends to any more. A lamp box keeps its last light, so somebody has to darken it. */
export function left(old: readonly Wire[], b: Base): Wire[] {
  const out: Wire[] = [], taken = wires(b, 0);
  for (const w of old) {
    const over = [...taken, ...out].filter(x => x.ip === w.ip && x.protocol === w.protocol && x.universe === w.universe), free = (c: number) => !over.some(x => c >= x.start && c < x.start + x.length);
    for (let c = w.start, end = w.start + w.length; c < end; c++) if (free(c)) { const from = c; while (c < end && free(c)) c++; out.push({ ...w, start: from, length: c - from, ...w.dark && { dark: w.dark.slice(from - w.start, c - w.start) } }); }
  }
  return out;
}
/** The room as sent: with black for the lamps that left it, and, `bare`, without anything but its lamps. */
export function dress(b: Base, old: readonly Wire[], bare: boolean): Base {
  if (!old.length && !bare) return b;
  const f = b.fixed as { fixtures: Json[]; controllers: Json[]; lights: string[] }, fixtures = [...f.fixtures], controllers = [...f.controllers], black: Record<string, number[]> = {};
  old.forEach((w, i) => {
    const id = fixtures.some(x => x.id === w.light) ? `${w.light}~${i}` : w.light;
    controllers.push({ id: `old~${i}`, protocol: w.protocol, ip: w.ip, ...w.protocol === 'enttec' && { port: w.ip }, broadcast: false });
    fixtures.push({ id, name: id, controllerId: `old~${i}`, universe: w.universe, startAddress: w.start, ledCount: 1, x: 0, y: 0, width: 0, height: 0 });
    black[id] = w.dark ? [...w.dark] : new Array<number>(w.length).fill(0);
  });
  return { ...b, black, ...bare && { screens: [], bare }, fixed: { ...b.fixed, ...bare && { surfaces: [], projectors: [] }, fixtures, controllers, lights: fixtures.map(x => x.id) } };
}

/** Also after a restart of the engine: its films are all new again. `rev` goes on, so a late answer is never taken for a new one. */
export const startMemory = (old?: Memory): Memory => ({ base: null, rev: old?.rev ?? 0, shape: '', born: new Map(), slots: new Array<null>(SLOTS).fill(null), shown: {}, read: {}, ready: new Set(), failed: new Map(), feeds: new Map(), absent: new Map() });
/** The engine says that a film has its first picture. It may come after a failure: some are tried again. */
export const filmIsReady = (m: Memory, source: string, path: string): Memory => ({ ...m, ready: new Set([...m.ready, `${source}|${path}`]), failed: new Map([...m.failed].filter(([k]) => k !== `${source}|${path}`)) });
/** It says that a film will never have one. */
export const filmFailed = (m: Memory, source: string, path: string, why: string): Memory => ({ ...m, failed: new Map([...m.failed, [`${source}|${path}`, why]]) });
/** It says whether a live feed has a picture; if not, why. */
export const feedIs = (m: Memory, source: string, there: boolean, why: string): Memory => { const absent = new Map(m.absent); if (there) absent.delete(source); else absent.set(source, why); return { ...m, absent }; };
/** All files that were on their way to the engine. */
export const drawnIn = (m: Memory): { key: string; path: string }[] => [...Object.values(m.shown).flat(), ...Object.values(m.read).flatMap(r => [...r.look.parts.map(x => x.d), ...r.asked])];
/** The films that would be seen now and have no picture yet, by path. One that never opens is not waited for. */
export const opening = (m: Memory): string[] => [...new Set([...Object.values(m.shown).flat(), ...Object.values(m.read).flatMap(r => r.asked)].filter(d => d.kind === 'mp4' && d.opacity > 0 && !m.ready.has(`layer:${d.key}|${d.path}`) && !m.failed.has(`layer:${d.key}|${d.path}`)).map(d => d.path))];
/** A file that is taken out: nothing of the past may bring it back. */
export function without(m: Memory, path: string): Memory {
  const look = (l: Look): Look => ({ ...l, parts: l.parts.filter(x => x.d.path !== path) });
  return { ...m, shown: Object.fromEntries(Object.entries(m.shown).map(([id, l]) => [id, l.filter(d => d.path !== path)])),
    read: Object.fromEntries(Object.entries(m.read).map(([id, r]) => [id, { ...r, look: look(r.look), films: new Map([...r.films].map(([k, f]) => [k, { ...f, before: f.before && look(f.before) }])) }])) };
}

/** `now`: any clock that never stops, in ms. Not the clock of the visit, which may stand still while a film opens. */
export function frameToEngine(base: Base, memory: Memory, frame: RoomFrame, now: Ms, options: EngineOptions): FrameMessages {
  const listed: Record<Id, Set<string>> = {}, problems: Problem[] = [], born = new Map<string, Ms>(), shown: Record<Id, Drawn[]> = {}, settle = options.settleMs ?? SETTLE;
  const bornKey = (d: Drawn) => `${d.key}|${d.path}`;
  const fill = (key: string, colour: readonly number[], opacity: number): Drawn => ({ key, kind: 'fill', path: '', at: 0, colour, black: false, opacity });

  /** A text: why it cannot be shown. */
  const draw = ({ key, picture: p, opacity, transform, over }: Layer): Drawn | string => {
    const placed = { ...transform && { m: transform.m }, ...over && { over } };
    if (p.kind === 'live') return !p.source.trim() ? 'A live feed has no sender chosen: nothing there.' : options.can && !options.can.includes('live') ? `This engine cannot show live feeds: "${p.source}" is left out.`
      : { ...fill(key, BLACK, opacity), kind: 'live', feed: { kind: p.from, name: p.source }, ...placed };
    if (p.kind === 'fill') return { ...fill(key, [p.colour.r, p.colour.g, p.colour.b], opacity), ...placed };
    if (p.kind === 'page') return 'A page cannot be shown on a screen of the room yet: black there.';
    if (p.kind === 'scene') {
      const name = `${p.run}/${p.node}`, is = options.scenes?.(name);
      if (!is || !p.width || !p.height || (options.can && !options.can.includes('scene'))) return 'This engine cannot show a drawn picture (3D, 2D, shader): black there.';
      // Transparent where the page is. While it is not there nothing of it is, not even the black behind it.
      return { ...fill(key, BLACK, opacity), kind: 'live', feed: { kind: 'scene', name }, black: is.there, wide: p.width / p.height, ...placed };
    }
    // Whoever has written it into the files by hand: a sketch to build from is never shown.
    if (isReference(p.file)) return `${p.file.slice(p.file.lastIndexOf('/') + 1)} is a sketch to build from, and is never shown: black there.`;
    const m = options.media(p.file);
    if (typeof m === 'string') return m;
    if ((m.kind === 'image') !== (p.kind === 'image')) return `${p.file} is ${m.kind === 'image' ? 'an image, not a film' : 'a film, not an image'}: black there.`;
    const ms = p.kind === 'film' ? Math.min(Math.max(0, p.time), m.lastMs ?? Infinity) : 0;
    return { key: m.version ? `${key}~${m.version}` : key, kind: m.kind, path: m.path, at: Math.round(ms * 1000), colour: BLACK, black: m.alpha, opacity, ...m.wide && { wide: m.wide }, ...placed };
  };
  const say = (output: Id, text: string) => { problems.push({ level: 'error', text, output }); };
  /** The engine has its first picture. */
  const there = (d: Drawn) => memory.ready.has(`layer:${d.key}|${d.path}`);
  /** Said as long as it would be seen. */
  const away = (output: Id, all: readonly Drawn[]) => { for (const d of all) { if (d.feed?.kind === 'scene') { const s = d.opacity > 0 && options.scenes?.(d.feed.name); if (s && !s.there && s.why) say(output, `A drawn picture (3D, 2D, shader) ${s.why} Its layer is empty until it comes.`); if (s && s.part !== undefined) problems.push({ level: 'warning', text: `The drawn pictures (3D, 2D, shader) are too large together: the largest are drawn at ${Math.round(s.part * 100)} % of their size.`, output }); continue; } const why = d.feed && d.opacity > 0 ? memory.absent.get(`layer:${d.key}`) : undefined; if (why !== undefined) say(output, `"${d.feed!.name}" (${d.feed!.kind === 'ndi' ? 'NDI' : 'Spout'}) is not there: ${why}. Its layer is empty until it comes.`); } };

  for (const s of base.screens) {
    const { id } = s, here = layersOn(frame, s).flatMap((l): Drawn[] => {
      const d = draw(l); if (typeof d !== 'string') return [d];
      // On others, and for a feed, what cannot be shown is an empty layer; elsewhere it has its share of the light, black.
      const empty = l.over || l.picture.kind === 'live'; say(s.of, empty ? d.replace('black there', 'nothing there') : d); return empty ? [] : [fill(l.key, BLACK, l.opacity)];
    });
    away(s.of, here);
    for (const d of here) if (d.kind === 'mp4') born.set(bornKey(d), memory.born.get(bornKey(d)) ?? now);
    // An MP4 opens beside the drawing and may take a while; until then its layer is skipped, which would show black. (One that
    // was listed before its time, silent, is there already, and a cut to it is a cut.)
    // Under one that is not opaque the old picture would shine through: a film that fades in from black starts on black.
    listed[id] = new Set(here.map(d => d.key));
    const top = here.findLastIndex(d => d.kind === 'mp4' && d.opacity >= OPAQUE && !there(d) && now - born.get(bornKey(d))! < settle);
    if (top < 0) { shown[id] = here; continue; }
    // Until the film is there: the picture as it was, each layer at the opacity it HAD (a film that had faded out must not flash up).
    const above = new Set(here.slice(top).filter(d => d.opacity > 0).map(d => d.key));
    const under = (memory.shown[id] ?? []).filter(d => d.opacity > 0 && !above.has(d.key)).slice(-MAX_UNDER)
      // One that is still listed goes on moving.
      .map(d => { const now = here.find(h => h.key === d.key && h.path === d.path); return now ? { ...d, at: now.at, m: now.m } : d; });
    const below = new Set(under.map(d => d.key));
    // One layer that stays below is not listed twice: the engine knows one opacity for each layer of a screen. What is new
    // under the film would cover the old picture, and the film covers it soon: silent until then.
    shown[id] = [...here.slice(0, top).filter(d => !below.has(d.key)).map(d => under.length ? { ...d, opacity: 0 } : d), ...under, ...here.slice(top).filter(d => !below.has(d.key))];
    for (const d of under) if (d.kind === 'mp4') born.set(bornKey(d), memory.born.get(bornKey(d)) ?? now);
  }

  // Strips that read a picture. Only what the engine HAS is seen: a film that is still opening has a share of the light in the mix,
  // and until its first picture is there that share goes to what the strip showed when the film came. So nothing is ever black
  // because a film opens, and what else is in the mix goes on meanwhile. Then the film catches up, never faster than its own fade
  // was: a fade that began too early has no jump and ends a little later, a cut is a cut. Its TIME is that of the piece all along.
  const read: Record<Id, Read> = {}, lit: Record<Id, readonly number[]> = {}, laid: { id: Id; plan: Reading; line: Line; all: number; a: number; layers: { d: Drawn; alpha: number }[] }[] = [];
  const nameOf = (d: Drawn) => d.path.split(/[\\/]/).at(-1), unable = (output: Id, d: Drawn, rest: string) => { const why = memory.failed.get(`layer:${d.key}|${d.path}`); if (why !== undefined) say(output, `${nameOf(d)} cannot be shown: ${why}${rest}`); return why !== undefined; };
  for (const { id, of } of base.screens) for (const d of shown[id]!) if (d.kind === 'mp4') unable(of, d, '');
  for (const { id, output, count } of base.strips) {
    if (output.kind === 'light') { lit[id] = frame.strips[id] ?? atRest(output); continue; }
    const s = base.bare ? undefined : frame.sampled?.[id], here: Drawn[] = [], live = frame.strips[id] ?? [], was = memory.read[id];
    for (const l of s?.layers ?? []) { const d = draw(l); if (typeof d === 'string') say(id, d.replace('black there', 'the strip shows its colour')); else here.push(d); }
    for (const d of here) if (d.kind === 'mp4') born.set(bornKey(d), born.get(bornKey(d)) ?? memory.born.get(bornKey(d)) ?? now);
    listed[id] = new Set(here.map(d => d.key));
    const dt = Math.max(1, now - (was?.t ?? now)), films = new Map<string, Coming>(), missing: { before: Look | null; share: number; at: number }[] = [], have = new Map<string, { d: Drawn; share: number }>();
    away(id, here);
    // How much each layer has, from the top. One that lies on others takes from them only if it surely hides them.
    const hides = (d: Drawn) => !d.over || (!d.m && !d.black && !d.feed && (d.kind !== 'mp4' || there(d)));
    let rest = 1;
    const shares = here.map(d => d.opacity);
    for (let i = shares.length; i--;) { const o = shares[i]!; shares[i] = o * rest; if (hides(here[i]!)) rest *= 1 - o; }
    here.forEach((d, i) => {
      const share = shares[i]!;
      if (d.kind !== 'mp4') { have.set(d.key, { d, share }); return; }
      const old = was?.films.get(bornKey(d)), step = share - (old?.share ?? 0), has = there(d);
      // Half of the light in one frame is a cut.
      const rate = share > 0 ? Math.max(old?.rate ?? 0, step >= 0.5 ? Infinity : step / dt) : 0;
      let late = share > 0 && (!has || !!old?.late), given = !late ? share : has ? Math.min(share, (old?.shown ?? 0) + rate * dt) : 0;
      if (has && share - given < 1e-4) { late = false; given = share; }
      const before = late ? old?.late ? old.before : was?.look ?? null : null;
      films.set(bornKey(d), { share, shown: given, rate, late, before });
      have.set(d.key, { d, share: given });
      if (late) missing.push({ before, share: share - given, at: i });
      if (!has && !unable(id, d, '. The strip keeps what it had.') && now - born.get(bornKey(d))! >= LONG) say(id, `${nameOf(d)} has not opened yet. The strip keeps what it had.`);
    });
    const colours: { share: number; bytes: readonly number[] }[] = [{ share: rest, bytes: live }], under: { d: Drawn; share: number; at: number }[] = [];
    // With layers that lie on others the shares are no sum any more: what is seen through another has its light as well.
    const piled = here.some(d => d.over) || missing.some(m => m.before?.parts.some(x => x.d.over));
    for (const { before, share, at } of missing) {
      let left = share;
      for (const x of before?.parts ?? []) {
        // Less than anybody sees; without this, films that never open would pile up what was under them.
        const part = x.share * share; if (part < 1e-3) continue;
        left -= part;
        const same = have.get(x.d.key) ?? under.find(u => u.d.key === x.d.key);
        if (!same) under.push({ d: x.d, share: part, at }); else same.share = piled ? Math.max(same.share, part) : same.share + part;
      }
      if (left > 1e-9) colours.push({ share: left, bytes: before?.bytes ?? live });
    }
    // In a pile, what waits for a film waits at its height.
    const parts = (piled ? here.flatMap((d, i) => [...under.filter(u => u.at === i), have.get(d.key)!]) : [...under, ...here.map(d => have.get(d.key)!)]).map(({ d, share }) => ({ d, share })).filter(x => x.share > 0);
    for (const { d } of parts) if (d.kind === 'mp4') born.set(bornKey(d), born.get(bornKey(d)) ?? memory.born.get(bornKey(d)) ?? now);
    // Colours are mixed only if there are two of them: one alone stays exact to the byte.
    const seen = colours.filter(c => c.share > 1e-9), all = seen.reduce((n, c) => n + c.share, 0), first = seen[0]?.bytes ?? live;
    const bytes = seen.every(c => c.bytes === first || c.bytes.every((b, i) => b === first[i])) ? first : live.map((_, i) => Math.round(seen.reduce((n, c) => n + (c.bytes[i] ?? 0) * c.share, 0) / all));
    // As long as nothing new is seen, the line stays too.
    const still = missing.find(m => m.before?.parts.length && m.share > 0.999)?.before, { from, to, width } = still?.line ?? s ?? was?.look.line ?? { from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, width: 0 }, line = { from, to, width };
    read[id] = { t: now, asked: here, look: { parts, bytes, line }, films }; lit[id] = bytes;
    if (!here.length && !parts.length) continue;
    // Among themselves the pictures are mixed as on a screen, on their own; how much of all is picture (`a`) goes to the engine beside it, and the rest is the colour.
    // A pile has its own transparency, and the engine goes by that, light by light: then nothing is told beside it.
    let sum = 0, left = 1;
    const layers = piled ? parts.map(x => ({ d: x.d, alpha: x.share })) : parts.map(({ d, share }) => { sum += share; return { d, alpha: share / sum }; });
    if (piled) { sum = 1; for (const l of [...layers].reverse()) { const share = l.alpha; l.alpha = left > 1e-9 ? Math.min(1, share / left) : 0; if (hides(l.d)) left -= share; } }
    const on = new Set(parts.map(x => x.d.key));
    // The others are listed, silent: so they open.
    const slices = toUniverses(output, new Array<number>(count * 3).fill(0));
    laid.push({ id, plan: reading(id, output, slices, line), line, all: count, a: sum > 1 - 1e-9 ? 1 : sum, layers: [...layers, ...here.filter(d => !on.has(d.key)).map(d => ({ d, alpha: 0 }))] });
  }

  /** The black behind a picture: of the whole screen, also behind one that is moved (room.ts, `Layer`). */
  const under = (d: { key: string }) => ({ key: `${d.key}~under` });
  // Colours, and the black behind a transparent picture: each borrows a source, and keeps it as long as it is there.
  const wants = new Map<string, readonly number[]>();
  for (const { id, aid } of base.screens) { for (const d of shown[id]!) { if (d.kind === 'fill') wants.set(`${id}|${d.key}`, d.colour); if (!d.over && (d.black || d.m)) wants.set(`${id}|${under(d).key}`, BLACK); } if (aid) wants.set(`${id}|${AID.key}`, BLACK); }
  for (const { id, layers } of laid) for (const { d } of layers) { if (d.kind === 'fill') wants.set(`${id}|${d.key}`, d.colour); else if (d.black && !d.m && !d.over) wants.set(`${id}|${under(d).key}`, BLACK); }
  const slots = memory.slots.map(s => s !== null && wants.has(s) ? s : null);
  for (const w of wants.keys()) if (!slots.includes(w)) { const free = slots.indexOf(null); if (free < 0) slots.push(w); else slots[free] = w; }
  const slot = (id: Id, d: { key: string }) => `layer:colour${slots.indexOf(`${id}|${d.key}`)}`;

  const sources: Json = {}, comp: Record<string, Record<string, number>> = {}, mp4: Record<string, number> = {}, hapc: Record<string, number> = {}, shader: Json = {};
  slots.forEach((s, i) => { const [r, g, b] = (s === null ? undefined : wants.get(s)) ?? BLACK; sources[`layer:colour${i}`] = FILL; shader[`layer:colour${i}`] = { in: [[r, g, b, 1]] }; });
  const compPlace: Record<string, Record<string, number[]>> = {}, over: Record<string, number> = {};
  /** One composite. `strip`: where a picture stands on that of a strip, given its proportions and its Transform. */
  const compose = (surface: string, id: Id, w: number, h: number, drawn: readonly { d: Drawn; alpha: number }[], strip?: (wide: number | undefined, m?: readonly number[]) => number[] | 'gone', cut?: Canvas['cut']) => {
    const layers: Json[] = [], alpha: Record<string, number> = {}, places: Record<string, number[]> = {};
    // Beside a placed picture a strip shows its colour, so there no black may lie: the shares are then simply added, on nothing.
    const share = strip && drawn.some(x => x.d.m) ? drawn.map(() => 0) : null; let left = 1;
    if (share) for (let i = drawn.length; i--;) { share[i] = drawn[i]!.alpha * left; if (!drawn[i]!.d.over) left *= 1 - drawn[i]!.alpha; }
    const put = (key: string, opacity: number, blend: string) => { layers.push({ key, opacity: 1, blend }); alpha[key] = opacity; };
    drawn.forEach(({ d, alpha: given }, i) => {
      const at = strip ? strip(d.kind === 'fill' ? undefined : d.wide, d.m) : cut && (d.kind !== 'fill' || d.m) ? enlarged(cut, d.m ? placeOf(d.m, h) : null, w, h) : d.m ? placeOf(d.m, h) : null, key = d.kind === 'fill' ? slot(id, d) : `layer:${d.key}`, opacity = share ? share[i]! : given;
      if (d.feed) sources[key] = { ...d.feed };
      else if (d.kind !== 'fill') {
        sources[key] = { kind: d.kind, path: d.path, ...d.kind === 'mp4' && { durUs: 0 } };
        // Of two outputs, the one that shows it now knows its time; the other may only keep an old image under a new film.
        const times = d.kind === 'mp4' ? mp4 : d.kind === 'hap' ? hapc : null, live = listed[id]!.has(d.key);
        if (times && (live || !(key in times))) times[key] = d.at;
      }
      // screen × (1 − o) from the black, then + picture × o: exactly "the picture on black, then its opacity".
      const backed = !d.over && (strip ? d.black && !d.m : d.black || !!d.m || (!!cut && d.kind !== 'fill'));
      // As long as a moved film opens, its black would hide the picture that waits below for it.
      const opens = !strip && d.kind === 'mp4' && !!d.m && !memory.ready.has(`${key}|${d.path}`) && now - (born.get(bornKey(d)) ?? now) < settle;
      if (backed) put(slot(id, under(d)), opens ? 0 : opacity, share ? 'add' : 'normal');
      put(key, at === 'gone' ? 0 : opacity, backed || (share && !d.over) ? 'add' : 'normal');
      // A plain colour fills everything, wherever a strip reads it.
      if (at && at !== 'gone' && !(strip && d.kind === 'fill' && !d.m)) places[key] = at;
    });
    sources[surface] = { kind: 'comp', single: false, w, h, layers };
    comp[surface] = alpha;
    if (strip || Object.keys(places).length) compPlace[surface] = places;
  };
  for (const { id, width, height, aid, cut } of base.screens) {
    if (!aid) { compose(`screen:${id}`, id, width, height, shown[id]!.map(d => ({ d, alpha: d.opacity }))); continue; }
    // Under a test picture that stands alone the piece goes on unseen: its films stay open, and are there at once when it is taken away.
    const top = `layer:aid:${id}`, alone = aid.over === undefined, veil = slot(id, AID), surface = `screen:${id}`;
    // Alone, one pixel of it is one of the projector. Bent, that is lost anyway, and the piece keeps its own size and its places.
    compose(surface, id, alone ? aid.width : width, alone ? aid.height : height, shown[id]!.map(d => ({ d, alpha: alone ? 0 : d.opacity })), undefined, cut);
    (sources[surface] as { layers: Json[] }).layers.push({ key: veil, opacity: 1, blend: 'normal' }, { key: top, opacity: 1, blend: 'normal' });
    Object.assign(comp[surface]!, { [veil]: aid.over ?? 1, [top]: 1 });
    sources[top] = { kind: 'image', path: aid.path };
  }
  const spots = new Map<unknown, object>(), surfaces: Json[] = [];
  for (const { id, plan, line, all, a, layers } of laid) {
    for (const p of plan.pieces) { surfaces.push({ id: p.surface, name: p.surface, x: 0, y: 0, width: 1, height: 1, content: { type: 'LAYER' } }); compose(p.surface, id, p.w, p.h, layers, (wide, m) => place(p, all, line, wide, m)); }
    plan.spots.forEach((s, i) => { spots.set(`${id}:${i}`, s); over[`${id}:${i}`] = a; });
  }
  // An object with no picture on its input is not there: black would cover what stands behind it. `sources` tells when that changes.
  const none = new Set(base.screens.filter(s => s.input !== undefined && !s.aid && !shown[s.id]!.length).map(s => `screen:${s.id}`));
  const projectors = none.size ? (base.fixed.projectors as { pieces?: { surfaceId: string }[] }[]).map(p => p.pieces ? { ...p, pieces: p.pieces.filter(x => !none.has(x.surfaceId)) } : p) : base.fixed.projectors;
  const fixed = laid.length ? { ...base.fixed, surfaces: [...base.fixed.surfaces as Json[], ...surfaces], fixtures: (base.fixed.fixtures as Json[]).map(f => ({ ...f, ...spots.get(f.id) })) } : base.fixed;
  const lights: Record<string, number[]> = {};
  for (const { id, output } of base.strips) toUniverses(output, lit[id]!).forEach((u, i) => { lights[`${id}:${i}`] = u.bytes; });
  Object.assign(lights, base.black);
  // One source for a feed, on however many outputs: one receiver.
  const feeds = new Map<string, { feed: Feed; at: Ms }>();
  for (const [key, s] of Object.entries(sources) as [string, Feed][]) if (s.kind === 'ndi' || s.kind === 'spout') feeds.set(key, { feed: s, at: now });
  if (!base.bare) for (const [key, f] of memory.feeds) if (!feeds.has(key) && now - f.at < KEEP) { feeds.set(key, f); sources[key] = f.feed; }
  const absent = new Map([...memory.absent].filter(([k]) => feeds.has(k)));
  const holds = (r: string) => { const at = r.indexOf('|'), src = sources[r.slice(0, at)] as { path?: string } | undefined; return src?.path === r.slice(at + 1); };
  const ready = new Set([...memory.ready].filter(holds)), failed = new Map([...memory.failed].filter(([r]) => holds(r)));

  const shape = JSON.stringify(sources), changed = base !== memory.base || shape !== memory.shape, rev = memory.rev + (changed ? 1 : 0);
  return {
    memory: { base, rev, shape, born, slots, shown, read, ready, failed, feeds, absent }, problems,
    doc: changed ? { type: 'doc', doc: { rev, ...fixed, projectors, sources } } : null,
    // `fm`, the clock of our frames, lets the engine go on alone for some seconds when we are late (coast.rs). No playhead
    // (`ph`): with one, the engine would run a timeline of its own.
    tick: { type: 'tick', rev, t: now / 1000, fm: now, brightness: 1, proj: { brightness: 1 }, comp, mp4, hapc, shader, lights,
      // `compPlace` from the first frame: the engine then makes what it needs to place a layer before anything moves.
      compPlace, ...base.strips.length && { over } },
  };
}
