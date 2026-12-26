// A fade of an Automata (build.md §5): the logic has already changed, only what one sees passes slowly. Pure, and all it keeps is plain JSON.
import type { Colour, Machine, MachineKey, Ms, Picture, Point, Run, RunId, Value, Visit } from '@artlux/ix-contracts';
import { isRef } from '@artlux/ix-contracts';
import { fits, own } from './convert.ts';

type Values = Record<string, Value>;
interface Change { since: Ms; fade: Ms }
/**
 * What an Automata remembers while it fades. `run`: what it shows, null for no block. `from`: what fades out, as it was at `t`; null when
 * nothing was ever shown before. `gone`: the source that has to leave first, and its weight. `now`: what it gave in the last frame
 * without the mix, so a change in the middle can be mixed for its own moment and not for that of an image.
 */
interface Fading extends Change { run: RunId | null; t: Ms; from: Values | null; gone: Record<string, Gone>; now: Values }
/**
 * Without a fade: only when two of its blocks run at once, or while the time of a fade is not over, also of one that nobody saw. `heard`:
 * all moves before this time have been seen. When another block is shown and no move is newer, it was an edit, which cuts: the last move
 * left may be old, and its fade long. At the very same time it is a move: a hand that comes late counts from the last frame.
 */
export type Shown = (Fading | { run: RunId | null }) & { heard: Ms };
/** How far a fade is, for whoever fades something else with the picture. `is`: 0 to 1, how much of the shown block is there. `left`: ms until it is over. Null: this is no Automata that remembers something. */
export function fadeNow(m: unknown, t: Ms): { run: RunId | null; is: number; left: Ms } | null {
  if (typeof m !== 'object' || m === null || !('heard' in m) || !('run' in m)) return null;
  const s = m as Shown, on = 'since' in s && s.from !== null && t < s.since + s.fade;
  return { run: s.run, is: on ? Math.max(0, (t - s.since) / s.fade) : 1, left: on ? s.since + s.fade - t : 0 };
}
interface Weighed { p: Picture | null; w: number }
/** For a list: one for each of its values. */
type Gone = Weighed | null | Gone[];

/**
 * The change that brought what is shown, when its arrow has a fade. Told by the run, not by the states: a state inside that moves while
 * the same block goes on changes nothing one can see. A block started at the very moment its state was entered; later than that, it was
 * an edit, which cuts. With no block, or when a block of an outer state comes back because the inner one ended, nothing has started:
 * then it is the latest move. Several levels at that moment: a state that starts its own first state changes both, and only the outer
 * one has an arrow; so the deepest that HAS a fade counts.
 */
function latest({ visit, key, machine, shown }: Frame, back: boolean): Change | undefined {
  const started = shown && !back;
  let since = started ? shown.since : -Infinity, fade = 0;
  for (let k = key, m = machine; ;) {
    const r = own(visit.machines, k);
    if (!r) break;
    if (r.since > since) { since = r.since; fade = 0; }
    if (r.since === since && r.fade! > 0) fade = r.fade!;
    m = own(m?.states, r.at)?.inside;
    if (!m || started && k === shown.by) break;      // most Automata have one level: no key is put together for them, in any frame
    k += `/${r.at}`;
  }
  return fade ? { since, fade } : undefined;
}

/** Is the time of a fade not over, at any level? Also one below what is shown: when an edit takes that away, its last move must not look new. */
function running({ visit, key, machine, before }: Frame): boolean {
  for (let k = key, m = machine; m;) {
    const r = own(visit.machines, k);
    if (!r) break;
    if (r.fade! > 0 && before < r.since + r.fade!) return true;
    m = own(m.states, r.at)?.inside; k += `/${r.at}`;
  }
  return false;
}

