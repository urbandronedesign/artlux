// Filters that need several drawings: smears, growing and shrinking, a shadow, paint. The number of drawings follows the size of the picture, never the number of its pixels in a loop.
import type * as THREE from 'three';
import type { Colour } from '@artlux/ix-contracts';
import type { Ctx, Maker, Texture } from '../api.ts';
import { blurs, DOWN, half, LIGHT, set, soften, u } from './filters.ts';
import type { Blur } from './filters.ts';
import { full } from './fx.ts';
import { colour, empty, HEAD, material, MIDDLE, num, point, read, ready, run } from './pass.ts';

const HALF = { half: true };

// ── Smears ── A mean of 8 places in a row, then of 8 places between two of them, and so on: 3 drawings are 512 places. It is exact for a line, for a turn and for a zoom, because their steps add up.
const SMEAR = `${HEAD}${MIDDLE}${LIGHT}uniform sampler2D From; uniform bool First; uniform bool Last; uniform bool Around; uniform vec2 Centre; uniform vec2 Way;
vec4 get(vec2 p) { vec4 c = textureLod(From, 1.0 - abs(mod(p, 2.0) - 1.0), 0.0); return First ? toLight(c) : c; }
vec2 place(vec2 p, float t) { if (!Around) return p + Way * t; float a = Way.y * t, s = sin(a), c = cos(a); vec2 q = p - Centre; return Centre + exp(Way.x * t) * vec2(c * q.x + s * q.y, c * q.y - s * q.x); }
void main() { vec2 p = middle(uv), wide = vec2(resolution.x / resolution.y, 1.0); vec4 c = vec4(0.0); for (int i = 0; i < 8; i++) c += get(place(p, (float(i) + 0.5) / 8.0 - 0.5) / wide + 0.5); c *= 0.125; if (Last) ixGive(toScreen(c)); else ixOut = c; }`;
/** `far`: the longest smear, in pixels. */
export const smears = (far: number): number => Math.min(4, Math.max(1, Math.ceil(Math.log(Math.max(far, 1)) / Math.log(8) - 1e-9)));
const smear = (use: string, how: (input: Parameters<Maker['draw'] & {}>[2], p: Texture) => { around: boolean; centre: [number, number]; way: [number, number]; /** In heights of the picture. */ far: number }): Maker<THREE.RawShaderMaterial> => ({
  use: full(use), make: ctx => ctx.own(material(ctx, SMEAR, u('From', 'First', 'Last', 'Around', 'Centre', 'Way'), 'smear')), update() {}, gives: () => null,
  draw(ctx, m, input, into) {
    const p = read(ctx, input.Picture), ok = ready(ctx, m); if (!p) return empty(ctx, into);
    const { around, centre, way, far } = how(input, p); if (far * p.height < 0.05) return ctx.copy(p.texture, into);
    if (!ok) return;
    let from = p.texture; const many = smears(far * p.height);
    for (let i = 0; i < many; i++) { const last = i === many - 1, to = last ? into : ctx.step(into.width, into.height, HALF), k = 8 ** -i; run(ctx, set(m, { From: from, First: i === 0, Last: last, Around: around, Centre: centre, Way: [way[0] * k, way[1] * k] }), to); from = to.texture; }
  },
});
const directional = smear('directional-blur-fx', i => { const l = num(i.Length, { value: 100, min: 0, max: 1000 }) / 1000, a = num(i.Angle, { value: 0 }) * Math.PI / 180; return { around: false, centre: [0, 0], way: [Math.cos(a) * l, -Math.sin(a) * l], far: l }; });
const radial = smear('radial-blur-fx', (i, p) => {
  const s = num(i.Strength, { value: 0.2, min: 0, max: 1 }), [x, y] = point(i.At, null), centre: [number, number] = [x / 1000, -y / 1000], wide = p.width / p.height;
  return { around: true, centre, way: i.Kind === 'Turn' ? [0, s * 1.5] : [s * 1.2, 0], far: s * 1.5 * Math.hypot(wide / 2 + Math.abs(centre[0]), 0.5 + Math.abs(centre[1])) };
});

// ── Growing ── The largest of 5 places in a row; the next drawing may go 4 times as far without a hole. Along four directions that makes a shape of 8 sides, nearly round.
const GROW = `${HEAD}uniform sampler2D From; uniform vec2 Way; uniform bool Less; void main() { vec4 a = texture(From, uv); for (int i = 0; i < 4; i++) { vec4 b = texture(From, uv + Way * (i < 2 ? float(i) - 2.0 : float(i) - 1.0)); a = Less ? min(a, b) : max(a, b); } ixOut = a; }`;
/** How far each drawing steps, in pixels, to reach `far` to each side. */
export function reach(far: number): number[] { const out: number[] = []; for (let has = 0; far - has > 1e-3 && out.length < 6;) { const o = Math.min((far - has) / 2, Math.max(1, 2 * has)); out.push(o); has += 2 * o; } return out; }
const dilate: Maker<THREE.RawShaderMaterial> = {
  use: full('dilate-fx'), make: ctx => ctx.own(material(ctx, GROW, u('From', 'Way', 'Less'), 'grow')), update() {}, gives: () => null,
  draw(ctx, m, input, into) {
    const p = read(ctx, input.Picture), ok = ready(ctx, m); if (!p) return empty(ctx, into);
    const size = num(input.Size, { value: 12, min: -50, max: 50 }), far = Math.abs(size) / 1000 * p.height * Math.tan(Math.PI / 8), steps = reach(far); // half a side of the shape
    if (!steps.length) return ctx.copy(p.texture, into);
    if (!ok) return;
    let from = p.texture; const all = [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]].flatMap(([x, y]) => steps.map(o => [x! * o / p.width, y! * o / p.height]));
    all.forEach((Way, i) => { const to = i === all.length - 1 ? into : ctx.step(p.width, p.height); run(ctx, set(m, { From: from, Way, Less: size < 0 }), to); from = to.texture; });
  },
};

