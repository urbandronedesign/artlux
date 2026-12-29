// A page that a person can read: how much is on it, which nodes would make a good part, and the part itself. One canvas of 247 nodes had been made by assistants, and nobody understood it.
// Made with the patch command of the canvas (extractBlock), so what an assistant makes and what Ctrl+G makes is the same thing.
import { groupPins, groupsOf, joinPins, libraryPins, LIBRARY } from '@artlux/ix-contracts';
import type { Edit, Graph, GraphNode, Id, Part, Pin, PinRef, PinSpec, Project, Wire } from '@artlux/ix-contracts';
import { applyEdits, extractBlock, freshId, graphAt, graphs, keepOrder, nodeName, nodeSize, over, pinsOfNode, placeItems, splitUse, takes } from '@artlux/ix-project';
import { reordered } from './border.ts';
import { deadWires } from './dead.ts';
import { idFrom } from './mend.ts';
import { id as word, json, line, pin as pinWord, plural, quote, some } from './text.ts';

/** So much is read at one look: the parts on the first page, and the nodes in a part. */
export const FIRST_PAGE = 15, IN_PART = 25, LEVELS = 3;
const NOTE = 'artlux/note@1', EDGE = new Set(['in', 'out', NOTE]);
export const pageSize = (g: Graph): number => Object.values(g.nodes).filter(n => !EDGE.has(n.use)).length;
export const pageLimit = (path: string): number => (path === 'root' ? FIRST_PAGE : IN_PART);

/** What stays where one sees it: the logic, what is played, what goes to the room, the pucks, films and pictures, channels while they are few. */
function stays(g: Graph, k: Id, played: ReadonlySet<Id>, manyChannels = false): boolean {
  const n = g.nodes[k]!, l = LIBRARY[n.use];
  return !!n.machine || EDGE.has(n.use) || played.has(k) || l?.place === 'root' || l?.place === 'puck' || splitUse(n.use)[0] === 'puck' || n.use === 'artlux/channel@1' && !manyChannels || n.use === 'artlux/framedelay@1' || !!l?.set?.some(s => s.kind === 'content');
}
const playedIn = (g: Graph): Set<Id> => { const out = new Set<Id>(), walk = (m: GraphNode['machine']): void => { for (const s of Object.values(m?.states ?? {})) { if (s.play) out.add(s.play); walk(s.inside); } }; for (const n of Object.values(g.nodes)) walk(n.machine); return out; };
/** The nodes a page is made of, without the small ones between them. */
export const stands = (g: Graph): Set<Id> => { const played = playedIn(g); return new Set(Object.keys(g.nodes).filter(k => g.nodes[k]!.use !== NOTE && g.nodes[k]!.use !== 'artlux/channel@1' && (stays(g, k, played) || /^(block|puck):/.test(g.nodes[k]!.use)))); };
/** How many levels stand in a part, itself counted. */
function deep(p: Project, use: string, ring: ReadonlySet<string> = new Set()): number {
  const g = splitUse(use)[0] === 'block' ? graphAt(p, use) : undefined; if (!g || ring.has(use)) return 0;
  const r = new Set([...ring, use]); return 1 + Math.max(0, ...Object.values(g.nodes).map(n => deep(p, n.use, r)));
}
/** How deep a page itself stands, counted from the root. */
function level(p: Project, path: string, ring: ReadonlySet<string> = new Set()): number { if (path === 'root' || splitUse(path)[0] === 'puck' || ring.has(path)) return 0; const r = new Set([...ring, path]); return 1 + Math.max(0, ...graphs(p).filter(g => Object.values(g.graph.nodes).some(n => n.use === path)).map(g => level(p, g.path, r))); }

