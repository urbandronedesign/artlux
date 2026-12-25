// What a lamp sees of the small picture that a strip reads (ix-engine, strip.ts). The engine makes a cell of it, 64 rows high, and reads that in its middle (layout.rs, sample.rs); here the same numbers are reckoned from the four rows of the
// picture that end up there, with the engine's rounding at each step, so that a lamp gets the same byte. Pure.
import type { Reads } from '../wire.ts';

/** How the graphics card writes a colour into 8 bits: a half goes DOWN. Measured (an RTX 5090, output-same.mts): with halves up a quarter of the lamps that read a fine picture were one step too bright. */
export const byteOf = (v: number) => Math.ceil(v - 0.5);
/** Columns of the cell. `width`: 2 for each light, of all but one. */
export const cellOf = (r: Pick<Reads, 'count' | 'width'>) => Math.round(2 * r.count / r.width) + 1;
/** `rows`: four rows of the picture, `w` wide, the upper two of the cell's row above the middle. Red, green, blue, and how much picture there is. */
export function ledsOf(rows: Uint8Array, w: number, cells: number, r: Pick<Reads, 'count' | 'x'>): Uint8Array {
  const fine = w / cells, at = Math.round((r.x * (cells - 1) + 1) / 2), out = new Uint8Array(r.count * 4), px = (x: number, y: number, c: number) => rows[(y * w + x) * 4 + c]!;
  for (let k = 0; k < r.count; k++) {
    const x = fine * 2 * (at + k), a = fine > 1 ? x + fine / 2 - 1 : x, b = fine > 1 ? x + fine / 2 : x;
    for (let c = 0; c < 4; c++) { const cell = (y: number) => byteOf((px(a, y, c) + px(b, y, c) + px(a, y + 1, c) + px(b, y + 1, c)) / 4); out[k * 4 + c] = Math.floor((cell(0) + cell(2)) / 2 + 0.5); }
  }
  return out;
}
