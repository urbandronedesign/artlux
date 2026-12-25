// The Timeline: the simple one with Film 1 and Film 2, and the one with tracks (plans/artlux-interactive/timeline.md §10). Only time moves its head; the author's hand in the editor is the one exception.
import { readTracks } from '@artlux/ix-contracts';
import type { Clip, Ms, NodeCtx, NodeOut, Picture, Track, Tracks, Value } from '@artlux/ix-contracts';
import { clock, clockFrom } from './clock.ts';
import type { Clock, Fire } from './clock.ts';
import { colourAt, valueAt } from './ease.ts';

/** `base`: where the head was put; it plays from there since `start`. `stands`: it does not play. `seen`: every mark up to this moment has been fired or passed over. `first`: a mark at 0 is still to come. `round`: in a loop, the Length it goes round with. */
export interface Head extends Clock { base?: Ms; stands?: true; seen?: Ms; first?: true; round?: Ms }
/** What is shown needs time to open: a film stands still on its first picture, unseen, this long before its turn; a live picture, an image and a scene are there unseen too. */
export const READY_MS = 2000;
/** The editor counts in milliseconds with fractions: an end and the start after it may lie a rounding apart. As much as `readTracks` allows. */
const NEAR = 0.001;
/** After a PC that slept, in a very short loop: more rounds than this are not told one by one. */
const MAX_ROUNDS = 100;

// The setting is a text, and the same object in every frame: read once.
const known = new WeakMap<object, ReturnType<typeof readTracks>>();
function tracksOf(set: Record<string, Value>): ReturnType<typeof readTracks> {
  let r = known.get(set);
  if (!r) {
    r = readTracks(set.Tracks);
    // The file may hold them in any order.
    const sorted = (t: Track): Track => t.kind === 'pictures' ? { ...t, clips: [...t.clips].sort((a, b) => a.start - b.start) } : t.kind === 'events' ? { ...t, marks: [...t.marks].sort((a, b) => a.t - b.t) } : { ...t, keys: [...t.keys as { t: Ms }[]].sort((a, b) => a.t - b.t) } as Track;
    if (r.tracks) r = { wrong: null, tracks: { ...r.tracks, tracks: r.tracks.tracks.map(sorted) } };
    known.set(set, r);
  }
  return r;
}

export function createTimeline(ctx: NodeCtx): Head {
  const c = clockFrom(ctx, 'Start', ctx.set.Length as number);
  return c.start !== null && tracksOf(ctx.set).tracks ? { ...c, first: true } : c;
}

