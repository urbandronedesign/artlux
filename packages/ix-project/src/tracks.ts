// Every change to the tracks of a *Timeline*, for the editor and for Claude: one code, so both keep the same rules. Those of ArtLux Show
// (src/renderer/components/timeline/operations.ts): two clips of a track may touch, never lie over each other; what is moved slides
// against its neighbour, or goes to the nearest free place. Pure; the input is never touched, and when nothing changes the SAME object comes back.
import type { Clip, Colour, Id, Key, Ms, PinsOf, Project, Track, Tracks } from '@artlux/ix-contracts';
import { EASES, libraryPins, MAX_CLIPS, MAX_TRACKS, readTracks, simpleTracks, TIMELINE } from '@artlux/ix-contracts';
import { get, graphAt } from './core.ts';
import { pinsOfNode } from './pins.ts';

/** Shorter than a picture: nobody could take hold of it again. */
export const SHORTEST: Ms = 40;
/** Clips never land exactly on each other when their times are thirds of something. */
const EPS = 0.0005;
/** Two keys or marks nearer than this could not be told apart by hand. */
const APART: Ms = 1;
/** No long decimals in the file. A thousandth, not a whole ms: a picture of 30 per second lasts 33.333. */
const tidy = (t: Ms): Ms => Math.max(0, Math.round(t * 1000) / 1000);

type Kind<K extends Track['kind']> = Extract<Track, { kind: K }>;
type Span = Pick<Clip, 'id' | 'start' | 'length'>;
/** A clip, a key or a mark. */
type Thing = Clip | Key<number> | Key<Colour> | { id: Id; t: Ms };
/** What was made has an id; null: it could not be made, and `tracks` is as before. */
export interface Made { tracks: Tracks; id: Id | null }

/** What the editor opens on. `simple`: nothing is written yet, these tracks are what the node plays as it is. `wrong`: said on the node; `tracks` is then null, and nothing may be written over it unseen. */
export function tracksOf(project: Project, path: string, id: Id, pins: PinsOf = libraryPins): { tracks: Tracks | null; wrong: string | null; simple: boolean } {
  const graph = graphAt(project, path), node = get(graph?.nodes, id);
  if (!graph || node?.use !== TIMELINE) return { tracks: null, wrong: `"${id}" is not a Timeline`, simple: false };
  const { tracks, wrong } = readTracks(get(node.set, 'Tracks'));
  if (tracks || wrong) return { tracks, wrong, simple: false };
  const length = get(node.set, 'Length') ?? pinsOfNode(project, path, id, pins)?.set?.find(s => s.name === 'Length')?.value;
  // As the node itself sees it: a wire, a channel or a file chosen on the input.
  const full = (pin: string) => { const v = get(node.in, pin); return graph.wires.some(w => w.to[0] === id && w.to[1] === pin) || (!!v && (!('value' in v) || !!v.value)); };
  return { tracks: simpleTracks(typeof length === 'number' ? length : 0, full), wrong: null, simple: true };
}

// ── finding ─────────────────────────────────────────────────────────
const things = (t: Track): readonly Thing[] => (t.kind === 'pictures' ? t.clips : t.kind === 'events' ? t.marks : t.keys);
const timeOf = (x: Thing): Ms => ('start' in x ? x.start : x.t);
/** The same track with these on it, in the order of time: so a file looks the same however it was made. */
function holding(t: Track, list: readonly Thing[]): Track {
  const l = [...list].sort((a, b) => timeOf(a) - timeOf(b)) as never[];
  return t.kind === 'pictures' ? { ...t, clips: l } : t.kind === 'events' ? { ...t, marks: l } : { ...t, keys: l };
}
export const trackOf = (t: Tracks, id: Id): Track | undefined => t.tracks.find(x => x.id === id);
/** The track on which this clip, key or mark stands. */
export const trackWith = (t: Tracks, id: Id): Track | undefined => t.tracks.find(x => things(x).some(y => y.id === id));
export function clipOf(t: Tracks, id: Id): Clip | undefined {
  const on = trackWith(t, id);
  return on?.kind === 'pictures' ? on.clips.find(c => c.id === id) : undefined;
}
/** Where the last clip, key or mark ends: `Length` must be at least that to play all of it. */
export const endOf = (t: Tracks): Ms => Math.max(0, ...t.tracks.flatMap(x => things(x).map(y => timeOf(y) + ('length' in y ? y.length : 0))));

