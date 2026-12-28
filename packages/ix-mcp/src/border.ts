// What an assistant may never do, whoever the host is, and what is shown of its words. Without anything that needs Node: the window asks the same questions again before *Accept*.
import { inputOf, LIBRARY, libraryPins, SHADER, SHADER_MATERIAL, THREE_CODE, wiresInto } from '@artlux/ix-contracts';
import type { Graph, Id, Output, PinRef, Project } from '@artlux/ix-contracts';
import { applyEdits, graphAt, graphs, nodeName, pinsOfNode } from '@artlux/ix-project';

export const HERE = '127.0.0.1';
/** The same whatever the order of the fields. */
const print = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';
type Screen = Extract<Output, { kind: 'screen' }>;
/** Where the light of a projector falls, and which part of a picture it is. The name of an object, and if it is shown, are not that. */
const fitted = (s: Screen) => print([s.mapping, s.picture, s.calibrated, s.pieces?.map(({ name: _n, hidden: _h, input: _i, ...place }) => place)]);
/** Every object reads the input it read. One that is alone on the input of its own name takes that along when it is called otherwise. */
const readsSame = (a: Screen, b: Screen) => { const alone = (s: Screen, i: number) => { const p = s.pieces![i]!; return inputOf(p) === p.name && s.pieces!.every((x, k) => k === i || inputOf(x) !== p.name); }; return (a.pieces ?? []).every((p, i) => inputOf(p) === inputOf(b.pieces![i]!) || (alone(a, i) && alone(b, i))); };
/** Also what `edit` and `find` answer. */
export const ADDS_SENDER = 'Only the author adds a sender, on the page Outputs with the button + Sender. Tell them which one is missing: NDI or Spout, and its name';
const own = (o: Record<Id, Output>, id: Id) => (Object.hasOwn(o, id) ? o[id] : undefined);

/**
 * Where something is sent belongs to the person in the room: a wrong address reaches the lamps of somebody else. Looked at in the result, not in the edits: removed and made again under
 * the same id is a change too. Null: nothing of it is touched.
 */
