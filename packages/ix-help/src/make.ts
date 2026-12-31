// How a patch of the help is written down: what stands in it, column by column, and the wires. The places come from here, so that all of them look alike.
import { COUNT, FORMAT, INDEX, IO_BOX, libraryPins, LIGHT, PLAIN_LIGHTS, REGION_EDGE, REGION_PAD, roomPins, SENDERS, writeTracks, writtenIn } from '@artlux/ix-contracts';
import { ON_PAGE } from '@artlux/ix-graph';
import type { Arrow, Channel, Colour, Graph, GraphNode, HelpPatch, Id, LightOut, LightProfile, Machine, Output, Part, Piece, Pin, Pins, PinSpec, RoomDevice, SendBy, TableThing, Track, Value, ValueKind } from '@artlux/ix-contracts';

/** A node before it has its place. */
export type Bare = Omit<GraphNode, 'at'>;
export const node = (word: string, set?: Record<string, Value>, more: Partial<Bare> = {}): Bare => ({ use: `artlux/${word}@1`, ...(set && { set }), ...more });
/** An input without a wire: a number, or anything else. */
export const is = (values: Record<string, Value>): Pick<GraphNode, 'in'> => ({ in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) });
export const follows = (pin: string, channel: Id): Pick<GraphNode, 'in'> => ({ in: { [pin]: { channel } } });
export const wires = (list: string): Graph['wires'] => list.split(';').filter(l => l.trim()).map(l => {
  const pin = (p: string): [string, string] => { const s = p.trim(), i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; }, [a, b] = l.split('>');
  return { from: pin(a!), to: pin(b!) };
});
export const channel = (name: string, kind: ValueKind, start: Value, more: Partial<Channel> = {}): Channel => ({ name, kind, start, of: 'table', write: 'all', ...more });

// ── what is seen ────────────────────────────────────────────────────
const at = (o: string, set?: Record<string, Value>, more?: Partial<Bare>) => [{ Output: o.toLowerCase(), ...set }, { name: o, ...more }] as const;
/** `name` is the name of its output too: the room of a patch has what its nodes name, and nothing else. */
export const screen = (name = 'Wall'): Bare => node('screen', ...at(name));
export const strip = (name = 'Lamps', set?: Record<string, Value>, more?: Partial<Bare>): Bare => node('led-strip', ...at(name, set, more));
/** `Head` is a moving head, all others are a row of six plain lamps. */
export const light = (name: string, more?: Partial<Bare>): Bare => node('dmx-light', ...at(name, undefined, more));
/** A picture for other programs: over the network, or on this PC. */
export const sender = (by: SendBy, name: string): Bare => node(`${by}-sender`, ...at(name));
const deep = (key: string, label: string, reach: number) => ({ key, label, role: key, resolution: 2, default: 0.5, min: -reach, max: reach, unit: 'deg' });
const plainOf = (key: string) => ({ key, label: key[0]!.toUpperCase() + key.slice(1), role: key, resolution: 1, default: 0 });
/** No real product: enough of one to see it move. */
const HEAD_LAMP: LightProfile = { id: 'help/head', manufacturer: 'Example', model: 'Moving Head', channels: [deep('pan', 'Pan', 270), deep('tilt', 'Tilt', 135), ...['dimmer', 'red', 'green', 'blue'].map(plainOf)],
  modes: [{ key: 'all', name: '8ch', footprint: 8, slots: [['pan', 0], ['pan', 1], ['tilt', 0], ['tilt', 1], ['dimmer', 0], ['red', 0], ['green', 0], ['blue', 0]].map(([channelKey, byte]) => ({ channelKey: channelKey as string, byte: byte as number })) }] };
const lampOf = (id: Id, universe = 0): LightOut => ({ kind: 'light', name: id, mode: 'all', host: '127.0.0.1', universe, channel: 1, protocol: 'artnet', ...(id === 'head' ? { profile: HEAD_LAMP } : { profile: PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!, count: 6 }) });
export const table = (): Bare => node('table', ...at('Table'));