export interface Cut { name: string; nodes: Id[] }
/** What a wire carries once: a pin, however many read it. */
const src = (r: PinRef) => JSON.stringify(r);
/** So many read the same value that it says nothing about who belongs together: a clock, not a thing. */
const CROWD = 40;
/**
 * Which nodes belong together. Two groups become one where that takes the most pins away for their size, so the cut goes where few wires cross and small maths ends beside what uses it.
 * No loop between the parts that are found here: they may feed each other (ix-contracts patches.ts), but a page reads better from left to right.
 * What a group reaches and which values cross its edge are kept, not looked up again at each step: a page of 2000 nodes is a moment, not ten seconds.
 */
export function cuts(p: Project, path: string): Cut[] {
  const g = graphAt(p, path); if (!g) return [];
  const played = playedIn(g), room = LEVELS - level(p, path), all = Object.keys(g.nodes).sort(), nr = new Map(all.map((k, i) => [k, i])), crowd = all.filter(k => g.nodes[k]!.use === 'artlux/channel@1').length > 5, levels = new Map<string, number>(), depth = (use: string) => { let n = levels.get(use); if (n === undefined) levels.set(use, n = deep(p, use)); return n; }, free = all.flatMap((k, i) => (!stays(g, k, played, crowd) && depth(g.nodes[k]!.use) < room ? [i] : []));
  if (free.length < 2) return [];
  const N = all.length, W = Math.ceil(N / 32), most = Math.max(IN_PART, Math.ceil(free.length / 10)), can = new Set(free), outs = all.map(k => new Map(pinsOfNode(p, path, k, libraryPins)?.out.map(o => [o.name, o.kind]) ?? [])), sets = () => all.map(() => new Set<number>());
  // Of each group, by its first node: its nodes, the values that cross its edge, whom it feeds, and who feeds it; "next" only where one waits for the other. Of each value: its group, and the groups that read it.
  const group = all.map((_, i) => [i]), of = all.map((_, i) => i), edge = sets(), feeds = sets(), next = sets(), before = sets(), by: number[] = [], read: Set<number>[] = [], ids = new Map<string, number>();
  for (const w of g.wires) {
    const a = nr.get(w.from[0]), b = nr.get(w.to[0]), kind = a === undefined ? undefined : outs[a]!.get(w.from[1]); if (a === undefined || b === undefined || !kind || a === b) continue;
    const k = src(w.from); let s = ids.get(k); if (s === undefined) { ids.set(k, s = by.length); by.push(a); read.push(new Set()); }
    read[s]!.add(b); edge[a]!.add(s); edge[b]!.add(s); feeds[a]!.add(b); if (kind !== 'event' && g.nodes[w.to[0]]!.use !== 'artlux/framedelay@1') { next[a]!.add(b); before[b]!.add(a); }
  }
  // Whom each one reaches, as bits: computed once, then only joined.
  const bits = new Uint32Array(N * W), both = new Uint32Array(W), reaches = (a: number, b: number) => (bits[a * W + (b >> 5)]! >>> (b & 31) & 1) === 1;
  { const todo = all.map((_, i) => i), waits = new Uint8Array(N).fill(1); while (todo.length) { const a = todo.pop()!; waits[a] = 0; let more = false; for (const b of next[a]!) { const o = b >> 5; for (let i = 0; i < W; i++) { const x = bits[a * W + i]! | bits[b * W + i]! | (i === o ? 1 << (b & 31) : 0), y = x >>> 0; if (y !== bits[a * W + i]) { bits[a * W + i] = y; more = true; } } } if (more) for (const x of before[a]!) if (!waits[x]) { waits[x] = 1; todo.push(x); } } }
  /** Is there a way from one to the other through a third? */
  const loops = (a: number, b: number): boolean => { for (const l of [next[a]!, next[b]!]) for (const k of l) if (k !== a && k !== b && (reaches(k, a) || reaches(k, b))) return true; return false; };
  /** How many pins are gone when two become one: a value that both have at the edge is there once, and not at all when nobody else has it. */
  const gain = (a: number, b: number): number => { const [x, y] = edge[a]!.size < edge[b]!.size ? [edge[a]!, edge[b]!] : [edge[b]!, edge[a]!]; let n = 0; for (const s of x) if (y.has(s)) { n++; if (within(s, a, b)) n++; } return n; };
  const within = (s: number, a: number, b: number): boolean => { const r = read[s]!, o = by[s]!; return (o === a || o === b) && r.size <= 2 && [...r].every(k => k === a || k === b); };
  const DRAWS = all.map((_, i) => can.has(i) && [...outs[i]!.values()].some(k => DRAWN.includes(k))), version = new Uint32Array(N), draws = [...DRAWS];
  let left = all.filter(k => !EDGE.has(g.nodes[k]!.use)).length; const goal = path === 'root' ? 12 : 15;
  // The best pair first.
  type Pair = [score: number, a: number, b: number, va: number, vb: number];
  const heap: Pair[] = [], first = (x: Pair, y: Pair) => x[0] > y[0] || x[0] === y[0] && (x[1] < y[1] || x[1] === y[1] && x[2] < y[2]);
  const push = (x: Pair): void => { let i = heap.push(x) - 1; while (i) { const q = (i - 1) >> 1; if (!first(x, heap[q]!)) break; heap[i] = heap[q]!; i = q; } heap[i] = x; };
  const pop = (): Pair => { const top = heap[0]!, x = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && first(heap[c + 1]!, heap[c]!)) c++; if (!first(heap[c]!, x)) break; heap[i] = heap[c]!; i = c; } heap[i] = x; } return top; };
  const offer = (a: number, b: number): void => { if (a > b) [a, b] = [b, a]; const n = group[a]!.length + group[b]!.length; if (n > most) return; const s = gain(a, b); if (s > 0) push([s / Math.sqrt(group[a]!.length * group[b]!.length) / Math.sqrt(n), a, b, version[a]!, version[b]!]); };
  /** Whom it could go with: what feeds it, what it feeds, and who reads the same value. */
  const besides = (a: number): Set<number> => { const l = new Set<number>(); for (const s of edge[a]!) if (read[s]!.size <= CROWD) { l.add(by[s]!); for (const k of read[s]!) l.add(k); } l.delete(a); return l; };
  const join = (x: number, y: number): number => {
    const a = Math.min(x, y), b = Math.max(x, y); for (const k of group[b]!) of[k] = a; group[a]!.push(...group[b]!); group[b] = []; draws[a] ||= draws[b]!; version[a]!++; version[b]!++; left--;
    for (const s of edge[b]!) { if (by[s] === b) by[s] = a; if (read[s]!.delete(b)) read[s]!.add(a); edge[a]!.add(s); } for (const s of edge[b]!) if (by[s] === a && read[s]!.size === 1 && read[s]!.has(a)) edge[a]!.delete(s);
    for (const [to, from] of [[feeds, null], [next, before], [before, next]] as const) { for (const k of to[b]!) { to[a]!.add(k); if (from) { from[k]!.delete(b); from[k]!.add(a); } } to[a]!.delete(a); to[a]!.delete(b); }
    // Who reached the one reaches now what the other reached too. Most did already.
    let more = false, other = false; for (let i = 0; i < W; i++) { const x = bits[a * W + i]!, y = bits[b * W + i]!; both[i] = x | y; more ||= both[i] !== x; other ||= both[i] !== y; }
    for (let k = 0; k < N; k++) { if (!group[k]!.length) continue; const to = k === a || reaches(k, a), too = reaches(k, b); if (!to && !too) continue; if (!(to && !more || too && !other)) for (let i = 0; i < W; i++) bits[k * W + i]! |= both[i]!; if (!to) bits[k * W + (a >> 5)]! |= 1 << (a & 31); }
    return a;
  };
  // First the maths: what draws nothing itself and serves one thing only is a detail of that thing.
  for (let more = true; more;) { more = false; for (const k of free) { const a = of[k]!; if (draws[a]) continue; const to = new Set([...feeds[a]!].map(x => of[x]!)); to.delete(a); const [b] = to; if (to.size !== 1 || !can.has(b!) || group[a]!.length + group[b!]!.length > most) continue; join(a, b!); more = true; } }
  const heads = free.filter(k => of[k] === k); for (const a of heads) for (const b of besides(a)) if (a < b && can.has(b)) offer(a, b);
  const alone = (q: number): boolean => { if (group[q]!.length > 1 || own(g.nodes[all[q]!]!)) return false; const l = new Set<number>(); for (const s of edge[q]!) if (by[s] === q) for (const k of read[s]!) l.add(k); else l.add(by[s]!); l.delete(q); return l.size === 1; };
  while (heap.length) {
    const [, x, y, vx, vy] = pop(); if (version[x] !== vx || version[y] !== vy) continue;
    // Enough: only what stands alone and serves one part still goes into it.
    if (left <= goal && !alone(x) && !alone(y) || loops(x, y)) continue;
    const a = join(x, y); for (const b of besides(a)) if (can.has(b)) offer(a, b);
  }
  const names = new Set<string>(), parts = free.filter(k => of[k] === k && group[k]!.length > 1).map(k => group[k]!.map(i => all[i]!).sort()), whose = new Map(parts.flatMap((l, i) => l.map(k => [k, i] as const))), gone = parts.map((): Wire[] => []); for (const w of g.wires) { const i = whose.get(w.from[0]); if (i !== undefined && whose.get(w.to[0]) !== i) gone[i]!.push(w); }
  const drawn = new Set(all.filter((_, i) => [...outs[i]!.values()].some(k => DRAWN.includes(k))));
  return parts.map((nodes, i) => { let name = called(p, g, nodes, gone[i]!, drawn); const one = name; for (let n = 2; names.has(name.toLowerCase()); n++) name = `${one} ${n}`; names.add(name.toLowerCase()); return { name, nodes }; });
}
const DRAWN = ['picture', 'entity', 'layer', 'points'];
const own = (n: GraphNode): string => { const s = n.name?.replace(/[_-]+/g, ' ').trim() ?? ''; return s && LIBRARY[n.use]?.name.toLowerCase().replace(/[^a-z\d]/g, '') !== s.toLowerCase().replace(/[^a-z\d]|\d+$/g, '') ? s : ''; };
/** A first guess: the name that somebody gave to what leaves it, else what it is for. */
function called(p: Project, g: Graph, nodes: Id[], out: Wire[], drawn: ReadonlySet<Id>): string {
  const ends = [...new Set(out.map(w => w.from[0]))].sort((a, b) => Number(drawn.has(b)) - Number(drawn.has(a)) || (a < b ? -1 : 1));
  const title = (k: Id) => own(g.nodes[k]!) || (splitUse(g.nodes[k]!.use)[0] === 'block' ? nodeName(p, g.nodes[k]!, k) : '');
  const named = ends.map(title).find(Boolean) ?? nodes.map(title).find(Boolean); if (named) return line(named, 40);
  const to = out.find(w => own(g.nodes[w.to[0]]!) || w.to[1] !== 'Input'); return line(to ? `${nodeName(p, g.nodes[to.to[0]]!, to.to[0])} ${to.to[1]}` : nodeName(p, g.nodes[nodes[0]!]!, nodes[0]!), 40);
}