export function sending(was: Project, is: Project): string | null {
  // What somebody has fitted by hand, or wired to a real lamp, is not in the piece alone: made again, it would have to be fitted again.
  for (const [id, a] of Object.entries(was.room.outputs)) {
    if (own(is.room.outputs, id)) continue;
    const why = a.kind === 'screen' ? (a.mapping || a.pieces || a.picture || a.calibrated ? 'was fitted to the real wall' : a.ndi ? 'is sent to the network as NDI' : '') : a.kind === 'light' ? (a.host ? 'is a real lamp' : '') : a.kind === 'strip' ? (a.host !== HERE ? 'is a real LED strip' : '') : a.kind === 'sender' ? 'gives its picture to other programs' : '';
    if (why) return `The output "${id}" ${why}, and would be removed. Only the author removes it, in Outputs. Leave it, and tell them if it is not needed any more`;
  }
  for (const [id, b] of Object.entries(is.room.outputs)) {
    const a = own(was.room.outputs, id), q = `The output "${id}"`, yours = 'Only the author changes that, in the app: tell them what you would change';
    if (a === b) continue;
    // Whoever looks at it stands outside of this room, and nobody here sees that they do.
    if (b.kind === 'sender' && a?.kind !== 'sender') return `${q} ${a ? `is a ${a.kind}, and stays one` : 'would be a new sender'}. ${ADDS_SENDER}`;
    if (!a) { if (b.kind === 'strip' && b.host !== HERE) return `${q} is new: its host must be "${HERE}", so that nothing is sent anywhere yet. The author sets the address of the lamps`; /* One that comes with another project has no address yet. */ if (b.kind === 'screen' && b.ndi) return `${q} is new and has "ndi": leave that out. Only the author sends a picture to the network`; if (b.kind === 'light' && b.host !== '') return `${q} would be a new light. Only the author adds one, in Outputs: which lamp it is, and where it is sent, nobody else can know. Tell them what is missing`; continue; }
    if (a.kind !== b.kind) return `${q} is a ${a.kind}, and stays one. Make another output with another id`;
    if (a.kind === 'strip' && b.kind === 'strip') {
      const other = (['host', 'protocol', 'universe', 'channel'] as const).filter(k => a[k] !== b[k]);
      if (other.length) return `${q} would be sent somewhere else (${other.join(', ')}). ${yours}`;
      // Each light more writes three channels more, and other lamps may listen there.
      if (b.count > a.count && a.host !== HERE) return `${q} with ${b.count} lights would write channels it does not write now, which may belong to other lamps. ${yours}`;
    }
    if (a.kind === 'sender' && print(a) !== print(b)) return `${q} gives its picture to other programs, which look for its name: its name, its way and its size stay as they are. ${yours}`;
    // Everybody in the network can look at it.
    if (a.kind === 'screen' && b.kind === 'screen' && !!a.ndi !== !!b.ndi) return `${q} would ${b.ndi ? 'be sent to the network as NDI' : 'no longer be sent as NDI: send "ndi": true along, as it is'}. ${yours}`;
    // Another mode or another number of lamps writes other channels: a head may move, and a fog machine start.
    if (a.kind === 'light' && b.kind === 'light' && print({ ...a, name: '' }) !== print({ ...b, name: '' })) return `${q} is a real lamp: of it only the name can be changed. ${yours}`;
    if (a.kind === 'screen' && b.kind === 'screen' && (fitted(a) !== fitted(b) || !readsSame(a, b))) return `${q} would lose or change its "mapping", "pieces", "picture" or "calibrated", which were fitted to the real wall. Send it as it is. ${yours}`;
  }
  // A real thing lies on their table under this id, and a camera may have learned it.
  for (const id of Object.keys(was.room.objects ?? {})) if (!Object.hasOwn(is.room.objects ?? {}, id)) return `The object "${id}" would be removed. Only the author removes it, below the table in Outputs. Leave it, and tell them if it is not needed any more`;
  const had = was.room.devices ?? {}, has = is.room.devices ?? {};
  if (had !== has) for (const id of new Set([...Object.keys(had), ...Object.keys(has)])) {
    const a = Object.hasOwn(had, id) ? had[id]! : null, b = Object.hasOwn(has, id) ? has[id]! : null;
    // One that came with another project has no address and opens no port: the author gives it one.
    if (print(a) !== print(b) && (a || b && !(b.kind === 'osc' ? b.host === undefined && b.port === undefined && b.listen === undefined : b.way === 'out' && !b.url))) return `The device "${id}" would be ${!b ? 'removed' : !a ? 'new' : 'changed'}. Only the author adds, changes or removes a device, in the app: tell them what is missing`;
  }
  return null;
}

/** Each node that has code of its own, by `<graph>/<node>`. */
export const codesOf = (p: Project) => new Map(graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([id, n]) => ([THREE_CODE, SHADER, SHADER_MATERIAL] as string[]).includes(n.use) && n.set?.Code ? [[`${path}/${id}`, { path, id, use: n.use, code: n.set.Code, name: nodeName(p, n, id) }] as const] : [])));

