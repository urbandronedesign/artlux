// How a block is written down: what stands in its graph, column by column, and the wires. The places come from here, so all of them look alike:
// left to right, no wire behind a node. (The help of ix-help is drawn by the same rule.)
import { FORMAT, libraryPins, PART_FORMAT, partPins, REGION_LEAST, REGION_PAD, writeTracks } from '@artlux/ix-contracts';
import type { Arrow, BlockCard, Channel, Colour, Graph, GraphNode, Id, Machine, Part, Pin, Pins, RegionKind, Sheet, Track, Value } from '@artlux/ix-contracts';

/** A node before it has its place. */
export type Bare = Omit<GraphNode, 'at'>;
type More = { name?: string; set?: Record<string, Value> };
const held = (values: Record<string, Value>): Pick<GraphNode, 'in'> => (Object.keys(values).length ? { in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) } : {});
/** `lfo` is `artlux/lfo@1`. `values`: its inputs without a wire. */
export const n = (word: string, values: Record<string, Value> = {}, { name, set }: More = {}): Bare => ({ use: `artlux/${word}@1`, ...(name && { name }), ...(set && { set }), ...held(values) });
export const rgb = (hex: string): Colour => ({ r: parseInt(hex.slice(0, 2), 16) / 255, g: parseInt(hex.slice(2, 4), 16) / 255, b: parseInt(hex.slice(4, 6), 16) / 255 });
/** From 0–1 to something else. */
export const to = (name: string, a: number, b: number, more: Record<string, Value> = {}): Bare => n('map-range', { 'Out Min': a, 'Out Max': b, ...more }, { name });

// ── inputs and outputs ──────────────────────────────────────────────
type Extra = Partial<Pick<Pin, 'more' | 'unit'>>;
export const MORE: Extra = { more: true };
export const number = (name: string, value: number, min: number, max: number, about: string, more: Extra = {}): Pin => ({ name, kind: 'number', value, min, max, about, ...more });
export const words = (name: string, value: string, about: string, more: Extra = {}): Pin => ({ name, kind: 'text', value, about, ...more });
export const colour = (name: string, hex: string, about: string, more: Extra = {}): Pin => ({ name, kind: 'colour', value: rgb(hex), about, ...more });
export const yes = (name: string, value: boolean, about: string, more: Extra = {}): Pin => ({ name, kind: 'switch', value, about, ...more });
/** An event, or something from outside: it has no first value. */
export const comes = (name: string, kind: Pin['kind'], about: string, more: Extra = {}): Pin => ({ name, kind, about, ...more });
export const gives = (name: string, kind: Pin['kind'], about: string): Pin => ({ name, kind, about });

/** An input of a frame that is cut up: one item for each run. */
export const each = (p: Pin): Pin => ({ ...p, edge: 'split' });

/** One track with one clip, as long as the Timeline. The first track lies in front. */
export const tracks = (length: number, ...inputs: string[]): Record<string, Value> => ({ Length: length, Tracks: writeTracks({ inputs, tracks: inputs.map((i): Track => ({ id: i.toLowerCase(), name: i, kind: 'pictures', clips: [{ id: `${i.toLowerCase()}1`, in: i, start: 0, length }] })) }) });
/** States in a row, or where `at` says, and arrows between them. */
export function machine(states: Record<Id, { name: string; play?: Id; end?: true; at?: [number, number] }>, arrows: [from: Id, to: Id, when: Arrow['when'], fade?: number][]): Machine {
  const ids = Object.keys(states);
  return { first: ids[0]!, states: Object.fromEntries(ids.map((id, i) => [id, { ...states[id]!, at: states[id]!.at ?? [i * 200, 0] }])), arrows: arrows.map(([from, to, when, fade], i) => ({ id: `a${i + 1}`, from, to, when, ...(fade && { fade }) })) };
}
export const automata = (name: string, m: Machine): Bare => ({ use: 'automata', name, machine: m });

