// What bends the space a shape is asked in. None of them says more than the true distance when it is divided by its `lies`.
// A space formula gives ONE place to ask. So a repeat cannot look at the neighbour; a.w chooses what is done instead:
//   repeat  a.w = 0: every second copy is mirrored. Always true, for any shape of any size (too large ones are cut flat at the wall of their cell).
//           a.w = 1: all the same way round. True ONLY for a shape that fits its cell and looks the same mirrored (sphere, box, torus… not turned).
//   ring    a.w = 0: each slice is folded on its middle line. Always true; a shape that is the same mirrored in z looks as if not folded.
//           a.w = 1: all the same way round, with the same condition as above.
import type { SpaceFormula, V4 } from '../api.ts';
import { PI, abs, angle, clamp, cos, len2, len3, max, min, near, sin, sqrt } from './common.ts';

export type Out = [number, number, number];
export interface Space extends SpaceFormula {
  /** `ts` without a new list: the answer is written into `o`. */ into(o: Out, x: number, y: number, z: number, a: V4, b: V4): void;
  /** How much farther from the origin the place asked can be than the place given: for the `reach` of what follows. */ farther(a: V4, b: V4): number;
}
type H = readonly [number, number, number];
type Spec = Omit<Space, 'ts'>;
const space = (s: Spec): Space => ({ ...s, ts: (x, y, z, a, b) => { const o: Out = [0, 0, 0]; s.into(o, x, y, z, a, b); return o; } });
const one = (): number => 1, none = (): number => 0, round = (half: H): number => len2(half[0], half[2]);

// Rows. a.xyz step (0 = no repeat on that axis), b.xyz how many (0 = without end; they stand around the middle)
function row(p: number, s: number, n: number, mirrored: boolean): number {
  if (!(s > 0)) return p;
  const count = near(n), mid = count > 0 ? 0.5 * (count - 1) : 0;
  let i = near(p / s + mid);
  if (count > 0) i = clamp(i, 0, count - 1);
  const q = p - s * (i - mid);
  return mirrored && i - 2 * Math.floor(0.5 * i) > 0.5 ? -q : q;
}
const spread = (half: number, s: number, n: number): number => (!(s > 0) ? half : near(n) > 0 ? half + 0.5 * s * (near(n) - 1) : Infinity);
const repeat = space({
  kind: 1, name: 'repeat',
  glsl: `bool m = a.w < 0.5; return vec3(sdfRow(p.x, a.x, b.x, m), sdfRow(p.y, a.y, b.y, m), sdfRow(p.z, a.z, b.z, m));`,
  into: (o, x, y, z, a, b) => { const m = a[3] < 0.5; o[0] = row(x, a[0], b[0], m); o[1] = row(y, a[1], b[1], m); o[2] = row(z, a[2], b[2], m); },
  lies: one, box: (h, a, b) => [spread(h[0], a[0], b[0]), spread(h[1], a[1], b[1]), spread(h[2], a[2], b[2])],
  farther: a => 0.5 * len3(max(a[0], 0), max(a[1], 0), max(a[2], 0)),
});

// Around y. a.x how many, a.y how far out. The first copy looks along +x.
const ring = space({
  kind: 2, name: 'ring',
  glsl: `float n = max(sdfNear(a.x), 1.0), s = SDF_TAU / n, t = sdfAtan(p.z, p.x); t -= s * sdfNear(t / s); if (a.w < 0.5) t = abs(t);
  float r = length(p.xz); return vec3(r * cos(t) - a.y, p.y, r * sin(t));`,
  into: (o, x, y, z, a) => {
    const s = 2 * PI / max(near(a[0]), 1);
    let t = angle(z, x); t -= s * near(t / s); if (a[3] < 0.5) t = abs(t);
    const r = len2(x, z); o[0] = r * cos(t) - a[1]; o[1] = y; o[2] = r * sin(t);
  },
  lies: one, box: (h, a) => { const r = len2(h[0] + abs(a[1]), h[2]); return [r, h[1], r]; },
  farther: a => abs(a[1]),
});

// a.xyz which axes (1 or 0), b.xyz how far from the mirror each half stands
const mirror = space({
  kind: 3, name: 'mirror',
  glsl: `return mix(p, abs(p) - b.xyz, step(0.5, a.xyz));`,
  into: (o, x, y, z, a, b) => { o[0] = a[0] >= 0.5 ? abs(x) - b[0] : x; o[1] = a[1] >= 0.5 ? abs(y) - b[1] : y; o[2] = a[2] >= 0.5 ? abs(z) - b[2] : z; },
  lies: one, box: (h, a, b) => [a[0] >= 0.5 ? max(h[0] + b[0], 0) : h[0], a[1] >= 0.5 ? max(h[1] + b[1], 0) : h[1], a[2] >= 0.5 ? max(h[2] + b[2], 0) : h[2]],
  farther: (_a, b) => len3(b[0], b[1], b[2]),
});