/** Ids that no thing here has: `clip4`, `clip5`… */
function ids(t: Tracks): (base: string) => Id {
  const taken = new Set(t.tracks.flatMap(x => [x.id, ...things(x).map(y => y.id)]));
  return base => { let n = 1; while (taken.has(`${base}${n}`)) n++; taken.add(`${base}${n}`); return `${base}${n}`; };
}
const put = (t: Tracks, ...next: Track[]): Tracks => ({ ...t, tracks: t.tracks.map(x => next.find(y => y.id === x.id) ?? x) });
/** `undefined` takes a field away: it would not survive a save. */
const merge = <T extends object>(o: T, change: { [K in keyof T]?: T[K] | undefined }): T => Object.fromEntries(Object.entries({ ...o, ...change }).filter(([, v]) => v !== undefined)) as T;
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

// ── the free places of a track ──────────────────────────────────────
/** The number nearest to `want` that is not under `low` and not INSIDE one of these: their edges are free. Of two as near, the lower. There is always one. */
function nearest(blocked: [Ms, Ms][], low: Ms, want: Ms): Ms {
  want = Math.max(low, want);
  let best = Infinity, cursor = low;
  const look = (from: Ms, to: Ms) => { if (to < from - EPS) return; const at = Math.max(from, Math.min(want, to)); if (Math.abs(at - want) < Math.abs(best - want)) best = at; };
  for (const [a, b] of blocked.sort((x, y) => x[0] - y[0])) { look(cursor, a); cursor = Math.max(cursor, b); }
  look(cursor, Infinity);
  return best;
}
/** The start nearest to `want` where a clip of this length has room. `except`: the clip that is moved. */
export const freeStart = (clips: readonly Span[], want: Ms, length: Ms, except?: Id): Ms =>
  nearest(clips.filter(c => c.id !== except).map(c => [c.start - length, c.start + c.length]), 0, want);
/** How far the clip at `at` may grow on both sides. `to` is Infinity when nothing follows. */
export function freeSpan(clips: readonly Span[], at: Ms, except?: Id): { from: Ms; to: Ms } {
  let from = 0, to = Infinity;
  for (const c of clips) {
    if (c.id === except) continue;
    if (c.start + c.length <= at + EPS) from = Math.max(from, c.start + c.length);
    if (c.start >= at - EPS) to = Math.min(to, c.start);
  }
  return { from, to };
}
/** How far these can really be moved together, when `want` is asked: each on its own track, beside what stays there. */
function freeShift(groups: { moved: readonly Thing[]; stay: readonly Thing[] }[], want: Ms): Ms {
  const blocked = groups.flatMap(g => g.moved.flatMap(m => g.stay.map((s): [Ms, Ms] => {
    const d = timeOf(s) - timeOf(m);
    return 'length' in m && 'length' in s ? [d - m.length, d + s.length] : [d - APART, d + APART];
  })));
  return nearest(blocked, -Math.min(...groups.flatMap(g => g.moved.map(timeOf))), want);
}
const moved = <T extends Thing>(x: T, by: Ms): T => ('start' in x ? { ...x, start: tidy(x.start + by) } : { ...x, t: tidy(x.t + by) });

/** The fades of a clip that became shorter get shorter with it, each by its share. */
function fitted(c: Clip): Clip {
  const sum = (c.fadeIn ?? 0) + (c.fadeOut ?? 0);
  if (sum <= c.length) return c;
  const less = (v?: Ms) => (v && Math.floor(v * c.length / sum * 1000) / 1000) || undefined;
  return merge(c, { fadeIn: less(c.fadeIn), fadeOut: less(c.fadeOut) });
}
const pictures = (t: Tracks, id: Id): Kind<'pictures'> | undefined => { const on = trackOf(t, id); return on?.kind === 'pictures' ? on : undefined; };
const withClip = (t: Tracks, id: Id) => { const on = trackWith(t, id), clip = clipOf(t, id); return on?.kind === 'pictures' && clip ? { on, clip } : undefined; };
const putClip = (t: Tracks, on: Kind<'pictures'>, c: Clip): Tracks => put(t, holding(on, [...on.clips.filter(x => x.id !== c.id), fitted(c)]));

