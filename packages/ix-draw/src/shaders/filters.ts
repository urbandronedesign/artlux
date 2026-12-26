// What changes a picture, and what joins two. The simple ones are one function; Blur, Glow and Feedback need pictures in between.
import type * as THREE from 'three';
import type { Ctx, Maker, Texture } from '../api.ts';
import { full } from './fx.ts';
import type { Fx } from './fx.ts';
import { empty, HEAD, material, MIDDLE, nothing, num, read, ready, run } from './pass.ts';

/** Spots that cover the same share of the picture at each step: as many places below 0.3 as between 0.3 and 0.6. */
const SPOTS = `
float spots(vec2 p) { float n = 0.0, a = 1.0, all = 0.0; for (int i = 0; i < 4; i++) { vec2 c = floor(p); n += a * ixNoise2(ivec3(ivec2(c), i * 57 + 9), p - c); all += a * a; p = ixTurn * p * 2.03; a *= 0.45; } return 1.0 / (1.0 + exp(-10.0 * n / sqrt(all))); }`;

export const FILTERS: Fx[] = [
  { use: 'colour-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv);
  if (fract(Hue) != 0.0) { vec3 l = ixToLab(c.rgb); float a = fract(Hue) * 6.28318531, s = sin(a), k = cos(a); c.rgb = ixFromLab(vec3(l.x, k * l.y - s * l.z, s * l.y + k * l.z)); }
  c.rgb = mix(vec3(ixGrey(c.rgb)), c.rgb, Saturation);
  if (Vibrance != 0.0) { float much = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c.rgb = mix(vec3(ixGrey(c.rgb)), c.rgb, 1.0 + Vibrance * (1.0 - clamp(much, 0.0, 1.0))); }
  // The colour of the lamp changes, not how bright it is.
  if (Temperature != 0.0) { vec3 l = ixLight(c.rgb), w = l * exp2(Temperature * vec3(0.8, 0.0, -1.2)); c.rgb = ixShow(w * ixGrey(l) / max(ixGrey(w), 1e-5)); }
  c.rgb = max((c.rgb - 0.5) * Contrast + 0.5 + Brightness, 0.0);
  return c;
}` },
  { use: 'map-colour-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv); float g = clamp(ixGrey(c.rgb), 0.0, 1.0); vec3 to = mix(Dark, Bright, g);
  if (Palette_size.x > 0.0) to = ixSeen(textureLod(Palette, vec2((g * (Palette_size.x - 1.0) + 0.5) / Palette_size.x, 0.5), 0.0)).rgb;
  return vec4(mix(c.rgb, to, Amount), c.a);
}` },
  { use: 'threshold-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv); float g = ixGrey(c.rgb), w = max(Soft * 0.5, 0.75 * fwidth(g) + 1e-4);
  return vec4(vec3(smoothstep(Level - w, Level + w, g)), c.a);
}` },
  { use: 'edge-fx', glsl: `
vec4 p(vec2 uv) { vec4 c = at(Picture, uv); return vec4(c.rgb * c.a, c.a); }
vec4 pixel(vec2 uv) {
  vec2 d = vec2(resolution.y / resolution.x, 1.0) * max(Width / 1080.0, 0.5 / resolution.y); vec2 e = vec2(d.x, -d.y);
  vec4 a = p(uv - d), b = p(uv + e), c = p(uv - e), f = p(uv + d), l = p(uv - vec2(d.x, 0.0)), r = p(uv + vec2(d.x, 0.0)), u = p(uv + vec2(0.0, d.y)), o = p(uv - vec2(0.0, d.y));
  vec4 x = (3.0 * (b + f - a - c) + 10.0 * (r - l)) / 16.0, y = (3.0 * (c + f - a - b) + 10.0 * (u - o)) / 16.0, g = sqrt(x * x + y * y);
  float line = smoothstep(0.06, 0.6, max(max(g.r, g.g), max(g.b, g.a))); vec4 was = at(Picture, uv); float all = max(was.a, line);
  return vec4(mix(was.rgb * was.a / max(all, 1e-5), vec3(line) / max(all, 1e-5), Amount), mix(was.a, all, Amount));
}` },
  { use: 'pixelate-fx', glsl: `