/** All that a fade needs of its frame. `last` and `before`: what the Automata showed in the last frame, and its time. `lamps`: does this output go to lamps only? */
export interface Frame { visit: Visit; key: MachineKey; machine: Machine | undefined; shown: Run | undefined; /** More than one of its blocks runs. */ several: boolean; last: Values | undefined; before: Ms; t: Ms; films: Record<string, Values>; lastFilms: Record<string, Values>; lamps: (pin: string) => boolean }

/**
 * What the Automata gives, and what it must remember: nothing when it does not fade. A fade is remembered for one frame more than it is
 * seen: a change that happened just before the end is only heard then, and at any number of images per second it must start from the
 * same picture.
 */
export function pass(x: Frame, known: Shown | undefined, now: Values): { out: Values; memory?: Shown } {
  // Not there in the last frame: an Undo has brought the Automata back, and it begins again, whatever it still remembers.
  const was = x.last && known;
  const run = x.shown?.id ?? null, old = was && 'since' in was ? was : undefined;
  const open = <T extends Change>(c: T | undefined): T | undefined => c && x.before < c.since + c.fade ? c : undefined;
  let f: Fading | undefined; const heard = x.before;
  if (was?.run === run) f = open(old);
  else {
    const c = open(latest(x, run !== null && was !== undefined && was.run !== null && run < was.run));
    if (c && !(was && c.since < was.heard)) f = { ...c, run, t: x.before, ...captured(c.since), now };
  }
  // Without this a block that is seen again, while the time of its own fade is not over, would look as if it had just started.
  if (!f) return x.several || running(x) ? { out: now, memory: { run, heard } } : { out: now };
  return { out: seen(f, now, x.t, x.t, x.films), memory: { ...f, now, heard } };

  function captured(when: Ms): Pick<Fading, 'from' | 'gone'> {
    // Never shown, so there is nothing to pass from: a fade from black here would be a dark hole in the fade of whoever is around.
    if (!x.last) return { from: null, gone: {} };
    const from: Values = {}, gone: Fading['gone'] = {};
    for (const [pin, v] of Object.entries(old ? seen(old, old.now, when, x.before, x.lastFilms) : x.last)) { const l = levelled(v); from[pin] = l.v; if (l.gone) gone[pin] = l.gone; }
    return { from, gone };
  }
  /** The mix as it stands at `at`, with the films at the time they have at `clock`. */
  function seen(f: Fading, now: Values, at: Ms, clock: Ms, films: Record<string, Values>): Values {
    const k = Math.min(1, Math.max(0, (at - f.since) / f.fade)), left = 1 - Math.min(1, Math.max(0, (at - f.since) / LEAVE));
    if (!f.from || k === 1) return now;
    const out: Values = {}, how: How = { k, age: clock - f.t, films, dark: false };
    for (const pin in now) {
      const a = own(f.from, pin), b = now[pin]!, g = own(f.gone, pin);
      // A pin that an edit has just added has nothing to come from.
      out[pin] = a === undefined ? b : mixed(g && left ? again(a, g, left) : a, b, a === null || b === null || Array.isArray(b) ? { ...how, dark: x.lamps(pin) } : how);
    }
    return out;
  }
}
/** `age`: how long ago `from` was taken. `dark`: nothing means black here, also for a number. */
interface How { k: number; age: Ms; films: Record<string, Values>; dark: boolean }

const isPicture = (v: Value): v is Picture => fits(v, 'picture'), isColour = (v: Value): v is Colour => fits(v, 'colour'), isPoint = (v: Value): v is Point => fits(v, 'point');
const BLACK: Colour = { r: 0, g: 0, b: 0 };
/** Written so that no sum can become infinite. `+ 0`: JSON cannot write -0. */
const line = (a: number, b: number, k: number): number => a === b ? b : a * (1 - k) + b * k + 0;

