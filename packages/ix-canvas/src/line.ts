// What the Timeline editor knows without a window: which timelines there are, what a clip shows, times as words, where things snap, and what a new content needs. Pure.
import { libraryPins, TIMELINE, writeTracks } from '@artlux/ix-contracts';
import type { Clip, Edit, GraphNode, Id, Key, Ms, PinsOf, Project, Track, Tracks, Visit } from '@artlux/ix-contracts';
import { addClip, addInput, addTrack, graphAt, graphs, pinsOfNode, trackOf, tracksOf } from '@artlux/ix-project';
import { freePlace, HEAD, NODE_W, ROW } from './geometry.ts';
import { freePin, freshId, machineKey, nodeName, own, partOf, pinKey, playedBy, runOf, sources, splitUse, usersOf } from './model.ts';

export type PictureTrack = Extract<Track, { kind: 'pictures' }>;
export type KeyTrack = Extract<Track, { kind: 'value' | 'colour' }>;
export type EventTrack = Extract<Track, { kind: 'events' }>;
export type Mark = EventTrack['marks'][number];
export type Thing = { is: 'clip'; track: PictureTrack; clip: Clip } | { is: 'key'; track: KeyTrack; key: Key<unknown>; i: number } | { is: 'mark'; track: EventTrack; mark: Mark } | { is: 'track'; track: Track };

// ── which one, and what stands in it ────────────────────────────────
export interface Line { tracks: Tracks | null; /** Nothing is written yet: this is what the node with Film 1 and Film 2 plays. */ simple: boolean; wrong: string | null; /** Its end: *Ends After* when that is a number above 0, else the setting Length. */ length: Ms; loop: boolean; /** Who says when it ends. `wire`: a wire or a channel, so the end is known only while it plays, and `length` is the setting until then. */ by: 'setting' | 'value' | 'wire' }
export const ENDS = 'Ends After';
const known = new WeakMap<GraphNode, Map<string, Line>>();
/** The same object as long as the node and its wires are the same: what did not change is not drawn again. */
export function lineAt(p: Project, path: string, id: Id, pins?: PinsOf): Line | null {
  const g = graphAt(p, path), node = own(g?.nodes, id);
  if (!g || node?.use !== TIMELINE) return null;
  const from = sources(g), key = [ENDS, ...(node.set?.Tracks ? [] : ['Film 1', 'Film 2'])].map(pin => from.has(pinKey(id, pin))).join();
  let m = known.get(node), l = m?.get(key);
  if (!m) known.set(node, m = new Map());
  if (!l) {
    const ends = own(node.in, ENDS), v = ends && 'value' in ends ? ends.value : undefined, by = from.has(pinKey(id, ENDS)) || (ends && 'channel' in ends) ? 'wire' : typeof v === 'number' && v > 0 ? 'value' : 'setting';
    m.set(key, l = { ...tracksOf(p, path, id, pins), length: by === 'value' ? Math.round((v as number) * 1000) : typeof node.set?.Length === 'number' ? node.set.Length : 10000, loop: node.set?.Loop === true, by });
  }
  return l;
}
/** What changes when the author moves the end: whichever one decides. Null: a wire decides, and the hand cannot. */
export const endEdit = (l: Line, graph: string, id: Id, value: Ms): Edit | null => (l.by === 'wire' ? null : l.by === 'value' ? { do: 'setInput', graph, id, name: ENDS, input: { value: value / 1000 } } : { do: 'setSetting', graph, id, name: 'Length', value });
export interface Which { path: string; node: Id; name: string }
/** Every Timeline of the piece, named with the block it stands in. */
export const timelines = (p: Project): Which[] => graphs(p).flatMap(({ path, graph }) => Object.keys(graph.nodes).sort().filter(id => graph.nodes[id]!.use === TIMELINE).map(node => ({ path, node, name: `${path === 'root' ? '' : `${partOf(p, path)?.name ?? '?'} › `}${nodeName(p, graph.nodes[node]!, node)}` })));

