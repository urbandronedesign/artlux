// The shapes. Each is a distance, less than 0 inside, around its own origin, y up. All give lies = 1: none ever says more than the true distance.
// The four marked "bound" may say less (the ray is slower there, never wrong); the others are exact.
//
// THIRD-PARTY NOTICE. Rounded box, capped cylinder, cut cone, octahedron, link, box frame, solid angle and capped torus are written after
// Inigo Quilez, https://iquilezles.org/articles/distfunctions/
// The MIT License. Copyright © Inigo Quilez
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
// following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import type { ShapeFormula, V4 } from '../api.ts';
import { PI, abs, angle, box2, box3, clamp, cos, len2, len3, max, min, near, polygon, sin, sqrt } from './common.ts';

type H = readonly [number, number, number];
const one = (): number => 1;
const shape = (kind: number, name: string, box: (a: V4, b: V4) => H, glsl: string, ts: ShapeFormula['ts']): ShapeFormula => ({ kind, name, glsl, ts, lies: one, box });
/** Sizes below 0 would turn a shape inside out. */
const pos = (x: number): number => max(x, 0);

// a.x radius
const sphere = shape(1, 'sphere', a => [pos(a[0]), pos(a[0]), pos(a[0])],
  `return length(p) - max(a.x, 0.0);`,
  (x, y, z, a) => len3(x, y, z) - pos(a[0]));

// a.xyz half sides, a.w radius of the edge (inside the half sides)
const box = shape(2, 'box', a => [pos(a[0]), pos(a[1]), pos(a[2])],
  `vec3 h = max(a.xyz, 0.0); float r = clamp(a.w, 0.0, min(h.x, min(h.y, h.z))); return sdfBox3(abs(p) - h + r) - r;`,
  (x, y, z, a) => { const hx = pos(a[0]), hy = pos(a[1]), hz = pos(a[2]), r = clamp(a[3], 0, min(hx, hy, hz)); return box3(abs(x) - hx + r, abs(y) - hy + r, abs(z) - hz + r) - r; });

// a.x radius, a.y half height, a.w radius of the edge
const cylinder = shape(3, 'cylinder', a => [pos(a[0]), pos(a[1]), pos(a[0])],
  `vec2 h = max(a.xy, 0.0); float r = clamp(a.w, 0.0, min(h.x, h.y)); return sdfBox2(vec2(length(p.xz), abs(p.y)) - h + r) - r;`,
  (x, y, z, a) => { const R = pos(a[0]), h = pos(a[1]), r = clamp(a[3], 0, min(R, h)); return box2(len2(x, z) - R + r, abs(y) - h + r) - r; });

// a.x radius, a.y half length of the straight part (the whole half height is a.y + a.x)
const capsule = shape(4, 'capsule', a => [pos(a[0]), pos(a[0]) + pos(a[1]), pos(a[0])],
  `float h = max(a.y, 0.0); p.y -= clamp(p.y, -h, h); return length(p) - max(a.x, 0.0);`,
  (x, y, z, a) => { const h = pos(a[1]); return len3(x, y - clamp(y, -h, h), z) - pos(a[0]); });

// Cut cone. a.x radius below, a.y half height, a.z radius above
const cone = shape(5, 'cone', a => { const r = max(a[0], a[2], 0); return [r, pos(a[1]), r]; },
  `float r1 = max(a.x, 0.0), h = max(a.y, 0.0), r2 = max(a.z, 0.0); vec2 q = vec2(length(p.xz), p.y), k1 = vec2(r2, h), k2 = vec2(r2 - r1, 2.0 * h);
  vec2 ca = vec2(q.x - min(q.x, q.y < 0.0 ? r1 : r2), abs(q.y) - h), cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / max(dot(k2, k2), 1e-12), 0.0, 1.0);
  return (cb.x < 0.0 && ca.y < 0.0 ? -1.0 : 1.0) * sqrt(min(dot(ca, ca), dot(cb, cb)));`,
  (x, y, z, a) => {
    const r1 = pos(a[0]), h = pos(a[1]), r2 = pos(a[2]), qx = len2(x, z), k2x = r2 - r1, k2y = 2 * h;
    const cax = qx - min(qx, y < 0 ? r1 : r2), cay = abs(y) - h, t = clamp(((r2 - qx) * k2x + (h - y) * k2y) / max(k2x * k2x + k2y * k2y, 1e-12), 0, 1);
    const cbx = qx - r2 + k2x * t, cby = y - h + k2y * t;
    return (cbx < 0 && cay < 0 ? -1 : 1) * sqrt(min(cax * cax + cay * cay, cbx * cbx + cby * cby));
  });