// ── any things ──────────────────────────────────────────────────────
/** Clips, keys and marks, together and by the same time, as near to `by` as there is room. `to`: another track of pictures, for clips that stand on one track. */
export function moveThings(t: Tracks, which: readonly Id[], by: Ms, to?: Id): Tracks {
  const chosen = new Set(which), from = t.tracks.filter(x => things(x).some(y => chosen.has(y.id)));
  if (!from.length) return t;
  const other = to !== undefined && from.length === 1 && from[0]!.kind === 'pictures' && from[0]!.id !== to ? pictures(t, to) : undefined;
  const groups = from.map(x => ({ on: other ?? x, moved: things(x).filter(y => chosen.has(y.id)), stay: other ? other.clips : things(x).filter(y => !chosen.has(y.id)) }));
  if (other && other.clips.length + groups[0]!.moved.length > MAX_CLIPS) return t;
  if (!by && !other) return t;
  const shift = freeShift(groups, by);
  if (Math.abs(shift) < EPS && !other) return t;
  const next = groups.map(g => holding(g.on, [...g.stay, ...g.moved.map(m => moved(m, shift))]));
  return other ? put(t, holding(from[0]!, things(from[0]!).filter(y => !chosen.has(y.id))), next[0]!) : put(t, ...next);
}
export function removeThings(t: Tracks, which: readonly Id[]): Tracks {
  const gone = new Set(which), from = t.tracks.filter(x => things(x).some(y => gone.has(y.id)));
  return from.length ? put(t, ...from.map(x => holding(x, things(x).filter(y => !gone.has(y.id))))) : t;
}
/** Plain JSON, for the clipboard. */
export interface Copied { from: { name: string; kind: Track['kind']; things: Thing[] }[] }
export function copyThings(t: Tracks, which: readonly Id[]): Copied {
  const chosen = new Set(which);
  return { from: t.tracks.flatMap(x => { const l = things(x).filter(y => chosen.has(y.id)); return l.length ? [{ name: x.name, kind: x.kind, things: l }] : []; }) };
}
/** The first of them at `at`, or as near as there is room, all as they stood to each other. Each to the track it comes from, by name and kind; else to the first of its kind; else to a new one. `track`: there instead, when all come from one track. An input that is not here is added, without a wire. */
export function pasteThings(t: Tracks, copied: Copied, at: Ms, track?: Id): { tracks: Tracks; ids: Id[] } {
  const from = copied.from.filter(f => f.things.length), no = { tracks: t, ids: [] };
  if (!from.length) return no;
  let next = t;
  const places = new Map<Id, Thing[]>();
  for (const f of from) {
    const same = next.tracks.filter(x => x.kind === f.kind), wish = from.length === 1 ? same.find(x => x.id === track) : undefined;
    let on = (wish ?? same.find(x => x.name === f.name) ?? same[0])?.id;
    if (on === undefined) { const made = addTrack(next, f.kind, f.name); if (made.id === null) return no; next = made.tracks; on = made.id; }
    // Two tracks that would share one place: what lies over each other there gets a track of its own.
    if (places.has(on)) { const made = addTrack(next, f.kind, f.name); if (made.id === null) return no; next = made.tracks; on = made.id; }
    places.set(on, f.things);
  }
  const groups = [...places].map(([id, list]) => ({ on: trackOf(next, id)!, moved: list, stay: things(trackOf(next, id)!) }));
  if (groups.some(g => g.stay.length + g.moved.length > MAX_CLIPS)) return no;
  const shift = freeShift(groups, at - Math.min(...from.flatMap(f => f.things.map(timeOf)))), fresh = ids(next), made: Id[] = [];
  const inputs = [...new Set(from.flatMap(f => f.things.flatMap(x => ('in' in x ? [x.in] : []))))].filter(n => !next.inputs.includes(n));
  const one = (x: Thing, on: Track): Thing => {
    const id = fresh('length' in x ? 'clip' : 'v' in x ? 'key' : 'mark');
    made.push(id);
    const y = { ...moved(x, shift), id };
    return on.kind === 'value' && 'v' in y ? { ...y, v: held(on, y.v as number) } : y;
  };
  next = put(next, ...groups.map(g => holding(g.on, [...g.stay, ...g.moved.map(x => one(x, g.on))])));
  return { tracks: inputs.length ? { ...next, inputs: [...next.inputs, ...inputs] } : next, ids: made };
}