// ── A shadow ──
const shadow: Maker<{ blur: Blur; lay: THREE.RawShaderMaterial }> = {
  use: full('drop-shadow-fx'), update() {}, gives: () => null,
  make: ctx => ({ blur: blurs(ctx), lay: ctx.own(material(ctx, `${HEAD}uniform sampler2D From; uniform sampler2D Soft; uniform vec2 Move; uniform vec4 Tint; void main() { vec4 c = texture(From, uv); vec2 q = uv - Move, e = step(abs(q - 0.5), vec2(0.5)); float s = texture(Soft, q).a * Tint.a * e.x * e.y; ixGive(c + vec4(Tint.rgb, 1.0) * s * (1.0 - c.a)); }`, u('From', 'Soft', 'Move', 'Tint'), 'shadow')) }),
  draw(ctx, s, input, into) {
    const p = read(ctx, input.Picture), ok = ready(ctx, s.blur.down, s.blur.line, s.blur.up, s.lay); if (!p) return empty(ctx, into);
    const much = num(input.Opacity, { value: 0.6, min: 0, max: 1 }), [x, y] = point(input['Shadow At'], { x: 15, y: 15 }), c = colour(input.Colour, { r: 0, g: 0, b: 0 } satisfies Colour);
    if (much === 0) return ctx.copy(p.texture, into);
    if (!ok) return;
    const soft = ctx.step(p.width, p.height), sigma = num(input.Blur, { value: 15, min: 0, max: 200 }) / 2000 * p.height;
    soften(ctx, s.blur, p, sigma, soft);
    run(ctx, set(s.lay, { From: p.texture, Soft: soft.texture, Move: [x / 1000 * p.height / p.width, -y / 1000], Tint: [...c, much] }), into);
  },
};

// ── Paint ── The filter of Kuwahara (1976) with eight soft sectors, after Papari, Petkov and Campisi (2007): each place takes the colour of the calmest side around it, so borders stay sharp.
const PAINT = `${HEAD}uniform sampler2D From; uniform vec2 Far;
void main() {
  vec4 mid = texture(From, uv), sum = vec4(0.0); float all = 0.0;
  for (int k = 0; k < 8; k++) {
    vec4 m = mid * 0.5, q = mid * mid * 0.5; float w = 0.5;
    for (int r = 0; r < 3; r++) for (int j = 0; j < 3; j++) {
      float a = (float(k) + (float(j) - 1.0) * 0.36 + float(r) * 0.11) * 0.78539816, l = (float(r) + 0.8) / 2.8, much = exp(-1.2 * l * l); vec4 c = textureLod(From, uv + vec2(cos(a), sin(a)) * l * Far, 0.0);
      m += c * much; q += c * c * much; w += much;
    }
    m /= w; q = max(q / w - m * m, 0.0); float calm = 1.0 / (1.0 + pow(400.0 * (q.r + q.g + q.b + q.a), 4.0)); sum += m * calm; all += calm;
  }
  ixGive(sum / max(all, 1e-20));
}`;
const paint: Maker<{ down: THREE.RawShaderMaterial; paint: THREE.RawShaderMaterial }> = {
  use: full('oil-paint-fx'), make: (ctx: Ctx) => ({ down: ctx.own(material(ctx, DOWN, u('From', 'First'), 'half')), paint: ctx.own(material(ctx, PAINT, u('From', 'Far'), 'paint')) }), update() {}, gives: () => null,
  draw(ctx, s, input, into) {
    const p = read(ctx, input.Picture), ok = ready(ctx, s.down, s.paint); if (!p) return empty(ctx, into);
    const far = num(input.Size, { value: 24, min: 0, max: 30 }) / 1000; if (far === 0) return ctx.copy(p.texture, into);
    if (!ok) return;
    // Its 72 places lie 2 pixels apart at most: a large stroke reads a smaller picture, and misses nothing.
    let from = p.texture, w = p.width, h = p.height;
    for (let r = far * h; r > 6; r /= 2) { w = half(w); h = half(h); const t = ctx.step(w, h, HALF); run(ctx, set(s.down, { From: from, First: false }), t); from = t.texture; }
    run(ctx, set(s.paint, { From: from, Far: [Math.max(far, 1 / p.height) * p.height / p.width, Math.max(far, 1 / p.height)] }), into);
  },
};
export const MORE_STEPS = [directional, radial, dilate, shadow, paint] as Maker[];
