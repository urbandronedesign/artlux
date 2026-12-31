// The small library that every shader has at hand. Only what a code uses is put in front of it, and never what the author wrote themselves under the same name.
// Taken over from ArtLux Show, plugins/shader/src: the ideas of glslLib.ts, noiseLib.ts and cookbook.ts (written there from the algorithms, no strange licence). New here:
// hashes on whole numbers, so that every graphics card gives the same picture and nothing falls apart far from the middle.

/** Always there. `ix…` names belong to us. The author sees colours as on the screen, not premultiplied; on the wires they are premultiplied. */
export const BASE = `
vec3 ixShow(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 ixLight(vec3 c) { c = max(c, 0.0); return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec4 ixSeen(vec4 c) { return vec4(c.rgb / max(c.a, 1e-4), c.a); }
vec4 ixSent(vec4 c) { c.a = clamp(c.a, 0.0, 1.0); return vec4(clamp(c.rgb, 0.0, 1.0) * c.a, c.a); }
float ixGrey(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
uvec3 ixHash(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 ixRandom(ivec3 c) { return vec3(ixHash(uvec3(c)) >> 8u) / 16777216.0; }
vec3 ixFade(vec3 f) { return f * f * f * (f * (f * 6.0 - 15.0) + 10.0); }
float ixCorner(ivec3 c, vec3 f) { return dot(ixRandom(c) * 2.0 - 1.0, f); }
// Noise around 0, seldom beyond 0.5. The cell is a whole number apart, so time can run for days.
float ixNoise(ivec3 c, vec3 f) {
  vec3 u = ixFade(f); const ivec2 o = ivec2(0, 1); const vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(ixCorner(c, f), ixCorner(c + o.yxx, f - e.yxx), u.x), mix(ixCorner(c + o.xyx, f - e.xyx), ixCorner(c + o.yyx, f - e.yyx), u.x), u.y),
             mix(mix(ixCorner(c + o.xxy, f - e.xxy), ixCorner(c + o.yxy, f - e.yxy), u.x), mix(ixCorner(c + o.xyy, f - e.xyy), ixCorner(c + o.yyy, f - e.yyy), u.x), u.y), u.z);
}
// The same on a sheet: half the work.
float ixNoise2(ivec3 c, vec2 f) {
  vec2 u = ixFade(vec3(f, 0.0)).xy; const ivec2 o = ivec2(0, 1); const vec2 e = vec2(0.0, 1.0);
  return mix(mix(ixCorner(c, vec3(f, 0.0)), ixCorner(c + o.yxx, vec3(f - e.yx, 0.0)), u.x), mix(ixCorner(c + o.xyx, vec3(f - e.xy, 0.0)), ixCorner(c + o.yyx, vec3(f - e.yy, 0.0)), u.x), u.y);
}
const mat2 ixTurn = mat2(0.8, 0.6, -0.6, 0.8);
// Oklab: colours as the eye orders them (Björn Ottosson, public domain).
vec3 ixToLab(vec3 shown) { vec3 c = ixLight(shown), l = pow(max(vec3(dot(c, vec3(0.4122214708, 0.5363325363, 0.0514459929)), dot(c, vec3(0.2119034982, 0.6806995451, 0.1073969566)), dot(c, vec3(0.0883024619, 0.2817188376, 0.6299787005))), 0.0), vec3(1.0 / 3.0)); return vec3(dot(l, vec3(0.2104542553, 0.7936177850, -0.0040720468)), dot(l, vec3(1.9779984951, -2.4285922050, 0.4505937099)), dot(l, vec3(0.0259040371, 0.7827717662, -0.8086757660))); }
vec3 ixFromLab(vec3 l) { vec3 m = vec3(l.x + 0.3963377774 * l.y + 0.2158037573 * l.z, l.x - 0.1055613458 * l.y - 0.0638541728 * l.z, l.x - 0.0894841775 * l.y - 1.2914855480 * l.z); m = m * m * m; return ixShow(vec3(dot(m, vec3(4.0767416621, -3.3077115913, 0.2309699292)), dot(m, vec3(-1.2684380046, 2.6097574011, -0.3413193965)), dot(m, vec3(-0.0041960863, -0.7034186147, 1.7076147010)))); }
// Where the nearest cell is: distance to its middle, distance to its border, its own number. at: for each cell its place, 0 to 1.
#define IX_CELLS(NAME, ARGS, PLACE) vec3 NAME ARGS { ivec2 base = ivec2(floor(p)); vec2 f = fract(p), near = vec2(0.0); ivec2 which = ivec2(0); float d = 64.0, border = 64.0; \\
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 g = ivec2(x, y), c = base + g; vec2 r = vec2(g) + PLACE - f; float m = dot(r, r); if (m < d) { d = m; near = r; which = g; } } \\
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { ivec2 g = which + ivec2(x, y), c = base + g; vec2 r = vec2(g) + PLACE - f, w = r - near; if (dot(w, w) > 1e-5) border = min(border, dot(0.5 * (near + r), normalize(w))); } \\
  return vec3(sqrt(d), border, ixRandom(ivec3(base + which, 7)).z); }
`;

