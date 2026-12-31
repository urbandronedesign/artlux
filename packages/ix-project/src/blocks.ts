// Building blocks (plans/artlux-interactive/building-blocks.md): taken from a library, compared with it, brought up to date, and kept in one.
// Nothing here writes: each function gives ordinary edits, so all of it is checked and undone like any other.
import { HEARS_SENSOR, AUDIO_IN, FIT, FORMAT, isFontPin, LIBRARY, libraryPins, MAX_DEPTH, SCREEN, SHADER, SHADER_MATERIAL, TABLE_OBJECT, TALKS, THREE_CODE, VIDEO_IN, wiresInto } from '@artlux/ix-contracts';
import type { BlockCard, Channel, Edit, Graph, GraphNode, GraphPath, Id, LibraryBlock, Machine, MachinePath, Need, Origin, Part, PinRef, Pins, PinsOf, Project, Sheet, State, Value } from '@artlux/ix-contracts';
import { channelFits, clean, cmp, get, graphAt, graphs, isDeviceName, isObj, jsonBad, machines, nodeName, playedNodes, same, sorted, splitUse, takes, tooNested } from './core.ts';
import { applyEdits } from './apply.ts';
import { checkProject, UNREACHED } from './check.ts';
import { bring, freshId, freshName, needs, renamed } from './clip.ts';
import type { Fixed, More } from './clip.ts';
import { copies } from './copies.ts';
import { checkDepth } from './depth.ts';
import { joining, unjoined } from './join.ts';
import { loops } from './loops.ts';
import { pinsOfNode } from './pins.ts';
import { sceneSpot } from './scene-text.ts';
import * as shape from './shape.ts';

type Parts = Pick<Project, 'blocks' | 'pucks'>;
export interface No { reason: string }
/** Any library that is open now, as the window has it (`LibraryView`). */
export interface LibraryLike { id: string; blocks: readonly LibraryBlock[] }
/** Something an update takes away, and where it stands. */
export interface Lost { text: string; graph: GraphPath; node: Id; pin?: string }

/** `partId`: `block:quiz`, `puck:menu`, or the bare id: then a block goes before a puck UI of the same id. */
function find(p: Parts, partId: string): { as: 'block' | 'puck'; key: 'blocks' | 'pucks'; id: Id; use: string; part: Part } | undefined {
  const [kind, rest] = splitUse(partId);
  for (const as of ['block', 'puck'] as const) {
    if (rest && kind !== as) continue;
    const id = rest || partId, key = as === 'block' ? 'blocks' : 'pucks', part = get(p[key], id);
    if (part) return { as, key, id, use: `${as}:${id}`, part };
  }
  return undefined;
}
const missingPart = (partId: string): No => ({ reason: `There is no block "${partId}"` });
const projectOf = (p: Parts, use?: string): Project => ({ format: FORMAT, name: '', root: { nodes: use ? { a: { use, at: [0, 0] } } : {}, wires: [] }, blocks: p.blocks, pucks: p.pucks, channels: {}, room: { format: FORMAT, outputs: {} } });

// ── the print ───────────────────────────────────────────────────────
/** Two hashes of 53 bits: enough to tell two blocks apart. It guards nothing. */
function hash(s: string): string {
  const one = (seed: number) => {
    let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
  };
  return one(0) + one(0x9e3779b9);
}
const tidied = (v: unknown): unknown => (Array.isArray(v) ? v.map(tidied) : isObj(v) ? Object.fromEntries(sorted(v).map(k => [k, tidied(v[k])])) : v);
const noPlaces = (m: Machine): Machine => ({ ...m, states: Object.fromEntries(Object.entries(m.states).map(([k, { at: _, ...s }]) => [k, { ...s, ...(s.inside && { inside: noPlaces(s.inside) }) } as State])) });
const prints = new WeakMap<Part, { blocks: Parts['blocks']; pucks: Parts['pucks']; print: string }>();
/**
 * The same for two copies of a block, whatever ids and names their parts and channels were given, and wherever the nodes stand. Not the same as soon as
 * something else is changed, however deep inside. What a place decides is said in its place: the order of the wires at an input that takes many, and the
 * order on the page of a puck of what has no place of its own there.
 */
export function printOf(part: Part, parts: Parts): string {
  const known = prints.get(part);
  if (known && known.blocks === parts.blocks && known.pucks === parts.pucks) return known.print;
  const as = get(parts.pucks, part.id) === part ? 'puck' : 'block', like = projectOf(parts), numbers = new Map([[`${as}:${part.id}`, 0]]), channels = new Map<string, number>(), queue: { part: Part; path: string }[] = [{ part, path: `${as}:${part.id}` }], out: unknown[] = [];
  const number = (kind: 'block' | 'puck') => (id: string) => {
    const use = `${kind}:${id}`, there = get(kind === 'block' ? parts.blocks : parts.pucks, id);
    if (!there) return `?${id}`;
    if (!numbers.has(use)) { numbers.set(use, numbers.size); queue.push({ part: there, path: use }); }
    return `#${numbers.get(use)}`;
  };
  const names = { block: number('block'), puck: number('puck'), output: (id: string) => id, channel: (id: string) => { if (!channels.has(id)) channels.set(id, channels.size); return `#${channels.get(id)}`; }, graph: (path: string) => { const at = numbers.get(path); return at === undefined ? 'elsewhere' : `#${at}`; } };
  // The queue grows while it is walked: a part in many blocks is told once.
  for (const { part: x, path } of queue) {
    const g = x.graph, nodes = sorted(g.nodes).map(id => {
      const { at: _, ...n } = g.nodes[id]!, node = tidied({ ...n, ...(n.machine && { machine: noPlaces(n.machine) }) }) as GraphNode;
      for (const k of ['set', 'in'] as const) if (node[k] && !Object.keys(node[k]).length) delete node[k];
      return [id, renamed(node, names)];
    });
    const into = new Map<string, { to: PinRef; n: number }>(), wires = [...new Set(g.wires.map(w => JSON.stringify([...w.from, ...w.to])))].sort();
    for (const w of g.wires) { const k = JSON.stringify(w.to), i = into.get(k); if (i) i.n++; else into.set(k, { to: w.to, n: 1 }); }
    const order = [...into].filter(([, i]) => i.n > 1 && pinsOfNode(like, path, i.to[0], libraryPins)?.in.some(p => p.name === i.to[1] && p.many)).sort(([a], [b]) => cmp(a, b))
      .map(([, i]) => [i.to, wiresInto(g, i.to, id => pinsOfNode(like, path, id, libraryPins)?.out.map(p => p.name) ?? [])]);
    const free = path.startsWith('puck:') ? sorted(g.nodes).filter(id => { const n = g.nodes[id]!, p = n.set?.Place; return !!get(LIBRARY, n.use)?.set?.some(s => s.name === 'Place') && !(isObj(p) && 'x' in p && 'y' in p && (p.x || p.y)); }).sort((a, b) => { const p = g.nodes[a]!.at, q = g.nodes[b]!.at; return p[1] - q[1] || p[0] - q[0]; }) : [];
    out.push([tidied(x.inputs), tidied(x.outputs), nodes, wires, order, ...(free.length > 1 ? [free] : []), ...(x.region ? [{ region: x.region.kind }] : [])]);
  }
  const print = hash(JSON.stringify(out));
  prints.set(part, { blocks: parts.blocks, pucks: parts.pucks, print });
  return print;
}

