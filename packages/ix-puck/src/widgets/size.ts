// A corner is pulled: which *Size* brings it under the hand. What Size says differs from widget to widget (a height, one badge, the outside of a ring), so it is measured and not computed.
import { libraryPins } from '@artlux/ix-contracts';
import type { GraphNode, Point, Project } from '@artlux/ix-contracts';
import { isRing, thingsOf } from '../layout.ts';
import type { Thing } from '../layout.ts';

/** `want`: how far the hand is from the middle of the thing, in mm, never negative; of a ring, from the puck. Null: it has no size to pull. */
export function sizeAt(project: Project, t: Pick<Thing, 'node'>, node: GraphNode, want: Point): number | null {
  const spec = libraryPins(node.use, node.set ?? {})?.set?.find(s => s.name === 'Size');
  if (!spec) return null;
  const seen = new Map<number, number>(), page = String(node.set?.['On Page'] ?? '');
  /** How far its corner, or the outside of a ring, is then from the hand. */
  const off = (size: number): number => {
    const was = seen.get(size);
    if (was !== undefined) return was;
    const one = thingsOf(project, { nodes: { [t.node]: { ...node, set: { ...node.set, Size: size } } }, wires: [] }, page)[0], d = !one ? Infinity : isRing(one) ? Math.abs(one.w / 2 + one.band! - Math.hypot(want.x, want.y)) : Math.hypot(one.w / 2 - want.x, one.h / 2 - want.y);
    seen.set(size, d);
    return d;
  };
  // 0 is no size: it is the automatic one.
  const least = Math.max(1, spec.min || 30), most = spec.max ?? 600;
  let best = least;
  // Of two that look the same the larger one, so that the next pull is felt at once. First with large steps, then around the best: a line that breaks makes a small step back.
  const look = (from: number, to: number, by: number) => { for (let size = Math.max(least, from); size <= Math.min(most, to); size += by) if (off(size) <= off(best) + 1e-6) best = size; };
  look(least, most, 12); look(most, most, 1); look(best - 12, best + 12, 3); look(best - 3, best + 3, 1);
  return best;
}
