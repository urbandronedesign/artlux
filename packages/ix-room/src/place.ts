// The Transform of a picture (values.ts): 16 numbers, column by column, x and z the plane of the screen.
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isPlace = (m: unknown): m is number[] => Array.isArray(m) && m.length === 16 && m.every(num);
/** `outer` × `inner`: what stood in the inner one is carried by the outer one. */
export const chain = (outer: readonly number[], inner: readonly number[]): number[] => inner.map((_, i) => { const c = i - i % 4, r = i % 4; return outer[r]! * inner[c]! + outer[r + 4]! * inner[c + 1]! + outer[r + 8]! * inner[c + 2]! + outer[r + 12]! * inner[c + 3]!; });

const REST = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Seen on the screen: the angle, the size along the turned x, then what is left of the other side, and the middle. */
const parts = (m: readonly number[]) => { const a = m[0]!, b = m[2]!, c = m[8]!, d = m[10]!, angle = Math.atan2(b, a), cos = Math.cos(angle), sin = Math.sin(angle); return { angle, rest: [Math.hypot(a, b), cos * c + sin * d, cos * d - sin * c, m[12]!, m[14]!] }; };
/** From one place to another, `k` = 0 to 1. The angle goes the short way round: numbers alone would press a picture that turns by half to nothing. */
export function moved(from: number[] | undefined, to: number[] | undefined, k: number): number[] | undefined {
  if (from === to || k <= 0 || (from && to && from.every((v, i) => v === to[i]))) return from;
  if (k >= 1) return to;
  const p = parts(from ?? REST), q = parts(to ?? REST), turn = q.angle - p.angle, angle = p.angle + (turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI))) * k, cos = Math.cos(angle), sin = Math.sin(angle);
  const [size, lean, side, x, y] = p.rest.map((v, i) => v * (1 - k) + q.rest[i]! * k) as [number, number, number, number, number];
  return [cos * size, 0, sin * size, 0, 0, 1, 0, 0, cos * lean - sin * side, 0, sin * lean + cos * side, 0, x, 0, y, 1].map(v => v + 0);
}
