// Does somebody use the piece? A show waits for them, and counts their visits. Fingers, pucks, people on a floor, keys and phones tell: pure, with the clock handed in.
import { keysUsed, phonesUsed } from '@artlux/ix-contracts';
import type { KeyMarks, NumberedPeople, PhoneMarks, PlayIn, PuckPose } from '@artlux/ix-contracts';

/** So long after the last touch somebody may still look at what it did; a puck that lies still may only have been forgotten; and after so long without anybody the visit is over. */
export const HERE_MS = 10_000, LIES_MS = 60_000, OVER_MS = 20_000;
/** A foot trembles a little: that is no hand. */
const MOVED_MM = 5, TURNED = 4;
/** A sensor may take a chair for somebody, and it would hold up a show for ever: who has not moved so far (metres) in so long does not count. */
export const STILL_MS = 600_000, MOVED_M = 0.3;
/** A finger on the table or on a screen. One that tapped between two images is only among those lifted. */
export const fingersOn = (table: readonly { role: string }[], screens?: PlayIn['screens']): boolean => table.some(t => t.role === 'finger') || (screens?.points.length ?? 0) + (screens?.ups.length ?? 0) > 0;

/** `x`, `y`: where they stood when they moved last. */
interface Body { area: string; id: number; x: number; y: number; moved: number; seen: number }
/** Who of the people counts. Matched by the place first: a chair that the sensor loses for a moment, or that a new visit numbers again, is still the same chair. */
function createBodies() {
  let kept: Body[] = [];
  return (t: number, people: NumberedPeople | undefined): boolean => {
    kept = kept.filter(k => t - k.seen < OVER_MS);
    const free = new Set(kept), rest: { area: string; id: number; x: number; y: number }[] = []; let there = false;
    for (const [area, a] of Object.entries(people ?? {})) for (const { id, x, y } of a.people) {
      const near = [...free].filter(k => k.area === area && Math.hypot(k.x - x, k.y - y) < MOVED_M), k = near.find(k => k.id === id) ?? near[0];
      if (!k) { rest.push({ area, id, x, y }); continue; }
      free.delete(k); k.id = id; k.seen = t; there ||= t - k.moved < STILL_MS;
    }
    // Where nobody stood: somebody has walked there, or has come.
    for (const p of rest) {
      const k = [...free].find(k => k.area === p.area && k.id === p.id), is = { ...p, moved: t, seen: t };
      if (k) { free.delete(k); Object.assign(k, is); } else kept.push(is);
      there = true;
    }
    return there;
  };
}
export interface Presence { use: boolean; visit: boolean }
export function createPresence() {
  const bodies = createBodies();
  let finger = -Infinity, hand = -Infinity, person = -Infinity, press = -Infinity, marks: KeyMarks = {}, phoned: PhoneMarks = {}, last: PuckPose[] = [], now: Presence = { use: false, visit: false }, number: number | null = null;
  const turned = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  return {
    /** Of each image. `visit`: its number: a new one begins when the project says so. The same object as long as nothing changes; `ended`: a visit is over, although the next one has begun already. */
    see(t: number, fingers: boolean, pucks: readonly PuckPose[], visit: number, people?: NumberedPeople, keys?: PlayIn['keys'], phones?: PlayIn['phones']): Presence & { ended?: true } {
      if (fingers) finger = t;
      if (bodies(t, people)) person = t;
      // A press or a move, not a hold: a button that is stuck in its box must not hold up a show for ever.
      const keyed = keysUsed(keys, marks), tapped = phonesUsed(phones, phoned); marks = keyed.marks; phoned = tapped.marks; if (keyed.used || tapped.used) press = t;
      // Compared with where it lay when it was moved last: slowly is also a movement.
      const same = pucks.length === last.length && pucks.every(p => { const q = last.find(q => q.puck === p.puck); return q && Math.hypot(p.at.x - q.at.x, p.at.y - q.at.y) < MOVED_MM && turned(p.angle, q.angle) < TURNED; });
      if (!same) { hand = t; last = pucks.map(p => ({ ...p })); }
      const used = Math.max(finger, hand, person, press), use = t - used < HERE_MS || (pucks.length > 0 && t - hand < LIES_MS), cut = number !== null && number !== visit;
      number = visit;
      const on = use || (now.visit && t - used < OVER_MS), ended = cut && now.visit;
      if (use !== now.use || on !== now.visit) now = { use, visit: on };
      return ended ? { ...now, ended: true } : now;
    },
  };
}
