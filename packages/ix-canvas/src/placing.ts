// Where a thing of the Library goes: under the hand, or by itself. A block on an Automata is a state that plays it; anywhere else it is a node.
import { FIT, SCREEN } from '@artlux/ix-contracts';
import type { Edit, Id, LibraryBlock, MachinePath, Project } from '@artlux/ix-contracts';
import { applyEdits, sceneSpot, takeBlock } from '@artlux/ix-project';
import { make } from './add.tsx';
import { under } from './api.ts';
import type { CanvasApi } from './api.ts';
import { freePlace, snap, stateBoxes } from './geometry.ts';
import type { XY } from './geometry.ts';
import { freeOutput, freshId, freshState, graphAt, machineAt, own, resolve, ROOT } from './model.ts';
import type { Place } from './model.ts';
import { newOutput } from './room.ts';
import type { Found, Thing } from './search.ts';

/** What the hand took: a block of a library, or a line of the node browser. */
export type Item = { library: string; block: LibraryBlock } | { found: Found };
export type Spot = { path: string; trail: Id[]; at: XY } | { state: MachinePath; trail: Id[]; at: XY; /** This state plays it. */ into?: Id };
export const itemName = (i: Item): string => ('block' in i ? i.block.card.name : i.found.name);
const isPuck = (i: Item) => ('block' in i ? i.block.card.main.as === 'puck' : false);
/** Can a state play it? */
const plays = (i: Item) => ('block' in i ? !isPuck(i) : 'use' in i.found.what && i.found.what.use.startsWith('block:'));
/** Does it make sense in a state: does it show something by its name, or end? */
const wants = (i: Item) => 'block' in i && !isPuck(i) && !!i.block.patches.blocks[i.block.card.main.id]?.outputs.some(o => FIT.gives[o.name] === o.kind);

/** What letting go here would do. `e` lights up. `no`: it cannot stand here, and why. Null: not over a canvas. */
export function spotAt(api: CanvasApi, x: number, y: number, item: Item): { spot?: Spot; e: HTMLElement; says: string; no?: true } | null {
  const cv = under(x, y, '.cv'), pane = cv?.closest<HTMLElement>('.pane'), i = pane ? [...pane.parentElement!.querySelectorAll(':scope > .pane')].indexOf(pane) : -1, place = api.view.get().panes[i], name = itemName(item);
  if (!cv || place?.at !== 'graph') return null;
  const h = resolve(api.project, place), ab = under(x, y, '.ab'), abi = (h.machine ? cv : ab)?.querySelector<HTMLElement>('.abi');
  if (abi && plays(item)) {
    const at = JSON.parse(abi.dataset.at!) as MachinePath, r = abi.getBoundingClientRect(), z = r.width / 100, s = under(x, y, '[data-state]'), id = s && abi.contains(s) ? s.dataset.state! : undefined;
    const to: XY = z ? [(x - r.left) / z - 48, (y - r.top) / z - 20] : nextState(api, at);
    return id !== undefined ? { spot: { state: at, trail: h.trail, at: to, into: id }, e: s!, says: `${own(machineAt(api.project, at)?.states, id)?.name ?? '?'} will play ${name}` } : { spot: { state: at, trail: h.trail, at: to }, e: h.machine ? cv : ab!, says: `A new state will play ${name}` };
  }
  if (h.machine) return { e: cv, says: `${name} does not stand among the states`, no: true };
  if ('found' in item ? item.found.not : isPuck(item) && h.path !== 'root') return { e: cv, says: `Not here: ${'found' in item ? item.found.not : 'it stands on the first page'}`, no: true };
  const m = new DOMMatrix(getComputedStyle(cv.querySelector('.world')!).transform), r = cv.getBoundingClientRect();
  return { spot: { path: h.path, trail: h.trail, at: [snap((x - r.left - m.e) / m.a - 24), snap((y - r.top - m.f) / m.a - 12)] }, e: cv, says: ab && isPuck(item) ? `${name}: a puck UI stands beside the Logic` : name };
}
/** Four in a row, each with room for the words of its arrows. */
function nextState(api: CanvasApi, at: MachinePath): XY {
  const p = api.project, g = graphAt(p, at.graph)!, m = machineAt(p, at)!, n = Object.keys(m.states).length;
  return freePlace(stateBoxes(p, g, m), (n % 4) * 208, Math.floor(n / 4) * 104, 120);
}

