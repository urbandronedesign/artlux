// More of what changes a picture, in one drawing each: colour, look, edges, and the change from one picture to another.
// Written from the known mathematics, no code of others. Counts are "in the height of the picture" and lengths are units (1000 = the height), so a look is the same at every size.
// What reads several places adds them premultiplied (`texture`), so nothing dark comes in from transparent parts.
import type { Fx } from './fx.ts';
import { num, split } from './pass.ts';

/** `mean`: the colour of a whole square of a grid, 4 x 4 places. Premultiplied. */
const GRID = `
vec4 ixTake(vec2 p) { return textureLod(Picture, clamp(p / vec2(resolution.x / resolution.y, 1.0) + 0.5, 0.0, 1.0), 0.0); }
vec4 mean(vec2 cell, vec2 low, float n) { vec4 s = vec4(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += ixTake((cell + (vec2(x, y) + 0.5) / 4.0 - low) / n); return s / 16.0; }
`;
/** Steps per second of what jumps: grain and faults. */
const JUMPS = 12;
const jump = (i: Record<string, unknown>) => ({ Cell: split(num(i.Time as number, { value: 0 }) * JUMPS)[0] });

// ── ASCII ── signs of 5 x 7 points, drawn here, from nearly nothing to nearly full.
const SIGNS = [
  '..... ..... ..... ..... ..... ..... .....', '..... ..... ..... ..... ..... .##.. .##..', '..... .##.. .##.. ..... .##.. .##.. .....', '..... ..... ..... ##### ..... ..... .....',
  '..... ..#.. ..#.. ##### ..#.. ..#.. .....', '..... ..... .###. #.... #.... .###. .....', '..... #...# .#.#. ..#.. .#.#. #...# .....', '.###. #...# ...#. ..#.. .#... ##### .....',
  '#...# #...# #...# ##### #...# #...# .....', '.#.#. ##### .#.#. .#.#. ##### .#.#. .....', '####. #...# ####. #...# #...# ####. .....', '#...# ##.## #.#.# #.#.# #...# #...# .....',
  '.###. #...# #.### #.#.# #.### #.... .###.', '####. ##.## ##### ##### ##.## ####. .....'];
const lit = (s: string) => [...s].filter(c => c === '#').length;
/** The upper 4 rows and the lower 3, one bit for a point. */
const BITS = [...SIGNS].sort((a, b) => lit(a) - lit(b)).map(s => { const r = s.split(' ').map(l => [...l].reduce((n, c, i) => n | (c === '#' ? 1 << i : 0), 0)); return [r[0]! | r[1]! << 5 | r[2]! << 10 | r[3]! << 15, r[4]! | r[5]! << 5 | r[6]! << 10]; });