export function thingOf(t: Tracks, id: Id): Thing | null {
  for (const track of t.tracks) {
    if (track.id === id) return { is: 'track', track };
    if (track.kind === 'pictures') { const clip = track.clips.find(c => c.id === id); if (clip) return { is: 'clip', track, clip }; }
    else if (track.kind === 'events') { const mark = track.marks.find(m => m.id === id); if (mark) return { is: 'mark', track, mark }; }
    else { const i = track.keys.findIndex(k => k.id === id); if (i >= 0) return { is: 'key', track, key: track.keys[i]!, i }; }
  }
  return null;
}
export const spansOf = (t: Track): { id: Id; from: Ms; to: Ms }[] => (t.kind === 'pictures' ? t.clips.map(c => ({ id: c.id, from: c.start, to: c.start + c.length })) : t.kind === 'events' ? t.marks.map(m => ({ id: m.id, from: m.t, to: m.t })) : t.keys.map(k => ({ id: k.id, from: k.t, to: k.t })));
/** Those that are there and may be changed: a locked track keeps what it holds. */
export function loose(t: Tracks, ids: readonly Id[]): Id[] {
  const ok = new Set<Id>();
  for (const k of t.tracks) if (!k.locked) for (const x of spansOf(k)) ok.add(x.id);
  return ids.filter(id => ok.has(id));
}
/** What the arrow keys go to: the next thing on the same track, or the nearest on the track above or below. */
export function nextThing(t: Tracks, id: Id | undefined, go: 'left' | 'right' | 'up' | 'down'): Id | null {
  const rows = t.tracks.map(k => ({ id: k.id, all: spansOf(k) })), r = rows.findIndex(k => k.id === id || k.all.some(x => x.id === id));
  if (r < 0) return rows.find(k => k.all.length)?.all[0]!.id ?? rows[0]?.id ?? null;
  const i = rows[r]!.all.findIndex(x => x.id === id), at = rows[r]!.all[i]?.from ?? 0;
  if (go === 'left') return i > 0 ? rows[r]!.all[i - 1]!.id : rows[r]!.id;
  if (go === 'right') return rows[r]!.all[i + 1]?.id ?? id!;
  const to = rows[r + (go === 'up' ? -1 : 1)];
  return !to ? id! : i < 0 || !to.all.length ? to.id : to.all.reduce((a, b) => (Math.abs(b.from - at) < Math.abs(a.from - at) ? b : a)).id;
}

// ── what a clip shows ───────────────────────────────────────────────
export interface Content { kind: 'film' | 'image' | 'live' | 'picture' | 'none'; name: string; file?: string; from?: 'ndi' | 'spout'; source?: string; /** The node that gives it. */ at?: { path: string; node: Id } }
const FILM = /\.(mp4|mov|m4v|mkv|webm|avi)$/i, base = (f: string) => f.split(/[\\/]/).pop() || f;
export const NDI = 'artlux/ndi-receiver@1', SPOUT = 'artlux/spout-receiver@1', FILM_FILE = 'artlux/video-file@1', IMAGE_FILE = 'artlux/image-file@1';
const NOTHING: Content = { kind: 'none', name: '' };
const fileContent = (file: string): Content => ({ kind: FILM.test(file) ? 'film' : 'image', name: base(file), file });
/** Follows the wire of an input, also out of the block it stands in, to what gives the content. */
export function contentOf(p: Project, path: string, trail: readonly Id[], node: Id, pin: string): Content {
  const g = graphAt(p, path), n = own(g?.nodes, node);
  if (!g || !n) return NOTHING;
  const from = sources(g).get(pinKey(node, pin))?.at(-1);
  if (!from) { const v = own(n.in, pin); return v && 'value' in v && typeof v.value === 'string' && v.value ? fileContent(v.value) : v && 'channel' in v ? { kind: 'picture', name: own(p.channels, v.channel)?.name ?? '?' } : NOTHING; }
  const src = own(g.nodes, from[0]), at = { path, node: from[0] };
  if (!src) return NOTHING;
  if (src.use === 'in') {
    if (!trail.length) return NOTHING;
    const out = trail.slice(0, -1);
    let up = 'root';
    for (const id of out) up = own(graphAt(p, up)?.nodes, id)?.use ?? 'root';
    return contentOf(p, up, out, trail.at(-1)!, from[1]);
  }
  if (src.use === FILM_FILE || src.use === IMAGE_FILE) { const f = src.set?.File; return typeof f === 'string' && f ? { ...fileContent(f), kind: src.use === FILM_FILE ? 'film' : 'image', at } : { ...NOTHING, at }; }
  if (src.use === NDI || src.use === SPOUT) { const s = typeof src.set?.Source === 'string' ? src.set.Source : ''; return { kind: 'live', name: s || 'no sender', from: src.use === NDI ? 'ndi' : 'spout', source: s, at }; }
  return { kind: 'picture', name: nodeName(p, src, from[0]), at };
}
export const contentTitle = (c: Content) => (c.kind === 'film' || c.kind === 'image' ? c.name.replace(/\.[^.]+$/, '') : c.name);

