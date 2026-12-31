// Every change to a document. All or nothing; the input is never touched; what is not changed stays the same object.
import type { ApplyEdits, ChannelSet, Arrow, Channel, Cond, Edit, Graph, GraphNode, Machine, MachinePath, Part, PinKind, PinRef, Pins, PinsOf, Project, State, StateRef, Value, Wire } from '@artlux/ix-contracts';
import { aKind, allStates, channelFits, clean, fadeBad, fits, get, graphAt, graphs, hint, holds, isId, jsonBad, machines, MAX_STATES, nodeName, playedNodes, same, show, sorted, splitUse, takes, wayOut, words } from './core.ts';
import { badArea, badDevice, badPieceName, badThing, MOST_OBJECTS, CHANNEL_NODE, DEVICE_KINDS, hasItems, inputOf, itemsOf, layerPins, LIBRARY, MAX_CODE, PER_ITEM, PUCKS, readTracks, REGION_NAMES, regionBad, renamedItems, restPins, SCREEN, TABLE_OBJECT, TALKS, THREE_CODE, TIMELINE, WRITES } from '@artlux/ix-contracts';
import { pinsOfNode } from './pins.ts';
import { stateAt, stateKey, statesFor } from './state-refs.ts';
import { frameAround, frameNodes, hasRegions, notInRegion, regionOf } from './region-of.ts';
import * as shape from './shape.ts';
import { copies } from './copies.ts';
import { pairScreens, putMapping } from './saved.ts';

class Refused extends Error {}
function no(reason: string): never { throw new Refused(reason); }

function check(value: unknown, is: shape.Shape, what: string, strict?: shape.Strict) {
  const e = jsonBad(value, what) ?? is(value, what, strict);
  if (e) no(e);
}
/** A private, checked copy of something the caller hands in. A field it does not know is refused; those of `old` may come back. */
function take<T>(value: T, is: shape.Shape, what: string, old?: unknown): T {
  const v = clean(value);
  check(v, is, what, { old });
  return v;
}

/** The fields of each edit, so that a typing mistake is never silently left out. */
const FIELDS: Record<Edit['do'], string[]> = {
  addNode: ['graph', 'id', 'node'], removeNode: ['graph', 'id'], moveNode: ['graph', 'id', 'at'], renameNode: ['graph', 'id', 'name'], setPuck: ['graph', 'id', 'puck', 'during', 'states'],
  setSetting: ['graph', 'id', 'name', 'value'], setInput: ['graph', 'id', 'name', 'input'], connect: ['graph', 'from', 'to'], disconnect: ['graph', 'from', 'to'],
  addState: ['machine', 'id', 'state'], changeState: ['machine', 'id', 'change'], removeState: ['machine', 'id'], setFirst: ['machine', 'id'],
  addArrow: ['machine', 'arrow', 'before'], changeArrow: ['machine', 'id', 'change'], moveArrow: ['machine', 'id', 'before'], removeArrow: ['machine', 'id'],
  addPart: ['as', 'part'], removePart: ['as', 'id'], renamePart: ['as', 'id', 'name'], setPins: ['as', 'id', 'inputs', 'outputs'], renamePin: ['as', 'id', 'side', 'from', 'to'], setSheet: ['as', 'id', 'sheet'], setOrigin: ['as', 'id', 'from'], setRegion: ['id', 'change'],
  renameWord: ['graph', 'node', 'from', 'to'], setChannel: ['id', 'channel'], removeChannel: ['id'], setOutput: ['id', 'output'], removeOutput: ['id'], setDevice: ['id', 'device'], removeDevice: ['id'], setObject: ['id', 'object'], removeObject: ['id'], setArea: ['id', 'area'], removeArea: ['id'], renamePiece: ['output', 'from', 'to'],
  setMapping: ['id', 'mapping'], removeMapping: ['id'], useMapping: ['id', 'on'], renameProject: ['name'],
};
const onlyFields = (v: unknown, known: string[]) => {
  const typo = Object.keys((v ?? {}) as object).find(k => !known.includes(k));
  if (typo !== undefined) no(`${typo}${hint(typo, known)}`);
};
function wellNamed(e: Edit) {
  const fields = get(FIELDS as Record<string, string[]>, String(e.do)) ?? no(`There is no edit ${show(e.do)}`);
  onlyFields(e, ['do', ...fields]);
  if ('machine' in e) onlyFields(e.machine, ['graph', 'node', 'inside']);
  if (e.do === 'changeState') onlyFields(e.change, ['name', 'at', 'end', 'play', 'inside', 'sets']);
  if (e.do === 'setRegion') onlyFields(e.change, ['kind', 'size']);
  if (e.do === 'changeArrow') onlyFields(e.change, ['from', 'to', 'when', 'if', 'fade']);
}
const newId = (id: unknown, rec: object, what: string): string => {
  if (!isId(id)) no(`${show(id)} cannot be an id`);
  if (Object.hasOwn(rec, id)) no(`There is already ${what} "${id}"`);
  return id;
};
const without = <T>(rec: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(rec).filter(([k]) => k !== key));
/** Sets the key, or removes it for null: an `undefined` would not survive a save. */
function put<T extends object>(o: T, key: string, value: unknown): T {
  return (value === null ? without(o as Record<string, unknown>, key) : { ...o, [key]: value }) as T;
}
const list = (items: string[]) => (items.length > 5 ? `${items.slice(0, 5).join(', ')} and ${items.length - 5} more` : items.join(', '));

// ── where things are ────────────────────────────────────────────────
const graphLabel = (p: Project, path: string): string => {
  const [kind, id] = splitUse(path);
  return path === 'root' ? 'the project' : `${kind === 'puck' ? 'the puck UI' : 'the block'} "${get(kind === 'puck' ? p.pucks : p.blocks, id)?.name ?? id}"`;
};
const graphOf = (p: Project, path: string): Graph => graphAt(p, path) ?? no(`There is no graph "${path}"`);
function withGraph(p: Project, path: string, g: Graph): Project {
  if (path === 'root') return { ...p, root: g };
  const [kind, id] = splitUse(path), key = kind === 'puck' ? 'pucks' : 'blocks';
  return { ...p, [key]: { ...p[key], [id]: { ...p[key][id]!, graph: g } } };
}
const nodeOf = (p: Project, path: string, id: string): GraphNode => get(graphOf(p, path).nodes, id) ?? no(`There is no node "${id}" in ${graphLabel(p, path)}`);
const withNode = (p: Project, path: string, id: string, node: GraphNode): Project => {
  const g = graphOf(p, path);
  return withGraph(p, path, { ...g, nodes: { ...g.nodes, [id]: node } });
};
const label = (p: Project, path: string, id: string): string => nodeName(p, nodeOf(p, path, id), id);
/** The inputs of an Automata are the words of its arrows: a name to suggest would be beside the point. */
const noInput = (p: Project, path: string, id: string, pin: string, known: { name: string }[]): never => no(`"${label(p, path, id)}" has no input "${pin}"`
  + (nodeOf(p, path, id).use === 'automata' ? ': add an arrow with that word first' : hint(pin, known.map(s => s.name))));

function machineAt(p: Project, at: MachinePath): Machine {
  let m = nodeOf(p, at.graph, at.node).machine ?? no(`"${at.node}" is not an Automata`);
  for (const s of at.inside ?? []) m = get(m.states, s)?.inside ?? no(`There is no state "${s}" with states inside`);
  return m;
}
function withMachine(p: Project, at: MachinePath, next: Machine): Project {
  const node = nodeOf(p, at.graph, at.node);
  const down = (m: Machine, chain: string[]): Machine => {
    const [head, ...rest] = chain;
    if (head === undefined) return next;
    const s = m.states[head]!;
    return { ...m, states: { ...m.states, [head]: { ...s, inside: down(s.inside!, rest) } } };
  };
  return withNode(p, at.graph, at.node, { ...node, machine: down(node.machine!, at.inside ?? []) });
}