// ── clips ───────────────────────────────────────────────────────────
/** At the nearest free place. The input must be one of the node (`addInput`). */
export function addClip(t: Tracks, track: Id, clip: Omit<Clip, 'id'>): Made {
  const on = pictures(t, track);
  if (!on || !t.inputs.includes(clip.in) || on.clips.length >= MAX_CLIPS) return { tracks: t, id: null };
  const id = ids(t)('clip'), length = Math.max(SHORTEST, tidy(clip.length));
  return { tracks: putClip(t, on, merge<Clip>({ ...clip, id, length, start: tidy(freeStart(on.clips, clip.start, length)) }, {})), id };
}
/** The start of one clip; its length stays. `to`: another track of pictures. */
export function moveClip(t: Tracks, id: Id, start: Ms, to?: Id): Tracks {
  const clip = clipOf(t, id);
  return clip ? moveThings(t, [id], start - clip.start, to) : t;
}
/**
 * One edge goes to `at` and stops at the neighbour. At the left edge the picture under the head stays the same: `from` goes along, and it
 * stops where the film begins. `endless`: the content has no beginning (an image, a live feed). A clip that begins `again` keeps its `from`.
 */
export function trimClip(t: Tracks, id: Id, edge: 'start' | 'end', at: Ms, endless = false): Tracks {
  const was = withClip(t, id);
  if (!was) return t;
  const { on, clip } = was, end = clip.start + clip.length, free = freeSpan(on.clips, clip.start, id), film = !endless && !clip.again;
  let next: Clip;
  if (edge === 'end') next = { ...clip, length: tidy(Math.min(free.to, Math.max(clip.start + SHORTEST, at)) - clip.start) };
  else {
    const low = Math.max(free.from, film ? clip.start - (clip.from ?? 0) : 0), start = tidy(Math.max(low, Math.min(at, end - SHORTEST)));
    next = merge(clip, { start, length: tidy(end - start), ...(film && { from: tidy((clip.from ?? 0) + start - clip.start) || undefined }) });
  }
  return next.start === clip.start && next.length === clip.length ? t : putClip(t, on, next);
}
/** Two clips that show what the one showed; the fades stay on the outer ends. The right one is new. A clip that begins `again` begins at `from` in the right one too. */
export function splitClip(t: Tracks, id: Id, at: Ms): Made {
  const was = withClip(t, id), no: Made = { tracks: t, id: null };
  if (!was || was.on.clips.length >= MAX_CLIPS) return no;
  const { on, clip } = was, left = tidy(at - clip.start), right = ids(t)('clip');
  if (left < SHORTEST || clip.length - left < SHORTEST) return no;
  const first = merge(clip, { length: left, fadeOut: undefined }), second = merge(clip, { id: right, start: tidy(clip.start + left), length: tidy(clip.length - left), fadeIn: undefined, ...(!clip.again && { from: tidy((clip.from ?? 0) + left) }) });
  return { tracks: put(t, holding(on, [...on.clips.filter(c => c !== clip), fitted(first), fitted(second)])), id: right };
}
/** All clips under `at`: of these, or for null of every track that is not locked. `ids`: the new ones, on the right. */
export function splitAt(t: Tracks, which: readonly Id[] | null, at: Ms): { tracks: Tracks; ids: Id[] } {
  const made: Id[] = [];
  let next = t;
  for (const x of t.tracks) if (x.kind === 'pictures') for (const c of x.clips) {
    if (which ? !which.includes(c.id) : x.locked) continue;
    const s = splitClip(next, c.id, at);
    next = s.tracks;
    if (s.id !== null) made.push(s.id);
  }
  return { tracks: next, ids: made };
}
/** What the clip says about itself. Its place and length have their own functions. `undefined` takes a field away. A fade stops at the other one: a hand on one handle never moves the other. */
export function setClip(t: Tracks, id: Id, change: { [K in keyof Omit<Clip, 'id' | 'start' | 'length'>]?: Clip[K] | undefined }): Tracks {
  const was = withClip(t, id);
  if (!was || ('in' in change && !t.inputs.includes(change.in!))) return t;
  const { clip } = was, c = { ...change }, room = (v: Ms | undefined, other: Ms | undefined) => (v === undefined ? v : tidy(Math.min(v, clip.length - (other ?? 0))) || undefined);
  if ('fadeIn' in c) c.fadeIn = room(c.fadeIn, 'fadeOut' in c ? 0 : clip.fadeOut);
  if ('fadeOut' in c) c.fadeOut = room(c.fadeOut, 'fadeIn' in c ? c.fadeIn : clip.fadeIn);
  if ('from' in c) c.from = tidy(c.from ?? 0) || undefined;
  const next = merge<Clip>(clip, c);
  return alike(next, clip) ? t : putClip(t, was.on, next);
}

