// What remembers: a node keeps pictures of its own between two images. They belong to one run of the node, so a block that starts again begins with nothing, and two copies share nothing.
import type * as THREE from 'three';
import type { Ctx, Maker } from '../api.ts';
import { set, SPLINE, u } from './filters.ts';
import { full } from './fx.ts';
import { colour, empty, HEAD, material, nothing, num, read, ready, run } from './pass.ts';

/** `fine`: whole floats, read place by place; else half floats. */
const own = (ctx: Ctx, fine: boolean): THREE.WebGLRenderTarget => { const T = ctx.three, f = fine ? T.NearestFilter : T.LinearFilter; return ctx.own(new T.WebGLRenderTarget(1, 1, { type: fine ? T.FloatType : T.HalfFloatType, colorSpace: T.NoColorSpace, depthBuffer: false, minFilter: f, magFilter: f })); };

// ── FrameDifference ── Against a slow memory of the picture and not against the image before: that would be another result at 30 images a second than at 60.
interface Memory { none: THREE.Texture; keep: THREE.RawShaderMaterial; show: THREE.RawShaderMaterial; now: THREE.WebGLRenderTarget; before: THREE.WebGLRenderTarget; t: number }
const difference: Maker<Memory> = {
  use: full('frame-difference-fx'), moves: true, update() {}, gives: () => null,
  make: ctx => ({ none: nothing(ctx), now: own(ctx, false), before: own(ctx, false), t: NaN,
    keep: ctx.own(material(ctx, `${HEAD}uniform sampler2D From; uniform sampler2D Before; uniform float New; void main() { ixOut = mix(texture(Before, uv), texture(From, uv), New); }`, u('From', 'Before', 'New'), 'keep')),
    // Five places around, or the noise of a camera would be seen as points.
    show: ctx.own(material(ctx, `${HEAD}uniform sampler2D From; uniform sampler2D Before; uniform float Low; uniform bool White;
float far(vec2 p) { vec4 d = abs(texture(From, p) - texture(Before, p)); return max(max(d.r, d.g), max(d.b, d.a)); }
void main() { vec2 d = vec2(resolution.y / resolution.x, 1.0) * 0.002; float m = far(uv) * 0.4 + 0.15 * (far(uv + d) + far(uv - d) + far(uv + vec2(d.x, -d.y)) + far(uv + vec2(-d.x, d.y))); m = smoothstep(Low * 0.7, Low * 1.3 + 0.004, m); vec4 c = texture(From, uv); ixGive(White ? vec4(vec3(m * c.a), c.a) : c * m); }`, u('From', 'Before', 'Low', 'White'), 'moved')) }),
  draw(ctx, s, input, into) {
    const t = ctx.now.t, p = read(ctx, input.Picture), ok = ready(ctx, s.keep, s.show);
    if (!p) { s.t = NaN; return empty(ctx, into); }
    if (!ok) return;
    const fresh = !(t >= s.t) || into.width !== s.now.width || into.height !== s.now.height, memory = num(input.Memory, { value: 0.3, min: 0, max: 60 }) * 1000;
    if (fresh) { for (const x of [s.now, s.before]) { x.setSize(into.width, into.height); ctx.copy(p.texture, x); } }
    else if (t !== s.t) { [s.now, s.before] = [s.before, s.now]; run(ctx, set(s.keep, { From: p.texture, Before: s.before.texture, New: memory > 0 ? 1 - Math.exp((s.t - t) / memory) : 1 }), s.now); }
    s.t = t;
    // `before` is what was remembered until this image.
    run(ctx, set(s.show, { From: p.texture, Before: s.before.texture, Low: num(input.From, { value: 0.1, min: 0, max: 1 }), White: input.Show !== 'Picture' }), into);
  },
};

