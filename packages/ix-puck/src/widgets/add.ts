// A widget from the palette, a widget of one's own, and one that becomes another of its family. Always edits: the nodes stay the truth.
import { libraryPins, restPins, SWAPS, WIDGETS, WRITES } from '@artlux/ix-contracts';
import type { Channel, Edit, Graph, GraphNode, Id, InputValue, Part, Project, Value } from '@artlux/ix-contracts';
import { freshId, freshName, pagesOf, pathOf, right, showing } from '../design.ts';
import { KINDS } from '../layout.ts';
import { onWhom, placing, room } from './room.ts';

/** What stands on the page at once, so that a new one looks like something and not like an empty box. */
const EXAMPLES: Record<string, { name: string; set?: Record<string, Value>; in?: Record<string, InputValue> }> = {
  'radial-menu': { name: 'Menu' }, 'button-ring': { name: 'Buttons', set: { 'Icon 1': 'Play', 'Icon 2': 'Film', 'Icon 3': 'Question' } }, carousel: { name: 'Cards' },
  'arc-slider': { name: 'Volume' }, 'step-ring': { name: 'Level', set: { Min: 1, Max: 5 } }, 'time-ring': { name: 'Year', in: { Marks: { value: '0 Start\n5 Five years\n10 Ten years' } } }, toggle: { name: 'Sound' }, 'xy-pad': { name: 'Position' },
  gauge: { name: 'Level', in: { Value: { value: 0.6 } } }, countdown: { name: 'Time left' }, badges: { name: 'Found', in: { Done: { value: 3 } } },
  card: { name: 'A title', in: { Text: { value: 'A few lines to read. The card grows with its text.' } } }, 'arc-label': { name: 'A title' },
};
export const isWidget = (word: string): boolean => Object.hasOwn(WIDGETS, `artlux/${word}@1`);
const START: Partial<Record<Channel['kind'], Pick<Channel, 'start' | 'min' | 'max'>>> = { number: { start: 0.5, min: 0, max: 1 }, switch: { start: false }, point: { start: { x: 0.5, y: 0.5 } } };

/** Where the next node goes: below the others, where the author finds it. */
export const below = (graph: Graph): [number, number] => { const all = Object.values(graph.nodes), l = all.filter(n => KINDS[n.use]); return l.length ? [Math.min(...l.map(n => n.at[0])), Math.max(...l.map(n => n.at[1])) + 192] : [0, Math.max(0, ...all.map(n => n.at[1])) + 144]; };
/** Without a PuckPage nobody sees anything. */
export function withPage(part: Part, page: string, taken: Record<string, unknown>): Edit[] {
  if (pagesOf(part.graph).page) return [];
  const id = freshId(taken, 'page');
  taken[id] = 0;
  return [...showing(part, id, [right(part.graph) + 432, 0]), ...(page ? [{ do: 'setInput', graph: pathOf(part.id), id, name: 'Page', input: { value: page } } as Edit] : [])];
}
/** A word to the author, where something could not be done as one expects. */
export interface Said { note?: string | undefined }
/** What stands on every page must have room on every page. */
const seenOn = (graph: Graph, page: string): string[] => { const all = pagesOf(graph).names; return page || !all.length ? [page] : all; };
/** A new ring takes the first free place around the puck; what the author has placed stays where it is. */
export function settle(project: Project, graph: Graph, id: Id, node: GraphNode): { node: GraphNode } & Said {
  const all: Graph = { nodes: { ...graph.nodes, [id]: node }, wires: graph.wires }, pages = seenOn(graph, String(node.set?.['On Page'] ?? '')), more = room(project, all, id, pages);
  if (more) return { node: Object.keys(more).length ? { ...node, set: { ...node.set, ...more } } : node };
  const on = onWhom(project, all, id, pages).slice(0, 2).map(s => `"${s}"`).join(' and ');
  return { node, note: `No free place around the puck: "${node.name || 'It'}" ${on ? `lies on ${on}` : 'is in the way of others'}` };
}
/** `into`: a group. */
export function addWidget(project: Project, part: Part, page: string, word: string, into?: Id): { edits: Edit[]; id: Id } & Said {
  const use = `artlux/${word}@1`, { graph } = part, path = pathOf(part.id), like = EXAMPLES[word]!, name = freshName(Object.values(graph.nodes).map(n => n.name ?? ''), like.name), taken: Record<string, unknown> = { ...graph.nodes }, id = freshId(taken, name), edits: Edit[] = [], set: Record<string, Value> = { ...(page && { 'On Page': page }), ...(into !== undefined && { In: into }), ...like.set };
  taken[id] = 0;
  const kind = WRITES[use]; let seen = project;
  if (kind) {
    // It moves something at once: one that does nothing looks broken.
    const c = freshId(project.channels, name), start = word === 'step-ring' ? { start: 1, min: 1, max: 5 } : word === 'time-ring' ? { start: 0, min: 0, max: 10 } : START[kind]!;
    const channel: Channel = { name: freshName(Object.values(project.channels).map(c => c.name), name.toLowerCase()), kind, ...start, of: 'table', write: 'all' }; edits.push({ do: 'setChannel', id: c, channel }); set.Channel = c;
    // Its limits say how much there is to read, and so how large it is.
    seen = { ...project, channels: { ...project.channels, [c]: channel } };
  }
  const node: GraphNode = { use, name, at: below(graph), ...(like.in && { in: like.in }), set };
  const { node: put, note } = settle(seen, graph, id, node);
  edits.push({ do: 'addNode', graph: path, id, node: put }, ...withPage(part, page, taken));
  return { edits, id, note };
}

