// A document made ready for the frames: wires resolved, constants converted, nodes in the order they can be computed, loops found.
// Done once per Project object. Everything is sorted by id first, so the order in the file cannot be seen from here on.
import { CHANNEL_NODE, channelPins, DRAW, givesSize, LIBRARY, openPatch, partPins, realLoops, regionPins, roomPins, THREE_CODE, WIDGETS, wiresInto } from '@artlux/ix-contracts';
import type { Graph, GraphNode, Id, Part, PinSpec, Problem, Project, PuckId, Region, Registry, NodeDef, StateRef, Value, Wire } from '@artlux/ix-contracts';
import { BAD, convert, own, plain } from './convert.ts';
import { DELAY } from './library.ts';
import { FEEDBACK } from './draw.ts';
import { LAYER } from './given.ts';
import { place, played, sized } from './size.ts';
import type { Place } from './size.ts';

/** What stands on the page of a puck. */
export const ON_PAGE: ReadonlySet<string> = new Set([...Object.keys(WIDGETS), ...['button', 'dial', 'label', 'picture', 'group', 'puck-page'].map(n => `artlux/${n}@1`)]);
/** Drawn by a page that reads their inputs in `values`, beside their outputs. */
const SHOWN = new Set([...ON_PAGE, LAYER, THREE_CODE]);

export interface InputIx { pin: PinSpec; /** One, or several for a pin with `many`, in their order. Never empty. */ from?: Source[]; channel?: Id; puck?: PuckId; /** Of a switch: on while one of them is active. */ states?: StateRef[]; /** Used when none of them. */ value: Value }
export interface Source { node: NodeIx; pin: string; /** Width and Height of a Renderer: known before anything is computed, so nobody waits for them. */ known?: true }
export interface NodeIx {
  i: number; id: Id; use: string; name: string; path: string; node: GraphNode;
  kind: 'code' | 'in' | 'out' | 'block' | 'region' | 'puck' | 'automata' | 'none';
  /** Of a `region`: ForEach or Repeat, whose inside runs many times. */
  frame?: Part & { region: Region };
  def?: NodeDef<any>;
  /** Changes when the author changes a setting: then the node is built again. */
  sig: string;
  set: Record<string, Value>;
  /** Value pins only: events are followed by the step, never here. */
  ins: InputIx[]; outs: PinSpec[];
  /** The event inputs, and the event outputs of a library node. */
  hears: Set<string>; fires: Set<string>;
  /** The inputs where a wire arrives, events too. */
  wired: Set<string>;
  /** Its outputs from which a wire leaves. */
  leads: Set<string>;
  /** What it gives is known before its inputs are: a FrameDelay, a Channel. */
  delay: boolean;
  /** For a node of the room, `values` holds its inputs. */
  room: boolean;
  /** A Renderer as large as its screen: which one, its place says (size.ts). */
  sized: boolean;
  /** Stands on the page of a puck, or is a layer of the 3D scene: `values` holds its inputs beside its outputs, for whoever draws it. */
  drawn: boolean;
  /** A page draws it, from a flat list (draw.ts). */
  feeds: boolean;
  /** Stands in a loop: keeps its last good value. */
  loop: boolean;
  /** A patch that feeds what feeds it, by other nodes inside: it is worked out pin by pin, as if it stood on this page. */
  woven?: boolean;
  /** May it be worked out so (ix-contracts `openPatch`)? Asked once, inside a woven patch only. */
  open?: boolean;
  /** Its code looks at nothing but its inputs (library.ts). Asked once. */
  steady?: boolean;
  problems: Problem[];
}
export interface GraphIx { path: string; part?: Part; nodes: NodeIx[]; /** Each after what it needs. */ order: NodeIx[]; byId: Map<Id, NodeIx>; out?: NodeIx; loops: Problem[]; /** Some of its patches are woven. */ weaves: boolean; /** Made when first played (evaluate.ts). */ fast?: Fast }
/** The same graph in numbers side by side, by `NodeIx.i`: `deps` from `at[i]` to `at[i + 1]` are the nodes on its wires. */
export interface Fast { order: Int32Array; plain: Uint8Array; at: Int32Array; deps: Int32Array }
export interface ProjectIx { graph: (path: string) => GraphIx | null; open: (path: string, node: Id) => boolean; /** Do all wires of this output end at lamps, also out of a block and into one? */ lamps: (path: string, node: Id, pin: string) => boolean; root: Place }

export const cmp = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
const isValue = (p: { kind: string }): boolean => p.kind !== 'event';
const text = (v: unknown): string => Array.isArray(v) ? `[${v.map(text)}]` : typeof v === 'object' && v !== null ? `{${Object.keys(v).sort(cmp).map(k => JSON.stringify(k) + text((v as Record<string, unknown>)[k]))}}` : JSON.stringify(v) ?? '';