// ── where it stands ─────────────────────────────────────────────────
const HEAD = 24, ROW = 24, NODE = 168, GAP = 56, BETWEEN = 24, GRID = 8, NOTE = 300;
interface Size { w: number; h: number; pin: (side: 'in' | 'out', name: string) => number }
/** These show their picture open on the node (16:9). */
const OPEN = new Set(['renderer-3d', 'renderer-2d'].map(w => `artlux/${w}@1`)), PICTURE = 94;
const PARTS = new Map<string, Part>();
/** What stands in each, known before anything has its place. */
const INSIDE = new Map<Part, string[]>();
const partOf = (use: string): Part | undefined => PARTS.get(use);
function size(node: Bare, wired: ReadonlySet<string>, used: ReadonlySet<string>, edge: Pins): Size {
  const row = (i: number) => HEAD + ROW * (Math.max(0, i) + 0.5);
  if (node.machine) { const s = Object.values(node.machine.states), y = s.map(x => x.at[1]); return { w: Math.max(320, Math.max(...s.map(x => x.at[0] + Math.max(96, x.name.length * 8.2 + 88))) + 120), h: Math.max(...y) - Math.min(...y) + 200, pin: () => row(0) }; }
  const part = partOf(node.use), pins: Pins = node.use === 'in' ? { in: [], out: edge.in } : node.use === 'out' ? { in: edge.out, out: [] } : part ? { in: partPins(node.use, 'in', part.inputs), out: partPins(node.use, 'out', part.outputs) } : libraryPins(node.use, node.set ?? {}) ?? { in: [], out: [] };
  const ins = pins.in.filter(p => !p.optional || wired.has(p.name)).map(p => p.name), outs = pins.out.filter(p => !p.optional || used.has(p.name)).map(p => p.name), set = (pins.set ?? []).filter(s => s.kind !== 'content' && s.name !== 'Tracks' && /* Seldom used and never changed: no row, but for what stands on a page. */ !(s.optional && ['choice', 'switch'].includes(s.kind) && node.set?.[s.name] === undefined && !pins.set!.some(x => x.name === 'On Page'))).length;
  return { w: NODE, h: HEAD + (OPEN.has(node.use) ? PICTURE : 0) + ROW * (ins.length + outs.length + set + (part || node.use === 'in' || node.use === 'out' ? 1 : 0)), pin: (side, name) => row(side === 'in' ? ins.indexOf(name) : ins.length + set + outs.indexOf(name)) };
}
export interface Drawing { /** From left to right; in each column from top to bottom. */ columns: Record<Id, Bare>[]; wires: string; notes?: string[] }
const wiresOf = (list: string): Graph['wires'] => list.split(';').filter(l => l.trim()).map(l => {
  const pin = (p: string): [string, string] => { const s = p.trim(), i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; }, [a, b] = l.split('>');
  if (!a || !b) throw new Error(`This is not a wire: ${l}`);
  return { from: pin(a), to: pin(b) };
});
/** The places are searched for when somebody asks for the nodes, and then kept: all of them together take seconds, and whoever starts needs a few or none. */
function graph(d: Drawing, edge: Pins): Graph {
  const wires = wiresOf(d.wires); let nodes: Graph['nodes'] | undefined;
  return { get nodes() { return nodes ??= placed(d, wires, edge); }, wires };
}
function placed({ columns, notes = [] }: Drawing, w: Graph['wires'], edge: Pins): Graph['nodes'] {
  const nodes: Graph['nodes'] = Object.fromEntries(notes.map((Text, i) => [`note${i + 1}`, { use: 'artlux/note@1', set: { Text, Width: NOTE }, at: [i * (NOTE + BETWEEN), -120] as [number, number] }]));
  const sizes = columns.map(c => Object.entries(c).map(([id, x]) => size(x, new Set(w.filter(l => l.to[0] === id).map(l => l.to[1])), new Set(w.filter(l => l.from[0] === id).map(l => l.from[1])), edge))), high = sizes.map(l => l.reduce((a, s) => a + s.h + BETWEEN, -BETWEEN)), most = Math.max(...high);
  const boxes = new Map<Id, Size & { x: number; y: number; column: number }>(), columnsOf = columns.map(c => Object.keys(c));
  let x = 0;
  columnsOf.forEach((c, i) => {
    c.forEach((id, k) => boxes.set(id, { ...sizes[i]![k]!, x, y: 0, column: i }));
    // Many wires need room, or they run up and down on each other.
    const many = w.filter(l => (columns[i + 1] && l.to[0] in columns[i + 1]!) || l.from[0] in c).length;
    x += Math.ceil((Math.max(...sizes[i]!.map(s => s.w)) + GAP + Math.min(240, 6 * many)) / GRID) * GRID;
  });
  // A wire that passes behind a node seems to come out of it. So: no hidden wire, then as low as it can be, then wires that run straight.
  const all = [...boxes.values()], ends = w.flatMap(l => { const a = boxes.get(l.from[0]), b = boxes.get(l.to[0]); return a && b && b.column > a.column ? [{ a, b, out: a.pin('out', l.from[1]), in: b.pin('in', l.to[1]), between: all.filter(o => o.column > a.column && o.column < b.column) }] : []; });
  // Layers lie on each other in the order of the canvas: the higher node is further behind. So what is written first must stand higher.
  const kinds = new Map(columns.flatMap(c => Object.entries(c)).map(([id, x]) => [id, x.use])), stacks = new Map<string, Id[]>();
  for (const l of w) { const pin = libraryPins(kinds.get(l.to[0]) ?? '', {})?.in.find(p => p.name === l.to[1]); if (pin?.many && ['layer', 'paint', 'list'].includes(pin.kind)) { const k = l.to.join('.'), s = stacks.get(k); if (!s) stacks.set(k, [l.from[0]]); else if (s.at(-1) !== l.from[0]) s.push(l.from[0]); } }
  const turned = () => [...stacks].flatMap(([k, s]) => s.flatMap((id, i) => (i && boxes.get(id)!.y <= boxes.get(s[i - 1]!)!.y ? [k] : [])));
  const cost = () => {
    let bad = turned().length * 1000, bent = 0;
    for (const l of ends) {
      const x0 = l.a.x + l.a.w, y0 = l.a.y + l.out, x1 = l.b.x, y1 = l.b.y + l.in, d = Math.max(36, (x1 - x0) * 0.45);
      bent += Math.abs(y1 - y0);
      if (l.between.length) for (let t = 0.05; t < 1; t += 0.05) {
        const u = 1 - t, px = u ** 3 * x0 + 3 * u * u * t * (x0 + d) + 3 * u * t * t * (x1 - d) + t ** 3 * x1, py = (u ** 3 + 3 * u * u * t) * y0 + (3 * u * t * t + t ** 3) * y1;
        if (l.between.some(o => px > o.x - 6 && px < o.x + o.w + 6 && py > o.y - 10 && py < o.y + o.h + 10)) bad++;
      }
    }
    return bad * 10000 + (Math.max(...all.map(b => b.y + b.h)) - Math.min(...all.map(b => b.y))) * 2 + bent;
  };
  const apart = (i: number) => columnsOf[i]!.every((id, k, c) => { const a = k ? boxes.get(c[k - 1]!)! : undefined; return !a || boxes.get(id)!.y >= a.y + a.h + BETWEEN; });
  const settle = (lean: number) => {
    columnsOf.forEach((c, i) => { let y = Math.floor((most - high[i]!) * lean / GRID) * GRID; for (const id of c) { const b = boxes.get(id)!; b.y = y; y += Math.ceil((b.h + BETWEEN) / GRID) * GRID; } });
    let least = cost();
    for (let round = 0; round < 8; round++) {
      const before = least;
      columnsOf.forEach((c, i) => c.forEach((_, k) => { for (const some of [c.slice(k), c.slice(k, k + 1)]) {
        const move = (by: number) => { for (const id of some) boxes.get(id)!.y += by; };
        let best = 0;
        for (const s of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48]) for (const by of [s * GRID, -s * GRID]) { move(by); if (apart(i)) { const now = cost(); if (now < least) { least = now; best = by; } } move(-by); }
        move(best);
      } }));
      if (least === before) break;
    }
    return { least, ys: all.map(b => b.y) };
  };
  const found = [0.5, 0, 1].map(settle).reduce((a, b) => (b.least < a.least ? b : a));
  all.forEach((b, i) => { b.y = found.ys[i]!; });
  if (turned().length) throw new Error(`These would lie on each other in the wrong order: ${turned().join(', ')}`);
  const top = Math.min(...all.map(b => b.y));
  columns.forEach(c => { for (const [id, x] of Object.entries(c)) { const b = boxes.get(id)!; nodes[id] = { ...x, at: [b.x, b.y - top] }; } });
  return nodes;
}

