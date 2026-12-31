// The outputs of the room, as facts: where a strip lands, what a new one gets, which order its colours have, what a screen shows. Pure.
import type { TakeSide } from './takes.tsx';
import type { ReactNode } from 'react';
import { LIGHT, lightRow, PLAIN_LIGHTS, senderUse } from '@artlux/ix-contracts';
import type { Done, Edit, GraphNode, Id, Layer, LightOut, LightProfile, Output, PinsOf, Point, Project, Sampled, SavedMapping, SendBy, TalkValue } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import type { TrackingSnapshot } from '@artlux/ix-puck';
import { layout } from './geometry.ts';
import { freshId, freshName, nodeName, outputKind, removal } from './model.ts';
import type { Library } from './model.ts';
import { pictureText } from './values.ts';

export type Strip = Extract<Output, { kind: 'strip' }>;
/** All that is lit by DMX. Those on one box share its channels. */
export type Lamps = Strip | LightOut;
export const isLamps = (o: Output | undefined): o is Lamps => o?.kind === 'strip' || o?.kind === 'light';
export type Sender = Extract<Output, { kind: 'sender' }>;
/** It has a window or a display of its own. A lamp has none, and a sender goes to other programs. */
export const hasPlace = (o: Output | undefined): o is Extract<Output, { kind: 'screen' | 'table' }> => o?.kind === 'screen' || o?.kind === 'table';
const FIRST = { artnet: 0, sacn: 1, enttec: 0 } as const, NODE: Record<Exclude<Output['kind'], 'sender'>, string> = { table: 'artlux/table@1', screen: 'artlux/screen@1', strip: 'artlux/led-strip@1', light: LIGHT };

// ── where a strip lands ─────────────────────────────────────────────
interface Spot { universe: number; channel: number }
const at = (p: Spot) => p.universe * 512 + p.channel;
/** The first channel after a strip. A light is never cut in two: what does not fit whole starts the next universe. */
export function after(s: Pick<Strip, 'universe' | 'channel' | 'count'>): Spot {
  const room = Math.floor((513 - s.channel) / 3), rest = s.count - room, full = Math.ceil(rest / 170);
  const p = rest <= 0 ? { universe: s.universe, channel: s.channel + s.count * 3 } : { universe: s.universe + full, channel: (rest - (full - 1) * 170) * 3 + 1 };
  return p.channel > 510 ? { universe: p.universe + 1, channel: 1 } : p;
}
/** The first channel after a light, or after the last one of a row: each whole in its universe, as `toUniverses` of ix-room sends them. */
function afterLight(o: LightOut): Spot {
  const { count, step, unit } = lightRow(o);
  let { universe, channel } = o, end = channel;
  for (let k = 0; k < count; k++, channel += step) { if (channel + unit > 513) { universe++; channel = 1; } end = channel + unit; }
  return end > 512 ? { universe: universe + 1, channel: 1 } : { universe, channel: end };
}
const end = (o: Lamps): Spot => (o.kind === 'light' ? afterLight(o) : after(o));
/** How many channels stand together: one light of a strip, or a whole lamp. */
const least = (o: Partial<Lamps>): number => (o.kind === 'light' ? lightRow(o as LightOut).unit : 3);
type Box = { host: string; protocol: Lamps['protocol'] };
const beside = (p: Project, s: Box, not?: Id) => Object.entries(p.room.outputs).flatMap(([id, o]) => (isLamps(o) && id !== not && o.host === s.host && o.protocol === s.protocol ? [o] : []));
/** The next free channel on that box: after the last one there. A box on USB has no second universe: there it stays in the first, and the check says that it does not fit. */
export function nextFree(p: Project, s: Box & Partial<Lamps>, not?: Id): Spot {
  const free = beside(p, s, not).map(end).reduce((a, b) => (at(b) > at(a) ? b : a), { universe: FIRST[s.protocol], channel: 1 });
  return free.channel + least(s) <= 513 ? free : { universe: free.universe + 1, channel: 1 };
}
/** One that goes to another box, or speaks another language, keeps its channels unless somebody has them there. */
export function moved<T extends Lamps>(p: Project, id: Id, s: T): T {
  const taken = beside(p, s, id).some(o => at(o) < at(end(s)) && at(s) < at(end(o)));
  return taken || s.universe < FIRST[s.protocol] || (s.protocol === 'enttec' && s.universe > 0) ? { ...s, ...nextFree(p, s, id) } : s;
}
/** The engine takes nothing else: a name would be looked up again for every packet. */
export const isAddress = (h: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) && h.split('.').every(n => Number(n) < 256);

