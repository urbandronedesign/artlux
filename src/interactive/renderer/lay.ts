// One object of a projector as it lies there, in the small windows of the *Outputs* page: its part of the picture, bent, inside its shape or its mask. Soft edges are seen in *Mapping*.
import type { Piece } from '@artlux/ix-contracts';
import { onProjector, shapeLine } from '@artlux/ix-map';

type Spot = readonly [number, number];
/** Six numbers of a transform, then the part of the slice that goes there: x, y, width, height, 0 to 1. */
type Cell = readonly number[];
/** Pixels: a cell that is no parallelogram may be so far from its place. And how far one goes under the next, so that no line is seen between them. */
const OFF = 0.5, UNDER = 0.75, STEPS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32];
/** Parallelograms: the browser draws one of these without a clip, so hundreds cost little. As few as this shape needs at this size: one, for a rectangle. */
export function cellsOf(p: Pick<Piece, 'cornerPin' | 'warp'>, w: number, h: number): Cell[] {
  const on = onProjector({ cornerPin: p.cornerPin, ...p.warp && { warp: p.warp } }), at = (u: number, v: number): Spot => { const q = on(u, v); return [q[0] * w, q[1] * h]; };
  for (const n of STEPS) {
    const last = n === STEPS.at(-1), grid = Array.from({ length: (n + 1) ** 2 }, (_, k) => at(k % (n + 1) / n, Math.floor(k / (n + 1)) / n)), cells: Cell[] = []; let good = true;
    for (let k = 0; k < n * n && good; k++) {
      const i = k % n, j = Math.floor(k / n), g = j * (n + 1) + i, tl = grid[g]!, tr = grid[g + 1]!, bl = grid[g + n + 1]!, br = grid[g + n + 2]!, mid = (d: 0 | 1) => (tl[d] + tr[d] + bl[d] + br[d]) / 4, x = [0, 1].map(d => (tr[d]! - tl[d]! + br[d]! - bl[d]!) / 2) as unknown as Spot, y = [0, 1].map(d => (bl[d]! - tl[d]! + br[d]! - tr[d]!) / 2) as unknown as Spot;
      const c = at((i + 0.5) / n, (j + 0.5) / n), off = Math.max(Math.hypot(c[0] - mid(0), c[1] - mid(1)), Math.hypot(tl[0] - tr[0] - bl[0] + br[0], tl[1] - tr[1] - bl[1] + br[1]) / 4); good = last || off <= OFF;
      const area = Math.abs(x[0] * y[1] - x[1] * y[0]); if (!(area > 1e-6)) continue;
      // Farther only where another cell follows: the outline stays. (A clip along it is smooth, but 16 of them take 100 ms without a graphics card.)
      const by = (e: Spot) => Math.min(1, (UNDER + off) * Math.hypot(...e) / area), px = by(y), py = by(x), l = i ? px : 0, t = j ? py : 0, wide = 1 + l + (i < n - 1 ? px : 0), high = 1 + t + (j < n - 1 ? py : 0), u = Math.max(0, (i - l) / n), v = Math.max(0, (j - t) / n);
      cells.push([x[0] * wide, x[1] * wide, y[0] * high, y[1] * high, mid(0) - x[0] * (0.5 + l) - y[0] * (0.5 + t), mid(1) - x[1] * (0.5 + l) - y[1] * (0.5 + t), u, v, Math.min(1 - u, wide / n), Math.min(1 - v, high / n)]);
    }
    if (good) return cells;
  }
  return [];
}
/** An object is never changed in place: another shape is another object. */
const known = new WeakMap<Piece, { w: number; h: number; cells: Cell[]; mask: Mask | null }>();
/** What its mask lets through, white, and where that is in the window: x, y, width, height. Drawn once for each shape and size. */
interface Mask { lets: HTMLCanvasElement; box: readonly [number, number, number, number] }
const paper = (w: number, h: number) => { const e = document.createElement('canvas'); e.width = w; e.height = h; return e.getContext('2d')!; };
function maskOf(p: Piece, w: number, h: number): Mask | null {
  const polys = p.projMask?.polys.filter(s => s.length > 2) ?? [], keep = !!p.projMask?.keep; if (!polys.length) return null;
  const line = (s: [number, number][]) => shapeLine({ cornerPin: p.cornerPin, ...p.warp && { warp: p.warp } }, s).map(([x, y]) => [x * w, y * h] as const), of = polys.map(line), all = keep ? of.flat() : line([[0, 0], [1, 0], [1, 1], [0, 1]]), least = (i: 0 | 1) => Math.max(0, Math.floor(Math.min(...all.map(q => q[i]))) - 1), most = (i: 0 | 1, end: number) => Math.min(end, Math.ceil(Math.max(...all.map(q => q[i]))) + 1);
  const x = least(0), y = least(1), box = [x, y, Math.max(1, most(0, w) - x), Math.max(1, most(1, h) - y)] as const, c = paper(box[2], box[3]);
  if (!keep) { c.fillRect(0, 0, box[2], box[3]); c.globalCompositeOperation = 'destination-out'; } c.translate(-x, -y);
  for (const l of of) { c.beginPath(); for (const [a, b] of l) c.lineTo(a, b); c.closePath(); c.fill('evenodd'); }
  return { lets: c.canvas, box };
}
let sheet: CanvasRenderingContext2D | null = null;
export function lay(c: CanvasRenderingContext2D, e: HTMLCanvasElement, p: Piece): void {
  const { width: w, height: h } = c.canvas, [left, top, wide, high] = p.part ?? [0, 0, 1, 1]; let k = known.get(p);
  if (k?.w !== w || k.h !== h) known.set(p, k = { w, h, cells: cellsOf(p, w, h), mask: maskOf(p, w, h) });
  const { mask } = k; let on = c;
  // One with a mask is laid on a sheet of its own first, and that is cut: a clip for each of its cells takes 40 times as long without a graphics card.
  if (mask) { sheet ??= paper(w, h); /* It only grows: windows of two sizes take turns. */ if (sheet.canvas.width < w) sheet.canvas.width = w; if (sheet.canvas.height < h) sheet.canvas.height = h; on = sheet; on.clearRect(...mask.box); }
  for (const [a, b, x, y, s, t, u, v, du, dv] of k.cells as [number, number, number, number, number, number, number, number, number, number][]) { on.setTransform(a, b, x, y, s, t); on.drawImage(e, (left + u * wide) * e.width, (top + v * high) * e.height, du * wide * e.width, dv * high * e.height, 0, 0, 1, 1); }
  on.resetTransform(); if (!mask) return;
  const [x, y, a, b] = mask.box; on.save(); on.beginPath(); on.rect(x, y, a, b); on.clip(); on.globalCompositeOperation = 'destination-in'; on.drawImage(mask.lets, x, y); on.restore(); c.drawImage(on.canvas, x, y, a, b, x, y, a, b);
}
