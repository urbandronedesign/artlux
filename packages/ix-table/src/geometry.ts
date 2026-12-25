// The triangle of a puck: is this it, and where is the disc above it.
import type { Point, PuckShape } from '@artlux/ix-contracts';

/** Three finite feet and a tolerance that is a length. Anything else is no puck, and must not poison the others. */
export const usable = (s: PuckShape) => s.feet.length === 3 && s.feet.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)) && s.tolerance >= 0;
export const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
export const mean = (ps: readonly Point[]): Point => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
/** Clockwise on the table, since y goes down. Radians. */
export const rotate = (p: Point, r: number): Point => ({ x: p.x * Math.cos(r) - p.y * Math.sin(r), y: p.x * Math.sin(r) + p.y * Math.cos(r) });
/** Into [0, 360). The last test is for -1e-15 + 360, which rounds to 360. */
export const turnOf = (deg: number) => { const d = ((deg % 360) + 360) % 360; return d >= 360 ? 0 : d + 0; };
/** The short way from one angle to another, in (-180, 180]. */
export const shortest = (from: number, to: number) => { const d = turnOf(to - from); return d > 180 ? d - 360 : d; };

/**
 * Where the puck is, from two or three feet: `seen[i]` is the foot `model[i]`. Least squares of one shift and one turn, never
 * a mirror. `at` is the middle of the disc, `angle` 0 = front to the top: both because the feet are given in that frame.
 * `rms`: how far, in mm, the feet then still are from their places.
 */
export function fit(model: readonly Point[], seen: readonly Point[]): { at: Point; angle: number; rms: number } {
  const m = mean(model), s = mean(seen);
  let dot = 0, cross = 0, size = 0;
  model.forEach((p, i) => {
    const mx = p.x - m.x, my = p.y - m.y, sx = seen[i]!.x - s.x, sy = seen[i]!.y - s.y;
    dot += mx * sx + my * sy; cross += mx * sy - my * sx; size += mx * mx + my * my + sx * sx + sy * sy;
  });
  const r = Math.atan2(cross, dot), off = rotate(m, r);
  return { at: { x: s.x - off.x, y: s.y - off.y }, angle: turnOf(r * 180 / Math.PI), rms: Math.sqrt(Math.max(0, size - 2 * Math.hypot(dot, cross)) / model.length) };
}

export const ORDERS = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]] as const;
/**
 * Are these three points this puck? Gives the order (which point is on foot 0, 1, 2) and the error in mm, or null.
 * One number for the whole triangle and not one for each side: it says at once size, form and which way round, and is as
 * strict with a small puck as with a large one. A mirrored triangle fails by itself, since `fit` never mirrors: the flattest of
 * the ten is 2.7 mm unlike its mirror image, so do not ask with a tolerance above that.
 */
export function match(model: readonly Point[], tolerance: number, pts: readonly Point[]): { order: readonly number[]; error: number } | null {
  let best: { order: readonly number[]; error: number } | null = null;
  for (const order of ORDERS) {
    const error = fit(model, order.map(i => pts[i]!)).rms;
    if (error <= tolerance && (!best || error < best.error)) best = { order, error };
  }
  return best;
}