export function updateTimeline(ctx: NodeCtx, i: Record<string, Value>, m: Head): NodeOut<Head> {
  const after = i['Ends After'] as number, length = after > 0 ? after * 1000 : ctx.set.Length as number, loop = ctx.set.Loop === true, { tracks, wrong } = tracksOf(ctx.set);
  // A loop has no end (0 for the clock). Switched on after the end, it goes on; switched off, the round it is in is the last.
  // A head that was put at `base` lives as if it had started that much earlier.
  const { stands, seen, first, round, base: put = 0, ...plain } = m;
  let base = put;
  // Loop switched off, or another Length: the rounds that are over do not count any more, and the head stays where it is in its round.
  if (round !== undefined && plain.start !== null && !stands && (!loop || length !== round)) {
    const lived = Math.max(0, ctx.t - ctx.dt - plain.start + base), at = lived % round;
    base -= lived - at + (loop ? at - at % length : 0);
  }
  const starts = ctx.events.filter(e => e.pin === 'Start');
  const moved = clock(ctx, { ...plain, start: stands || plain.start === null ? null : plain.start - base, done: loop && plain.start !== null ? false : plain.done }, 'Start', loop ? 0 : length);
  const { done: ended } = moved;
  let { fire } = moved;
  let next: Head;
  if (starts.length || !stands && !base) next = { start: moved.start, done: moved.done, length: moved.length };
  else next = { start: plain.start, done: stands ? false : ended, length: moved.length, base, ...(stands && { stands }) };
  // The author's hand comes last: what the clock would have said this very moment is not its doing.
  if (ctx.head) {
    const at = Math.min(length, Math.max(0, ctx.head.at)), end = !loop && at >= length;
    next = { start: ctx.t, done: end && ctx.head.playing, length: moved.length, ...(at > 0 && { base: at }), ...(!ctx.head.playing && { stands: true }) };
    const begun = starts.at(-1)?.t; fire = fire.filter(f => begun !== undefined && f.t! <= begun);
  }
  if (loop && next.start !== null) next.round = length;
  const { start, done } = next, still = next.stands === true;
  const past = start === null ? 0 : (next.base ?? 0) + (still ? 0 : Math.max(0, ctx.t - start)), at = start === null ? 0 : done ? length : loop && !still ? past % length : Math.min(length, past);

  if (!tracks) return { out: { Picture: start === null ? null : simple(ctx, i, at, length, !done && !still), Position: at / 1000 }, memory: next, fire, ...(wrong && { problem: wrong }) };

  // Marks: what the head passed since the last frame, in pieces between one Start and the next. A node that was not there meanwhile (dt 0) passed nothing.
  const passed = (from: Ms, begun: Ms, upTo: Ms, also: boolean) => marks(tracks, fire, { start: begun, length, loop }, from, upTo, also);
  if (tracks.tracks.some(t => t.kind === 'events' && t.marks.length)) {
    const from = ctx.dt === 0 && !first ? ctx.t : seen ?? ctx.t - ctx.dt, until = starts[0]?.t ?? ctx.t;
    if (plain.start !== null && !stands && (!plain.done || loop) && !(ctx.head && !starts.length)) passed(first ? plain.start : from, plain.start - base, until, first === true);
    starts.forEach((e, k) => passed(e.t, e.t, starts[k + 1]?.t ?? (ctx.head ? e.t : ctx.t), true));
    // Finished comes after the marks of the same moment, whatever was found first.
    fire.sort((a, b) => a.t! - b.t!);
  }
  const out: Record<string, Value> = { Picture: start === null ? null : stack(ctx, i, tracks, at, length, loop, !done && !still), Position: at / 1000 };
  for (const t of tracks.tracks) if (t.kind === 'value') out[t.name] = valueAt(t.keys, at, t.min); else if (t.kind === 'colour') out[t.name] = colourAt(t.keys, at);
  return { out, memory: { ...next, seen: ctx.t }, fire };
}

/** Film 1, then Film 2, each for its part of the length. */
function simple(ctx: NodeCtx, i: Record<string, Value>, at: Ms, length: Ms, playing: boolean): Value {
  const films = [1, 2].filter(n => i[`Film ${n}`]);
  if (!films.length) return null;
  const part = length / films.length, k = Math.min(films.length - 1, Math.floor(at / part)), n = films[k]!;
  return { kind: 'film', player: `${ctx.run}/${ctx.node}/${n}`, file: i[`Film ${n}`] as string, time: Math.max(0, at - k * part), playing };
}

/** Fires what lies after `from` and not after `upTo`; with `also`, what lies exactly at `from` too. */
function marks(tracks: Tracks, fire: Fire, head: { start: Ms; length: Ms; loop: boolean }, from: Ms, upTo: Ms, also: boolean): void {
  // One round more than counted: at its very edge the division may still say the old one, and `t` decides below.
  const { start, length, loop } = head, last = loop ? Math.floor((upTo - start) / length) + 1 : 0;
  const all: { pin: string; t: Ms }[] = [];
  for (let k = loop ? Math.max(0, Math.floor((from - start) / length) - 1, last - MAX_ROUNDS) : 0; k <= last; k++)
    for (const track of tracks.tracks) if (track.kind === 'events') for (const m of track.marks) {
      const t = start + k * length + m.t;
      if (m.t <= length && (t > from || also && t === from) && t <= upTo) all.push({ pin: track.name, t });
    }
  // Before what the clock said, so that a mark at the very end comes before Finished. Those of one moment: as the tracks stand.
  fire.unshift(...all.sort((a, b) => a.t - b.t));
}