// ── is a block of a library whole? ──────────────────────────────────
const MOST_PATCHES = 200;
/** What would make taking it impossible, in words; or null. Asked before anything that walks the parts by calling itself. */
export function unsound(block: LibraryBlock): string | null {
  const { card, patches } = block, main = get(patches[card.main.as === 'puck' ? 'pucks' : 'blocks'], card.main.id), all = [...Object.keys(patches.blocks).map(id => `block:${id}`), ...Object.keys(patches.pucks).map(id => `puck:${id}`)];
  if (!main) return `its main patch "${card.main.id}" is missing`;
  if (all.length > MOST_PATCHES) return `it has ${all.length} patches, ${MOST_PATCHES} at most`;
  const p = projectOf(patches, `${card.main.as}:${card.main.id}`);
  if (tooNested(p)) return 'its states stand inside each other too deeply';
  const uses = (path: string) => [...new Set(Object.values(graphAt(p, path)?.nodes ?? {}).map(n => n.use).filter(u => /^(block|puck):/.test(u)))];
  for (const path of all) for (const use of uses(path)) {
    if (use.startsWith('puck:')) return 'a puck UI stands inside one of its patches';
    if (!get(patches.blocks, splitUse(use)[1])) return `its patch "${splitUse(use)[1]}" is missing`;
  }
  const ring = loops(all.sort(), uses)[0];
  if (ring) return `"${find(p, ring[0]!)!.part.name}" contains itself`;
  const deep: string[] = [];
  checkDepth(p, new Set(), MAX_DEPTH, text => deep.push(text));
  return deep.length ? `it is more than ${MAX_DEPTH} patches and states deep` : null;
}
const CODE = new Set([THREE_CODE, SHADER, SHADER_MATERIAL, 'artlux/layer@1', 'artlux/scene-file@1']);
/** Does it bring code of its own? */
export const hasCode = (patches: Parts): boolean => [...Object.values(patches.blocks), ...Object.values(patches.pucks)].some(p => Object.values(p.graph.nodes).some(n => CODE.has(n.use)));

/** Only what the edits put too deep, not what was too deep before. */
function tooDeep(was: Project, is: Project): string | undefined {
  const texts = (p: Project) => { const l: string[] = []; checkDepth(p, new Set(), MAX_DEPTH, t => l.push(t)); return l; }, now = texts(is);
  if (!now.length) return undefined;
  const old = new Set(texts(was));
  return now.find(t => !old.has(t));
}
/** The edits as they are, or the reason why the project cannot take them. */
function tried(project: Project, edits: Edit[], pins: PinsOf): { project: Project } | No {
  const r = applyEdits(project, edits, pins);
  if (!r.ok) return { reason: r.reason };
  const deep = tooDeep(project, r.project);
  return deep ? { reason: deep } : r;
}
const safely = <T>(f: () => T | No): T | No => { try { return f(); } catch (e) { return { reason: `This block cannot be used (${(e as Error).message})` }; } };

// ── take ────────────────────────────────────────────────────────────
/** A copy of a block, as `bring` makes one: all its patches are new here, and so are its channels unless `fixed` says otherwise. */
function copied(project: Project, block: LibraryBlock, library: string, at: [number, number], fixed: Fixed = {}, held?: string) {
  const { card, patches } = block, key = card.main.as === 'puck' ? 'pucks' : 'blocks', main = patches[key][card.main.id]!, { sheet: _s, from: _f, ...bare } = main;
  // `held`: the print of what the library holds, when the films of the author have been put into `block` already.
  const print = printOf(main, patches), parts = Object.fromEntries(Object.keys(patches.blocks).filter(id => key === 'pucks' || id !== main.id).map(id => [id, id])), channels = Object.fromEntries(Object.entries(card.channels ?? {}).map(([id, c]) => [id, { as: id, start: c.start }]));
  const from: Origin = { library, block: card.id, version: card.version, print, ...(held !== undefined && held !== print && { kept: held }), ...(Object.keys(parts).length && { parts }), ...(Object.keys(channels).length && { channels }) }, part: Part = { ...bare, name: card.name, ...(Object.keys(card.sheet).length && { sheet: card.sheet }), from };
  // Many blocks bring patches of the same name. The second one says whose it is: *Backdrop of Quiz*, not *Backdrop 4*.
  const taken = new Set(Object.values(project.blocks).map(b => b.name)), inner = Object.fromEntries(Object.entries(patches.blocks).map(([id, b]) => [id, taken.has(b.name) ? { ...b, name: `${b.name} of ${card.name}` } : b]));
  const more: More = { blocks: inner, pucks: patches.pucks, channels: card.channels ?? {}, outputs: {} };
  return bring(project, { nodes: { a: { use: `${card.main.as}:${card.main.id}`, at } }, wires: [], more: { ...more, [key]: { ...more[key], [card.main.id]: part } } }, undefined, [], fixed);
}
const wrongBlock = (block: LibraryBlock): string | null => { const why = jsonBad(block, 'block') ?? shape.card(block.card, 'card') ?? unsound(block); return why && `This block cannot be taken: ${why}`; };

/** Where each output that fits by its name goes. */
const PLACES: Record<string, { use: string; pin?: string }> = { Wall: { use: SCREEN }, '3D Scene': { use: 'artlux/table@1', pin: '3D Scene' }, Light: { use: 'artlux/led-strip@1', pin: 'Colour' } };
/** Wires from an Automata to the outputs of the room, where nobody has decided yet. */
function fitting(p: Project, path: GraphPath, automata: Id, pins: PinsOf): Edit[] {
  const g = graphAt(p, path)!, outs = pinsOfNode(p, path, automata, pins)?.out ?? [], edits: Edit[] = [];
  const nodes = sorted(g.nodes).sort((a, b) => { const x = g.nodes[a]!.at, y = g.nodes[b]!.at; return x[1] - y[1] || x[0] - y[0] || cmp(a, b); });
  for (const name of Object.keys(FIT.gives)) {
    const to = get(PLACES, name), out = outs.find(o => o.name === name && o.kind === FIT.gives[name]);
    if (!to || !out || g.wires.some(w => w.from[0] === automata && w.from[1] === name)) continue;
    for (const id of nodes) {
      if (g.nodes[id]!.use !== to.use) continue;
      const pin = pinsOfNode(p, path, id, pins)?.in.find(i => (to.pin === undefined || i.name === to.pin) && takes(i, out.kind) && !get(g.nodes[id]!.in, i.name) && !g.wires.some(w => w.to[0] === id && w.to[1] === i.name));
      if (pin) { edits.push({ do: 'connect', graph: path, from: [automata, name], to: [id, pin.name] }); break; }
    }
  }
  return edits;
}