// ── the colour test ─────────────────────────────────────────────────
export type Seen = 'r' | 'g' | 'b';
/** Every way a strip can be wired. */
export const ORDERS = ['rgb', 'rbg', 'grb', 'gbr', 'brg', 'bgr'] as const satisfies readonly Strip['order'][];
/** Red, then green, were sent in the order `sent`; this is what one saw. Null: twice the same. */
export function orderFrom(sent: Strip['order'], red: Seen, green: Seen): Strip['order'] | null {
  if (red === green) return null;
  const last = (['r', 'g', 'b'] as const).find(c => c !== red && c !== green)!, real = [last, last, last] as Seen[];
  real[sent.indexOf('r')] = red; real[sent.indexOf('g')] = green;
  return real.join('') as Strip['order'];
}

// ── making, naming, removing ────────────────────────────────────────
/** The nodes that send to an output, wherever they stand. */
export const senders = (p: Project, output: Id): { path: string; node: Id; name: string; wired: boolean }[] => graphs(p).flatMap(g => Object.keys(g.graph.nodes).sort().flatMap(node => { const n = g.graph.nodes[node]!; return n.set?.Output === output && outputKind(n.use) ? [{ path: g.path, node, name: nodeName(p, n, node), wired: g.graph.wires.some(w => w.to[0] === node) || Object.keys(n.in ?? {}).length > 0 }] : []; }));
/** A room has one table at most. */
export const hasTable = (p: Project): boolean => Object.values(p.room.outputs).some(o => o.kind === 'table');
/** The nodes whose pages lie on the table: without it nobody sees them. */
export const unseen = (p: Project, id: Id): string[] => {
  if (p.room.outputs[id]?.kind !== 'table') return [];
  const tables = new Set(senders(p, id).filter(s => s.path === 'root').map(s => s.node));
  return [...new Set(p.root.wires.filter(w => tables.has(w.to[0]) && w.to[1] === 'Puck UI').map(w => w.from[0]))].map(n => nodeName(p, p.root.nodes[n]!, n));
};
/** Its node, under those of the room that are already on the canvas. */
export function nodeFor(p: Project, id: Id, o: Output, pins?: PinsOf, lib?: Library): Edit {
  const boxes = [...layout(p, 'root', p.root, undefined, pins, lib).values()], room = boxes.filter(b => b.family === 'room');
  const x = room.length ? Math.max(...room.map(b => b.x)) : boxes.length ? Math.max(...boxes.map(b => b.x + b.w)) + 96 : 0, over = boxes.filter(b => b.x < x + 216 && x < b.x + b.w), snap = (v: number) => Math.ceil(v / 8) * 8;
  return { do: 'addNode', graph: 'root', id: freshId(p.root.nodes, id), node: { use: o.kind === 'sender' ? senderUse(o.by) : NODE[o.kind], at: [snap(x), over.length ? snap(Math.max(...over.map(b => b.y + b.h)) + 24) : 0], name: o.name, set: { Output: id } } };
}
/** `places`: a removed output may have left its place on this PC. A new one must not open there by itself. */
/** What can be added. A sender by its way: that never changes, its node is another one. */
export type NewKind = 'table' | 'screen' | 'strip' | 'light' | SendBy;
export function newOutput(p: Project, kind: NewKind, pins?: PinsOf, lib?: Library, places: object = {}): { id: Id; output: Output; edits: [Edit, Edit] } {
  const all = Object.values(p.room.outputs), id = freshId({ ...places, ...p.room.outputs }, kind === 'ndi' || kind === 'spout' ? 'sender' : kind), name = freshName(all.map(o => o.name), { table: 'Table', screen: 'Screen', strip: 'LEDStrip', light: 'DMXLight', ndi: 'NDISender', spout: 'SpoutSender' }[kind]);
  // One more strip hangs most often on the same box, and is wired in the same order.
  if (kind === 'light') {
    // One more light is most often the same lamp, on the same wire.
    const same = all.filter((o): o is LightOut => o.kind === 'light').at(-1), near = same ?? all.filter(isLamps).at(-1), first = PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!;
    const is = { kind, name, profile: same?.profile ?? first, mode: same?.mode ?? first.modes[0]!.key, host: near?.host ?? '', protocol: near?.protocol ?? 'artnet' as const }, output: LightOut = { ...is, ...nextFree(p, { ...is, universe: 0, channel: 1 }) };
    return { id, output, edits: [{ do: 'setOutput', id, output }, nodeFor(p, id, output, pins, lib)] };
  }
  const last = all.filter((o): o is Strip => o.kind === 'strip').at(-1), box = { host: last?.host ?? '', protocol: last?.protocol ?? 'artnet' as const };
  const output: Output = kind === 'table' ? { kind, name, widthMm: 1660, heightMm: 930 } : kind === 'ndi' || kind === 'spout' ? { kind: 'sender', name, by: kind, width: 1920, height: 1080 } : kind === 'screen' ? { kind, name, width: 1920, height: 1080 } : { kind, name, count: 60, ...box, ...nextFree(p, box), order: last?.order ?? 'rgb' };
  return { id, output, edits: [{ do: 'setOutput', id, output }, nodeFor(p, id, output, pins, lib)] };
}
/** The nodes that have the same name follow: for the author it is one thing. Two outputs never have one name: nobody could tell them apart in the room. */
export const renamed = (p: Project, id: Id, wish: string): Edit[] => { const o = p.room.outputs[id]!, name = freshName(Object.keys(p.room.outputs).filter(x => x !== id).map(x => p.room.outputs[x]!.name), wish); return [{ do: 'setOutput', id, output: { ...o, name } }, ...senders(p, id).filter(s => s.name === o.name).map((s): Edit => ({ do: 'renameNode', graph: s.path, id: s.node, name }))]; };
export const removed = (p: Project, id: Id): Edit[] => {
  const by = new Map<string, Id[]>();
  for (const s of senders(p, id)) by.set(s.path, [...(by.get(s.path) ?? []), s.node]);
  return [...graphs(p).filter(g => by.has(g.path)).flatMap(g => removal(g.graph, g.path, by.get(g.path)!)), { do: 'removeOutput', id }];
};