// ── things that many patches share ──────────────────────────────────
/** The table of the help: the eight planets, with their diameter in kilometres. */
export const PLANETS = 'assets/planets.csv';
/** Five pictures of one place, for *PictureFolder*. */
export const DAY = 'assets/day';
export const FILMS = { waves: 'assets/waves.mp4', embers: 'assets/embers.mp4', count: 'assets/count.mp4' };
/** Of each film, in ms: it ends where it began. */
export const FILM_MS = 8000;
/** Never named after its file: the name would stay when another file is chosen, and lie. `name` says what it is for. */
export const film = (which: keyof typeof FILMS, name?: string): Bare => node('video-file', { File: FILMS[which] }, name ? { name } : {});
/** A Timeline with tracks, as long as a film. The first track lies in front. */
export const tracked = (inputs: string[], tracks: Track[]): Bare => node('timeline', { Length: FILM_MS, Loop: true, Tracks: writeTracks({ inputs, tracks }) });
/** One track of pictures: [input, from, to in seconds, fade in seconds]. Its clips have ids of their own, made of its name. */
export const clips = (name: string, ...list: [input: string, from: number, to: number, fade?: number][]): Track => ({ id: name.toLowerCase(), name, kind: 'pictures', clips: list.map(([i, a, b, fade], n) => ({ id: `${name.toLowerCase()}${n + 1}`, in: i, start: a * 1000, length: (b - a) * 1000, ...(fade && { fadeIn: fade * 1000, fadeOut: fade * 1000 }) })) });
export const image = (file: string): Bare => node('image-file', { File: `assets/${file}` });
/** The 3D scene of the help: a kite with a clear front. The pins are those of its scene.json. */
export const KITE = 'assets/scenes/kite', KITE_PINS = '{"inputs":[{"name":"Size","kind":"number","value":1,"min":0,"max":3},{"name":"Glow","kind":"number","value":0,"min":0,"max":1}],"events":["Tapped"]}';
export const scene = (): Bare => node('scene-file', { File: KITE }, { name: 'Kite' });
export const layer = (): Bare => node('layer', { Pins: KITE_PINS });
export const TABLE = { widthMm: 1660, heightMm: 930 }, MIDDLE = { x: TABLE.widthMm / 2, y: TABLE.heightMm / 2 };
/** Puck 1 lies in the middle when a help opens. What one must see or tap lies here, beside it. */
export const ASIDE = { x: 400, y: MIDDLE.y };
export const rgb = (hex: string): Colour => ({ r: parseInt(hex.slice(0, 2), 16) / 255, g: parseInt(hex.slice(2, 4), 16) / 255, b: parseInt(hex.slice(4, 6), 16) / 255 });
/** From cold to warm: two ends that nobody mixes up, also with weak eyes for red and green. */
export const COLD = rgb('1b4fd8'), WARM = rgb('ff8a1f'), DARK = rgb('0b1026');
export const colours = (list: Value[], loop = false): Bare => node('value-to-colour', { Colours: list.length, ...Object.fromEntries(list.map((c, i) => [`Colour ${i + 1}`, c])), ...(loop && { Loop: true }) });
export const coldToWarm = (): Bare => colours([COLD, WARM]);
export const rainbow = (): Bare => colours([rgb('e8433f'), rgb('f2b81f'), rgb('35b46a'), rgb('2f7de0'), rgb('9a4fd0')], true);

/** States in a row, and arrows between them. */
export function machine(states: Record<Id, { name: string; sets?: { channel: Id; to: Value }[]; play?: Id }>, arrows: [from: Id, to: Id, when: Arrow['when'], fade?: number][]): Machine {
  const ids = Object.keys(states);
  return { first: ids[0]!, states: Object.fromEntries(ids.map((id, i) => [id, { ...states[id]!, at: [i * 240, 0] }])), arrows: arrows.map(([from, to, when, fade], i) => ({ id: `a${i + 1}`, from, to, when, ...(fade && { fade }) })) };
}
export const automata = (name: string, m: Machine): Bare => ({ use: 'automata', name, machine: m });

