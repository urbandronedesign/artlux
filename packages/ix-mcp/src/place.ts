// Where new things stand, so that Claude never invents a coordinate: left to right along the wires, on nothing else.
// Sizes are estimates on the safe side of what ix-canvas draws; nothing here has to be exact.
import { libraryPins } from '@artlux/ix-contracts';
import type { Arrow, Edit, Graph, Id, Machine, Project, State } from '@artlux/ix-contracts';
import { graphAt, graphs, machines, nodeName, pinsOfNode } from '@artlux/ix-project';
import { arrowText } from './say.ts';

type XY = [number, number];
interface Box { x: number; y: number; w: number; h: number }
/** `at` absent: to be placed. `gap`: free room wanted on its left. */
export interface Item { id: Id; w: number; h: number; at?: XY; before: Id[]; gap: number }

const GRID = 8, up = (v: number) => Math.ceil(v / GRID) * GRID;
const over = (a: Box, b: Box, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

export function place(items: Item[], gapY: number, start?: Id): Map<Id, XY> {
  const by = new Map(items.map(i => [i.id, i])), done = new Map<Id, Box>(), after = new Map<Id, Item[]>(), out = new Map<Id, XY>();
  const link = items.flatMap(i => [...new Set(i.before)].filter(b => b !== i.id && by.has(b)).map(b => [b, i] as const)), left = new Map<Id, number>();
  for (const [b, i] of link) { after.set(b, [...(after.get(b) ?? []), i]); if (!i.at && !by.get(b)!.at) left.set(i.id, (left.get(i.id) ?? 0) + 1); }
  for (const i of items) if (i.at) done.set(i.id, { x: i.at[0], y: i.at[1], w: i.w, h: i.h });
  const waiting = new Set(items.filter(i => !i.at).map(i => i.id));
  while (waiting.size) {
    const list = [...waiting], next = list.find(i => !left.get(i))
      // In a ring: where it begins, else what follows something that has its place.
      ?? list.find(i => i === start) ?? list.find(i => by.get(i)!.before.some(b => done.has(b))) ?? list[0]!;
    waiting.delete(next);
    const me = by.get(next)!, from = me.before.flatMap(b => (b !== next && done.get(b)) || []), to = (after.get(next) ?? []).flatMap(i => { const b = done.get(i.id); return b ? [{ ...b, gap: i.gap }] : []; }), all = [...done.values()];
    const box: Box = { x: 0, y: 0, w: me.w, h: me.h };
    if (from.length) { box.x = up(Math.max(...from.map(b => b.x + b.w)) + me.gap); box.y = Math.min(...from.map(b => b.y)); }
    else if (to.length) { box.x = -up(-Math.min(...to.map(b => b.x - b.gap - me.w))); box.y = Math.min(...to.map(b => b.y)); }
    else if (all.length) { box.x = Math.min(...all.map(b => b.x)); box.y = Math.min(...all.map(b => b.y)); }
    // Down until it is free: each turn passes one box, so it ends.
    for (let hit; (hit = all.find(b => over(box, b, gapY - 1)));) box.y = up(hit.y + hit.h + gapY);
    done.set(next, box);
    out.set(next, [box.x, box.y]);
    for (const i of after.get(next) ?? []) left.set(i.id, (left.get(i.id) ?? 0) - 1);
  }
  return out;
}

// ── sizes ───────────────────────────────────────────────────────────
const stateW = (s: State) => up(Math.max(96, s.name.length * 8.2 + 88, (s.play ? s.play.length * 7 : 0) + 60));
const labelW = (a: Arrow) => Math.min(280, arrowText(a).length * 7 + 28);
const stateItems = (m: Machine, open: Set<Id>): Item[] => Object.keys(m.states).map(id => {
  const s = m.states[id]!, into = m.arrows.filter(a => a.to === id && a.from !== id);
  return { id, w: stateW(s), h: 40, before: into.map(a => a.from), gap: Math.max(96, ...into.map(labelW)), ...(!open.has(id) && { at: s.at }) };
});
function nodeSize(p: Project, path: string, g: Graph, id: Id): { w: number; h: number } {
  const n = g.nodes[id]!, pins = pinsOfNode(p, path, id, libraryPins) ?? { in: [], out: [] };
  if (!n.machine) return { w: 168, h: 24 + 24 * (pins.in.length + pins.out.length + (pins.set?.length ?? 0)) };
  const long = (l: { name: string }[]) => Math.max(0, ...l.map(x => x.name.length)) * 7.4, s = Object.values(n.machine.states);
  const w = s.length ? Math.max(...s.map(x => x.at[0] + stateW(x))) - Math.min(...s.map(x => x.at[0])) + 120 : 240, h = s.length ? Math.max(...s.map(x => x.at[1])) - Math.min(...s.map(x => x.at[1])) + 160 : 112;
  return { w: up(Math.max(w, 320, long(pins.in) + long(pins.out) + 160)), h: up(24 + 24 * Math.max(pins.in.length, pins.out.length) + h) };
}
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
  for (const e of edits) {
    if (!isObj(e)) continue;
    const m = isObj(e.machine) ? e.machine : {}, chain = Array.isArray(m.inside) ? m.inside : [];
    if (e.do === 'addNode') node(e.node, e.graph, e.id);
    else if (e.do === 'moveNode') need(e, { graph: e.graph, node: e.id });
    else if (e.do === 'addState') { e.state ??= {}; state(e.state, m.graph, m.node, chain, e.id); }
    else if (e.do === 'changeState' && isObj(e.change)) machine(e.change.inside, m.graph, m.node, [...chain, e.id]);
    else if (e.do === 'addPart' && isObj(e.part)) {
      const p = e.part;
      p.format ??= 1; p.name ??= p.id; p.inputs ??= []; p.outputs ??= []; p.graph ??= {};
      if (!isObj(p.graph)) continue;
      p.graph.wires ??= [];
      p.graph.nodes ??= {};
      if (!isObj(p.graph.nodes)) continue;
      // Without its edge a part has no pins inside, and a wire to them would be refused.
      const uses = Object.values(p.graph.nodes).map(n => (isObj(n) ? n.use : ''));
      if (e.as === 'block' && !uses.includes('in') && !Object.hasOwn(p.graph.nodes, 'in')) p.graph.nodes.in = { use: 'in' };
      if (!uses.includes('out') && !Object.hasOwn(p.graph.nodes, 'out')) p.graph.nodes.out = { use: 'out' };
      for (const [id, n] of Object.entries(p.graph.nodes)) node(n, `${e.as}:${p.id}`, id);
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
/** The same for nodes, with their Automata at their real size. What must step aside is added to the edits. */
export function placeNodes(filled: Filled, before: Project, after: Project): void {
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
      push(me.h - old.h, at => at[1] >= box.y + old.h && at[0] < box.x + box.w, 1);
    }
    if (list.length) {
      // *Out* stays on the right of everything, or each new node would land under it.
      const edge = items.find(i => i.at && g.nodes[i.id]!.use === 'out'), rest = items.filter(i => i !== edge), at = place(rest, 32);
      for (const o of list) o.thing.at = at.get(o.node) ?? o.thing.at;
      if (edge) { const x = up(Math.max(...rest.filter(i => fresh.has(i.id)).map(i => at.get(i.id)![0] + i.w)) + 48); if (x > edge.at![0]) { edge.at = [x, edge.at![1]]; moved.add(edge.id); } }
    }
    for (const id of moved) moves.push({ do: 'moveNode', graph: path, id, at: items.find(i => i.id === id)!.at! });
  }
  edits.push(...moves);
}