export interface Made { id: Id; edits: Edit[]; part: Part; project: Project; /** Broken wires that did not come along. */ dropped: number }
/** One part out of nodes that stand in any graph. The command of the canvas, and what it does not see to: names a person can read, no `Awake` by accident, the order from top to bottom. */
export function intoPart(now: Project, path: string, nodes: Id[], name: string, wish?: string): Made | { reason: string; /** Where the order would change. */ turned?: Id[] } {
  const g = graphAt(now, path); if (!g) return { reason: `There is no graph ${quote(path)}` };
  const id = freshId([...Object.keys(now.blocks), ...Object.keys(now.pucks), ...graphs(now).flatMap(x => Object.keys(x.graph.nodes))], wish ?? idFrom(name) ?? 'part'), made = extractBlock(now, path, nodes, id, name, libraryPins); if (!Array.isArray(made)) return made;
  const edits = structuredClone(made), place = edits.find((e): e is Extract<Edit, { do: 'addNode' }> => e.do === 'addNode' && e.graph === path && e.node.use === `block:${id}`)!, me = place.id, part = edits.find((e): e is Extract<Edit, { do: 'addPart' }> => e.do === 'addPart')!.part;
  const inner = new Map(part.graph.wires.filter(w => part.graph.nodes[w.to[0]]?.use === 'out').map(w => [w.to[1], w.from])), outer = new Map(edits.flatMap(e => (e.do === 'connect' && e.graph === path && e.to[0] === me ? [[e.to[1], e.from] as const] : [])));
  // "Input 7" says nothing: the name of the node that gives the value does. A clash or an input called Awake, which would put the whole part to sleep, always gets it.
  const rename = (side: 'in' | 'out', l: Pin[], from: Graph) => {
    const m = side === 'in' ? outer : inner, same = (n: string) => n.replace(/ \d+$/, ''), clash = (x: Pin) => l.some(y => y !== x && same(y.name) === same(x.name)), dull = /^(A|B|Input|Output|Result|Value|Number|Switch|Picture|Entity|Layer|Wave)( \d+)?$/;
    for (const x of l) {
      const s = m.get(x.name), n = s && from.nodes[s[0]]; if (!s || !n || x.name === 'finished' || !(clash(x) || dull.test(x.name) && own(n) || x.name === 'Awake')) continue;
      const t = own(n) || (/^(block|puck):/.test(n.use) ? nodeName(now, n, s[0]) : ''), base = t ? (/^(Output|Result|Value|Entity|Picture|Layer|Wave|Transform)$/.test(s[1]) || t.toLowerCase().includes(s[1].toLowerCase()) ? t : `${t} ${s[1]}`) : x.name === 'Awake' ? 'Works' : ''; if (!base) continue;
      let to = base; for (let i = 2; to !== x.name && l.some(y => y.name === to) || ['start', 'State', 'finished', 'Awake'].includes(to); i++) to = `${base} ${i}`;
      if (to === x.name) continue; const old = x.name; x.name = to; m.delete(old); m.set(to, s);
      for (const w of part.graph.wires) { const e = side === 'in' ? w.from : w.to; if (part.graph.nodes[e[0]]?.use === side && e[1] === old) e[1] = to; }
      for (const e of edits) if (e.do === 'connect' && e.graph === path) { const r = side === 'in' ? e.to : e.from; if (r[0] === me && r[1] === old) r[1] = to; }
    }
  };
  rename('in', part.inputs, g); rename('out', part.outputs, part.graph);
  const group = (r: PinRef | undefined) => { const n = r && g.nodes[r[0]]; return n ? { node: r[0], name: nodeName(now, n, r[0]), group: pinsOfNode(now, path, r[0], libraryPins)?.out.find(o => o.name === r[1])?.group } : null; };
  part.inputs = groupPins(part.inputs, x => group(outer.get(x.name))); part.outputs = groupPins(part.outputs, x => group(inner.get(x.name)));
  const kept = keepOrder(now, path, nodes, edits, libraryPins); if (kept.turned.length) return { reason: `As one part, ${some(kept.turned.map(k => `what arrives at ${word(k)}`), 3)} would come in another order, for something else stands between these nodes`, turned: kept.turned };
  const r = applyEdits(now, kept.edits, libraryPins); if (!r.ok) return { reason: r.reason };
  return { id, edits: kept.edits, part: r.project.blocks[id]!, project: r.project, dropped: deadWires(now).filter(d => d.path === path && nodes.some(k => d.wire.from[0] === k || d.wire.to[0] === k)).length };
}
/** Of a part, open groups counted as one. */
const lines = (l: readonly Pin[]): number => groupsOf(l).length + l.filter(x => x.group === undefined).length;
/** All parts of a page at once, and again in a part that is still too full. */
export function intoParts(now: Project, path: string, wanted: Cut[]): { edits: Edit[]; made: (Cut & { id: Id; pins: number })[]; not: string[]; /** Left on the page, or the order would change. */ out: Id[]; dropped: number; project: Project } {
  let project = now; const edits: Edit[] = [], made: (Cut & { id: Id; pins: number })[] = [], not: string[] = [], out: Id[] = []; let dropped = 0;
  for (const { name, nodes: all } of wanted) {
    let nodes = all, r = intoPart(project, path, nodes, name);
    // One layer that lies between two others is no reason to leave the other twenty nodes where they are.
    for (let i = 0; i < 6 && 'reason' in r && r.turned; i++) {
      const bad = new Set(r.turned), feed = new Set(graphAt(project, path)!.wires.filter(w => bad.has(w.to[0])).map(w => w.from[0])), less = nodes.filter(k => !bad.has(k) && ![...bad].some(b => !nodes.includes(b) && feed.has(k))); if (less.length === nodes.length || less.length < 2) break;
      const was = nodes; nodes = less; r = intoPart(project, path, nodes, name);
      // Without the one in the middle, what feeds it and what it feeds cannot be one part any more: the larger half goes first.
      if ('reason' in r && !r.turned) { const w = graphAt(project, path)!.wires, up = new Set(was.filter(k => !less.includes(k))); for (let n = -1; n !== up.size;) { n = up.size; for (const x of w) if (up.has(x.to[0])) up.add(x.from[0]); } for (const half of [less.filter(k => up.has(k)), less.filter(k => !up.has(k))].filter(l => l.length > 1).sort((x, y) => y.length - x.length)) { const t = intoPart(project, path, half, name); if (!('reason' in t)) { nodes = half; r = t; break; } } }
    }
    if (!('reason' in r)) out.push(...all.filter(k => !nodes.includes(k)));
    if ('reason' in r) { not.push(`${quote(name, 60)}: ${line(r.reason, 300)}`); continue; }
    project = r.project; dropped += r.dropped; edits.push(...r.edits); made.push({ name, nodes, id: r.id, pins: lines(r.part.inputs) + lines(r.part.outputs) });
  }
  const g = graphAt(project, path)!;
  // Closer together, from left to right, as long as that changes no order.
  if (made.length) {
    const before = new Map<Id, Id[]>(Object.keys(g.nodes).map(k => [k, []])); for (const w of g.wires) before.get(w.to[0])?.push(w.from[0]);
    const ids = Object.keys(g.nodes).sort((a, b) => g.nodes[a]!.at[1] - g.nodes[b]!.at[1] || g.nodes[a]!.at[0] - g.nodes[b]!.at[0]), at = placeItems(ids.map(k => ({ id: k, ...nodeSize(project, path, g, k), before: before.get(k)!, gap: 96 })), 32);
    const moves = ids.flatMap((k): Edit[] => { const a = at.get(k); return a && String(a) !== String(g.nodes[k]!.at) ? [{ do: 'moveNode', graph: path, id: k, at: a }] : []; }), t = applyEdits(project, moves, libraryPins);
    if (t.ok && !reordered(project, t.project).length) { edits.push(...moves); project = t.project; }
    else {
      // Each part only steps out of the way of what stands there.
      const boxes = ids.map(k => ({ k, x: g.nodes[k]!.at[0], y: g.nodes[k]!.at[1], ...nodeSize(project, path, g, k) })), mine = new Set(made.map(m => m.id)), side: Edit[] = [];
      for (const b of boxes.filter(x => mine.has(x.k))) { let hit; const x0 = b.x; while ((hit = boxes.find(o => o !== b && over(b, o, 24)))) b.x = hit.x + hit.w + 48; if (b.x !== x0) side.push({ do: 'moveNode', graph: path, id: b.k, at: [b.x, b.y] }); }
      const s = applyEdits(project, side, libraryPins); if (s.ok && !reordered(project, s.project).length) { edits.push(...side); project = s.project; }
    }
  }
  for (const m of [...made]) { const inside = `block:${m.id}`, q = graphAt(project, inside)!; if (pageSize(q) <= IN_PART || level(project, inside) >= LEVELS) continue; const l = cuts(project, inside); if (!l.length) continue; const r = intoParts(project, inside, l); if (r.made.length) { project = r.project; edits.push(...r.edits); made.push(...r.made); out.push(...r.out); dropped += r.dropped; } }
  return { edits, made, not, out, dropped, project };
}
/** Values that go into many parts: each is a wire to every one of them. */
const wide = (g: Graph): string[] => { const to = new Map<string, Set<Id>>(); for (const w of g.wires) { const k = `${word(w.from[0])}.${pinWord(w.from[1])}`, s = to.get(k); if (s) s.add(w.to[0]); else to.set(k, new Set([w.to[0]])); } return [...to].filter(([, s]) => s.size > 4).sort((a, b) => b[1].size - a[1].size).map(([k, s]) => `${k} (${s.size} nodes)`); };