const source = (node: NodeIx, pin: string): Source => ({ node, pin, ...(givesSize(node.use, pin) && { known: true as const }) });
const partOf = (p: Project, use: string): Part | undefined => use.startsWith('block:') ? own(p.blocks, use.slice(6)) : use.startsWith('puck:') ? own(p.pucks, use.slice(5)) : undefined;

function build(project: Project, registry: Registry, path: string, graphs: ProjectIx['graph']): GraphIx | null {
  const part = partOf(project, path), graph: Graph | undefined = path === 'root' ? project.root : part?.graph;
  if (!graph) return null;
  const byId = new Map<Id, NodeIx>(), plays = new Map<NodeIx, NodeIx[]>();
  const nodes = Object.keys(graph.nodes).sort(cmp).map((id, i): NodeIx => {
    const node = graph.nodes[id]!, use = node.use;
    const n: NodeIx = { i, id, use, name: node.name ?? id, path, node, kind: 'none', sig: '', set: {}, ins: [], outs: [], hears: new Set(), fires: new Set(), wired: new Set(), leads: new Set(), delay: use === DELAY || use === CHANNEL_NODE, room: own(LIBRARY, use)?.place === 'root', sized: false, drawn: SHOWN.has(use), feeds: use === THREE_CODE || Object.hasOwn(DRAW, use), loop: false, problems: [] };
    byId.set(id, n);
    return n;
  });
  const say = (n: NodeIx, text: string) => { n.problems.push({ level: 'error', text, part: path, node: n.id }); };

  const pinsIn = new Map<NodeIx, PinSpec[]>();
  for (const n of nodes) {
    let ins: PinSpec[] = [];
    if (n.use === 'in' || n.use === 'out') {
      n.kind = n.use;
      const own = part?.region && path.startsWith('block:') ? regionPins(part as Part & { region: Region }, 'inside', n.use) : undefined;
      if (n.use === 'in') n.outs = (own ?? partPins(path, 'in', part?.inputs ?? [])).filter(isValue); else ins = own ?? partPins(path, 'out', part?.outputs ?? []);
    } else if (n.use === 'automata') {
      n.kind = 'automata';
      plays.set(n, [...played(n.node.machine)].sort(cmp).flatMap(id => byId.get(id) ?? []));
      const outs = new Map<string, PinSpec>();
      for (const b of plays.get(n)!) for (const p of partPins(b.use, 'out', partOf(project, b.use)?.outputs ?? [])) if (isValue(p) && !outs.has(p.name)) outs.set(p.name, p);
      outs.set('State', { name: 'State', kind: 'text' });   // a reserved name: it wins
      n.outs = [...outs.values()];
    } else if (n.use.startsWith('block:') || n.use.startsWith('puck:')) {
      const p = partOf(project, n.use);   // its limits are for the hand: a wire may bring more (contract of `Pin`)
      if (p?.region && n.use.startsWith('block:')) { n.kind = 'region'; n.frame = p as Part & { region: Region }; ins = regionPins(n.frame, 'outside', 'in'); n.outs = regionPins(n.frame, 'outside', 'out').filter(isValue); }
      else if (p) { n.kind = n.use.startsWith('block:') ? 'block' : 'puck'; ins = partPins(n.use, 'in', p.inputs).map(({ min: _, max: __, ...pin }) => pin); n.outs = partPins(n.use, 'out', p.outputs).filter(isValue); }
      else say(n, `${n.name}: the project has no ${n.use}`);
      n.sig = n.use;
    } else {
      const def = own(registry, n.use);
      if (!def) { say(n, `${n.name}: the library has no ${n.use}`); continue; }
      for (const s of def.set ?? []) {
        const v = convert(own(n.node.set, s.name) ?? null, s);
        if (v === BAD) say(n, `${n.name}: ${s.name} is not a ${s.kind}`);
        n.set[s.name] = v === BAD ? s.value ?? null : v;
      }
      for (const k of Object.keys(n.node.set ?? {})) if (!Object.hasOwn(n.set, k)) n.set[k] = n.node.set![k]!;
      Object.values(n.set).forEach(plain); Object.freeze(n.set);   // shared by all frames: a node that writes in it is stopped, not believed
      n.sized = n.feeds && sized(n.set);
      n.sig = def.live ? n.use : n.use + text(n.set);
      try {
        const pins = roomPins(n.use, project.room.outputs, n.node.set) ?? (n.use === CHANNEL_NODE ? channelPins(project.channels, n.node.set) : def.pins ? def.pins(n.set) : def);
        ins = pins.in; n.outs = pins.out.filter(isValue);
        n.hears = new Set(pins.in.filter(p => !isValue(p)).map(p => p.name)); n.fires = new Set(pins.out.filter(p => !isValue(p)).map(p => p.name));
        n.kind = 'code'; n.def = def;
      } catch (e) { say(n, `${n.name}: ${e instanceof Error ? e.message : 'error'}`); }
    }
    if (n.kind !== 'code' && n.kind !== 'none') n.hears = new Set(ins.filter(p => !isValue(p)).map(p => p.name));
    pinsIn.set(n, ins.filter(isValue));
  }

  // One wire per value input, but for those that take many; if a damaged file has two, the first by name counts, not the first in the file.
  const wires = new Map<string, Source>();
  for (const w of [...graph.wires].sort((a, b) => cmp(a.from[0], b.from[0]) || cmp(a.from[1], b.from[1]))) {
    const node = byId.get(w.from[0]), to = `${w.to[0]}/${w.to[1]}`;
    if (node) byId.get(w.to[0])?.wired.add(w.to[1]);
    byId.get(w.from[0])?.leads.add(w.from[1]);
    if (node && !wires.has(to)) wires.set(to, source(node, w.from[1]));
  }
  for (const n of nodes) n.ins = (pinsIn.get(n) ?? []).map(pin => {
    const from = wires.get(`${n.id}/${pin.name}`), set = own(n.node.in, pin.name), start = pin.value ?? null;
    if (from) {
      const all = pin.many ? wiresInto(graph, [n.id, pin.name], id => byId.get(id)?.outs.map(p => p.name) ?? []).flatMap(([id, pin]) => { const node = byId.get(id); return node ? [source(node, pin)] : []; }) : [from], there = all.filter(s => s.node.outs.some(p => p.name === s.pin));
      return there.length ? { pin, from: there, value: start } : { pin, value: start };
    }
    if (!set) return { pin, value: start };
    if ('states' in set) return { pin, states: set.states, value: start };
    if ('channel' in set) return { pin, channel: set.channel, ...(set.puck !== undefined && { puck: set.puck }), value: start };
    const v = convert(set.value, pin);
    if (v === BAD) say(n, `${n.name}: ${pin.name} cannot use this value`);
    return { pin, value: v === BAD ? start : v };
  });

  // An Automata needs what the blocks it plays need: together they are one node.
  const order = () => sorted(nodes, n => n.delay ? [] : [...n.ins.flatMap(p => p.from?.flatMap(s => (s.known ? [] : [s.node])) ?? []), ...plays.get(n) ?? []]);
  let groups = order(), weaves = false;
  // Patches that feed each other, but by different nodes inside, are no loop: the same answer as the check of the document.
  const value = (at: string, w: Wire): boolean => (at === path ? byId.get(w.to[0])?.ins : graphs(at)?.byId.get(w.to[0])?.ins)?.some(i => i.pin.name === w.to[1]) ?? false;
  const real = (g: { nodes: NodeIx[] }, breaks: (use: string) => boolean): NodeIx[] | null => {
    if (!g.nodes.some(n => n.kind === 'block' && openPatch(project, path, n.id))) return null;
    const hit = new Set(realLoops(project, path, g.nodes.map(n => n.id), value, breaks).flat());
    return g.nodes.filter(n => hit.has(n.id));
  };
  // A ring of pictures goes through a Feedback, which shows the image before: only there, so everywhere else it knows its picture at once.
  const rings = groups.flatMap(g => g.loop ? (real(g, use => use === DELAY || use === CHANNEL_NODE) ?? g.nodes).filter(n => n.use === FEEDBACK) : []);
  if (rings.length) { for (const n of rings) n.delay = true; groups = order(); }
  const loops: Problem[] = [];
  for (const g of groups) {
    if (!g.loop) continue;
    const stuck = real(g, use => use === DELAY || use === CHANNEL_NODE || use === FEEDBACK) ?? g.nodes;
    for (const n of g.nodes) if (!stuck.includes(n) && n.kind === 'block' && openPatch(project, path, n.id)) { n.woven = true; weaves = true; }
    if (!stuck.length) continue;
    for (const n of stuck) n.loop = true;
    const l = stuck.sort((a, b) => cmp(a.id, b.id));
    loops.push({ level: 'error', text: `These nodes wait for each other: ${l.map(n => n.name).join(', ')}. A ${l.some(n => n.ins.some(i => i.pin.kind === 'picture' && i.from?.some(s => l.includes(s.node)))) ? 'Feedback' : 'FrameDelay'} breaks the loop.`, part: path, node: l[0]!.id });
  }
  loops.sort((a, b) => cmp(a.node!, b.node!));
  const out = nodes.find(n => n.kind === 'out');
  return { path, ...(part && { part }), nodes, order: groups.flatMap(g => g.nodes), byId, ...(out && { out }), loops, weaves };
}