export type TakeTo = { graph: GraphPath; at: [number, number] } | { /** A new state here plays it. `at`: the place of the state. */ state: MachinePath; at: [number, number]; /** This state that is there plays it instead; it takes the name of the block when it only had a number. */ into?: Id };
/** A separate copy of a block, with everything inside it. Taken twice, it is two blocks. `library`: the id of the library it stands in. */
export function takeBlock(project: Project, block: LibraryBlock, library: string, to: TakeTo, pins: PinsOf = libraryPins): { edits: Edit[]; node: Id; use: string; state?: Id } | No {
  return safely(() => {
    const wrong = wrongBlock(block); if (wrong) return { reason: wrong };
    const path = 'state' in to ? to.state.graph : to.graph, graph = graphAt(project, path);
    if (!graph) return { reason: `There is no graph "${path}"` };
    if (block.card.main.as === 'puck' && ('state' in to || path !== 'root')) return { reason: `"${block.card.name}" is a puck UI: it stands on the first page of the project, beside the logic` };
    const made = copied(project, block, library, 'state' in to ? [0, 0] : to.at), one = made.clip.nodes.a!, [, part] = splitUse(one.use), node = freshId(Object.keys(graph.nodes), part), edits = [...made.edits];
    let state: Id | undefined;
    if (!('state' in to)) {
      // Two pucks, two puck UIs. The one for every puck serves only one of them when the other has its own: it keeps that one, and the third waits.
      const uis = Object.entries(graph.nodes).filter(([, n]) => splitUse(n.use)[0] === 'puck'), every = uis.filter(([, n]) => n.puck === undefined), { puck, ...plain } = one;
      if (block.card.main.as === 'puck' && puck !== undefined && every.length === 1 && uis.some(([, n]) => n.puck !== undefined)) {
        const third: Edit[] = [{ do: 'addNode', graph: path, id: node, node: plain }, { do: 'setPuck', graph: path, id: every[0]![0], puck }];
        edits.push(...(applyEdits(project, [...edits, ...third], pins).ok ? third : [{ do: 'addNode', graph: path, id: node, node: one } as Edit]));
      } else edits.push({ do: 'addNode', graph: path, id: node, node: one });
    }
    else {
      const logic = get(graph.nodes, to.state.node);
      let machine = logic?.machine;
      for (const s of to.state.inside ?? []) machine = get(machine?.states, s)?.inside;
      if (!logic || !machine) return { reason: 'There is no Automata here that could play it' };
      // Left of the Automata, below what stands there: as somebody would put it by hand.
      const place = sceneSpot(made.project, path, { nodes: { [node]: one }, wires: [] }, [logic.at[0] - 264, logic.at[1]]);
      const title = freshName(Object.values(machine.states).map(s => s.name), made.project.blocks[part]!.name), old = to.into === undefined ? undefined : get(machine.states, to.into);
      if (to.into !== undefined && !old) return { reason: 'This state is gone' };
      state = to.into ?? freshId(Object.keys(machine.states), part);
      edits.push({ do: 'addNode', graph: path, id: node, node: { ...one, at: place } }, old ? { do: 'changeState', machine: to.state, id: state, change: { play: node, ...(/^State \d+$/.test(old.name) && { name: title }) } } : { do: 'addState', machine: to.state, id: state, state: { name: title, at: to.at, play: node } });
      const there = applyEdits(project, edits, pins);
      if (!there.ok) return { reason: there.reason };
      if (path === 'root') edits.push(...fitting(there.project, path, to.state.node, pins));
    }
    // A menu around the puck and the states find each other, whichever comes first.
    if (path === 'root' && (block.card.main.as === 'puck' || (state !== undefined && 'state' in to && !to.state.inside?.length))) {
      const there = applyEdits(project, edits, pins);
      if (!there.ok) return { reason: there.reason };
      edits.push(...joining(there.project, state !== undefined && 'state' in to ? { logic: to.state.node, state } : { menu: node }, pins));
    }
    const all = tried(project, edits, pins);
    return 'reason' in all ? all : { edits, node, use: one.use, ...(state !== undefined && { state }) };
  });
}

// ── compare ─────────────────────────────────────────────────────────
export type BlockStatus = 'same' | 'changed' | 'update' | 'changed and update' | 'unknown library';
/** `library`: one, or all that are open. Null: it was made here. `unknown library`: that library, or the block in it, cannot be seen now. */
export function statusOf(project: Project, partId: string, library: LibraryLike | readonly LibraryLike[]): BlockStatus | null {
  const it = find(project, partId), from = it?.part.from;
  if (!it || !from) return null;
  const block = ('blocks' in library ? [library] : library).find(l => l.id === from.library)?.blocks.find(b => b.card.id === from.block);
  if (!block) return 'unknown library';
  const changed = printOf(it.part, project) !== from.print, update = block.card.version > from.version;
  return changed ? (update ? 'changed and update' : 'changed') : update ? 'update' : 'same';
}

/** Every node that stands for this part, and the states that play it. */
export function usesOf(project: Project, partId: string): { graph: GraphPath; node: Id; states: { machine: MachinePath; id: Id }[] }[] {
  const it = find(project, partId);
  return !it ? [] : graphs(project).flatMap(({ path, graph }) => sorted(graph.nodes).filter(id => graph.nodes[id]!.use === it.use).map(node => ({ graph: path, node, states: players(graph, path, node) })));
}
const players = (graph: Graph, path: GraphPath, node: Id) => sorted(graph.nodes).flatMap(id => (graph.nodes[id]!.machine ? machines(graph.nodes[id]!.machine!) : [])
  .flatMap(({ machine, chain }) => sorted(machine.states).filter(s => machine.states[s]!.play === node).map(s => ({ machine: { graph: path, node: id, ...(chain.length && { inside: chain }) } as MachinePath, id: s }))));

/** What an update or *Put it back* does. `lost`: what goes. `notes`: what stays, and needs an eye. Both are for the person, before anything is done. */
export interface Changed { edits: Edit[]; lost: Lost[]; notes: string[] }
/** A value that was right for the old pin. It stays; the person hears of it. */
function outside(pin: { min?: number; max?: number; choices?: string[] }, v: Value): string | null {
  if (typeof v === 'number') return pin.max !== undefined && v > pin.max ? `${v}, now at most ${pin.max}` : pin.min !== undefined && v < pin.min ? `${v}, now at least ${pin.min}` : null;
  return typeof v === 'string' && pin.choices && !pin.choices.includes(v) ? `"${v}", which is no choice any more` : null;
}

