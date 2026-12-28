// The words for the things of a project, the same in every tool, and the one way to name a place in it.
import { CHANNEL_NODE, hasItems, WRITES } from '@artlux/ix-contracts';
import type { Arrow, Channel, Cond, Graph, GraphNode, Machine, Project, SendBy, State, When } from '@artlux/ix-contracts';
import { graphAt, graphs, machines, nodeName, writesChannel } from '@artlux/ix-project';
import { among, id, only, pin, quote, refuse, value } from './text.ts';
import type { Named } from './text.ts';

const OPS = { is: 'is', not: 'is not', above: 'above', below: 'below' };
export function condText(c: Cond): string {
  const list = 'all' in c ? c.all : c.any, and = 'all' in c ? ' and ' : ' or ';
  // No line at all is no condition, also for "any".
  return list.length ? list.slice(0, 8).map(l => `${id(l.channel)}${l.who ? ` of ${l.who} puck` : ''} ${OPS[l.op]} ${value(l.value, 40)}`).join(and) + (list.length > 8 ? `${and}${list.length - 8} more lines (look at the state for all)` : '') : 'always';
}
export const whenText = (w: When): string =>
  'word' in w ? `word ${pin(w.word)}` : 'after' in w ? `after ${value(w.after / 1000)} s` : 'block' in w ? 'block finished' : 'states' in w ? 'states finished' : `value ${condText(w.value)}${w.already ? ' (also if already true)' : ''}`;
export const arrowText = (a: Arrow): string => whenText(a.when) + (a.if ? ` if ${condText(a.if)}` : '');

export const nodeNames = (p: Project, g: Graph): Named[] => Object.keys(g.nodes).sort().map(k => ({ id: k, name: nodeName(p, g.nodes[k]!, k) }));
export const channelNames = (p: Project): Named[] => Object.keys(p.channels).sort().map(k => ({ id: k, name: p.channels[k]!.name }));
/** How a sender gives its picture to other programs, as a person says it. */
export const sentBy = (by: SendBy): string => (by === 'ndi' ? 'NDI' : 'Spout');
export const outputNames = (p: Project): Named[] => Object.keys(p.room.outputs).sort().map(k => ({ id: k, name: p.room.outputs[k]!.name }));
/** The devices of the room. No address: an assistant needs none. */
export const deviceNames = (p: Project): Named[] => Object.entries(p.room.devices ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, d]) => ({ id, name: d.name }));
/** Things that may stand on the table and are no pucks. */
export const objectNames = (p: Project): Named[] => Object.entries(p.room.objects ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, o]) => ({ id, name: o.name }));
export const stateNames = (m: Machine): Named[] => Object.keys(m.states).sort().map(k => ({ id: k, name: m.states[k]!.name }));
export const graphNames = (p: Project): Named[] => [{ id: 'root' }, ...(['block', 'puck'] as const).flatMap(k => Object.keys(p[`${k}s`]).sort().map(i => ({ id: `${k}:${i}`, name: p[`${k}s`][i]!.name })))];

/** The graph that is meant: also "menu" for "puck:menu". */
export const graphOf = (p: Project, word: string): string | undefined => only(word, graphNames(p).flatMap(g => [g, { id: g.id, name: g.id.replace(/^\w+:/, '') }]));

