// Angles and turns that come out exact, for every node that computes with a circle.
/** `u` brought back into 0 to `size`. */
export const turn = (u: number, size: number): number => { const r = u - Math.floor(u / size) * size; return r >= size ? 0 : r; };
/** Angles that are whole quarters give exact numbers: a thing turned by 90 must stand straight, and 0.1 % off shows on a long edge. */
const QUARTERS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export function cosSin(degrees: number): readonly [number, number] {
  const d = turn(degrees, 360);
  return d % 90 === 0 ? QUARTERS[d / 90]! : [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)];
}