vec4 pixel(vec2 uv) {
  float n = max(floor(Count + 0.5), 1.0); vec2 wide = vec2(resolution.x / resolution.y, 1.0), low = vec2(0.0, 0.5 * n), cell = floor(middle(uv) * n + low); vec4 sum = vec4(0.0);
  // The mean of the whole block, so that it does not flicker when small things move.
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) sum += texture(Picture, clamp((cell + (vec2(x, y) + 0.5) / 8.0 - low) / n / wide + 0.5, 0.0, 1.0));
  return ixSeen(sum / 64.0);
}` },
  { use: 'kaleidoscope-fx', glsl: `
vec4 pixel(vec2 uv) {
  vec2 p = middle(uv), wide = vec2(resolution.x / resolution.y, 1.0); float n = max(floor(Slices + 0.5), 1.0), s = 3.14159265 / n;
  float a = atan(p.x, p.y) - fract(Turn) * 6.28318531; a = abs(mod(a + s, 2.0 * s) - s);
  vec2 q = length(p) / Zoom * vec2(sin(a), cos(a)) / wide + 0.5;
  return at(Picture, 1.0 - abs(mod(q, 2.0) - 1.0)); // beyond the picture its mirror goes on
}` },
  { use: 'displace-fx', glsl: `
vec4 pixel(vec2 uv) { vec4 m = cover(Map, Map_size, uv); vec2 d = vec2(X, -Y) / 1000.0 * ixGrey(m.rgb) * m.a; return at(Picture, uv - d / vec2(resolution.x / resolution.y, 1.0)); }` },
  { use: 'shift-rgb-fx', glsl: `
vec4 pixel(vec2 uv) {
  float a = radians(Angle); vec2 d = vec2(cos(a), -sin(a)) * Amount / vec2(resolution.x / resolution.y, 1.0);
  vec4 r = texture(Picture, uv - d), g = texture(Picture, uv), b = texture(Picture, uv + d);
  return ixSeen(vec4(r.r, g.g, b.b, max(r.a, max(g.a, b.a))));
}` },
  { use: 'key-fx', glsl: `
// Only the colour counts, not how bright it is: a green wall has shadows. A grey colour has none, there the brightness counts.
vec2 tone(vec3 c) { return vec2(dot(c, vec3(-0.1146, -0.3854, 0.5)), dot(c, vec3(0.5, -0.4542, -0.0458))) / (0.35 + 0.65 * max(max(c.r, c.g), max(c.b, 1e-3))); }
vec4 pixel(vec2 uv) {
  vec4 c = at(Picture, uv); float g = ixGrey(c.rgb); vec4 plain = vec4(c.rgb, c.a * smoothstep(Range, Range + max(Soft, 0.002), By == 1 ? 1.0 - g : g)); vec2 k = tone(Colour), t = tone(c.rgb); float strong = smoothstep(0.03, 0.15, length(k));
  // The same green with less of it, in a shadow, is still near.
  vec2 way = k / max(length(k), 1e-4); float along = dot(t, way), across = abs(t.x * way.y - t.y * way.x);
  float far = mix(abs(ixGrey(c.rgb) - ixGrey(Colour)) + length(t - k), length(vec2(across, (length(k) - along) * 0.7)) * 1.2, strong), keep = smoothstep(Range, Range + max(Soft, 0.002), far);
  // What is left of the colour on the borders of things is taken out: no green hair.
  if (strong > 0.0) { float much = max(along - 0.35 * across, 0.0); c.rgb = mix(c.rgb, max(c.rgb - much * strong * (Colour - ixGrey(Colour)) * 0.9, 0.0), 1.0 - 0.6 * keep); }
  return By == 0 ? vec4(c.rgb, c.a * keep) : plain;
}` },
  { use: 'transform-fx', glsl: `