// ── times ───────────────────────────────────────────────────────────
/** 1:02.48 */
export function clock(ms: Ms): string { const c = Math.max(0, Math.round(ms / 10)), m = Math.floor(c / 6000), h = Math.floor(m / 60), two = (n: number) => String(n).padStart(2, '0'); return `${h ? `${h}:${two(m % 60)}` : m}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`; }
/** On the ruler: only as fine as the step. */
export const tickText = (ms: Ms, step: Ms) => (step >= 1000 ? clock(ms).slice(0, -3) : step >= 100 ? clock(ms).slice(0, -1) : clock(ms));
const STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000, 1800000, 3600000];
export const tickStep = (scale: number, least = 76): Ms => STEPS.find(s => s * scale >= least) ?? STEPS.at(-1)!;
/** Pixels for one millisecond, at most and at least. */
export const MOST = 0.6, LEAST = 0.0002;
export const fitScale = (whole: Ms, width: number) => Math.min(MOST, Math.max(LEAST, Math.max(80, width - 32) / Math.max(200, whole)));

// ── snapping ────────────────────────────────────────────────────────
export function snapPoints(t: Tracks, length: Ms, head: Ms | null, except: ReadonlySet<Id>): Ms[] {
  const out = new Set<Ms>([0, length]);
  if (head !== null) out.add(head);
  for (const k of t.tracks) for (const x of spansOf(k)) if (!except.has(x.id)) { out.add(x.from); out.add(x.to); }
  return [...out].sort((a, b) => a - b);
}
/** The nearest point within reach of any of these times, and by how much to move to stand on it. */
export function snapBy(times: readonly Ms[], points: readonly Ms[], reach: Ms): { by: Ms; guide: Ms } | null {
  let best: { by: Ms; guide: Ms } | null = null;
  for (const t of times) {
    let a = 0, b = points.length;
    while (a < b) { const m = (a + b) >> 1; if (points[m]! < t) a = m + 1; else b = m; }
    for (const q of [points[a - 1], points[a]]) if (q !== undefined && Math.abs(q - t) <= reach && (!best || Math.abs(q - t) < Math.abs(best.by))) best = { by: q - t, guide: q };
  }
  return best;
}

// ── a content comes from outside ────────────────────────────────────
export type Wanted = { use: typeof FILM_FILE | typeof IMAGE_FILE; file: string } | { use: typeof NDI | typeof SPOUT; source: string };
const outOf = (w: Wanted) => (w.use === FILM_FILE ? 'Film' : 'Picture'), titleOf = (w: Wanted) => ('file' in w ? base(w.file).replace(/\.[^.]+$/, '') : w.source || (w.use === NDI ? 'NDI' : 'Spout'));
/** For a pin: what is written on the canvas must be short. */
const short = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 24).trim() || 'Content';
export interface Brought { tracks: Tracks; input: string; /** What goes with the tracks in the same step, after them. */ edits: Edit[]; /** What appeared that nobody drew. */ says: string | null }
/**
 * The path to a content stays outside: a file or a receiver beside the Timeline, its wire, and an input that brings it. In a block it stands beside the block, at each
 * of its uses, and comes in through the edge. What is there already is used again. `into`: this input, if nothing gives it yet.
 */
