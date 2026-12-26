// A finger on a screen → the drawings that lie under it, the one in front first, and where on each. Pure. What of a drawing can be touched, and what lies in front inside it, is known only to the page that draws it.
import type { Id, Layer, Point, RunId } from '@artlux/ix-contracts';

export interface Way { run: RunId; node: Id; /** In units of that drawing, from its middle, y down. */ at: Point }
/** Less than half of it is seen: somebody who presses there means what lies in front of it, or under it. */
const SEEN = 0.5;

/** `at`: in units from the middle of the picture, 1000 is its height. `size`: of that picture. Films and images that lie OVER others let a finger through: they are often only a frame with a hole. */
export function waysTo(layers: readonly Layer[], at: Point, size: { width: number; height: number }): Way[] {
  const out: Way[] = [], wide = 1000 * size.width / size.height;
  for (let i = layers.length; i--;) {
    const { picture: p, opacity, transform, over } = layers[i]!;
    if (!(opacity >= SEEN)) continue;
    const m = transform?.m, a = m?.[0] ?? 1, b = m?.[2] ?? 0, c = m?.[8] ?? 0, d = m?.[10] ?? 1, det = a * d - b * c, x = at.x - (m?.[12] ?? 0), y = at.y - (m?.[14] ?? 0);
    // Pressed flat it is a line, and nobody can touch it.
    if (p.kind === 'scene' && Math.abs(det) > 1e-9) {
      const own = p.width && p.height ? 1000 * p.width / p.height : wide, u = (d * x - c * y) / det, v = (a * y - b * x) / det;
      // Every picture is stretched over the whole screen, also one of another shape: so its own units may be wider than those here.
      if (Math.abs(u) <= wide / 2 && Math.abs(v) <= 500) out.push({ run: p.run, node: p.node, at: { x: u * own / wide, y: v } });
    }
    // The black under it covers the whole screen (Layer).
    if (!over) break;
  }
  return out;
}
/** The same place on ONE drawing, for a finger that has pressed it: also beside it, and where another one is in front by now. Null: it is not shown there any more. */
export function wayOn(layers: readonly Layer[], at: Point, size: { width: number; height: number }, run: RunId, node: Id): Point | null {
  const l = layers.find(x => x.opacity > 0 && x.picture.kind === 'scene' && x.picture.run === run && x.picture.node === node); if (!l || l.picture.kind !== 'scene') return null;
  const m = l.transform?.m, a = m?.[0] ?? 1, b = m?.[2] ?? 0, c = m?.[8] ?? 0, d = m?.[10] ?? 1, det = a * d - b * c, x = at.x - (m?.[12] ?? 0), y = at.y - (m?.[14] ?? 0), wide = 1000 * size.width / size.height, own = l.picture.width && l.picture.height ? 1000 * l.picture.width / l.picture.height : wide;
  return Math.abs(det) > 1e-9 ? { x: (d * x - c * y) / det * own / wide, y: (a * y - b * x) / det } : null;
}