// ── pointers inside new things: what an edit adds must lead somewhere, and be of the right kind ─
const channelOf = (p: Project, id: string): Channel => get(p.channels, id) ?? no(`There is no channel "${id}"`);
function knowCond(p: Project, c: Cond | undefined) {
  if (c) for (const l of 'all' in c ? c.all : c.any) {
    const channel = channelOf(p, l.channel);
    if (l.op === 'above' || l.op === 'below') { if (channel.kind !== 'number' || typeof l.value !== 'number') no(`"${l.op}" only works with numbers ("${channel.name}")`); }
    else if (!channelFits(channel, l.value)) no(`"${channel.name}" is a ${channel.kind}: it can never be ${show(l.value)}`);
  }
}
function knowStates(p: Project, path: string, refs: StateRef[]) {
  for (const r of refs) if (!stateAt(p, r, path)) no(`There is no state "${[r.node, ...(r.inside ?? []), r.state].join('/')}" in ${r.graph === undefined || r.graph === path ? 'this graph' : graphAt(p, r.graph) ? graphLabel(p, r.graph) : `"${r.graph}", which is not there`}. ${(l => (l.length ? `There are: ${l.slice(0, 12).map(s => stateKey(s, path)).join(', ')}${l.length > 12 ? ` and ${l.length - 12} more` : ''}` : 'There is no Automata with states yet'))(statesFor(p, path))}`);
}
function knowSet(p: Project, set: ChannelSet) {
  const c = channelOf(p, set.channel);
  if ('add' in set) { if (c.kind !== 'number') no(`Nothing can be added to "${c.name}", it is not a number`); }
  else if (!channelFits(c, set.to)) no(`"${c.name}" is a ${c.kind}: it cannot be set to ${show(set.to)}`);
}
/** `changed`: a broken pointer in a hand-edited file must not refuse a change of something else. */
function knowArrow(p: Project, m: Machine, a: Arrow, changed: object = a) {
  const is = (k: string) => Object.hasOwn(changed, k);
  // Names the word that is wrong: `from` and `to` look alike, and a typing mistake is seen only when it is shown.
  for (const end of ['from', 'to'] as const) if (is(end) && !get(m.states, a[end])) no(`An arrow must go from a state to a state of the same level: there is no state "${a[end]}" here ("${end}")`);
  if (is('when')) {
    if ('word' in a.when && (a.when.word === 'finished' || a.when.word === 'State')) no(`"${a.when.word}" is a reserved name`);
    if ('after' in a.when && !(a.when.after > 0)) no('The time of an arrow must be more than 0');
    if ('value' in a.when) knowCond(p, a.when.value);
  }
  if (is('if')) knowCond(p, a.if);
  if (is('fade') && fadeBad(a.fade)) no('The fade of an arrow must be from 0 to 60 s');
}
function knowPlay(p: Project, g: Graph, s: State) {
  if (s.play !== undefined && splitUse(get(g.nodes, s.play)?.use ?? '')[0] !== 'block') no(`The state "${s.name}" can only play a block that stands in the same graph, and "${s.play}" is ${get(g.nodes, s.play) ? 'not a block' : 'not there'}`);
  const frame = s.play !== undefined && regionOf(p, g.nodes[s.play]!.use);
  if (frame) no(`The state "${s.name}" cannot play ${REGION_NAMES[frame.region!.kind]}. Make a block around it, and play that`);
}
function knowState(p: Project, g: Graph, s: State, level: number) {
  knowPlay(p, g, s);
  for (const set of s.sets ?? []) knowSet(p, set);
  if (s.inside) knowMachine(p, g, s.inside, level + 1);
}
/** `level`: how many states are around this machine. */
function knowMachine(p: Project, g: Graph, m: Machine, level: number) {
  if (level > MAX_STATES) no(`States cannot stand inside each other on more than ${MAX_STATES} levels`);
  if (sorted(m.states).length && !get(m.states, m.first)) no('The first state is not there');
  for (const id of sorted(m.states)) knowState(p, g, m.states[id]!, level);
  const ids = new Set<string>();
  for (const a of m.arrows) { knowArrow(p, m, a); if (ids.has(a.id)) no(`Two arrows have the id "${a.id}"`); ids.add(a.id); }
}

/** Does the part behind `use` contain the graph `path`, or is it that graph? No recursion: the chain may be long. */
function contains(p: Project, use: string, path: string): boolean {
  const seen = new Set([use]);
  // A Set also visits what is added while it is walked.
  for (const at of seen) {
    if (at === path) return true;
    for (const n of Object.values(graphAt(p, at)?.nodes ?? {})) if (/^(block|puck):/.test(n.use)) seen.add(n.use);
  }
  return false;
}
function knowSetting(p: Project, use: string, name: string, value: unknown) {
  if (value === '') return;
  if (name === 'Channel' && (Object.hasOwn(WRITES, use) || hasItems(use) || use === CHANNEL_NODE)) channelOf(p, value as string);
  if (name === 'Output' && get(LIBRARY, use)?.place === 'root' && !get(p.room.outputs, value as string)) no(`The room has no output ${show(value)}`);
  if (name === 'Device' && Object.hasOwn(TALKS, use) && !get(p.room.devices, value as string)) no(`The room has no device ${show(value)}. The author adds one on the page Outputs`);
  if (name === 'Object' && use === TABLE_OBJECT && !get(p.room.objects, value as string)) no(`The room has no object ${show(value)}. Add one on the page Table, or with setObject`);
  // Broken tracks, and broken pins, are none: written, they would take every wire off the node.
  if (name === 'Code' && typeof value === 'string' && value.length > MAX_CODE) no(`This code has ${value.length} letters, ${MAX_CODE} at most. Put long data into a file of the project`);
  if (name === 'Tracks' && use === TIMELINE) { const { wrong } = readTracks(value); if (wrong) no(wrong); }
  if (name === 'Pins' && (use === THREE_CODE || use === 'artlux/layer@1')) { const { wrong } = layerPins(value); if (wrong) no(wrong); }
}
/** `copy`: the node is not typed but taken from a project, so what nobody knows any more comes along. */
function knowNode(p: Project, path: string, id: string, pins: PinsOf, copy = false) {
  const g = graphOf(p, path), node = g.nodes[id]!;
  const [kind, part] = splitUse(node.use);
  if (kind === 'block' || kind === 'puck') {
    if (!get(kind === 'block' ? p.blocks : p.pucks, part)) no(`There is no ${kind} "${part}"`);
    if (contains(p, node.use, path)) no(`A ${kind === 'puck' ? 'puck UI' : 'block'} cannot stand inside itself`);
    if (kind === 'puck' && path !== 'root') no(`A puck UI cannot stand inside ${splitUse(path)[0] === 'puck' ? 'a puck UI' : 'a block'}`);
  } else if (node.use === 'in' || node.use === 'out') {
    if (path === 'root') no('In and Out stand only inside a block or a puck UI');
    if (Object.values(g.nodes).filter(n => n.use === node.use).length > 1) no(`There is already a node ${node.use === 'in' ? 'In' : 'Out'}`);
  } else if (node.use === 'automata') { if (!node.machine) no('An Automata needs its states'); }
  else if (!pins(node.use, node.set ?? {})) no(`There is no node "${node.use}"`);
  const name = label(p, path, id), frame = path === 'root' ? undefined : frameAround(p, path), why = frame && notInRegion(p, node, name, frame, pins);
  if (why) no(why);
  if (path !== 'root' && get(LIBRARY, node.use)?.place === 'root') no(`"${name}" belongs to the room: it stands in the Experience, not inside a block or a puck UI`);
  if (node.machine) knowMachine(p, g, node.machine, 0);
  const spec = pinsOfNode(p, path, id, pins), settings = spec?.set ?? [], inputs = spec?.in ?? [];
  for (const [key, value] of Object.entries(node.set ?? {})) {
    if (copy && ![...settings, ...restPins(node.use, node.set!)].some(x => x.name === key)) continue;
    const s = settings.find(x => x.name === key) ?? restPins(node.use, node.set!).find(x => x.name === key) ?? no(`"${name}" has no setting "${key}"${hint(key, settings.map(x => x.name))}`);
    if (!fits(value, s.kind)) no(`The setting "${key}" of "${name}" needs a ${s.kind}`);
    // A copy comes along as it is, and the check says what is wrong.
    if (!(copy && (key === 'Tracks' || key === 'Pins' || key === 'Code'))) knowSetting(p, node.use, key, value);
  }
  for (const [key, value] of Object.entries(node.in ?? {})) {
    if (copy && !inputs.some(x => x.name === key)) continue;
    const s = inputs.find(x => x.name === key) ?? noInput(p, path, id, key, inputs);
    if (s.kind === 'event') no(`"${key}" of "${name}" is an event: it takes a wire, not a value`);
    if ('channel' in value) {
      const c = channelOf(p, value.channel);
      if (!takes(s, c.kind)) no(`The channel "${c.name}" is a ${c.kind}; "${key}" needs a ${s.kind}`);
    } else if ('states' in value) { if (s.kind !== 'switch') no(`"${key}" of "${name}" is a ${s.kind}: only a switch can be on while a state is active`); if (!copy) knowStates(p, path, value.states); }
    else if (!holds(s, value.value)) no(`"${key}" of "${name}" needs a ${s.kind}`);
  }
}

