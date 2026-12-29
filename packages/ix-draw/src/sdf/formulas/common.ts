// What the formulas share. Each helper stands twice, GLSL and TypeScript, and both must give the same number.
export const { abs, max, min, sqrt, sin, cos, atan2, floor, PI } = Math;
export const clamp = (x: number, lo: number, hi: number): number => min(max(x, lo), hi);
export const len2 = (x: number, y: number): number => sqrt(x * x + y * y), len3 = (x: number, y: number, z: number): number => sqrt(x * x + y * y + z * z);
/** atan(0, 0) is undefined on the card. */
export const angle = (y: number, x: number): number => (x === 0 && y === 0 ? 0 : atan2(y, x));
/** round() of the card may go either way on a half. */
export const near = (x: number): number => floor(x + 0.5);
/** Distance in a box of 2 or 3 sides, from what is left after its half sides are taken away. */
export const box2 = (x: number, y: number): number => min(max(x, y), 0) + len2(max(x, 0), max(y, 0));
export const box3 = (x: number, y: number, z: number): number => min(max(x, y, z), 0) + len3(max(x, 0), max(y, 0), max(z, 0));
/** A regular polygon of n sides, circle radius r around the corners, one corner towards +y. Exact. */
export function polygon(x: number, y: number, r: number, n: number): number {
  const an = PI / n, t = angle(x, y), bn = t - 2 * an * floor(t / (2 * an)) - an, l = len2(x, y), c = cos(an), s = sin(an);
  const qx = l * cos(bn) - r * c, qy = l * abs(sin(bn)) - r * s, e = qy + clamp(-qy, 0, r * s);
  return len2(qx, e) * (qx > 0 ? 1 : qx < 0 ? -1 : 0);
}

export const COMMON_GLSL = `const float SDF_PI = 3.14159265358979, SDF_TAU = 6.28318530717959;
float sdfAtan(float y, float x) { return x == 0.0 && y == 0.0 ? 0.0 : atan(y, x); }
float sdfNear(float x) { return floor(x + 0.5); }
float sdfBox2(vec2 q) { return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)); }
float sdfBox3(vec3 q) { return min(max(q.x, max(q.y, q.z)), 0.0) + length(max(q, 0.0)); }
float sdfPolygon(vec2 p, float r, float n) {
  float an = SDF_PI / n, t = sdfAtan(p.x, p.y), bn = mod(t, 2.0 * an) - an; vec2 c = vec2(cos(an), sin(an));
  vec2 q = length(p) * vec2(cos(bn), abs(sin(bn))) - r * c; q.y += clamp(-q.y, 0.0, r * c.y);
  return length(q) * sign(q.x);
}
`;
