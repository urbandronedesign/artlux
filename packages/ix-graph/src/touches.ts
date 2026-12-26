// Touches: every finger with all that it does.
import { HAND, PICTURE_UNITS, pictureOf } from '@artlux/ix-contracts';
import type { Ms, NodeDef, Point, Value } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';
import { tips } from './gesture.ts';
import { TOUCH_MOVES } from './moves.ts';

const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y), place = (p: Point): Point => ({ x: p.x, y: p.y });
/** The speed at the end of a pull is measured over this time: one image alone trembles. */
const LAST_MS = 100;
/** A finger slower than this is still, in mm per second: a resting one trembles. */
const STILL_SPEED = 15;

/** `from`: where and when it came down; null for one that was down before this node lived, or before a restart: it pressed something else. `up`: it came and went between two images, and is there for this one only. */
interface Finger { id: number; at: Point; mm: number; from: (Point & { t: Ms }) | null; up?: true; far?: true; held?: true; /** Its last places. */ trail: (Point & { t: Ms })[] }
interface Memory { fingers: Finger[]; at: Point; /** `at` is of a screen: it is in units already. */ flat?: true; way: string; /** The last taps, that a second one may follow. */ taps: (Point & { t: Ms })[] }

export const TOUCHES_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  // `live`: an edit of its settings is no reason to forget who is there.
  'artlux/touches@1': { live: true, create: () => null, update: (ctx, _, m: Memory | null) => {
    const all = tips(ctx, ctx.set.Where), now = new Map(all.map(p => [p.id, p])), old = (m?.fingers ?? []).filter(f => f.trail), stays = old.filter(f => !f.up && now.has(f.id)), known = new Set(stays.map(f => f.id)), fire: Fire = [], hold = Math.max(HAND.tapMs, (typeof ctx.set['Hold Seconds'] === 'number' ? ctx.set['Hold Seconds'] : 0.6) * 1000);
    let way = m?.way ?? '', taps = (m?.taps ?? []).filter(p => ctx.t - p.t <= HAND.againMs + HAND.tapMs);
    // All is counted in the units of the glass, so a tap is the same tap. Only what is said is turned into units of a picture.
    const pic = ctx.set.Units === PICTURE_UNITS ? pictureOf(ctx.table) : null, say = (p: Point, f: { mm: number }): Point => (pic && f.mm === 1 ? pic.to(p) : p), by = (f: Finger): number => (pic && f.mm === 1 ? pic.k : 1);
    const goes = (f: Finger, p: Point): Finger => {
      const trail = [...f.trail, { ...place(p), t: ctx.t }]; while (trail.length > 2 && ctx.t - trail[1]!.t >= LAST_MS) trail.shift();
      return { ...f, at: place(p), trail, ...((f.far || f.from && away(f.from, p) > HAND.tap * f.mm) && { far: true as const }) };
    };
    const fresh = all.filter(p => !known.has(p.id)).map((p): Finger => ({ id: p.id, at: place(p), mm: p.mm, from: m && !ctx.resumed ? { ...place(p), t: p.since ?? ctx.t } : null, trail: [{ ...place(p), t: ctx.t }], ...(ctx.ups.includes(p.id) && { up: true as const }) }));
    let fingers = [...stays.map(f => goes(f, now.get(f.id)!)), ...fresh];
    const left = old.filter(f => !known.has(f.id)), lifted = (f: Finger) => f.up === true || ctx.ups.includes(f.id);

    // Who left first: its tap was before the finger that comes now.
    for (const f of left) {
      if (!lifted(f) || !f.from) continue;
      const long = ctx.t - f.from.t, last = f.trail[0]!, end = f.trail.at(-1)!, dt = end.t - last.t, speed = dt > 0 ? away(last, end) / dt * 1000 : 0, dx = f.at.x - f.from.x, dy = f.at.y - f.from.y;
      fire.push({ pin: 'Up', data: say(f.at, f) as unknown as Value });
      if (long <= HAND.tapMs && away(f.from, f.at) <= HAND.tap * f.mm && !f.held) {
        fire.push({ pin: 'Tapped', data: say(f.at, f) as unknown as Value });
        const one = taps.find(p => f.from!.t - p.t <= HAND.againMs && away(p, f.at) <= HAND.again * f.mm);
        // Three quick taps are one double tap and one tap, not two double taps.
        if (one) { fire.push({ pin: 'Double Tapped', data: say(f.at, f) as unknown as Value }); taps = taps.filter(p => p !== one); } else taps = [...taps, { ...f.at, t: ctx.t }];
      } else if (!f.held && long <= HAND.swipeMs && Math.hypot(dx, dy) >= HAND.swipe * f.mm && speed >= HAND.swipeSpeed * f.mm) { way = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'Right' : 'Left' : dy > 0 ? 'Down' : 'Up'; fire.push({ pin: 'Swiped', data: way }); }
    }
    for (const f of fresh) if (f.from) fire.push({ pin: 'Down', data: say(place(f.from), f) as unknown as Value });
    fingers = fingers.map(f => { if (f.held || f.far || f.up || !f.from || ctx.t - f.from.t < hold) return f; fire.push({ pin: 'Held', data: say(f.at, f) as unknown as Value }); return { ...f, held: true as const }; });

    const flat = fingers[0] ? fingers[0].mm !== 1 : m?.flat === true, at = fingers[0]?.at ?? m?.at ?? { x: 0, y: 0 }, was = new Map(old.map(f => [f.id, f.at])), rows = [...fingers, ...left], n = fingers.length;
    const speeds = rows.map((f, k) => { const a = f.trail[0]!, b = f.trail.at(-1)!; return k < n && b.t > a.t ? away(a, b) / (b.t - a.t) * 1000 : 0; });
    const state = (f: Finger, k: number) => k >= n ? lifted(f) ? 'Up' : 'Cancelled' : !was.has(f.id) || known.has(f.id) === false ? 'Down' : speeds[k]! > STILL_SPEED * f.mm ? 'Moving' : 'Still';
    return { out: { Count: n, At: say(at, { mm: flat ? 0 : 1 }), Points: fingers.map(f => say(f.at, f)) as unknown as Value, Direction: way, Id: rows.map(f => f.id), State: rows.map(state), Start: rows.map(f => say(place(f.from ?? f.trail[0]!), f)) as unknown as Value, Move: rows.map((f, k) => { const p = k < n ? was.get(f.id) : undefined; return p ? { x: (f.at.x - p.x) * by(f), y: (f.at.y - p.y) * by(f) } : { x: 0, y: 0 }; }) as unknown as Value, Speed: pic ? speeds.map((v, k) => v * by(rows[k]!)) : speeds, Duration: rows.map(f => f.from ? (ctx.t - f.from.t) / 1000 : 0) },
      memory: { fingers, at, ...(flat && { flat }), way, taps }, fire };
  } },
  ...TOUCH_MOVES,
};