/** By itself, for who does not drag: a state of the Logic, else a free place in what one looks at. The Logic and a screen come along when the piece has none. */
export function placeAlone(api: CanvasApi, item: Item): boolean {
  const v = api.view.get(), here = [v.panes[v.active], ...v.panes].find(p => p?.at === 'graph'), h = resolve(api.project, (here?.at === 'graph' ? here : ROOT) as Extract<Place, { at: 'graph' }>);
  if (h.machine && plays(item)) return place(api, item, { state: h.machine.at, trail: h.trail, at: nextState(api, h.machine.at) });
  if (h.path === 'root' && wants(item)) {
    const nodes = api.project.root.nodes, sel = api.now.get().sel, on = sel?.is === 'nodes' ? sel.ids.find(id => own(nodes, id)?.machine) : undefined, logic = on ?? Object.keys(nodes).filter(id => nodes[id]!.machine).sort((a, b) => nodes[a]!.at[1] - nodes[b]!.at[1] || nodes[a]!.at[0] - nodes[b]!.at[0])[0];
    if (logic === undefined) return begin(api, item as Extract<Item, { block: LibraryBlock }>);
    const at = { graph: 'root', node: logic }, m = nodes[logic]!.machine!;
    // Two states that do nothing yet are there to be filled.
    const empty = Object.keys(m.states).sort((a, b) => Number(b === m.first) - Number(a === m.first) || m.states[a]!.at[0] - m.states[b]!.at[0]).find(s => /^State \d+$/.test(m.states[s]!.name) && m.states[s]!.play === undefined && !m.states[s]!.inside && !m.states[s]!.sets?.length);
    return place(api, item, { state: at, trail: [], at: nextState(api, at), ...(empty !== undefined && { into: empty }) });
  }
  return place(api, item, { path: h.path, trail: h.trail, at: middle(v.panes.indexOf(here!)) }, true);
}
/** The middle of what is seen, or of the first page when no canvas is open. */
function middle(pane: number): XY {
  const cv = document.querySelectorAll('.ixc:not([inert]) .pane')[pane]?.querySelector('.cv'), w = cv?.querySelector('.world');
  if (!cv || !w) return [0, 0];
  const r = cv.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(w).transform);
  return [snap((r.width / 2 - m.e) / m.a - 90), snap((r.height / 2 - m.f) / m.a - 40)];
}
const TABLE = 'artlux/table@1', shows = (p: Project, use: string, output: Id, at: XY): Edit => ({ do: 'addNode', graph: 'root', id: freshId(p.root.nodes, output), node: { use, at, name: p.room.outputs[output]!.name, set: { Output: output } } });
/** The first block of an empty piece: with a Logic that plays it, a screen that shows it, and the table. One step. */
function begin(api: CanvasApi, item: Extract<Item, { block: LibraryBlock }>): boolean {
  const p = api.project, first = freshState({ first: '', states: {}, arrows: [] }, 0, 0), id = 'logic' in p.root.nodes ? 'logic2' : 'logic', at = sceneSpot(p, 'root', { nodes: { [id]: { use: 'automata', at: [0, 0] } }, wires: [] }, [264, 0]);
  const edits: Edit[] = [{ do: 'addNode', graph: 'root', id, node: { use: 'automata', name: 'Logic', at, machine: { first: first.id, states: { [first.id]: first.state }, arrows: [] } } }];
  const more = (e: Edit[]): Project | null => { const r = applyEdits(p, [...edits, ...e], api.pins); return r.ok ? (edits.push(...e), r.project) : null; };
  let q = more([]);
  if (q && !Object.values(p.root.nodes).some(n => n.use === SCREEN)) {
    const wall = Object.keys(q.room.outputs).find(o => q!.room.outputs[o]!.kind === 'screen' && q!.room.outputs[o]!.name === 'Wall'), free = wall ?? freeOutput(q, SCREEN);
    q = free !== undefined ? more([shows(q, SCREEN, free, [at[0] + 520, at[1]])]) : more(newOutput(q, 'screen', api.pins, api.lib).edits);
  }
  const table = q ? freeOutput(q, TABLE) : undefined;
  if (q && table !== undefined && !Object.values(q.root.nodes).some(n => n.use === TABLE)) q = more([shows(q, TABLE, table, [at[0] + 520, at[1] + 120])]);
  if (!q) return false;
  const t = takeBlock(q, item.block, item.library, { state: { graph: 'root', node: id }, at: [0, 0], into: first.id }, api.pins);
  return 'reason' in t ? api.send(t) : done(api, item, api.send([...edits, ...t.edits]), { is: 'state', at: { graph: 'root', node: id }, trail: [], id: first.id });
}
const done = (api: CanvasApi, item: Item, ok: boolean, sel: Parameters<CanvasApi['select']>[0]): boolean => {
  if (!ok) return false;
  api.select(sel);
  if ('block' in item && item.block.code) api.say(`${item.block.card.name} brings code of its own`);
  return true;
};

