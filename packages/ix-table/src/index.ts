// Touch points in, pucks and fingers out (contracts: table.ts). One step function: no clock, no chance, no page.
// The host must keep calling it while nothing moves: the hold of a new point and `keepMs` only run on frames.
import type { Ms, Point, PuckId, PuckPose, TableEvent, TableResult, TableSettings, TouchFrame } from '@artlux/ix-contracts';
import { dist, fit, match, rotate, shortest, turnOf, usable } from './geometry.ts';
export { checkShapes } from './shapes.ts';
export { glassWords, POINTS_OF_A_PUCK } from './printed.ts';
export { BEST_THREE, PRINTED_PUCKS, printedPuck, tableSettings, thirdPuck } from './printed.ts';
export type { PrintedPuck } from './printed.ts';

/** Feet land one after another, so a new point waits this long before it may be called a finger. */
const HOLD_MS = 60;
/** A finger has moved only past this: a resting finger jitters by about a millimetre. */
const MOVE_MM = 2;
/**
 * THE RULE for three fingers against a puck stands here and nowhere else (scene-contract §6): what is given out as a finger IS one.
 * Three points make a NEW puck only if they landed within `TOGETHER_MS` of each other. An older one counts too (a foot can
 * be slow: a tilted puck, a sleeve under it) but only after all three have lain still for `SETTLED_MS`: a hand seldom does.
 */
export const TOGETHER_MS = 300, SETTLED_MS = 1000;
/** A finger that was given out and has gone this far has begun something: it is no foot any more, until it lifts. */
export const BEGUN_MM = 10;
/** So long after it landed a point is no longer kept waiting, whatever triangles it might still make: undecided always ends. */
export const DECIDE_MS = 250;
/** Noise around a resting point, a little more than the finger's dead zone. */
const STILL_MM = 3;
/**
 * A lost puck found with its centre this close, plus this much for each ms it was gone (a fast slide, frames dropped),
 * is the same placement: nothing happened. Gone for longer than `SLIDE_MS` it did not slide, and the distance grows no more.
 */
const NEAR_MM = 60, SLIDE_MM_PER_MS = 2, SLIDE_MS = 300;
/**
 * Three points must keep the shape of a puck this long before they are one: three fingers do it for a moment, by chance.
 * Meanwhile, and only they, wait to be fingers; a tap next to them is as quick as ever. If they leave before, it was a puck
 * that only touched the glass, and nobody tapped: so a real tap of three fingers in just that shape is lost too (README).
 * A lost puck is waited for as long, unless it is back in its place. (This and the four rules below
 * marked POC come from the proof of concept that runs on the real table; credit in printed.ts.)
 */
const CONFIRM_MS = 120;
/**
 * Points that were nearly a puck and leave one by one: this long after the first of them it is known who stayed. A finger that
 * tapped in just the wrong place beside two that rest is a tap; three that all go are the feet of a puck.
 */
const LEAVE_MS = 100;
/** POC. No other point this close to the middle: the disc (35 mm) is there, and no finger can be under it. So three points with one there are a hand; and one that comes under a puck is dirt, a sleeve or half a foot, never a finger. */
const BODY_MM = 34;
/** POC. A puck this young whose three points stop keeping their shape was a hand after all. */
const YOUNG_MS = 2000;
/**
 * POC. Looser than recognition, or one noisy frame would drop a puck that was surely there: how far off the three feet may
 * be together, how far off the length between two, and how far from its place a foot may come back. In mm and not from the
 * tolerance: it is the table that errs, by the same for a small puck. The nearest feet of the ten are 24 mm apart, so a
 * foot is never taken for the next one.
 */
const SLACK_MM = 4, PAIR_MM = 6, REACH_MM = 7;
/**
 * After the POC's "one-euro" filter: an infrared table trembles, and the page around a puck must not. Slow at rest: `STILL_HZ`.
 * The farther the calm pose has stayed behind, the less it waits: more Hz for each mm or degree. That distance is itself
 * smoothed (`BEHIND_HZ`), so that noise, which has no direction, adds nothing. Not from the speed of the points: between two
 * images that is mostly noise, and a puck that is carried has none that means anything.
 */