// ── uses, for what may not be removed ───────────────────────────────
function channelUses(p: Project, id: string): string[] {
  const uses: string[] = [];
  const inCond = (c: Cond | undefined) => !!c && ('all' in c ? c.all : c.any).some(l => l.channel === id);
  for (const { path, graph } of graphs(p)) for (const nid of sorted(graph.nodes)) {
    const n = graph.nodes[nid]!, where = `"${nodeName(p, n, nid)}" in ${graphLabel(p, path)}`;
    if (Object.values(n.in ?? {}).some(v => 'channel' in v && v.channel === id) || n.set?.Channel === id) uses.push(where);
    for (const { machine } of n.machine ? machines(n.machine) : []) {
      for (const s of sorted(machine.states)) if (machine.states[s]!.sets?.some(x => x.channel === id)) uses.push(`the state "${machine.states[s]!.name}" of ${where}`);
      for (const a of machine.arrows) if (inCond(a.if) || ('value' in a.when && inCond(a.when.value))) uses.push(`an arrow of ${where}`);
    }
  }
  return [...new Set(uses)];
}
const nodeUses = (p: Project, match: (n: GraphNode) => boolean, skip = ''): string[] => graphs(p).filter(g => g.path !== skip).flatMap(({ path, graph }) =>
  sorted(graph.nodes).filter(id => match(graph.nodes[id]!)).map(id => `"${nodeName(p, graph.nodes[id]!, id)}" in ${graphLabel(p, path)}`));

// ── wires ───────────────────────────────────────────────────────────
const sameRef = (a: PinRef, b: PinRef) => a[0] === b[0] && a[1] === b[1];
const sameWire = (a: Wire, b: Wire) => sameRef(a.from, b.from) && sameRef(a.to, b.to);
const filterWires = (g: Graph, keep: (w: Wire) => boolean): Graph => {
  const wires = g.wires.filter(keep);
  return wires.length === g.wires.length ? g : { ...g, wires };
};

const has = (pins: Pins | null, side: 'in' | 'out', pin: string) => !!pins?.[side].some(x => x.name === pin);

/** Every pin a node has had while a batch ran. What is gone at the END takes its wires and values with it, and nothing else. */
type Had = Map<string, { path: string; id: string; in: Set<string>; out: Set<string> }>;
function note(had: Had, p: Project, path: string, id: string, pins: PinsOf) {
  const now = pinsOfNode(p, path, id, pins);
  if (!now) return;
  const key = `${path}/${id}`;
  let entry = had.get(key);
  if (!entry) had.set(key, entry = { path, id, in: new Set(), out: new Set() });
  for (const side of ['in', 'out'] as const) for (const pin of now[side]) entry[side].add(pin.name);
}
function prune(had: Had, p: Project, pins: PinsOf): Project {
  for (const { path, id, ...seen } of had.values()) {
    const graph = graphAt(p, path), node = get(graph?.nodes, id), now = node && pinsOfNode(p, path, id, pins);
    if (!graph || !node || !now) continue;
    const gone = (side: 'in' | 'out', pin: string) => seen[side].has(pin) && !has(now, side, pin);
    const cut = filterWires(graph, w => !(w.from[0] === id && gone('out', w.from[1])) && !(w.to[0] === id && gone('in', w.to[1])));
    if (cut !== graph) p = withGraph(p, path, cut);
    const keys = Object.keys(node.in ?? {}), kept = keys.filter(k => !gone('in', k));
    if (kept.length < keys.length) p = withNode(p, path, id, put(node, 'in', kept.length ? Object.fromEntries(kept.map(k => [k, node.in![k]!])) : null));
  }
  return p;
}
/** The nodes whose pins come from this part. */
function usersOf(p: Project, use: string): { path: string; id: string }[] {
  return graphs(p).flatMap(({ path, graph }) => Object.keys(graph.nodes).filter(id => {
    const n = graph.nodes[id]!;
    return n.use === use || (path === use && (n.use === 'in' || n.use === 'out'))
      || (!!n.machine && allStates(n.machine).some(s => s.play !== undefined && get(graph.nodes, s.play)?.use === use));
  }).map(id => ({ path, id })));
}

/**
 * The kind each wired pin had before the first setPins of the batch. Judged at the END, so that "remove, then add
 * with another kind" cannot slip a wire onto it. `made`: wires joined by this batch, which only have to fit.
 */
type Kinds = Map<string, { path: string; id: string; side: 'in' | 'out'; pin: string; kind: PinKind }>;
function sameKinds(kinds: Kinds, made: Set<Wire>, p: Project, pins: PinsOf) {
  for (const { path, id, side, pin, kind } of kinds.values()) {
    const graph = graphAt(p, path);
    if (!graph || !get(graph.nodes, id)) continue;
    const now = pinsOfNode(p, path, id, pins)?.[side].find(x => x.name === pin);
    if (!now) continue;
    for (const w of graph.wires) {
      const end = side === 'out' ? w.from : w.to;
      if (end[0] !== id || end[1] !== pin) continue;
      const out = pinsOfNode(p, path, w.from[0], pins)?.out.find(x => x.name === w.from[1]);
      const into = pinsOfNode(p, path, w.to[0], pins)?.in.find(x => x.name === w.to[1]);
      // What a Repeat carries is one value and no list any more. A wire to a pin that takes both stays.
      const fitting = made.has(w) ? !out || !into || takes(into, out.kind) : now.kind === kind || side === 'out' && kind === 'list' && !!out && !!into && takes(into, out.kind);
      if (!fitting) no(`A wire hangs on "${pin}" of "${label(p, path, id)}": take it off before changing the kind`);
    }
  }
}
/** A renamed pin is still the same pin. */
function follow(kinds: Kinds, p: Project, e: Extract<Edit, { do: 'renamePin' }>) {
  for (const [key, k] of [...kinds]) {
    const node = get(graphAt(p, k.path)?.nodes, k.id);
    if (k.pin !== e.from || !node) continue;
    const [kind, part] = splitUse(node.use), edge = k.path === `${e.as}:${e.id}` && node.use === e.side;
    // The pin of a user is on the same side; on In and Out it is on the other one.
    if (!(kind === e.as && part === e.id && k.side === e.side) && !(edge && k.side !== e.side)) continue;
    kinds.delete(key);
    kinds.set(JSON.stringify([k.path, k.id, k.side, e.to]), { ...k, pin: e.to });
  }
}

