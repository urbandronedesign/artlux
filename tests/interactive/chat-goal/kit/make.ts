// Writes a project down in few lines: for the right and the wrong solutions of proof.ts, never for the chat.
import { FORMAT, libraryPins } from '@artlux/ix-contracts';
import type { Arrow, Channel, ChannelSet, Colour, Graph, GraphNode, Id, InputValue, Machine, Output, Pin, Project, PuckId, State, Value, ValueKind } from '@artlux/ix-contracts';

export const rgb = (hex: string): Colour => ({ r: parseInt(hex.slice(0, 2), 16) / 255, g: parseInt(hex.slice(2, 4), 16) / 255, b: parseInt(hex.slice(4, 6), 16) / 255 });
export const RED = rgb('e02020'), BLUE = rgb('1c4fe0'), GREEN = rgb('20b040'), YELLOW = rgb('ffd020'), ORANGE = rgb('ff8010'), WHITE = rgb('ffffff'), BLACK = rgb('000000'), NIGHT = rgb('08103a');
type Args = Record<string, Value | { channel: Id; puck?: PuckId }>;
type More = { name?: string; puck?: PuckId; at?: [number, number] };
type When = string | number | Arrow['when'];
export type StateSpec = string | [name: string, play?: Id, more?: { inside?: Machine; sets?: ChannelSet[]; end?: true }];
export type ArrowSpec = [from: Id, to: Id, when: When, fade?: number, only?: Arrow['if']];
const isChannel = (v: unknown): v is { channel: Id } => typeof v === 'object' && v !== null && 'channel' in v;