// ── what it shows ───────────────────────────────────────────────────
/** What can be seen of a pile of layers, bottom first, with how much of each. */
export function seen(layers: readonly Layer[]): { layer: Layer; part: number }[] {
  let left = 1;
  return [...layers].reverse().flatMap(layer => { const part = left * Math.min(1, Math.max(0, layer.opacity)); left -= part; return part > 0.01 ? [{ layer, part }] : []; }).reverse();
}
export const seenText = (layers: readonly Layer[]) => [...new Set(seen(layers).map(s => pictureText(s.layer.picture)))].join(' + ') || 'black';

// ── the line of a strip on its picture ──────────────────────────────
export type ReadLine = Pick<Sampled, 'from' | 'to' | 'width'>;
/** The node whose picture the strip reads: the first by its id, as in ix-room. Undefined: nothing is wired to its *Picture*. */
export function readerOf(p: Project, output: Id): { id: Id; set: GraphNode['set'] } | undefined {
  const id = senders(p, output).find(s => s.path === 'root')?.node;
  return id !== undefined && p.root.wires.some(w => w.to[0] === id && w.to[1] === 'Picture') ? { id, set: p.root.nodes[id]!.set } : undefined;
}
const unit = (v: number) => Math.min(1, Math.max(0, v)), fine = (v: number) => Math.round(v * 1000) / 1000;
/** What is not set, or damaged, is as the room has it: along the middle. */
export function lineOf(set: GraphNode['set']): ReadLine {
  const point = (v: unknown, x: number): Point => { const p = v as Partial<Point> | null | undefined; return typeof p?.x === 'number' && typeof p.y === 'number' ? { x: unit(p.x), y: unit(p.y) } : { x, y: 0.5 }; };
  return { from: point(set?.From, 0), to: point(set?.To, 1), width: typeof set?.Width === 'number' ? unit(set.Width) : 0.1 };
}
/** The lines one mostly wants. The first light of an upright one is below. */
export const LINES: { name: string; from: Point; to: Point }[] = [
  { name: 'Left edge', from: { x: 0, y: 1 }, to: { x: 0, y: 0 } }, { name: 'Right edge', from: { x: 1, y: 1 }, to: { x: 1, y: 0 } },
  { name: 'Top', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } }, { name: 'Bottom', from: { x: 0, y: 1 }, to: { x: 1, y: 1 } }, { name: 'Middle', from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 } }];