// ── another part behind the same nodes ──────────────────────────────
/**
 * The nodes of `users` stand for `use` instead. No edit changes what a node is, so they go and come back under the same id, and every wire, value and
 * state whose pin still has the same name and kind comes back with them. `between` makes the new part, at the moment when nobody uses the old one.
 */
function exchange(project: Project, users: { graph: GraphPath; node: Id }[], use: string, between: (p: Project) => Edit[], pins: PinsOf): Changed | No {
  const notes: string[] = [];
  const playing = users.flatMap(u => players(graphAt(project, u.graph)!, u.graph, u.node).map(s => ({ ...s, node: u.node }))), lost: Lost[] = [], edits: Edit[] = [];
  const title = (graph: string, id: string) => `"${nodeName(project, graphAt(project, graph)!.nodes[id]!, id)}"`, on = (graph: string, id: string) => users.some(u => u.graph === graph && u.node === id);
  const go = (more: Edit[], p: Project): Project => { edits.push(...more); const r = applyEdits(p, more, pins); if (!r.ok) throw new Error(r.reason); return r.project; };
  let p = go([...playing.map((s): Edit => ({ do: 'changeState', machine: s.machine, id: s.id, change: { play: null } })), ...users.map((u): Edit => ({ do: 'removeNode', graph: u.graph, id: u.node }))], project);
  p = go(between(p), p);
  const [as, partId] = splitUse(use), made = (as === 'puck' ? p.pucks : p.blocks)[partId]!, is = new Map<string, Pins | null>(), was = (graph: string, id: string) => pinsOfNode(project, graph, id, pins);
  // Only the node itself is asked for: its pins come from the new part, whatever else stands around it.
  for (const u of users) is.set(`${u.graph}/${u.node}`, pinsOfNode({ ...projectOf({ blocks: { [made.id]: made }, pucks: { [made.id]: made } }), root: { nodes: { [u.node]: { ...graphAt(project, u.graph)!.nodes[u.node]!, use } }, wires: [] } }, 'root', u.node, pins));
  const now = (graph: string, id: string) => is.get(`${graph}/${id}`) ?? was(graph, id);
  const stays = (graph: string, id: string, side: 'in' | 'out', pin: string) => { const a = was(graph, id)?.[side].find(x => x.name === pin), b = now(graph, id)?.[side].find(x => x.name === pin); return { had: !!a, stays: !a || (!!b && a.kind === b.kind) }; };
  p = go(users.map((u): Edit => {
    const { in: inputs, ...rest } = graphAt(project, u.graph)!.nodes[u.node]!, kept = Object.entries(inputs ?? {}).filter(([pin, v]) => {
      const s = stays(u.graph, u.node, 'in', pin);
      if (!s.stays) lost.push({ text: `${title(u.graph, u.node)}: ${'channel' in v ? 'the channel' : 'the value'} on "${pin}"`, graph: u.graph, node: u.node, pin });
      const next = s.stays && 'value' in v ? now(u.graph, u.node)?.in.find(x => x.name === pin) : undefined, wrong = next && 'value' in v ? outside(next, v.value) : null;
      if (wrong) notes.push(`"${pin}" of ${title(u.graph, u.node)} is ${wrong}`);
      return s.stays;
    });
    const node: GraphNode = { ...rest, use, ...(kept.length && { in: Object.fromEntries(kept) }) };
    copies.add(node);
    return { do: 'addNode', graph: u.graph, id: u.node, node };
  }), p);
  // A puck UI that comes and goes with it lost its scene when it was taken away. A ForEach is no scene.
  if (as === 'block' && !made.region) p = go(users.flatMap(u => Object.entries(graphAt(project, u.graph)!.nodes).flatMap(([id, x]): Edit[] => (x.during === u.node ? [{ do: 'setPuck', graph: u.graph, id, puck: x.puck ?? null, during: u.node }] : []))), p);
  const wires: Edit[] = [];
  for (const graph of new Set(users.map(u => u.graph))) {
    const full = new Set<string>();
    for (const w of graphAt(project, graph)!.wires) {
      if (!on(graph, w.from[0]) && !on(graph, w.to[0])) { full.add(JSON.stringify(w.to)); continue; }
      const a = stays(graph, w.from[0], 'out', w.from[1]), b = stays(graph, w.to[0], 'in', w.to[1]);
      if (!a.had || !b.had) continue;      // it led nowhere before
      if (!a.stays || !b.stays) { const [id, pin] = a.stays ? w.to : w.from; lost.push({ text: `The wire between "${w.from[1]}" of ${title(graph, w.from[0])} and "${w.to[1]}" of ${title(graph, w.to[0])}`, graph, node: id, pin }); continue; }
      const out = now(graph, w.from[0])!.out.find(x => x.name === w.from[1])!, into = now(graph, w.to[0])!.in.find(x => x.name === w.to[1])!, slot = JSON.stringify(w.to);
      if (!takes(into, out.kind) || (into.kind !== 'event' && !into.many && full.has(slot))) continue;
      full.add(slot); wires.push({ do: 'connect', graph, from: w.from, to: w.to });
    }
  }
  // The Automata gives what a block gives only once it plays it; and a wire that comes out of a played block itself can only be made before that.
  const early = (e: Edit) => e.do === 'connect' && playing.some(s => s.machine.graph === e.graph && s.node === e.from[0]);
  p = go(wires.filter(early), p);
  p = go(playing.map((s): Edit => ({ do: 'changeState', machine: s.machine, id: s.id, change: { play: s.node } })), p);
  p = go(wires.filter(e => !early(e)), p);
  // The Automata gives what its blocks give. What it no longer gives goes by itself at the end; a wire onto another kind has to be cut.
  const cut: Edit[] = [];
  for (const key of new Set(playing.map(s => JSON.stringify([s.machine.graph, s.machine.node])))) {
    const [graph, id] = JSON.parse(key) as [string, string], old = was(graph, id)!.out, next = pinsOfNode(p, graph, id, pins)!.out;
    for (const w of graphAt(project, graph)!.wires) {
      const a = w.from[0] === id ? old.find(x => x.name === w.from[1]) : undefined, b = a && next.find(x => x.name === a.name);
      if (!a || (b && b.kind === a.kind)) continue;
      lost.push({ text: `The wire of "${a.name}" of ${title(graph, id)} to ${title(graph, w.to[0])}`, graph, node: id, pin: a.name });
      if (b) cut.push({ do: 'disconnect', graph, from: w.from, to: w.to });
    }
  }
  edits.push(...cut);
  const all = tried(project, edits, pins);
  return 'reason' in all ? all : { edits, lost, notes };
}