// a.x radius of the ring (in xz), a.y radius of the tube
const torus = shape(6, 'torus', a => [pos(a[0]) + pos(a[1]), pos(a[1]), pos(a[0]) + pos(a[1])],
  `return length(vec2(length(p.xz) - max(a.x, 0.0), p.y)) - max(a.y, 0.0);`,
  (x, y, z, a) => len2(len2(x, z) - pos(a[0]), y) - pos(a[1]));

// a.xyz normal (any length; none means up), a.w how far along it. Inside is below.
const plane = shape(7, 'plane', () => [Infinity, Infinity, Infinity],
  `float l = length(a.xyz); return dot(p, l > 0.0 ? a.xyz / l : vec3(0.0, 1.0, 0.0)) - a.w;`,
  (x, y, z, a) => { const l = len3(a[0], a[1], a[2]); return (l > 0 ? (x * a[0] + y * a[1] + z * a[2]) / l : y) - a[3]; });

// a.xyz radii. Bound: outside the better of two safe answers (shrunk sphere, bounding box).
const ellipsoid = shape(8, 'ellipsoid', a => [max(a[0], 1e-5), max(a[1], 1e-5), max(a[2], 1e-5)],
  `vec3 r = max(a.xyz, 1e-5); float k = (length(p / r) - 1.0) * min(r.x, min(r.y, r.z));
  return k < 0.0 ? k : max(k, length(max(abs(p) - r, 0.0)));`,
  (x, y, z, a) => {
    const rx = max(a[0], 1e-5), ry = max(a[1], 1e-5), rz = max(a[2], 1e-5), k = (len3(x / rx, y / ry, z / rz) - 1) * min(rx, ry, rz);
    return k < 0 ? k : max(k, len3(max(abs(x) - rx, 0), max(abs(y) - ry, 0), max(abs(z) - rz, 0)));
  });

// Upright, a.x radius around the corners, a.y half height, a.z number of sides (3 or more). One corner towards +z.
const sides = (n: number): number => max(3, near(n));
const prism = shape(9, 'prism', a => [pos(a[0]), pos(a[1]), pos(a[0])],
  `return sdfBox2(vec2(sdfPolygon(p.xz, max(a.x, 0.0), max(3.0, sdfNear(a.z))), abs(p.y) - max(a.y, 0.0)));`,
  (x, y, z, a) => box2(polygon(x, z, pos(a[0]), sides(a[2])), abs(y) - pos(a[1])));

// Square base of half side a.x at y = -a.y, tip at y = +a.y. Own derivation: by symmetry only the face towards +x and the base can be nearest.
const pyramid = shape(10, 'pyramid', a => [max(a[0], 1e-5), max(a[1], 1e-5), max(a[0], 1e-5)],
  `float s = max(a.x, 1e-5), h = max(a.y, 1e-5), H = 2.0 * h, l = length(vec2(H, s)), y = p.y + h;
  vec2 q = abs(p.xz); if (q.y > q.x) q = q.yx;
  float n = ((q.x - s) * H + y * s) / l, v = (y * H - (q.x - s) * s) / l, u = q.y, side = 0.0;
  if (!(v >= 0.0 && u * l + v * s <= s * l)) {
    float t = clamp(((u - s) * -s + v * l) / (s * s + l * l), 0.0, 1.0);
    side = min(length(vec2(u - s + s * t, v - l * t)), length(vec2(max(u - s, 0.0), v)));
  }
  float d = min(length(vec2(n, side)), length(vec3(max(q.x - s, 0.0), y, max(q.y - s, 0.0))));
  return y >= 0.0 && n <= 0.0 ? -d : d;`,
  (x, y0, z, a) => {
    const s = max(a[0], 1e-5), h = max(a[1], 1e-5), H = 2 * h, l = len2(H, s), y = y0 + h;
    const qx = max(abs(x), abs(z)), u = min(abs(x), abs(z)), n = ((qx - s) * H + y * s) / l, v = (y * H - (qx - s) * s) / l;
    let side = 0;
    if (!(v >= 0 && u * l + v * s <= s * l)) { const t = clamp(((u - s) * -s + v * l) / (s * s + l * l), 0, 1); side = min(len2(u - s + s * t, v - l * t), len2(max(u - s, 0), v)); }
    const d = min(len2(n, side), len3(max(qx - s, 0), y, max(u - s, 0)));
    return y >= 0 && n <= 0 ? -d : d;
  });