/** An end under the hand: it stays on the picture, and is caught by the edges and the middle. */
export function moveEnd(p: Point, by: Point, free: boolean): Point {
  const to = (v: number) => { const u = unit(v), near = free ? undefined : [0, 0.5, 1].find(x => Math.abs(x - u) < 0.025); return near ?? fine(u); };
  return { x: to(p.x + by.x), y: to(p.y + by.y) };
}
/** Both ends together: the line keeps its length and stops at the edge. */
export function moveLine(l: ReadLine, by: Point): Pick<ReadLine, 'from' | 'to'> {
  const d = (k: 'x' | 'y') => Math.min(1 - Math.max(l.from[k], l.to[k]), Math.max(-Math.min(l.from[k], l.to[k]), by[k])), dx = d('x'), dy = d('y'), at = (p: Point) => ({ x: fine(p.x + dx), y: fine(p.y + dy) });
  return { from: at(l.from), to: at(l.to) };
}
export interface Band { /** Where it begins, 0 to 1 of the picture. */ from: Point; /** In heights of the picture. */ length: number; half: number; angle: number; corners: Point[] }
/** What the lights really read (ix-engine, strip.ts): near an edge the band moves inwards until all of it is on the picture. `wide`: width by height of the picture. */
export function bandOf(line: ReadLine, wide: number): Band {
  const P = { x: line.from.x * wide, y: line.from.y }, Q = { x: line.to.x * wide, y: line.to.y };
  let p = P, q = Q, dir = { x: 1, y: 0 }, half = 0;
  // Moving the ends turns the line a little, and that moves the band: each round halves what is left.
  for (let i = 0; i < 24; i++) {
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length > 1e-9) dir = { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
    const dx = Math.abs(dir.x), dy = Math.abs(dir.y);
    half = Math.max(0.0005, Math.min(Math.max(line.width, 0.001) / 2, dy > 1e-9 ? wide / 2 / dy : Infinity, dx > 1e-9 ? 0.5 / dx : Infinity));
    const ex = Math.min(wide / 2, dy * half), ey = Math.min(0.5, dx * half), keep = (r: Point) => ({ x: Math.min(wide - ex, Math.max(ex, r.x)), y: Math.min(1 - ey, Math.max(ey, r.y)) });
    p = keep(P); q = keep(Q);
  }
  const n = { x: -dir.y * half, y: dir.x * half }, at = (r: Point, s: number): Point => ({ x: (r.x + n.x * s) / wide, y: r.y + n.y * s });
  return { from: { x: p.x / wide, y: p.y }, length: Math.hypot(q.x - p.x, q.y - p.y), half, angle: Math.atan2(dir.y, dir.x), corners: [at(p, -1), at(q, -1), at(q, 1), at(p, 1)] };
}