// ── what stays in the project ───────────────────────────────────────
/** What one PC has and another has not: the name of a live sender, which holds the name of a machine, of a camera or a microphone, and which device of the room it is. By node: the setting, and the word for it. */
const LIVE: Record<string, [string, NonNullable<Own['live']>]> = { 'artlux/ndi-receiver@1': ['Source', 'sender'], 'artlux/spout-receiver@1': ['Source', 'sender'], [VIDEO_IN]: ['Camera', 'camera'], [AUDIO_IN]: ['Microphone', 'microphone'], ...Object.fromEntries(Object.keys(TALKS).map(use => [use, ['Device', 'device'] as [string, 'device']])), [TABLE_OBJECT]: ['Object', 'object'] };
/** A film, a picture, a sound, a font of the project, a sender or a device chosen inside a patch. The library never gets it, and an update never takes it. */
interface Own { node: Id; at: 'set' | 'in' | 'sets'; key: string; value: Value; /** For what a state writes: the states down to it, and which line. */ chain?: Id[]; line?: number; live?: 'sender' | 'camera' | 'microphone' | 'device' | 'object' }
const isFile = (kind: string | undefined) => kind === 'content' || kind === 'picture';
function ownIn(p: Project, path: string, part: Part, pins: PinsOf): Own[] {
  return sorted(part.graph.nodes).flatMap((node): Own[] => {
    const n = part.graph.nodes[node]!, spec = pinsOfNode(p, path, node, pins), kind = (side: 'in' | 'set', k: string) => spec?.[side]?.find(s => s.name === k)?.kind;
    return [
      ...Object.entries(n.set ?? {}).flatMap(([key, value]): Own[] => (get(LIVE, n.use)?.[0] === key ? [{ node, at: 'set', key, value, live: LIVE[n.use]![1] }] : kind('set', key) === 'content' || (isFontPin(n.use, key) && typeof value === 'string' && value.startsWith('assets/')) ? [{ node, at: 'set', key, value }] : [])),
      ...Object.entries(n.in ?? {}).flatMap(([key, v]): Own[] => (!('value' in v) || !isFile(kind('in', key)) ? [] : [{ node, at: 'in', key, value: v.value }])),
      ...(n.machine ? machines(n.machine) : []).flatMap(({ machine, chain }) => sorted(machine.states).flatMap(id => (machine.states[id]!.sets ?? []).flatMap((s, line): Own[] => ('to' in s && s.to !== null && isFile(get(p.channels, s.channel)?.kind) ? [{ node, at: 'sets', key: s.channel, value: s.to, chain: [...chain, id], line }] : [])))),
    ];
  });
}
/** One line of what a state writes. */
const withLine = (m: Machine, [id, ...rest]: Id[], line: number, to: Value): Machine => { const s = m.states[id!]!; return { ...m, states: { ...m.states, [id!]: rest.length ? { ...s, inside: withLine(s.inside!, rest, line, to) } : { ...s, sets: s.sets!.map((x, i) => (i === line ? { channel: x.channel, to } : x)) } } }; };
const withNode = (part: Part, id: Id, n: GraphNode): Part => ({ ...part, graph: { ...part.graph, nodes: { ...part.graph.nodes, [id]: n } } });
/** `value` undefined: taken away. */
function putOwn(part: Part, o: Own, value: Value | undefined): Part {
  const n = part.graph.nodes[o.node]!;
  if (o.at === 'sets') return withNode(part, o.node, { ...n, machine: withLine(n.machine!, o.chain!, o.line!, value ?? null) });
  const { [o.key]: _, ...rest } = (n[o.at] ?? {}) as Record<string, unknown>, all = value === undefined ? rest : { ...rest, [o.key]: o.at === 'in' ? { value } : value }, { [o.at]: _was, ...node } = n;
  return withNode(part, o.node, { ...node, ...(Object.keys(all).length && { [o.at]: all }) } as GraphNode);
}
const fileName = (v: Value): string => { const t = typeof v === 'string' ? v : textsIn(v).find(t => t.includes('/')) ?? ''; return t.split(/[\\/]/).pop()!; };
/** The new patches with what the author had chosen inside the old ones, at the same nodes. `lost`: what has no place any more. */
function withOwn(project: Project, it: { part: Part; use: string }, block: LibraryBlock, channelOf: ReadonlyMap<string, string>, pins: PinsOf): { block: LibraryBlock; lost: Lost[] } {
  const patches: Parts = { blocks: { ...block.patches.blocks }, pucks: { ...block.patches.pucks } }, lost: Lost[] = [], main = block.card.main.id, like = { ...projectOf(patches), channels: block.card.channels ?? {} };
  const pairs = [{ use: it.use, part: it.part, key: block.card.main.as === 'puck' ? 'pucks' as const : 'blocks' as const, id: main }, ...Object.entries(it.part.from?.parts ?? {}).flatMap(([id, as]) => { const part = get(project.blocks, as); return part && id !== main ? [{ use: `block:${as}`, part, key: 'blocks' as const, id }] : []; })];
  for (const { use, part, key, id } of pairs) for (const o of ownIn(project, use, part, pins)) {
    if (o.value === null || o.value === '') continue;
    const to = get(patches[key], id), n = to && get(to.graph.nodes, o.node), old = part.graph.nodes[o.node]!, path = `${key === 'pucks' ? 'puck' : 'block'}:${id}`;
    const free = (): boolean => {
      if (!to || !n || n.use !== old.use) return false;
      if (o.at === 'set') return !get(n.set, o.key);
      if (o.at === 'in') return !get(n.in, o.key) && !to.graph.wires.some(w => w.to[0] === o.node && w.to[1] === o.key) && !!pinsOfNode(like, path, o.node, pins)?.in.some(i => i.name === o.key && isFile(i.kind));
      let s: State | undefined, m = n.machine; for (const c of o.chain!) { s = get(m?.states, c); m = s?.inside; }
      const x = s?.sets?.[o.line!]; return !!x && 'to' in x && x.to === null && channelOf.get(x.channel) === o.key;
    };
    if (free()) patches[key][id] = putOwn(to!, o, o.value);
    else lost.push({ text: `${o.live ? `The ${o.live} "${String(o.value)}"` : `The file "${fileName(o.value)}"`} in "${nodeName(project, old, o.node)}"`, graph: use, node: o.node });
  }
  return { block: { ...block, patches }, lost };
}