// a.x radians of turn for each unit of height. A shear of s = turn * distance from the axis stretches by (s + sqrt(s² + 4)) / 2.
const twist = space({
  kind: 4, name: 'twist',
  glsl: `float t = a.x * p.y, c = cos(t), s = sin(t); return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);`,
  into: (o, x, y, z, a) => { const t = a[0] * y, c = cos(t), s = sin(t); o[0] = c * x - s * z; o[1] = y; o[2] = s * x + c * z; },
  lies: (a, _b, reach) => { const s = abs(a[0]) * reach; return 0.5 * (s + sqrt(s * s + 4)); },
  box: h => { const r = round(h); return [r, h[1], r]; }, farther: none,
});

// a.x radians of turn for each unit along x, in the xy plane
const bend = space({
  kind: 5, name: 'bend',
  glsl: `float t = a.x * p.x, c = cos(t), s = sin(t); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);`,
  into: (o, x, y, z, a) => { const t = a[0] * x, c = cos(t), s = sin(t); o[0] = c * x - s * y; o[1] = s * x + c * y; o[2] = z; },
  lies: (a, _b, reach) => 1 + abs(a[0]) * reach,
  box: (h, a) => { if (a[0] === 0) return h; const r = len2(h[0], h[1]); return [r, r, h[2]]; }, farther: none,
});

// The middle of the shape is drawn out. a.xyz half length added
const stretch = space({
  kind: 6, name: 'stretch',
  glsl: `vec3 h = max(a.xyz, 0.0); return p - clamp(p, -h, h);`,
  into: (o, x, y, z, a) => { const hx = max(a[0], 0), hy = max(a[1], 0), hz = max(a[2], 0); o[0] = x - clamp(x, -hx, hx); o[1] = y - clamp(y, -hy, hy); o[2] = z - clamp(z, -hz, hz); },
  lies: one, box: (h, a) => [h[0] + max(a[0], 0), h[1] + max(a[1], 0), h[2] + max(a[2], 0)], farther: none,
});

// Folded along a plane: what is on the side of the normal is seen on both sides. a.xyz normal, a.w where the plane stands
const fold = space({
  kind: 7, name: 'fold',
  glsl: `float l = length(a.xyz); if (l == 0.0) return p; vec3 n = a.xyz / l; return p - 2.0 * min(dot(p, n) - a.w, 0.0) * n;`,
  into: (o, x, y, z, a) => {
    const l = len3(a[0], a[1], a[2]);
    if (l === 0) { o[0] = x; o[1] = y; o[2] = z; return; }
    const nx = a[0] / l, ny = a[1] / l, nz = a[2] / l, k = 2 * min(x * nx + y * ny + z * nz - a[3], 0);
    o[0] = x - k * nx; o[1] = y - k * ny; o[2] = z - k * nz;
  },
  lies: one,
  box: (h, a) => {
    const l = len3(a[0], a[1], a[2]);
    if (l === 0) return h;
    const n: H = [abs(a[0] / l), abs(a[1] / l), abs(a[2] / l)], most = 2 * ((n[0] ? n[0] * h[0] : 0) + (n[1] ? n[1] * h[1] : 0) + (n[2] ? n[2] * h[2] : 0) + abs(a[3]));
    return [n[0] ? h[0] + n[0] * most : h[0], n[1] ? h[1] + n[1] * most : h[1], n[2] ? h[2] + n[2] * most : h[2]];
  },
  farther: a => 2 * abs(a[3]),
});

export const SPACE_LIST: readonly Space[] = [repeat, ring, mirror, twist, bend, stretch, fold];
export const SPACE_GLSL = `float sdfRow(float p, float s, float n, bool mirrored) {
  if (!(s > 0.0)) return p;
  float count = sdfNear(n), mid = count > 0.0 ? 0.5 * (count - 1.0) : 0.0, i = sdfNear(p / s + mid);
  if (count > 0.0) i = clamp(i, 0.0, count - 1.0);
  float q = p - s * (i - mid);
  return mirrored && i - 2.0 * floor(0.5 * i) > 0.5 ? -q : q;
}
`;
