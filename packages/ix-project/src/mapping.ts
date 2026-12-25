// A picture that a projector cannot lay down: warped to nothing, or folded over itself. It is said, never refused: while one drags a corner past
// another it passes through such a shape. The engine draws them all without harm (packages/ix-map/test/real.mts).
import type { Mapping, Output, Problem } from '@artlux/ix-contracts';
import { sorted } from './core.ts';

type Spot = readonly [number, number];
const turn = (a: Spot, b: Spot, c: Spot) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);

/** Mirrored as a whole is right: that is how one projects from behind. */
export function shapeOf(m: Pick<Mapping, 'cornerPin' | 'warp'>): 'good' | 'nothing' | 'beside' | 'folded' {
  const { tl, tr, br, bl } = m.cornerPin, w = m.warp?.points, n = w ? 4 : 2, p: readonly Spot[] = w ?? [tl, tr, bl, br];
  let plus = false, minus = false, area = 0;
  // Of a curve the cells between its points, not the curve itself: near enough to warn.
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const i = y * n + x, q = [p[i]!, p[i + 1]!, p[i + n + 1]!, p[i + n]!] as const;
    for (let k = 0; k < 4; k++) { const t = turn(q[k]!, q[(k + 1) % 4]!, q[(k + 2) % 4]!); if (t > 1e-9) plus = true; else if (t < -1e-9) minus = true; area += Math.abs(t) / 4; }
  }
  if (area < 1e-5) return 'nothing';
  // Of the points, not of the area between them: enough for what lies wholly beside the light.
  if ([0, 1].some(i => p.every(q => q[i]! <= 1e-4) || p.every(q => q[i]! >= 1 - 1e-4))) return 'beside';
  return plus && minus ? 'folded' : 'good';
}
/** The area of a shape. One that crosses itself may count too little: then its parts are small, or it is an eight, and that is no mask either. */
/** What the engine and the browser output take, for each object. */
const SHAPES = 32, POINTS = 256;
const sizeOf = (s: readonly Spot[]) => Math.abs(s.reduce((a, [x, y], i) => { const [u, v] = s[(i + 1) % s.length]!; return a + x * v - u * y; }, 0)) / 2;
export function checkMappings(outputs: Record<string, Output>, report: (level: Problem['level'], text: string, where: { output: string }) => void): void {
  for (const id of sorted(outputs)) {
    const o = outputs[id]!; if (o.kind !== 'screen') continue;
    for (const [what, m] of o.pieces ? o.pieces.map(p => [`"${p.name}" on "${o.name}"`, p] as const) : o.mapping ? [[`The picture of "${o.name}"`, o.mapping] as const] : []) {
      const is = shapeOf(m), mask = m.projMask, polys = mask?.polys.filter(s => s.length > 2) ?? [];
      if (is === 'beside') report('warning', `${what} lies beside the light of its projector: nobody sees it`, { output: id });
      if (polys.length > SHAPES || polys.some(s => s.length > POINTS)) report('warning', `The mask of ${what[0]!.toLowerCase()}${what.slice(1)} is not used: ${SHAPES} shapes at most, each with ${POINTS} points at most`, { output: id });
      if (mask?.keep && polys.length && polys.every(s => sizeOf(s) < 1e-4)) report('warning', `${what} has a mask that leaves nothing of it`, { output: id });
      if (is === 'nothing') report('error', `${what} is squeezed to nothing by its mapping`, { output: id });
      if (is === 'folded') report('warning', `${what} is folded over itself by its mapping`, { output: id });
    }
    if (o.mapping?.colorGain?.every(v => v === 0)) report('warning', `"${o.name}" is black: its light is at 0 %`, { output: id });
    if (o.pieces?.every(p => p.hidden)) report('warning', `"${o.name}" is black: all its objects are hidden`, { output: id });
  }
}
