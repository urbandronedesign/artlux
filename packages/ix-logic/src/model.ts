// The document, indexed once per Project object: a `time` step must cost microseconds, and nothing here may depend on the
// order of nodes, wires or states in a file. Projects are never changed in place, so the object itself is the key.
import { MAX_DEPTH } from '@artlux/ix-contracts';
import type { Arrow, Channel, Cond, CondLine, Graph, GraphNode, Id, Machine, Part, PinRef, Project, State } from '@artlux/ix-contracts';

export const cmp = (a: string | number, b: string | number): number => a < b ? -1 : a > b ? 1 : 0;
/** An id may be `constructor`: never read what an object inherits. */
export const own = <T>(o: Record<string, T> | null | undefined, k: string): T | undefined => o != null && Object.hasOwn(o, k) ? o[k] : undefined;
const list = <T>(a: T[] | undefined | null): T[] => Array.isArray(a) ? a.filter(x => x != null) : [];
const entries = <T>(o: Record<Id, T> | undefined | null): [Id, T][] => Object.entries(o ?? {}).filter(([, x]) => x != null).sort(([a], [b]) => cmp(a, b));

/** `arrows`: those that can be taken, in the author's order. `broken`: said once each time the state is entered. */
export interface StateIx { state: State; name: string; arrows: Arrow[]; broken: string[]; inside: MachineIx | null }
export interface MachineIx { first: Id; states: Map<Id, StateIx> }
export interface GraphIx {
  name: string;
  nodes: Map<Id, GraphNode>;
  ins: Id[];
  machines: Map<Id, MachineIx>;
  /** ForEach and Repeat: here each is one ordinary node, for only the graph runs what is inside. */
  frames: Set<Id>;
  /** Blocks that no state plays: they live as long as this graph. */
  free: Id[];
  pucks: Id[];
  /** One of them comes and goes with a block or a state. */
  during: boolean;
  wires: Map<Id, Map<string, PinRef[]>>;
}
export interface Index { graphs: Map<string, GraphIx>; channels: Map<Id, Channel> }

const cache = new WeakMap<Project, Index>();
export function indexOf(p: Project): Index {
  let ix = cache.get(p);
  if (!ix) cache.set(p, ix = build(p));
  return ix;
}

function build(p: Project): Index {
  const channels = new Map(entries(p.channels)), graphs = new Map<string, GraphIx>(), many = new Set(entries(p.blocks).filter(([, b]) => b.region).map(([id]) => `block:${id}`));
  graphs.set('root', graphIx(p.root, p.name ?? 'project', channels, many));
  for (const [kind, parts] of [['block', p.blocks], ['puck', p.pucks]] as [string, Record<Id, Part>][])
    for (const [id, part] of entries(parts)) graphs.set(`${kind}:${id}`, graphIx(part.graph, part.name ?? id, channels, many));
  return { graphs, channels };
}

function graphIx(g: Graph | undefined, name: string, channels: Index['channels'], many: ReadonlySet<string>): GraphIx {
  const nodes = new Map(entries(g?.nodes).filter(([, n]) => typeof n.use === 'string')), machines = new Map<Id, MachineIx>(), played = new Set<Id>();
  for (const [id, n] of nodes) if (n.use === 'automata' && n.machine) machines.set(id, machineIx(n.machine, channels, played));
  const wires: GraphIx['wires'] = new Map(), of = (start: string) => [...nodes].filter(([, n]) => n.use.startsWith(start)).map(([id]) => id);
  for (const w of list(g?.wires)) {
    if (!w.from || !w.to) continue;
    let pins = wires.get(w.from[0]); if (!pins) wires.set(w.from[0], pins = new Map());
    const to = pins.get(w.from[1]) ?? []; pins.set(w.from[1], to);
    if (!to.some(x => x[0] === w.to[0] && x[1] === w.to[1])) to.push(w.to);      // the same wire twice is one wire
  }
  for (const pins of wires.values()) for (const to of pins.values()) to.sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]));
  const frames = new Set([...nodes].filter(([, n]) => many.has(n.use)).map(([id]) => id));
  return { name, nodes, machines, frames, wires, ins: of('in').filter(id => nodes.get(id)!.use === 'in'), free: of('block:').filter(id => !played.has(id) && !frames.has(id)), pucks: of('puck:'), during: of('puck:').some(id => { const n = nodes.get(id)!; return n.during !== undefined || !!n.states; }) };
}

/** One level more than may run, so that entering it can say why it is not started. Deeper is not read: a file could overflow the stack. */
function machineIx(m: Machine, channels: Index['channels'], played: Set<Id>, level = 0): MachineIx {
  const states = new Map<Id, StateIx>();
  for (const [id, state] of entries(m.states)) {
    if (state.play != null) played.add(state.play);
    states.set(id, { state, name: state.name ?? id, arrows: [], broken: [], inside: state.inside && level <= MAX_DEPTH ? machineIx(state.inside, channels, played, level + 1) : null });
  }
  for (const a of list(m.arrows)) {
    const from = states.get(a.from); if (!from) continue;
    const to = states.get(a.to), w = a.when, name = `the arrow to ${to?.name ?? a.to}`;
    if (!to) { from.broken.push(`${name} goes to a state that does not exist`); continue; }
    if (!w || typeof w !== 'object' || ('after' in w && !(Number.isFinite(w.after) && w.after > 0)) || !('word' in w || 'after' in w || 'block' in w || 'states' in w || 'value' in w)) { from.broken.push(`${name} has nothing that can make it leave`); continue; }
    for (const c of ['value' in w ? w.value : undefined, a.if]) for (const l of condLines(c)) if (l && !channels.has(l.channel)) from.broken.push(`${name} looks at a channel that does not exist: ${l.channel}`);
    from.arrows.push(a);
  }
  return { first: m.first, states };
}
const NONE: CondLine[] = [];
export const condLines = (c: Cond | undefined | null): CondLine[] => { const l = c ? 'any' in c ? c.any : c.all : NONE; return Array.isArray(l) ? l : NONE; };
