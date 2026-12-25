// Does somebody use the table? A show waits for them, and counts their visits. Only fingers and pucks tell: pure, with the clock handed in.
import type { PuckPose } from '@artlux/ix-contracts';

/** So long after the last touch somebody may still look at what it did; a puck that lies still may only have been forgotten; and after so long without anybody the visit is over. */
export const HERE_MS = 10_000, LIES_MS = 60_000, OVER_MS = 20_000;
/** A foot trembles a little: that is no hand. */
const MOVED_MM = 5, TURNED = 4;
export interface Presence { use: boolean; visit: boolean }
export function createPresence() {
  let finger = -Infinity, hand = -Infinity, last: PuckPose[] = [], now: Presence = { use: false, visit: false }, number: number | null = null;
  const turned = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  return {
    /** Of each image. `visit`: its number: a new one begins when the project says so. The same object as long as nothing changes; `ended`: a visit is over, although the next one has begun already. */
    see(t: number, fingers: boolean, pucks: readonly PuckPose[], visit: number): Presence & { ended?: true } {
      if (fingers) finger = t;
      // Compared with where it lay when it was moved last: slowly is also a movement.
      const same = pucks.length === last.length && pucks.every(p => { const q = last.find(q => q.puck === p.puck); return q && Math.hypot(p.at.x - q.at.x, p.at.y - q.at.y) < MOVED_MM && turned(p.angle, q.angle) < TURNED; });
      if (!same) { hand = t; last = pucks.map(p => ({ ...p })); }
      const use = t - Math.max(finger, hand) < HERE_MS || (pucks.length > 0 && t - hand < LIES_MS), cut = number !== null && number !== visit;
      number = visit;
      const on = use || (now.visit && t - Math.max(finger, hand) < OVER_MS), ended = cut && now.visit;
      if (use !== now.use || on !== now.visit) now = { use, visit: on };
      return ended ? { ...now, ended: true } : now;
    },
  };
}