/** `when`: a word, seconds, `finished` (the block) or `inside` (its states). The first state is where it begins. */
export function machine(states: Record<Id, StateSpec>, arrows: ArrowSpec[]): Machine {
  const ids = Object.keys(states);
  return { first: ids[0]!, states: Object.fromEntries(ids.map((id, i): [Id, State] => { const s = states[id]!, [name, play, more] = typeof s === 'string' ? [s] : s; return [id, { name, at: [i % 4 * 240, Math.floor(i / 4) * 160], ...(play && { play }), ...more }]; })),
    arrows: arrows.map(([from, to, when, fade, only], i) => ({ id: `a${i + 1}`, from, to, when: typeof when === 'number' ? { after: when * 1000 } : when === 'finished' ? { block: 'finished' } : when === 'inside' ? { states: 'finished' } : typeof when === 'string' ? { word: when } : when, ...(fade && { fade: fade * 1000 }), ...(only && { if: only }) })) };
}
export class Draw {
  readonly graph: Graph; private y = 0;
  constructor(graph: Graph = { nodes: {}, wires: [] }) { this.graph = graph; }
  /** `word`: `lfo`, `block:x`, `puck:x`, `automata`. Inputs and settings stand together in `args`. */
  add(id: Id, word: string, args: Args = {}, more: More = {}): this {
    const use = /^(block|puck):|^(automata|in|out)$/.test(word) ? word : `artlux/${word}@1`, set: Record<string, Value> = {}, into: Record<string, InputValue> = {}, pins = libraryPins(use, Object.fromEntries(Object.entries(args).filter(([, v]) => !isChannel(v))) as Record<string, Value>);
    for (const [k, v] of Object.entries(args)) if (!isChannel(v) && (pins?.set?.some(s => s.name === k) || k === 'Code' || k === 'Pins')) set[k] = v as Value; else { if (pins && !pins.in.some(p => p.name === k)) throw new Error(`${id}: ${word} has no "${k}": ${[...pins.in, ...(pins.set ?? [])].map(p => p.name).join(', ')}`); into[k] = isChannel(v) ? v : { value: v as Value }; }
    if (Object.hasOwn(this.graph.nodes, id)) throw new Error(`two nodes are named ${id}`);
    this.graph.nodes[id] = { use, at: more.at ?? [Object.keys(this.graph.nodes).length % 6 * 240, this.y += 60], ...(more.name && { name: more.name }), ...(more.puck && { puck: more.puck }), ...(Object.keys(set).length && { set }), ...(Object.keys(into).length && { in: into }) } as GraphNode;
    return this;
  }
  logic(id: Id, name: string, m: Machine): this { this.graph.nodes[id] = { use: 'automata', name, at: [600, this.y += 60], machine: m }; return this; }
  /** `a.Out > b.In; …` */
  wire(list: string): this { for (const l of list.split(';').map(l => l.trim()).filter(Boolean)) { const [a, b] = l.split('>').map(x => { const s = x.trim(), i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)] as [string, string]; }); if (!a || !b || !this.graph.nodes[a[0]] || !this.graph.nodes[b[0]]) throw new Error(`no such wire: ${l}`); this.graph.wires.push({ from: a, to: b }); } return this; }
}
type Edge = { in?: Pin[]; out?: Pin[] };
export const pin = (name: string, kind: Pin['kind'], value?: Value, min?: number, max?: number): Pin => ({ name, kind, ...(value !== undefined && { value }), ...(min !== undefined && { min }), ...(max !== undefined && { max }) });
export const PICTURE = pin('Picture', 'picture'), DONE = pin('finished', 'event'), PUCK_UI = pin('Puck UI', 'picture');
export class Make extends Draw {
  readonly project: Project; private strips = 0;
  constructor(name: string) { const root: Graph = { nodes: {}, wires: [] }; super(root); this.project = { format: FORMAT, name, root, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} } }; }
  private output(id: Id, o: Output, word: string): this { this.project.room.outputs[id] = o; return this.add(id, word, { Output: id }, { name: o.name }); }
  table(name = 'Table'): this { return this.output('table', { kind: 'table', name, widthMm: 1660, heightMm: 930 }, 'table'); }
  screen(name: string, id = name.toLowerCase().replace(/\W/g, ''), width = 1920, height = 1080): this { return this.output(id, { kind: 'screen', name, width, height }, 'screen'); }
  strip(name: string, count = 60, id = name.toLowerCase().replace(/\W/g, '')): this { return this.output(id, { kind: 'strip', name, count, host: '127.0.0.1', universe: this.strips++, channel: 1, order: 'grb', protocol: 'artnet' }, 'led-strip'); }
  channel(id: Id, kind: ValueKind, start: Value, more: Partial<Channel> = {}): this { this.project.channels[id] = { name: id, kind, start, of: 'table', write: 'all', ...more }; return this; }
  private part(into: 'blocks' | 'pucks', id: Id, name: string, edge: Edge, f: (d: Draw) => void): this { const d = new Draw(); d.add('in', 'in'); f(d); this.project[into][id] = { format: FORMAT, id, name, inputs: edge.in ?? [], outputs: edge.out ?? [], graph: d.graph }; return this; }
  /** `f` draws inside; the nodes `in` and `out` are there: `out` is added when `f` calls `d.add('out', 'out')` or by the first wire to it here. */
  block(id: Id, name: string, edge: Edge, f: (d: Draw) => void): this { return this.part('blocks', id, name, edge, d => { d.add('out', 'out'); f(d); }); }
  puckUI(id: Id, name: string, edge: Edge, f: (d: Draw) => void): this { return this.part('pucks', id, name, { ...edge, out: [...(edge.out ?? []), PUCK_UI] }, d => { d.add('out', 'out'); f(d); }); }
}
/** A page of a picture with one text, for a block or the root: `<id>r.Picture`. */
export function poster(d: Draw, id: Id, text: string, { size = 140, colour = WHITE, ground = NIGHT, y = 0 } = {}): Draw {
  return d.add(`${id}p`, 'fill-paint', { Colour: colour }).add(`${id}t`, 'text-2d', { Text: text, Size: size, At: { x: 0, y } }).add(`${id}r`, 'renderer-2d', { Background: ground, Transparent: false }).wire(`${id}p.Paint > ${id}t.Paint; ${id}t.Layer > ${id}r.Layers`);
}
/** Another project, changed by hand. */
export const but = (p: Project, f: (p: Project) => void): Project => { const q = structuredClone(p); f(q); return q; };
export const cut = (p: Project, from: string | null, to: string | null, part?: string): Project => but(p, q => {
  const g = part ? (q.blocks[part] ?? q.pucks[part])!.graph : q.root, is = (r: readonly string[], w: string | null) => w === null || (w.includes('.') ? `${r[0]}.${r[1]}` === w : r[0] === w), n = g.wires.length;
  g.wires = g.wires.filter(w => !(is(w.from, from) && is(w.to, to))); if (g.wires.length === n) throw new Error(`nothing to cut: ${from} > ${to}`);
});
