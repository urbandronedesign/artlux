// What the designer does to a project, as edits: the nodes stay the truth, and this is a second view of the same patch. No page and no state.
import { FORMAT, hasItems, itemsOf, NEW_FADE } from '@artlux/ix-contracts';
import type { Channel, Edit, Graph, GraphNode, Id, Machine, Part, PinRef, Point, Project, State } from '@artlux/ix-contracts';
import { arrange, BAND_MM, isRing, KINDS, origin, PAGE, pageNode, polar, RING_HALF, thingsOf, touches } from './layout.ts';
import type { Thing } from './layout.ts';
import { sizeAt } from './widgets/size.ts';

const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const round = (v: number) => Math.round(v * 10) / 10 + 0;
export const pathOf = (part: Id) => `puck:${part}`;
/** An id of letters and digits that is free here. */
export function freshId(taken: Record<string, unknown>, name: string): Id {
  const base = name.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').replace(/^[^A-Za-z]+/, '').toLowerCase().slice(0, 24) || 'node';
  let id = base;
  for (let n = 2; Object.hasOwn(taken, id); n++) id = `${base}${n}`;
  return id;
}
export function freshName(taken: Iterable<string>, base: string): string { const all = new Set(taken); let name = base; for (let n = 2; all.has(name); n++) name = `${base} ${n}`; return name; }

// ── pages ───────────────────────────────────────────────────────────
/** What says which page is shown: the states of the Automata wired to the PuckPage, or a name written there. */
export interface Pages { names: string[]; page?: Id; machine?: { node: Id; machine: Machine } }
export function pagesOf(graph: Graph): Pages {
  const page = pageNode(graph), wire = page === undefined ? undefined : graph.wires.find(w => w.to[0] === page && w.to[1] === 'Page'), from = wire && own(graph.nodes, wire.from[0]), machine = wire?.from[1] === 'State' && from?.machine ? { node: wire.from[0], machine: from.machine } : undefined;
  const states = machine ? Object.entries(machine.machine.states).sort(([a, s], [b, z]) => s.at[0] - z.at[0] || s.at[1] - z.at[1] || cmp(a, b)).map(([, s]) => s.name) : [];
  const set = page === undefined ? undefined : own(graph.nodes[page]!.in, 'Page'), written = !wire && set && 'value' in set && typeof set.value === 'string' ? [set.value] : [];
  const named = Object.values(graph.nodes).filter(n => KINDS[n.use]).map(n => n.set?.['On Page']).filter((x): x is string => typeof x === 'string' && x !== '').sort(cmp);
  const names = [...new Set([...states, ...written, ...named])];
  return { names: names.length ? names : [''], ...(page !== undefined && { page }), ...(machine && { machine }) };
}
const onPage = (graph: Graph, page: string) => Object.entries(graph.nodes).filter(([, n]) => KINDS[n.use] && n.set?.['On Page'] === page).map(([id]) => id).sort(cmp);
export const right = (graph: Graph) => Object.values(graph.nodes).reduce((m, n) => Math.max(m, n.at[0]), 0), low = (graph: Graph) => Object.values(graph.nodes).reduce((m, n) => Math.max(m, n.at[1]), 0);

/** The PuckPages that fall back on this page. */
const fallsBack = (part: Part, page: string, value: string) => Object.entries(part.graph.nodes).filter(([, n]) => n.use === PAGE && n.set?.Otherwise === page).map(([id]): Edit => ({ do: 'setSetting', graph: pathOf(part.id), id, name: 'Otherwise', value }));