// ── renaming ────────────────────────────────────────────────────────
function renamePin(p: Project, e: Extract<Edit, { do: 'renamePin' }>, pins: PinsOf): Project {
  const key = e.as === 'block' ? 'blocks' : 'pucks', part = get(p[key], e.id) ?? no(`There is no ${e.as} "${e.id}"`);
  const side = e.side === 'in' ? 'inputs' : 'outputs', from = e.from, to = e.to;
  if (!part[side].some(x => x.name === from)) no(`"${part.name}" has no ${e.side === 'in' ? 'input' : 'output'} "${from}"`);
  if (from === to) return p;
  if (from === 'finished') no('"finished" ends a block and keeps its name');
  const renamed = take(part[side].map(x => (x.name === from ? { ...x, name: to } : x)), shape.pins(e.side), 'pins');
  let next: Project = { ...p, [key]: { ...p[key], [e.id]: { ...part, [side]: renamed } } };
  const inside = `${e.as}:${e.id}`;
  // A pin of that name removed earlier in the batch still has its wires and values: they must not join the renamed one.
  for (const { path, graph } of graphs(next)) {
    const hangs = ([id, pin]: PinRef, end: 'from' | 'to') => {
      const use = get(graph.nodes, id)?.use;
      if (pin !== to) return false;
      if (e.side === 'in') return end === 'from' ? path === inside && use === 'in' : use === inside;
      if (end === 'to') return path === inside && use === 'out';
      // An Automata keeps the wire while another block it plays still gives that name.
      return use === inside || (use === 'automata' && !has(pinsOfNode(p, path, id, pins), 'out', to));
    };
    const cut = filterWires(graph, w => !hangs(w.from, 'from') && !hangs(w.to, 'to'));
    if (cut !== graph) next = withGraph(next, path, cut);
    if (e.side === 'in') for (const [id, n] of Object.entries(cut.nodes)) {
      if (n.use === inside && n.in && Object.hasOwn(n.in, to)) next = withNode(next, path, id, put(n, 'in', Object.keys(n.in).length > 1 ? without(n.in, to) : null));
    }
  }
  for (const { path, graph } of graphs(next)) {
    let nodes = graph.nodes;
    const wires = graph.wires.map(w => {
      let { from: a, to: b } = w;
      const src = get(graph.nodes, a[0]), dst = get(graph.nodes, b[0]);
      if (e.side === 'in') {
        if (path === inside && src?.use === 'in' && a[1] === from) a = [a[0], to];
        if (dst?.use === inside && b[1] === from) b = [b[0], to];
      } else {
        if (path === inside && dst?.use === 'out' && b[1] === from) b = [b[0], to];
        if (src?.use === inside && a[1] === from) a = [a[0], to];
        // An Automata that plays this block: its wire follows, unless another played block still gives the old name.
        if (src?.machine && a[1] === from) {
          const now = pinsOfNode(next, path, a[0], pins);
          if (!has(now, 'out', from) && has(now, 'out', to)) a = [a[0], to];
        }
      }
      return a === w.from && b === w.to ? w : { ...w, from: a, to: b };
    });
    if (e.side === 'in') for (const id of Object.keys(nodes)) {
      const n = nodes[id]!;
      if (n.use === inside && n.in && Object.hasOwn(n.in, from)) nodes = { ...nodes, [id]: { ...n, in: { ...without(n.in, from), [to]: n.in[from]! } } };
    }
    if (nodes !== graph.nodes || wires.some((w, i) => w !== graph.wires[i])) next = withGraph(next, path, { ...graph, nodes, wires });
  }
  return next;
}

function renameWord(p: Project, e: Extract<Edit, { do: 'renameWord' }>): Project {
  const node = nodeOf(p, e.graph, e.node), m = node.machine ?? no(`"${label(p, e.graph, e.node)}" is not an Automata`);
  const all = words(m);
  if (!all.includes(e.from)) no(`No arrow listens to "${e.from}"`);
  if (e.from === e.to) return p;
  if (all.includes(e.to)) no(`Another arrow already listens to "${e.to}"`);
  const to = take({ word: e.to }, shape.when, 'word').word;
  if (to === 'finished' || to === 'State') no(`"${to}" is a reserved name`);
  const deep = (x: Machine): Machine => ({
    ...x,
    states: Object.fromEntries(Object.entries(x.states).map(([k, s]) => [k, s.inside ? { ...s, inside: deep(s.inside) } : s])),
    arrows: x.arrows.map(a => ('word' in a.when && a.when.word === e.from ? { ...a, when: { ...a.when, word: to } } : a)),
  });
  const next = withNode(p, e.graph, e.node, { ...node, machine: deep(m) }), g = graphOf(next, e.graph);
  const wires: Wire[] = [];
  for (const w of g.wires) {
    // What still hangs on the new word, removed earlier in the batch, goes.
    if (w.to[0] === e.node && w.to[1] === to) continue;
    const moved = w.to[0] === e.node && w.to[1] === e.from ? { ...w, to: [e.node, to] as PinRef } : w;
    if (!wires.some(x => sameWire(x, moved))) wires.push(moved);
  }
  return withGraph(next, e.graph, { ...g, wires });
}

/**
 * The items of a widget are its outputs. Written again, a renamed item keeps its wires, and `Icon 2` or `Picture 2` goes with the item it belongs to.
 * Here and not in the inspector: the designer and Claude write the same setting.
 */
function moveItems(p: Project, path: string, id: string, before: string[], after: string[]): Project {
  const to = renamedItems(before, after), g = graphOf(p, path), node = g.nodes[id]!, wires: Wire[] = [];
  for (const w of g.wires) {
    const name = w.from[0] === id && before.includes(w.from[1]) ? to.get(w.from[1]) : w.from[1];
    // What is gone goes at the end of the batch, with everything else that lost its pin; but not onto an item that took its name.
    const moved: Wire | null = name === w.from[1] ? w : name !== undefined ? { ...w, from: [id, name] } : after.includes(w.from[1]) ? null : w;
    if (moved && !wires.some(x => sameWire(x, moved))) wires.push(moved);
  }
  let set = node.set!;
  // Those too that it only keeps for when it becomes another one of its family.
  for (const own of Object.values(PER_ITEM).flat()) {
    const mine = (k: string) => k.startsWith(`${own} `) && /^\d+$/.test(k.slice(own.length + 1));   // `Icon 1`, not `Icon File 1`
    if (!Object.keys(set).some(mine)) continue;
    const kept = Object.fromEntries(Object.entries(set).filter(([k]) => !mine(k)));
    before.forEach((s, i) => { const v = get(set, `${own} ${i + 1}`), k = after.indexOf(to.get(s) ?? ''); if (v !== undefined && k >= 0) kept[`${own} ${k + 1}`] = v; });
    set = kept;
  }
  const next = withGraph(p, path, { ...g, wires: wires.some((w, i) => w !== g.wires[i]) || wires.length !== g.wires.length ? wires : g.wires });
  return set !== node.set ? withNode(next, path, id, { ...node, set }) : next;
}

/**
 * The inputs and the tracks of a Timeline are pins. Written again in one edit, what was renamed keeps its wires, its value or its channel: a track is
 * the same by its id, an input by its place in the list. What is gone goes at the end of the batch, but never onto a pin that took its name.
 */
function moveTracks(p: Project, path: string, id: string, was: Value | undefined, is: Value): Project {
  const pinsOf = (v: Value | undefined) => { const { tracks: t } = readTracks(v); return { in: t?.inputs ?? ['Film 1', 'Film 2'], out: new Map((t?.tracks ?? []).flatMap(x => (x.kind === 'pictures' ? [] : [[`${x.kind} ${x.id}`, x.name] as const]))) }; };
  const a = pinsOf(was), b = pinsOf(is), ins = renamedItems(a.in, b.in), outs = new Map([...a.out].flatMap(([k, name]) => (b.out.has(k) ? [[name, b.out.get(k)!] as const] : [])));
  const known = { in: new Set(a.in), out: new Set(a.out.values()) }, now = { in: new Set(b.in), out: new Set(b.out.values()) }, to = { in: ins, out: outs };
  /** The pin it is now, or null when its name belongs to another one. */
  const next = (side: 'in' | 'out', pin: string): string | null => (known[side].has(pin) ? to[side].get(pin) ?? (now[side].has(pin) ? null : pin) : pin);
  const g = graphOf(p, path), node = g.nodes[id]!, wires: Wire[] = [];
  for (const w of g.wires) {
    const from = w.from[0] === id ? next('out', w.from[1]) : w.from[1], into = w.to[0] === id ? next('in', w.to[1]) : w.to[1];
    if (from !== null && into !== null) wires.push(from === w.from[1] && into === w.to[1] ? w : { ...w, from: [w.from[0], from], to: [w.to[0], into] });
  }
  const moved = withGraph(p, path, { ...g, wires: wires.length === g.wires.length && wires.every((w, i) => w === g.wires[i]) ? g.wires : wires });
  if (!node.in) return moved;
  const kept = Object.entries(node.in).flatMap(([k, v]) => { const n = next('in', k); return n === null ? [] : [[n, v] as const]; });
  return withNode(moved, path, id, put(node, 'in', kept.length ? Object.fromEntries(kept) : null));
}