// ── keys and marks ──────────────────────────────────────────────────
const held = (on: Kind<'value'>, v: number): number => Math.min(on.max, Math.max(on.min, v));
/** A track of keys that takes such a value. */
const keysFor = (on: Track | undefined, v: number | Colour | undefined, ease: string | undefined): on is Kind<'value'> | Kind<'colour'> =>
  (on?.kind === 'value' || on?.kind === 'colour') && (v === undefined || (on.kind === 'value') === (typeof v === 'number')) && (ease === undefined || EASES.includes(ease));
const near = <T extends { t: Ms }>(list: readonly T[], at: Ms): T | undefined => list.find(k => Math.abs(k.t - at) < APART);
/** One moment holds one key: a new one at the same place changes the one that is there. */
export function addKey(t: Tracks, track: Id, at: Ms, v: number | Colour, ease?: string): Made {
  const on = trackOf(t, track);
  if (!keysFor(on, v, ease)) return { tracks: t, id: null };
  const there = near<Key<unknown>>(on.keys, tidy(at));
  if (there) return { tracks: setKey(t, there.id, { v, ...(ease !== undefined && { ease }) }), id: there.id };
  if (on.keys.length >= MAX_CLIPS) return { tracks: t, id: null };
  const id = ids(t)('key');
  return { tracks: put(t, holding(on, [...on.keys, { id, t: tidy(at), v: on.kind === 'value' ? held(on, v as number) : v, ...(ease !== undefined && { ease }) } as Thing])), id };
}
/** Its place, its value, the way to the next one. On the place of another key it stops just beside it. */
export function setKey(t: Tracks, id: Id, change: { t?: Ms; v?: number | Colour; ease?: string }): Tracks {
  const { t: at, v, ease } = change, was = trackWith(t, id);
  if (!keysFor(was, v, ease)) return t;
  if (at !== undefined) t = moveThings(t, [id], tidy(at) - was.keys.find(k => k.id === id)!.t);
  const on = trackWith(t, id) as Kind<'value'> | Kind<'colour'>, key = on.keys.find(k => k.id === id)!;
  const next = { ...key, ...(v !== undefined && { v: on.kind === 'value' ? held(on, v as number) : v }), ...(ease !== undefined && { ease }) } as Thing;
  return alike(next, key) ? t : put(t, holding(on, [...on.keys.filter(k => k !== key), next]));
}
/** At the place of another mark: that one. */
export function addMark(t: Tracks, track: Id, at: Ms): Made {
  const on = trackOf(t, track);
  if (on?.kind !== 'events') return { tracks: t, id: null };
  const there = near(on.marks, tidy(at));
  if (there || on.marks.length >= MAX_CLIPS) return { tracks: t, id: there?.id ?? null };
  const id = ids(t)('mark');
  return { tracks: put(t, holding(on, [...on.marks, { id, t: tidy(at) }])), id };
}