const said = new WeakMap<Project, Map<string, string | null>>();
/** One sentence about a page that is too full, with the way out. Null: it can be read, or nothing on it can be put together. */
export function fullPage(p: Project, path: string): string | null {
  const had = said.get(p) ?? new Map<string, string | null>(); said.set(p, had); if (had.has(path)) return had.get(path)!;
  const g = graphAt(p, path), n = g ? pageSize(g) : 0, most = pageLimit(path); let t: string | null = null;
  if (g && n > most) {
    const l = cuts(p, path).sort((a, b) => b.nodes.length - a.nodes.length), graph = path === 'root' ? {} : { graph: path }, v = wide(g);
    if (l.length) t = `HARD TO READ: ${path === 'root' ? 'the first page' : path} has ${n} nodes; a person reads ${most} at a glance. ${json({ do: 'makeParts', ...graph })} puts together: ${some(l.map(c => `${quote(c.name, 40)} (${plural(c.nodes.length, 'node')})`), 8)}. Better cut and named by you, as a visitor would say it: ${json({ do: 'makeParts', ...graph, parts: [{ name: l[0]!.name, nodes: l[0]!.nodes.slice(0, 2) }] })}.${v.length ? ` Many nodes need ${some(v, 3)}: find "readable patches" says when a channel saves those wires.` : ''}`;
  }
  had.set(path, t); return t;
}
/** Only the pages that an edit made fuller: an old page is the author's, and is said by look and check. */
export const fuller = (was: Project, is: Project): string[] => graphs(is).flatMap(({ path, id, kind, graph }) => { if (kind === 'block' && is.blocks[id]?.from) return []; const old = graphAt(was, path); return old === graph || pageSize(graph) <= Math.max(pageLimit(path), old ? pageSize(old) : 0) ? [] : [fullPage(is, path)].filter(x => x !== null); }).slice(0, 2);
/** The first page in full, and the others by name only: which nodes belong together is worked out for one page at a time. */
export function fullPages(p: Project): string[] {
  const l = graphs(p).filter(({ path, id, kind, graph }) => path !== 'root' && !(kind === 'block' && p.blocks[id]?.from) && pageSize(graph) > IN_PART).sort((a, b) => pageSize(b.graph) - pageSize(a.graph)), one = fullPage(p, 'root');
  return [...(one ? [one] : []), ...(l.length ? [`Fuller than ${IN_PART} nodes: ${some(l.map(g => `${word(g.path)} (${pageSize(g.graph)})`), 8)}. look at one says how to cut it.`] : [])];
}