const screensOn = (p: Project, output: string) => graphs(p).flatMap(({ path, graph }) => sorted(graph.nodes).filter(id => graph.nodes[id]!.use === SCREEN && graph.nodes[id]!.set?.Output === output).map(id => ({ path, id })));
function renamePiece(p: Project, { output, from, to }: Extract<Edit, { do: 'renamePiece' }>): Project {
  const o = get(p.room.outputs, output) ?? no(`There is no output "${output}"`), pieces = o.kind === 'screen' ? o.pieces ?? [] : [];
  if (!pieces.some(x => x.name === from)) no(`"${o.name}" has no object ${show(from)}`);
  if (from === to) return p;
  const bad = badPieceName(to); if (bad) no(bad);
  if (pieces.some(x => x.name === to)) no(`"${o.name}" already has an object "${to}"`);
  // Its name is its pin, too, only while it alone reads it, and nobody else reads what it would be called: a name never changes what a wall shows.
  const reads = inputOf(pieces.find(x => x.name === from)!), pin = reads === from && !pieces.some(x => x.name !== from && [from, to].includes(inputOf(x)));
  let next: Project = { ...p, room: { ...p.room, outputs: { ...p.room.outputs, [output]: { ...o, pieces: pieces.map(x => { if (x.name !== from) return x; const { input: _, ...rest } = x; return { ...rest, name: to, ...!pin && reads !== to && { input: reads } }; }) } as typeof o } } };
  if (!pin) return next;
  for (const { path, id } of screensOn(p, output)) {
    // What still hangs on the new name, of an object removed earlier in the batch, goes.
    const g = graphOf(next, path), node = g.nodes[id]!, { [to]: _, [from]: moved, ...rest } = node.in ?? {}, inputs = { ...rest, ...moved && { [to]: moved } };
    next = withGraph(next, path, { ...g, nodes: { ...g.nodes, [id]: node.in ? put(node, 'in', Object.keys(inputs).length ? inputs : null) : node },
      wires: g.wires.filter(w => !(w.to[0] === id && w.to[1] === to)).map(w => (w.to[0] === id && w.to[1] === from ? { ...w, to: [id, to] as PinRef } : w)) });
  }
  return next;
}