export function bring(p: Project, path: string, node: Id, t: Tracks, w: Wanted, into?: string, pins: PinsOf = libraryPins): Brought {
  const g = graphAt(p, path)!, me = g.nodes[node]!, is = (n: GraphNode | undefined) => !!n && n.use === w.use && ('file' in w ? n.set?.File === w.file : n.set?.Source === w.source);
  const users = path === 'root' ? [] : usersOf(p, path), wire = (pin: string) => sources(g).get(pinKey(node, pin))?.at(-1), edits: Edit[] = [], used = new Set(t.tracks.flatMap(k => (k.kind === 'pictures' ? k.clips.map(c => c.in) : [])));
  /** The input of the block on which one of the Timeline hangs. */
  const edgeOf = (pin: string) => { const f = wire(pin); return f && own(g.nodes, f[0])?.use === 'in' ? f[1] : undefined; };
  /** What a use of the block has on that input: a node, `true` for a value, nothing. */
  const given = (u: { path: string; node: Id }, pin: string) => { const h = graphAt(p, u.path)!, f = sources(h).get(pinKey(u.node, pin))?.at(-1); return f ? own(h.nodes, f[0]) ?? true : own(h.nodes[u.node]!.in, pin) !== undefined ? true : undefined; };
  const brings = (pin: string) => { const f = wire(pin), e = edgeOf(pin); return e === undefined ? !!f && is(own(g.nodes, f[0])) : users.length > 0 && users.every(u => { const n = given(u, e); return n !== true && is(n); }); };
  const there = t.inputs.find(brings);
  if (there !== undefined) return { tracks: t, input: there, edits, says: null };
  const empty = (pin: string) => { if (own(me.in, pin) !== undefined) return false; const e = edgeOf(pin); return wire(pin) === undefined || (e !== undefined && users.length > 0 && users.every(u => given(u, e) === undefined)); };
  const old = into !== undefined && empty(into) ? into : t.inputs.find(i => !used.has(i) && empty(i)), made = old === undefined ? addInput(t, short(titleOf(w))) : { tracks: t, name: old }, input = made.name, ids = new Map<string, Id>();
  /** The node that gives it in this graph, beside `to`: one is enough for all. */
  const giver = (where: string, to: Id): [Id, string] => {
    const h = graphAt(p, where)!;
    let id = ids.get(where) ?? Object.keys(h.nodes).sort().find(i => is(h.nodes[i]));
    if (id === undefined) {
      const at = h.nodes[to]!.at;
      id = freshId(h.nodes, titleOf(w));
      edits.push({ do: 'addNode', graph: where, id, node: { use: w.use, at: freePlace(Object.keys(h.nodes).map(i => ({ x: h.nodes[i]!.at[0], y: h.nodes[i]!.at[1], w: NODE_W, h: HEAD + ROW * Math.max(3, rowsOf(p, where, i, pins)) })), at[0] - NODE_W - 48, at[1], NODE_W, HEAD + 3 * ROW), set: 'file' in w ? { File: w.file } : { Source: w.source } } });
    }
    ids.set(where, id);
    return [id, outOf(w)];
  };
  if (path === 'root') { edits.push({ do: 'connect', graph: 'root', from: giver('root', node), to: [node, input] }); return { tracks: made.tracks, input, edits, says: null }; }
  const [as, partId] = splitUse(path) as ['block' | 'puck', Id], part = partOf(p, path)!;
  let edge = edgeOf(input);
  if (edge === undefined) {
    let inside = Object.keys(g.nodes).sort().find(id => g.nodes[id]!.use === 'in');
    if (inside === undefined) { inside = freshId(g.nodes, 'in'); edits.push({ do: 'addNode', graph: path, id: inside, node: { use: 'in', at: [me.at[0] - NODE_W - 48, me.at[1]] } }); }
    edge = freePin(part.inputs, short(titleOf(w)));
    edits.push({ do: 'setPins', as, id: partId, inputs: [...part.inputs, { name: edge, kind: w.use === FILM_FILE ? 'content' : 'picture' }] }, { do: 'connect', graph: path, from: [inside, edge], to: [node, input] });
  }
  for (const u of users) { const from = giver(u.path, u.node); edits.push({ do: 'connect', graph: u.path, from, to: [u.node, edge] }); }
  const title = titleOf(w);
  return { tracks: made.tracks, input, edits, says: !users.length ? `${part.name} has a new input, ${edge}. Nothing uses ${part.name} yet, so nothing gives it` : users.length > 1 ? `${part.name} is used ${users.length} times: ${title} stands outside, beside each of them` : `${title} stands outside, beside ${part.name}` };
}
const rowsOf = (p: Project, path: string, id: Id, pins: PinsOf) => { const s = pinsOfNode(p, path, id, pins); return s ? s.in.length + s.out.length + (s.set?.length ?? 0) : 3; };
export const tracksEdit = (path: string, id: Id, t: Tracks): Edit => ({ do: 'setSetting', graph: path, id, name: 'Tracks', value: writeTracks(t) });
/** A clip at `at`: on this track; or on the first with room there, that is not locked; or on a new one. */
export function putClip(t: Tracks, input: string, at: Ms, length: Ms, track?: Id): { tracks: Tracks; id: Id | null } {
  const free = t.tracks.filter(k => k.kind === 'pictures' && !k.locked), row = free.find(k => k.id === track) ?? free.find(k => spansOf(k).every(x => x.to <= at || x.from >= at + length)) ?? free[0], made = row ? { tracks: t, id: row.id } : addTrack(t, 'pictures');
  return made.id === null || !trackOf(made.tracks, made.id) ? { tracks: t, id: null } : addClip(made.tracks, made.id, { in: input, start: Math.max(0, at), length });
}
/** The length of a film that begins again belongs to the clip, for who has only the project. It is written with the next change, never alone. */
export function withSpans(t: Tracks, ms: (input: string) => Ms | undefined): Tracks {
  let same = true;
  const tracks = t.tracks.map(k => {
    if (k.kind !== 'pictures' || !k.clips.some(c => c.again)) return k;
    return { ...k, clips: k.clips.map(c => { const span = c.again ? ms(c.in) : undefined; if (!span || span === c.span) return c; same = false; return { ...c, span }; }) };
  });
  return same ? t : { ...t, tracks };
}