// ── cables ──────────────────────────────────────────────────────────
type Grouped = { name: string; group?: string | undefined };
/** Pins in few words: a group is one, "Camera [10]". */
export const pinNames = (l: readonly Grouped[], max = 12): string => some([...new Map(l.map(x => [x.group === undefined ? `p ${x.name}` : `g ${x.group}`, x])).values()].map(x => (x.group === undefined ? pinWord(x.name) : `${pinWord(x.group)} [${l.filter(y => y.group === x.group).length}]`)), max);
/** Is a group of this name anywhere, or could the edits before make one? Looked at first, for the rest costs. */
export const hasGroup = (p: Project, name: string): boolean => [...Object.values(p.blocks), ...Object.values(p.pucks)].some(x => [...x.inputs, ...x.outputs].some(y => y.group?.toLowerCase() === name.toLowerCase()));
/** A wire between two groups stands for one wire for each pair of the same name. Null: no group is meant. */
export function cable(p: Project, x: { do: 'connect' | 'disconnect'; path: string; from: [Id, string?]; to: [Id, string?] }): { edits: Edit[]; said: string } | { reason: string } | null {
  const { path, from, to } = x, g = graphAt(p, path); if (!g || !Object.hasOwn(g.nodes, from[0]) || !Object.hasOwn(g.nodes, to[0])) return null;
  const side = ([n, name]: [Id, string?], s: 'in' | 'out'): { all: PinSpec[]; group: boolean } | null => { const l = pinsOfNode(p, path, n, libraryPins)?.[s] ?? []; if (name === undefined) return { all: l, group: false }; if (l.some(y => y.name === name)) return null; const m = l.filter(y => y.group?.toLowerCase() === name.toLowerCase()); return m.length ? { all: m, group: true } : null; };
  const a = side(from, 'out'), b = side(to, 'in'); if (!a?.group && !b?.group) return null;
  // The other end is one pin of its own, or a word that is nothing: said by the edit itself.
  if (!a || !b) return { reason: `${quote((a ? from : to)[1] ?? '', 60)} is a group of ${(a ?? b)!.all.length} pins, and the other end is none. Say the node alone, and pins of the same name are joined: ${json({ do: 'connect', from: a ? from.join('.') : from[0], to: a ? to[0] : to.join('.') })}` };
  if (x.do === 'disconnect') { const outs = new Set(a.all.map(y => y.name)), ins = new Set(b.all.map(y => y.name)), l = g.wires.filter(w => w.from[0] === from[0] && w.to[0] === to[0] && outs.has(w.from[1]) && ins.has(w.to[1])); return l.length ? { edits: l.map((w): Edit => ({ do: 'disconnect', graph: path, from: w.from, to: w.to })), said: `${plural(l.length, 'wire')} from ${word(from[0])} to ${word(to[0])} taken away.` } : { reason: 'No wire goes from the one to the other' }; }
  const j = joinPins(a.all, b.all, takes), rest = [...(a.group && j.outs.length ? [`of ${word(from[0])}: ${some(j.outs.map(pinWord), 12)}`] : []), ...(b.group && j.ins.length ? [`of ${word(to[0])}: ${some(j.ins.map(pinWord), 12)}`] : [])];
  if (!j.pairs.length) return { reason: `No pin of the one has the name and the kind of one of the other. Outputs: ${some(a.all.map(y => pinWord(y.name)), 12)}. Inputs: ${some(b.all.map(y => pinWord(y.name)), 12)}` };
  return { edits: j.pairs.map(([o, i]): Edit => ({ do: 'connect', graph: path, from: [from[0], o], to: [to[0], i] })), said: `${plural(j.pairs.length, 'wire')} from ${word(from[0])} to ${word(to[0])}: ${some(j.pairs.map(([o]) => pinWord(o)), 12)}.${rest.length ? ` LEFT OVER, without a wire, ${rest.join('; ')}.` : ''}` };
}