// a.x from the middle to each of the six corners
const octahedron = shape(11, 'octahedron', a => [pos(a[0]), pos(a[0]), pos(a[0])],
  `float s = max(a.x, 0.0); p = abs(p); float m = p.x + p.y + p.z - s; vec3 q;
  if (3.0 * p.x < m) q = p; else if (3.0 * p.y < m) q = p.yzx; else if (3.0 * p.z < m) q = p.zxy; else return m * 0.57735027;
  float k = clamp(0.5 * (q.z - q.y + s), 0.0, s); return length(vec3(q.x, q.y - s + k, q.z - k));`,
  (x, y, z, a) => {
    const s = pos(a[0]), px = abs(x), py = abs(y), pz = abs(z), m = px + py + pz - s;
    let qx: number, qy: number, qz: number;
    if (3 * px < m) { qx = px; qy = py; qz = pz; } else if (3 * py < m) { qx = py; qy = pz; qz = px; } else if (3 * pz < m) { qx = pz; qy = px; qz = py; } else return m * 0.57735027;
    const k = clamp(0.5 * (qz - qy + s), 0, s);
    return len3(qx, qy - s + k, qz - k);
  });

// Chain link standing in xy. a.x half length of the straight part, a.y radius of the bow, a.z radius of the wire
const link = shape(12, 'link', a => [pos(a[1]) + pos(a[2]), pos(a[0]) + pos(a[1]) + pos(a[2]), pos(a[2])],
  `vec2 q = vec2(length(vec2(p.x, max(abs(p.y) - max(a.x, 0.0), 0.0))) - max(a.y, 0.0), p.z); return length(q) - max(a.z, 0.0);`,
  (x, y, z, a) => len2(len2(x, max(abs(y) - pos(a[0]), 0)) - pos(a[1]), z) - pos(a[2]));

// Only the edges of a box. a.xyz half sides, a.w thickness of the bars
const frame = shape(13, 'frame', a => [pos(a[0]), pos(a[1]), pos(a[2])],
  `vec3 h = max(a.xyz, 0.0); float e = 0.5 * clamp(a.w, 0.0, min(h.x, min(h.y, h.z))); p = abs(p) - h; vec3 q = abs(p + e) - e;
  return min(sdfBox3(vec3(p.x, q.y, q.z)), min(sdfBox3(vec3(q.x, p.y, q.z)), sdfBox3(vec3(q.x, q.y, p.z))));`,
  (x, y, z, a) => {
    const hx = pos(a[0]), hy = pos(a[1]), hz = pos(a[2]), e = 0.5 * clamp(a[3], 0, min(hx, hy, hz));
    const px = abs(x) - hx, py = abs(y) - hy, pz = abs(z) - hz, qx = abs(px + e) - e, qy = abs(py + e) - e, qz = abs(pz + e) - e;
    return min(box3(px, qy, qz), box3(qx, py, qz), box3(qx, qy, pz));
  });

// Bound. a.x radius (ball) or half side (cube), a.y length of one wave, a.z about half the thickness of the wall, a.w 0 ball, 1 cube.
// Its gradient is at most sqrt(3) waves (found numerically), about 1.5 on the surface.
const gyroid = shape(14, 'gyroid', a => [pos(a[0]), pos(a[0]), pos(a[0])],
  `float R = max(a.x, 0.0), k = SDF_TAU / max(a.y, 1e-4);
  float g = dot(sin(k * p), cos(k * p.yzx)), d = (abs(g) / k - 1.5 * max(a.z, 0.0)) / 1.7320508;
  return max(d, a.w > 0.5 ? sdfBox3(abs(p) - R) : length(p) - R);`,
  (x, y, z, a) => {
    const R = pos(a[0]), k = 2 * PI / max(a[1], 1e-4);
    const g = sin(k * x) * cos(k * y) + sin(k * y) * cos(k * z) + sin(k * z) * cos(k * x), d = (abs(g) / k - 1.5 * pos(a[2])) / 1.7320508;
    return max(d, a[3] > 0.5 ? box3(abs(x) - R, abs(y) - R, abs(z) - R) : len3(x, y, z) - R);
  });