/** One more page. A puck UI that has a single one gets an Automata: its states are the pages, and arrows go between them. */
export function addPage(part: Part): { edits: Edit[]; page: string } {
  const { graph } = part, graphPath = pathOf(part.id), p = pagesOf(graph), page = freshName(p.names, `Page ${p.names.filter(Boolean).length + 1}`);
  if (p.machine) { const { node, machine } = p.machine, at = Math.max(...Object.values(machine.states).map(s => s.at[0])) + 208; return { page, edits: [{ do: 'addState', machine: { graph: graphPath, node }, id: freshId(machine.states, page), state: { name: page, at: [at, 48] } }] }; }
  const first = p.names[0] || 'Page 1', name = page === first ? 'Page 2' : page, node = freshId(graph.nodes, 'pages'), pageId = p.page ?? freshId({ ...graph.nodes, [node]: 0 }, 'page'), old = p.page === undefined ? undefined : graph.nodes[p.page]!, edits: Edit[] = [];
  const states: Record<Id, State> = { page1: { name: first, at: [0, 48] }, page2: { name, at: [208, 48] } };
  edits.push({ do: 'addNode', graph: graphPath, id: node, node: { use: 'automata', name: freshName(Object.values(graph.nodes).map(n => n.name ?? ''), 'Pages'), at: old ? [old.at[0] - 440, old.at[1] + 240] : [right(graph) + 216, 0], machine: { first: 'page1', states, arrows: [] } } });
  if (!old) edits.push(...showing(part, pageId, [right(graph) + 648, 0]));
  edits.push({ do: 'connect', graph: graphPath, from: [node, 'State'], to: [pageId, 'Page'] });
  return { edits, page: name };
}
/** A PuckPage, wired to the way out of the puck UI. */
export function showing(part: Part, id: Id, at: [number, number]): Edit[] {
  const graph = pathOf(part.id), out = Object.entries(part.graph.nodes).find(([, n]) => n.use === 'out')?.[0], pin = part.outputs.find(o => o.kind === 'picture')?.name;
  return [{ do: 'addNode', graph, id, node: { use: PAGE, at } }, ...(out !== undefined && pin !== undefined ? [{ do: 'connect', graph, from: [id, 'Puck UI'], to: [out, pin] } as Edit] : [])];
}
/** The things of the page keep it: they name it, so they are changed with it. */
export function renamePage(part: Part, from: string, to: string): Edit[] {
  const graph = pathOf(part.id), p = pagesOf(part.graph), state = p.machine && Object.entries(p.machine.machine.states).find(([, s]) => s.name === from)?.[0], written = p.page !== undefined && !p.machine && own(part.graph.nodes[p.page]!.in, 'Page');
  return [...(state !== undefined ? [{ do: 'changeState', machine: { graph, node: p.machine!.node }, id: state, change: { name: to } } as Edit] : []), ...(written && 'value' in written && written.value === from ? [{ do: 'setInput', graph, id: p.page!, name: 'Page', input: { value: to } } as Edit] : []),
    ...onPage(part.graph, from).map((id): Edit => ({ do: 'setSetting', graph, id, name: 'On Page', value: to })), ...fallsBack(part, from, to)];
}
/** With what stands only on it. */
export function removePage(part: Part, page: string): Edit[] {
  const graph = pathOf(part.id), p = pagesOf(part.graph), state = p.machine && Object.entries(p.machine.machine.states).find(([, s]) => s.name === page)?.[0], m = p.machine;
  const next = m && state !== undefined && m.machine.first === state ? Object.keys(m.machine.states).sort(cmp).find(s => s !== state) : undefined;
  const stays = state !== undefined && Object.keys(m!.machine.states).length === 1;   // the last state is never taken away
  return [...onPage(part.graph, page).map((id): Edit => ({ do: 'removeNode', graph, id })), ...(stays ? [] : fallsBack(part, page, '')), ...(next !== undefined ? [{ do: 'setFirst', machine: { graph, node: m!.node }, id: next } as Edit] : []), ...(state !== undefined && !stays ? [{ do: 'removeState', machine: { graph, node: m!.node }, id: state } as Edit] : [])];
}

