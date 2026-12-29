// Moving nodes around: copy, paste, and "make a block of these". All of it becomes ordinary edits, so it is checked and undone like any other.
import { canSplit, COUNT, freePort, groupPins, INDEX, isFontPin, KEY, libraryPins, PART_FORMAT, REGION_EDGE, REGION_HEAD, REGION_LEAST, REGION_PAD, TABLE_OBJECT, TALKS, wiresInto } from '@artlux/ix-contracts';
import type { Channel, Cond, Edit, GraphNode, Machine, Origin, Output, Part, Pin, PinKind, PinRef, PinsOf, PinSpec, Project, RegionKind, RoomDevice, StateRef, TableThing, Value, Wire } from '@artlux/ix-contracts';
import { allStates, clean, get, graphAt, jsonBad, nodeName, sorted, splitUse, takes } from './core.ts';
import { applyEdits } from './apply.ts';
import { aroundPucks } from './around.ts';
import { valueLoops } from './loops.ts';
import * as shape from './shape.ts';
import { copies } from './copies.ts';
import { pinsOfNode } from './pins.ts';
import { nodeSize } from './place.ts';
import { notInRegion, regionOf } from './region-of.ts';
import { movedRefs, playersOf, withRefs, written } from './state-refs.ts';

/** Plain JSON, so it can go through the clipboard of the PC. */
export interface Clip {
  nodes: Record<string, GraphNode>; wires: Wire[];
  /** The graph they were taken from: a link to a state is understood from there. Absent: the first page. */
  at?: string;
  /** Which project it comes from: whatever the host says. In the same one, a paste uses the same blocks, channels and outputs. In another one a name says nothing: `more` is made there again. */
  from?: string;
  /** All that the nodes point at, and what that points at. Only together with `from`. */
  more?: { blocks: Record<string, Part>; pucks: Record<string, Part>; channels: Record<string, Channel>; outputs: Record<string, Output>; /** Absent in one that was kept before there were any. */ devices?: Record<string, RoomDevice>; objects?: Record<string, TableThing> };
}

/** An Automata takes the blocks its states play: without them it would point at nothing. */
export function copyNodes(project: Project, graphPath: string, nodeIds: string[], from?: string): Clip {
  const graph = graphAt(project, graphPath), ids = new Set<string>();
  for (const id of nodeIds) {
    const node = get(graph?.nodes, id);
    if (!node || node.use === 'in' || node.use === 'out') continue;
    ids.add(id);
    for (const s of node.machine ? allStates(node.machine) : []) if (s.play !== undefined && get(graph!.nodes, s.play)) ids.add(s.play);
  }
  const nodes = Object.fromEntries([...ids].sort().map(id => [id, graph!.nodes[id]!]));
  return clean({
    nodes, ...(graphPath !== 'root' && { at: graphPath }), ...(from !== undefined && { from, more: needs(project, Object.values(nodes)) }),
    wires: (graph?.wires ?? []).filter(w => ids.has(w.from[0]) && ids.has(w.to[0])),
  });
}