// ── tracks ──────────────────────────────────────────────────────────
/** What every Timeline has: a track or an input may not take these names. */
const OUTPUTS = ['Picture', 'Position', 'Finished'], INPUTS = ['Start', 'Ends After'];
/** `wish`; when it is taken `wish 2`, and after `Film 2` comes `Film 3`. */
function freeName(taken: readonly string[], wish: string): string {
  wish = wish.trim();
  if (!taken.includes(wish)) return wish;
  const [, base, number] = /^(.*\S) (\d+)$/.exec(wish) ?? [, wish, '1'];
  let n = Number(number) + 1;
  while (taken.includes(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}
const NAMES: Record<Track['kind'], string> = { pictures: 'Pictures', value: 'Value', colour: 'Colour', events: 'Events' };
const trackNames = (t: Tracks, except?: Id): string[] => [...OUTPUTS, ...t.tracks.filter(x => x.id !== except).map(x => x.name)];
/** `before`: the id of the track that comes after it, null: the last one. Absent: pictures in front of all others, the rest at the end. */
export function addTrack(t: Tracks, kind: Track['kind'], name = '', before?: Id | null): Made {
  if (t.tracks.length >= MAX_TRACKS) return { tracks: t, id: null };
  const id = ids(t)('track'), all = { id, name: freeName(trackNames(t), name.trim() || NAMES[kind]) };
  const track: Track = kind === 'pictures' ? { ...all, kind, clips: [] } : kind === 'events' ? { ...all, kind, marks: [] } : kind === 'value' ? { ...all, kind, keys: [], min: 0, max: 1 } : { ...all, kind, keys: [] };
  const i = before === undefined ? (kind === 'pictures' ? 0 : -1) : t.tracks.findIndex(x => x.id === before), at = i < 0 ? t.tracks.length : i;
  return { tracks: { ...t, tracks: [...t.tracks.slice(0, at), track, ...t.tracks.slice(at)] }, id };
}
/** `before` null: the last one, behind all others. */
export function moveTrack(t: Tracks, id: Id, before: Id | null): Tracks {
  const it = trackOf(t, id), rest = t.tracks.filter(x => x !== it), i = before === null ? rest.length : rest.findIndex(x => x.id === before);
  if (!it || i < 0) return t;
  const tracks = [...rest.slice(0, i), it, ...rest.slice(i)];
  return tracks.every((x, k) => x === t.tracks[k]) ? t : { ...t, tracks };
}
export const removeTrack = (t: Tracks, id: Id): Tracks => (trackOf(t, id) ? { ...t, tracks: t.tracks.filter(x => x.id !== id) } : t);
/** A name that is taken gets a number. The wires of its output go along with a new name: it is the same track, by its id. New limits hold for its keys too. */
export function setTrack(t: Tracks, id: Id, change: { name?: string; locked?: boolean; hidden?: boolean; min?: number; max?: number; unit?: string }): Tracks {
  const was = trackOf(t, id);
  if (!was) return t;
  const { name, locked, hidden, min, max, unit } = change;
  const more: Record<string, unknown> = { ...(name?.trim() && { name: freeName(trackNames(t, id), name) }), ...(locked !== undefined && { locked: locked || undefined }), ...(hidden !== undefined && was.kind === 'pictures' && { hidden: hidden || undefined }), ...(unit !== undefined && was.kind === 'value' && { unit: unit.trim() || undefined }) };
  let next = merge(was as unknown as Record<string, unknown>, more) as unknown as Track;
  if (next.kind === 'value' && (min !== undefined || max !== undefined)) {
    const on = { ...next, min: min ?? next.min, max: max ?? next.max };
    if (!(on.min < on.max)) return t;
    next = { ...on, keys: on.keys.map(k => (held(on, k.v) === k.v ? k : { ...k, v: held(on, k.v) })) };
  }
  return alike(next, was) ? t : put(t, next);
}

// ── inputs ──────────────────────────────────────────────────────────
/** The name may differ from the wish, when that is taken. */
export function addInput(t: Tracks, name = 'Film 1'): { tracks: Tracks; name: string } {
  const free = freeName([...INPUTS, ...t.inputs], name.trim() || 'Film 1');
  return { tracks: { ...t, inputs: [...t.inputs, free] }, name: free };
}
const clipsNow = (t: Tracks, change: (clips: Clip[]) => Clip[]): Track[] => t.tracks.map(x => { if (x.kind !== 'pictures') return x; const clips = change(x.clips); return clips.length === x.clips.length && clips.every((c, i) => c === x.clips[i]) ? x : { ...x, clips }; });
/** Its clips go along, and so does its wire when the tracks are written (`setSetting`). One rename in one edit: with several at once nobody can say which is which. */
export function renameInput(t: Tracks, from: string, to: string): Tracks {
  if (!t.inputs.includes(from) || !to.trim() || to.trim() === from) return t;
  const name = freeName([...INPUTS, ...t.inputs.filter(x => x !== from)], to);
  return name === from ? t : { inputs: t.inputs.map(x => (x === from ? name : x)), tracks: clipsNow(t, l => l.map(c => (c.in === from ? { ...c, in: name } : c))) };
}
/** Its clips go with it. */
export const removeInput = (t: Tracks, name: string): Tracks => (t.inputs.includes(name) ? { inputs: t.inputs.filter(x => x !== name), tracks: clipsNow(t, l => l.filter(c => c.in !== name)) } : t);