/** Where the canvas makes an order that counts, and it is another one now: what one input takes as a list, and the page of a puck. `pin`: null for the UI of a puck: the `nodes` of a page stand in another order, or, with `pages`, the pages come in another one. */
export interface Turned { path: string; nodes: Id[]; pin: string | null; name: string; pages?: true }
/** Only what is there before and after is compared: a wire that is new says so itself. `known`: compare only what is in this one too. */
export function reordered(was: Project, is: Project, known = was): Turned[] {
  const out: Turned[] = [];
  if (was === is) return out;
  for (const { path, graph: g } of graphs(is)) {
    const a = graphAt(was, path), k = graphAt(known, path);
    // Also in a graph that is the same: the outputs of a block it uses may come in another order.
    if (!a || !k) continue;
    /** What both have, in the order of each. */
    const both = (x: string[], y: string[], in3: Set<string>): [string[], string[]] => { const s = new Set(x), t = new Set(y); return [x.filter(i => t.has(i) && in3.has(i)), y.filter(i => s.has(i) && in3.has(i))]; }, other = ([x, y]: [string[], string[]]) => x.some((i, n) => i !== y[n]);
    const wire = (from: PinRef) => JSON.stringify(from), ends = new Map<string, PinRef>(), many = new Set<string>();
    for (const w of g.wires) { const e = wire(w.to); if (ends.has(e)) many.add(e); else ends.set(e, w.to); }
    for (const e of many) {
      const to = ends.get(e)!, [node, pin] = to, here = pinsOfNode(is, path, node, libraryPins);
      if (!here?.in.find(x => x.name === pin)?.many) continue;
      const list = (p: Project, q: Graph) => wiresInto(q, to, id => pinsOfNode(p, path, id, libraryPins)?.out.map(x => x.name) ?? []).map(wire);
      if (other(both(list(was, a), list(is, g), new Set(k.wires.filter(w => wire(w.to) === e).map(w => wire(w.from)))))) out.push({ path, nodes: [node], pin, name: nodeName(is, g.nodes[node]!, node) });
    }
    if (!path.startsWith('puck:') || a === g) continue;
    const name = is.pucks[path.slice(5)]?.name ?? path;
    // As `pagesOf` in ix-puck: the states of the Automata on the input Page, from left to right.
    for (const w of g.wires) {
      const id = w.from[0], states = (q: Graph) => Object.entries((Object.hasOwn(q.nodes, id) && q.nodes[id]!.machine?.states) || {}).sort(([i, s], [j, z]) => s.at[0] - z.at[0] || s.at[1] - z.at[1] || (i < j ? -1 : 1)).map(([s]) => s);
      if (w.to[1] === 'Page' && w.from[1] === 'State' && g.nodes[w.to[0]]?.use === 'artlux/puck-page@1' && other(both(states(a), states(g), new Set(states(k))))) out.push({ path, nodes: [id], pin: null, name, pages: true });
    }
    // As `standing` in ix-puck: from the top down, then from the left. What names no page is on each of them.
    const things = (q: Graph) => Object.entries(q.nodes).filter(([, n]) => Object.hasOwn(LIBRARY, n.use) && LIBRARY[n.use]!.set?.some(s => s.name === 'On Page')).sort(([i, m], [j, n]) => m.at[1] - n.at[1] || m.at[0] - n.at[0] || (i < j ? -1 : 1)), on = (q: Graph, page: string | null) => things(q).filter(([, n]) => !n.set?.['On Page'] || n.set['On Page'] === page).map(([id]) => id);
    const pages = [...new Set<string | null>([null, ...things(g).map(([, n]) => String(n.set?.['On Page'] || '') || null)])], moved = new Set<Id>();
    for (const page of pages) { const [x, y] = both(on(a, page), on(g, page), new Set(Object.keys(k.nodes))); x.forEach((id, n) => { if (id !== y[n]) moved.add(id); }); }
    if (moved.size) out.push({ path, nodes: [...moved], pin: null, name });
  }
  return out;
}

