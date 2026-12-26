// From a place on the glass, or on the wall in the light of a projector, to the place in the picture: the way of the picture, backwards. Pure, and the only place that knows it.
// Places count from 0 to 1, from the top left: on the glass over the whole window, in the picture over ALL of it, also when a slice takes only a part.
import { inputOf, PICTURE } from '@artlux/ix-contracts';
import type { Mask, Piece } from '@artlux/ix-contracts';
import { insideOf } from './forms.ts';
import { onPicture, piecesOf } from './pieces.ts';
import type { Lay } from './pieces.ts';
import type { Spot } from './mapping.ts';

/** `piece`: the slice or object that the finger lies on. `input`: whose picture that is on the node *Screen*. */
export interface Hit { piece: string; input: string; at: Spot }
/** `keep`: the piece on which this finger came down. It goes on there, also beside it and where another lies on top. Null: nothing is there, or no place can be told. */
export type FromGlass = (x: number, y: number, keep?: string) => Hit | null;

/** So far beside its picture a held finger still has a place. Farther out the bend says nothing any more. */
const BESIDE = 1;
const lit = (m: Mask | undefined, at: Spot): boolean => { const all = m?.polys.filter(p => p.length > 2) ?? []; return !all.length || (m!.keep === true) === all.some(s => insideOf(s, at)); };
const near = ([x, y]: Spot): boolean => x >= -BESIDE && x <= 1 + BESIDE && y >= -BESIDE && y <= 1 + BESIDE;

/** Soft edges count as whole: there the picture is still seen, together with that of the next projector. */
export function fromGlass(lay: Lay): FromGlass {
  const all = piecesOf(lay).filter(p => !p.hidden).reverse().map(p => ({ p, back: onPicture(p) })), hit = (p: Piece, [u, v]: Spot): Hit => { const [x, y, w, h] = p.part ?? [0, 0, 1, 1]; return { piece: p.name, input: inputOf(p), at: [x + u * w, y + v * h] }; };
  return (x, y, keep) => {
    if (!Number.isFinite(x + y)) return null;
    for (const { p, back } of all) {
      if (keep !== undefined && p.name !== keep) continue;
      const at = back(x, y, keep !== undefined);
      if (at && (keep !== undefined ? near(at) : lit(p.projMask, at))) return hit(p, at);
    }
    return null;
  };
}

/** The same through a calibration file of `w` × `h` points. `of` gives u and v of point number k: the lowest row first and v from the bottom, as the engines read it; not a number where the projector shows nothing.
 * Four of them are asked for each finger, so nobody has to hold a file of many megabytes. */
export function fromBaked(w: number, h: number, of: (k: number) => Spot, mask?: Mask): FromGlass {
  const spot = (i: number, j: number): Spot | null => { const [u, v] = of(j * w + i); return Number.isFinite(u) && Number.isFinite(v) ? [u, 1 - v] : null; };
  return (x, y, keep) => {
    if (!Number.isFinite(x + y) || keep === undefined && (x < 0 || x > 1 || y < 0 || y > 1)) return null;
    // Between four points of the file. Where one of them shows nothing, the nearest one counts.
    const a = Math.min(w - 1, Math.max(0, x * w - 0.5)), b = Math.min(h - 1, Math.max(0, (1 - y) * h - 0.5)), i = Math.min(Math.max(0, w - 2), Math.floor(a)), j = Math.min(Math.max(0, h - 2), Math.floor(b)), s = a - i, t = b - j;
    const q = [spot(i, j), spot(Math.min(w - 1, i + 1), j), spot(i, Math.min(h - 1, j + 1)), spot(Math.min(w - 1, i + 1), Math.min(h - 1, j + 1))], k = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
    const at: Spot | null = q.every(Boolean) ? [0, 1].map(n => q.reduce((sum, p, m) => sum + p![n as 0 | 1] * k[m]!, 0)) as Spot : q[k.indexOf(Math.max(...k))]!;
    return at && (keep !== undefined || at.every(v => v >= 0 && v <= 1) && lit(mask, at)) ? { piece: PICTURE, input: PICTURE, at } : null;
  };
}

/** In the units of a picture: from its middle, y down, 1000 is its height. */
export const inUnits = ([x, y]: Spot, size: { width: number; height: number }): { x: number; y: number } => ({ x: (x - 0.5) * 1000 * size.width / size.height, y: (y - 0.5) * 1000 });