/** ForEach or Repeat: what is inside begins at its corner, and the pins stand on its edge. */
function framed(p: Part, kind: RegionKind): Part {
  let made: { nodes: Graph['nodes']; size: [number, number] } | undefined;
  const all = () => {
    if (made) return made;
    const l = Object.entries(p.graph.nodes), own = l.filter(([, x]) => x.use !== 'in' && x.use !== 'out'), least = (i: 0 | 1) => Math.min(...own.map(([, x]) => x.at[i])), x0 = least(0), y0 = least(1), w = p.graph.wires;
    const ends = own.map(([id, x]) => { const note = x.use === 'artlux/note@1', s = note ? { w: NOTE, h: 96 } : size(x, new Set(w.filter(l => l.to[0] === id).map(l => l.to[1])), new Set(w.filter(l => l.from[0] === id).map(l => l.from[1])), { in: [], out: [] }); return [x.at[0] - x0 + s.w, x.at[1] - y0 + s.h] as const; });
    const wide = Math.max(REGION_LEAST[0], ...ends.map(e => e[0] + 2 * REGION_PAD)), high = Math.max(REGION_LEAST[1], ...ends.map(e => e[1] + 2 * REGION_PAD));
    return made = { size: [wide, high], nodes: Object.fromEntries(l.map(([id, x]) => [id, { ...x, at: x.use === 'in' ? [-216, 0] : x.use === 'out' ? [wide + 48, 0] : [x.at[0] - x0 + REGION_PAD, x.at[1] - y0 + REGION_PAD] }])) };
  };
  return { ...p, graph: { get nodes() { return all().nodes; }, wires: p.graph.wires }, region: { kind, get size() { return all().size; } } };
}