// ── where it stands ─────────────────────────────────────────────────
const HEAD = 24, ROW = 24, NODE = 168, GAP = 56, BETWEEN = 24, GRID = 8, NOTE = 300, ABOVE = 24;
interface Size { w: number; h: number; /** The height of a pin, from the top of its node. */ pin: (side: 'in' | 'out', name: string) => number }
/** These show their picture open on the node (16:9). */
const OPEN = new Set(['renderer-3d', 'renderer-2d', 'shader', 'three', 'preview'].map(w => `artlux/${w}@1`)), PICTURE = 94;
export const pictureRoom = (n: Pick<GraphNode, 'use' | 'set'>): number => (OPEN.has(n.use) && n.set?.Space !== 'Table' ? PICTURE : 0);
/** Of an IOBox only the value has a row, and what is seldom used has one when it was changed. */
export const hiddenSet = (n: Pick<GraphNode, 'use' | 'set'>, s: PinSpec, wired: ReadonlySet<string>): boolean => !!s.optional && (s.kind === 'choice' || s.kind === 'switch') && n.set?.[s.name] === undefined || n.use === IO_BOX && (s.name !== writtenIn(n.set ?? {}).name || wired.has('Input'));
/** Written in the page Code, so they have no row on the node. */
export const inCode = (use: string, set: string): boolean => (set === 'Code' || set === 'Pins') && ['three', 'shader', 'shader-material'].some(w => use === `artlux/${w}@1`);
/** What the canvas draws (ix-canvas, geometry.ts), near enough to keep nodes apart and to see where a wire runs. */
function size(n: Bare, wired: ReadonlySet<string>, used: ReadonlySet<string>, parts: Record<Id, Part>, edge: Pins): Size {
  const row = (i: number) => HEAD + ROW * (Math.max(0, i) + 0.5);
  if (n.machine) return { w: Math.max(...Object.values(n.machine.states).map(s => s.at[0] + Math.max(88, s.name.length * 8.2 + 62))) + 96, h: 200 + Math.max(...Object.values(n.machine.states).map(s => s.at[1])), pin: () => row(0) };
  const part = parts[n.use.slice(n.use.indexOf(':') + 1)];
  // A frame shows its inside, and its pins stand on its edges: three rows of its own on the left, then the inputs.
  if (part?.region) return { w: part.region.size[0] + 2 * REGION_EDGE, h: HEAD + Math.max(part.region.size[1], ...Object.values(part.graph.nodes).map(x => x.at[1] + 170), ROW * (4 + part.inputs.length)), pin: (side, name) => { const i = (side === 'in' ? part.inputs : part.outputs).findIndex(x => x.name === name); return row(side === 'out' ? i : i < 0 ? 1 : 3 + i); } };
  const pins: Pins = n.use === 'in' ? { in: [], out: edge.in } : n.use === 'out' ? { in: edge.out, out: [] } : part ? { in: part.inputs, out: part.outputs } : (n.use === LIGHT ? roomPins(n.use, { [String(n.set?.Output)]: lampOf(String(n.set?.Output)) }, n.set) : libraryPins(n.use, n.set ?? {})) ?? { in: [], out: [] };
  const ins = pins.in.filter(p => !p.optional || wired.has(p.name)).map(p => p.name), outs = pins.out.filter(p => !p.optional || used.has(p.name)).map(p => p.name), set = n.use === 'artlux/led-strip@1' ? 0 : (pins.set ?? []).filter(s => s.kind !== 'content' && s.name !== 'Output' && !hiddenSet(n, s, wired) && !inCode(n.use, s.name) && (s.name !== 'Tracks' || n.set?.Tracks) && (!ON_PAGE.has(n.use) || s.name === 'On Page' && n.set?.[s.name])).length;
  return { w: NODE, h: HEAD + pictureRoom(n) + ROW * (ins.length + outs.length + set + (part || n.use === 'in' || n.use === 'out' ? 1 : 0)), pin: (side, name) => row(side === 'in' ? ins.indexOf(name) : ins.length + set + outs.indexOf(name)) };
}
/** Words over the drawing, in a row, the first one first. */
const noteAt = (i: number): [number, number] => [i * (NOTE + ABOVE), -120];
export interface Drawing { /** From left to right; in each column from top to bottom. */ columns: Record<Id, Bare>[]; wires: string; notes?: string[] }
/** The places are searched for when somebody asks for the nodes, and then kept: all of them together take a second, and whoever starts needs a few or none. */
export function graph(d: Drawing, parts: Record<Id, Part> = {}, /** What a part receives and gives. */ edge: Pins = { in: [], out: [] }, /** The inside of a frame: its edges stand beside the nodes, level with the top one. */ framed = false): Graph {
  const w = wires(d.wires); let nodes: Graph['nodes'] | undefined;
  return { get nodes() { return nodes ??= placed(d, w, parts, edge, framed); }, wires: w };
}
function placed({ columns, notes = [] }: Drawing, w: Graph['wires'], parts: Record<Id, Part>, edge: Pins, framed: boolean): Graph['nodes'] {
  const nodes: Graph['nodes'] = Object.fromEntries(notes.map((Text, i) => [`note${i + 1}`, { ...node('note', { Text, Width: NOTE }), at: noteAt(i) }]));
  const sizes = columns.map(c => Object.entries(c).map(([id, n]) => size(n, new Set(w.filter(x => x.to[0] === id).map(x => x.to[1])), new Set(w.filter(x => x.from[0] === id).map(x => x.from[1])), parts, edge))), high = sizes.map(l => l.reduce((a, s) => a + s.h + BETWEEN, -BETWEEN)), most = Math.max(...high);
  const boxes = new Map<Id, Size & { x: number; y: number; column: number }>(), columnsOf = columns.map(c => Object.keys(c));
  let x = 0;
  columnsOf.forEach((c, i) => {
    c.forEach((id, k) => boxes.set(id, { ...sizes[i]![k]!, x, y: 0, column: i }));
    x += Math.ceil((Math.max(...sizes[i]!.map(s => s.w)) + GAP) / GRID) * GRID;
  });
  const lead = framed ? { x: -REGION_EDGE - REGION_PAD, y: 0, w: REGION_EDGE, h: 0, column: -1, pin: (_: string, name: string) => { const i = edge.in.findIndex(p => p.name === name); return HEAD + ROW * ((i < 0 ? [INDEX, COUNT, 'start'].indexOf(name) : 3 + i) + 0.5); } } : null, tail = framed ? { x: x - GAP + REGION_PAD, y: 0, w: REGION_EDGE, h: 0, column: columns.length, pin: (_: string, name: string) => HEAD + ROW * (edge.out.findIndex(p => p.name === name) + 0.5) } : null;
  const box = (id: Id) => (framed && id === 'in' ? lead! : framed && id === 'out' ? tail! : boxes.get(id));
  // A wire that passes behind a node seems to come out of it, and a drawing that is spread out cannot be read at once. So: no hidden wire, then as low as it can be, then wires that run straight.
  const all = [...boxes.values()], ends = w.flatMap(l => { const a = box(l.from[0]), b = box(l.to[0]); return a && b && b.column > a.column ? [{ a, b, out: a.pin('out', l.from[1]), in: b.pin('in', l.to[1]), between: all.filter(o => o.column > a.column && o.column < b.column) }] : []; });
  const cost = () => {
    let bad = 0, bent = 0; if (framed) lead!.y = tail!.y = Math.min(...all.map(b => b.y)) - HEAD - REGION_PAD;
    for (const l of ends) {
      const x0 = l.a.x + l.a.w, y0 = l.a.y + l.out, x1 = l.b.x, y1 = l.b.y + l.in, d = Math.max(36, (x1 - x0) * 0.45);
      bent += Math.abs(y1 - y0);
      if (l.between.length) for (let t = 0.03; t < 1; t += 0.03) {
        const u = 1 - t, px = u ** 3 * x0 + 3 * u * u * t * (x0 + d) + 3 * u * t * t * (x1 - d) + t ** 3 * x1, py = (u ** 3 + 3 * u * u * t) * y0 + (3 * u * t * t + t ** 3) * y1;
        if (l.between.some(o => px > o.x - 6 && px < o.x + o.w + 6 && py > o.y - 10 && py < o.y + o.h + 10)) bad++;
      }
    }
    return bad * 10000 + (Math.max(...all.map(b => b.y + b.h)) - Math.min(...all.map(b => b.y))) * 2 + bent;
  };
  const apart = (i: number) => columnsOf[i]!.every((id, k, c) => { const a = k ? boxes.get(c[k - 1]!)! : undefined; return !a || boxes.get(id)!.y >= a.y + a.h + BETWEEN; });
  /** From one beginning, the best that small steps reach: one node, or it and all below it in its column. */
  const settle = (lean: number) => {
    columnsOf.forEach((c, i) => { let y = Math.floor((most - high[i]!) * lean / GRID) * GRID; for (const id of c) { const b = boxes.get(id)!; b.y = y; y += Math.ceil((b.h + BETWEEN) / GRID) * GRID; } });
    let least = cost();
    for (let round = 0; round < 12; round++) {
      const before = least;
      columnsOf.forEach((c, i) => c.forEach((_, k) => { for (const some of [c.slice(k), c.slice(k, k + 1)]) {
        const move = (by: number) => { for (const id of some) boxes.get(id)!.y += by; };
        let best = 0;
        for (let s = 1; s <= 24; s++) for (const by of [s * GRID, -s * GRID]) { move(by); if (apart(i)) { const n = cost(); if (n < least) { least = n; best = by; } } move(-by); }
        move(best);
      } }));
      if (least === before) break;
    }
    return { least, ys: all.map(b => b.y) };
  };
  const found = [0.5, 0, 1].map(settle).reduce((a, b) => (b.least < a.least ? b : a));
  all.forEach((b, i) => { b.y = found.ys[i]!; });
  const top = Math.min(...all.map(b => b.y));
  columns.forEach(c => { for (const [id, n] of Object.entries(c)) { const b = boxes.get(id)!; nodes[id] = { ...n, at: [b.x, b.y - top] }; } });
  return nodes;
}