export const LOOKS: Fx[] = [
  { use: 'levels-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv); float d = White - Black; d = abs(d) < 1e-3 ? 1e-3 : d;
  return vec4(mix(vec3(Darkest), vec3(Brightest), pow(clamp((c.rgb - Black) / d, 0.0, 1.0), vec3(1.0 / Middle))), c.a);
}` },
  { use: 'invert-fx', glsl: 'vec4 pixel(vec2 uv) { vec4 c = at(Picture, uv); return vec4(mix(c.rgb, 1.0 - c.rgb, Amount), c.a); }' },
  { use: 'posterize-fx', glsl: `
// A step with a clean edge; in a very steep place never softer than a third of a step.
vec3 steps(vec3 x, float n) { x = clamp(x, 0.0, 1.0) * n; vec3 w = clamp(0.6 * fwidth(x), 1e-3, 0.3), i = floor(x); return (i + smoothstep(0.5 - w, 0.5 + w, x - i)) / n; }
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv); float n = max(floor(Steps + 0.5), 2.0) - 1.0; vec3 each = steps(c.rgb, n), l = ixToLab(c.rgb), one = ixFromLab(vec3(steps(l.xxx, n).x, l.yz));
  return vec4(Kind == 0 ? each : one, c.a);
}` },
  { use: 'sharpen-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv), s = texture(Picture, uv) * 0.16; vec2 d = vec2(resolution.y / resolution.x, 1.0) * max(Radius / 1000.0, 0.6 / resolution.y);
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.78539816; vec2 o = vec2(cos(a), sin(a)); s += texture(Picture, uv + o * d) * 0.075 + texture(Picture, uv + vec2(o.x * 0.924 - o.y * 0.383, o.x * 0.383 + o.y * 0.924) * d * 1.8) * 0.03; }
  return vec4(c.rgb + (c.rgb - ixSeen(s).rgb) * Strength * step(1e-3, s.a), c.a);
}` },
  { use: 'emboss-fx', glsl: `
float high(vec2 p) { return ixGrey(texture(Picture, p).rgb); }
vec4 pixel(vec2 uv) {
  float a = radians(Angle); vec2 d = vec2(cos(a), -sin(a)) * vec2(resolution.y / resolution.x, 1.0) * max(Width / 2000.0, 0.5 / resolution.y); vec4 c = at(Picture, uv);
  float rise = (high(uv + d) - high(uv - d)) + 0.5 * (high(uv + d * 0.5) - high(uv - d * 0.5));
  return vec4(mix(c.rgb, vec3(clamp(0.5 + 0.5 * rise * Strength, 0.0, 1.0)), Amount), c.a);
}` },
  { use: 'hexagonize-fx', extra: GRID, glsl: `
vec4 hexagon(vec2 c, float n) { vec4 s = ixTake(c / n); for (int i = 0; i < 6; i++) { float a = float(i) * 1.04719755; vec2 o = vec2(cos(a), sin(a)); s += ixTake((c + o * 0.2) / n) + ixTake((c + vec2(-o.y, o.x) * 0.4) / n); } return s / 13.0; }
vec4 pixel(vec2 uv) {
  // Two grids of rows, one between the other: the nearest middle of both is the middle of a hexagon.
  float n = max(floor(Count + 0.5), 1.0); const vec2 g = vec2(1.0, 1.7320508); vec2 p = middle(uv) * n;
  vec2 a = floor(p / g + 0.5) * g, b = (floor(p / g) + 0.5) * g; vec2 l[4]; l[0] = a; l[1] = b; l[2] = a + vec2(p.x > a.x ? 1.0 : -1.0, 0.0); l[3] = b + vec2(p.x > b.x ? 1.0 : -1.0, 0.0);
  vec2 one = l[0], two = l[1]; float d1 = 1e9, d2 = 1e9;
  for (int i = 0; i < 4; i++) { vec2 o = p - l[i]; float d = dot(o, o); if (d < d1) { d2 = d1; two = one; d1 = d; one = l[i]; } else if (d < d2) { d2 = d; two = l[i]; } }
  float px = n / resolution.y, border = (d2 - d1) / (2.0 * max(length(two - one), 1e-3)); // how far to the neighbour
  vec4 c = hexagon(one, n);
  if (Gap <= 0.0 && border < 0.5 * px) c = mix(c, hexagon(two, n), 0.5 - border / px);
  float in_ = Gap <= 0.0 ? 1.0 : clamp(0.5 + (border - Gap * 0.5) / px, 0.0, 1.0); c = ixSeen(c);
  return vec4(mix(Colour, c.rgb, in_), c.a);
}` },
  { use: 'led-panel-fx', extra: GRID, glsl: `
vec4 pixel(vec2 uv) {
  float n = max(floor(Count + 0.5), 1.0), px = n / resolution.y, r = 0.5 * Size; vec2 low = vec2(0.0, 0.5 * n), g = middle(uv) * n + low, cell = floor(g), f = abs(g - cell - 0.5);
  vec4 c = ixSeen(mean(cell, low, n)); float far = Shape == 0 ? length(f) : max(f.x, f.y), on = clamp(0.5 - (far - r) / px, 0.0, 1.0);
  // Lamps smaller than a few pixels become what they cover: no moving pattern.
  on = mix(on, Shape == 0 ? 3.14159265 * r * r : Size * Size, smoothstep(0.4, 0.8, px)) * step(1e-4, Size);
  // Half of the wall is dark, so the lamps are brighter than the picture.
  vec3 lamp = (1.0 - pow(max(1.0 - c.rgb, 0.0), vec3(1.6))) * (1.0 - 0.3 * smoothstep(0.3 * r, r, far)), wall = Colour + c.rgb * 0.16 * exp(-7.0 * max(far - r, 0.0));
  return vec4(mix(wall, lamp, on), c.a);
}` },
  { use: 'halftone-fx', extra: GRID, glsl: `
// How much of a square is ink when it should cover \`much\`: round dots that grow together, and white holes above one half.
float ink(vec2 p, float much, float px) {
  float s = 0.5 + 0.25 * (cos(6.28318531 * p.x) + cos(6.28318531 * p.y)), m = min(much, 1.0 - much), t = m * (1.5708 - 1.1416 * m); t = much < 0.5 ? 1.0 - t : t;
  float w = max(3.0 * px * sqrt(max(s * (1.0 - s), 0.02)), 1e-4), hard = much <= 0.002 ? 0.0 : much >= 0.998 ? 1.0 : clamp(0.5 + (s - t) / w, 0.0, 1.0);
  return mix(hard, much, smoothstep(0.35, 0.6, px));
}
vec4 dot4(vec2 c, mat2 back, float n) { vec4 s = vec4(0.0); for (int i = 0; i < 4; i++) s += ixTake(back * (c + vec2((i & 1) == 0 ? -0.2 : 0.2, i < 2 ? -0.2 : 0.2)) / n); return s * 0.25; }
vec3 dark(vec4 c) { return 1.0 - pow(clamp(ixSeen(c).rgb, 0.0, 1.0), vec3(1.7)); } // ink that covers half looks brighter than half
vec4 pixel(vec2 uv) {
  vec4 was = at(Picture, uv); float px = Count / resolution.y; vec2 p = middle(uv) * Count; vec3 left = vec3(1.0);
  if (Kind == 1) { float a = radians(Angle), s = sin(a), c = cos(a); mat2 m = mat2(c, -s, s, c); vec2 q = m * p, i = floor(q) + 0.5; vec3 d = dark(dot4(i, transpose(m), Count)); left = mix(Bright, Dark, ink(q - i, clamp(ixGrey(d), 0.0, 1.0), px)); }
  // Cyan, magenta, yellow and black, each turned by its own angle, as printers do. What is dark in all three is printed black.
  else for (int k = 0; k < 4; k++) {
    float a = radians(Angle + (k == 0 ? -30.0 : k == 1 ? 30.0 : k == 2 ? 45.0 : 0.0)), s = sin(a), c = cos(a); mat2 m = mat2(c, -s, s, c); vec2 q = m * p, i = floor(q) + 0.5;
    vec3 d = dark(dot4(i, transpose(m), Count)); float black = min(d.r, min(d.g, d.b)), rest = max(1.0 - black, 1e-3);
    float much = k == 3 ? black : ((k == 0 ? d.r : k == 1 ? d.g : d.b) - black) / rest, on = ink(q - i, clamp(much, 0.0, 1.0), px);
    left *= 1.0 - on * (k == 0 ? vec3(1.0, 0.0, 0.0) : k == 1 ? vec3(0.0, 1.0, 0.0) : k == 2 ? vec3(0.0, 0.0, 1.0) : vec3(1.0));
  }
  return vec4(left, was.a);
}` },
  { use: 'dither-fx', extra: GRID, glsl: `
// The ordered pattern of Bayer (1973), 8 x 8: each place gets its turn as far from the last ones as possible.
float turn(ivec2 c) { int x = c.x & 7, y = c.y & 7, v = x ^ y; return (float(((v & 1) << 5) | ((y & 1) << 4) | ((v & 2) << 2) | ((y & 2) << 1) | ((v & 4) >> 1) | ((y & 4) >> 2)) + 0.5) / 64.0; }
vec4 pixel(vec2 uv) {
  float n = max(floor(Count + 0.5), 1.0), k = max(floor(Steps + 0.5), 2.0) - 1.0; vec2 low = vec2(0.0, 0.5 * n), cell = floor(middle(uv) * n + low); vec4 s = vec4(0.0);
  for (int i = 0; i < 4; i++) s += ixTake((cell + vec2((i & 1) == 0 ? 0.25 : 0.75, i < 2 ? 0.25 : 0.75) - low) / n);
  s = ixSeen(s * 0.25); vec3 c = clamp(Kind == 1 ? vec3(ixGrey(s.rgb)) : s.rgb, 0.0, 1.0);
  // Counted in light: from far away the eye mixes the squares to the colour that was there.
  vec3 a = min(floor(c * k), k - 1.0) / k, b = a + 1.0 / k, la = ixLight(a), much = (ixLight(c) - la) / (ixLight(b) - la), o = mix(a, b, step(vec3(turn(ivec2(cell))), much));
  return vec4(Kind == 1 ? mix(Dark, Bright, o.x) : o, s.a);
}` },
  { use: 'ascii-fx', extra: `${GRID}const uvec2 SIGNS[${BITS.length}] = uvec2[${BITS.length}](${BITS.map(b => `uvec2(${b[0]}u, ${b[1]}u)`).join(', ')});`, glsl: `
float point(uvec2 s, ivec2 p) { return p.x < 0 || p.x > 4 || p.y < 0 || p.y > 6 ? 0.0 : p.y < 4 ? float((s.x >> uint(p.y * 5 + p.x)) & 1u) : float((s.y >> uint((p.y - 4) * 5 + p.x)) & 1u); }
vec4 pixel(vec2 uv) {
  // A sign has 5 x 7 points in a place of 6 x 9.
  float n = max(floor(Count + 0.5), 1.0); const vec2 shape = vec2(1.5, 1.0); vec2 low = vec2(0.0, 0.5 * n), g = middle(uv) * shape * n + low, cell = floor(g), f = g - cell; vec4 s = vec4(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += ixTake((cell + (vec2(x, y) + 0.5) / 4.0 - low) / n / shape);
  vec4 c = ixSeen(s / 16.0); float light = clamp(ixGrey(c.rgb), 0.0, 1.0), most = max(c.r, max(c.g, c.b)); uvec2 sign_ = SIGNS[clamp(int(pow(light, 0.8) * ${BITS.length}.0), 0, ${BITS.length - 1})];
  float on = 0.0, px = 9.0 * n / resolution.y; vec2 q = vec2(f.x * 6.0 - 0.5, (1.0 - f.y) * 9.0 - 1.0);
  for (int i = 0; i < 4; i++) on += 0.25 * point(sign_, ivec2(floor(q + (vec2((i & 1) == 0 ? -0.25 : 0.25, i < 2 ? -0.25 : 0.25)) * px)));
  // The sign already says how bright it is, so its colour may be bright.
  vec3 own = c.rgb / max(most, 1e-3) * mix(0.45, 1.0, sqrt(clamp(most, 0.0, 1.0)));
  return vec4(mix(Behind, Colours ? own : Ink, on), c.a);
}` },
  { use: 'crt-fx', glsl: `
// What is left of a wave when a pixel is this part of it.
float left_(float x) { x = min(x, 1.0) * 3.14159265; return x < 1e-3 ? 1.0 : sin(x) / x; }
vec4 pixel(vec2 uv) {
  vec2 wide = vec2(resolution.x / resolution.y, 1.0), p = middle(uv), h = wide * 0.5; float k = Bend * 0.45 / dot(h, h), px = 1.0 / resolution.y;
  p *= (1.0 + k * dot(p, p)) / (1.0 + k * 0.25);
  vec2 q = p / wide + 0.5, e = clamp(0.5 + (h - abs(p)) / px, 0.0, 1.0), d = vec2(0.35 / Lines / wide.x, 0.0);
  // A beam is never sharp from left to right.
  vec4 c = ixSeen((texture(Picture, clamp(q, 0.0, 1.0)) * 2.0 + texture(Picture, clamp(q - d, 0.0, 1.0)) + texture(Picture, clamp(q + d, 0.0, 1.0))) * 0.25);
  float line = 1.0 - Strength * 0.5 * (1.0 + cos(6.28318531 * p.y * Lines) * left_(Lines * px)); float many = Lines * 1.2;
  vec3 dots = 1.0 + Dots * 0.7 * cos(6.28318531 * (p.x * many - vec3(0.0, 1.0, 2.0) / 3.0)) * left_(many * px);
  // In light, and as much brighter as the dark lines take away. What is too bright bends off softly.
  vec3 l = ixLight(c.rgb) * line * dots * (1.0 + Strength); c.rgb = ixShow(mix(l, 1.0 - 0.3 * exp((0.7 - l) / 0.3), step(0.7, l)));
  return vec4(c.rgb * (1.0 - 0.9 * Bend * dot(p, p)), c.a * (Bend > 0.0 ? e.x * e.y : 1.0));
}` },
  { use: 'grain-fx', extra: 'uniform int Cell;', more: jump, glsl: `
float dust(vec2 p, int i) { vec2 c = floor(p); return ixNoise2(ivec3(ivec2(c) + i * 911, Cell), p - c); }
float grain(vec2 p, int i) { return 1.9 * dust(p, i) + 1.3 * dust(ixTurn * p * 1.9, i + 1); }
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv); vec2 p = middle(uv) * 1000.0 / Size + 0.37; float l = clamp(ixGrey(c.rgb), 0.0, 1.0); vec3 n = vec3(grain(p, 0));
  if (Coloured > 0.0) n = mix(n, 1.3 * vec3(n.x, grain(p, 2), grain(p, 4)), Coloured);
  return vec4(max(c.rgb + n * Amount * 0.55 * (0.35 + 2.6 * l * (1.0 - l)), 0.0), c.a); // film shows it most in the grey parts
}` },
  { use: 'vignette-fx', glsl: `
vec4 pixel(vec2 uv) { vec4 c = at(Picture, uv); float far = length((uv - 0.5) * 2.0) / 1.41421356; return vec4(mix(c.rgb, Colour, Amount * smoothstep(From, max(1.05, From + 0.05), far)), c.a); }` },
  { use: 'glitch-fx', extra: 'uniform int Cell;', more: jump, glsl: `
vec4 get(vec2 p) { return texture(Picture, 1.0 - abs(mod(p, 2.0) - 1.0)); }
vec4 pixel(vec2 uv) {
  float n = max(floor(Count + 0.5), 1.0), y = (1.0 - uv.y) * n, tilt = 0.0; vec2 p = middle(uv);
  // Wide strips and thin ones, each with its own chance, and some squares that show another place.
  for (int i = 0; i < 2; i++) { vec3 r = ixRandom(ivec3(int(floor(i == 0 ? y / 5.0 : y)), Cell, 11 + i)); tilt += step(1.0 - Strength * (i == 0 ? 0.5 : 0.35), r.x) * (r.y - 0.5) * (i == 0 ? 0.22 : 0.4) * Strength; }
  ivec2 cell = ivec2(floor(vec2(p.x * n * 0.35 + 50.0, y * 0.5))); vec3 b = ixRandom(ivec3(cell, Cell + 7000)); float broken = step(1.0 - 0.14 * Strength, b.x);
  vec2 q = uv + vec2(tilt, 0.0) / vec2(resolution.x / resolution.y, 1.0) + broken * (b.yz - 0.5) * vec2(0.5, 0.3);
  float apart = Strength * (0.006 + 0.10 * abs(tilt) + 0.012 * broken); vec2 d = vec2(apart * resolution.y / resolution.x, 0.0);
  vec4 r = get(q - d), g = get(q), l = get(q + d), c = ixSeen(vec4(r.r, g.g, l.b, max(r.a, max(g.a, l.a))));
  c.rgb = mix(c.rgb, c.brg, broken * step(0.6, b.y));
  return Strength > 0.0 ? c : at(Picture, uv);
}` },
  { use: 'wipe-fx', glsl: `
float when(vec2 p) {
  float a = radians(Angle), wide = resolution.x / resolution.y; vec2 way = vec2(cos(a), -sin(a));
  if (Kind == 1) return length(p) / (0.5 * length(vec2(wide, 1.0)));
  if (Kind == 3) return fract(atan(p.x, p.y) / 6.28318531 - Angle / 360.0);
  float x = dot(p, way) / (abs(way.x) * wide + abs(way.y)) + 0.5; return Kind == 0 ? x : fract(x * max(floor(Count + 0.5), 1.0));
}
vec4 pixel(vec2 uv) {
  vec4 a = at(Picture, uv), b = cover(Picture_2, Picture_2_size, uv); float s = max(Soft, 0.002), m = 0.0; vec2 p = middle(uv);
  for (int i = 0; i < 4; i++) m += 0.25 * clamp((Fader * (1.0 + s) - when(p + (i == 0 ? vec2(-0.375, -0.125) : i == 1 ? vec2(0.125, -0.375) : i == 2 ? vec2(0.375, 0.125) : vec2(-0.125, 0.375)) / resolution.y)) / s, 0.0, 1.0);
  if (Fader <= 0.0) m = 0.0; if (Fader >= 1.0) m = 1.0; float all = mix(a.a, b.a, m);
  return vec4(mix(a.rgb * a.a, b.rgb * b.a, m) / max(all, 1e-5), all);
}` },
];