// ── one edit ────────────────────────────────────────────────────────
interface Batch { had: Had; kinds: Kinds; made: Set<Wire> }
function one(p: Project, e: Edit, pins: PinsOf, { had, kinds, made }: Batch): Project {
  wellNamed(e);
  // These can take pins away from a node.
  if (e.do === 'changeState' || e.do === 'removeState' || e.do === 'changeArrow' || e.do === 'removeArrow') note(had, p, e.machine.graph, e.machine.node, pins);
  switch (e.do) {
    case 'addNode': {
      const g = graphOf(p, e.graph), id = newId(e.id, g.nodes, 'a node');
      const copy = copies.has(e.node), node = copy ? clean(e.node) : take(e.node, shape.node, 'node');
      if (copy) check(node, shape.node, 'node');
      const next = { ...g, nodes: { ...g.nodes, [id]: node } };
      const added = withGraph(p, e.graph, next);
      knowNode(added, e.graph, id, pins, copy);
      return added;
    }
    case 'removeNode': {
      const g = graphOf(p, e.graph), node = nodeOf(p, e.graph, e.id), name = label(p, e.graph, e.id);
      // A second one, left by a hand-edited file, can go; the only one of a part cannot.
      if ((node.use === 'in' || node.use === 'out') && e.graph !== 'root' && Object.values(g.nodes).filter(n => n.use === node.use).length === 1) no(`"${name}" is the edge of this patch and cannot be removed`);
      const players = sorted(g.nodes).filter(id => id !== e.id && g.nodes[id]!.machine)
        .flatMap(id => allStates(g.nodes[id]!.machine!).filter(s => s.play === e.id).map(s => `"${s.name}" of "${label(p, e.graph, id)}"`));
      if (players.length) no(`"${name}" is played by the state ${list(players)}`);
      // A puck UI that came and went with it stays, and is not there any more until somebody says when: the check tells it. Always there, it would lie over every scene.
      return withGraph(p, e.graph, { ...g, nodes: without(g.nodes, e.id), wires: g.wires.filter(w => w.from[0] !== e.id && w.to[0] !== e.id) });
    }
    case 'moveNode': {
      const node = nodeOf(p, e.graph, e.id), at = take(e.at, (v, k) => shape.node({ use: 'x', at: v }, k), 'place');
      return node.at[0] === at[0] && node.at[1] === at[1] ? p : withNode(p, e.graph, e.id, { ...node, at });
    }
    case 'renameNode': {
      const node = nodeOf(p, e.graph, e.id);
      if (typeof e.name !== 'string') no('A name is a text');
      return (node.name ?? '') === e.name ? p : withNode(p, e.graph, e.id, put(node, 'name', e.name || null));
    }
    case 'setPuck': {
      const node = nodeOf(p, e.graph, e.id);
      if (splitUse(node.use)[0] !== 'puck') no(`"${label(p, e.graph, e.id)}" is not a puck UI`);
      if (e.puck !== null && !PUCKS.includes(e.puck)) no('There are puck 1, puck 2 and puck 3');
      if (typeof e.during === 'string') { const with_ = get(graphOf(p, e.graph).nodes, e.during); if (!with_ || splitUse(with_.use)[0] !== 'block' || regionOf(p, with_.use)) no(`A puck UI comes and goes with a block that stands beside it, and ${show(e.during)} is none`); }
      let next = e.during === undefined ? node : put(node, 'during', e.during);
      if (e.states) {
        if (typeof e.during === 'string') no('A puck UI comes and goes with a block or with states, not with both');
        const states = take(e.states, (v, at, strict) => shape.node({ use: 'x', at: [0, 0], states: v }, at, strict && { old: { use: 'x', at: [0, 0], states: strict.old } }), 'states', node.states);
        knowStates(p, e.graph, states);
        const own = states.find(s => s.graph === node.use); if (own) no(`"${label(p, e.graph, e.id)}" cannot wait for a state of its own: that begins only when it is there`);
        next = put(put(next, 'states', states), 'during', null);
      } else if (e.states === null || typeof e.during === 'string') next = put(next, 'states', null);
      return (node.puck ?? null) === e.puck && node.during === next.during && same(node.states, next.states) ? p : withNode(p, e.graph, e.id, put(next, 'puck', e.puck));
    }
    case 'setSetting': {
      const node = nodeOf(p, e.graph, e.id), name = label(p, e.graph, e.id);
      const all = pinsOfNode(p, e.graph, e.id, pins)?.set ?? [];
      const spec = all.find(s => s.name === e.name) ?? no(`"${name}" has no setting "${e.name}"${hint(String(e.name), all.map(s => s.name))}`);
      const value = take(e.value, (v, at) => (fits(v, spec.kind) ? null : `${at} must be of the kind ${spec.kind}`), `"${e.name}" of "${name}"`);
      knowSetting(p, node.use, spec.name, value);
      // Another output has other objects. Which wire goes where, only the author knows: the check says it, and nothing is taken off.
      if (!(node.use === SCREEN && spec.name === 'Output')) note(had, p, e.graph, e.id, pins);
      const next = withNode(p, e.graph, e.id, { ...node, set: { ...node.set, [spec.name]: value } });
      if (node.use === TIMELINE && spec.name === 'Tracks') return moveTracks(next, e.graph, e.id, node.set?.Tracks, value);
      return hasItems(node.use) && spec.name === 'Items' ? moveItems(next, e.graph, e.id, itemsOf(node.set?.Items).items, itemsOf(value).items) : next;
    }
    case 'setInput': {
      const node = nodeOf(p, e.graph, e.id), name = label(p, e.graph, e.id);
      const all = pinsOfNode(p, e.graph, e.id, pins)?.in ?? [], spec = all.find(s => s.name === e.name);
      const set = Object.hasOwn(node.in ?? {}, e.name);
      // null also clears what hangs on a pin that is no longer there.
      if (!spec && (e.input !== null || !set)) noInput(p, e.graph, e.id, String(e.name), all);
      let next = node;
      if (e.input === null) {
        if (set) next = put(node, 'in', Object.keys(node.in!).length > 1 ? without(node.in!, e.name) : null);
      } else {
        const input = take(e.input, (v, at, strict) => shape.node({ use: 'x', at: [0, 0], in: { x: v } }, at, strict && { old: { use: 'x', at: [0, 0], in: { x: strict.old } } }), 'input', node.in?.[e.name]);
        if (spec!.kind === 'event') no(`"${e.name}" of "${name}" is an event: it takes a wire, not a value`);
        if ('channel' in input) {
          const c = channelOf(p, input.channel);
          if (!takes(spec!, c.kind)) no(`The channel "${c.name}" is a ${c.kind}; "${e.name}" needs a ${spec!.kind}`);
        } else if ('states' in input) {
          if (spec!.kind !== 'switch') no(`"${e.name}" of "${name}" is a ${spec!.kind}: only a switch can be on while a state is active`);
          knowStates(p, e.graph, input.states);
        } else if (!holds(spec!, input.value)) no(`"${e.name}" of "${name}" needs a ${spec!.kind}`);
        next = { ...node, in: { ...node.in, [e.name]: input } };
      }
      const moved = next === node ? p : withNode(p, e.graph, e.id, next), g = graphOf(moved, e.graph);
      const cut = filterWires(g, w => !(w.to[0] === e.id && w.to[1] === e.name));
      return cut === g ? moved : withGraph(moved, e.graph, cut);
    }
    case 'connect':
    case 'disconnect': {
      const g = graphOf(p, e.graph), wire = take({ from: e.from, to: e.to }, (v, at) => shape.graph({ nodes: {}, wires: [v] }, at), 'wire');
      const there = g.wires.some(w => sameWire(w, wire));
      if (e.do === 'disconnect') return there ? withGraph(p, e.graph, filterWires(g, w => !sameWire(w, wire))) : no('There is no such wire');
      if (there) return p;
      const a = label(p, e.graph, wire.from[0]), b = label(p, e.graph, wire.to[0]);
      const out = pinsOfNode(p, e.graph, wire.from[0], pins)?.out.find(x => x.name === wire.from[1]) ?? no(`"${a}" has no output "${wire.from[1]}"`);
      const inputs = pinsOfNode(p, e.graph, wire.to[0], pins)?.in ?? [];
      const into = inputs.find(x => x.name === wire.to[1]) ?? noInput(p, e.graph, wire.to[0], wire.to[1], inputs);
      if (!takes(into, out.kind)) no(`"${a}" gives ${aKind(out.kind)}; "${into.name}" of "${b}" takes ${aKind(into.kind)}${wayOut(out.kind, into)}`);
      if (playedNodes(g).has(wire.from[0])) no(`"${a}" is played by a state: wire from the Automata, not from the block`);
      const kept = into.kind === 'event' || into.many ? g.wires : g.wires.filter(w => !sameRef(w.to, wire.to));
      made.add(wire);
      return withGraph(p, e.graph, { ...g, wires: [...kept, wire] });
    }
    case 'addState': {
      const m = machineAt(p, e.machine), id = newId(e.id, m.states, 'a state');
      const s = take(e.state, shape.state, 'state');
      knowState(p, graphOf(p, e.machine.graph), s, e.machine.inside?.length ?? 0);
      // The first state of an empty level becomes the first one.
      return withMachine(p, e.machine, { ...m, first: sorted(m.states).length ? m.first : id, states: { ...m.states, [id]: s } });
    }
    case 'changeState': {
      const m = machineAt(p, e.machine), old = get(m.states, e.id) ?? no(`There is no state "${e.id}"`);
      let s = old;
      for (const k of ['name', 'at', 'end', 'play', 'inside', 'sets'] as const) {
        const v = e.change[k];
        if (v !== undefined) s = put(s, k, clean(v));
      }
      // Checked, not copied: what the change does not name stays the same object.
      check(s, shape.state, 'state');
      // Only what is new must lead somewhere: a broken pointer in a hand-edited file must not block a rename.
      const g = graphOf(p, e.machine.graph);
      if (e.change.play) knowPlay(p, g, s);
      if (e.change.sets) { take({ name: '', at: [0, 0], sets: s.sets }, shape.state, 'state', { name: '', at: [0, 0], sets: old.sets }); for (const set of s.sets!) knowSet(p, set); }
      if (e.change.inside) { take(s.inside, shape.machine, 'inside', old.inside); knowMachine(p, g, s.inside!, (e.machine.inside?.length ?? 0) + 1); }
      return withMachine(p, e.machine, { ...m, states: { ...m.states, [e.id]: s } });
    }
    case 'removeState': {
      const m = machineAt(p, e.machine), s = get(m.states, e.id) ?? no(`There is no state "${e.id}"`);
      if (m.first === e.id) no(`"${s.name}" is the first state: choose another first one before removing it`);
      const next = { ...m, states: without(m.states, e.id), arrows: m.arrows.filter(a => a.from !== e.id && a.to !== e.id) };
      return withMachine(p, e.machine, next);
    }
    case 'setFirst': {
      const m = machineAt(p, e.machine);
      if (!get(m.states, e.id)) no(`There is no state "${e.id}"`);
      return m.first === e.id ? p : withMachine(p, e.machine, { ...m, first: e.id });
    }
    case 'addArrow': {
      const m = machineAt(p, e.machine), a = take(e.arrow, shape.arrow, 'arrow');
      if (m.arrows.some(x => x.id === a.id)) no(`There is already an arrow "${a.id}"`);
      knowArrow(p, m, a);
      const i = e.before === undefined ? m.arrows.length : m.arrows.findIndex(x => x.id === e.before);
      if (i < 0) no(`There is no arrow "${e.before}"`);
      return withMachine(p, e.machine, { ...m, arrows: [...m.arrows.slice(0, i), a, ...m.arrows.slice(i)] });
    }
    case 'changeArrow': {
      const m = machineAt(p, e.machine), old = m.arrows.find(x => x.id === e.id) ?? no(`There is no arrow "${e.id}"`);
      let a = old;
      for (const k of ['from', 'to', 'when', 'if', 'fade'] as const) {
        const v = e.change[k];
        if (v !== undefined) a = put(a, k, clean(v));
      }
      check(a, shape.arrow, 'arrow');
      if (e.change.when) take(a.when, shape.when, 'when', old.when);
      if (e.change.if) take(a.if, shape.cond, 'if', old.if);
      knowArrow(p, m, a, e.change);
      return withMachine(p, e.machine, { ...m, arrows: m.arrows.map(x => (x === old ? a : x)) });
    }
    case 'moveArrow': {
      const m = machineAt(p, e.machine), a = m.arrows.find(x => x.id === e.id) ?? no(`There is no arrow "${e.id}"`);
      if (e.before === e.id) return p;
      const rest = m.arrows.filter(x => x !== a), i = e.before === null ? rest.length : rest.findIndex(x => x.id === e.before);
      if (i < 0) no(`There is no arrow "${e.before}"`);
      const arrows = [...rest.slice(0, i), a, ...rest.slice(i)];
      return arrows.every((x, k) => x === m.arrows[k]) ? p : withMachine(p, e.machine, { ...m, arrows });
    }
    case 'removeArrow': {
      const m = machineAt(p, e.machine);
      if (!m.arrows.some(x => x.id === e.id)) no(`There is no arrow "${e.id}"`);
      return withMachine(p, e.machine, { ...m, arrows: m.arrows.filter(x => x.id !== e.id) });
    }
    case 'addPart': {
      if (e.as !== 'block' && e.as !== 'puck') no('A part is a block or a puck UI');
      const key = e.as === 'block' ? 'blocks' : 'pucks', copy = copies.has(e.part);
      const part = (copy ? clean(e.part) : take(e.part, shape.part, 'part')) as Part;
      if (copy) check(part, shape.part, 'part');
      const clash = sorted(p[key]).find(id => id.toLowerCase() === part.id.toLowerCase());
      if (clash) no(`There is already a ${e.as} with the id "${clash}"`);
      const next = { ...p, [key]: { ...p[key], [part.id]: part } };
      for (const id of sorted(part.graph.nodes)) knowNode(next, `${e.as}:${part.id}`, id, pins, copy);
      if (part.graph.wires.some(w => !get(part.graph.nodes, w.from[0]) || !get(part.graph.nodes, w.to[0]))) no('A wire of the new part goes to a node that is not there');
      return next;
    }
    case 'removePart': {
      const key = e.as === 'block' ? 'blocks' : 'pucks', part = get(p[key], e.id) ?? no(`There is no ${e.as} "${e.id}"`);
      const use = `${e.as}:${e.id}`, uses = nodeUses(p, n => n.use === use, use);
      if (uses.length) no(`"${part.name}" is used by ${list(uses)}`);
      return { ...p, [key]: without(p[key], e.id) };
    }
    case 'renamePart': {
      const key = e.as === 'block' ? 'blocks' : 'pucks', part = get(p[key], e.id) ?? no(`There is no ${e.as} "${e.id}"`);
      if (typeof e.name !== 'string' || !e.name) no('A part needs a name');
      return part.name === e.name ? p : { ...p, [key]: { ...p[key], [e.id]: { ...part, name: e.name } } };
    }
    case 'setPins': {
      const key = e.as === 'block' ? 'blocks' : 'pucks', old = get(p[key], e.id) ?? no(`There is no ${e.as} "${e.id}"`);
      let part = old;
      if (e.inputs !== undefined) part = { ...part, inputs: take(e.inputs, shape.pins('in'), 'inputs', old.inputs) };
      if (e.outputs !== undefined) part = { ...part, outputs: take(e.outputs, shape.pins('out'), 'outputs', old.outputs) };
      const next = { ...p, [key]: { ...p[key], [e.id]: part } };
      // Only the part and the graphs that use it are looked at: a big project stays quick.
      for (const { path, id } of usersOf(p, `${e.as}:${e.id}`)) {
        note(had, p, path, id, pins);
        const was = pinsOfNode(p, path, id, pins);
        for (const w of graphOf(p, path).wires) for (const [side, end] of [['out', w.from], ['in', w.to]] as const) {
          const a = end[0] === id ? was?.[side].find(x => x.name === end[1]) : undefined;
          if (!a) continue;
          const key = JSON.stringify([path, id, side, end[1]]);
          if (!kinds.has(key)) kinds.set(key, { path, id, side, pin: end[1], kind: a.kind });
        }
      }
      return next;
    }
    case 'setSheet':
    case 'setOrigin': {
      const key = e.as === 'block' ? 'blocks' : 'pucks', part = get(p[key], e.id) ?? no(`There is no ${e.as} "${e.id}"`);
      const next = e.do === 'setSheet' ? put(part, 'sheet', e.sheet === null ? null : take(e.sheet, shape.sheet, 'sheet', part.sheet)) : put(part, 'from', e.from === null ? null : take(e.from, shape.origin, 'from', part.from));
      return { ...p, [key]: { ...p[key], [e.id]: next } };
    }
    case 'setRegion': {
      const part = get(p.blocks, e.id) ?? no(`There is no block "${e.id}"`), was = part.region ?? no(`"${part.name}" is a block, and no ForEach or Repeat`);
      const region = take({ ...was, ...clean(e.change) }, shape.region, 'region', was);
      for (const { path, id } of usersOf(p, `block:${e.id}`)) note(had, p, path, id, pins);
      return { ...p, blocks: { ...p.blocks, [e.id]: { ...part, region } } };
    }
    case 'renamePin': {
      let next = renamePin(p, e, pins);
      follow(kinds, next, e);
      // What goes from round to round has one name on both edges.
      const part = e.as === 'block' ? get(p.blocks, e.id) : undefined, twin = part?.region && part[e.side === 'in' ? 'inputs' : 'outputs'].find(x => x.name === e.from)?.edge === 'carry' && part[e.side === 'in' ? 'outputs' : 'inputs'].some(x => x.name === e.from && x.edge === 'carry');
      if (twin) { const other = { ...e, side: e.side === 'in' ? 'out' as const : 'in' as const }; next = renamePin(next, other, pins); follow(kinds, next, other); }
      return next;
    }
    case 'renameWord': return renameWord(p, e);
    case 'setChannel': {
      if (!isId(e.id)) no(`${show(e.id)} cannot be an id`);
      const c = take(e.channel, shape.channel, 'channel', get(p.channels, e.id));
      const twin = sorted(p.channels).find(id => id !== e.id && p.channels[id]!.name === c.name);
      if (twin) no(`Another channel is already named "${c.name}"`);
      if (!channelFits(c, c.start)) no(`The first value of "${c.name}" must be a ${c.kind}${c.choices ? ` of ${c.choices.join(', ')}` : ''}`);
      if (c.keep && c.of === 'puck') no(`"${c.name}" belongs to each puck, so it cannot be kept between visits`);
      if (c.min !== undefined && c.max !== undefined && c.min > c.max) no(`"${c.name}": the lowest value is above the highest`);
      return { ...p, channels: { ...p.channels, [e.id]: c } };
    }
    case 'removeChannel': {
      const c = channelOf(p, e.id), uses = channelUses(p, e.id);
      if (uses.length) no(`The channel "${c.name}" is used by ${list(uses)}`);
      return { ...p, channels: without(p.channels, e.id) };
    }
    case 'setOutput': {
      if (!isId(e.id)) no(`${show(e.id)} cannot be an id`);
      // An object that goes takes its wire with it.
      for (const { path, id } of screensOn(p, e.id)) note(had, p, path, id, pins);
      return { ...p, room: { ...p.room, outputs: { ...p.room.outputs, [e.id]: take(e.output, shape.output, 'output', get(p.room.outputs, e.id)) } } };
    }
    case 'renameProject': {
      const name = typeof e.name === 'string' ? e.name.trim() : '';
      if (!name || name.length > 200) no('A project needs a name of 1 to 200 letters');
      return p.name === name ? p : { ...p, name };
    }
    case 'removeOutput': {
      const out = get(p.room.outputs, e.id) ?? no(`There is no output "${e.id}"`);
      const uses = nodeUses(p, n => n.set?.Output === e.id);
      if (uses.length) no(`The output "${out.name}" is used by ${list(uses)}`);
      const room = { ...p.room, outputs: without(p.room.outputs, e.id) };
      // An area keeps its marks, which were walked: it only lies on one screen less, and the check says when none is left.
      if (Object.values(room.areas ?? {}).some(a => a.screens.includes(e.id))) room.areas = Object.fromEntries(Object.entries(room.areas!).map(([k, a]) => [k, a.screens.includes(e.id) ? { ...a, screens: a.screens.filter(s => s !== e.id) } : a]));
      return { ...p, room };
    }
    case 'setDevice': {
      if (!isId(e.id)) no(`${show(e.id)} cannot be an id`);
      const d = take(e.device, shape.device, 'device', get(p.room.devices, e.id)), bad = badDevice(d), was = get(p.room.devices, e.id);
      if (bad) no(bad);
      if (sorted(p.room.devices ?? {}).some(id => id !== e.id && p.room.devices![id]!.name === d.name)) no(`Another device is already named "${d.name}"`);
      if (was && was.kind !== d.kind) no(`"${was.name}" stays ${DEVICE_KINDS[was.kind]}: make another device`);
      return { ...p, room: { ...p.room, devices: { ...p.room.devices, [e.id]: d } } };
    }
    case 'removeDevice': {
      const d = get(p.room.devices, e.id) ?? no(`There is no device "${e.id}"`), uses = nodeUses(p, n => Object.hasOwn(TALKS, n.use) && n.set?.Device === e.id);
      if (uses.length) no(`The device "${d.name}" is used by ${list(uses)}`);
      const { devices, ...room } = p.room, left = without(devices!, e.id);
      // The last one takes the field along: the file is as before the first.
      return { ...p, room: { ...room, ...(Object.keys(left).length && { devices: left }) } };
    }
    case 'setObject': {
      if (!isId(e.id)) no(`${show(e.id)} cannot be an id`);
      const all = p.room.objects ?? {}, o = take(e.object, shape.thing, 'object', get(all, e.id)), bad = badThing(o);
      if (bad) no(bad);
      if (sorted(all).some(id => id !== e.id && all[id]!.name === o.name)) no(`Another object is already named "${o.name}"`);
      if (!get(all, e.id) && Object.keys(all).length >= MOST_OBJECTS) no(`A room has ${MOST_OBJECTS} objects at most`);
      return { ...p, room: { ...p.room, objects: { ...all, [e.id]: o } } };
    }
    case 'removeObject': {
      const o = get(p.room.objects, e.id) ?? no(`There is no object "${e.id}"`), uses = nodeUses(p, n => n.use === TABLE_OBJECT && n.set?.Object === e.id);
      if (uses.length) no(`The object "${o.name}" is used by ${list(uses)}`);
      const { objects, ...room } = p.room, left = without(objects!, e.id);
      return { ...p, room: { ...room, ...(Object.keys(left).length && { objects: left }) } };
    }
    case 'setArea': {
      if (!isId(e.id)) no(`${show(e.id)} cannot be an id`);
      const all = p.room.areas ?? {}, was = get(all, e.id), a = take(e.area, shape.area, 'area', was), bad = badArea(a);
      if (bad) no(bad);
      // One that is gone already may stay, so that the rest of a broken one can still be changed.
      for (const s of a.screens) if (!was?.screens.includes(s) && get(p.room.outputs, s)?.kind !== 'screen') no(`There is no screen "${s}"`);
      if (sorted(all).some(id => id !== e.id && all[id]!.name === a.name)) no(`Another area is already named "${a.name}"`);
      return { ...p, room: { ...p.room, areas: { ...all, [e.id]: a } } };
    }
    case 'removeArea': {
      if (!get(p.room.areas, e.id)) no(`There is no area "${e.id}"`);
      const { areas, ...room } = p.room, left = without(areas!, e.id);
      // The last one takes the field along: the file is as before the first.
      return { ...p, room: { ...room, ...(Object.keys(left).length && { areas: left }) } };
    }
    case 'renamePiece': return renamePiece(p, e);
    case 'setMapping': {
      const m = take(e.mapping, shape.savedMapping, 'mapping', get(p.mappings, e.id));
      if (m.id !== e.id) no(`The mapping says that its id is ${show(m.id)}, and not ${show(e.id)}`);
      // On Windows `Hall` and `hall` are one file.
      const twin = [...Object.keys(p.mappings ?? {}), ...Object.keys(p.mappingsUnread ?? {})].find(k => (k !== e.id || !get(p.mappings, k)) && k.toLowerCase() === e.id.toLowerCase());
      if (twin !== undefined) no(`There is already a saved mapping "${twin}"`);
      return { ...p, mappings: { ...p.mappings, [e.id]: m } };
    }
    case 'removeMapping': {
      if (!get(p.mappings, e.id) && !get(p.mappingsUnread, e.id)) no(`There is no saved mapping ${show(e.id)}`);
      const { mappings, mappingsUnread, room, ...rest } = p, { mapped, ...bare } = room, left = without(mappings ?? {}, e.id), dark = without(mappingsUnread ?? {}, e.id);
      return { ...rest, room: mapped?.id === e.id ? bare : room, ...Object.keys(left).length && { mappings: left }, ...Object.keys(dark).length && { mappingsUnread: dark } };
    }
    case 'useMapping': {
      const m = get(p.mappings, e.id) ?? no(`There is no saved mapping ${show(e.id)}`), on = e.on === undefined ? pairScreens(m, p.room.outputs) : take(e.on, shape.onScreens, 'on'), to = Object.values(on);
      for (const [from, id] of Object.entries(on)) { if (!get(m.screens, from)) no(`"${m.name}" has no screen "${from}"`); if (get(p.room.outputs, id)?.kind !== 'screen') no(`There is no screen "${id}"`); }
      if (new Set(to).size < to.length) no('Two screens of a mapping cannot lie on the same one');
      if (!to.length) no(`No screen of "${m.name}" is in this project`);
      // An object that goes takes its wire with it.
      for (const out of to) for (const { path, id } of screensOn(p, out)) note(had, p, path, id, pins);
      return { ...p, room: { ...putMapping(m, p.room, on), mapped: { id: e.id, on } } };
    }
    default: return no(`There is no edit ${show((e as { do?: unknown }).do)}`);
  }
}

