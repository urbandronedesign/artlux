// A mouse has one finger. For a piece that zooms and moves with several, its wheel is two fingers that spread or pinch, and its middle button three that move together.
import type { Point } from '@artlux/ix-contracts';
import type { Sim } from './sim.ts';

/** mm from the middle of the hand to a finger at first, and how near and how far it may come: then the hand is put down again. */
const HALF = 40, LEAST = 10, MOST = 160;
/** ms. A gesture waits 80 for more fingers (ix-graph): what moves before that is lost. After the last turn of the wheel the fingers stay a little, so that the next one goes on with them. */
const REST = 110, STAYS = 400, STEP = 16;
/** Of the way that is left, in one step. */
const SOFT = 0.3;

export interface Hand { /** `by`: more than 1 spreads. False: no finger is free. */ zoom(at: Point, by: number): boolean; /** Three fingers. Null: there are not so many. */ move(at: Point): { to(at: Point): void; up(): void } | null; stop(): void }

export function createHand(sim: Pick<Sim, 'finger' | 'moveFinger' | 'lift' | 'fingers'>, free: () => number, clock: { now(): number; every(f: () => void, ms: number): () => void } = { now: () => performance.now(), every: (f, ms) => { const t = setInterval(f, ms); return () => clearInterval(t); } }): Hand {
  let two: { ids: number[]; at: Point; half: number; want: number; down: number; last: number; end: () => void } | null = null;
  const put = (n: number, place: (i: number) => Point): number[] | null => {
    if (free() < n) return null;
    const ids = Array.from({ length: n }, (_, i) => sim.finger(place(i))), good = ids.filter(id => id !== null);
    if (good.length === n) return good;
    for (const id of good) sim.lift(id);
    return null;
  };
  // In a row, which is the shape of no puck.
  const pair = (at: Point, half: number) => (i: number): Point => ({ x: at.x + (i ? half : -half), y: at.y });
  const lift = () => { if (!two) return; const t = two; two = null; t.end(); for (const id of t.ids) sim.lift(id); };
  const tick = () => {
    const t = two, now = clock.now();
    if (!t) return;
    // Somebody took them away: a new visit, or a visit that is played again.
    if (t.ids.some(id => !sim.fingers.has(id))) { lift(); return; }
    if (now - t.down < REST) return;
    const left = t.want - t.half;
    if (Math.abs(left) > 0.05) { t.half += Math.abs(left) < 0.3 ? left : left * SOFT; const p = pair(t.at, t.half); t.ids.forEach((id, i) => sim.moveFinger(id, p(i))); } else if (now - t.last > STAYS || t.want === LEAST || t.want === MOST) lift();
  };
  return {
    zoom(at, by) {
      const now = clock.now();
      // Another place: the hand goes there.
      if (two && Math.hypot(two.at.x - at.x, two.at.y - at.y) > HALF) lift();
      if (!two) { const ids = put(2, pair(at, HALF)); if (!ids) return false; two = { ids, at, half: HALF, want: HALF, down: now, last: now, end: clock.every(tick, STEP) }; }
      two.last = now; two.want = Math.min(MOST, Math.max(LEAST, two.want * by));
      return true;
    },
    move(at) {
      lift();
      const place = (c: Point) => (i: number): Point => ({ x: c.x + (i - 1) * HALF, y: c.y }), ids = put(3, place(at));
      return ids && { to(c) { const p = place(c); ids.forEach((id, i) => { if (sim.fingers.has(id)) sim.moveFinger(id, p(i)); }); }, up() { for (const id of ids) sim.lift(id); } };
    },
    stop: lift,
  };
}