// ── does it play now ────────────────────────────────────────────────
/** What must be done next so that this place runs: go to the state that plays it. Null: it runs, or nothing that one could press starts it. */
export function wayToPlay(p: Project, v: Visit | undefined, trail: readonly Id[]): { machine: string; state: Id } | null {
  if (!v) return null;
  for (let i = 0, path = 'root'; i < trail.length; i++) {
    const g = graphAt(p, path), id = trail[i]!, node = own(g?.nodes, id);
    if (!g || !node) return null;
    if (runOf(v, trail.slice(0, i + 1)) === undefined) {
      const by = playedBy(g).get(id)?.[0], run = runOf(v, trail.slice(0, i));
      if (!by || run === undefined) return null;
      // From the outermost states inwards: each must be there before what stands in it.
      const chain = [...by.inside, by.state];
      for (let k = 0; k < chain.length; k++) { const machine = machineKey(run, { node: by.node, inside: chain.slice(0, k) }), m = own(v.machines, machine); if (!m) return null; if (m.at !== chain[k]) return { machine, state: chain[k]! }; }
      return null;
    }
    path = node.use;
  }
  return null;
}

// ── the small drawing on the node ───────────────────────────────────
/** One line for each track, clips as bars and the others as points, in parts of the whole. */
export function sketch(l: Line, most = 5): { bars: [number, number][]; dots: number[] }[] {
  const part = (t: Ms) => Math.min(1, t / Math.max(1, l.length));
  return (l.tracks?.tracks ?? []).slice(0, most).map(k => {
    const all = spansOf(k), bars: [number, number][] = [];
    if (k.kind !== 'pictures') return { bars, dots: all.slice(0, 60).map(x => part(x.from)) };
    // Two hundred clips on 150 px: what nearly touches is one bar.
    for (const x of [...all].sort((a, b) => a.from - b.from)) { const a = part(x.from), b = part(x.to), last = bars.at(-1); if (last && all.length > 24 && a - last[1] < 0.004) last[1] = b; else if (b > a) bars.push([a, b]); }
    return { bars, dots: [] };
  });
}
