// The ten pucks that exist, printed in 3D, as data.
// Their shapes and colours come from the proof of concept https://github.com/b2renger/Puck-table-POC (puck-poc/js/pucks.js),
// Copyright (c) 2026 b2renger, MIT License: the copyright notice and the permission notice of that licence go with any copy of them.
import type { Point, PuckShape, TableSettings } from '@artlux/ix-contracts';
import { match } from './geometry.ts';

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
export function tableSettings(first = 1, second = 2): TableSettings {
  const shape = (puck: 1 | 2, number: number): PuckShape => {
    const p = PRINTED_PUCKS.find(o => o.number === number);
    if (!p) throw new Error(`there is no printed puck ${number}`);
    return { puck, feet: p.feet, tolerance: TOLERANCE_MM };
  };
  if (first === second) throw new Error('Puck 1 and Puck 2 must be two different printed pucks');
  return { pucks: [shape(1, first), shape(2, second)], keepMs: 1000, maxFingers: 4 };
}