vec4 tile(vec2 q) {
  vec2 e = Outside == 0 ? clamp(0.5 + (0.5 - abs(q - 0.5)) * vec2(resolution.x / resolution.y, 1.0) * Zoom * resolution.y, 0.0, 1.0) : vec2(1.0);
  vec2 at = Outside == 0 ? clamp(q, 0.0, 1.0) : Outside == 1 ? fract(q) : 1.0 - abs(mod(q, 2.0) - 1.0);
  return textureLod(Picture, at, 0.0) * e.x * e.y;
}
vec4 pixel(vec2 uv) {
  vec2 wide = vec2(resolution.x / resolution.y, 1.0), p = middle(uv); float a = radians(mod(Turn, 360.0)), s = sin(a), c = cos(a); mat2 m = mat2(c, s, -s, c);
  // Smaller than it was: several places for each pixel, or fine things would flicker.
  int n = clamp(int(ceil(1.0 / Zoom - 0.01)), 1, 8); vec4 sum = vec4(0.0);
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) { vec2 o = ((vec2(x, y) + 0.5) / float(n) - 0.5) / resolution.y; sum += tile((m * (p + o) / Zoom + vec2(X, -Y) / 1000.0) / wide + 0.5); }
  return ixSeen(sum / float(n * n));
}` },
  { use: 'blend-fx', glsl: `
vec3 mode(vec3 b, vec3 s) {
  if (Mode == 0) return s; if (Mode == 1) return b + s; if (Mode == 2) return b * s;
  if (Mode == 6) return max(b, s); if (Mode == 7) return min(b, s);
  b = min(b, 1.0); s = min(s, 1.0);
  if (Mode == 3) return b + s - b * s; if (Mode == 4) return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
  return abs(b - s);
}
vec4 pixel(vec2 uv) {
  vec4 b = at(Picture, uv), s = cover(Picture_2, Picture_2_size, uv); s.a *= Fader; float all = s.a + b.a * (1.0 - s.a);
  vec3 c = mix(s.rgb, mode(b.rgb, s.rgb), b.a);
  return vec4((s.a * c + (1.0 - s.a) * b.a * b.rgb) / max(all, 1e-5), all);
}` },
  { use: 'dissolve-fx', extra: SPOTS, glsl: `
vec4 pixel(vec2 uv) {
  vec4 a = at(Picture, uv), b = cover(Picture_2, Picture_2_size, uv); float s = max(Soft, 0.004), n = spots(middle(uv) * Scale);
  float m = clamp((Fader * (1.0 + s) - n) / s, 0.0, 1.0), all = mix(a.a, b.a, m);
  return vec4(mix(a.rgb * a.a, b.rgb * b.a, m) / max(all, 1e-5), all);
}` },
  { use: 'mask-fx', glsl: 'vec4 pixel(vec2 uv) { vec4 c = at(Picture, uv), m = cover(Mask, Mask_size, uv); float k = clamp(ixGrey(m.rgb) * m.a, 0.0, 1.0); return vec4(c.rgb, c.a * (Invert ? 1.0 - k : k)); }' },
];

// ── Several drawings ──
export const u = (...names: string[]) => Object.fromEntries(names.map(n => [n, { value: null as unknown }]));
export const set = (m: THREE.RawShaderMaterial, v: Record<string, unknown>) => { for (const k in v) m.uniforms[k]!.value = v[k]; return m; };
export const half = (n: number) => Math.max(1, Math.round(n / 2)), HALF = { half: true };
/** To light, and back: a bright lamp in a blur stays bright, as behind frosted glass. */
export const LIGHT = 'vec4 toLight(vec4 c) { return vec4(ixLight(c.rgb / max(c.a, 1e-4)) * c.a, c.a); } vec4 toScreen(vec4 c) { return vec4(ixShow(c.rgb / max(c.a, 1e-4)) * c.a, c.a); }\n';
export const DOWN = `${HEAD}${LIGHT}uniform sampler2D From; uniform bool First; vec4 get(vec2 p) { vec4 c = texture(From, p); return First ? toLight(c) : c; } void main() { vec2 d = 0.75 / vec2(textureSize(From, 0)); ixOut = 0.25 * (get(uv - d) + get(uv + d) + get(uv + vec2(d.x, -d.y)) + get(uv + vec2(-d.x, d.y))); }`;
/** Up again with a soft curve through the pixels: a straight one would show the blocks. */
export const SPLINE = `vec4 spline(sampler2D t, vec2 p) { vec2 n = vec2(textureSize(t, 0)); p = p * n - 0.5; vec2 f = fract(p), c = floor(p) + 0.5, g = 1.0 - f, a = g * g * g / 6.0, b = (4.0 - 3.0 * f * f * (2.0 - f)) / 6.0, e = f * f * f / 6.0, d = 1.0 - a - b - e, x = a + b, y = d + e; vec2 l = (c - 1.0 + b / x) / n, r = (c + 1.0 + e / y) / n;
  return (texture(t, l) * x.x + texture(t, vec2(r.x, l.y)) * y.x) * x.y + (texture(t, vec2(l.x, r.y)) * x.x + texture(t, r) * y.x) * y.y; }