// Bound. A ring whose flat cross section turns. a.x radius of the ring, a.y half width, a.z half thickness, a.w number of half turns (1 = Moebius).
// Turning stretches the distance, most near the axis: there the answer is that of the plain tube around it, elsewhere the turned box divided by L.
const twisted = (a: V4): { R: number; w: number; t: number; n: number; m: number; L: number } => {
  const R = max(a[0], 1e-4), n = near(a[3]);
  let w = pos(a[1]), t = pos(a[2]), m = len2(w, t);
  if (m > 0.8 * R) { const f = 0.8 * R / m; w *= f; t *= f; m = 0.8 * R; }
  const Q = min(2 * m, 0.5 * (R + m)), s = 0.5 * n * Q / max(R - Q, 1e-6);
  return { R, w, t, n, m, L: max(m > 0 ? Q / max(Q - m, 1e-6) : 2, sqrt(1 + s * s)) };
};
const moebius = shape(15, 'moebius', a => { const { R, m } = twisted(a); return [R + m, m, R + m]; },
  `float R = max(a.x, 1e-4), n = sdfNear(a.w); vec2 h = max(a.yz, 0.0); float m = length(h);
  if (m > 0.8 * R) { h *= 0.8 * R / m; m = 0.8 * R; }
  float Q = min(2.0 * m, 0.5 * (R + m)), s = 0.5 * n * Q / max(R - Q, 1e-6), L = max(m > 0.0 ? Q / max(Q - m, 1e-6) : 2.0, sqrt(1.0 + s * s));
  vec2 q = vec2(length(p.xz) - R, p.y); float t = 0.5 * n * sdfAtan(p.z, p.x), c = cos(t), sn = sin(t);
  return max(length(q) - m, sdfBox2(abs(vec2(c * q.x + sn * q.y, c * q.y - sn * q.x)) - h) / L);`,
  (x, y, z, a) => {
    const { R, w, t, n, m, L } = twisted(a), qx = len2(x, z) - R, th = 0.5 * n * angle(z, x), c = cos(th), s = sin(th);
    return max(len2(qx, y) - m, box2(abs(c * qx + s * y) - w, abs(c * y - s * qx) - t) / L);
  });

// Regular, a.x half side of the cube that holds its four corners. Own derivation: the nearest face is the one with the largest plane distance.
const tetrahedron = shape(16, 'tetrahedron', a => [pos(a[0]), pos(a[0]), pos(a[0])],
  `float s = max(a.x, 0.0); vec4 e = vec4(dot(p, vec3(1.0)), dot(p, vec3(1.0, -1.0, -1.0)), dot(p, vec3(-1.0, 1.0, -1.0)), dot(p, vec3(-1.0, -1.0, 1.0)));
  float m = min(e.x, min(e.y, min(e.z, e.w)));
  vec3 q = m == e.x ? p : m == e.y ? p * vec3(1.0, -1.0, -1.0) : m == e.z ? p * vec3(-1.0, 1.0, -1.0) : p * vec3(-1.0, -1.0, 1.0);
  float h = -(m + s) * 0.57735027; if (h <= 0.0) return h;
  float tri = sdfPolygon(vec2((q.x - q.y) * 0.70710678, -(q.x + q.y - 2.0 * q.z) * 0.40824829), s * 1.6329932, 3.0);
  return length(vec2(h, max(tri, 0.0)));`,
  (x, y, z, a) => {
    const s = pos(a[0]), e0 = x + y + z, e1 = x - y - z, e2 = -x + y - z, e3 = -x - y + z, m = min(e0, e1, e2, e3);
    const qx = m === e0 || m === e1 ? x : -x, qy = m === e0 || m === e2 ? y : -y, qz = m === e0 || m === e3 ? z : -z, h = -(m + s) * 0.57735027;
    if (h <= 0) return h;
    return len2(h, max(polygon((qx - qy) * 0.70710678, -(qx + qy - 2 * qz) * 0.40824829, s * 1.6329932, 3), 0));
  });

// A lens turned around y. a.x half length, a.y half width (not more than the length)
const vesica = shape(17, 'vesica', a => { const h = max(a[0], 1e-5), w = clamp(a[1], 1e-5, h); return [w, h, w]; },
  `float h = max(a.x, 1e-5), w = clamp(a.y, 1e-5, h), c = (h - w) * (h + w) / (2.0 * w); vec2 q = vec2(length(p.xz), abs(p.y));
  return q.y * c > h * (q.x + c) ? length(q - vec2(0.0, h)) : length(q + vec2(c, 0.0)) - c - w;`,
  (x, y, z, a) => { const h = max(a[0], 1e-5), w = clamp(a[1], 1e-5, h), c = (h - w) * (h + w) / (2 * w), qx = len2(x, z), qy = abs(y); return qy * c > h * (qx + c) ? len2(qx, qy - h) : len2(qx + c, qy) - c - w; });