const says = (part: Part): boolean => part.graph.wires.some(w => w.to[1] === 'finished' && get(part.graph.nodes, w.to[0])?.use === 'out');
/** The version of `block` takes the place of a part, which keeps its id and its name here. Its old patches go when nothing else uses them; those of the author stay. */
function replaced(project: Project, partId: string, block: LibraryBlock, library: string, pins: PinsOf): Changed | No {
  const it = find(project, partId), from = it?.part.from;
  if (!it) return missingPart(partId);
  if (!from) return { reason: `"${it.part.name}" was made here: it comes from no library` };
  const wrong = wrongBlock(block); if (wrong) return { reason: wrong };
  if (from.library !== library || from.block !== block.card.id || block.card.main.as !== it.as) return { reason: `"${it.part.name}" is no copy of "${block.card.name}"` };
  const users = usesOf(project, it.use), old = needs(project, [{ use: it.use, at: [0, 0] }]), lost: Lost[] = [], notes: string[] = [];
  // Its own channels go on, with what is wired to them elsewhere, whatever name they have by now: the origin knows which became which.
  const channels = new Map<string, string>(), free = new Set(Object.keys(old.channels)), more: Edit[] = [];
  for (const id of sorted(block.card.channels ?? {})) {
    const c = block.card.channels![id]!, like = (x: Channel) => x.kind === c.kind && x.of === c.of, fits = (x: Channel) => like(x) && (x.name === c.name || (x.name.startsWith(`${c.name} `) && /^ \d+$/.test(x.name.slice(c.name.length))));
    const known = get(from.channels, id), mine = known && get(project.channels, known.as), at = mine ? (like(mine) ? known.as : undefined) : [id, ...sorted(old.channels)].find(k => free.has(k) && fits(old.channels[k]!));
    if (at === undefined) { if (mine) lost.push({ text: `The link to the channel "${mine.name}", which is of another kind now`, graph: it.use, node: 'in' }); continue; }
    channels.set(id, at); free.delete(at);
    // New choices come in beside the old ones. A new first value comes in only where the author has kept the old one.
    const x = project.channels[at]!, choices = x.choices && c.choices && c.choices.some(k => !x.choices!.includes(k)) ? [...x.choices, ...c.choices.filter(k => !x.choices!.includes(k))] : undefined, next: Channel = { ...x, ...(choices && { choices }) };
    if (known && !isFile(c.kind) && same(x.start, known.start) && !same(c.start, x.start) && channelFits(next, c.start) && !(typeof c.start === 'number' && (c.start < (x.min ?? -Infinity) || c.start > (x.max ?? Infinity)))) next.start = c.start;
    if (!same(next, x)) more.push({ do: 'setChannel', id: at, channel: next });
  }
  // Only what came with it may go. An origin that does not say what came: then only a copy in which nothing was changed.
  const came = new Set(from.parts ? Object.values(from.parts) : printOf(it.part, project) === from.print ? Object.keys(old.blocks) : []);
  // `needs` gives what stands inside before what it stands in: from the end, a patch comes after all that use it.
  const gone = new Set([it.use]), unused = (use: string) => graphs(project).every(g => gone.has(g.path) || !Object.values(g.graph.nodes).some(n => n.use === use));
  const inside = Object.keys(old.blocks).reverse().filter(id => `block:${id}` !== it.use);
  for (const id of inside) if (came.has(id) && unused(`block:${id}`)) gone.add(`block:${id}`);
  for (const id of inside) if (!came.has(id) && unused(`block:${id}`)) notes.push(`"${project.blocks[id]!.name}" is yours: it stays in the project, but nothing uses it`);
  const own = withOwn(project, it, block, channels, pins), held = printOf(block.patches[it.key][block.card.main.id]!, block.patches);
  const r = exchange(project, users, it.use, p => {
    const out = [...more, ...[...gone].map((use): Edit => { const [as, id] = splitUse(use); return { do: 'removePart', as: as as 'block' | 'puck', id }; })], q = applyEdits(p, out, pins);
    if (!q.ok) throw new Error(q.reason);
    return [...out, ...copied(q.project, own.block, library, [0, 0], { part: { key: it.key, id: block.card.main.id, as: it.id, name: it.part.name }, channels }, held).edits];
  }, pins);
  if (!('reason' in r)) { r.lost.unshift(...lost, ...own.lost); r.notes.push(...notes); }
  if ('reason' in r || it.as !== 'block' || !says(it.part) || says(block.patches.blocks[block.card.main.id]!)) return r;
  for (const u of users) for (const { machine, id } of u.states) {
    const m = machines(graphAt(project, u.graph)!.nodes[machine.node]!.machine!).find(x => x.chain.join('/') === (machine.inside ?? []).join('/'))!.machine;
    if (m.arrows.some(a => a.from === id && 'block' in a.when)) r.lost.push({ text: `The arrow that leaves "${m.states[id]!.name}" when the block is finished: the new version never says "finished"`, graph: u.graph, node: machine.node });
  }
  return r;
}
/** The new version, in place: all nodes that use it get it. `lost` is for the person, before anything is done. What was changed inside goes (`statusOf` says if there is something). */
export const updateBlock = (project: Project, partId: string, block: LibraryBlock, library: string, pins: PinsOf = libraryPins): Changed | No => safely(() => replaced(project, partId, block, library, pins));
/** Is this still the block that was taken? One that was removed and kept anew has the same id and the same version, and is another one. */
export function isTaken(from: Origin, block: LibraryBlock): boolean {
  const main = get(block.patches[block.card.main.as === 'puck' ? 'pucks' : 'blocks'], block.card.main.id);
  return from.block === block.card.id && (from.version !== block.card.version || (!!main && printOf(main, block.patches) === (from.kept ?? from.print)));
}
export const ANOTHER = 'This is another block with the same name';
/** As it was when it was taken: so `block` must be of that very version (an older one stands in `old/` of the library). */
export function putBack(project: Project, partId: string, block: LibraryBlock, library: string, pins: PinsOf = libraryPins): Changed | No {
  return safely(() => {
    const from = find(project, partId)?.part.from;
    return from && from.version !== block.card.version ? { reason: `It was taken from version ${from.version}, and this is version ${block.card.version}` } : from && from.block === block.card.id && !isTaken(from, block) ? { reason: `${ANOTHER}: the one it was taken from is not in the Library any more` } : replaced(project, partId, block, library, pins);
  });
}
/** This node gets a copy for itself, down to the last patch. The channels stay shared: they are the way in which blocks speak with each other. */
export function makeOwn(project: Project, graph: GraphPath, nodeId: Id, pins: PinsOf = libraryPins): { edits: Edit[]; use: string } | No {
  return safely(() => {
    const node = get(graphAt(project, graph)?.nodes, nodeId), it = node && /^(block|puck):/.test(node.use) ? find(project, node.use) : undefined;
    if (!it) return { reason: 'Only a block can become its own copy' };
    if (usesOf(project, it.use).length < 2) return { reason: `"${it.part.name}" is used only here: it is its own already` };
    const id = freshId(Object.keys(project[it.key]), it.id), use = `${it.as}:${id}`, more = needs(project, [node!]);
    const r = exchange(project, [{ graph, node: nodeId }], use, p => bring(p, { nodes: { a: { use: it.use, at: [0, 0] } }, wires: [], more: { ...more, outputs: {} } }, undefined, [],
      { part: { key: it.key, id: it.id, as: id, name: freshName(Object.values(p[it.key]).map(x => x.name), it.part.name) }, channels: new Map(Object.keys(more.channels).map(c => [c, c])), here: true }).edits, pins);
    return 'reason' in r ? r : { edits: r.edits, use };
  });
}