// ── the app's side: which window, which monitor ─────────────────────
/** Where a screen, or the table, is on THIS PC. Kept by the app, never in the project. Closed, it still knows how it was. Absent: a window, closed. */
export type ScreenPlace = { open: boolean; as: 'window'; x?: number; y?: number; width?: number; height?: number } | { open: boolean; as: 'full'; display: string };
/** What the page *Mapping* tells its editor. */
export interface MappingPlace { /** Every screen of the room, in their order. */ screens: { id: Id; name: string; /** How many slices and other pictures. */ parts?: number }[]; choose(output: Id): void; /** Only to look at, as while a proposal is shown or tried: this project then, and nothing can be changed. */ proposed?: Project; /** The rest about this screen: where its window is, its size. Absent: it stands elsewhere. */ details?: ReactNode; /** Below the screens: the mappings that are kept by name. */ saved?: ReactNode }
export interface SoundNow { /** The sound outputs of this PC, by name. */ devices: readonly string[]; /** '': the one that the system uses. */ name: string; volume: number; mute: boolean; /** Ms all sounds come later, or the films earlier (below 0). */ delay: number; /** Blackout is on: nobody hears anything now. */ dark: boolean; /** In words: the chosen one is not there, or there is none. */ says: string | null }
/** The sound of this PC (`src/sound.tsx`). `now` gives the same object until `on` calls. */
export interface SoundSide { now(): SoundNow; on(f: () => void): () => void; set(part: Partial<Pick<SoundNow, 'name' | 'volume' | 'mute' | 'delay'>>): void; /** Two short tones. */ test(): void }
/** One lamp of the library, enough to find it. */
export interface LampRow { id: string; manufacturer: string; model: string; aliases?: string[]; categories?: string[]; modes: { name: string; footprint: number }[]; /** The person added it, here or in ArtLux Show. `unchecked`: a draft that nobody compared with the manual. */ own?: 'mine' | 'unchecked' }
export interface LampLibrary { list(): Promise<LampRow[]>; /** All of one. Null: it cannot be read. */ get(id: string): Promise<LightProfile | null>; /** A new one from a .gdtf file, dropped or chosen by the person (null). Null: they gave up. Absent: no such button. */ bring?(from: File | null): Promise<{ profile: LightProfile } | { why: string } | null> }
/** What fits every word that was written, best first: by maker, name and kind. */
export function findLamps(rows: readonly LampRow[], text: string, most = 30): LampRow[] {
  const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return rows.flatMap(row => {
    const name = plain(`${row.manufacturer} ${row.model}`), all = plain([name, ...row.aliases ?? [], ...row.categories ?? []].join(' ')), tight = all.replace(/[^a-z0-9]/g, '');
    if (!words.every(w => all.includes(w) || (w.replace(/[^a-z0-9]/g, '') && tight.includes(w.replace(/[^a-z0-9]/g, ''))))) return [];
    return [{ row, name, rank: words.reduce((n, w) => n + (name.split(' ').some(x => x.startsWith(w)) ? 0 : name.includes(w) ? 1 : 2), 0) }];
  }).sort((a, b) => a.rank - b.rank || (a.name < b.name ? -1 : 1)).slice(0, most).map(x => x.row);
}
/** Where the sensor of this project is heard on this PC. Never in the project. */
export interface SensorPlace { port: number; /** Name of the network card. Null: this PC only. */ card: string | null; /** Only from this address. */ from?: string }
/** A surface as the sender calls it: its size and its dots, in metres from its middle, y away from the sensor. */
export interface SensorSurface { surface: string; width: number; height: number; dots: { x: number; y: number }[] }
export interface SensorNow {
  place: SensorPlace; /** The network cards of this PC. */ cards: { name: string; address: string }[];
  /** `waits`: open, and nothing is heard. */ is: 'off' | 'waits' | 'there' | 'taken' | 'wrong'; /** In words. */ why: string | null;
  perSecond: number; dropped: number; surfaces: SensorSurface[];
  /** What arrives, by address. Null: not asked for. */ messages: { address: string; value: string; perSecond: number }[] | null;
  /** The dots as the tracker takes them. Null: silence. */ snap: TrackingSnapshot | null;
  /** The hands of all surfaces as they are now: those that have been seen long enough to press. Metres. */ hands: { surface: string; x: number; y: number }[];
  /** A take of this name stands in for the sensor. */ playing?: string;
}
/** What the page lays on the floor, over the screens of an area. Places are those of the whole picture, 0 to 1 from the top left. */
export type FloorPicture = { kind: 'grid'; lines: [[number, number], [number, number]][]; labels: { at: [number, number]; text: string }[] }
  /** Dark, with the mark that is asked for, ticks on those that are taken, and words. `number` 0: the middle one, without a number. */
  | { kind: 'marks'; mark: { at: [number, number]; number: number } | null; done: [number, number][]; say: string };
