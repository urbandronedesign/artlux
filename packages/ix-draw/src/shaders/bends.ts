// What moves the places of a picture. Each is one function: which place of the picture is seen at `p` (0, 0 in the middle, 1 is the height, y up).
// The same functions stand in core/bends.ts for fingers; test/texture-fx.cjs compares the two.
import type { Fx } from './fx.ts';

/** `mirror`: beyond the picture its mirror goes on. `empty`: nothing is there. Where the picture gets smaller, up to 6 x 6 places for one pixel, or fine things would flicker. */
const bend = (use: string, way: string, beyond: 'mirror' | 'empty' | 'round'): Fx => ({ use, glsl: `
${way}
vec4 there(vec2 p, float px) {
  vec2 wide = vec2(resolution.x / resolution.y, 1.0), q = p / wide + 0.5;
  ${beyond === 'mirror' ? 'return textureLod(Picture, 1.0 - abs(mod(q, 2.0) - 1.0), 0.0);' : `vec2 e = clamp(0.5 + (0.5 - abs(q - 0.5)) * wide / px, 0.0, 1.0); return textureLod(Picture, clamp(q, 0.0, 1.0), 0.0) * ${beyond === 'round' ? '(Kind == 0 ? e.y : e.x * e.y)' : 'e.x * e.y'};`}
}
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv), c = way(p); float px = 1.0 / resolution.y; vec2 a = way(p + vec2(px, 0.0)) - c, b = way(p + vec2(0.0, px)) - c;
  ${beyond === 'round' ? 'float wide = resolution.x / resolution.y; a.x -= wide * floor(a.x / wide + 0.5); b.x -= wide * floor(b.x / wide + 0.5);' : ''}
  float grow = max(length(a), length(b)) / px; int n = clamp(int(ceil(grow - 0.3)), 1, 6); vec4 sum = vec4(0.0);
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) sum += there(way(p + ((vec2(x, y) + 0.5) / float(n) - 0.5) * px), max(grow, 0.5) * px);
  return ixSeen(sum / float(n * n));
}` });
const HERE = 'vec2 here() { return vec2(At.x, -At.y) / 1000.0; }\n';

export const BENDS: Fx[] = [
  bend('mirror-fx', `${HERE}vec2 way(vec2 p) { float a = radians(Angle); vec2 d = vec2(cos(a), -sin(a)), q = p - here(); q -= 2.0 * max(dot(q, d), 0.0) * d; vec2 o = vec2(-d.y, d.x); if (Both_Ways) q -= 2.0 * min(dot(q, o), 0.0) * o; return q + here(); }`, 'mirror'),
  bend('twirl-fx', `${HERE}vec2 way(vec2 p) { vec2 q = p - here(); float f = max(1.0 - length(q) / (Radius / 1000.0), 0.0), a = Turn * 6.28318531 * f * f * (3.0 - 2.0 * f), s = sin(a), c = cos(a); return vec2(c * q.x - s * q.y, s * q.x + c * q.y) + here(); }`, 'mirror'),
  bend('ripple-fx', `${HERE}vec2 way(vec2 p) { vec2 q = p - here(); float r = length(q), l = Length / 1000.0; return p + q / max(r, 1e-6) * Height / 1000.0 * sin(6.28318531 * (r / l - fract(Phase))) * smoothstep(0.0, 0.5 * l, r); }`, 'mirror'),
  bend('bulge-fx', `${HERE}vec2 way(vec2 p) { vec2 q = p - here(); float t = min(length(q) / (Radius / 1000.0), 1.0), k = 1.0 - t * t; return q * (1.0 - min(Amount, 0.95) * k * k) + here(); }`, 'mirror'),
  // The first step of the lens model of Brown (1966): the further from the middle, the more it is moved. r is 1 in the corner.
  bend('lens-fx', `vec2 way(vec2 p) { float k = Amount * (Amount < 0.0 ? 0.3 : 0.9), wide = resolution.x / resolution.y; return p * (1.0 + k * dot(p, p) / (0.25 * (wide * wide + 1.0))) / (Fill == (k > 0.0) ? 1.0 + k : 1.0); }`, 'empty'),
  bend('polar-fx', `vec2 way(vec2 p) {
  float wide = resolution.x / resolution.y, far = Radius / 1000.0;
  if (Kind == 0) return vec2((fract(atan(p.x, p.y) / 6.28318531 + 0.5 - fract(Turn)) - 0.5) * wide, length(p) / far - 0.5);
  float a = (p.x / wide + Turn) * 6.28318531; return vec2(sin(a), cos(a)) * (p.y + 0.5) * far;
}`, 'round'),
  { use: 'tiles-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec2 many = max(floor(vec2(Columns, Rows) + 0.5), 1.0), wide = vec2(resolution.x / resolution.y, 1.0), size = wide / many, k = many.y < many.x ? vec2(many.y / many.x, 1.0) : vec2(1.0, many.x / many.y); vec4 sum = vec4(0.0);
  // Each tile is full: what is too much of the picture on one side is cut.
  vec2 grow = many * k; int n = clamp(int(ceil(max(grow.x, grow.y) - 0.01)), 1, 8);
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
    vec2 q = uv + ((vec2(x, y) + 0.5) / float(n) - 0.5) / resolution, t = vec2(q.x, 1.0 - q.y) * many; t.x += Shift * mod(floor(t.y), 2.0);
    vec2 i = floor(t), f = t - i, d = (0.5 - abs(f - 0.5)) * size; if (Mirror) f = mix(f, 1.0 - f, mod(i, 2.0));
    sum += textureLod(Picture, vec2(f.x - 0.5, 0.5 - f.y) * k + 0.5, 0.0) * (Gap > 0.0 ? step(Gap / 2000.0, min(d.x, d.y)) : 1.0);
  }
  return ixSeen(sum / float(n * n));
}` },
];
