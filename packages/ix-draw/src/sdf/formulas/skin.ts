// What is done to a finished distance. The noise is our own: whole-number hash, the same on the card and on the processor.
import type { SkinFormula, V4 } from '../api.ts';
import { PI, abs, clamp, floor, len2, max, near, sin } from './common.ts';

// Only 32-bit whole numbers wrap the same way on both sides.
function hash(x: number, y: number, z: number, seed: number): number {
  let h = (Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(seed, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 8) / 16777215 * 2 - 1;
}
/** Value noise, -1 to 1. Its gradient is at most 3 (checked over all corner values). */
export function valueNoise(x: number, y: number, z: number, seed: number): number {
  const i = floor(x), j = floor(y), k = floor(z), fx = x - i, fy = y - j, fz = z - k;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), ix = i | 0, iy = j | 0, iz = k | 0;
  const a = hash(ix, iy, iz, seed), b = hash(ix + 1, iy, iz, seed), c = hash(ix, iy + 1, iz, seed), d = hash(ix + 1, iy + 1, iz, seed);
  const e = hash(ix, iy, iz + 1, seed), f = hash(ix + 1, iy, iz + 1, seed), g = hash(ix, iy + 1, iz + 1, seed), h = hash(ix + 1, iy + 1, iz + 1, seed);
  const lo = a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v, hi = e + (f - e) * u + (g + (h - g) * u - e - (f - e) * u) * v;
  return lo + (hi - lo) * w;
}
const octaves = (n: number): number => clamp(near(n), 1, 4);
/** Several layers, each twice as fine and half as strong; still -1 to 1. */
export function layeredNoise(x: number, y: number, z: number, n: number, seed: number): number {
  let sum = 0, all = 0, part = 1, fine = 1;
  for (let i = 0; i < octaves(n); i++) { sum += part * valueNoise(x * fine, y * fine, z * fine, seed + i); all += part; part *= 0.5; fine *= 2; }
  return sum / all;
}

export const SKIN_GLSL = `float sdfHash(ivec3 c, int seed) {
  uint h = uint(c.x) * 0x8da6b343u ^ uint(c.y) * 0xd8163841u ^ uint(c.z) * 0xcb1ab31fu ^ uint(seed) * 0x165667b1u;
  h = (h ^ (h >> 16)) * 0x7feb352du; h = (h ^ (h >> 15)) * 0x846ca68bu;
  return float((h ^ (h >> 16)) >> 8) / 16777215.0 * 2.0 - 1.0;
}
float sdfNoise(vec3 p, int seed) {
  vec3 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); ivec3 c = ivec3(i);
  float x00 = mix(sdfHash(c, seed), sdfHash(c + ivec3(1, 0, 0), seed), u.x), x10 = mix(sdfHash(c + ivec3(0, 1, 0), seed), sdfHash(c + ivec3(1, 1, 0), seed), u.x);
  float x01 = mix(sdfHash(c + ivec3(0, 0, 1), seed), sdfHash(c + ivec3(1, 0, 1), seed), u.x), x11 = mix(sdfHash(c + ivec3(0, 1, 1), seed), sdfHash(c + ivec3(1, 1, 1), seed), u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}
float sdfLayers(vec3 p, float n, int seed) {
  int most = int(clamp(sdfNear(n), 1.0, 4.0)); float sum = 0.0, all = 0.0, part = 1.0, fine = 1.0;
  for (int i = 0; i < 4; i++) { if (i >= most) break; sum += part * sdfNoise(p * fine, seed + i); all += part; part *= 0.5; fine *= 2.0; }
  return sum / all;
}
`;

const one = (): number => 1, none = (): number => 0;

// a.x radius added all around (below 0 takes away)
const round: SkinFormula = { kind: 1, name: 'round', glsl: `return d - a.x;`, ts: (d, _x, _y, _z, a) => d - a[0], lies: one, grows: a => max(a[0], 0) };
// Only the skin stays. a.x half thickness
const shell: SkinFormula = { kind: 2, name: 'shell', glsl: `return abs(d) - max(a.x, 0.0);`, ts: (d, _x, _y, _z, a) => abs(d) - max(a[0], 0), lies: one, grows: a => max(a[0], 0) };
// a.x how deep, a.y bumps per unit, a.z layers (1 to 4), a.w seed (a whole number)
const layerSlope = (n: number): number => { const o = octaves(n); return o / (2 - 2 ** (1 - o)); };
const noise: SkinFormula = {
  kind: 3, name: 'noise',
  glsl: `return d + a.x * sdfLayers(p * a.y, a.z, int(sdfNear(a.w)));`,
  ts: (d, x, y, z, a: V4) => d + a[0] * layeredNoise(x * a[1], y * a[1], z * a[1], a[2], near(a[3]) | 0),
  lies: a => 1 + 3 * abs(a[0] * a[1]) * layerSlope(a[2]), grows: a => abs(a[0]),
};
// a.x how high, a.y waves per unit, a.z phase in radians, a.w 0 = knobs in all directions, 1 = rings around y, 2 = stripes up y
const wave = (x: number, y: number, z: number, a: V4): number => {
  const k = 2 * PI * a[1], f = near(a[3]);
  return f === 1 ? sin(k * len2(x, z) - a[2]) : f === 2 ? sin(k * y - a[2]) : sin(k * x - a[2]) * sin(k * y - a[2]) * sin(k * z - a[2]);
};
const ripples: SkinFormula = {
  kind: 4, name: 'ripples',
  glsl: `float k = SDF_TAU * a.y, f = sdfNear(a.w);
  float w = f == 1.0 ? sin(k * length(p.xz) - a.z) : f == 2.0 ? sin(k * p.y - a.z) : sin(k * p.x - a.z) * sin(k * p.y - a.z) * sin(k * p.z - a.z);
  return d + a.x * w;`,
  ts: (d, x, y, z, a) => d + a[0] * wave(x, y, z, a),
  lies: a => 1 + 2 * PI * abs(a[0] * a[1]), grows: a => abs(a[0]),
};
export const SKIN_LIST: readonly SkinFormula[] = [round, shell, noise, ripples];