/** The page *Sensor* (main/hears.ts in the app). `now` gives the same object until `on` calls; null: not heard from yet. */
export interface SensorSide {
  now(): SensorNow | null; on(f: () => void): () => void;
  /** The page is seen, or no longer: only then are dots and messages sent to it. */ watch(on: boolean, messages: boolean): void;
  set(place: SensorPlace): void;
  /** On these screens, over what they play, darkened by `over`. Null: taken away. `size`: of the picture. */
  floor(screens: readonly Id[], picture: FloorPicture | null, over: number, size: { width: number; height: number }): void;
  /** One picture over these two screens, folded where floor and wall meet: what changes on them (ix-map). Absent: no such button. */
  fold?(floor: Id, wall: Id, project: Project): Promise<Edit[]>;
  /** A show plays: nothing is laid on the floor. */ showing: boolean;
  /** Recording the sensor and playing it back (takes.tsx). Absent: no such part. */ takes?: TakeSide;
}
/** How one device of the room is now. The app says it (main/talk.ts). */
export interface DeviceState {
  /** `off`: no address yet. `waits`: nobody is there. `asks`: it needs the network, and nobody has allowed it. */ is: 'off' | 'waits' | 'there' | 'asks' | 'wrong'; /** In words. */ why: string | null;
  /** The person at this PC has said yes. */ allowed: boolean; /** Also to sending there by OSC. Null: no question. */ sends: boolean | null; /** Where the device connects or sends to, the best one first. */ at: string[]; /** So many boards are connected. */ links: number;
  /** The last message each way. `ago`: in ms. */ heard: { ago: number; text: string; perSecond: number } | null; said: { ago: number; text: string } | null;
}
export interface TalkSide { now(): Readonly<Record<Id, DeviceState>>; on(f: () => void): () => void; /** The network may reach its port on this PC, or this PC may connect to it. Kept on this PC, never in the project. */ allow(device: Id, on: boolean, /** To sending there by OSC. */ sends?: true): void; /** One message, now. */ send(device: Id, name: string, value: TalkValue): void }
export interface OutputsSide {
  /** Absent: a preview. Then the devices are only names and addresses. */ talk?: TalkSide;
  /** Absent: no such button. */ sound?: SoundSide;
  /** The sensor of the floor. Absent: no such button. */ sensor?: SensorSide;
  /** In the help: only its pictures. Nothing can be opened, sent or made dark. */ still?: true;
  /** The monitors of this PC. `table`: it is the table's, and is not offered. `app`: the window of the app is on it. */
  displays: { id: string; name: string; width: number; height: number; table?: boolean; app?: boolean }[];
  /** By output. The app writes here too: moved, resized, closed from its title bar (`open: false`). Sizes are those of the picture, in real pixels, without the title bar. */
  places: Record<Id, ScreenPlace>;
  /** What the author asks for. The page shows only what comes back in `places`. */
  place(output: Id, place: ScreenPlace): void;
  /** Its window comes before the others. Absent: no button. */
  front?(output: Id): void;
  /** Full screen on another monitor, and the strips. False when a project opens; the page asks before it says `true`. */
  live: boolean; setLive(on: boolean): void;
  /** All outputs in the room are black; the piece goes on, and so does the table in the app. */
  dark: boolean; setDark(on: boolean): void;
  identify(output: Id): void;
  /** A whole strip in one colour, 0 to 1 each, sent in the order the project gives it now. Null: back to what it plays. `at`: of a row of lights only this one, from 0; the others are dark. */
  light(output: Id, rgb: [number, number, number] | null, at?: number): void;
  /** The library of lamps. Absent: only the plain ones. */
  lamps?: LampLibrary;
  /** The DMX boxes on USB, by the name that the room gives them: their ports on this PC. Absent: none can be used here. */
  ports?: Record<string, string>; setPort?(box: string, port: string | null): void;
  /** Why no picture can go out as NDI on this PC. Absent: it can. */
  noNdi?: string;
  /** Why a sender of this way sends nothing on this PC. No entry: it can. */
  noSend?: Partial<Record<SendBy, string>>;
  /** The serial ports that this PC has now. Asked only when the author opens the list. */
  serial?(): Promise<string[]>;
  /** Only what the page cannot know: a strip that is sent to, a monitor that is gone, a trouble. No entry: nothing to say. */
  states: Record<Id, { state: 'sending' | 'missing' | 'problem'; text?: string }>;
  /** The live picture of a screen or a strip: an element that fills its parent, draws by itself, and says in one line what it cannot show. Asked once for each window; it draws nothing while its parent is not displayed. Absent: the canvas draws a simple one. */
  preview?(output: Id): ReactNode;
  /** The page *Mapping* for a screen: the slices of its picture, corners, curves and soft edges. It fills its parent, and changes the project with `send`: the same `merge` for one drag. Absent: no such page. */
  map?(output: Id, send: (edits: Edit[], merge?: string) => boolean, page: MappingPlace): ReactNode;
  /** A saved mapping as one file outside of the project, and one back into it, with the calibration files it needs. The app asks where. Absent: no such buttons. */
  mappings?: { out(m: SavedMapping): Promise<Done>; in(): Promise<Done<{ mapping: SavedMapping }>> };
  /** The live picture that a strip reads, not bent to its line: it fills its parent, and is transparent where nothing is. `onWide`: width by height of the uppermost film or image; its parent then has that shape. It may be there twice. Absent: a simple one, without films. */
  reads?(output: Id, onWide: (wide: number) => void): ReactNode;
  /** The address of a small picture of a film or an image. Absent: its name is shown. */
  picture?(layer: { kind: 'film' | 'image'; file: string; time?: number }): string | undefined;
}
/** The place for an output that came back, as by an undo. Not over the app, and not where another one is now: there it stays closed. */
export function placeBack(side: Pick<OutputsSide, 'displays' | 'places'>, was: ScreenPlace): ScreenPlace {
  if (!was.open || was.as === 'window') return was;
  const d = side.displays.find(d => d.id === was.display), held = Object.values(side.places).some(p => p.open && p.as === 'full' && p.display === was.display);
  return !d || d.app || held ? { ...was, open: false } : was;
}
const CLOSED: ScreenPlace = { open: false, as: 'window' };
export const placeOn = (side: Pick<OutputsSide, 'places'>, id: Id): ScreenPlace => (Object.hasOwn(side.places, id) ? side.places[id]! : CLOSED);
/** Is a screen really there? The app opens exactly these: a window is at the desk and needs nobody's yes; another monitor waits for "Send to the room". */
export function isShown(side: Pick<OutputsSide, 'places' | 'displays' | 'live'>, id: Id): boolean {
  const p = placeOn(side, id), d = p.as === 'full' ? side.displays.find(d => d.id === p.display) : undefined;
  return p.open && (p.as === 'window' || (!!d && !d.table && (side.live || !!d.app)));
}
/** Is it known where the bytes for these lamps go? A box on USB has a port on this PC, all others an address in the room. Null: yes. */
export const noWay = (side: Pick<OutputsSide, 'ports'> | undefined, o: Lamps): string | null => (o.protocol === 'enttec' ? (side?.ports && Object.hasOwn(side.ports, o.host) ? null : 'Choose its USB port first') : isAddress(o.host) ? null : 'It needs an address first');
export const NOT_LIVE = 'Nothing goes to the room yet: switch on "Send to the room"';
/** Why nothing of it can be seen in the room now. Null: it can. */
export function whyNot(side: OutputsSide, id: Id, o: Output): string | null {
  if (isLamps(o)) return noWay(side, o) !== null ? noWay(side, o) : !side.live ? NOT_LIVE : side.dark ? 'Blackout is on' : null;
  if (o.kind === 'sender') return side.noSend?.[o.by] ?? (!side.live ? NOT_LIVE : side.dark ? 'Blackout is on' : null);
  const p = placeOn(side, id), d = p.as === 'full' ? side.displays.find(d => d.id === p.display) : undefined;
  if (!p.open) return 'It is closed: open it first';
  if (p.as === 'full' && (!d || (Object.hasOwn(side.states, id) && side.states[id]!.state === 'missing'))) return 'Its display is not there';
  if (d?.table) return 'That display is the one of the table: choose another one';
  // The visitors are at the table: a blackout is for the room around them (room.md §7).
  return !isShown(side, id) ? NOT_LIVE : side.dark && o.kind !== 'table' ? 'Blackout is on' : null;
}
/** One honest word. What we cannot know is not said: a strip never answers. */
export function stateOf(side: OutputsSide | undefined, id: Id, o: Output): { word: string; level?: 'on' | 'warning' | 'error'; text?: string } {
  const s = side && Object.hasOwn(side.states, id) ? side.states[id] : undefined, text = s?.text !== undefined ? { text: s.text } : {};
  if (!side || side.still) return { word: 'preview' };
  if (s?.state === 'problem') return { word: 'problem', level: 'error', ...text };
  if (isLamps(o)) {
    if (s?.state === 'missing') return { word: 'missing', level: 'warning', ...text };
    return !side.live ? { word: 'preview' } : side.dark ? { word: 'dark' } : noWay(side, o) !== null ? { word: o.protocol === 'enttec' ? 'no port' : 'no address', level: 'warning', text: noWay(side, o)! } : s ? { word: 'sending', level: 'on', ...text } : { word: 'not sent' };
  }
  if (o.kind === 'sender') return side.noSend?.[o.by] !== undefined ? { word: 'not possible', level: 'warning', text: side.noSend[o.by]! } : !side.live ? { word: 'preview' } : side.dark ? { word: 'dark' } : s ? { word: 'sending', level: 'on', ...text } : { word: 'not sent' };
  const p = placeOn(side, id);
  if (!p.open) return { word: 'closed' };
  if (s?.state === 'missing' || (p.as === 'full' && !side.displays.some(d => d.id === p.display))) return { word: 'missing', level: 'warning', text: 'Its display is not there', ...text };
  if (!isShown(side, id)) { const why = whyNot(side, id, o); return why === NOT_LIVE ? { word: 'not sent yet', text: why } : { word: 'not possible', level: 'warning', ...(why !== null && { text: why }) }; }
  return side.dark && o.kind !== 'table' ? { word: 'dark' } : { word: p.as === 'window' ? 'window' : 'full screen', level: 'on' };
}