/** One step. `free`: moved down until it lies on nothing. */
export function place(api: CanvasApi, item: Item, spot: Spot, free = false): boolean {
  const p = api.project;
  if ('block' in item) {
    const t = takeBlock(p, item.block, item.library, 'state' in spot ? { state: spot.state, at: aside(api, spot), ...(spot.into !== undefined && { into: spot.into }) } : { graph: spot.path, at: spot.at }, api.pins);
    if ('reason' in t) return api.send(t);
    const edits = !free || 'state' in spot ? t.edits : clear(api, t.edits, spot.path, t.node, spot.at);
    return done(api, item, api.send(edits), 'state' in spot ? { is: 'state', at: spot.state, trail: spot.trail, id: t.state! } : { is: 'nodes', path: spot.path, trail: spot.trail, ids: [t.node] });
  }
  const { what } = item.found;
  if ('make' in what && what.make === 'channel') return false;
  if ('state' in spot) {
    // The same block once more: a node that shares its patch, played by this state.
    const g = graphAt(p, spot.state.graph)!, logic = g.nodes[spot.state.node]!, { edits, id } = make(api, { path: spot.state.graph, at: [logic.at[0] - 264, logic.at[1]] }, what as Thing), m = machineAt(p, spot.state)!, s = freshState(m, ...aside(api, spot)), into = spot.into;
    const state: Edit = into !== undefined ? { do: 'changeState', machine: spot.state, id: into, change: { play: id } } : { do: 'addState', machine: spot.state, id: s.id, state: { ...s.state, name: freeName(m, item.found.name), play: id } };
    return done(api, item, api.send([...clear(api, edits, spot.state.graph, id, [logic.at[0] - 264, logic.at[1]]), state]), { is: 'state', at: spot.state, trail: spot.trail, id: into ?? s.id });
  }
  const { edits, id } = make(api, { path: spot.path, at: spot.at }, what as Thing);
  return done(api, item, api.send(free ? clear(api, edits, spot.path, id, spot.at) : edits), { is: 'nodes', path: spot.path, trail: spot.trail, ids: [id] });
}
const freeName = (m: { states: Record<string, { name: string }> }, name: string): string => { const l = Object.values(m.states).map(s => s.name); let n = name; for (let i = 2; l.includes(n); i++) n = `${name} ${i}`; return n; };
/** On no other state. */
function aside(api: CanvasApi, spot: Extract<Spot, { state: MachinePath }>): XY {
  const p = api.project, g = graphAt(p, spot.state.graph), m = machineAt(p, spot.state);
  return g && m ? freePlace(stateBoxes(p, g, m), spot.at[0], spot.at[1], 120) : spot.at;
}
/** The same edits, with the node where nothing lies. */
function clear(api: CanvasApi, edits: Edit[], path: string, id: Id, near: XY): Edit[] {
  // What comes after the node may name it: a Menu wires itself.
  const n = edits.findIndex(e => e.do === 'addNode' && e.id === id && e.graph === path), r = applyEdits(api.project, edits.slice(0, Math.max(0, n)), api.pins);
  if (!r.ok) return edits;
  // Nor on what it brings along on the first page, such as the Puck that turns a thing.
  const brings = path === 'root' ? edits.slice(n + 1).flatMap(e => (e.do === 'addNode' && e.graph === path ? [[e.id, e.node]] : [])) : [], all = brings.length ? { ...r.project, root: { ...r.project.root, nodes: { ...r.project.root.nodes, ...Object.fromEntries(brings) } } } : r.project;
  return edits.map(e => {
    if (e.do !== 'addNode' || e.id !== id || e.graph !== path) return e;
    const [dx, dy] = sceneSpot(all, path, { nodes: { [id]: e.node }, wires: [] }, near);
    return { ...e, node: { ...e.node, at: [snap(e.node.at[0] + dx), snap(e.node.at[1] + dy)] } };
  });
}