const STILL_HZ = 1.2, HZ_PER_MM = 4, HZ_PER_DEG = 2.2, BEHIND_HZ = 1;
/** Found again farther than this from where it was, a puck is shown there at once: it was carried, it did not slide. */
const SNAP_MM = 10;
/** Three points that have changed their triangle by less than this since the last frame have opened or closed it: a hand. Ids that were handed round, or a foot that jumps, change it by more at once. */
const SMOOTH_MM = 2.4;
/** A foot that moves this far between two frames without its puck is another touch under a reused id (a slid foot does 50 at 30 Hz). */
const JUMP_MM = 60;
/** More points than any touch table reports. Bounds the triangle search if a driver goes wrong. */
const MAX_SEARCHED = 24;

/**
 * `born`/`from`: when and where it landed. `at`: now. `told`: the last place reported for a finger. `rest`/`since`: where
 * it has lain, and from when. A `foot` stays one until it leaves the glass (or its id jumps away). `adopted`: the puck
 * it may belong to: a lost one, on whose old corner it landed, or one that did not last; else 0. It is only perhaps a foot, so it is given back if it moves on or the puck goes:
 * `mute` then, no tap if it leaves inside its new hold, for the feet of a puck do not leave together. `trios`: it had the shape
 * of a puck with these others, for a moment: then its tap counts if they stay.
 */
interface Touch { id: number; born: Ms; from: Point; at: Point; told: Point; rest: Point; since: Ms; role: 'held' | 'finger' | 'ignored' | 'foot'; adopted: PuckId | 0; mute?: true; trios?: number[][]; /** It was undecided and waits anew: when and where it really landed. */ first?: { t: Ms; at: Point }; begun?: boolean }
/**
 * `feet`: the point id on each foot of the shape, in its order. `at`, `angle`, `turned`: as measured in this frame; `shown`:
 * the calm pose that is given out, and how far it stays behind (`off`, `twist`). `lostAt` is null while the puck is here; `seenAt`: when a lost
 * one last had a foot in its place. One foot left carries a lost puck along, with the angle it had. `foundAt`: when its three points were last
 * taken for it in a new place.
 */
interface Puck { puck: PuckId; feet: (number | null)[]; at: Point; angle: number; turned: number; placedAt: Ms; foundAt: Ms; lostAt: Ms | null; seenAt: Ms; shown: { at: Point; turned: number; off: Point; twist: number }; /** It lies there, but enough others play: nobody hears of it. */ waits?: true }
/** A point that came and went inside the hold, waiting for the hold to end: it may have been a bouncing foot. `foot`: a puck was forming on it, so it is never told. `trios`: as in Touch; `until`: when that is known. */
interface Tap { id: number; born: Ms; from: Point; at: Point; first?: Touch['first']; foot?: true; trios?: number[][]; until: Ms }
/** Three points that have the shape of a puck, not yet for long enough. `ids` in rising order. */
interface Forming { puck: PuckId; ids: number[]; since: Ms }
/** `t` is null before the first frame. */
/** `kept`: pucks that played before a restart and are not found yet. Their places stay theirs for `keepMs`, or a third one that lies there would be taken for one of them. */
export interface TableState { t: Ms | null; touches: Touch[]; taps: Tap[]; forming: Forming[]; pucks: Puck[]; kept?: { pucks: readonly PuckId[]; from: Ms | null } }

/** `playing`: the pucks of a visit that goes on after a restart. */
export function startTable(_settings: TableSettings, playing: readonly PuckId[] = []): TableState { return { t: null, touches: [], taps: [], forming: [], pucks: [], ...(playing.length && { kept: { pucks: [...playing], from: null } }) }; }
const landed = (id: number, t: Ms, at: Point): Touch => ({ id, born: t, from: at, at, told: at, rest: at, since: t, role: 'held', adopted: 0 });
/** The same point waits anew, and nothing of where it landed is lost. */
const again = (q: Touch, t: Ms): Touch => ({ ...landed(q.id, t, q.at), first: q.first ?? { t: q.born, at: q.from } });
const overdue = (q: Touch, t: Ms) => t - (q.first?.t ?? q.born) >= DECIDE_MS;