`;
const LINE = `${HEAD}${LIGHT}uniform sampler2D From; uniform bool First; uniform vec2 Way; uniform float Off[6]; uniform float Much[6]; vec4 get(vec2 p) { vec4 c = texture(From, p); return First ? toLight(c) : c; } void main() { vec4 c = get(uv) * Much[0]; for (int i = 1; i < 6; i++) c += (get(uv + Way * Off[i]) + get(uv - Way * Off[i])) * Much[i]; ixOut = c; }`;

/** A bell curve of this width, two pixels with one look. */
export function bell(sigma: number): { Off: number[]; Much: number[] } {
  const w = Array.from({ length: 11 }, (_, i) => (sigma > 1e-3 ? Math.exp(-0.5 * (i / sigma) ** 2) : i ? 0 : 1)), all = w[0]! + 2 * w.slice(1).reduce((a, b) => a + b, 0), Off = [0], Much = [w[0]! / all];
  for (let i = 1; i < 11; i += 2) { const m = w[i]! + w[i + 1]!; Off.push(m > 1e-12 ? (i * w[i]! + (i + 1) * w[i + 1]!) / m : i); Much.push(m / all); }
  return { Off, Much };
}
/** How often the picture is halved first, and the bell curve that is still missing there. Halving and coming up again are soft too; the sum is exact, so Strength can move without a jump. */
export function plan(sigma: number): { halves: number; rest: number } {
  if (sigma <= 3) return { halves: 0, rest: sigma };
  for (let k = 1; ; k++) { const q = 4 ** k, rest = (sigma * sigma - (q - 1) / 4 - q / 3) / q; if (rest <= 9 || k === 9) return { halves: k, rest: Math.sqrt(Math.max(0, rest)) }; }
}
/** The width of the bell curve at Strength 1, as a share of the height. */
const FAR = 0.15;

export interface Blur { down: THREE.RawShaderMaterial; line: THREE.RawShaderMaterial; up: THREE.RawShaderMaterial }
export const blurs = (ctx: Ctx): Blur => ({ down: ctx.own(material(ctx, DOWN, u('From', 'First'), 'half')), line: ctx.own(material(ctx, LINE, u('From', 'First', 'Way', 'Off', 'Much'), 'bell')), up: ctx.own(material(ctx, `${HEAD}${LIGHT}${SPLINE}uniform sampler2D From; uniform bool Same; void main() { ixGive(toScreen(Same ? texture(From, uv) : spline(From, uv))); }`, u('From', 'Same'), 'up')) });
/** Soft, with a bell curve of this width in pixels. */
export function soften(ctx: Ctx, s: Blur, p: Texture, sigma: number, into: THREE.WebGLRenderTarget): void {
  const { halves, rest } = plan(sigma); let from = p.texture, w = p.width, h = p.height;
  for (let i = 0; i < halves; i++) { w = half(w); h = half(h); const t = ctx.step(w, h, HALF); run(ctx, set(s.down, { From: from, First: i === 0 }), t); from = t.texture; }
  const { Off, Much } = bell(rest), a = ctx.step(w, h, HALF), b = ctx.step(w, h, HALF);
  run(ctx, set(s.line, { From: from, First: halves === 0, Way: [1 / w, 0], Off, Much }), a);
  run(ctx, set(s.line, { From: a.texture, First: false, Way: [0, 1 / h], Off, Much }), b);
  run(ctx, set(s.up, { From: b.texture, Same: halves === 0 }), into);
}
const blur: Maker<Blur> = {
  use: full('blur-fx'), make: blurs, update() {}, gives: () => null,
  draw(ctx, s, input, into) {
    const p = read(ctx, input.Picture), ok = ready(ctx, s.down, s.line, s.up);
    if (!p) return empty(ctx, into);
    const strength = num(input.Strength, { value: 0.2, min: 0, max: 1 });
    if (strength === 0) return ctx.copy(p.texture, into);
    if (ok) soften(ctx, s, p, strength * strength * FAR * p.height, into);
  },
};

interface Glow { none: THREE.Texture; first: THREE.RawShaderMaterial; down: THREE.RawShaderMaterial; add: THREE.RawShaderMaterial; last: THREE.RawShaderMaterial }
const glow: Maker<Glow> = {
  use: full('glow-fx'),
  make: ctx => ({ none: nothing(ctx), down: ctx.own(material(ctx, DOWN, u('From', 'First'), 'half')),
    first: ctx.own(material(ctx, `${HEAD}${LIGHT}uniform sampler2D From; uniform float Low; vec4 b(vec2 p) { vec4 c = texture(From, p); float m = max(c.r, max(c.g, c.b)); return vec4(toLight(c).rgb * smoothstep(max(Low - 0.12, 0.0), Low + 0.08, m), 1.0); }