export interface Helper { name: string; /** As it is written in the help. */ sign: string; about: string; code: string; needs?: string[]; /** It reads a list of points: its text for a list of this size. `code` is empty then. */ list?: (size: number) => string }
const h = (name: string, sign: string, about: string, code: string, ...needs: string[]): Helper => ({ name, sign, about, code, needs });
export const LIBRARY: Helper[] = [
  h('middle', 'vec2 middle(vec2 uv)', '0, 0 in the middle, 1 is the height of the picture: circles stay round', 'vec2 middle(vec2 uv) { return (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0); }'),
  h('rotate', 'vec2 rotate(vec2 p, float turns)', 'turns a place clockwise; 1 is once around', 'vec2 rotate(vec2 p, float turns) { float a = turns * 6.28318531, s = sin(a), c = cos(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }'),
  h('repeat', 'vec2 repeat(vec2 p, float size)', 'the same tile again and again; each has 0, 0 in its middle', 'vec2 repeat(vec2 p, float size) { return p - size * floor(p / size + 0.5); }\nvec3 repeat(vec3 p, float size) { return p - size * floor(p / size + 0.5); }'),
  h('remap', 'float remap(float x, float a, float b, float c, float d)', 'a to b becomes c to d', 'float remap(float x, float a, float b, float c, float d) { return c + (d - c) * clamp((x - a) / (b - a), 0.0, 1.0); }'),
  h('random', 'float random(vec2 p)', 'chance, 0 to 1: the same place gives the same number', 'float random(vec2 p) { return ixRandom(ivec3(floatBitsToInt(p.x + 0.0), floatBitsToInt(p.y + 0.0), 1)).x; }\nfloat random(float p) { return random(vec2(p, 0.5)); }'),
  h('noise', 'float noise(vec2 p)', 'soft chance, 0 to 1; with a vec3 the third number can be the time', 'float noise(vec3 p) { vec3 c = floor(p); return clamp(0.5 + 0.8 * ixNoise(ivec3(c), p - c), 0.0, 1.0); }\nfloat noise(vec2 p) { vec2 c = floor(p); return clamp(0.5 + 0.9 * ixNoise2(ivec3(ivec2(c), 3), p - c), 0.0, 1.0); }'),
  h('clouds', 'float clouds(vec2 p)', 'noise with fine parts, 0 to 1; also with a vec3', 'float clouds(vec3 p) { float n = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { vec3 c = floor(p); n += a * ixNoise(ivec3(c) + i * 57, p - c); p = vec3(ixTurn * p.xy * 2.0, p.z * 1.6); a *= 0.5; } return smoothstep(0.0, 1.0, clamp(0.5 + 1.2 * n, 0.0, 1.0)); }\nfloat clouds(vec2 p) { float n = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { vec2 c = floor(p); n += a * ixNoise2(ivec3(ivec2(c), i * 57), p - c); p = ixTurn * p * 2.0; a *= 0.5; } return smoothstep(0.0, 1.0, clamp(0.5 + 1.3 * n, 0.0, 1.0)); }'),
  h('cells', 'vec3 cells(vec2 p)', 'x: how far to the middle of the cell, y: to its border, z: its own number, 0 to 1. With a vec3 they move', 'vec2 ixPlace(ivec2 c, float t) { vec3 r = ixRandom(ivec3(c, 0)); return 0.5 + 0.38 * sin(6.28318531 * r.xy + t * (0.6 + r.z)); }\nIX_CELLS(ixCells, (vec2 p, float t), ixPlace(c, t))\nvec3 cells(vec3 p) { return ixCells(p.xy, p.z); }\nvec3 cells(vec2 p) { return ixCells(p, 0.0); }'),
  h('circle', 'float circle(vec2 p, float radius)', 'how far to a circle; less than 0 is inside', 'float circle(vec2 p, float radius) { return length(p) - radius; }'),
  h('ring', 'float ring(vec2 p, float radius, float width)', 'how far to a ring', 'float ring(vec2 p, float radius, float width) { return abs(length(p) - radius) - width * 0.5; }'),
  h('box', 'float box(vec2 p, vec2 size)', 'how far to a rectangle; also with a vec3', 'float box(vec2 p, vec2 size) { vec2 d = abs(p) - size * 0.5; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }\nfloat box(vec3 p, vec3 size) { vec3 d = abs(p) - size * 0.5; return length(max(d, 0.0)) + min(max(d.x, max(d.y, d.z)), 0.0); }'),
  h('line', 'float line(vec2 p, vec2 a, vec2 b, float width)', 'how far to a line from a to b', 'float line(vec2 p, vec2 a, vec2 b, float width) { vec2 q = p - a, l = b - a; return length(q - l * clamp(dot(q, l) / max(dot(l, l), 1e-9), 0.0, 1.0)) - width * 0.5; }'),
  h('polygon', 'float polygon(vec2 p, float radius, float corners)', 'how far to a triangle, a hexagon…; the first corner is on top', 'float polygon(vec2 p, float radius, float corners) { float s = 6.28318531 / corners, a = mod(atan(p.x, p.y), s) - s * 0.5; vec2 q = length(p) * vec2(cos(a), abs(sin(a))), e = radius * vec2(cos(s * 0.5), sin(s * 0.5)); return q.y < e.y ? q.x - e.x : length(q - e) * sign(q.x - e.x); }'),
  h('star', 'float star(vec2 p, float radius, float inside, float spikes)', 'how far to a star; inside is 0 to 1', 'float star(vec2 p, float radius, float inside, float spikes) { float s = 3.14159265 / spikes, a = abs(mod(atan(p.x, p.y) + s, 2.0 * s) - s); vec2 q = length(p) * vec2(cos(a), sin(a)) - vec2(radius, 0.0), e = radius * inside * vec2(cos(s), sin(s)) - vec2(radius, 0.0); return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)) * sign(q.x * e.y - q.y * e.x); }'),
  h('sphere', 'float sphere(vec3 p, float radius)', 'how far to a ball', 'float sphere(vec3 p, float radius) { return length(p) - radius; }'),
  h('torus', 'float torus(vec3 p, float radius, float thickness)', 'how far to a lying ring', 'float torus(vec3 p, float radius, float thickness) { return length(vec2(length(p.xz) - radius, p.y)) - thickness * 0.5; }'),
  h('join', 'float join(float a, float b, float soft)', 'two shapes that melt into each other', 'float join(float a, float b, float soft) { float k = max(soft, 1e-5), e = max(k - abs(a - b), 0.0) / k; return min(a, b) - e * e * k * 0.25; }'),
  h('fill', 'float fill(float d)', '1 inside a shape, 0 outside, with a clean edge', 'float fill(float d) { return clamp(0.5 - d * resolution.y, 0.0, 1.0); }'),
  h('stroke', 'float stroke(float d, float width)', '1 on the border of a shape', 'float stroke(float d, float width) { return clamp(0.5 - (abs(d) - width * 0.5) * resolution.y, 0.0, 1.0); }'),
  h('shine', 'float shine(float d, float size)', 'light around a shape: 1 at its border, then less and less', 'float shine(float d, float size) { float x = max(d, 0.0) / max(size, 1e-5); return exp(-2.0 * x) / (1.0 + x * x); }'),
  h('hsv', 'vec3 hsv(float hue, float strength, float light)', 'a colour from the rainbow; hue in turns', 'vec3 hsv(float hue, float strength, float light) { vec3 c = clamp(abs(mod(hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return light * mix(vec3(1.0), c, strength); }'),
  h('palette', 'vec3 palette(float x, vec3 a, vec3 b, vec3 c)', 'around from a to b to c and back to a', 'vec3 palette(float x, vec3 a, vec3 b, vec3 c) { x = fract(x) * 3.0; float s = smoothstep(0.0, 1.0, fract(x)); return x < 1.0 ? mix(a, b, s) : x < 2.0 ? mix(b, c, s) : mix(c, a, s); }'),
  h('grey', 'float grey(vec3 colour)', 'how bright a colour is', 'float grey(vec3 colour) { return ixGrey(colour); }'),
  h('hue', 'vec3 hue(vec3 colour, float turns)', 'turns a colour around the rainbow', 'vec3 hue(vec3 colour, float turns) { vec3 l = ixToLab(colour); float a = turns * 6.28318531, s = sin(a), c = cos(a); return ixFromLab(vec3(l.x, c * l.y - s * l.z, s * l.y + c * l.z)); }'),
  // ── People and hands, or any list of points (`uniform vec2 People[32];`). Places are those of the points on the wire: of a picture, 0, 0 in the middle, 1000 high, y down.
  // The mathematics is that of ArtLux Show's nodes Person, Nearest person and Person space (plugins/shader/src/glslLib.ts, `tracking`), copied: there places are uv, y up, in metres,
  // and a direction is a vector; here they are units of the picture, y down, and a direction is in degrees as People gives it. test/people-shader.cjs holds the two against each other.
  h('place', 'vec2 place(vec2 uv)', 'where this pixel is, as Points counts: 0, 0 in the middle, 1000 high, y down. distance(place(uv), People[0]) makes round circles', 'vec2 place(vec2 uv) { return (uv - 0.5) * vec2(resolution.x / resolution.y, -1.0) * 1000.0; }'),
  h('toward', 'vec2 toward(float direction)', 'one step in a direction: 0 is up, 90 to the right, as Direction of People', 'vec2 toward(float direction) { float a = radians(direction); return vec2(sin(a), -cos(a)); }'),
  h('local', 'vec2 local(vec2 at, vec2 who, float direction)', 'a place as somebody sees it: x ahead the way they walk, y to their left', 'vec2 local(vec2 at, vec2 who, float direction) { vec2 d = at - who; float a = radians(direction); vec2 f = vec2(sin(a), -cos(a)); return vec2(dot(d, f), dot(d, vec2(f.y, -f.x))); }'),
  h('falloff', 'float falloff(float far, float radius)', '1 at no distance, smoothly 0 from radius on: far is how far this pixel is, radius where it ends', 'float falloff(float far, float radius) { return 1.0 - smoothstep(0.0, max(radius, 1e-4), far); }'),
  { name: 'nearest', sign: 'int nearest(vec2 list[], int count, vec2 at)', about: 'which of the list is nearest to a place; -1 when there is nobody', code: '', list: n => `int nearest(vec2 who[${n}], int count, vec2 at) { int best = -1; float d = 1e30; for (int i = 0; i < ${n}; i++) { if (i >= count) break; float m = distance(at, who[i]); if (m < d) { d = m; best = i; } } return best; }` },
  { name: 'field', sign: 'float field(vec2 list[], int count, vec2 at, float radius)', about: 'a soft disc around each of the list, all added up: brighter where they crowd', code: '', list: n => `float field(vec2 who[${n}], int count, vec2 at, float radius) { float sum = 0.0, r = max(radius, 1e-4); for (int i = 0; i < ${n}; i++) { if (i >= count) break; float f = clamp(1.0 - distance(at, who[i]) / r, 0.0, 1.0); sum += f * f * (3.0 - 2.0 * f); } return sum; }` },
];