const TURNS = 0.5;
export const LIGHTS: Fx[] = [
  { use: 'halo-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv) - vec2(At.x, -At.y) / 1000.0; float px = 1.0 / resolution.y, d = abs(length(p) - Radius / 1000.0) - Thickness / 2000.0, x = max(d, 0.0) / max(Soft / 1000.0, 1e-5);
  float core = clamp(0.5 - d / px, 0.0, 1.0) * step(1e-6, Thickness), light = Soft > 0.0 ? exp(-2.2 * x) / (1.0 + x * x) : 0.0;
  return vec4(Colour, max(core, light));
}` },
  { use: 'tunnel-fx', extra: 'uniform float Run;', more: i => ({ Run: split(num(i.Time as number, { value: 0 }) * TURNS)[1] }), glsl: `
// How much of the pixel lies on each side of the squares, as in Checkerboard.
float side(float x, float w) { w = clamp(w, 1e-5, 4.0); return 2.0 * (abs(fract((x - 0.5 * w) * 0.5) - 0.5) - abs(fract((x + 0.5 * w) * 0.5) - 0.5)) / w; }
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv); float n = max(2.0 * floor(Count * 0.5 + 0.5), 2.0), px = 1.0 / resolution.y, r = max(Shape == 0 ? length(p) : max(abs(p.x), abs(p.y)), 0.5 * px);
  // Around: 0 to 1. A square has four walls. Deep: how far away, 1 is where the picture ends.
  float deep = 0.5 / r, round_ = Shape == 0 ? atan(p.x, p.y) / 6.28318531 : ((abs(p.x) > abs(p.y) ? (p.x > 0.0 ? 1.0 : 3.0) - 0.5 * p.y / p.x : (p.y > 0.0 ? 0.0 : 2.0) + 0.5 * p.x / (p.y == 0.0 ? 1e-6 : p.y)) + 0.5) * 0.25;
  float once = Shape == 0 ? 6.28318531 : 8.0, around = round_ + Twist * deep * 0.1, wr = px * n / (once * r), wd = 0.5 * px / (r * r);
  float fog = exp(-0.11 * max(deep - 1.0, 0.0)); vec3 c;
  if (Picture_size.x > 0.0) {
    float many = max(floor(n * 0.25 + 0.5), 1.0), long_ = once / many / (Picture_size.x / Picture_size.y); vec4 s = vec4(0.0);
    for (int i = 0; i < 9; i++) { vec2 o = (vec2(i % 3, i / 3) - 1.0) / 3.0; s += textureLod(Picture, vec2(fract(around * many + o.x * min(wr * many / n, 1.0)), 1.0 - fract(deep / long_ + Run + o.y * min(wd / long_, 1.0))), 0.0); }
    s /= 9.0; c = s.rgb + Colour_A * (1.0 - s.a);
  } else { float k = n / once; c = mix(Colour_A, Colour_B, 0.5 - 0.5 * side(around * n, wr) * side(deep * k + 2.0 * Run, wd * k)); }
  return vec4(mix(Colour_A, c, fog) * mix(0.35, 1.0, fog), 1.0);
}` },
];