export const part = (id: Id, name: string, inputs: Pin[], outputs: Pin[], d: Drawing): Part => ({ format: FORMAT, id, name, inputs, outputs, graph: graph(d, {}, { in: inputs, out: outputs }) });
/** The things on the one page of a puck. Their outputs that leave it are named in `wires` and `outputs`. */
export const puckUI = (id: Id, name: string, things: Record<Id, Bare>, list = '', outputs: Pin[] = [], notes?: string[]): Part =>
  part(id, name, [], [...outputs, { name: 'Puck UI', kind: 'picture' }], { columns: [{ in: { use: 'in' } }, things, { page: node('puck-page', undefined, is({ Page: 'Menu' })) }, { out: { use: 'out' } }], wires: `${list}; page.Puck UI > out.Puck UI`, ...(notes && { notes }) });

export interface Idea extends Drawing { use: string; title: string; tryThis: string; show: HelpPatch['show']; channels?: Record<Id, Channel>; blocks?: Part[]; pucks?: Part[]; /** By output: how a projector is cut and bent. */ cut?: Record<Id, Piece[]>; devices?: Record<Id, RoomDevice>; objects?: Record<Id, TableThing> }
export function patch({ use, title, tryThis, show, channels = {}, blocks = [], pucks = [], cut = {}, devices, objects, ...d }: Idea): HelpPatch {
  const by = (l: Part[]) => Object.fromEntries(l.map(p => [p.id, p])), root = graph(d, by([...blocks, ...pucks])), outputs: Record<Id, Output> = {};
  let strips = 0;
  if (show !== 'outputs' && show !== 'mapping' && show !== 'people') outputs.table = { kind: 'table', name: 'Table', ...TABLE };
  // Not from `root.nodes`: that would search for the places.
  for (const { use, name, set } of d.columns.flatMap(c => Object.values(c))) {
    const id = set?.Output as string;
    if (use === 'artlux/screen@1') outputs[id] = { kind: 'screen', name: name!, width: 1920, height: 1080, ...(cut[id] && { pieces: cut[id] }) };
    if (Object.hasOwn(SENDERS, use)) outputs[id] = { kind: 'sender', name: name!, by: SENDERS[use]!, width: 1920, height: 1080 };
    // Each on its own universe: no two of them share an address. Nothing is sent anywhere: this is the PC itself.
    if (use === LIGHT) outputs[id] = { ...lampOf(id, strips++), name: name! };
    if (use === 'artlux/led-strip@1') outputs[id] = { kind: 'strip', name: name!, count: 40, host: '127.0.0.1', universe: strips++, channel: 1, order: 'rgb', protocol: 'artnet' };
  }
  return { use, title, tryThis, show, project: { format: FORMAT, name: title, root, blocks: by(blocks), pucks: by(pucks), channels, room: { format: FORMAT, outputs, ...(devices && { devices }), ...(objects && { objects }) } } };
}
/** `artlux/lfo@1` is written `lfo` here. */
export const of = (word: string): string => `artlux/${word}@1`;