/** By content: after a restore nothing is the same object any more. `a` is small, so a `b` that holds itself 2^n times is no danger. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every(x => Object.hasOwn(b, x) && same((a as Values)[x], (b as Values)[x]));
}

const names = (v: Value): boolean => isRef(v) || Array.isArray(v) && v.some(isRef);
/** Nothing counts as black for a picture and a colour, also in a list; for a number only where it goes to lamps, elsewhere it means the default of whoever reads it. A point has no black. What cannot be mixed comes at once. */
function mixed(a: Value, b: Value, how: How): Value {
  if (same(a, b)) return b;
  const { k } = how;
  const both = (is: (v: Value) => boolean) => (a === null || is(a)) && (b === null || is(b));
  // Half a thing cannot be drawn: names change in the middle of the fade.
  if (names(a) || names(b)) return k < 0.5 ? a : b;
  if (both(isPicture)) return { kind: 'mix', a: older(a as Picture | null, how), b: b as Picture | null, amount: k };
  if (both(v => typeof v === 'number')) return a !== null && b !== null || how.dark ? line(a as number ?? 0, b as number ?? 0, k) : b;
  if (both(isColour)) { const x = a as Colour ?? BLACK, y = b as Colour ?? BLACK; return { r: line(x.r, y.r, k), g: line(x.g, y.g, k), b: line(x.b, y.b, k) }; }
  if (both(Array.isArray)) {
    const x = a as Value[] | null, y = b as Value[] | null;
    return x && y && x.length !== y.length ? b : (x ?? y)!.map((_, i) => mixed(x ? x[i]! : null, y ? y[i]! : null, how));
  }
  return a !== null && b !== null && isPoint(a) && isPoint(b) ? { x: line(a.x, b.x, k), y: line(a.y, b.y, k) } : b;
}

/** Nobody computes the old block any more, so its films are moved on here. One that still plays, wherever that is, has one time on all screens: that of the node that plays it. */
function older(p: Picture | null, how: How): Picture | null {
  if (p?.kind === 'mix') return { ...p, a: older(p.a, how), b: older(p.b, how) };
  if (p?.kind === 'placed') { const picture = older(p.picture, how)!; return picture === p.picture ? p : { ...p, picture }; }
  if (p?.kind === 'stack') return { ...p, layers: p.layers.map(l => ({ ...l, picture: older(l.picture, how)! })) };
  if (p?.kind !== 'film') return p;
  const by = own(how.films, p.player.slice(0, p.player.lastIndexOf('/')));      // `<run>/<node>/<number or clip>`
  for (const pin in by) { const v = by[pin]!; if (isPicture(v) && v.kind === 'film' && v.player === p.player) return v; const l = isPicture(v) && v.kind === 'stack' ? v.layers.find(l => l.picture.kind === 'film' && l.picture.player === p.player) : undefined; if (l) return l.picture; }
  return p.playing ? { ...p, time: p.time + how.age } : p;
}

/** Less than half a step of a lamp or a screen, for all that is left out together. */
const UNSEEN = 1 / 512;
/** Sources that fade out together, at most: each film stays open, and a graphics card plays only a few in 4K. The least visible one goes first; only taps much faster than the fade get here. */
const MOST = 8;
/** The eighth may still weigh a tenth of the picture: it leaves in this time, not in one image. */
const LEAVE: Ms = 100;
const again = (v: Value, g: Gone, left: number): Value => !g ? v : Array.isArray(g) ? (v as Value[]).map((x, i) => again(x, g[i]!, left)) : { kind: 'mix', a: v as Picture | null, b: g.p, amount: g.w * left };
/** As in ix-room: what is one source there is one here. The same picture at two places is two; a mix has a name only inside a placed picture, where it is small (`flat`). */
const source = (p: Picture | null): string => p?.kind === 'placed' ? `placed ${p.transform.m.join(' ')} (${source(p.picture)})` : p?.kind === 'mix' ? `mix ${p.amount} (${source(p.a)}) (${source(p.b)})` : p?.kind === 'stack' ? `stack ${p.layers.map(l => `${l.opacity} (${source(l.picture)})`).join(' ')}` : p?.kind === 'live' ? `live ${p.from} ${p.source}` : p === null ? '' : p.kind === 'film' ? `film ${p.player}` : p.kind === 'image' ? `image ${p.file}` : p.kind === 'scene' ? `scene ${p.run}/${p.node}` : p.kind === 'page' ? `page ${p.run}/${p.page}` : p.kind === 'fill' ? `fill ${p.colour.r} ${p.colour.g} ${p.colour.b}` : '';