// A piece of a ball, open upwards like a scoop. a.x half angle in radians (0 to pi), a.y radius
const solidAngle = shape(18, 'solidAngle', a => [pos(a[1]), pos(a[1]), pos(a[1])],
  `float t = clamp(a.x, 0.0, SDF_PI), r = max(a.y, 0.0); vec2 c = vec2(max(sin(t), 0.0), cos(t)), q = vec2(length(p.xz), p.y);
  float l = length(q) - r, m = length(q - c * clamp(dot(q, c), 0.0, r));
  // A tie counts as inside: with the whole ball the axis above would else be a surface.
  return max(l, c.y * q.x > c.x * q.y ? m : -m);`,
  (x, y, z, a) => {
    const t = clamp(a[0], 0, PI), r = pos(a[1]), cx = max(sin(t), 0), cy = cos(t), qx = len2(x, z), l = len2(qx, y) - r, k = clamp(qx * cx + y * cy, 0, r);
    const m = len2(qx - cx * k, y - cy * k);
    return max(l, cy * qx > cx * y ? m : -m);
  });

// The sine of pi on the card is a little below 0, which would turn the whole ring inside out on its axis: hence max(sin, 0), here and above.
// A part of a ring in xy, around +y. a.x half angle (0 to pi), a.y radius of the ring, a.z radius of the tube
const arc = shape(19, 'arc', a => [pos(a[1]) + pos(a[2]), pos(a[1]) + pos(a[2]), pos(a[2])],
  `float t = clamp(a.x, 0.0, SDF_PI), R = max(a.y, 0.0); vec2 c = vec2(max(sin(t), 0.0), cos(t)); p.x = abs(p.x);
  float k = c.y * p.x > c.x * p.y ? dot(p.xy, c) : length(p.xy);
  return sqrt(max(dot(p, p) + R * R - 2.0 * R * k, 0.0)) - max(a.z, 0.0);`,
  (x, y, z, a) => {
    const t = clamp(a[0], 0, PI), R = pos(a[1]), cx = max(sin(t), 0), cy = cos(t), px = abs(x), k = cy * px > cx * y ? px * cx + y * cy : len2(px, y);
    return sqrt(max(px * px + y * y + z * z + R * R - 2 * R * k, 0)) - pos(a[2]);
  });

// Bound. A spring around y. a.x radius of the coil, a.y radius of the wire (at most 0.8 of the coil), a.z height of one turn, a.w half height.
// Across the wire the answer is right at the coil radius only; near the axis the turns are steep, so it is divided by L, and far from the coil the plain tube answers.
const coil = (a: V4): { R: number; r: number; P: number; h: number; c: number; Q: number; L: number } => {
  const R = max(a[0], 1e-4), r = clamp(a[1], 0, 0.8 * R), P = max(a[2], 1e-4), slope = P / (2 * PI * R), c = 1 / sqrt(1 + slope * slope);
  const Q = 0.5 * (R + r), s = P / (2 * PI * (R - Q));
  return { R, r, P, h: pos(a[3]), c, Q, L: max(1 + 0.5 * P * c / (Q - r), c * sqrt(1 + s * s)) };
};
const helix = shape(20, 'helix', a => { const { R, r, h } = coil(a); return [R + r, h, R + r]; },
  `float R = max(a.x, 1e-4), r = clamp(a.y, 0.0, 0.8 * R), P = max(a.z, 1e-4), slope = P / (SDF_TAU * R), c = 1.0 / sqrt(1.0 + slope * slope);
  float Q = 0.5 * (R + r), s = P / (SDF_TAU * (R - Q)), L = max(1.0 + 0.5 * P * c / (Q - r), c * sqrt(1.0 + s * s));
  float rr = length(p.xz) - R, y = p.y - P * sdfAtan(p.z, p.x) / SDF_TAU; y -= P * sdfNear(y / P);
  return max(max(abs(rr) - r, (length(vec2(rr, c * y)) - r) / L), abs(p.y) - max(a.w, 0.0));`,
  (x, y, z, a) => {
    const { R, r, P, h, c, L } = coil(a), rr = len2(x, z) - R;
    let dy = y - P * angle(z, x) / (2 * PI);
    dy -= P * near(dy / P);
    return max(abs(rr) - r, (len2(rr, c * dy) - r) / L, abs(y) - h);
  });

export const SHAPE_LIST: readonly ShapeFormula[] = [sphere, box, cylinder, capsule, cone, torus, plane, ellipsoid, prism, pyramid, octahedron, link, frame, gyroid, moebius, tetrahedron, vesica, solidAngle, arc, helix];
