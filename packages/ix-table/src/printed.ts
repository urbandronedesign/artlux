// The ten pucks that exist, printed in 3D, as data.
// Their shapes and colours come from the proof of concept https://github.com/b2renger/Puck-table-POC (puck-poc/js/pucks.js),
// Copyright (c) 2026 b2renger, MIT License: the copyright notice and the permission notice of that licence go with any copy of them.
import { PUCKS_AT_ONCE } from '@artlux/ix-contracts';
import type { Point, PuckId, PuckShape, TableSettings } from '@artlux/ix-contracts';
import { match } from './geometry.ts';
import { unlike } from './shapes.ts';

/** `number` is the one printed on the disc (70 mm wide, feet of 10 mm). `feet`: as in PuckShape. */
export interface PrintedPuck { number: number; colour: string; feet: PuckShape['feet'] }
export const PRINTED_PUCKS: readonly PrintedPuck[] = [
  { number: 1, colour: '#ff5d5d', feet: [{ x: -18.3, y: -6.7 }, { x: 15.7, y: -6.7 }, { x: 2.6, y: 13.41 }] },
  { number: 2, colour: '#ffa53d', feet: [{ x: -25.17, y: -6.37 }, { x: 19.83, y: -6.37 }, { x: 5.33, y: 12.75 }] },
  { number: 3, colour: '#ffd84a', feet: [{ x: -28.46, y: -5.56 }, { x: 24.54, y: -5.56 }, { x: 11.84, y: 20.52 }] },
  { number: 4, colour: '#9be15d', feet: [{ x: -28.67, y: -4.36 }, { x: 27.33, y: -4.36 }, { x: 2.41, y: 15.71 }] },
  { number: 5, colour: '#3ddc97', feet: [{ x: -24.39, y: -10.23 }, { x: 21.61, y: -10.23 }, { x: 2.79, y: 20.46 }] },
  { number: 6, colour: '#35d0e0', feet: [{ x: -28.03, y: -7.44 }, { x: 27.97, y: -7.44 }, { x: 7.28, y: 27.96 }] },
  { number: 7, colour: '#5aa2ff', feet: [{ x: -22.53, y: 5.13 }, { x: 20.47, y: 5.13 }, { x: 2.05, y: -10.26 }] },
  { number: 8, colour: '#8f7dff', feet: [{ x: -23.1, y: 8.33 }, { x: 18.9, y: 8.33 }, { x: 4.19, y: -16.66 }] },
  { number: 9, colour: '#d873ff', feet: [{ x: -28.62, y: 4.69 }, { x: 25.38, y: 4.69 }, { x: 6.38, y: -18.52 }] },
  { number: 10, colour: '#ff6fb1', feet: [{ x: -27.74, y: 8.45 }, { x: 26.26, y: 8.45 }, { x: 4.9, y: -25.37 }] },
];
/**
 * How far off, in mm, the three feet may be together (root mean square) for a new puck. The nearest two of the ten are
 * 4.8 mm unlike, so below 2.4 no triangle is ever two pucks; an infrared table is wrong by about 1 mm for each foot.
 */
const TOLERANCE_MM = 2;

/** Which printed puck stands on these three points, in any order? Null: none of them. */
export function printedPuck(points: readonly Point[]): number | null {
  if (points.length !== 3) return null;
  let best: { number: number; error: number } | null = null;
  for (const { number, feet } of PRINTED_PUCKS) { const m = match(feet, TOLERANCE_MM, points); if (m && (!best || m.error < best.error)) best = { number, error: m.error }; }
  return best && best.number;
}

/**
 * The table with two of the printed pucks: which one is Puck 1 and which one Puck 2 is the choice of the author.
 * All pairs can be told apart. Measured, the safest is 1 and 10: 11 mm unlike (1 and 2: 4.8), and a relaxed hand of 3 to 5
 * resting fingers is taken for one of them in 0.5 of 100 (1 and 2: 1.3; the worst, 4 and 7: 2.8, for they have the feet of a hand).
 */
export const POINTS_OF_A_PUCK = 3;
/** Fingers the table always takes: what a glass of 10 points leaves beside two pucks. */
const FINGERS = 4;
/** What the author should know about the glass, in plain words. Null: the glass does not say how many points it sees, and nobody guesses. */
export function glassWords(points: number | undefined, pucks = 2): string | null {
  if (!points || points < 0) return null;
  const used = pucks * POINTS_OF_A_PUCK, left = points - used, says = `This glass sees ${points} point${points === 1 ? '' : 's'}.`;
  if (!pucks) return `${says} All are for fingers.`;
  const use = pucks === 1 ? 'One puck uses 3.' : `${pucks === 2 ? 'Two' : pucks} pucks use ${used}.`;
  if (left < 0) return `${says} ${use} That is too few: ${points < POINTS_OF_A_PUCK ? 'no puck can be seen' : 'use one puck'}.`;
  return `${says} ${use} ${left === 0 ? 'None is' : left === 1 ? '1 is' : `${left} are`} left for fingers.`;
}
/**
 * How often a relaxed hand of 3 to 5 resting fingers is taken for each of the ten, of 100: measured with 200,000 made-up hands (left and right,
 * each tip off by about 5 mm). It counts beside how unlike the shapes are.
 */
const HAND = [0.44, 1.24, 0.4, 1.66, 0.15, 0.1, 2.25, 0.23, 0.96, 0.12];
/**
 * To begin a project with three pucks. All 120 trios measured: these are 6.3 mm unlike, and a hand is taken for one of them in 0.7 of 100. 1, 6 and 9
 * are the most unlike (8.4), but twice as often a hand; 5, 6 and 10 are seldomest a hand (0.4), but 4.8 is the least there is between two.
 */
export const BEST_THREE: readonly [number, number, number] = [3, 8, 10];
/** The best one beside two that somebody has already: the most unlike both, and seldom a hand. */
export function thirdPuck(first: number, second: number): number {
  const feet = (n: number) => PRINTED_PUCKS.find(p => p.number === n)!.feet, worth = (n: number) => Math.min(unlike(feet(n), feet(first)), unlike(feet(n), feet(second))) - 3 * HAND[n - 1]!;
  return PRINTED_PUCKS.map(p => p.number).filter(n => n !== first && n !== second).sort((a, b) => worth(b) - worth(a) || a - b)[0]!;
}
/** With the second that the table itself waits: whoever puts a puck back within 2 s finds it as it was, and there is half a second for the table to know it again. */
const BACK_MS = 1500;
/** `points`: how many the glass can see at once, if it says so. `third`: only for a project that knows Puck 3. Two of the three play at once, so the fingers are as many as ever. */
export function tableSettings(first = 1, second = 2, points = 0, third?: number): TableSettings {
  const shape = (puck: PuckId, number: number): PuckShape => {
    const p = PRINTED_PUCKS.find(o => o.number === number);
    if (!p) throw new Error(`there is no printed puck ${number}`);
    return { puck, feet: p.feet, tolerance: TOLERANCE_MM };
  };
  if (first === second) throw new Error('Puck 1 and Puck 2 must be two different printed pucks');
  if (third === first || third === second) throw new Error('Puck 3 must be another printed puck than Puck 1 and Puck 2');
  return { pucks: [shape(1, first), shape(2, second), ...(third === undefined ? [] : [shape(3, third)])], ...(third !== undefined && { atOnce: PUCKS_AT_ONCE }), keepMs: 1000, backMs: BACK_MS, maxFingers: Math.max(FINGERS, points - 2 * POINTS_OF_A_PUCK) };
}
