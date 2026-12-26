// Where the new nodes and states of an assistant stand: what it left out is filled in, and what must step aside does. The placing itself is in ix-project, for everybody.
import type { Arrow, Edit, Graph, Id, Machine, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { graphAt, graphs, gridUp as up, pinsOfNode, machines, nodeSize, over, placeItems as place, stateWidth } from '@artlux/ix-project';
import type { PlaceItem as Item, XY } from '@artlux/ix-project';
import { wholeFrame } from './frames.ts';
import { arrowText } from './say.ts';

// ── sizes ───────────────────────────────────────────────────────────
const labelW = (a: Arrow) => Math.min(280, arrowText(a).length * 7 + 28);
const stateItems = (m: Machine, open: Set<Id>): Item[] => Object.keys(m.states).map(id => {
  const s = m.states[id]!, into = m.arrows.filter(a => a.to === id && a.from !== id);
  return { id, w: stateWidth(s), h: 40, before: into.map(a => a.from), gap: Math.max(96, ...into.map(labelW)), ...(!open.has(id) && { at: s.at }) };
});
function nodeItems(p: Project, path: string, g: Graph, open: Set<Id>): Item[] {
  const before = new Map<Id, Id[]>(Object.keys(g.nodes).map(id => [id, []]));
  for (const w of g.wires) before.get(w.to[0])?.push(w.from[0]);
  // A block that a state plays has no wire to the Automata, but it is read before it.
  for (const [id, n] of Object.entries(g.nodes)) for (const { machine } of n.machine ? machines(n.machine) : []) for (const s of Object.values(machine.states)) if (s.play) before.get(id)!.push(s.play);
  for (const [id, n] of Object.entries(g.nodes)) if (n.use === 'out') before.set(id, Object.keys(g.nodes).filter(x => x !== id));
  return Object.keys(g.nodes).map(id => ({ id, ...nodeSize(p, path, g, id), before: before.get(id)!, gap: 48, ...(!open.has(id) && { at: g.nodes[id]!.at }) }));
}

// ── filling in ──────────────────────────────────────────────────────
type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
/** One place left out: the thing it belongs to, and where that thing is. */
interface Open { graph: string; node: Id; chain?: Id[]; state?: Id; thing: Obj }
export interface Filled { edits: Edit[]; open: Open[]; /** All new nodes and states, also those that say their place. */ fresh: number }

/** What may be left out, written in full. Nothing else is touched: what is wrong stays wrong, for `applyEdits` to say. */
export function complete(given: unknown[]): Filled {
  const edits = structuredClone(given) as Obj[], open: Open[] = [];
  let fresh = 0;
  const need = (thing: Obj, where: Omit<Open, 'thing'>) => { if (thing.at === undefined) { thing.at = [0, 0]; open.push({ ...where, thing }); } };
  const machine = (m: unknown, graph: string, node: Id, chain: Id[]) => {
    if (!isObj(m) || !isObj(m.states) || chain.length > 40) return;
    m.arrows ??= [];
    for (const [id, s] of Object.entries(m.states)) state(s, graph, node, chain, id);
  };
  const state = (s: unknown, graph: string, node: Id, chain: Id[], id: Id) => {
    if (!isObj(s)) return;
    fresh++;
    s.name ??= id;
    need(s, { graph, node, chain, state: id });
    machine(s.inside, graph, node, [...chain, id]);
  };
  const node = (n: unknown, graph: string, id: Id) => {
    if (!isObj(n)) return;
    fresh++;
    if (n.use === 'automata') n.machine ??= { first: '', states: {}, arrows: [] };
    need(n, { graph, node: id });
    machine(n.machine, graph, id, []);
  };
  // The inside of a finished building block, and of the parts it brings, is not written by anybody here: it does not count as new.
  const parts = new Map<string, Obj>(edits.flatMap(e => (isObj(e) && e.do === 'addPart' && isObj(e.part) ? [[`${e.as}:${e.part.id}`, e.part] as const] : []))), taken = new Set([...parts].filter(([, x]) => x.from).map(([k]) => k));
  for (const k of taken) for (const n of Object.values(parts.get(k)?.graph?.nodes ?? {})) if (isObj(n) && parts.has(String(n.use))) taken.add(String(n.use));
  for (const e of edits) {
    if (!isObj(e)) continue;
    const m = isObj(e.machine) ? e.machine : {}, chain = Array.isArray(m.inside) ? m.inside : [];
    if (e.do === 'addNode') node(e.node, e.graph, e.id);
    else if (e.do === 'moveNode') need(e, { graph: e.graph, node: e.id });
    else if (e.do === 'addState') { e.state ??= {}; state(e.state, m.graph, m.node, chain, e.id); }
    else if (e.do === 'changeState' && isObj(e.change)) machine(e.change.inside, m.graph, m.node, [...chain, e.id]);
    else if (e.do === 'addPart' && isObj(e.part)) {
      const p = e.part;
      wholeFrame(p); p.format ??= 1; p.name ??= p.id; p.inputs ??= []; p.outputs ??= []; p.graph ??= {};
      if (!isObj(p.graph)) continue;
      p.graph.wires ??= [];
      p.graph.nodes ??= {};
      if (!isObj(p.graph.nodes)) continue;
      // Without its edge a part has no pins inside, and a wire to them would be refused.
      const uses = Object.values(p.graph.nodes).map(n => (isObj(n) ? n.use : ''));
      if (e.as === 'block' && !uses.includes('in') && !Object.hasOwn(p.graph.nodes, 'in')) p.graph.nodes.in = { use: 'in' };
      if (!uses.includes('out') && !Object.hasOwn(p.graph.nodes, 'out')) p.graph.nodes.out = { use: 'out' };
      const so = fresh; for (const [id, n] of Object.entries(p.graph.nodes)) node(n, `${e.as}:${p.id}`, id);
      if (taken.has(`${e.as}:${p.id}`)) fresh = so;
    }
  }
  return { edits: edits as Edit[], open, fresh };
}

const group = <T>(list: T[], key: (v: T) => string): Map<string, T[]> => { const m = new Map<string, T[]>(); for (const v of list) { const k = key(v), l = m.get(k); if (l) l.push(v); else m.set(k, [v]); } return m; };
const own = <T>(r: Record<string, T> | undefined, k: string): T | undefined => (r && Object.hasOwn(r, k) ? r[k] : undefined);
export function machineAt(g: Graph | undefined, node: Id, chain: Id[]): Machine | undefined {
  let m = own(g?.nodes, node)?.machine;
  for (const s of chain) m = own(m?.states, s)?.inside;
  return m;
}

/** Places given here and not touched by anybody since: `<graph>/<node>/<states>` and where. Those may still be tidied. */
export type Given = Map<string, string>;
const keyOf = (o: Omit<Open, 'thing'>) => [o.graph, o.node, ...(o.chain ?? []), ...(o.state === undefined ? [] : [o.state])].join('/');
export function remember(given: Given, { open }: Filled, after: Project): void {
  for (const o of open) given.set(keyOf(o), String(o.thing.at));
  // What stepped aside is still ours.
  for (const { path, graph } of graphs(after)) for (const [id, n] of Object.entries(graph.nodes)) { const k = `${path}/${id}`; if (given.has(k) && open.some(o => o.graph === path)) given.set(k, String(n.at)); }
  for (const k of given.keys()) { if (given.size <= 5000) break; given.delete(k); }
}
/** Nodes first and wires in a later call: then the places were found without knowing the wires. They are looked for again. */
export function reopen(filled: Filled, before: Project, after: Project, given: Given): boolean {
  const { edits, open } = filled, n = open.length, is = new Set(open.map(keyOf));
  const add = (o: Omit<Open, 'thing'>, at: XY, make: () => [Edit, Obj]) => { if (is.has(keyOf(o)) || given.get(keyOf(o)) !== String(at)) return; const [e, thing] = make(); edits.push(e); open.push({ ...o, thing }); };
  for (const { path: graph, graph: g } of graphs(after)) {
    const was = graphAt(before, graph);
    if (!was || was === g) continue;
    for (const [node, x] of Object.entries(g.nodes)) for (const { machine: m, chain } of x.machine ? machines(x.machine) : []) {
      const old = machineAt(was, node, chain), states = Object.entries(m.states), key = (state: Id) => keyOf({ graph, node, chain, state });
      if (!old || old.arrows === m.arrows) continue;
      // Beside states that a hand placed, only those move that had no arrow yet: they stood where there was room.
      const all = states.every(([state, s]) => is.has(key(state)) || given.get(key(state)) === String(s.at)), alone = (state: Id) => !old.arrows.some(a => a.from === state || a.to === state);
      for (const [state, s] of states) if (all || alone(state)) add({ graph, node, chain, state }, s.at, () => { const change = { at: [0, 0] as XY }; return [{ do: 'changeState', machine: { graph, node, ...(chain.length && { inside: chain }) }, id: state, change }, change]; });
    }
    const items = new Map(nodeItems(after, graph, g, new Set(open.flatMap(o => (o.graph === graph && o.state === undefined ? [o.node] : [])))).map(i => [i.id, i]));
    const back = [...items.values()].some(i => i.at && i.before.some(b => { const f = items.get(b); return f?.at && f.at[0] + f.w > i.at![0]; }));
    if (back) for (const i of items.values()) if (i.at) add({ graph, node: i.id }, i.at, () => { const e = { do: 'moveNode' as const, graph, id: i.id, at: [0, 0] as XY }; return [e, e]; });
  }
  return open.length > n;
}

/** `after` is what the edits give with every open place at 0, 0. Writes the places into the edits. */
export function placeStates({ open }: Filled, after: Project): void {
  const groups = group(open.filter(o => o.state !== undefined), o => [o.graph, o.node, ...o.chain!].join('/'));
  for (const list of groups.values()) {
    const { graph, node, chain } = list[0]!, m = machineAt(graphAt(after, graph), node, chain!);
    if (!m) continue;
    const at = place(stateItems(m, new Set(list.map(o => o.state!))), 72, m.first);
    for (const o of list) o.thing.at = at.get(o.state!) ?? o.thing.at;
  }
}
/** What goes into one input that takes many counts from top to bottom: drawings lie over each other in that order. Whoever writes edits knows only the order of the wires, so a new node stands under the one that was wired before it. */
function inOrder(p: Project, path: string, g: Graph, items: Map<Id, Item>, fresh: Set<Id>, at: Map<Id, XY>): void {
  const spot = (id: Id) => at.get(id) ?? items.get(id)?.at;
  for (const [node, wires] of group(g.wires, w => JSON.stringify(w.to))) {
    if (wires.length < 2) continue;
    const [to, name] = JSON.parse(node) as [Id, string]; if (!pinsOfNode(p, path, to, libraryPins)?.in.some(i => i.name === name && i.many)) continue;
    let above: Id | null = null;
    for (const id of new Set(wires.map(w => w.from[0]))) {
      const me = items.get(id), a = above === null ? undefined : spot(above), b = spot(id);
      if (!me || !b) continue;
      if (a && fresh.has(id) && (b[1] < a[1] || (b[1] === a[1] && b[0] <= a[0]))) {
        const box = { x: b[0], y: up(a[1] + 8), w: me.w, h: me.h }, others = [...items.values()].flatMap(i => { const s = spot(i.id); return i.id !== id && s ? [{ x: s[0], y: s[1], w: i.w, h: i.h }] : []; });
        for (let hit; (hit = others.find(x => over(box, x, 24)));) box.y = up(hit.y + hit.h + 32);
        at.set(id, [box.x, box.y]);
      }
      above = id;
    }
  }
}
/** The same for nodes, with their Automata at their real size. What must step aside is added to the edits. */
/** `calm`: whatever stands lower goes down together, also what is not in the way: so no order from top to bottom changes. */
export function placeNodes(filled: Filled, before: Project, after: Project, calm = false): void {
  const { edits, open } = filled, groups = group(open.filter(o => o.state === undefined), o => o.graph), moves: Edit[] = [];
  for (const { path, graph: g } of graphs(after)) {
    const was = graphAt(before, path), list = groups.get(path) ?? [], fresh = new Set(list.map(o => o.node));
    if (!list.length && was === g) continue;
    const items = nodeItems(after, path, g, fresh), moved = new Set<Id>();
    // An Automata that grew: its neighbours go as far as it does, together, so what the author arranged keeps its form.
    for (const me of items) {
      if (!me.at || !own(was?.nodes, me.id)?.machine || !g.nodes[me.id]!.machine) continue;
      const old = nodeSize(before, path, was!, me.id), box = { x: me.at[0], y: me.at[1], w: me.w, h: me.h };
      const push = (by: number, beyond: (at: XY) => boolean, axis: 0 | 1) => {
        const those = items.filter(i => i !== me && i.at && beyond(i.at));
        if (by > 0 && those.some(i => over({ x: i.at![0], y: i.at![1], w: i.w, h: i.h }, box, 24))) for (const i of those) { i.at = axis ? [i.at![0], i.at![1] + by] : [i.at![0] + by, i.at![1]]; moved.add(i.id); }
      };
      push(me.w - old.w, at => at[0] >= box.x + old.w, 0);
      push(me.h - old.h, at => at[1] >= box.y + old.h && (calm || at[0] < box.x + box.w), 1);
    }
    if (list.length) {
      // *Out* stays on the right of everything, or each new node would land under it.
      const edge = items.find(i => i.at && g.nodes[i.id]!.use === 'out'), rest = items.filter(i => i !== edge), at = place(rest, 32);
      inOrder(after, path, g, new Map(rest.map(i => [i.id, i])), fresh, at);
      for (const o of list) o.thing.at = at.get(o.node) ?? o.thing.at;
      if (edge) { const x = up(Math.max(...rest.filter(i => fresh.has(i.id)).map(i => at.get(i.id)![0] + i.w)) + 48); if (x > edge.at![0]) { edge.at = [x, edge.at![1]]; moved.add(edge.id); } }
    }
    for (const id of moved) moves.push({ do: 'moveNode', graph: path, id, at: items.find(i => i.id === id)!.at! });
  }
  edits.push(...moves);
}