/** The calm pose `dt` after the last one, on its way to what was measured. Nearly the same at any frame rate: the more frames, the later it begins to run (120 degrees per second: 0.5 behind at 30 Hz, 2.0 at 120). */
function calm({ shown: s, at, turned }: Puck, dt: Ms): Puck['shown'] {
  if (!(dt > 0)) return s;
  const share = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz * dt / 1000), follow = share(BEHIND_HZ);
  const off = { x: s.off.x + follow * (at.x - s.at.x - s.off.x), y: s.off.y + follow * (at.y - s.at.y - s.off.y) }, twist = s.twist + follow * (turned - s.turned - s.twist);
  // The last thousandth is not walked for ever: a puck at rest gives the same numbers in every frame.
  const go = (from: number, to: number, hz: number) => Math.abs(to - from) < 1e-3 ? to : from + share(hz) * (to - from), hz = STILL_HZ + HZ_PER_MM * Math.hypot(off.x, off.y);
  return { at: { x: go(s.at.x, at.x, hz), y: go(s.at.y, at.y, hz) }, turned: go(s.turned, turned, STILL_HZ + HZ_PER_DEG * Math.abs(twist)), off, twist };
}

/** A possible puck in this frame: `feet` by foot of the shape, and the pose they give. `near`: it is a lost puck coming back to its place. `ripe`: long enough. */
interface Guess { puck: PuckId; feet: (number | null)[]; ids: number[]; at: Point; angle: number; near: number; error: number; ripe: boolean }

/** The frame's points by id. Order independent: of two with one id, the smallest place wins. */
function read(frame: TouchFrame, before: Map<number, Touch>): [number, Point][] {
  const seen = new Map<number, Point | null>();
  for (const p of frame.points) {
    if (!Number.isFinite(p.id)) continue;
    const here = Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null, other = seen.get(p.id);
    if (!other || (here && (here.x < other.x || (here.x === other.x && here.y < other.y)))) seen.set(p.id, here);
  }
  // A broken coordinate of a known point keeps its last place: lifting it for one bad frame would make a false tap.
  return [...seen].flatMap(([id, p]) => { const at = p ?? before.get(id)?.at; return at ? [[id, at] as [number, Point]] : []; }).sort((a, b) => a[0] - b[0]);
}

