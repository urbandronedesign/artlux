// Pictures out of nothing. Each is one function `vec4 pixel(vec2 uv)`: a colour as on the screen, and how much it covers.
// `middle(uv)`: 0, 0 in the middle, 1 is the height, so circles stay round. All Scale and Count are "in the height of the picture".
import { num, split, turning } from './pass.ts';
import type { Fx } from './fx.ts';

const clock = (v: unknown): number => num(v as number, { value: 0 });
/** Waves of the water: direction, length and speed, each its own, so that they never meet again in the same way. */
const WAVES = Array.from({ length: 12 }, (_, i) => { const a = i * 2.399963 + 0.5, k = 2.2 * 1.22 ** (i * 0.62), h = 1.05 / (k * k) * (0.75 + 0.5 * ((i * 0.618034) % 1)); return { x: Math.cos(a) * k, y: Math.sin(a) * k, h, speed: 0.62 * Math.sqrt(k) * (i % 2 ? 1 : 1.13) }; });

export const SOURCES: Fx[] = [
  { use: 'noise-fx', extra: 'uniform int Cell[8]; uniform float Part[8];',
    more: i => { const t = clock(i.Time), s = Array.from({ length: 8 }, (_, o) => split(t * 0.16 * 1.45 ** o + o * 17.31)); return { Cell: s.map(x => x[0]), Part: s.map(x => x[1]) }; },
    // Large soft folds first, then finer and finer parts; the last part comes in little by little, so Detail can move.
    glsl: `
float layer(vec2 p, int i) { vec2 c = floor(p); return ixNoise(ivec3(ivec2(c) + i * 131, Cell[i]), vec3(p - c, Part[i])); }
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv) * Scale; float sum = 0.0, all = 0.0, a = 1.0;
  p += 0.55 * vec2(layer(p * 0.5 + 31.0, 0), layer(p * 0.5 - 47.0, 1));
  for (int i = 0; i < 8; i++) { float w = a * clamp(Detail - float(i), 0.0, 1.0); if (w <= 0.0) break; sum += w * layer(p, i); all += w * w; p = ixTurn * p * 2.03; a *= 0.52; }
  return vec4(mix(Colour_A, Colour_B, smoothstep(-0.8, 0.8, sum / sqrt(all))), 1.0);
}` },
  { use: 'cells-fx', extra: 'uniform uint Turns; uniform float Part;',
    more: i => { const [a, b] = split(clock(i.Time) * 0.11); return { Turns: a >>> 0, Part: b }; },
    // Each cell goes its own round. Rounds are counted in whole numbers: no steps after days.
    glsl: `
vec2 place(ivec2 c) { uvec3 h = ixHash(uvec3(ivec3(c, 0))); vec3 r = vec3(h >> 8u) / 16777216.0; uvec2 k = 500u + (h.xy >> 7u) % 700u; vec2 turn = vec2((Turns * k) & 1023u) / 1024.0 + Part * vec2(k) / 1024.0 + r.xy; return 0.5 + 0.39 * sin(6.28318531 * turn); }
IX_CELLS(field, (vec2 p), place(c))
vec4 pixel(vec2 uv) {
  vec3 c = field(middle(uv) * Scale); float soft = Scale / resolution.y, gap = Edge * 0.5;
  float inside = Edge > 0.0 ? smoothstep(gap - soft, gap + soft, c.y) : 1.0, rim = smoothstep(gap, gap + 0.35, c.y);
  float light = (0.62 + 0.38 * c.z) * mix(0.72, 1.0, rim);
  return vec4(mix(Colour_A, Colour_B, inside * light), 1.0);
}` },
  { use: 'gradient-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv); float a = radians(Angle), x, wide = resolution.x / resolution.y;
  if (Kind == 0) { vec2 way = vec2(cos(a), -sin(a)); x = dot(p, way) / (abs(way.x) * wide + abs(way.y)) + 0.5; }
  else if (Kind == 1) x = length(p) / (0.5 * min(wide, 1.0));
  else { x = fract(atan(p.x, p.y) / 6.28318531 - Angle / 360.0); float w = 0.16 / (resolution.y * max(length(p), 1e-4)); x = x > 1.0 - w ? (1.0 - x) / w : x; }
  return vec4(mix(From, To, clamp(x, 0.0, 1.0)), 1.0);
}` },
  { use: 'checkerboard-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv) * Count + Count * 0.5; float w = max(Count / resolution.y, 1e-6);
  vec2 i = 2.0 * (abs(fract((p - 0.5 * w) * 0.5) - 0.5) - abs(fract((p + 0.5 * w) * 0.5) - 0.5)) / w; // how much of the pixel lies on each side
  return vec4(mix(Colour_A, Colour_B, 0.5 - 0.5 * i.x * i.y), 1.0);
}` },
  { use: 'stripes-fx', extra: 'uniform float Run;', more: i => ({ Run: split(num(i.Phase, { value: 0 }))[1] }), glsl: `
vec4 pixel(vec2 uv) {
  float a = radians(Angle), x = dot(middle(uv), vec2(cos(a), -sin(a))) * Count - Run, w = max(Soft * 0.5, Count / resolution.y);
  return vec4(mix(Colour_A, Colour_B, smoothstep(0.5 - w, 0.5 + w, abs(fract(x) - 0.5) * 2.0)), 1.0);
}` },
  { use: 'plasma-fx', extra: 'uniform float Go[10];',
    more: i => { const t = clock(i.Time); return { Go: [0.31, -0.23, 0.41, 0.37, -0.29, 0.53, 0.47, -0.61, 0.19, 0.27].map((s, k) => turning(t * s + k * 1.7)) }; },
    glsl: `
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv) * Scale * 1.6;
  p += 0.90 * sin(p.yx * 1.1 + vec2(Go[0], Go[1]));
  p += 0.55 * sin(p.yx * 1.9 + vec2(Go[2], Go[3]));
  p += 0.32 * sin(p.yx * 3.1 + vec2(Go[4], Go[5]));
  p += 0.18 * sin(p.yx * 5.3 + vec2(Go[6], Go[7]));
  float a = 0.5 + 0.5 * sin(p.x * 1.2 + Go[8]), b = 0.5 + 0.5 * sin(p.y * 1.1 - p.x * 0.5 + Go[9]);
  vec3 c = mix(mix(Colour_A, Colour_B, smoothstep(0.05, 0.95, a)), Colour_C, smoothstep(0.35, 1.0, b) * (0.35 + 0.65 * a));
  return vec4(c * (0.82 + 0.18 * sin(p.x + p.y)), 1.0);
}` },
  { use: 'water-fx', extra: `uniform vec4 Wave[${WAVES.length}];`,
    more: i => { const t = clock(i.Time); return { Wave: WAVES.flatMap((w, k) => [w.x, w.y, w.h, turning(t * w.speed * 2.2 + k * 2.1)]) }; },
    // The surface bends the light like a lens; where many rays meet, it is bright: 1 / how much a small square on the ground grows.
    glsl: `
float light(vec2 p, float deep, out vec2 slope) {
  float xx = 0.0, yy = 0.0, xy = 0.0; slope = vec2(0.0);
  for (int i = 0; i < ${WAVES.length}; i++) { vec4 w = Wave[i]; float a = dot(p, w.xy) + w.w, s = sin(a) * w.z; slope += w.xy * cos(a) * w.z; xx -= w.x * w.x * s; yy -= w.y * w.y * s; xy -= w.x * w.y * s; }
  float grow = (1.0 + deep * xx) * (1.0 + deep * yy) - deep * deep * xy * xy;
  return 1.0 / (abs(grow) + 0.09);
}
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv) * Scale * 1.7, s, q;
  p += 0.35 * sin(p.yx * 0.9 + Wave[0].w);
  float near = light(p, 0.34, s), far = light(ixTurn * p * 0.62 + 7.0, 0.42, q);
  float l = (0.55 * pow(near * 0.42, 1.5) + 0.35 * pow(far * 0.42, 1.4)) * Bright;
  vec3 c = Colour * (0.62 + 0.30 * clamp(0.5 + 0.35 * (s.x + q.y), 0.0, 1.0)) + (0.35 * Colour + vec3(0.42, 0.55, 0.55)) * l * 0.42;
  return vec4(c, 1.0);
}` },
];