/**
 * A frame stands in one place, and its inside goes when its node goes. Judged at the end, so that a frame can be moved into a new block.
 * `gone`: those that went, for `forgotten`.
 */
function settleFrames(was: Project, p: Project, gone: Set<string>): Project {
  if (!hasRegions(p)) return p;
  const before = frameNodes(was);
  for (const [id, at] of frameNodes(p)) {
    const part = p.blocks[id]!, bad = part === get(was.blocks, id) ? null : regionBad(part);
    if (bad && !(get(was.blocks, id) && regionBad(was.blocks[id]!) === bad)) no(bad);
    if (at.length > 1 && at.length > (before.get(id)?.length ?? 0)) no(`"${part.name}" stands here already, and ${REGION_NAMES[part.region!.kind]} has an inside of its own: copy it and paste it instead`);
  }
  // Frames in a frame that goes: each turn takes at least one away. One that stood nowhere before is a fault of the file, and the check tells it.
  for (;;) {
    const lone = [...frameNodes(p)].filter(([id, at]) => !at.length && (before.get(id)?.length || !get(was.blocks, id) || gone.size > 0)).map(([id]) => id);
    if (!lone.length) return p;
    for (const id of lone) gone.add(id);
    p = { ...p, blocks: Object.fromEntries(Object.entries(p.blocks).filter(([id]) => !lone.includes(id))) };
  }
}
/** A patch that is gone came with nothing any more: another one may get its id later, and that one is of the author. */
function forgotten(p: Project, edits: readonly Edit[], gone: Iterable<string>): Project {
  const ids = new Set([...gone, ...edits.flatMap(e => (e.do === 'removePart' && e.as === 'block' && !get(p.blocks, e.id) ? [e.id] : []))]);
  if (!ids.size) return p;
  const without = (l: Project['blocks']) => (Object.values(l).some(x => Object.values(x.from?.parts ?? {}).some(id => ids.has(id))) ? Object.fromEntries(Object.entries(l).map(([k, x]) => [k, x.from?.parts ? { ...x, from: { ...x.from, parts: Object.fromEntries(Object.entries(x.from.parts).filter(([, id]) => !ids.has(id))) } } : x])) : l);
  return { ...p, blocks: without(p.blocks), pucks: without(p.pucks) };
}
export const applyEdits: ApplyEdits = (project, edits, pins) => {
  let p = project, lastPins = 0;
  const batch: Batch = { had: new Map(), kinds: new Map(), made: new Set() };
  for (let index = 0; index < edits.length; index++) {
    // Claude sends edits too: a malformed one is a refusal, never a crash.
    try {
      const next = one(p, edits[index]!, pins, batch);
      // Nothing changed: the same object, so that undo gets no empty step.
      if (!same(p, next)) p = next;
      if (edits[index]!.do === 'setPins') lastPins = index;
    } catch (e) {
      return { ok: false, index, reason: e instanceof Refused ? e.message : `This edit is not well formed (${(e as Error).message})` };
    }
  }
  const gone = new Set<string>();
  try {
    if (hasRegions(p)) p = settleFrames(project, p, gone);
    // A frame is what its node shows. One that was just made and has none would be gone without a word.
    const lost = edits.findIndex((e, i) => e.do === 'addPart' && e.as === 'block' && gone.has(e.part.id) && !edits.slice(i).some(x => x.do === 'removeNode' || x.do === 'removePart')), f = lost < 0 ? null : (edits[lost] as { part: Part }).part;
    if (f) return { ok: false, index: lost, reason: `Nothing shows the frame "${f.name}": add a node with "block:${f.id}" in the same step` };
    // Marks on the edge mean nothing without a frame; a puck UI is none.
    for (const l of ['blocks', 'pucks'] as const) if (p[l] !== project[l]) for (const x of Object.values(p[l])) if (x !== get(project[l], x.id) && (l === 'pucks' || !x.region)) { const bad = l === 'pucks' && x.region ? `"${x.name}" is a puck UI: it cannot be a frame` : regionBad(x); if (bad && bad !== (get(project[l], x.id) && regionBad(project[l][x.id]!))) no(bad); }
  } catch (e) { return { ok: false, index: edits.length - 1, reason: (e as Error).message }; }
  p = forgotten(prune(batch.had, p, pins), edits, gone);
  try { sameKinds(batch.kinds, batch.made, p, pins); } catch (e) { return { ok: false, index: lastPins, reason: (e as Error).message }; }
  return { ok: true, project: same(project, p) ? project : p };
};