// ── one of one's own ────────────────────────────────────────────────
/** What stands on the shelf of this PC, for every project: a few nodes, the wires between them, and the channels they name. Plain JSON. */
export interface Kept { format: 1; name: string; nodes: Record<Id, GraphNode>; wires: Graph['wires']; channels: Record<Id, Channel> }
const channelsIn = (n: GraphNode): Id[] => [...(typeof n.set?.Channel === 'string' && n.set.Channel ? [n.set.Channel] : []), ...Object.values(n.in ?? {}).flatMap(v => ('channel' in v ? [v.channel] : []))];
/** With what stands in a chosen group, and with the nodes between them: an LFO that feeds two chosen things comes along. */
export function keep(project: Project, part: Part, ids: readonly Id[]): Kept | null {
  const { nodes, wires } = part.graph, all = new Set(ids.filter(id => nodes[id] && KINDS[nodes[id]!.use]));
  if (!all.size) return null;
  const small = (id: Id) => { const n = nodes[id]; return !!n && !all.has(id) && !/^(in|out|automata)$|^(block|puck):|puck-page@/.test(n.use); };
  for (let n = -1; n !== all.size;) {
    n = all.size;
    for (const [id, x] of Object.entries(nodes)) if (typeof x.set?.In === 'string' && all.has(x.set.In)) all.add(id);
    // What only computes for them, and for nobody else.
    for (const id of Object.keys(nodes)) if (small(id) && !KINDS[nodes[id]!.use]) { const to = wires.filter(w => w.from[0] === id); if (to.length && to.every(w => all.has(w.to[0]))) all.add(id); }
  }
  const list = [...all].sort((a, b) => nodes[a]!.at[1] - nodes[b]!.at[1] || nodes[a]!.at[0] - nodes[b]!.at[0] || (a < b ? -1 : 1)), first = nodes[list[0]!]!, [x0, y0] = first.at, out: Kept['nodes'] = {};
  for (const id of list) { const n = nodes[id]!, { 'On Page': _, In, ...set } = n.set ?? {}; out[id] = { ...n, at: [n.at[0] - x0, n.at[1] - y0], ...(n.set && { set: { ...set, ...(typeof In === 'string' && all.has(In) && { In }) } }) }; }
  const seen = list.filter(id => KINDS[nodes[id]!.use]), alone = seen.filter(id => !(typeof out[id]!.set?.In === 'string'));
  // One thing alone goes where there is room. Several stay to each other as they were.
  if (alone.length === 1 && out[alone[0]!]!.set) { const { Place: _, ...set } = out[alone[0]!]!.set!; out[alone[0]!]!.set = set; }
  const used = [...new Set(list.flatMap(id => channelsIn(nodes[id]!)))].filter(c => Object.hasOwn(project.channels, c)).sort();
  return { format: 1, name: nodes[ids.find(id => nodes[id]) ?? '']?.name || 'Widget', nodes: out, wires: wires.filter(w => all.has(w.from[0]) && all.has(w.to[0])), channels: Object.fromEntries(used.map(c => [c, project.channels[c]!])) };
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** From a file of this PC: it may be of another version, or damaged. The rest is judged by the edits. */
export function isKept(v: unknown): v is Kept {
  return isObj(v) && v.format === 1 && typeof v.name === 'string' && isObj(v.nodes) && Array.isArray(v.wires) && isObj(v.channels) && Object.values(v.nodes).some(n => isObj(n) && KINDS[n.use as string])
    && Object.values(v.nodes).every(n => isObj(n) && typeof n.use === 'string' && Array.isArray(n.at) && typeof n.at[0] === 'number' && typeof n.at[1] === 'number' && (n.set === undefined || isObj(n.set)) && (n.in === undefined || isObj(n.in) && Object.values(n.in).every(isObj)))
    && v.wires.every(w => isObj(w) && Array.isArray(w.from) && Array.isArray(w.to)) && Object.values(v.channels).every(c => isObj(c) && typeof c.name === 'string');
}
/** Why nothing can be kept, for the click on the button. Null: it can. */
export function whyNot(part: Part, ids: readonly Id[]): string | null {
  const { nodes } = part.graph, here = ids.filter(id => nodes[id]);
  if (!here.length) return 'Choose something on the page first';
  return here.some(id => KINDS[nodes[id]!.use]) ? null : 'Only what one sees on a page can be kept';
}
const LIMITS = ['min', 'max', 'unit', 'of', 'write'] as const;
const limits = (c: Channel) => (c.min === undefined && c.max === undefined ? '' : `${c.min ?? '…'} to ${c.max ?? '…'}${c.unit ? ` ${c.unit}` : ''}`);
/** `ids`: what of it one sees, the first one first. */
export function addKept(project: Project, part: Part, page: string, k: Kept, into?: Id): { edits: Edit[]; ids: Id[] } & Said {
  const { graph } = part, path = pathOf(part.id), taken: Record<string, unknown> = { ...graph.nodes }, twin = new Map<Id, Id>(), channel = new Map<Id, Id>(), edits: Edit[] = [], ids: Id[] = [], notes: string[] = [], chans: Record<Id, Channel> = { ...project.channels }, [x0, y0] = below(graph);
  for (const [id, c] of Object.entries(k.channels)) {
    // The same channel is here already: that is why one keeps it. Another one of the same name is not.
    const here = [id, ...Object.keys(chans)].find(x => chans[x]?.kind === c.kind && chans[x]!.name === c.name);
    if (here !== undefined) {
      // It then moves with everything else on this channel: that may be a surprise when it had other limits.
      const is = chans[here]!, now = limits(is), then = limits(c);
      if (LIMITS.some(l => is[l] !== c[l])) notes.push(now === then ? `It uses the channel "${c.name}" that is here already: that one is set up otherwise` : `It uses the channel "${c.name}" that is here already: ${now || 'without limits'}, not ${then || 'without limits'}`);
      channel.set(id, here); continue;
    }
    const to = freshId(chans, id), fresh = { ...c, name: freshName(Object.values(chans).map(c => c.name), c.name) };
    if (fresh.name !== c.name) notes.push(`Here "${c.name}" is another kind of channel: it got its own, "${fresh.name}"`);
    channel.set(id, to); chans[to] = fresh; edits.push({ do: 'setChannel', id: to, channel: fresh });
  }
  for (const id of Object.keys(k.nodes)) { const to = freshId(taken, id.replace(/\d+$/, '') || id); twin.set(id, to); taken[to] = 0; }
  const names = Object.values(graph.nodes).map(n => n.name ?? '');
  for (const [id, n] of Object.entries(k.nodes)) {
    const set = { ...n.set }, on = !!KINDS[n.use], inputs = n.in && Object.fromEntries(Object.entries(n.in).map(([p, v]) => [p, 'channel' in v ? { ...v, channel: channel.get(v.channel) ?? v.channel } : v]));
    if (typeof set.Channel === 'string' && set.Channel) set.Channel = channel.get(set.Channel) ?? set.Channel;
    if (on && page) set['On Page'] = page;
    if (typeof set.In === 'string' && set.In) set.In = twin.get(set.In) ?? ''; else if (on && into !== undefined) set.In = into;
    const name = n.name && KINDS[n.use] === 'group' ? freshName(names, n.name) : n.name;
    if (name) names.push(name);
    if (on) ids.push(twin.get(id)!);
    edits.push({ do: 'addNode', graph: path, id: twin.get(id)!, node: { ...n, ...(name && { name }), at: [x0 + n.at[0], y0 + n.at[1]], ...(inputs && { in: inputs }), ...(Object.keys(set).length && { set }) } });
  }
  // One ring alone finds a place, as a new one does. Several stay to each other as they were.
  if (ids.length === 1) { const e = edits.find(e => e.do === 'addNode' && e.id === ids[0]); if (e?.do === 'addNode') { const s = settle({ ...project, channels: chans }, graph, e.id, e.node); e.node = s.node; if (s.note) notes.push(s.note); } }
  for (const w of k.wires) { const a = twin.get(w.from[0]), b = twin.get(w.to[0]); if (a && b) edits.push({ do: 'connect', graph: path, from: [a, w.from[1]], to: [b, w.to[1]] }); }
  edits.push(...withPage(part, page, taken));
  return { edits, ids, note: notes.join('. ') || undefined };
}

// ── another one of its family ───────────────────────────────────────
export const familyOf = (use: string): string[] => SWAPS.find(l => l.includes(use)) ?? [];
/** *Value* of a Gauge is *Done* of a Countdown. */
const SAME: Record<string, string> = { Value: 'Done', Done: 'Value' };
/** *Between* has no twin in the others: a wire there goes. */
export const lost = (part: Part, id: Id, use: string): string[] => { const n = part.graph.nodes[id]!, out = libraryPins(use, n.set ?? {})?.out ?? []; return [...new Set(part.graph.wires.filter(w => w.from[0] === id && !out.some(q => q.name === w.from[1])).map(w => w.from[1]))]; };
/** Without the place that *Add* or another swap has found for it: the next shape may need less room, and then stands close to the hand again. A place of the author stays. */
function unplaced(project: Project, graph: Graph, id: Id): Record<string, Value> {
  const n = graph.nodes[id]!, set = { ...n.set }, keys = placing(n.use).filter(k => set[k] !== undefined), bare = Object.fromEntries(Object.entries(set).filter(([k]) => !keys.includes(k)));
  if (!keys.length) return set;
  const found = room(project, { nodes: { ...graph.nodes, [id]: { ...n, set: bare } }, wires: graph.wires }, id, seenOn(graph, String(set['On Page'] ?? '')));
  return found && Object.keys(found).length && Object.entries(found).every(([k, v]) => set[k] === v) ? Object.fromEntries(Object.entries(set).filter(([k]) => found[k] === undefined)) : set;
}
/**
 * The same node in another shape: its id, its name, its items, its channel and its wires stay. What the new one cannot show, the pictures of a
 * Carousel, stays in the node too (`restPins`): it is seen again when the shape comes back.
 */
export function swap(project: Project, part: Part, id: Id, use: string): { edits: Edit[] } & Said {
  const { graph } = part, path = pathOf(part.id), n = graph.nodes[id];
  if (!n || n.use === use || !familyOf(n.use).includes(use)) return { edits: [] };
  const set = unplaced(project, graph, id);
  // The length of a slider is no width of a ring.
  if (set.Look === 'Slider') delete set.Size;
  const pins = libraryPins(use, set)!, known = [...pins.set!, ...restPins(use, set)]; for (const k of Object.keys(set)) if (!known.some(s => s.name === k)) delete set[k];
  const input = (p: string) => [p, SAME[p] ?? ''].find(x => pins.in.some(q => q.name === x)), inputs = Object.fromEntries(Object.entries(n.in ?? {}).flatMap(([p, v]) => { const to = input(p); return to ? [[to, v]] : []; }));
  const { in: _, ...rest } = n, { node, note } = settle(project, { nodes: Object.fromEntries(Object.entries(graph.nodes).filter(([k]) => k !== id)), wires: graph.wires }, id, { ...rest, use, ...(Object.keys(set).length && { set }), ...(Object.keys(inputs).length && { in: inputs }) });
  return { note, edits: [{ do: 'removeNode', graph: path, id }, { do: 'addNode', graph: path, id, node }, ...graph.wires.flatMap((w): Edit[] => {
    const from = w.from[0] === id, to = w.to[0] === id;
    if (!from && !to) return [];
    const p = to ? input(w.to[1]) : w.to[1];
    return p === undefined || (from && !pins.out.some(q => q.name === w.from[1])) ? [] : [{ do: 'connect', graph: path, from: w.from, to: [w.to[0], p] }];
  })] };
}