/** All tracks of pictures, the last one lowest. */
function stack(ctx: NodeCtx, i: Record<string, Value>, tracks: Tracks, at: Ms, length: Ms, loop: boolean, playing: boolean): Value {
  const layers: { picture: Picture; opacity: number }[] = [], end = at >= length;
  for (const track of [...tracks.tracks].reverse()) {
    if (track.kind !== 'pictures') continue;
    // At the very end the last picture stays: the one that was there just before.
    const now = end ? track.clips.filter(c => c.start < length && c.start + c.length >= length - NEAR).at(-1)
      : track.clips.find(c => c.start <= at && at < c.start + c.length) ?? track.clips.find(c => c.start > at && c.start - at <= NEAR);
    for (const next of coming(track.clips, i, at, length, loop)) if (next !== now) { const c = i[next.in]!; layers.push({ picture: typeof c === 'string' ? film(ctx, next, c, 0, false) : c as Picture, opacity: 0 }); }
    if (!now) continue;
    const content = i[now.in] ?? null, here = Math.max(0, Math.min(at, length) - now.start);
    if (!content) continue;
    layers.push({ picture: typeof content === 'string' ? film(ctx, now, content, here, playing, end) : content as Picture, opacity: track.hidden ? 0 : light(now, here) });
  }
  return layers.length ? { kind: 'stack', layers } : null;
}
/** NDI looks for the sender in the network first. */
const FIND_MS = 3000;
const byNdi = (p: Picture | null): boolean => p?.kind === 'live' ? p.from === 'ndi' : p?.kind === 'placed' ? byNdi(p.picture) : p?.kind === 'mix' ? byNdi(p.a) || byNdi(p.b) : p?.kind === 'stack' && p.layers.some(l => byNdi(l.picture));
const isLive = (p: Picture): boolean => p.kind === 'live' || p.kind === 'placed' && isLive(p.picture);
/**
 * The clips whose turn comes soon, also in the next round: the next film, the next live picture and the next of all others, for a large image
 * and a scene take their time as well. One of each: a row of short images must not open a whole folder.
 */
function coming(clips: readonly Clip[], i: Record<string, Value>, at: Ms, length: Ms, loop: boolean): Clip[] {
  const found = new Map<string, Clip>();
  for (const round of loop ? [0, length] : [0]) for (const c of clips) {
    const content = i[c.in] as string | Picture | null | undefined, wait = c.start + round - at;
    if (!content || c.start >= length || wait <= 0) continue;
    const film = typeof content === 'string', of = film ? 'film' : isLive(content) ? 'live' : 'other';
    if (!found.has(of) && (film || content.kind !== 'fill') && wait <= (!film && byNdi(content) ? FIND_MS : READY_MS)) found.set(of, c);
  }
  return [...found.values()];
}
function film(ctx: NodeCtx, c: Clip, file: string, here: Ms, playing: boolean, end = false): Picture {
  const from = c.from ?? 0, round = c.again && c.span !== undefined ? c.span - from : 0;
  let time = here;
  // At the very end of a round it is the last picture, not the first one of a round that never comes.
  if (round > 0) { time = here % round; if (end && time <= NEAR && here > NEAR) time = round; }
  return { kind: 'film', player: `${ctx.run}/${ctx.node}/${c.id}`, file, time: from + time, playing };
}
/** 0 to 1: what its fades leave of a clip. */
const light = (c: Clip, here: Ms): number => Math.max(0, Math.min(1, c.fadeIn ? here / c.fadeIn : 1, c.fadeOut ? (c.length - here) / c.fadeOut : 1));