export function stepTable(settings: TableSettings, state: TableState, frame: TouchFrame): TableResult<TableState> {
  const t = Number.isFinite(frame.t) ? Math.max(state.t ?? frame.t, frame.t) : state.t ?? 0;
  const events: TableEvent[] = [];
  const before = new Map(state.touches.map(p => [p.id, p]));
  const touches = new Map<number, Touch>(read(frame, before).map(([id, at]) => {
    const old = before.get(id);
    if (!old) return [id, landed(id, t, at)];
    return [id, dist(at, old.rest) > STILL_MM ? { ...old, at, rest: at, since: t } : { ...old, at }];
  }));
  const finger = (p: { id: number; first?: Touch['first'] }, phase: 'down' | 'move' | 'up' | 'cancel', at: Point) => events.push({ kind: 'finger', id: p.id, phase, at: { x: at.x, y: at.y }, ...(phase === 'down' && p.first && { since: p.first.t }) });
  /** One that waits was never placed. */
  const lifted = (p: Puck) => { if (!p.waits) events.push({ kind: 'lifted', puck: p.puck }); };
  const shapes = settings.pucks.filter(usable).map(s => ({ puck: s.puck, tolerance: s.tolerance, model: s.feet })).sort((a, b) => a.puck - b.puck);

  const corner = (p: { at: Point; angle: number }, model: readonly Point[]) => model.map(m => { const o = rotate(m, p.angle * Math.PI / 180); return { x: p.at.x + o.x, y: p.at.y + o.y }; });

  /** The others of each three that has this point. */
  const others = (threes: number[][], id: number) => threes.filter(l => l.includes(id)).map(l => l.filter(n => n !== id));
  const jumped = (id: number) => { const old = before.get(id), now = touches.get(id); return !!old && !!now && dist(old.at, now.at) > JUMP_MM; };

  // 1. Pucks that are here follow their own feet.
  let pucks: Puck[] = [];
  const owned = new Set<number>();
  // A missing foot is never taken from the other puck, whichever of the two is looked at first.
  const theirs = new Set(state.pucks.flatMap(p => p.feet));
  for (const old of state.pucks) {
    const shape = shapes.find(s => s.puck === old.puck);
    if (!shape) { lifted(old); continue; } // its shape was taken out of the settings
    const p: Puck = { ...old, feet: old.feet.map(id => id !== null && touches.has(id) ? id : null) };
    const { model, tolerance } = shape, held = () => [0, 1, 2].filter(i => p.feet[i] !== null), foot = (i: number) => touches.get(p.feet[i]!)!.at;
    /** One foot says where, not how far turned. */
    const carry = () => { for (const i of held()) { const off = rotate(model[i]!, p.angle * Math.PI / 180), q = foot(i); p.at = { x: q.x - off.x, y: q.y - off.y }; } };
    if (p.lostAt !== null) { p.feet = p.feet.map(id => id !== null && !jumped(id) ? id : null); carry(); pucks.push(p); continue; }
    // A table may hand the ids round among the feet in a fast turn. With all three there, the shape itself says which is which:
    // strictly, for a small puck is not far from its own mirror image. Only the feet as they were may be off by more.
    // Two feet are enough to come back, and two feet of one puck may lie as two of the other do: puck 1 and 2 of the printed ones,
    // when they change places. The third tells: if the three are strictly another puck and not this one, this one is lost still.
    // Not a third that is told as a finger: one that rests beside a still puck would take its place as soon as a foot is unseen.
    const stranger = (ids: number[]) => { const at = ids.map(id => touches.get(id)!.at); return !match(model, tolerance, at) && shapes.some(s => { const m = s.puck !== p.puck && match(s.model, s.tolerance, at); return !!m && dist(fit(s.model, m.order.map(n => at[n]!)).at, p.at) < BODY_MM; }); };
    const had = held().map(i => p.feet[i]!), wrong = had.length === 3 ? stranger(had) : had.length === 2 && [...touches.values()].some(q => q.role !== 'finger' && !had.includes(q.id) && !owned.has(q.id) && !theirs.has(q.id) && dist(q.at, p.at) < 2 * BODY_MM && stranger([...had, q.id]));
    const hand = () => { for (const id of had) touches.set(id, { ...landed(id, t, touches.get(id)!.at), role: 'ignored' }); lifted(p); };
    // It became the other one bit by bit: no puck can do that.
    if (wrong && had.length === 3 && had.every(id => before.has(id)) && fit(had.map(id => before.get(id)!.at), had.map(id => touches.get(id)!.at)).rms < SMOOTH_MM) { hand(); continue; }
    if (wrong) {
      for (const id of had) touches.set(id, { ...landed(id, t, touches.get(id)!.at), role: 'foot', adopted: p.puck });
      pucks.push({ ...p, feet: [null, null, null], lostAt: t, seenAt: t });
      continue;
    }
    const ids = held().map(i => p.feet[i]!), order = ids.length === 3 ? match(model, tolerance, held().map(foot))?.order : undefined;
    if (order) p.feet = order.map(n => ids[n]!);
    else if (ids.length > 1 && !(ids.length === 3 && fit(model, held().map(foot)).rms <= SLACK_MM)) {
      // An id can be given to another touch between two frames. The two feet that still fit stay, those that moved the puck least first.
      const pairs = ([[0, 1], [1, 2], [0, 2]] as const).filter(([i, j]) => p.feet[i] !== null && p.feet[j] !== null && Math.abs(dist(foot(i), foot(j)) - dist(model[i]!, model[j]!)) <= PAIR_MM)
        .map(two => ({ two, off: dist(fit(two.map(i => model[i]!), two.map(foot)).at, p.at) })).sort((x, y) => x.off - y.off);
      if (t - p.foundAt < YOUNG_MS && (ids.length === 3 || !pairs.length) && !ids.some(jumped)) {
        // It was a hand. But its fingers have already moved things as a puck: until they lift they do nothing else.
        hand();
        continue;
      }
      p.feet = p.feet.map((id, i) => pairs[0]?.two.some(n => n === i) ? id : null);
    }
    pucks.push(p);
    if (held().length < 2) { p.lostAt = p.seenAt = t; carry(); continue; }
    for (const i of held()) owned.add(p.feet[i]!);
    const pose = () => fit(held().map(i => model[i]!), held().map(foot));
    let now = pose();
    // The missing foot coming back, under a new id: it lands where the other two say it must be.
    const gap = p.feet.indexOf(null);
    if (gap >= 0) {
      const want = corner(now, model)[gap]!;
      const back = [...touches.values()].filter(q => q.role !== 'finger' && !owned.has(q.id) && !theirs.has(q.id) && dist(q.at, want) <= REACH_MM)
        .sort((a, b) => dist(a.at, want) - dist(b.at, want) || a.id - b.id)[0];
      const take = (id: number) => { owned.add(id); touches.set(id, { ...touches.get(id)!, role: 'foot', adopted: 0 }); now = pose(); };
      if (back) { p.feet[gap] = back.id; take(back.id); }
      else if (Math.abs(shortest(p.angle, now.angle)) > 90) {
        // The two others seem to have turned right round: perhaps they exchanged ids, and only the shape can tell. Not
        // asked otherwise: a finger in the mirror place of the unseen foot would make the same triangle.
        const two = held().map(i => p.feet[i]!);
        for (const q of touches.values()) {
          if (q.role === 'finger' || owned.has(q.id) || theirs.has(q.id)) continue;
          const ids = [...two, q.id], m = match(model, tolerance, ids.map(id => touches.get(id)!.at));
          if (!m) continue;
          p.feet = m.order.map(n => ids[n]!); take(q.id);
          break;
        }
      }
    }
    p.turned += shortest(p.angle, now.angle); p.angle = now.angle; p.at = now.at;
  }

  // A reused id: the finger that got it must not be deaf for as long as it stays down.
  for (const q of touches.values()) {
    if (q.role === 'foot' && !owned.has(q.id) && jumped(q.id)) touches.set(q.id, landed(q.id, t, q.at));
  }

  // 2. Lost pucks. A foot that stayed in its place keeps it. A point that lands where a foot was is adopted as that foot,
  // so that a bounce while lifting, or a puck coming back foot by foot, gives no finger; it does not keep the puck, or
  // taps on the spot would for ever. Before recognition, so a late return is new.
  // Where a foot of a lost puck may land. With one foot still on the glass (over the table's edge) it may have been turned
  // round that one unseen: then only the length between the two can tell, and strictly, or the fingers around it are deaf.
  const fits = (p: Puck, q: Touch) => {
    const { model, tolerance } = shapes.find(s => s.puck === p.puck)!, i = p.feet.findIndex(id => id !== null && touches.has(id)), foot = i < 0 ? undefined : touches.get(p.feet[i]!);
    return corner(p, model).some(c => dist(c, q.at) <= REACH_MM) || !!foot && foot.id !== q.id && foot.role === 'foot' && model.some((m, n) => n !== i && Math.abs(dist(foot.at, q.at) - dist(model[i]!, m)) <= tolerance);
  };
  pucks = pucks.filter(p => {
    if (p.lostAt === null) return true;
    const there = [...touches.values()].filter(q => !owned.has(q.id) && fits(p, q));
    const stayed = there.some(q => q.role === 'foot' && !q.adopted);
    if (!stayed && t - p.seenAt >= settings.keepMs) { lifted(p); return false; }
    for (const q of there) if (q.role === 'held') touches.set(q.id, { ...q, role: 'foot', adopted: p.puck });
    if (stayed) p.seenAt = t;
    return true;
  });

  // Adopted points whose puck is gone, or that moved on, were fingers after all: they land anew. Not inside the hold,
  // so that a flicker still leaves without a word.
  for (const q of touches.values()) {
    if (!q.adopted || t - q.born < HOLD_MS && !(q.first && overdue(q, t))) continue;
    const p = pucks.find(o => o.puck === q.adopted && o.lostAt !== null);
    if (p && fits(p, q)) continue;
    touches.set(q.id, { ...q.first ? again(q, t) : landed(q.id, t, q.at), mute: true, ...(q.trios && { trios: q.trios }) });
  }

  // 3. Recognise: pucks not on the table, and lost ones coming back.
  const free = [...touches.values()].filter(q => !owned.has(q.id) && (!q.begun || jumped(q.id))).slice(0, MAX_SEARCHED);
  const guesses: Guess[] = [], forming: Forming[] = [];
  for (const { puck, tolerance, model } of shapes) {
    const lost = pucks.find(p => p.puck === puck);
    if (lost && lost.lostAt === null) continue;
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
      for (let k = j + 1; k < free.length; k++) {
        const three = [free[i]!, free[j]!, free[k]!], m = match(model, tolerance, three.map(q => q.at));
        if (!m) continue;
        const feet = m.order.map(n => three[n]!.id), pose = fit(model, m.order.map(n => three[n]!.at));
        // Closer to a foot than two fingers can be, it is a foot that the table sees twice.
        if ([...touches.values()].some(q => !three.includes(q) && dist(q.at, pose.at) < BODY_MM && three.every(o => dist(o.at, q.at) > REACH_MM))) continue;
        const off = lost ? dist(pose.at, lost.at) : Infinity;
        const near = lost && off <= NEAR_MM + SLIDE_MM_PER_MS * Math.min(t - lost.lostAt!, SLIDE_MS) ? 1 : 0;
        const fresh = three.filter(q => q.role !== 'foot'), born = fresh.map(q => q.first?.t ?? q.born);
        if (off > NEAR_MM && Math.max(...born) - Math.min(...born) > TOGETHER_MS && !fresh.every(q => t - q.since >= SETTLED_MS)) continue;
        const ids = three.map(q => q.id), since = state.forming.find(f => f.puck === puck && f.ids.every((id, n) => id === ids[n]))?.since ?? t;
        // What lies there when the table starts was not put down by a hand just now: a piece that comes back finds its pucks at once.
        // Also a lost puck, unless it is back in its place: the hand that lifted it is still there, and its fingers make that shape too.
        const ripe = off <= NEAR_MM || state.t === null || t - since >= CONFIRM_MS;
        if (off > NEAR_MM) forming.push({ puck, ids, since });
        guesses.push({ puck, feet, ids, at: pose.at, angle: pose.angle, near, error: m.error, ripe });
      }
      if (!lost) continue;
      // Two feet only are enough to take a lost puck up again, but just where it was, and never from a finger already given.
      const two = [free[i]!, free[j]!], places = corner(lost, model);
      if (two.some(q => q.role === 'finger')) continue;
      // Nor if a third point beside them says that they are the other puck.
      if (shapes.some(s => s.puck !== puck && free.some(q => !two.includes(q) && match(s.model, s.tolerance, [...two, q].map(o => o.at))) && !free.some(q => !two.includes(q) && match(model, tolerance, [...two, q].map(o => o.at))))) continue;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        if (a === b) continue;
        const off = [dist(two[0]!.at, places[a]!), dist(two[1]!.at, places[b]!)] as const;
        if (off.some(d => d > REACH_MM) || Math.abs(dist(two[0]!.at, two[1]!.at) - dist(model[a]!, model[b]!)) > PAIR_MM) continue;
        const feet: (number | null)[] = [null, null, null];
        feet[a] = two[0]!.id; feet[b] = two[1]!.id;
        const { at, angle } = fit([model[a]!, model[b]!], two.map(q => q.at));
        guesses.push({ puck, feet, ids: two.map(q => q.id), at, angle, near: 1, error: off[0] + off[1], ripe: true });
      }
    }
  }
  // The best set is chosen among all, so that a worse triangle that was there first is not taken for a better one on its way.
  for (const g of choose(guesses)) {
    if (!g.ripe) continue;
    for (const id of g.ids) {
      const q = touches.get(id)!;
      if (q.role === 'finger') finger(q, 'cancel', q.told);
      touches.set(id, { ...q, role: 'foot', adopted: 0 });
    }
    const old = pucks.find(p => p.puck === g.puck), base = { puck: g.puck, feet: g.feet, at: g.at, angle: g.angle, lostAt: null, seenAt: t };
    pucks = pucks.filter(p => p.puck !== g.puck);
    if (old && g.near) {
      const turned = old.turned + shortest(old.angle, g.angle), far = dist(g.at, old.at);
      pucks.push({ ...base, turned, placedAt: old.placedAt, foundAt: far > NEAR_MM ? t : old.foundAt, shown: far > SNAP_MM ? { ...old.shown, at: g.at, turned } : old.shown, ...(old.waits && { waits: true as const }) });
      continue;
    }
    // Only one object of each shape exists: seen elsewhere, it was carried there.
    if (old) lifted(old);
    if (settings.atOnce === undefined) events.push({ kind: 'placed', puck: g.puck });
    pucks.push({ ...base, turned: 0, placedAt: t, foundAt: t, shown: { at: g.at, turned: 0, off: { x: 0, y: 0 }, twist: 0 }, ...(settings.atOnce !== undefined && { waits: true as const }) });
  }
  // Each new one waits, and those for whom there is a place play at once. Whoever played before a restart goes first, then who has lain there longest.
  let kept = state.kept && { ...state.kept, from: state.kept.from ?? t };
  if (kept) { const from = kept.from!, left = kept.pucks.filter(n => t - from < settings.keepMs && !pucks.some(p => p.puck === n && !p.waits)); kept = left.length ? { from, pucks: left } : undefined; }
  if (settings.atOnce !== undefined) {
    const mine = (p: Puck) => !!kept?.pucks.includes(p.puck), queue = pucks.filter(p => p.waits && p.lostAt === null).sort((a, b) => Number(mine(b)) - Number(mine(a)) || a.placedAt - b.placedAt || a.puck - b.puck);
    for (const p of queue) {
      const free = () => pucks.filter(q => !q.waits).length + (kept?.pucks.filter(n => n !== p.puck).length ?? 0) < settings.atOnce!;
      // One puck in the place of another: whoever swaps them must not wait until the old one is given up. Only for one that came after the other had
      // left, with all its feet: beside one that lies there already, a puck that the table does not see for a moment keeps its place.
      if (!free()) { const gone = pucks.filter(q => !q.waits && q.lostAt !== null && q.lostAt <= p.placedAt && !q.feet.some(id => id !== null && touches.has(id))).sort((a, b) => a.lostAt! - b.lostAt!)[0]; if (gone) { lifted(gone); pucks = pucks.filter(q => q !== gone); } }
      if (!free()) continue;
      events.push({ kind: 'placed', puck: p.puck });
      // Turned while it waited: that was for nobody.
      pucks = pucks.map(q => { if (q !== p) return q; const { waits: _, ...now } = q; return { ...now, turned: 0, placedAt: t, shown: { ...q.shown, turned: 0, twist: 0 } }; });
      if (kept) kept = { ...kept, pucks: kept.pucks.filter(n => n !== p.puck) };
    }
  }
  pucks = pucks.map(p => { const old = state.pucks.find(o => o.puck === p.puck); return old && old.placedAt === p.placedAt ? { ...p, shown: calm(p, t - (state.t ?? t)) } : p; });
  // Points that may be feet in a moment. Only for that moment: a triangle that never wins must not keep its fingers silent.
  const soon = guesses.filter(g => !g.ripe && pucks.every(p => p.puck !== g.puck || p.lostAt !== null)), hopes = new Set(forming.flatMap(f => f.ids));
  const on = (p: { puck: PuckId; at: Point; angle: number }, q: { at: Point }) => corner(p, shapes.find(o => o.puck === p.puck)!.model).some(c => dist(c, q.at) <= REACH_MM);
  const under = (at: Point) => pucks.some(p => p.lostAt === null && dist(at, p.at) < BODY_MM);
  // They were a puck for a moment, and are not any more: as with a young one, they may go on as fingers, but if they leave at once nobody tapped.
  const hoped = new Map(state.forming.flatMap(f => f.ids.map(id => [id, f.puck] as const)));
  const trios = (q: Touch) => [...q.trios ?? [], ...others(state.forming.map(f => f.ids), q.id)];
  for (const q of touches.values()) if (q.role === 'held' && hoped.has(q.id) && !hopes.has(q.id) && !overdue(q, t)) touches.set(q.id, jumped(q.id) ? landed(q.id, t, q.at) : { ...again(q, t), role: 'foot', adopted: hoped.get(q.id)!, trios: trios(q) });

  // 4. Fingers: first those that left, which frees places for those that wait.
  let down = 0;
  for (const q of touches.values()) {
    if (q.role === 'finger') {
      // Half a foot that landed long before the others was told as a finger.
      if (!pucks.some(p => p.foundAt === t && p.lostAt === null && dist(q.at, p.at) < BODY_MM)) { down++; continue; }
      finger(q, 'cancel', q.told);
    } else if (q.role !== 'held' || !under(q.at)) continue;
    // At once and for good: when the puck is lifted it may be the last to leave, and must not tap then.
    touches.set(q.id, { ...q, role: 'ignored' });
  }
  const gone = state.touches.filter(q => !touches.has(q.id));
  for (const q of gone) if (q.role === 'finger') finger(q, 'up', q.at); // not among those counted
  // Came and went inside the hold: a quick tap, told when the hold ends, unless a puck formed there meanwhile.
  const taps: Tap[] = [];
  const left = gone.filter(q => q.role === 'held' && (!q.mute || q.trios) || q.role === 'foot' && q.adopted && q.trios).map((q): Tap => {
    const l = trios(q);
    return { id: q.id, born: q.born, from: q.first?.at ?? q.from, at: q.at, ...(q.first && { first: q.first }), until: l.length ? t + LEAVE_MS : q.born + HOLD_MS, ...(l.length && { trios: l }) };
  });
  for (const q of [...state.taps, ...left]) {
    if (soon.some(g => on(g, q))) { taps.push({ ...q, foot: true }); continue; }
    // The others left too, or are nearly a puck again: it was a foot that the table did not see for a moment.
    if (q.trios?.some(l => l.every(id => !touches.has(id)) || forming.some(f => l.every(id => f.ids.includes(id))))) continue;
    if (t < q.until) { taps.push(q); continue; }
    if (!q.foot && !pucks.some(p => on(p, q)) && !under(q.at) && down < settings.maxFingers) { finger(q, 'down', q.from); finger(q, 'up', q.at); }
  }
  for (const q of [...touches.values()].sort((a, b) => a.born - b.born || a.id - b.id)) {
    let { role, told } = q;     // (a tap that still waits may have its id: its two words must be out before the next touch speaks)
    if (role === 'held' && !taps.some(o => o.id === q.id) && (overdue(q, t) || t - q.born >= HOLD_MS && !soon.some(g => on(g, q)))) {
      if (down < settings.maxFingers) { role = 'finger'; told = q.first?.at ?? q.from; down++; finger(q, 'down', told); }
      else role = 'ignored';
    }
    if (role === 'finger' && dist(told, q.at) > MOVE_MM) { told = q.at; finger(q, 'move', q.at); }
    const begun = role === 'finger' && !!(q.begun && !jumped(q.id) || dist(q.first?.at ?? q.from, q.at) > BEGUN_MM && !jumped(q.id));
    touches.set(q.id, { ...q, role, told, begun });
  }

  pucks.sort((a, b) => a.puck - b.puck);
  const poseOf = (p: Puck): PuckPose => ({ puck: p.puck, at: { ...p.shown.at }, angle: turnOf(p.angle + p.shown.turned - p.turned), turned: p.shown.turned, state: p.lostAt === null ? 'here' : 'lost' }), waiting = pucks.filter(p => p.waits);
  return { state: { t, touches: [...touches.values()].sort((a, b) => a.id - b.id), taps, forming, pucks, ...(kept?.pucks.length && { kept }) }, pucks: pucks.filter(p => !p.waits).map(poseOf), events, ...(waiting.length && { waiting: waiting.map(poseOf) }) };
}

/** The best set of guesses with no point and no puck used twice: most pucks, then most returns, most feet, least error. */
function choose(guesses: Guess[]): Guess[] {
  const ids = [...new Set(guesses.map(g => g.puck))];
  let best: Guess[] = [], score = [0, 0, 0, 0];
  const walk = (n: number, taken: Guess[]) => {
    if (n === ids.length) {
      const s = [taken.length, taken.reduce((v, g) => v + g.near, 0), taken.reduce((v, g) => v + g.ids.length, 0), -taken.reduce((v, g) => v + g.error, 0)];
      const i = s.findIndex((v, k) => v !== score[k]);
      if (i >= 0 && s[i]! > score[i]!) { best = taken; score = s; }
      return;
    }
    for (const g of guesses) if (g.puck === ids[n] && !taken.some(o => o.ids.some(id => g.ids.includes(id)))) walk(n + 1, [...taken, g]);
    walk(n + 1, taken);
  };
  walk(0, []);
  return best;
}