/** Every channel, part and output that a node names, and the same node with other names for them. One list of the places, so that none is forgotten in one of the two. */
export interface Names { block: (id: string) => string; puck: (id: string) => string; channel: (id: string) => string; output: (id: string) => string; device?: (id: string) => string; object?: (id: string) => string; /** The other graph that a link to a state names. Not said: it stays, and nobody needs that graph for it. */ graph?: (path: string) => string | null }
export function renamed(n: GraphNode, to: Names): GraphNode {
  const [kind, id] = splitUse(n.use), cond = <T extends Cond | undefined>(c: T): T => (!c ? c : 'all' in c ? { all: c.all.map(l => ({ ...l, channel: to.channel(l.channel) })) } : { any: c.any.map(l => ({ ...l, channel: to.channel(l.channel) })) }) as T;
  const machine = (m: Machine): Machine => ({ ...m,
    states: Object.fromEntries(Object.entries(m.states).map(([k, s]) => [k, { ...s, ...(s.sets && { sets: s.sets.map(x => ({ ...x, channel: to.channel(x.channel) })) }), ...(s.inside && { inside: machine(s.inside) }) }])),
    arrows: m.arrows.map(a => ({ ...a, ...('value' in a.when && { when: { ...a.when, value: cond(a.when.value) } }), ...(a.if && { if: cond(a.if) }) })) });
  const set = n.set && { ...n.set };
  if (to.graph) n = withRefs(n, r => { if (r.graph === undefined) return r; const g = to.graph!(r.graph); return g === null ? null : { ...r, graph: g }; });
  if (typeof set?.Channel === 'string' && set.Channel) set.Channel = to.channel(set.Channel);
  if (typeof set?.Output === 'string' && set.Output) set.Output = to.output(set.Output);
  if (to.device && Object.hasOwn(TALKS, n.use) && typeof set?.Device === 'string' && set.Device) set.Device = to.device(set.Device);
  if (to.object && n.use === TABLE_OBJECT && typeof set?.Object === 'string' && set.Object) set.Object = to.object(set.Object);
  return { ...n, use: kind === 'block' ? `block:${to.block(id)}` : kind === 'puck' ? `puck:${to.puck(id)}` : n.use, ...(set && { set }),
    ...(n.in && { in: Object.fromEntries(Object.entries(n.in).map(([k, v]) => [k, 'channel' in v ? { ...v, channel: to.channel(v.channel) } : v])) }), ...(n.machine && { machine: machine(n.machine) }) };
}
export type More = NonNullable<Clip['more']>;
/** The frames among these nodes, and the frames in them: each copy gets an inside of its own. A frame in a shared block stays with that block. */
function ownFrames(p: Pick<Project, 'blocks'>, nodes: GraphNode[]): Set<string> {
  const own = new Set<string>(), look = [...nodes];
  for (const n of look) { const part = regionOf(p, n.use); if (part && !own.has(part.id)) { own.add(part.id); look.push(...Object.values(part.graph.nodes)); } }
  return own;
}
/** What `nodes` need of the project, down to the last block. A part comes after those that stand in it. */
export function needs(p: Pick<Project, 'blocks' | 'pucks' | 'channels'> & ({ room: Project['room'] } | { outputs: More['outputs']; devices?: More['devices']; objects?: More['objects'] }), nodes: GraphNode[]): More {
  const more: More = { blocks: {}, pucks: {}, channels: {}, outputs: {} }, began = new Set<string>(), outputs = 'room' in p ? p.room.outputs : p.outputs, devices = 'room' in p ? p.room.devices : p.devices, objects = 'room' in p ? p.room.objects : p.objects;
  const part = (key: 'blocks' | 'pucks', id: string) => { const x = get(p[key], id); if (x && !began.has(key + id)) { began.add(key + id); Object.values(x.graph.nodes).forEach(see); more[key][id] = x; } return id; };
  const see = (n: GraphNode): unknown => renamed(n, { block: id => part('blocks', id), puck: id => part('pucks', id), channel: id => { const c = get(p.channels, id); if (c) more.channels[id] = c; return id; }, output: id => { const o = get(outputs, id); if (o) more.outputs[id] = o; return id; }, device: id => { const d = get(devices, id); if (d) (more.devices ??= {})[id] = d; return id; }, object: id => { const o = get(objects, id); if (o) (more.objects ??= {})[id] = o; return id; } });
  nodes.forEach(see);
  return more;
}
/** The files that it plays, such as `assets/sea.mp4`: they are not in it, only their names are. */
export function clipFiles(clip: Clip, pins: PinsOf = libraryPins): string[] {
  const found = new Set<string>(), note = (v: Value | undefined) => { if (typeof v === 'string' && v) found.add(v); };
  for (const n of [...Object.values(clip.nodes), ...[...Object.values(clip.more?.blocks ?? {}), ...Object.values(clip.more?.pucks ?? {})].flatMap(p => Object.values(p.graph.nodes))]) {
    const spec = pins(n.use, n.set ?? {}) as { in: PinSpec[]; set?: PinSpec[] } | null;
    for (const s of spec?.set ?? []) { const v = get(n.set, s.name); if (s.kind === 'content' || (isFontPin(n.use, s.name) && typeof v === 'string' && /^assets\//.test(v))) note(v); }
    for (const [k, v] of Object.entries(n.in ?? {})) if ('value' in v && (spec?.in.find(i => i.name === k)?.kind === 'content' || splitUse(n.use)[0] === 'block') && typeof v.value === 'string' && /^assets\//.test(v.value)) note(v.value);
  }
  for (const c of Object.values(clip.more?.channels ?? {})) if (c.kind === 'content') note(c.start);
  return [...found].sort();
}

/** The same nodes with other names for their files, in the places that `clipFiles` knows. */
export function refiled(clip: Clip, to: ReadonlyMap<string, string>, pins: PinsOf = libraryPins): Clip {
  if (!to.size) return clip;
  const file = (v: Value | undefined) => (typeof v === 'string' ? to.get(v) ?? v : v) as Value, node = (n: GraphNode): GraphNode => {
    const spec = pins(n.use, n.set ?? {}) as { in: PinSpec[]; set?: PinSpec[] } | null, set = { ...n.set }, own = splitUse(n.use)[0] === 'block';
    for (const s of spec?.set ?? []) if (s.name in set && (s.kind === 'content' || isFontPin(n.use, s.name))) set[s.name] = file(set[s.name]);
    return { ...n, ...(n.set && { set }), ...(n.in && { in: Object.fromEntries(Object.entries(n.in).map(([k, v]) => [k, 'value' in v && (own || spec?.in.find(i => i.name === k)?.kind === 'content') ? { value: file(v.value) } : v])) }) };
  };
  const nodes = (l: Record<string, GraphNode>) => Object.fromEntries(Object.entries(l).map(([k, n]) => [k, node(n)])), parts = (l: Record<string, Part>) => Object.fromEntries(Object.entries(l).map(([k, p]) => [k, { ...p, graph: { ...p.graph, nodes: nodes(p.graph.nodes) } }]));
  return { ...clip, nodes: nodes(clip.nodes), ...(clip.more && { more: { ...clip.more, blocks: parts(clip.more.blocks), pucks: parts(clip.more.pucks), channels: Object.fromEntries(Object.entries(clip.more.channels).map(([k, c]) => [k, c.kind === 'content' ? { ...c, start: file(c.start) } : c])) } }) };
}

export function fresh(taken: Set<string>, base: string): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  taken.add(id);
  return id;
}

const repoint = (m: Machine, map: Map<string, string>): Machine => ({
  ...m,
  states: Object.fromEntries(Object.entries(m.states).map(([k, s]) => {
    let next = s.inside ? { ...s, inside: repoint(s.inside, map) } : s;
    if (s.play !== undefined) next = { ...next, play: map.get(s.play) ?? s.play };
    return [k, next];
  })),
});

function withNodes(project: Project, graphPath: string, nodes: Record<string, GraphNode>): Project {
  if (graphPath === 'root') return { ...project, root: { nodes, wires: [] } };
  const [kind, id] = splitUse(graphPath), key = kind === 'puck' ? 'pucks' : 'blocks';
  return { ...project, [key]: { ...project[key], [id]: { ...project[key][id]!, graph: { nodes, wires: [] } } } };
}

/** Ids that differ only by large letters would be one file on Windows. */
export const freshId = (taken: string[], base: string): string => { const l = new Set(taken.map(s => s.toLowerCase())); let id = base; for (let n = 2; l.has(id.toLowerCase()); n++) id = `${base}_${n}`; return id; };
export const freshName = (taken: string[], base: string): string => { let s = base; for (let n = 2; taken.includes(s); n++) s = `${base} ${n}`; return s; };
/** For a block of a library: the id and the name that one part must have, and the channels of this project that take the place of those of the clip. */
export interface Fixed { part?: { key: 'blocks' | 'pucks'; id: string; as: string; name: string }; channels?: Map<string, string>; /** It stays in this project: its links to states elsewhere are still good. */ here?: true }
/** Makes in `project` what the clip needs. In another project all of it is new, whatever has the same name there. */
export function bring(project: Project, clip: Clip, here: string | undefined, places: readonly string[], fixed: Fixed = {}): { edits: Edit[]; project: Project; clip: Clip; /** The new id of each, by the old one. */ map: { blocks: Map<string, string>; pucks: Map<string, string>; channels: Map<string, string>; outputs: Map<string, string> } } {
  // Asked again here, for only what the nodes really need, and in the order in which it can be made.
  const more = needs(clip.more!, Object.values(clip.nodes)), same = here !== undefined && clip.from === here, edits: Edit[] = [];
  const map = { blocks: new Map<string, string>(), pucks: new Map<string, string>(), channels: new Map(fixed.channels), outputs: new Map<string, string>() }, devices = new Map<string, string>(), objects = new Map<string, string>();
  let p = project;
  const frames = ownFrames({ blocks: { ...project.blocks, ...more.blocks } }, Object.values(clip.nodes));
  const to = (key: keyof typeof map) => (id: string) => map[key].get(id) ?? id, names: Names = { block: to('blocks'), puck: to('pucks'), channel: to('channels'), output: to('outputs'), device: id => devices.get(id) ?? id, object: id => objects.get(id) ?? id };
  for (const id of sorted(more.channels)) {
    if ((same && get(p.channels, id)) || map.channels.has(id)) continue;
    const c = more.channels[id]!, next = freshId(Object.keys(p.channels), id), channel = { ...c, name: freshName(Object.values(p.channels).map(x => x.name), c.name) };
    map.channels.set(id, next); edits.push({ do: 'setChannel', id: next, channel }); p = { ...p, channels: { ...p.channels, [next]: channel } };
  }
  const table = sorted(p.room.outputs).find(id => p.room.outputs[id]!.kind === 'table');
  for (const id of sorted(more.outputs)) {
    if (same && get(p.room.outputs, id)) continue;
    const o = more.outputs[id]!;
    // A room has one table. Everything else is new, and goes nowhere yet: no address, no NDI, no file of a calibration.
    if (o.kind === 'table' && table !== undefined) { map.outputs.set(id, table); continue; }
    const next = freshId([...Object.keys(p.room.outputs), ...places], id), name = freshName(Object.values(p.room.outputs).map(x => x.name), o.name), { calibrated: _, ndi: _n, ...plain } = o as Extract<Output, { kind: 'screen' }>;
    const output = { ...plain, name, ...(['strip', 'light'].includes((o as Output).kind) && { host: '' }) } as Output;
    map.outputs.set(id, next); edits.push({ do: 'setOutput', id: next, output }); p = { ...p, room: { ...p.room, outputs: { ...p.room.outputs, [next]: output } } };
  }
  for (const id of sorted(more.devices ?? {})) {
    if (same && get(p.room.devices, id)) continue;
    // One of the same name and kind is meant. Else it is new, without an address: where something is sent is for the person here.
    const d = more.devices![id]!, twin = sorted(p.room.devices ?? {}).find(k => { const x = p.room.devices![k]!; return x.name === d.name && x.kind === d.kind; });
    if (twin !== undefined) { devices.set(id, twin); continue; }
    const next = freshId(Object.keys(p.room.devices ?? {}), id), name = freshName(Object.values(p.room.devices ?? {}).map(x => x.name), d.name), device: RoomDevice = d.kind === 'osc' ? { kind: 'osc', name } : d.way === 'in' ? { ...d, name, port: freePort(p.room.devices, d.port) } : { ...d, name, url: '' };
    devices.set(id, next); edits.push({ do: 'setDevice', id: next, device }); p = { ...p, room: { ...p.room, devices: { ...p.room.devices, [next]: device } } };
  }
  for (const id of sorted(more.objects ?? {})) {
    if (same && get(p.room.objects, id)) continue;
    // One of the same name is the same thing on the table.
    const o = more.objects![id]!, all = p.room.objects ?? {}, twin = sorted(all).find(k => all[k]!.name === o.name);
    if (twin !== undefined) { objects.set(id, twin); continue; }
    const next = freshId(Object.keys(all), id);
    objects.set(id, next); edits.push({ do: 'setObject', id: next, object: o }); p = { ...p, room: { ...p.room, objects: { ...all, [next]: o } } };
  }
  // What came with a part has other ids now, and its origin says the new ones.
  const followed = ({ parts, channels, ...rest }: Origin): Origin => ({ ...rest, ...(parts && { parts: Object.fromEntries(Object.entries(parts).flatMap(([k, v]) => { const is = map.blocks.get(v) ?? (same ? v : undefined); return is === undefined ? [] : [[k, is]]; })) }),
    ...(channels && { channels: Object.fromEntries(Object.entries(channels).flatMap(([k, v]) => { const is = map.channels.get(v.as) ?? (same ? v.as : undefined); return is === undefined ? [] : [[k, { ...v, as: is }]]; })) }) });
  for (const key of ['blocks', 'pucks'] as const) for (const id of Object.keys(more[key])) {
    if (same && get(p[key], id) && !(key === 'blocks' && frames.has(id))) continue;
    const own = fixed.part?.key === key ? fixed.part : undefined, it = own?.id === id ? own : undefined;
    const old = more[key][id]!, next = it ? it.as : freshId([...Object.keys(p[key]), ...(own ? [own.as] : [])], id), from = old.from && followed(old.from), part: Part = { ...old, ...(from && { from }), id: next, name: it ? it.name : freshName(Object.values(p[key]).map(x => x.name), old.name), graph: { ...old.graph, nodes: Object.fromEntries(Object.entries(old.graph.nodes).map(([k, n]) => [k, renamed(n, names)])) } };
    copies.add(part);
    map[key].set(id, next); edits.push({ do: 'addPart', as: key === 'blocks' ? 'block' : 'puck', part }); p = { ...p, [key]: { ...p[key], [next]: part } };
  }
  // The Table of the piece stays as it is: a second one would only cover it.
  const mine = !same && Object.values(project.root.nodes).some(n => n.use === 'artlux/table@1'), nodes: Record<string, GraphNode> = {};
  const pages = pagesOf(project);
  for (const [id, n] of Object.entries(clip.nodes)) {
    if (mine && n.use === 'artlux/table@1') continue;
    const next = renamed(n, names), was = typeof n.set?.Output === 'string' ? get(more.outputs, n.set.Output) : undefined, is = typeof next.set?.Output === 'string' ? get(p.room.outputs, next.set.Output) : undefined;
    // A node that is called as its output stays so.
    nodes[id] = was && is && n.name === was.name ? { ...next, name: is.name } : next;
    if (!same && splitUse(n.use)[0] === 'puck' && n.during === undefined) { const { puck, ...rest } = nodes[id]!, now = freePuck(pages, puck); pages.push(now); nodes[id] = { ...rest, ...(now !== undefined && { puck: now }) }; }
  }
  // Only now every part has its name. A link to a state goes to the same part; to a part that did not come along it is taken away, for a name says nothing here.
  const keep = same || !!fixed.here, graph = (path: string) => { if (path === 'root') return path; const [kind, id] = splitUse(path), next = map[kind === 'puck' ? 'pucks' : 'blocks'].get(id); return next !== undefined ? `${kind}:${next}` : keep ? path : null; }, seen = (n: GraphNode) => withRefs(n, r => { if (r.graph === undefined) return r; const g = graph(r.graph); return g === null ? null : { ...r, graph: g }; });
  const linked = relinked(edits, seen); for (const e of linked) if (e.do === 'addPart') { const key = e.as === 'block' ? 'blocks' : 'pucks'; p = { ...p, [key]: { ...p[key], [e.part.id]: e.part } }; }
  return { edits: linked, project: p, clip: { nodes: Object.fromEntries(Object.entries(nodes).map(([k, n]) => [k, seen(n)])), wires: clip.wires, ...(clip.at !== undefined && { at: clip.at }) }, map };
}
/** The new parts among these edits, with other links to states. */
export const relinked = (edits: Edit[], f: (n: GraphNode) => GraphNode): Edit[] => edits.map(e => {
  if (e.do !== 'addPart' || !Object.values(e.part.graph.nodes).some(n => f(n) !== n)) return e;
  const part = { ...e.part, graph: { ...e.part.graph, nodes: Object.fromEntries(Object.entries(e.part.graph.nodes).map(([k, n]) => [k, f(n)])) } }; if (copies.has(e.part)) copies.add(part);
  return { ...e, part };
});
/** A puck has one page. The one that comes in takes a puck that has none of its own yet: puck 2, then puck 1, then the third to choose from. */
const freePuck = (taken: GraphNode['puck'][], wish: GraphNode['puck']): GraphNode['puck'] => ([wish, 2, 1, 3, undefined] as const).find(p => !taken.includes(p)) ?? wish;
const pagesOf = (p: Project) => Object.values(p.root.nodes).filter(n => splitUse(n.use)[0] === 'puck' && n.during === undefined).map(n => n.puck);
/** Nodes that only stand in a puck UI, pasted on the first page: they get a puck UI around them. */
function inPuck(project: Project, clip: Clip, offset: [number, number], pins: PinsOf): Edit[] {
  const id = freshId(Object.keys(project.pucks), 'ui'), name = freshName(Object.values(project.pucks).map(x => x.name), 'PuckUI'), at = Object.values(clip.nodes).map(n => n.at), left = Math.min(...at.map(a => a[0])), top = Math.min(...at.map(a => a[1]));
  const part: Part = { format: 1, id, name, inputs: [], outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }], graph: { nodes: { in: { use: 'in', at: [left - 216, top] }, out: { use: 'out', at: [Math.max(...at.map(a => a[0])) + 264, top] } }, wires: [] } };
  const edits: Edit[] = [{ do: 'addPart', as: 'puck', part }], made: Project = { ...project, pucks: { ...project.pucks, [id]: part } }, inside = pasteNodes(made, `puck:${id}`, clip, [0, 0], pins, { made: true });
  if (!Array.isArray(inside)) throw new Error(inside.reason);
  const page = inside.find(e => e.do === 'addNode' && e.node.use === 'artlux/puck-page@1');
  edits.push(...inside, ...(page?.do === 'addNode' ? [{ do: 'connect', graph: `puck:${id}`, from: [page.id, 'Puck UI'], to: ['out', 'Puck UI'] } as Edit] : []));
  const puck = freePuck(pagesOf(project), undefined);
  edits.push({ do: 'addNode', graph: 'root', id: fresh(new Set(Object.keys(project.root.nodes)), 'puck'), node: { use: `puck:${id}`, at: [left + offset[0], top + offset[1]], ...(puck !== undefined && { puck }) } });
  return edits;
}

/** A clip may come from anywhere (the clipboard of the PC): its shape is checked here, the rest when the edits are applied. */
export function pasteNodes(project: Project, graphPath: string, clip: Clip, offset: [number, number] = [24, 24], pins: PinsOf = libraryPins, /** `from`: this project, as `copyNodes` was told. `places`: ids that no new output may have. */ here: { from?: string; places?: readonly string[]; /** The frames of this clip are its own already. */ made?: true; /** It comes from another project: a state that does not come along is not here. */ foreign?: boolean; /** Is filled: the new id of each node, by the old one. */ ids?: Map<string, string> } = {}): Edit[] | { reason: string } {
  try {
    const { from: _f, more: _m, at: _a, ...bare } = clip ?? {}, wrong = jsonBad(clip, 'clip') ?? shape.graph(bare, 'clip');
    if (wrong) return { reason: `This cannot be pasted: ${wrong}` };
    const graph = graphAt(project, graphPath);
    if (!graph) return { reason: `There is no graph "${graphPath}"` };
    // In the same project blocks are shared, frames are not.
    if (!clip.more && !here.made && ownFrames(project, Object.values(clip.nodes)).size) return pasteNodes(project, graphPath, { ...clip, from: 'here', more: needs(project, Object.values(clip.nodes)) }, offset, pins, { ...here, from: 'here' });
    if (clip.more) {
      const place = (n: GraphNode) => (pins(n.use, n.set ?? {}) as { place?: string } | null)?.place, around = aroundPucks(project).has(graphPath), all = Object.values(clip.nodes);
      if (clip.from !== here.from || here.from === undefined) {
        if (graphPath !== 'root' && all.some(n => place(n) === 'root' || splitUse(n.use)[0] === 'puck')) return { reason: 'These nodes stand on the first page of the project: go back to it, then paste' };
        if (graphPath !== 'root' && !around && all.some(n => place(n) === 'puck')) return { reason: 'These nodes stand in a puck UI: enter one, then paste' };
      }
      const wraps = graphPath === 'root' && clip.from !== here.from && all.some(n => place(n) === 'puck'), made = bring(project, clip, here.from, here.places ?? []);
      if (!Object.keys(made.clip.nodes).length) return { reason: 'This project has its Table already' };
      const foreign = clip.from !== here.from || here.from === undefined, ids = new Map<string, string>(), nodes = wraps ? inPuck(made.project, made.clip, offset, pins) : pasteNodes(made.project, graphPath, made.clip, offset, pins, { made: true, foreign, ids });
      if (!Array.isArray(nodes)) return nodes;
      // A button in a puck UI that waits for a state of the first page: it came along, or it is not here.
      const root = foreign ? relinked(made.edits, n => withRefs(n, r => (r.graph !== 'root' ? r : (clip.at ?? 'root') === 'root' && ids.has(r.node) ? { ...r, graph: graphPath, node: ids.get(r.node)! } : null))) : made.edits;
      return [...root, ...nodes];
    }
    const taken = new Set(Object.keys(graph.nodes)), map = new Map<string, string>();
    const ids = sorted(clip.nodes).filter(id => clip.nodes[id]!.use !== 'in' && clip.nodes[id]!.use !== 'out');
    for (const id of ids) { map.set(id, fresh(taken, id)); here.ids?.set(id, map.get(id)!); }
    const from = clip.at ?? 'root', link = (r: StateRef): StateRef | null => { const home = r.graph ?? from; return home === from && map.has(r.node) ? written({ ...r, node: map.get(r.node)! }, graphPath, graphPath) : here.foreign && home === from ? null : written(r, home, graphPath); };
    const nodes: Record<string, GraphNode> = {};
    for (const id of ids) {
      const { during, ...n } = withRefs(clip.nodes[id]!, link), scene = during === undefined ? undefined : map.get(during) ?? (get(graph.nodes, during) && !clip.more ? during : undefined);
      nodes[map.get(id)!] = { ...n, ...(scene !== undefined && { during: scene }), at: [n.at[0] + offset[0], n.at[1] + offset[1]], ...(n.machine ? { machine: repoint(n.machine, map) } : {}) };
    }
    // An Automata after the blocks it plays: a state may only play a node that is already there.
    const added = Object.keys(nodes).sort((a, b) => Number(!!nodes[a]!.machine) - Number(!!nodes[b]!.machine));
    for (const id of added) copies.add(nodes[id]!);
    const edits: Edit[] = added.map(id => ({ do: 'addNode', graph: graphPath, id, node: nodes[id]! }));
    // Only wires that would be accepted: one broken wire in the original must not refuse the whole paste.
    const pasted = withNodes(project, graphPath, { ...graph.nodes, ...nodes }), done = new Set<string>();
    const played = new Set(Object.values(nodes).flatMap(n => (n.machine ? allStates(n.machine) : []).map(s => s.play)));
    for (const w of clip.wires) {
      const from = map.get(w.from[0]), to = map.get(w.to[0]);
      if (!from || !to || played.has(from)) continue;
      const out = pinsOfNode(pasted, graphPath, from, pins)?.out.find(p => p.name === w.from[1]);
      const into = pinsOfNode(pasted, graphPath, to, pins)?.in.find(p => p.name === w.to[1]);
      const key = JSON.stringify(into?.kind === 'event' || into?.many ? [from, w.from[1], to, w.to[1]] : [to, w.to[1]]);
      if (!out || !into || !takes(into, out.kind) || done.has(key)) continue;
      done.add(key);
      edits.push({ do: 'connect', graph: graphPath, from: [from, w.from[1]], to: [to, w.to[1]] });
    }
    return edits;
  } catch (e) {
    return { reason: `This cannot be pasted (${(e as Error).message})` };
  }
}

/**
 * The chosen nodes become a new block, and one node of it takes their place. A wire across the border becomes a pin
 * of the kind of its source, so every conversion stays what it was.
 */
export function extractBlock(project: Project, graphPath: string, nodeIds: string[], newId: string, name: string, pins: PinsOf = libraryPins, /** As a frame that runs many times. `lost` is filled with the wires out of it that no longer fit. */ frame?: { kind: RegionKind; lost: string[] }): Edit[] | { reason: string } {
  const graph = graphAt(project, graphPath);
  if (!graph) return { reason: `There is no graph "${graphPath}"` };
  const ids = [...new Set(nodeIds)].sort(), chosen = new Set(ids);
  if (!ids.length) return { reason: 'Nothing is chosen' };
  const lib = (node: GraphNode) => pins(node.use, node.set ?? {}) as { place?: string } | null;
  const title = (id: string) => nodeName(project, graph.nodes[id]!, id);
  for (const id of ids) {
    const node = get(graph.nodes, id);
    if (!node) return { reason: `There is no node "${id}"` };
    const place = lib(node)?.place;
    if (node.use === 'in' || node.use === 'out' || place === 'root' || (place === 'puck' && !aroundPucks(project).has(graphPath)) || splitUse(node.use)[0] === 'puck') return { reason: `"${title(id)}" cannot go inside a block` };
    const why = frame && notInRegion(project, node, title(id), { region: { kind: frame.kind, size: REGION_LEAST } }, pins);
    if (why) return { reason: why };
    const lost = (node.machine ? allStates(node.machine) : []).find(s => s.play !== undefined && !chosen.has(s.play));
    if (lost) return { reason: `Choose also the block that the state "${lost.name}" plays` };
  }
  for (const id of sorted(graph.nodes)) {
    const machine = chosen.has(id) ? undefined : graph.nodes[id]!.machine;
    const s = machine && allStates(machine).find(x => x.play !== undefined && chosen.has(x.play));
    if (s) return { reason: `The state "${s.name}" of "${title(id)}" plays one of these; choose its Automata too` };
  }

  const inputs: Pin[] = [], outputs: Pin[] = [], wires: Wire[] = [], outside: { from: PinRef; to: PinRef }[] = [];
  const taken = new Set(ids), inId = fresh(taken, 'in'), outId = fresh(taken, 'out'), blockId = fresh(new Set(Object.keys(graph.nodes)), newId);
  const byInput = new Map<string, string>(), byOutput = new Map<string, string>();
  const pinFor = (list: Pin[], seen: Map<string, string>, source: PinRef, wanted: string, kind: PinKind, split = false): string => {
    const key = JSON.stringify(split ? [source, kind] : source);
    let pin = seen.get(key);
    if (pin === undefined) {
      const free = (s: string) => !list.some(p => p.name === s) && s !== 'start' && s !== 'State' && (s !== 'finished' || (list === outputs && kind === 'event' && !frame)) && !(frame && (s === INDEX || s === COUNT || s === KEY));
      pin = wanted;
      for (let n = 2; !free(pin); n++) pin = `${wanted} ${n}`;
      seen.set(key, pin);
      list.push({ name: pin, kind, ...(split && { edge: 'split' as const }) });
    }
    return pin;
  };
  for (const w of graph.wires) {
    const a = chosen.has(w.from[0]), b = chosen.has(w.to[0]);
    if (!a && !b) continue;
    if (a && b) { wires.push(w); continue; }
    const kind = pinsOfNode(project, graphPath, w.from[0], pins)?.out.find(p => p.name === w.from[1])?.kind;
    if (!kind) continue; // a broken wire goes away with its node
    if (b) {
      const into = frame && kind === 'list' ? pinsOfNode(project, graphPath, w.to[0], pins)?.in.find(p => p.name === w.to[1]) : undefined, split = !!into && into.kind !== 'list' && !into.many && canSplit(into.kind);
      const pin = pinFor(inputs, byInput, w.from, w.to[1], split ? into.kind : kind, split);
      wires.push({ from: [inId, pin], to: w.to });
      outside.push({ from: w.from, to: [blockId, pin] });
    } else {
      const pin = pinFor(outputs, byOutput, w.from, w.from[1], kind);
      if (!wires.some(x => x.to[0] === outId && x.to[1] === pin)) wires.push({ from: w.from, to: [outId, pin] });
      outside.push({ from: [blockId, pin], to: w.to });
    }
  }
  // As the sources stood on the canvas: the outputs of one node arrive in this order at an input that takes many (the lights of a strip), so making a block mixes nothing up.
  const sources = byOutput, all = wiresInto({ nodes: graph.nodes, wires: [...sources.keys()].map(s => ({ from: JSON.parse(s) as PinRef, to: ['', ''] as PinRef })) }, ['', ''], id => pinsOfNode(project, graphPath, id, pins)?.out.map(p => p.name) ?? []).map(s => sources.get(JSON.stringify(s))!);
  outputs.sort((a, b) => all.indexOf(a.name) - all.indexOf(b.name));
  const xs = ids.map(id => graph.nodes[id]!.at[0]), ys = ids.map(id => graph.nodes[id]!.at[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), mid = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
  // Many wires from one node come in, or go out, as one group with its name.
  const grouped = (list: Pin[], seen: Map<string, string>): Pin[] => {
    const from = new Map([...seen].map(([k, pin]) => [pin, JSON.parse(k) as PinRef]));
    return groupPins(list, p => { const [node, pin] = from.get(p.name)!, use = graph.nodes[node]!.use, group = pinsOfNode(project, graphPath, node, pins)?.out.find(x => x.name === pin)?.group; return use === 'in' && group === undefined ? null : { node, name: title(node), group }; });
  };
  const part: Part = {
    format: frame ? PART_FORMAT : 1, id: newId, name, inputs: frame ? inputs : grouped(inputs, byInput), outputs: frame ? outputs : grouped(outputs, byOutput), ...(frame && { region: { kind: frame.kind, size: REGION_LEAST } }),
    graph: {
      nodes: frame ? { [inId]: { use: 'in', at: [-216, 0] }, ...Object.fromEntries(ids.map(id => { const n = graph.nodes[id]!; return [id, { ...n, at: [n.at[0] - left + REGION_PAD, n.at[1] - top + REGION_PAD] as [number, number] }]; })), [outId]: { use: 'out', at: [right - left + 216 + REGION_PAD, 0] } } : { [inId]: { use: 'in', at: [left - 216, top] }, ...Object.fromEntries(ids.map(id => [id, graph.nodes[id]!])), /* Behind all of them: an Automata and a frame are wider than a node. */ [outId]: { use: 'out', at: [Math.max(...ids.map((id, i) => xs[i]! + nodeSize(project, graphPath, graph, id).w)) + 48, top] } },
      wires,
    },
  };
  if (frame) { const own = { ...project, blocks: { ...project.blocks, [newId]: part } }; for (const id of ids) { const s = nodeSize(own, `block:${newId}`, part.graph, id), at = part.graph.nodes[id]!.at; part.region!.size = [Math.max(part.region!.size[0], at[0] + s.w + REGION_PAD), Math.max(part.region!.size[1], at[1] + s.h + REGION_PAD)]; } }
  copies.add(part);
  const once = [...new Map(outside.map(w => [JSON.stringify(w), w])).values()];
  const edits: Edit[] = [
    { do: 'addPart', as: 'block', part },
    // Automata first: a block that a state still plays cannot be removed.
    ...[...ids].sort((a, b) => Number(!graph.nodes[a]!.machine) - Number(!graph.nodes[b]!.machine)).map((id): Edit => ({ do: 'removeNode', graph: graphPath, id })),
    { do: 'addNode', graph: graphPath, id: blockId, node: { use: `block:${newId}`, at: frame ? [left - REGION_PAD - REGION_EDGE, top - REGION_PAD - REGION_HEAD] : [mid(xs), mid(ys)] } },
    ...once.filter(w => { if (!frame || w.from[0] !== blockId) return true; const to = pinsOfNode(project, graphPath, w.to[0], pins)?.in.find(p => p.name === w.to[1]), kind = outputs.find(p => p.name === w.from[1])!.kind, good = kind === 'event' || !to || takes(to, 'list'); if (!good) frame.lost.push(`"${w.from[1]}" to "${title(w.to[0])}"`); return good; }).map((w): Edit => ({ do: 'connect', graph: graphPath, from: w.from, to: w.to })),
  ];
  let tried = applyEdits(project, edits, pins);
  if (!tried.ok) return { reason: tried.reason };
  // What came and went with one of them does so still: with its state, which is in the block now, or with the block when no state played it.
  const within = `block:${newId}`, follow = [...movedRefs(tried.project, graphPath, within, new Map(ids.map(id => [id, id]))),
    ...sorted(graph.nodes).flatMap((id): Edit[] => { const n = graph.nodes[id]!; if (n.during === undefined || !chosen.has(n.during)) return []; const by = playersOf(part.graph.nodes, n.during); return by.length ? [{ do: 'setPuck', graph: graphPath, id, puck: n.puck ?? null, states: by.map(r => ({ ...r, graph: within })) }] : frame ? [] : [{ do: 'setPuck', graph: graphPath, id, puck: n.puck ?? null, during: blockId }]; })];
  if (follow.length) { edits.push(...follow); tried = applyEdits(project, edits, pins); if (!tried.ok) return { reason: tried.reason }; }
  // A block counts as one node, so grouping can close a loop that was not there (or take the FrameDelay out of its way).
  const looping = (p: Project, path: string) => new Set(valueLoops(p, path, pins).flat());
  const was = looping(project, graphPath);
  const outer = [...looping(tried.project, graphPath)].filter(id => (id === blockId ? !ids.some(i => was.has(i)) : !was.has(id)));
  const inner = [...looping(tried.project, `block:${newId}`)].filter(id => !was.has(id));
  if (outer.length || inner.length) {
    const named = [...new Set([...outer.filter(id => id !== blockId), ...inner])];
    return { reason: `As a block, these would feed each other in a loop: ${(named.length ? named : ids).map(id => (get(graph.nodes, id) ? `"${title(id)}"` : `"${id}"`)).join(', ')}` };
  }
  return edits;
}