/** `why`: its pin is gone (`pin`), the pin is still there (`cut`), or the wire stays and its two ends no longer fit (`kind`). `into`: said by the input. `wires`: so many at this output. `channel`: not a wire, but this channel drove the input. */
export interface Unplugged { pin: string; into: boolean; name: string; why: 'pin' | 'cut' | 'kind'; wires?: number; channel?: Id }
/** Wires, and channels on an input, that no longer do what they did, though both nodes are still there. A wire that goes with its node is not here, nor a pin that only got another name. */
export function unplugged(was: Project, is: Project): Unplugged[] {
  const out: Unplugged[] = [];
  if (was === is) return out;
  for (const { path, graph: a } of graphs(was)) {
    const g = graphAt(is, path);
    if (!g) continue;
    const known = new Map<string, ReturnType<typeof pinsOfNode>>(), pins = (p: Project, id: Id) => { const k = `${p === was}/${id}`; if (!known.has(k)) known.set(k, pinsOfNode(p, path, id, libraryPins)); return known.get(k); };
    const spec = (p: Project, [id, pin]: PinRef, side: 'in' | 'out') => pins(p, id)?.[side].find(x => x.name === pin), same = (x: PinRef, y: PinRef) => x[0] === y[0] && x[1] === y[1], ends = new Map<string, Unplugged>(), there = (id: Id) => Object.hasOwn(g.nodes, id);
    const say = (me: PinRef, into: boolean, why: Unplugged['why']) => { const k = JSON.stringify([into, me]), had = ends.get(k); if (had) had.wires = (had.wires ?? 1) + 1; else { const x: Unplugged = { pin: me[1], into, name: nodeName(was, a.nodes[me[0]]!, me[0]), why }; ends.set(k, x); out.push(x); } };
    // Asked of the piece itself, by plugging it in again, and only where an end is of another sort now.
    const sort = (p: Project, w: { from: PinRef; to: PinRef }) => { const y = spec(p, w.to, 'in'); return print([spec(p, w.from, 'out')?.kind, y?.kind, y?.also, y?.many]); }, fits = (p: Project, w: { from: PinRef; to: PinRef }) => applyEdits(p, [{ do: 'disconnect', graph: path, ...w }, { do: 'connect', graph: path, ...w }], libraryPins).ok, still = new Set(g.wires.map(w => JSON.stringify([w.from, w.to])));
    for (const w of a.wires) {
      if (still.has(JSON.stringify([w.from, w.to]))) { if (sort(was, w) !== sort(is, w) && !fits(is, w) && fits(was, w)) say(w.to, true, 'kind'); continue; }
      if (!there(w.from[0]) || !there(w.to[0])) continue;
      let gone = false;
      for (const [me, side, other, far] of [[w.to, 'in', w.from, 'from'], [w.from, 'out', w.to, 'to']] as const) {
        if (!spec(was, me, side) || spec(is, me, side)) continue;
        const near = far === 'from' ? 'to' : 'from'; gone = true;
        // Under another name, and still wired to the same.
        if (!g.wires.some(x => same(x[far], other) && x[near][0] === me[0] && !spec(was, x[near], side))) say(me, side === 'in', 'pin');
      }
      if (!gone) say(w.to, true, 'cut');
    }
    if (g !== a) for (const [id, n] of Object.entries(a.nodes)) for (const [pin, v] of Object.entries(n.in ?? {})) {
      if (!('channel' in v) || !there(id) || !spec(was, [id, pin], 'in') || spec(is, [id, pin], 'in')) continue;
      if (!Object.entries(g.nodes[id]!.in ?? {}).some(([k, x]) => 'channel' in x && x.channel === v.channel && !spec(was, [id, k], 'in') && spec(is, [id, k], 'in'))) out.push({ pin, into: true, name: nodeName(was, n, id), why: 'pin', channel: v.channel });
    }
  }
  return out;
}

/** A name inside of such a line, in quotes: none of its own can end them early. */
export const called = (s: string): string => `"${plain(s.replace(/["\u201c-\u201f\u00ab\u00bb\uff02]/g, "'"), 40)}"`;

/** One line for a person to read: nothing invisible, nothing that turns the direction of what stands beside it. */
export function plain(s: string, max = 160): string {
  const t = s.replace(/[\s\p{Cc}\p{Zl}\p{Zp}\p{Zs}]+/gu, ' ').replace(/[\p{Cf}\p{Co}\p{Cs}\p{Cn}]/gu, '').replace(/ {2,}/g, ' ').trim(), all = [...t];
  return all.length > max ? `${all.slice(0, max - 1).join('')}…` : t;
}