export interface Place { path: string; graph: Graph; id?: string; node?: GraphNode; /** Written behind the node, as "root/lfo.Output". */ pin?: string; /** From the first level to the state itself. */ chain: string[]; machine?: Machine; state?: State }
const own = <T>(r: Record<string, T>, k: string): T | undefined => (Object.hasOwn(r, k) ? r[k] : undefined);
/** `root`, `block:quiz`, `root/logic`, `block:quiz/au/ok/p1`. */
export function find(p: Project, at: string): Place {
  try { return place(p, at); } catch (e) {
    // "lfo.Output" is how connect writes it, so it is written here too: the node is meant.
    const dot = at.lastIndexOf('.'); if (dot > 0 && !at.includes('/', dot)) try { const f = place(p, at.slice(0, dot)); if (f.node && !f.chain.length) return { ...f, pin: at.slice(dot + 1) }; } catch { /* What was written at first is what the refusal speaks of. */ }
    throw e;
  }
}
function place(p: Project, at: string): Place {
  let [path, node, ...chain] = at.split('/') as [string, ...string[]], graph = graphAt(p, path);
  // A name where an id is wanted, and a node without its graph, are taken when only one thing can be meant.
  if (!graph) { path = graphOf(p, path) ?? path; graph = graphAt(p, path); }
  if (!graph) {
    const hits = graphs(p).flatMap(g => { const k = only(path, nodeNames(p, g.graph)); return k === undefined ? [] : [{ g, k }]; });
    if (hits.length === 1) { chain = node === undefined ? [] : [node, ...chain]; node = hits[0]!.k; path = hits[0]!.g.path; graph = hits[0]!.g.graph; }
  }
  if (!graph) return refuse(`${quote(at)}: there is no graph ${quote(path)}. ${among('graph', path, graphNames(p))} A place is written graph, graph/node or graph/automata/state, such as "root/logic/rest".`);
  if (node === undefined) return { path, graph, chain };
  node = only(node, nodeNames(p, graph)) ?? node;
  const n = own(graph.nodes, node) ?? refuse(`${quote(at)}: there is no node ${quote(node)} in ${path}. ${among('node', node, nodeNames(p, graph))}`);
  let m = n.machine, state: State | undefined;
  for (const [i, s] of chain.entries()) {
    if (!m) return refuse(`${quote(at)}: there are no states in ${quote([path, node, ...chain.slice(0, i)].join('/'), 200)}.`);
    const k: string = only(s, stateNames(m)) ?? s;
    chain[i] = k;
    state = own(m.states, k) ?? refuse(`${quote(at)}: there is no state ${quote(s)} there. ${among('state', s, stateNames(m))}`);
    if (i < chain.length - 1) m = state.inside;
  }
  return { path, graph, id: node, node: n, chain, ...(m && { machine: m }), ...(state && { state }) };
}
export const channelAt = (p: Project, k: string): Channel => own(p.channels, only(k, channelNames(p)) ?? k) ?? refuse(`There is no channel ${quote(k)}. ${among('channel', k, channelNames(p))}`);

const inCond = (c: Cond | undefined, k: string) => !!c && ('all' in c ? c.all : c.any).some(l => l.channel === k);
/** Who reads a channel, and who changes it. */
export function uses(p: Project, k: string): { reads: string[]; writes: string[] } {
  const reads: string[] = [], writes: string[] = [];
  for (const { path, graph } of graphs(p)) for (const [i, n] of Object.entries(graph.nodes)) {
    const at = `${path}/${i}`;
    for (const [name, v] of Object.entries(n.in ?? {})) if ('channel' in v && v.channel === k) reads.push(`${at}.${pin(name)}`);
    if ((Object.hasOwn(WRITES, n.use) || hasItems(n.use)) && n.set?.Channel === k) writes.push(at);
    // The node Channel gives the value, and writes when something arrives.
    if (n.use === CHANNEL_NODE && n.set?.Channel === k) (writesChannel(graph, i, n) ? writes : reads).push(at);
    for (const { machine, chain } of n.machine ? machines(n.machine) : []) {
      const here = [at, ...chain].join('/');
      for (const [s, st] of Object.entries(machine.states)) if (st.sets?.some(x => x.channel === k)) writes.push(`${here}/${s}`);
      for (const a of machine.arrows) if (inCond(a.if, k) || ('value' in a.when && inCond(a.when.value, k))) reads.push(`${here} arrow ${id(a.id)}`);
    }
  }
  return { reads: reads.sort(), writes: writes.sort() };
}