// ── parts and blocks ────────────────────────────────────────────────
/** `as`: a puck UI, else a block. `IN` and `OUT` stand in the first and the last column by themselves. */
export function part(id: Id, name: string, inputs: Pin[], outputs: Pin[], { columns, ...d }: Drawing, as: 'block' | 'puck' = 'block', frame?: RegionKind): Part {
  if (PARTS.has(`${as}:${id}`)) throw new Error(`Two patches are named ${id}`);
  const edge = { in: inputs, out: outputs }, inside = graph({ ...d, columns: [{ in: { use: 'in' } }, ...columns, { out: { use: 'out' } }] }, frame ? { ...edge, in: [...inputs, { name: 'Index', kind: 'number' }] } : edge);
  const p: Part = frame ? framed({ format: PART_FORMAT, id, name, inputs, outputs, graph: inside }, frame) : { format: FORMAT, id, name, inputs, outputs, graph: inside };
  PARTS.set(`${as}:${id}`, p); INSIDE.set(p, columns.flatMap(c => Object.values(c).map(x => x.use)));
  return p;
}
/** A part inside another one. */
export const uses = (p: Part, values: Record<string, Value> = {}, name?: string): Bare => ({ use: `block:${p.id}`, ...(name && { name }), ...held(values) });

/** What is not version 1 any more. */
const VERSIONS: Record<Id, number> = { attract: 3, story: 2, film: 2, slides: 2, object: 2, quiz: 3, 'text-that-fades': 2, 'things-and-actions': 2 };
/** A block of the library, with all the patches it stands on. `channels`: by the ids that its patches name. Each copy in a project gets its own. */
export interface Built { card: BlockCard; blocks: Record<Id, Part>; pucks: Record<Id, Part> }
export function block(main: Part, sheet: Sheet, example: Record<string, Value> = {}, as: 'block' | 'puck' = 'block', channels?: Record<Id, Channel>): Built {
  const found: Built = { card: { format: FORMAT, id: main.id, name: main.name, version: VERSIONS[main.id] ?? 1, sheet, by: 'ArtLux', main: { as, id: main.id }, ...(channels && { channels }), ...(Object.keys(example).length && { example }) }, blocks: {}, pucks: {} };
  const take = (use: string) => {
    const p = partOf(use), into = use.startsWith('puck:') ? found.pucks : found.blocks;
    if (!p) throw new Error(`${main.id}: there is no ${use}`);
    if (into[p.id]) return;
    into[p.id] = p;
    for (const x of INSIDE.get(p)!) if (/^(block|puck):/.test(x)) take(x);
  };
  take(`${as}:${main.id}`);
  return found;
}