// ── ReactionDiffusion ── The model of Gray and Scott (1984), with the numbers for its patterns after Pearson (1993). On a small sheet of its own, so it grows the same at every size of the picture.
const KINDS: Record<string, [feed: number, kill: number]> = { Coral: [0.0545, 0.062], Worms: [0.046, 0.063], Spots: [0.03, 0.062], Maze: [0.029, 0.057] };
/** Cells of the sheet for one step of the pattern, steps a second at Speed 1, steps in one image at most, and how many it is ahead when it begins: the first seconds would show nothing. */
const STEP = 11, RATE = 600, MOST = 30, AHEAD = 900;
interface Sheet { none: THREE.Texture; sow: THREE.RawShaderMaterial; grow: THREE.RawShaderMaterial; show: THREE.RawShaderMaterial; now: THREE.WebGLRenderTarget; before: THREE.WebGLRenderTarget; t: number; left: number; step: number; as: string }
const growth: Maker<Sheet> = {
  use: full('reaction-diffusion-fx'), moves: true, update() {}, gives: () => null,
  make: ctx => ({ none: nothing(ctx), now: own(ctx, true), before: own(ctx, true), t: NaN, left: 0, step: 0, as: '',
    sow: ctx.own(material(ctx, `${HEAD}void main() { vec2 p = uv * resolution / 20.0; ivec2 c = ivec2(floor(p)); vec3 r = ixRandom(ivec3(c, 5)); float on = step(length(fract(p) - 0.35 - 0.3 * r.xy), 0.3) * step(0.35, r.z); ixOut = vec4(1.0 - 0.5 * on, 0.5 * on, 0.0, 1.0); }`, {}, 'sow')),
    grow: ctx.own(material(ctx, `${HEAD}uniform sampler2D Before; uniform sampler2D Where; uniform bool Has; uniform vec2 Food; uniform int Turn; // 0: nothing is sown in this step
vec2 get(ivec2 p) { ivec2 n = textureSize(Before, 0); return texelFetch(Before, (p + n) % n, 0).xy; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); const ivec2 o = ivec2(1, 0); vec2 a = get(p), l = 0.2 * (get(p + o) + get(p - o) + get(p + o.yx) + get(p - o.yx)) + 0.05 * (get(p + o.xx) + get(p - o.xx) + get(p + ivec2(1, -1)) + get(p + ivec2(-1, 1))) - a;
  float g = 1.0; if (Has) { vec4 w = texture(Where, uv); g = clamp(ixGrey(w.rgb), 0.0, 1.0); }
  // Where the picture became bright, something has to begin: a few drops, now and then.
  float r = a.x * a.y * a.y, seed = 0.0; if (Has && Turn > 0 && g > 0.5 && a.y < 0.02 && length(vec2(p % 14) - 6.5) < 6.0) seed = 0.5 * step(0.9985, ixRandom(ivec3(p / 14, Turn)).x);
  ixOut = vec4(clamp(a + vec2(l.x - r + Food.x * (1.0 - a.x), 0.5 * l.y + r - (Food.x + Food.y + 0.03 * (1.0 - smoothstep(0.2, 0.6, g))) * a.y + seed), 0.0, 1.0), 0.0, 1.0);
}`, u('Before', 'Where', 'Has', 'Food', 'Turn'), 'react')),
    // To half floats first: whole floats cannot be read softly on every card.
    show: ctx.own(material(ctx, `${HEAD}${SPLINE}uniform sampler2D From; uniform bool Last; uniform vec3 A; uniform vec3 B; void main() { if (!Last) { ixOut = texelFetch(From, ivec2(gl_FragCoord.xy), 0); return; } float v = spline(From, uv).y, w = max(0.05, 0.7 * fwidth(v)); ixGive(vec4(mix(A, B, smoothstep(0.17 - w, 0.17 + w, v)), 1.0)); }`, u('From', 'Last', 'A', 'B'), 'grown')) }),
  draw(ctx, s, input, into) {
    if (!ready(ctx, s.sow, s.grow, s.show)) return;
    const t = ctx.now.t, scale = num(input.Scale, { value: 24, min: 4, max: 60 }), h = Math.round(scale * STEP), w = Math.min(4096, Math.max(8, Math.round(h * into.width / into.height))), p = read(ctx, input.Picture), as = `${w} ${h} ${String(input.Kind)}`, Food = KINDS[String(input.Kind)] ?? KINDS.Coral!;
    if (!(t >= s.t) || s.as !== as) { for (const x of [s.now, s.before]) x.setSize(w, h); run(ctx, s.sow, s.now); s.left = AHEAD; s.step = 0; s.as = as; s.t = t; } else s.left += Math.min(200, t - s.t) / 1000 * RATE * num(input.Speed, { value: 1, min: 0, max: 4 });
    if (t !== s.t || s.left === AHEAD) for (let i = Math.min(MOST, Math.floor(s.left)); i > 0; i--) { [s.now, s.before] = [s.before, s.now]; run(ctx, set(s.grow, { Before: s.before.texture, Where: p?.texture ?? s.none, Has: !!p, Food, Turn: s.step++ % 20 ? 0 : s.step }), s.now); s.left--; }
    s.t = t;
    const soft = ctx.step(w, h, { half: true }), A = colour(input['Colour A'], { r: 0, g: 0, b: 0 }), B = colour(input['Colour B'], { r: 1, g: 1, b: 1 });
    run(ctx, set(s.show, { From: s.now.texture, Last: false, A, B }), soft); run(ctx, set(s.show, { From: soft.texture, Last: true, A, B }), into);
  },
};
export const LIVING = [difference, growth] as Maker[];