// ── things ──────────────────────────────────────────────────────────
export type NewThing = 'button' | 'dial' | 'slider' | 'label' | 'picture';
const USE: Record<NewThing, string> = { button: 'artlux/button@1', dial: 'artlux/dial@1', slider: 'artlux/dial@1', label: 'artlux/label@1', picture: 'artlux/picture@1' }, NAME: Record<NewThing, string> = { button: 'Button', dial: 'Dial', slider: 'Slider', label: 'Text', picture: 'Picture' };
/** `into`: a group. */
export function addThing(project: Project, part: Part, page: string, what: NewThing, into?: Id): { edits: Edit[]; id: Id } {
  const { graph } = part, path = pathOf(part.id), names = Object.values(graph.nodes).map(n => n.name ?? ''), name = freshName(names, NAME[what]), id = freshId(graph.nodes, name), edits: Edit[] = [], set: NonNullable<GraphNode['set']> = {};
  if (page) set['On Page'] = page;
  if (into !== undefined) set.In = into;
  if (what === 'slider') set.Look = 'Slider';
  // Under a new text there may be a bright map. Older ones have no plate, and stay as they are.
  if (what === 'label') set.Plate = true;
  if (what === 'dial' || what === 'slider') {
    // It turns something at once: a dial that does nothing looks broken.
    const channel = freshId(project.channels, name), c: Channel = { name: freshName(Object.values(project.channels).map(c => c.name), name.toLowerCase()), kind: 'number', start: 0, min: 0, max: 1, of: 'table', write: 'all' };
    edits.push({ do: 'setChannel', id: channel, channel: c }); set.Channel = channel;
    // What the author has placed stays; a new ring goes where it touches none of it.
    const placed = arrange(thingsOf(project, graph, page)).filter(t => t.placed), first = BAND_MM + RING_HALF + 1;
    if (what === 'dial' && placed.length) for (let r = first; r <= 150; r += 5) if (placed.every(t => !touches({ x: 0, y: 0, w: 2 * r, h: 2 * r, band: RING_HALF }, t, 2))) { if (r > first) set.Size = 2 * r; break; }
  }
  const column = Object.values(graph.nodes).filter(n => KINDS[n.use]), x = column.length ? Math.min(...column.map(n => n.at[0])) : 0, y = column.length ? Math.max(...column.map(n => n.at[1])) + 144 : low(graph) + 144;
  // The patch is not laid out by hand here: below the others, where the author finds it.
  edits.push({ do: 'addNode', graph: path, id, node: { use: USE[what], name, at: [x, y], ...(Object.keys(set).length && { set }) } });
  if (!pagesOf(graph).page) edits.push(...showing(part, freshId({ ...graph.nodes, [id]: 0 }, 'page'), [right(graph) + 216, 0]), ...(page ? [{ do: 'setInput', graph: path, id: freshId({ ...graph.nodes, [id]: 0 }, 'page'), name: 'Page', input: { value: page } } as Edit] : []));
  return { edits, id };
}
/** A first puck UI: one page with one button, on the table. */
export function addPuckUI(project: Project): { edits: Edit[]; part: Id } {
  const name = freshName(Object.values(project.pucks).map(p => p.name), 'PuckUI').replace(' ', ''), id = freshId(project.pucks, name), root = project.root.nodes, node = freshId(root, id);
  // Beside one that is for every puck, a second one is for puck 2. The next one is for the third puck to choose from.
  const taken = Object.values(root).filter(n => n.use.startsWith('puck:')).map(n => n.puck), puck = !taken.includes(undefined) && !(taken.includes(1) && taken.includes(2)) ? undefined : ([2, 3] as const).find(p => !taken.includes(p));
  const edits: Edit[] = [{ do: 'addPart', as: 'puck', part: { format: FORMAT, id, name, inputs: [], outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }], graph: {
    nodes: { in: { use: 'in', at: [0, 0] }, start: { use: USE.button, name: 'Start', at: [0, 104], set: { 'On Page': 'Menu' } }, page: { use: PAGE, at: [216, 104], in: { Page: { value: 'Menu' } } }, out: { use: 'out', at: [432, 48] } },
    wires: [{ from: ['start', 'Pressed'], to: ['out', 'Start'] }, { from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } }, { do: 'addNode', graph: 'root', id: node, node: { use: pathOf(id), at: [0, low(project.root) + 144], ...(puck && { puck }) } }];
  const table = Object.keys(root).sort(cmp).find(t => root[t]!.use === 'artlux/table@1');
  // The table keeps several wires here, one for each puck UI.
  if (table !== undefined) edits.push({ do: 'connect', graph: 'root', from: [node, 'Puck UI'], to: [table, 'Puck UI'] });
  return { edits, part: id };
}

/**
 * Where a button leads: an arrow between two pages, with a word that the button gives. Nothing here that is not on the canvas too.
 * Null: it leads to no page, or not to one that is as simple as that. `pin`: which of its events; of a menu, the name of the item.
 */
export function leadsTo(graph: Graph, button: Id, pin = 'Pressed'): string | null {
  const m = pagesOf(graph).machine, words = m && graph.wires.filter(w => w.from[0] === button && w.from[1] === pin && w.to[0] === m.node).map(w => w.to[1]), a = m?.machine.arrows.find(a => 'word' in a.when && words!.includes(a.when.word));
  return a ? m!.machine.states[a.to]?.name ?? null : null;
}
/** What leads to this page, by the name one reads: a button, or an item of a menu. */
export const leadingTo = (graph: Graph, page: string): string[] => Object.entries(graph.nodes).filter(([, n]) => KINDS[n.use]).sort(([a], [b]) => cmp(a, b)).flatMap(([id, n]) => (hasItems(n.use) ? itemsOf(n.set?.Items).items : ['Pressed']).filter(pin => n.set?.['On Page'] !== page && leadsTo(graph, id, pin) === page).map(pin => (pin === 'Pressed' ? n.name ?? 'Button' : pin)));
export function leadTo(part: Part, button: Id, page: string | null, pin = 'Pressed'): Edit[] {
  const { graph } = part, path = pathOf(part.id), m = pagesOf(graph).machine, n = own(graph.nodes, button);
  if (!m || !n) return [];
  const { machine, node } = m, at = { graph: path, node }, states = Object.entries(machine.states).sort(([a], [b]) => cmp(a, b)), to = states.find(([, s]) => s.name === page)?.[0], here = n.set?.['On Page'], edits: Edit[] = [];
  const mine = graph.wires.filter(w => w.from[0] === button && w.from[1] === pin && w.to[0] === node), shared = mine.filter(w => graph.wires.some(o => o !== w && o.to[0] === node && o.to[1] === w.to[1]));
  // A word that another one says too stays with that one: this one gets a word of its own.
  for (const { from, to } of shared) edits.push({ do: 'disconnect', graph: path, from, to });
  const wired = mine.filter(w => !shared.includes(w)).map(w => w.to[1]), taken = new Set(machine.arrows.flatMap(a => ('word' in a.when ? [a.when.word] : [])));
  let word = wired[0];
  for (const a of machine.arrows) if ('word' in a.when && wired.includes(a.when.word)) edits.push({ do: 'removeArrow', machine: at, id: a.id });
  // The last arrow with a word takes its input with it, and so the wire. Then both are made again.
  if (to === undefined) return edits;
  if (word === undefined) { const base = freshId({}, pin === 'Pressed' ? n.name ?? 'go' : pin); word = base; for (let k = 2; taken.has(word); k++) word = `${base}${k}`; }
  const ids: Record<string, unknown> = Object.fromEntries(machine.arrows.map(a => [a.id, 0]));
  for (const [from, s] of states) { if (from === to || (here && s.name !== here)) continue; const id = freshId(ids, 'to'); ids[id] = 0; edits.push({ do: 'addArrow', machine: at, arrow: { id, from, to, when: { word }, fade: NEW_FADE } }); }
  if (!edits.some(e => e.do === 'addArrow')) return [];
  const wire: { from: PinRef; to: PinRef } = { from: [button, pin], to: [node, word] };
  edits.push({ do: 'connect', graph: path, ...wire });
  return edits;
}

/**
 * Another text on one item of a menu. Its wires, its sign and its picture go with it (`applyEdits` sees to that); a channel that begins with this item goes on beginning with it.
 * A text: it cannot be called that, and why.
 */
export function renameItem(project: Project, part: Part, node: Id, item: string, to: string): Edit[] | string {
  const n = own(part.graph.nodes, node), text = to.trim(), { items } = itemsOf(n?.set?.Items);
  if (!n || !text || text === item || !items.includes(item)) return [];
  const after = items.map(i => (i === item ? text : i)), { wrong } = itemsOf(after.join('\n')), id = n.set?.Channel, c = typeof id === 'string' ? own(project.channels, id) : undefined;
  return wrong ?? [{ do: 'setSetting', graph: pathOf(part.id), id: node, name: 'Items', value: after.join('\n') }, ...(c?.kind === 'text' && c.start === item ? [{ do: 'setChannel', id: id as Id, channel: { ...c, start: text } } as Edit] : [])];
}

// ── what is locked ──────────────────────────────────────────────────
/** All that stands in these, at any depth, and these. */
export const within = (of: (id: Id) => Id | undefined, all: readonly Id[], ids: readonly Id[]): Id[] => all.filter(id => { for (let g: Id | undefined = id, k = 0; g !== undefined && k < 9; g = of(g), k++) if (ids.includes(g)) return true; return false; });
/** `still`: is not changed, by no key and no drag: what is locked, and what stands in it. `stays`: is not removed either, for something in it is locked. */
export function locks(things: readonly Thing[], locked: readonly Id[]): { still: Id[]; stays: Id[] } {
  const of = (id: Id) => things.find(t => t.node === id)?.in, still = within(of, things.map(t => t.node), locked), stays = new Set(still);
  for (const id of still) for (let g = of(id), k = 0; g !== undefined && k < 9; g = of(g), k++) stays.add(g);
  return { still, stays: [...stays] };
}

// ── places and sizes ────────────────────────────────────────────────
const placeEdit = (graph: string, id: Id, x: number, y: number): Edit => ({ do: 'setSetting', graph, id, name: 'Place', value: { x: round(x), y: round(y) } });
/**
 * Moves what is chosen. The first time somebody moves a thing by hand, the others get the places where they are seen now:
 * they would otherwise make room and jump about while one drags. Not a hidden one: it takes no room, and finds a place when it is shown.
 * What stands in a row or around the puck has no place of its own: moving only that changes nothing, and so nothing of the others.
 */
export function move(part: Id, things: readonly Thing[], chosen: readonly Id[], dx: number, dy: number): Edit[] {
  const of = (t: Thing | undefined) => t?.group?.layout, parent = (t: Thing) => things.find(g => g.node === t.in), moves = (t: Thing): boolean => chosen.includes(t.node);
  const able = things.filter(t => !isRing(t) && of(t) !== 'Ring' && of(t) !== 'Arc' && [undefined, 'Free'].includes(of(parent(t))));
  if (chosen.length && !able.some(moves)) return [];
  return able.filter(t => moves(t) || (!t.placed && !t.hidden && of(t) !== 'Free')).map(t => {
    // A free group takes its things with it: only its own place changes, and theirs are counted from there.
    const g = parent(t), on = moves(t) && !(g && moves(g)), o = origin(things, t.in), from = of(t) === 'Free' || t.placed ? t.own : { x: t.x - o.x, y: t.y - o.y };
    let x = from.x + (on ? dx : 0), y = from.y + (on ? dy : 0);
    if (round(x) === 0 && round(y) === 0) y = 0.1;
    return placeEdit(pathOf(part), t.node, x, y);
  });
}
/**
 * Puts things into a group, takes them out, or gives them another place in the order. The order is that of the patch, from the top down, so there it changes too:
 * the nodes exchange their places. `before`: null = at the end. `things`: how it is seen now; what leaves a group stays where one sees it.
 */
export function regroup(part: Part, things: readonly Thing[], ids: readonly Id[], into: Id | null, before: Id | null): Edit[] {
  const { graph } = part, path = pathOf(part.id), all = things.map(t => t.node), group = into === null ? undefined : things.find(t => t.node === into && t.group), edits: Edit[] = [];
  // A group cannot stand in itself.
  for (let g: Id | undefined = into ?? undefined, k = 0; g !== undefined && k < 9; g = things.find(t => t.node === g)?.in, k++) if (ids.includes(g)) return [];
  const moving = all.filter(id => ids.includes(id)), rest = all.filter(id => !ids.includes(id)), last = rest.filter(id => things.find(t => t.node === id)!.in === (into ?? undefined)).at(-1) ?? into, i = before !== null && rest.includes(before) ? rest.indexOf(before) : last !== null ? rest.indexOf(last) + 1 : rest.length, order = [...rest.slice(0, i), ...moving, ...rest.slice(i)];
  if (order.some((id, k) => id !== all[k])) {
    const at = all.map(id => graph.nodes[id]!.at);
    // Two nodes in one place have no order: then each one a little lower.
    for (let k = 1; k < at.length; k++) if (at[k]![1] < at[k - 1]![1] || (at[k]![1] === at[k - 1]![1] && at[k]![0] <= at[k - 1]![0])) at[k] = [at[k]![0], at[k - 1]![1] + 24];
    order.forEach((id, k) => { const was = graph.nodes[id]!.at; if (was[0] !== at[k]![0] || was[1] !== at[k]![1]) edits.push({ do: 'moveNode', graph: path, id, at: at[k]! }); });
  }
  const placed = things.some(t => t.placed && !t.in);
  for (const id of moving) {
    const t = things.find(t => t.node === id)!;
    if ((t.in ?? null) === into) continue;
    edits.push({ do: 'setSetting', graph: path, id, name: 'In', value: into ?? '' });
    if (isRing(t) || t.group?.layout === 'Ring' || t.group?.layout === 'Arc' || (group && group.group!.layout !== 'Free')) continue;
    const g = origin(things, group?.node);
    edits.push(group || placed ? placeEdit(path, id, t.x - g.x || 0.1, t.y - g.y) : placeEdit(path, id, 0, 0));
  }
  return edits;
}
/** A group around what is chosen, in the way that changes least: beside each other, above each other, or around the puck. */
export function addGroup(part: Part, page: string, layout: NonNullable<Thing['group']>['layout'], things: readonly Thing[], chosen: readonly Id[]): { edits: Edit[]; id: Id } {
  const { graph } = part, l = things.filter(t => chosen.includes(t.node) && !isRing(t)), id = freshId(graph.nodes, 'group'), first = l[0] ?? things[0], at = first ? graph.nodes[first.node]!.at : [0, low(graph) + 144] as const, up = l[0]?.in, within = things.find(t => t.node === up)?.group?.layout;
  const mid = l.length ? { x: round((Math.min(...l.map(t => t.x)) + Math.max(...l.map(t => t.x))) / 2), y: round((Math.min(...l.map(t => t.y)) + Math.max(...l.map(t => t.y))) / 2) } : { x: 0, y: 0 }, box = layout === 'Row' || layout === 'Stack', nests = up !== undefined && (box || (layout === 'Free' && within === 'Free')), o = nests ? origin(things, up) : { x: 0, y: 0 };
  // As long or as high as it will be. What was placed far apart comes together, and there something else may stand: then the nearest place where nothing does.
  const row = layout === 'Row', sum = (k: 'w' | 'h') => l.reduce((s, t) => s + t[k] + GAP, -GAP), most = (k: 'w' | 'h') => Math.max(...l.map(t => t[k])), size = { w: row ? sum('w') : most('w'), h: row ? most('h') : sum('h') }, inside = [...l.map(t => t.node), up];
  if (box && l.length) Object.assign(mid, freeNear(mid, size, things.filter(t => !t.group && !t.hidden && !inside.includes(t.node) && (!nests || within === 'Free' || t.in !== up))));
  return { id, edits: [{ do: 'addNode', graph: pathOf(part.id), id, node: { use: 'artlux/group@1', name: freshName(Object.values(graph.nodes).map(n => n.name ?? ''), 'Group'), at: [at[0] - 216, at[1]], set: { ...(page && { 'On Page': page }), Layout: layout, ...(nests && { In: up }), ...(box && l.some(t => t.placed) && { Place: { x: round(mid.x - o.x) || 0.1, y: round(mid.y - o.y) } }) } } },
    ...l.map((t): Edit => ({ do: 'setSetting', graph: pathOf(part.id), id: t.node, name: 'In', value: id })), ...(layout === 'Free' ? l.map(t => placeEdit(pathOf(part.id), t.node, t.x - o.x || 0.1, t.y - o.y)) : [])] };
}
/** Between the things of a row, when nobody has said otherwise. */
const GAP = 5;
/** The place nearest to this one where a box of that size touches nothing and leaves the hand on the puck its room. None within half a metre: where it was asked for. */
function freeNear(at: Point, size: { w: number; h: number }, others: readonly Thing[]): Point {
  const clear = (p: Point) => Math.hypot(Math.max(0, Math.abs(p.x) - size.w / 2), Math.max(0, Math.abs(p.y) - size.h / 2)) >= BAND_MM && !others.some(o => touches(o, { ...p, ...size }, 1));
  for (let far = 0; far <= 500; far += 3) for (let k = 0, n = far ? 24 : 1; k < n; k++) { const q = polar(far, k * 360 / n), p = { x: round(at.x + q.x), y: round(at.y + q.y) }; if (clear(p)) return p; }
  return at;
}
/** By an angle and a distance from the puck, as one speaks of it. */
export function placeAt(part: Id, things: readonly Thing[], node: Id, angle: number, distance: number): Edit[] {
  const t = things.find(t => t.node === node), p = polar(Math.max(0, distance), angle);
  return t ? move(part, things, [node], p.x - t.x, p.y - t.y) : [];
}
export const automatic = (part: Id, things: readonly Thing[], chosen: readonly Id[]): Edit[] => things.filter(t => t.placed && chosen.includes(t.node)).map(t => placeEdit(pathOf(part), t.node, 0, 0));
/** A corner is pulled: `want` is where the hand is then, from the middle of the thing, in mm; of a ring its outer edge, from the puck. The size that comes nearest to the hand. */
export function resize(part: Id, project: Project, t: Thing, want: Point): Edit[] {
  const node = project.pucks[part]!.graph.nodes[t.node]!, value = sizeAt(project, t, node, { x: Math.abs(want.x), y: Math.abs(want.y) });
  return value === null || node.set?.Size === value ? [] : [{ do: 'setSetting', graph: pathOf(part), id: t.node, name: 'Size', value }];
}

/** Lines that say what caught it: a ring of this radius, a ray at this angle, a line through this x or y. */
export interface Guide { ring?: number; ray?: number; x?: number; y?: number }
const CATCH = 2.5, RING = 20, RAY = 15;
/** Its middle and its edges with those of the others first: a row of buttons is what one wants most often. Then rings and rays around the puck. */
export function snap(t: Pick<Thing, 'w' | 'h'>, x: number, y: number, others: readonly Thing[]): { x: number; y: number; guides: Guide[] } {
  const line = (v: number, half: number, all: { at: number; half: number }[]) => {
    let best: { d: number; to: number; at: number } | null = null;
    const look = (mine: number, at: number) => { const d = at - (v + mine); if (Math.abs(d) <= CATCH && (!best || Math.abs(d) < Math.abs(best.d) - 0.01)) best = { d, to: v + d, at }; };
    for (const o of all) { look(0, o.at); look(-half, o.at - o.half); look(half, o.at + o.half); }
    return best as { d: number; to: number; at: number } | null;
  };
  const boxes = others.filter(o => !isRing(o)), h = line(x, t.w / 2, [{ at: 0, half: t.w / 2 }, ...boxes.map(o => ({ at: o.x, half: o.w / 2 }))]), v = line(y, t.h / 2, [{ at: 0, half: t.h / 2 }, ...boxes.map(o => ({ at: o.y, half: o.h / 2 }))]);
  if (h && v) return { x: h.to, y: v.to, guides: [{ x: h.at }, { y: v.at }] };
  const r = Math.hypot(x, y), rings = [Math.round(r / RING) * RING, ...boxes.map(o => Math.hypot(o.x, o.y))].filter(a => a >= BAND_MM && Math.abs(a - r) <= CATCH).sort((a, b) => Math.abs(a - r) - Math.abs(b - r)), ring = rings[0];
  if (h || v) {
    // On that line, where the ring crosses it.
    const on = h ? h.to : v!.to, side = h ? y : x, cross = ring !== undefined && ring > Math.abs(on) ? Math.sign(side) * Math.sqrt(ring * ring - on * on) : null, c = cross !== null && Math.abs(cross - side) <= CATCH ? cross : null;
    return { x: h ? h.to : c ?? x, y: v ? v.to : c ?? y, guides: [h ? { x: h.at } : { y: v!.at }, ...(c !== null ? [{ ring: ring! }] : [])] };
  }
  const degrees = Math.atan2(x, -y) * 180 / Math.PI, ray = Math.round(degrees / RAY) * RAY, caught = r > PUCKED && Math.abs(degrees - ray) * Math.PI / 180 * r <= CATCH, a = (caught ? ray : degrees) * Math.PI / 180, to = ring ?? r;
  return { x: Math.sin(a) * to, y: -Math.cos(a) * to, guides: [...(ring !== undefined ? [{ ring }] : []), ...(caught ? [{ ray }] : [])] };
}
const PUCKED = 20;

// ── the clipboard: the same words as the canvas, so a button can go from one to the other ──
export const CLIP = 'application/x-artlux-nodes';
export interface Clip { nodes: Record<Id, GraphNode>; wires: Graph['wires'] }
/** A group takes with it all that stands in it, at any depth. */
export const copy = (graph: Graph, ids: readonly Id[]): Clip => { const nodes = Object.fromEntries(within(id => { const g = own(graph.nodes, id)?.set?.In; return typeof g === 'string' && g !== '' ? g : undefined; }, Object.keys(graph.nodes), ids).sort(cmp).map(id => [id, graph.nodes[id]!])); return { nodes, wires: [] }; };
/** Only what stands on a page. It comes beside the first one, on the page one looks at. `ids`: to be chosen then; what came in a group is not among them. */
export function paste(part: Part, page: string, clip: unknown, things: readonly Thing[]): { edits: Edit[]; ids: Id[] } {
  const from = clip && typeof clip === 'object' && 'nodes' in clip && clip.nodes && typeof clip.nodes === 'object' ? Object.entries(clip.nodes as Record<string, GraphNode>).filter(([, n]) => n && typeof n === 'object' && KINDS[n.use] && Array.isArray(n.at)) : [], brought = new Set(from.map(([id]) => id));
  const twin = new Map<Id, Id>(), taken: Record<string, unknown> = { ...part.graph.nodes }, edits: Edit[] = [], ids: Id[] = [], solid = [...things];
  for (const [old, n] of from) {
    const id = freshId(taken, old.replace(/\d+$/, '') || old), at = n.set?.Place, set = { ...n.set };
    if (page) set['On Page'] = page;
    // A place in a group that comes too is counted from there, and goes with it.
    const up = typeof set.In === 'string' ? set.In : '', o = origin(things, up);
    if (!brought.has(up) && at && typeof at === 'object' && 'x' in at && (at.x || at.y)) { let { x, y } = at as Point; const w = { ...(things.find(t => t.node === old) ?? { w: 22, h: 22 }) }; for (let k = 0; k < 40 && solid.some(t => !t.hidden && touches(t, { ...w, x: x + o.x, y: y + o.y })); k++) { x += 6; y += 6; } set.Place = { x: round(x), y: round(y) }; solid.push({ ...solid[0]!, ...w, hidden: false, x: x + o.x, y: y + o.y }); }
    taken[id] = 0; if (!brought.has(up)) ids.push(id); twin.set(old, id);
    edits.push({ do: 'addNode', graph: pathOf(part.id), id, node: { ...n, at: [n.at[0] + 24, n.at[1] + 24], set } });
  }
  // What was copied with its group stands in the copy of it; else beside the first one, in the same group, when that is here.
  for (const e of edits) if (e.do === 'addNode' && typeof e.node.set?.In === 'string') { const g = twin.get(e.node.set.In) ?? (things.some(t => t.node === e.node.set!.In) ? e.node.set.In as Id : ''); e.node = { ...e.node, set: { ...e.node.set, In: g } }; }
  return { edits, ids };
}
