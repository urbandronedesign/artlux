// *Walk the marks*: one person stands on four marks that are thrown on the floor, and so says where the picture lies for the sensor.
// Pure: whoever calls gives the time and the people, so that each rule can be tried without a room.
import { badMarks } from '@artlux/ix-contracts';
import type { Dot } from './sensor.ts';

type Pt = [number, number];
/** Where they are in the picture, 0 to 1 from the top left, in the order that an area keeps them. */
export const MARKS: [Pt, Pt, Pt, Pt] = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]];
/** So long, and so still, somebody stands until the mark is taken. A sensor loses a person for a moment: that does not start again. */
const STILL_MS = 2000, STILL_M = 0.15, GAP_MS = 500;
/** Nearer to a mark that is taken than this, somebody has not gone on yet. */
const ON_M = 0.5;

export interface Walking {
  /** Marks on the floor, in metres of the sensor. */ taken: Pt[];
  /** The middle mark: how many cm the laid picture is off. Null: not measured. */ off: number | null;
  /** Why these four cannot be used. */ bad: string | null;
  /** What is said, on the floor and on the page. */ say: string;
  still: { at: Pt; since: number; seen: number; sum: Pt; n: number } | null;
}
export const newWalking = (): Walking => ({ taken: [], off: null, bad: null, say: 'Stand on mark 1', still: null });
/** Nothing more is waited for: *Keep* (without `bad`) or *Again*. */
export const walked = (w: Walking): boolean => w.bad !== null || w.off !== null;
/** One mark back. */
export const goBack = (w: Walking): Walking => { const taken = w.taken.slice(0, w.off !== null || w.bad !== null ? 3 : -1); return { ...newWalking(), taken, say: `Go to mark ${taken.length + 1}` }; };
/** `middle`: where the middle of the picture lies on the floor, for four marks. The same object as long as nothing changes. */
export function walkOn(w: Walking, t: number, people: readonly Dot[], middle: (floor: [Pt, Pt, Pt, Pt]) => Pt | null): Walking {
  if (walked(w)) return w;
  const i = w.taken.length, here = i < 4 ? `mark ${i + 1}` : 'the middle mark';
  const said = (say: string, still: Walking['still'] = null): Walking => (say === w.say && still === w.still ? w : { ...w, say, still });
  if (!people.length) {
    if (w.still && t - w.still.seen < GAP_MS) return w;
    return said(i < 4 ? `Stand on ${here}` : 'Stand here');
  }
  if (people.length > 1) return said('Only one person on the floor, please.');
  const at: Pt = [people[0]!.x, people[0]!.y];
  if (i < 4 && w.taken.some(p => Math.hypot(p[0] - at[0], p[1] - at[1]) < ON_M)) return said(`Go to ${here}`);
  const s = w.still && Math.hypot(at[0] - w.still.at[0], at[1] - w.still.at[1]) <= STILL_M && t - w.still.seen < GAP_MS ? w.still : null;
  const still = s ? { ...s, seen: t, sum: [s.sum[0] + at[0], s.sum[1] + at[1]] as Pt, n: s.n + 1 } : { at, since: t, seen: t, sum: at, n: 1 };
  const say = i < 4 ? `Stand still on ${here}` : 'Stand here';
  if (t - still.since < STILL_MS) return { ...w, say, still };
  const mean: Pt = [still.sum[0] / still.n, still.sum[1] / still.n];
  if (i < 4) {
    const taken = [...w.taken, mean], bad = taken.length === 4 ? badMarks({ floor: taken as [Pt, Pt, Pt, Pt], picture: MARKS }) : null;
    return { ...w, taken, bad, still: null, say: bad ?? (taken.length === 4 ? 'Stand here' : `Go to mark ${taken.length + 1}`) };
  }
  const m = middle(w.taken as [Pt, Pt, Pt, Pt]), off = m ? Math.round(Math.hypot(mean[0] - m[0], mean[1] - m[1]) * 100) : 0;
  return { ...w, off, still: null, say: `${off} cm off. Keep, or walk again, at the computer.` };
}

/** What moved, the marks have said nothing about: beside them this is kept, to see it later. */
export const shapeOf = (screens: readonly object[]): string => JSON.stringify(screens.map(o => { const s = o as Record<string, unknown>; return [s.width, s.height, s.mapping, s.pieces, s.picture, s.calibrated]; }));
