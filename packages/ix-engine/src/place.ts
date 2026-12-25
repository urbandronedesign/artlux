// A Transform (ix-contracts/values.ts) → where the engine puts a layer. Pure numbers.
/** A Transform is in mm of the table, a screen has only pixels: this many units are its height (values.ts), so it looks the same at every resolution. */
export const UNITS = 1000;
/** So many pixels away, or so many times the size: nothing can be told of a picture any more, and the engine reckons in 32 bits. */
const FAR = 1e6;
/** Less than a pixel of the largest screen. A size of 0 comes from the graph as a millionth. */
const FLAT = 1e-4;
/** Where a Transform puts a layer on a canvas `h` pixels high: comp.rs `Place`, from the middle of the canvas, y down. The table is seen
 * from above, so its x and z are the x and y of the screen; what a 3D transform does to the height is not seen, and there is no
 * perspective. `null`: at rest. `'gone'`: nothing of it can be seen. */
export function placeOf(m: readonly number[], h: number): number[] | null | 'gone' {
  const k = h / UNITS, p = [m[0]!, m[2]!, m[8]!, m[10]!, m[12]! * k, m[14]! * k].map(v => v + 0);   // `+ 0`: no -0
  if (!p.every(v => Math.abs(v) <= FAR) || Math.hypot(p[0]!, p[1]!) < FLAT || Math.hypot(p[2]!, p[3]!) < FLAT || Math.abs(p[0]! * p[3]! - p[1]! * p[2]!) < FLAT * FLAT) return 'gone';
  // A turn there and back leaves some 1e-17. The engine draws a layer that is not named with the very bytes of the picture.
  return p.every((v, i) => Math.abs(v - (i === 0 || i === 3 ? 1 : 0)) < 1e-6) ? null : p;
}
/** The same place, seen on a canvas of the same size over which only the part `[x, y, width, height]` of the picture is stretched. */
export function enlarged([x, y, wide, high]: readonly [number, number, number, number], p: number[] | null | 'gone', w: number, h: number): number[] | null | 'gone' {
  if (p === 'gone') return p;
  const [a, b, c, d, e, f] = (p ?? [1, 0, 0, 1, 0, 0]) as [number, number, number, number, number, number];
  return [a / wide, b / high, c / wide, d / high, e / wide + w * ((0.5 - x) / wide - 0.5), f / high + h * ((0.5 - y) / high - 0.5)];
}