const whole = (p: Picture): Picture | null => { const { v, gone } = levelled(p); return (gone ? again(v, gone, 1) : v) as Picture | null; };
/** A placed picture and a stack are one source, whatever they show: a mix in it is made flat for itself. What `levelled` lets go slowly stays here, for nobody could take it out later. */
function flat(p: Picture | null): Picture | null {
  if (p?.kind === 'stack') {
    // A film that was only getting ready will never have its turn here.
    const layers = p.layers.flatMap(l => { const picture = l.opacity > 0 ? whole(l.picture) : null; return picture ? [picture === l.picture ? l : { ...l, picture }] : []; });
    return !layers.length ? null : layers.length === p.layers.length && layers.every((l, i) => l === p.layers[i]) ? p : { ...p, layers };
  }
  if (p?.kind !== 'placed') return p;
  const picture = whole(p.picture);
  return picture === p.picture ? p : picture && { ...p, picture };
}

/**
 * A visitor who taps again and again puts each fade inside the next one, and the room looks only 32 mixes deep. So what fades out is
 * written again as a flat sum: each source once, with its weight, then as few mixes as it takes (3 deep for 8 sources). The picture is
 * the same; only what nobody can see any more is left out, or every tap would keep one more film open.
 */
function levelled(v: Value): { v: Value; gone?: Gone } {
  if (Array.isArray(v)) { const l = v.map(levelled); return { v: l.map(x => x.v), ...(l.some(x => x.gone) && { gone: l.map(x => x.gone ?? null) }) }; }
  if (!isPicture(v) || v.kind !== 'mix') return { v: isPicture(v) ? flat(v) : v };
  // Row by row, adding up what leads to the same picture: a mix that holds the same one 2^n times is looked at n times.
  const rows: Weighed[][] = [];
  for (let row = new Map<Picture | null, number>([[v, 1]]); row.size;) {
    const next = new Map<Picture | null, number>(), ends: typeof rows[number] = [], add = (p: Picture | null, w: number) => { if (w > 0) next.set(p, (next.get(p) ?? 0) + w); };
    for (const [p, w] of row) if (p?.kind === 'mix') { const k = Math.min(1, Math.max(0, p.amount)); add(p.a, w * (1 - k)); add(p.b, w * k); } else ends.push({ p: flat(p), w });
    rows.push(ends); row = next;
  }
  const all = new Map<string, Weighed>();
  for (const e of rows.reverse().flat()) { const s = source(e.p), same = all.get(s); if (same) same.w += e.w; else all.set(s, { ...e }); }      // the deepest is the oldest: it stays at the bottom
  const order = [...all].sort(([, a], [, b]) => a.w - b.w);
  let lost = 0, left = all.size, gone: Weighed | undefined;
  for (const [s, e] of order) {
    if ((lost += e.w) > UNSEEN && left <= MOST) { if (left === MOST) { gone = e; all.delete(s); } break; }
    all.delete(s); left--;
  }
  const join = (l: Weighed[]): Weighed => {
    if (l.length === 1) return l[0]!;
    const half = Math.ceil(l.length / 2), a = join(l.slice(0, half)), b = join(l.slice(half)), w = a.w + b.w;
    return { p: { kind: 'mix', a: a.p, b: b.p, amount: b.w / w }, w };
  };
  const rest = join([...all.values()]);
  return { v: rest.p, ...(gone && { gone: { p: gone.p, w: gone.w / (gone.w + rest.w) } }) };
}
