// *TrackingPicture*: a finished picture of everybody the sensor sees. Its pins stand in draw.ts, as of every node that makes a picture.
// Here: what the graph tells the page about the people, and the one rule of their colours, which is that of ArtLux Show.
import type { Colour } from './values.ts';

export const TRACKING_PICTURE = 'artlux/tracking-picture@1';
/** Under `#people` in what the page gets, one for each: the number, the place (units of the picture, 1000 high, from its middle), where they walk
 *  (degrees, 0 is up, clockwise) and how fast (m/s; 0 for a hand, which has no arrow). */
export type TrackedDot = [id: number, x: number, y: number, direction: number, speed: number];
/** An arrow is all white from this speed; standing there is none. */
export const ARROW_FULL = 1.7;
/** So many places of a tail are kept for one person at most: a long tail has them further apart. */
export const MOST_TAIL = 90;
/** As in Show: hsl((number x 47) mod 360, 95 %, 58 %). So the same person has the same colour in both. */
export function personColour(id: number): Colour {
  const h = ((id * 47) % 360) / 360, s = 0.95, l = 0.58, k = (n: number): number => (n + h * 12) % 12, f = (n: number): number => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: f(0), g: f(8), b: f(4) };
}