/** Tarjan: groups of nodes that need each other, each group after what it needs. Without recursion: a chain may be very long. */
function sorted(nodes: NodeIx[], needs: (n: NodeIx) => NodeIx[]): { nodes: NodeIx[]; loop: boolean }[] {
  const deps = nodes.map(needs), seen = new Int32Array(nodes.length), low = new Int32Array(nodes.length), open = new Uint8Array(nodes.length), next = new Int32Array(nodes.length);
  const stack: number[] = [], groups: { nodes: NodeIx[]; loop: boolean }[] = [];
  let count = 0;
  for (const first of nodes) {
    if (seen[first.i]) continue;
    const path = [first.i];
    while (path.length) {
      const v = path[path.length - 1]!;
      if (!seen[v]) { seen[v] = low[v] = ++count; stack.push(v); open[v] = 1; }
      const d = deps[v]![next[v]!++];
      if (d) { if (!seen[d.i]) path.push(d.i); else if (open[d.i]) low[v] = Math.min(low[v]!, seen[d.i]!); continue; }
      path.pop();
      const up = path[path.length - 1];
      if (up !== undefined) low[up] = Math.min(low[up]!, low[v]!);
      if (low[v] !== seen[v]) continue;
      const g = stack.splice(stack.lastIndexOf(v));
      for (const x of g) open[x] = 0;
      groups.push({ nodes: g.map(x => nodes[x]!), loop: g.length > 1 || deps[v]!.some(x => x.i === v) });
    }
  }
  return groups;
}