void main() { vec2 d = 0.75 / vec2(textureSize(From, 0)); ixOut = 0.25 * (b(uv - d) + b(uv + d) + b(uv + vec2(d.x, -d.y)) + b(uv + vec2(-d.x, d.y))); }`, u('From', 'Low'), 'bright')),
    add: ctx.own(material(ctx, `${HEAD}${SPLINE}uniform sampler2D This; uniform sampler2D Next; uniform float Much; uniform bool Has; void main() { ixOut = texture(This, uv) * Much + (Has ? spline(Next, uv) : vec4(0.0)); }`, u('This', 'Next', 'Much', 'Has'), 'sum')),
    // What shines by itself keeps its colour; its light lies around it. Light over nothing covers as much as it shines. What gets too bright goes towards white, as on a film, and does not become a flat spot of pure colour.
    last: ctx.own(material(ctx, `${HEAD}${LIGHT}${SPLINE}uniform sampler2D From; uniform sampler2D Shine; uniform float Amount; void main() { vec4 c = texture(From, uv); vec3 g = spline(Shine, uv).rgb * Amount, l = toLight(c).rgb; l += g * (1.0 - 0.8 * min(max(l.r, max(l.g, l.b)), 1.0)); float over = max(max(l.r, max(l.g, l.b)) - 1.0, 0.0); l += over * 0.18 * step(1e-4, dot(g, g));
  vec3 s = ixShow(min(l, 1.0)); float a = c.a + (1.0 - c.a) * clamp(max(s.r, max(s.g, s.b)), 0.0, 1.0); ixGive(vec4(max(s, c.rgb), a)); }`, u('From', 'Shine', 'Amount'), 'glow')) }),
  update() {}, gives: () => null,
  draw(ctx, s, input, into) {
    const p = read(ctx, input.Picture), ok = ready(ctx, s.first, s.down, s.add, s.last);
    if (!p) return empty(ctx, into);
    const strength = num(input.Strength, { value: 0.3, min: 0, max: 1 }), low = num(input.From, { value: 0.6, min: 0, max: 1 }), amount = num(input.Amount, { value: 1, min: 0, max: 1 });
    if (amount === 0) return ctx.copy(p.texture, into);
    if (!ok) return;
    let w = half(p.width), h = half(p.height);
    const far = Math.log2(Math.max(1.5, (0.004 + 0.12 * strength) * p.height)), steps = [ctx.step(w, h, HALF)];
    run(ctx, set(s.first, { From: p.texture, Low: low }), steps[0]!);
    while (steps.length < 10 && Math.min(w, h) > 4 && steps.length < far + 2) { w = half(w); h = half(h); const t = ctx.step(w, h, HALF); run(ctx, set(s.down, { From: steps.at(-1)!.texture, First: false }), t); steps.push(t); }
    // The near rings are always there, or a small lamp would lose its bright middle.
    const much = steps.map((_, i) => 0.8 ** i / (1 + Math.exp(3 * (i + 1 - far)))), all = much.reduce((a, b) => a + b, 0);
    let sum: THREE.WebGLRenderTarget | null = null;
    for (let i = steps.length - 1; i >= 0; i--) { const t = steps[i]!, to = ctx.step(t.width, t.height, HALF); run(ctx, set(s.add, { This: t.texture, Next: sum?.texture ?? s.none, Has: !!sum, Much: much[i]! / all }), to); sum = to; }
    run(ctx, set(s.last, { From: p.texture, Shine: sum!.texture, Amount: amount * (1.2 + 2.2 * strength) }), into);
  },
};

interface Trail { none: THREE.Texture; mix: THREE.RawShaderMaterial; copy: THREE.RawShaderMaterial; now: THREE.WebGLRenderTarget; before: THREE.WebGLRenderTarget; t: number }
const feedback: Maker<Trail> = {
  use: full('feedback-fx'), moves: true,
  make: ctx => {
    // Its own, because it lives longer than one image; half floats, because 0.95 of a little must become less each time.
    const T = ctx.three, own = () => ctx.own(new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, colorSpace: T.NoColorSpace, depthBuffer: false }));
    return { none: nothing(ctx), now: own(), before: own(), t: NaN,
      // The brighter one wins: a film without holes would hide its own trail otherwise.
      mix: ctx.own(material(ctx, `${HEAD}${MIDDLE}uniform sampler2D From; uniform sampler2D Before; uniform bool Has; uniform float Stay; uniform vec4 Move; void main() { vec2 p = middle(uv), q = vec2(Move.x * p.x + Move.y * p.y, Move.x * p.y - Move.y * p.x) / vec2(resolution.x / resolution.y, 1.0) + 0.5, e = step(abs(q - 0.5), vec2(0.5)); ixOut = max(Has ? texture(From, uv) : vec4(0.0), texture(Before, q) * Stay * e.x * e.y); }`, u('From', 'Before', 'Has', 'Stay', 'Move'), 'trail')),
      copy: ctx.own(material(ctx, `${HEAD}uniform sampler2D From; void main() { ixGive(texture(From, uv)); }`, u('From'), 'copy')) };
  },
  update() {}, gives: () => null,
  draw(ctx, s, input, into) {
    const t = ctx.now.t, p = read(ctx, input.Picture), fresh = !(t >= s.t) || into.width !== s.now.width || into.height !== s.now.height;
    if (!ready(ctx, s.mix, s.copy)) return;
    if (fresh) for (const x of [s.now, s.before]) { x.setSize(into.width, into.height); empty(ctx, x); }
    if (fresh || t !== s.t) {
      // Counted in time, not in images: the same trail at 30 and at 120 images a second.
      const steps = fresh ? 1 : Math.min(12, (t - s.t) * 0.06), zoom = num(input.Zoom, { value: 1.01, min: 0.5, max: 2 }) ** -steps, a = -num(input.Turn, { value: 0 }) * Math.PI / 180 * steps;
      [s.now, s.before] = [s.before, s.now]; s.t = t;
      run(ctx, set(s.mix, { From: p?.texture ?? s.none, Has: !!p, Before: s.before.texture, Stay: num(input.Stay, { value: 0.95, min: 0, max: 1 }) ** steps, Move: [Math.cos(a) * zoom, Math.sin(a) * zoom, 0, 0] }), s.now);
    }
    run(ctx, set(s.copy, { From: s.now.texture }), into);
  },
};
export const STEPS = [blur, glow, feedback] as Maker[];