// ── keep ────────────────────────────────────────────────────────────
export interface KeepFields extends Sheet {
  name?: string; by?: string; licence?: string; example?: BlockCard['example'];
  /** The card in the library that this becomes a new version of. */
  was?: BlockCard;
  /** The ids that the library has: a new block takes none of them. */
  taken?: readonly string[];
  /** The library it goes to: then `origin` is given, to be set in the project (`setOrigin`) once it is written. */
  library?: string;
}
export interface Kept { block: LibraryBlock; /** What a person should put right first. Nothing here forbids it. */ missing: string[]; /** What goes with it, and what stays here. */ lines: string[]; origin?: Origin }
/** A path of this PC, or the address of a machine, a page or a person: it says nothing elsewhere, and perhaps too much. */
const PRIVATE: [RegExp, string][] = [
  [/(^|[^a-z0-9])[a-z]:[\\/](?!\/)|(^|[\s"'`(=])\\\\[^\s\\]+\\|(^|[\s"'`(=])\/(users|home|mnt|media|volumes|var|tmp|opt)\/|\bfile:\/\/|(^|[\s"'`(=])~\/|(^|["'`(=])\/\/[\w.-]+\/[\w.$-]+/i, 'a path of this PC or of the network'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b|\blocalhost\b|(?<![\w:])(?=[0-9a-f:]*\d)(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,6}(?::[0-9a-f]{1,4}){1,6}|::1)(?![\w:])/i, 'the address of a machine'],
  [/\bsk-[\w-]{12,}|\b(?:gh[pousr]_|github_pat_|xox[abp]-|AKIA|AIza)[\w-]{12,}|\b[\w-]*(?:key|token|secret|password|passwd|bearer)["'`]?\s*[:=]?\s*["'`]?(?=[\w+/.=-]*\d)(?=[\w+/.=-]*[a-z])[\w+/.=-]{16,}|\b(?:password|passwd|pwd|pw)["'`]?\s*[:=]\s*["'`][^"'`]{3,}["'`]/i, 'a key or a password'],
  [/\b(?:https?|wss?|ftp):\/\/(?!www\.w3\.org\/)[^\s"'`]+/i, 'an address of the web'],
  [/[\w.+-]+@[\w-]+\.[a-z]{2,}/i, 'a mail address'],
  [/(^|[\s"'`(])assets\/[^\s"'`)]+/, 'a file of this project'],
];
const textsIn = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(textsIn) : isObj(v) ? Object.values(v).flatMap(textsIn) : []);
const VAGUE = /^(?:(?:value|input|in|pin|number|list|switch|content|item|[a-z])(?: ?\d+)?|(?:text|colour|picture|point|transform|event|choice) ?\d+)$/i;
/** A path inside `examples/`, without that word. */
export const isExamplePath = (v: unknown): v is string => typeof v === 'string' && v.length <= 120 && v.split('/').length <= 3 && v.split('/').every(s => /^[^\\/:*?"<>|\x00-\x1f]+$/.test(s) && !/^\.|[. ]$/.test(s) && !isDeviceName(s.split('.')[0]!));

/** A part of the project as a block for a library, with all patches in it. Never a film or a picture of the project: those stay, and `lines` says it. */
export function keepBlock(project: Project, partId: string, fields: KeepFields = {}, pins: PinsOf = libraryPins): Kept | No {
  return safely(() => {
    const it = find(project, partId); if (!it) return missingPart(partId);
    if (tooNested(project)) return { reason: 'States stand inside each other too deeply' };
    const name = fields.name ?? it.part.name, more = needs(project, [{ use: it.use, at: [0, 0] }]), missing: string[] = [], lines: string[] = [], left = new Set<string>(), quote = (l: string[]) => l.map(x => `"${x}"`).join(', ');
    const leave = (v: Value | undefined) => { const file = v === undefined ? '' : fileName(v); if (file) left.add(file); };
    const emptied = (path: string, part: Part): Part => ownIn(project, path, part, pins).reduce((x, o) => {
      if (!o.live) leave(o.value); else if (o.value) lines.push(`"${nodeName(project, part.graph.nodes[o.node]!, o.node)}" ${o.live === 'sender' ? 'receives' : 'uses'} the ${o.live} "${String(o.value)}": that name stays here`);
      return putOwn(x, o, undefined);
    }, part);
    const patches: Parts = { blocks: Object.fromEntries(Object.entries(more.blocks).map(([id, p]) => [id, emptied(`block:${id}`, p)])), pucks: Object.fromEntries(Object.entries(more.pucks).map(([id, p]) => [id, emptied(`puck:${id}`, p)])) };
    if (!patches[it.key][it.id]) return missingPart(partId);
    // Each patch is one file, so a puck UI cannot have the id of a block in it.
    const mainId = it.as === 'puck' ? freshId(Object.keys(patches.blocks), it.id) : it.id, { sheet: _s, from: _f, ...bare } = patches[it.key][it.id]!;
    delete patches[it.key][it.id];
    patches[it.key][mainId] = { ...bare, id: mainId, name };
    const old = it.part.sheet, sheet = clean<Sheet>({ about: fields.about ?? old?.about, tags: fields.tags ?? old?.tags, shelf: fields.shelf ?? old?.shelf, needs: fields.needs ?? old?.needs });
    const channels = Object.fromEntries(Object.entries(more.channels).map(([id, c]) => { if (c.kind !== 'content' && c.kind !== 'picture') return [id, c]; leave(c.start); return [id, { ...c, start: null }]; }));
    const word = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^[^A-Za-z]+|-+$/g, '').slice(0, 40).toLowerCase() || 'block', slug = isDeviceName(word) || word in Object.prototype ? `block-${word}` : word;
    const id = fields.was?.id ?? freshId([...(fields.taken ?? [])], slug), version = (fields.was?.version ?? 0) + 1;
    const card: BlockCard = clean({ format: FORMAT, id, name, version, sheet, by: fields.by ?? fields.was?.by, licence: fields.licence ?? fields.was?.licence, main: { as: it.as, id: mainId }, example: fields.example ?? fields.was?.example, channels: Object.keys(channels).length ? channels : undefined });
    const block: LibraryBlock = clean({ card, patches, code: hasCode(patches) }), wrong = jsonBad(block, 'block') ?? shape.card(card, 'card') ?? unsound(block);
    if (wrong) return { reason: `"${name}" cannot be kept: ${wrong}` };

    if (!sheet.about?.trim()) missing.push('A sentence that says what one sees');
    for (const pin of it.part.inputs) {
      if (VAGUE.test(pin.name)) missing.push(`A clear name for the input "${pin.name}"`);
      if (pin.kind !== 'content' && pin.kind !== 'picture') continue;
      const example = get(card.example, pin.name);
      if (example === undefined || example === null || example === '') missing.push(`An example for "${pin.name}"`);
      else if (typeof example === 'string' && !isExamplePath(example)) missing.push(`The example for "${pin.name}" must be a small file in the block itself`);
    }
    const look = (what: string, v: unknown) => { for (const [re, kind] of PRIVATE) for (const t of textsIn(v)) { const m = re.exec(t); if (m) { missing.push(`${what} names ${kind}: "${t.slice(m.index, m.index + 60).trim()}"`); break; } } };
    const like = projectOf(patches);
    for (const { path, graph } of graphs(like)) for (const nid of sorted(graph.nodes)) look(`"${nodeName(like, graph.nodes[nid]!, nid)}" in "${find(patches, path)?.part.name}"`, graph.nodes[nid]);
    for (const p of [...Object.values(patches.blocks), ...Object.values(patches.pucks)]) look(`"${p.name}"`, [p.name, p.inputs, p.outputs, p.sheet]);
    look('What the block says about itself', [card.sheet, card.by, card.licence, card.example]); look('A channel', card.channels);

    const others = Object.values(patches.blocks).filter(p => it.as === 'puck' || p.id !== mainId).map(p => p.name).sort(), named = Object.values(channels).map(c => c.name).sort();
    if (others.length) lines.push(`${others.length === 1 ? 'One patch goes' : `${others.length} patches go`} with it: ${quote(others)}`);
    if (named.length) lines.push(`It uses ${named.length === 1 ? 'the channel' : 'the channels'} ${quote(named)}: a project that takes the block gets ${named.length === 1 ? 'one' : 'them'} of its own`);
    if (left.size) lines.push(`${quote([...left].sort())} ${left.size === 1 ? 'stays' : 'stay'} here: no film or picture of the project goes with it`);
    if (block.code) lines.push('It brings code of its own: who takes it is told so');
    const print = printOf(it.part, project), kept = printOf(patches[it.key][mainId]!, patches), parts = Object.fromEntries(Object.keys(more.blocks).filter(b => it.as === 'puck' || b !== it.id).map(b => [b, b])), links = Object.fromEntries(Object.entries(channels as Record<Id, Channel>).map(([c, x]) => [c, { as: c, start: x.start }]));
    return { block, missing: [...new Set(missing)], lines, ...(fields.library !== undefined && { origin: { library: fields.library, block: id, version, print, ...(kept !== print && { kept }), ...(Object.keys(parts).length && { parts }), ...(Object.keys(links).length && { channels: links }) } }) };
  });
}

// ── what still lacks ────────────────────────────────────────────────
export interface Lack { text: string; graph: GraphPath; node: Id; pin?: string; state?: Id }
const A: Record<Need, string> = { film: 'a film', picture: 'a picture', model: 'a model', puck: 'a puck UI', table: 'a table', light: 'a light', touch: 'a table to touch', sound: 'a sound', camera: 'a camera', microphone: 'a microphone', people: 'people on a floor' };
const THERE: Partial<Record<Need, (use: string) => boolean>> = { puck: u => u.startsWith('puck:'), table: u => u === 'artlux/table@1', touch: u => u === 'artlux/table@1', light: u => u === 'artlux/led-strip@1', people: u => HEARS_SENSOR.has(u) };
/** The things to do of the first page, short, each with the place to go to. In the order of the canvas: from top to bottom. */
export function lacking(project: Project, pins: PinsOf = libraryPins): Lack[] {
  if (tooNested(project)) return [];
  const g = project.root, played = playedNodes(g), out: Lack[] = [], ids = sorted(g.nodes).sort((a, b) => { const x = g.nodes[a]!.at, y = g.nodes[b]!.at; return x[1] - y[1] || x[0] - y[0] || cmp(a, b); }), title = (id: Id) => nodeName(project, g.nodes[id]!, id);
  // What the check has found already is only said shorter.
  for (const p of checkProject(project, pins)) if (p.part === 'root' && p.node !== undefined && p.state !== undefined && p.text.endsWith(UNREACHED)) {
    const s = machines(g.nodes[p.node]!.machine!).map(m => get(m.machine.states, p.state!)).find(x => x && p.text.includes(`the state "${x.name}"`));
    out.push({ text: `${s?.name || p.state}: nothing leads to it`, graph: 'root', node: p.node, state: p.state });
  }
  for (const l of unjoined(project)) out.push({ text: `${title(l.node)}: ${l.text}`, graph: 'root', node: l.node, ...(l.pin !== undefined && { pin: l.pin }) });
  for (const id of ids) {
    const n = g.nodes[id]!, it = /^(block|puck):/.test(n.use) ? find(project, n.use) : undefined;
    if (!it) continue;
    const wants = it.part.sheet?.needs ?? [], files = wants.filter(w => w === 'film' || w === 'picture' || w === 'model' || w === 'sound');
    const empty = it.part.inputs.filter(i => !i.more && (i.kind === 'content' || (i.kind === 'picture' && files.length > 0))).filter(i => { const v = get(n.in, i.name); return !g.wires.some(w => w.to[0] === id && w.to[1] === i.name) && !(v && (!('value' in v) || !!v.value)); });
    if (empty.length) out.push({ text: files.length === 1 && empty.length === 1 ? `${title(id)} needs ${A[files[0]!]}` : `${title(id)} needs something for ${empty.map(i => `"${i.name}"`).join(', ')}`, graph: 'root', node: id, pin: empty[0]!.name });
    for (const w of wants) { const there = THERE[w]; if (there && !(w === 'touch' && wants.includes('table')) && !Object.values(g.nodes).some(x => there(x.use))) out.push({ text: `${title(id)} needs ${A[w]}`, graph: 'root', node: id }); }
    if (it.as === 'block' && !played.has(id) && !leads(g, id, pins)) out.push({ text: `${title(id)}: no state plays it, and nobody sees it`, graph: 'root', node: id });
  }
  return out.map((l, i) => [l, i] as const).sort(([a, i], [b, k]) => ids.indexOf(a.node) - ids.indexOf(b.node) || i - k).map(([l]) => l);
}
/** Does what leaves this node arrive where it is seen, or where it decides something? */
function leads(g: Graph, id: Id, pins: PinsOf): boolean {
  const seen = new Set([id]);
  for (const a of seen) for (const w of g.wires) if (w.from[0] === a && get(g.nodes, w.to[0]) && !seen.has(w.to[0])) {
    const n = g.nodes[w.to[0]]!;
    if (n.machine || /^(block|puck):/.test(n.use) || n.use === 'artlux/preview@1' || (pins(n.use, n.set ?? {}) as { place?: string } | null)?.place === 'root') return true;
    seen.add(w.to[0]);
  }
  return false;
}
