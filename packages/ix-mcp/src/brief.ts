// An edit in few brackets, as a small model can write it without losing count: {"do":"addNode","id":"w","use":"artlux/lfo@1","in":{"Speed":0.2}} and
// {"do":"connect","from":"w.Wave","to":"strip.Colour"}. `full` makes the edit of the contract from it, `brief` the other way; what is written in full stays as it is.
import { bornSet } from '@artlux/ix-contracts';
type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const wrapped = (v: unknown) => v === null || (isObj(v) && ('value' in v || 'channel' in v));
const NODE = ['use', 'name', 'set', 'in', 'puck', 'machine'], IN_GRAPH = new Set(['addNode', 'removeNode', 'moveNode', 'renameNode', 'setPuck', 'setSetting', 'setInput', 'setTracks', 'connect', 'disconnect', 'renameWord']);
/** "day.Film 1", also as `look` writes it: day."Film 1". */
const end = (v: unknown): unknown => { const m = typeof v === 'string' ? /^([^.\s"]+)\.(?:"(.+)"|(.+))$/s.exec(v) : null; return m ? [m[1], m[2] ?? m[3]] : v; };
/** Entries, not `o[k] = v`: a key called __proto__ must arrive, to be refused. */
const each = (o: unknown, f: (v: unknown) => unknown) => (isObj(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])) : o);

/** A new node gets what a new one gets by hand. */
function born(n: unknown): unknown { const set = isObj(n) && typeof n.use === 'string' && (n.set === undefined || isObj(n.set)) ? bornSet(n.use, n.set) : undefined; return set ? { ...n as Obj, set } : n; }
export function full(given: unknown): unknown {
  if (isObj(given) && given.do === 'addPart' && isObj(given.part) && isObj(given.part.graph) && isObj(given.part.graph.nodes)) return { ...given, part: { ...given.part, graph: { ...given.part.graph, nodes: each(given.part.graph.nodes, born) } } };
  if (!isObj(given) || !IN_GRAPH.has(String(given.do))) return given;
  const e: Obj = { ...given };
  e.graph ??= 'root';
  if (e.do === 'addNode') {
    if (!isObj(e.node) && typeof e.use === 'string') { e.node = Object.fromEntries(NODE.filter(k => k in e).map(k => [k, e[k]])); for (const k of NODE) delete e[k]; }
    if (isObj(e.node) && isObj(e.node.in)) e.node = { ...e.node, in: each(e.node.in, v => (wrapped(v) ? v : { value: v })) };
    e.node = born(e.node);
  }
  if (e.do === 'connect' || e.do === 'disconnect') { e.from = end(e.from); e.to = end(e.to); }
  if (e.do === 'setInput' && 'input' in e && !wrapped(e.input)) e.input = { value: e.input };
  return e;
}
export function brief(e: unknown): unknown {
  if (Array.isArray(e)) return e.map(brief);
  if (!isObj(e) || !IN_GRAPH.has(String(e.do))) return e;
  const { do: d, graph, ...rest } = e, bare = (v: unknown) => (isObj(v) && Object.keys(v).join() === 'value' && !wrapped(v.value) ? v.value : v), text = (p: unknown) => (Array.isArray(p) && p.length === 2 ? p.join('.') : p), o: Obj = { do: d, ...(graph !== 'root' && { graph }) };
  if (d === 'addNode' && isObj(rest.node)) { const { node, ...more } = rest; return { ...o, ...more, ...node, ...(node.in !== undefined && { in: each(node.in, bare) }) }; }
  if (d === 'connect' || d === 'disconnect') return { ...o, ...rest, from: text(rest.from), to: text(rest.to) };
  return d === 'setInput' ? { ...o, ...rest, input: bare(rest.input) } : { ...o, ...rest };
}