function toLamps(graph: ProjectIx['graph'], paths: Set<string>, path: string, node: Id, pin: string): boolean {
  const seen = new Set<string>(), left: [string, Id, string][] = [[path, node, pin]];
  let lamps = false;
  for (let at; (at = left.pop());) {
    const [p, id, name] = at, k = at.join('/'), g = graph(p);
    if (!g || seen.has(k)) continue;
    seen.add(k);
    for (const to of g.nodes) for (const i of to.ins) {
      if (!i.from?.some(s => s.node.id === id && s.pin === name)) continue;
      if (i.pin.kind === 'colour') { lamps = true; continue; }
      if (to.kind === 'code' || i.pin.kind !== 'number' && i.pin.kind !== 'list') return false;
      if (to.kind !== 'out') { for (const n of graph(to.use)?.nodes ?? []) if (n.kind === 'in') left.push([to.use, n.id, i.pin.name]); continue; }
      // Out of the block: at each place where it stands, on its node, or on every Automata that plays it.
      for (const q of paths) for (const n of graph(q)?.nodes ?? []) if (n.use === p) { const by = graph(q)!.nodes.filter(a => a.kind === 'automata' && played(a.node.machine).has(n.id)); for (const a of by.length ? by : [n]) left.push([q, a.id, i.pin.name]); }
    }
  }
  return lamps;
}

/** The graphs that can ever run: a part that stands nowhere in the piece must not change what one sees. A Set also visits what is added on the way, each only once. */
function reached(graph: ProjectIx['graph']): Set<string> {
  const paths = new Set(['root']);
  for (const p of paths) for (const n of graph(p)?.nodes ?? []) if (/^(block|puck):/.test(n.use)) paths.add(n.use);
  return paths;
}

// Projects are never changed in place, so the object itself is the key; a dropped project takes its index with it.
const cache = new WeakMap<Registry, WeakMap<Project, ProjectIx>>();
export function prepare(project: Project, registry: Registry): ProjectIx {
  let of = cache.get(registry);
  if (!of) cache.set(registry, of = new WeakMap());
  let ix = of.get(project);
  if (!ix) {
    const graphs = new Map<string, GraphIx | null>();   // a graph that never runs is never prepared
    const graph = (path: string) => { let g = graphs.get(path); if (g === undefined) graphs.set(path, g = build(project, registry, path, graph)); return g; };
    // Asked only when a number fades from nothing, or to it: then every graph that can run is prepared, once.
    let paths: Set<string> | undefined;
    const known = new Map<string, boolean>(), lamps = (path: string, node: Id, pin: string) => { const k = `${path}/${node}/${pin}`; let v = known.get(k); if (v === undefined) known.set(k, v = toLamps(graph, paths ??= reached(graph), path, node, pin)); return v; };
    of.set(project, ix = { graph, lamps, open: (path, node) => openPatch(project, path, node), root: place('root') });
  }
  return ix;
}
