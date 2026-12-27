// From light to a picture: the scene is drawn in light (half float, premultiplied), here it gets its glow, its sharpness and its look, and is coded for a screen.
import * as THREE from 'three';
import type { Ctx } from '../api.ts';
import { CODING, pass } from '../core/pass.ts';
import type { Look, Sea } from './entity.ts';
import { Dots, type Hanging } from './particle-dots.ts';
import { Shade } from './shade.ts';
import { SeaPass, type Day } from './sea.ts';
import { DICE, Enlarge } from './enlarge.ts';

const HEAD = 'varying vec2 vUv; uniform sampler2D map; uniform vec2 px;', LEVELS = 6, WHITE = new THREE.Vector3();
/** The light of the picture, warmer or colder, and as bright as before. */
const warm = (v: number, to: THREE.Vector3): THREE.Vector3 => { to.set(2 ** (v * 0.45), 1, 2 ** (-v * 0.6)); return to.divideScalar(to.x * 0.2126 + 0.7152 + to.z * 0.0722); };
/** As a film takes light in: very bright becomes white slowly, with less and less colour (AgX by Troy Sobotka, as it is in three.js), and with a little more contrast than it has by itself. */
const FILM = `${THREE.ShaderChunk.tonemapping_pars_fragment.slice(THREE.ShaderChunk.tonemapping_pars_fragment.indexOf('const mat3 LINEAR_REC2020_TO_LINEAR_SRGB'), THREE.ShaderChunk.tonemapping_pars_fragment.indexOf('vec3 AgXToneMapping'))}
vec3 filmed(vec3 c) {
  const mat3 IN = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859), OUT = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
  c = IN * (LINEAR_SRGB_TO_LINEAR_REC2020 * max(c, 0.0)); c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); c = agxDefaultContrastApprox(c);
  c = pow(max(c, 0.0), vec3(1.35)); c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.35), 0.0);
  return clamp(LINEAR_REC2020_TO_LINEAR_SRGB * pow(max(OUT * c, 0.0), vec3(2.2)), 0.0, 1.0);
}`;

/** The setting Edges of the Renderer [3D]. */
export type Edges = 'Automatic' | 'Fast' | 'Best';

export class Finish {
  /** The scene, in light, by size: shared by all renderers, which are drawn one after the other. */
  private readonly rooms = new Map<string, { t: THREE.WebGLRenderTarget; used: number; image: number; bytes: number }>();
  private image = 0; readonly water = new SeaPass(); readonly dots = new Dots();
  private readonly bright = pass(`${HEAD} uniform float from; void main() { vec4 c = vec4(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i % 2, i / 2) * 2.0 - 1.0; vec4 s = min(texture2D(map, vUv + o * px * 0.5), 64.0); c += s / (1.0 + max(s.r, max(s.g, s.b))); } c /= 4.0; c.rgb /= max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); float p = max(c.r, max(c.g, c.b)), k = max(from * 0.3, 1e-3), soft = clamp(p - from + k, 0.0, 2.0 * k); soft = soft * soft / (4.0 * k); gl_FragColor = vec4(c.rgb * max(soft, p - from) / max(p, 1e-4), 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() }, from: { value: 1 } });
  private readonly down = pass(`${HEAD} void main() { vec3 c = texture2D(map, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture2D(map, vUv + (vec2(i % 2, i / 2) * 2.0 - 1.0) * px).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() } });
  private readonly up = pass(`${HEAD} uniform float much; void main() { vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(map, vUv + vec2(x, y) * px).rgb * float((2 - abs(x)) * (2 - abs(y))); gl_FragColor = vec4(c / 16.0 * much, 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() }, much: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  /** What is out of focus: around each pixel in a spiral; nothing sharp in front runs into what lies behind it. */
  private readonly lens = pass(`${HEAD} uniform sampler2D deep; uniform float near, far, focus, size, aspect; uniform bool flatEye;
uniform sampler2D clear; uniform bool clears;
float away(vec2 uv) { float d = texture2D(deep, uv).r; if (clears) d = min(d, texture2D(clear, uv).r); return flatEye ? mix(near, far, d) : near * far / (far - d * (far - near)); }
float soft(float z) { return clamp(abs(1.0 - focus / z) * 1.6, 0.0, 1.0) * size; }
void main() { float z0 = away(vUv), r0 = soft(z0); vec4 sum = texture2D(map, vUv); float all = 1.0, a = 0.0;
  for (int i = 1; i <= 48; i++) { a += 2.39996; float r = sqrt(float(i) / 48.0) * size; vec2 at = vUv + vec2(cos(a) / aspect, sin(a)) * r; float z = away(at), s = soft(z); if (z > z0) s = min(s, r0 * 1.5); float w = smoothstep(r - size * 0.08, r + size * 0.04, s) / max(s * s, size * size * 0.02) * size * size; sum += min(texture2D(map, at), 32.0) * w; all += w; }
  gl_FragColor = sum / all; }`, { map: { value: null }, px: { value: new THREE.Vector2() }, deep: { value: null }, clear: { value: null }, clears: { value: false }, near: { value: 1 }, far: { value: 2 }, focus: { value: 1 }, size: { value: 0 }, aspect: { value: 1 }, flatEye: { value: false } });
  /** For a picture without samples: each stair is found by its two ends, and its pixels take of their neighbour what a slanted line would have covered (after FXAA). What is brighter than a screen counts as white, so that its edge is smooth too. */
  private readonly edge = pass(`${HEAD}
uniform float film; float lum(vec4 c) { return dot(sqrt(film > 0.0 ? c.rgb / (c.rgb + 0.5) : clamp(c.rgb, 0.0, 1.0)), vec3(0.299, 0.587, 0.114)) + c.a; }
float at(vec2 uv) { return lum(textureLod(map, uv, 0.0)); }
void main() {
  vec4 c = textureLod(map, vUv, 0.0); gl_FragColor = c;
  float m = lum(c), n = at(vUv + vec2(0.0, px.y)), s = at(vUv - vec2(0.0, px.y)), e = at(vUv + vec2(px.x, 0.0)), w = at(vUv - vec2(px.x, 0.0));
  float top = max(m, max(max(n, s), max(e, w))), range = top - min(m, min(min(n, s), min(e, w)));
  if (range < max(0.04, (top - c.a) * 0.1)) return;
  float ne = at(vUv + px), sw = at(vUv - px), nw = at(vUv + vec2(-px.x, px.y)), se = at(vUv + vec2(px.x, -px.y));
  bool flat_ = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e) >= abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m) + abs(sw + se - 2.0 * s);
  float a = flat_ ? s : w, b = flat_ ? n : e, da = abs(a - m), db = abs(b - m); bool down = da >= db;
  vec2 over = (flat_ ? vec2(0.0, px.y) : vec2(px.x, 0.0)) * (down ? -1.0 : 1.0), along = flat_ ? vec2(px.x, 0.0) : vec2(0.0, px.y);
  float mid = 0.5 * (m + (down ? a : b)), stop = 0.25 * max(da, db), far1 = 0.0, far2 = 0.0, l1 = 0.0, l2 = 0.0, k = 0.0; bool end1 = false, end2 = false;
  for (int i = 0; i < 12; i++) {
    k += i < 5 ? 1.0 : i < 9 ? 2.0 : 4.0;
    if (!end1) { far1 = k; vec2 p = vUv - along * k; l1 = 0.5 * (at(p) + at(p + over)) - mid; end1 = abs(l1) >= stop; }
    if (!end2) { far2 = k; vec2 p = vUv + along * k; l2 = 0.5 * (at(p) + at(p + over)) - mid; end2 = abs(l2) >= stop; }
    if (end1 && end2) break;
  }
  float near = min(far1, far2), l = far1 < far2 ? l1 : l2, much = (l < 0.0) != (m < mid) ? 0.5 - near / (far1 + far2) : 0.0;
  // One bright pixel alone, or a line as thin: softened by its neighbour. A straight edge stays as it is.
  float all = clamp(1.45 * abs((2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0 - m) / range - 0.45, 0.0, 1.0); all = all * all * (3.0 - 2.0 * all);
  much = max(much, all);
  vec4 o = textureLod(map, vUv + over, 0.0); float p = (1.0 - much) / max(1.0, film + max(c.r, max(c.g, c.b))), q = much / max(1.0, film + max(o.r, max(o.g, o.b)));
  gl_FragColor = vec4((c.rgb * p + o.rgb * q) / (p + q), mix(c.a, o.a, much));
}`, { map: { value: null }, px: { value: new THREE.Vector2() }, film: { value: 0 } });
  private readonly shade = new Shade(); private readonly enlarge = new Enlarge();
  private readonly last = pass(`${HEAD} ${CODING} ${FILM} uniform sampler2D glow; uniform vec3 white; uniform bool film; uniform float bloom, vignette, grain, contrast, saturation, seed, noise;
${DICE}
void main() {
  vec4 c = texture2D(map, vUv);
  if (bloom > 0.0) { vec3 g = texture2D(glow, vUv).rgb * bloom; c.rgb += g; c.a = max(c.a, min(1.0, max(g.r, max(g.g, g.b)))); }
  c.a = clamp(c.a, 0.0, 1.0);
  vec3 x = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
  // What was brighter than a screen comes back into it, with its colour.
  x *= white; x = toScreen(film ? filmed(x) : x / max(1.0, max(x.r, max(x.g, x.b))));
  if (saturation != 1.0) x = max(mix(vec3(dot(x, vec3(0.299, 0.587, 0.114))), x, saturation), 0.0);
  if (contrast != 1.0) x = clamp((x - 0.5) * contrast + 0.5, 0.0, 1.0);
  vec2 m = (vUv - 0.5) * 1.4142; x *= 1.0 - vignette * smoothstep(0.35, 1.05, length(m));
  if (grain > 0.0) x += (dice(gl_FragCoord.xy + seed) - 0.5) * grain * 0.35 * (1.0 - 0.5 * dot(x, vec3(0.333)));
  // Less than half a step: a plain colour stays what it is, and a soft light has no rings.
  x += (dice(gl_FragCoord.xy) - 0.5) * noise / 255.0;
  x = clamp(x, 0.0, 1.0); gl_FragColor = vec4(x * c.a, c.a);
}`, { map: { value: null }, glow: { value: null }, px: { value: new THREE.Vector2() }, white: { value: new THREE.Vector3(1, 1, 1) }, film: { value: false }, bloom: { value: 0 }, vignette: { value: 0 }, grain: { value: 0 }, contrast: { value: 1 }, saturation: { value: 1 }, seed: { value: 0 }, noise: { value: 0.9 } });

  /** `whole`: the pixels of the picture that comes of it. The samples go by them: a 4K picture that is drawn smaller for a small card must not get four samples for that.
   *  Four samples for each pixel, as `edges` wants it. 4K with them is 460 MB, and much to do for a small card: there a pass smooths the edges, unless the author asks for the best. */
  room(w: number, h: number, deep: boolean, edges: Edges = 'Automatic', whole = w * h): THREE.WebGLRenderTarget {
    const samples = edges === 'Best' || edges !== 'Fast' && whole <= 4.5e6 ? 4 : 0, key = `${w}x${h}${deep}${samples}`, now = performance.now();
    let r = this.rooms.get(key);
    if (!r) {
      const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, samples, ...(deep && { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }) });
      // three.js then does its tones in the materials, as for a canvas: so a flat colour can stay exactly itself.
      (t as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
      this.rooms.set(key, r = { t, used: now, image: 0, bytes: w * h * (8 * (t.samples + 1) + 4 * (t.samples + +deep)) });
    }
    r.used = now; r.image = this.image; this.rooms.delete(key); this.rooms.set(key, r); // The last used stands last.
    return r.t;
  }
  /** After each image: what it did not need stays for a while, but not much of it. */
  end(): void {
    const now = performance.now(); let left = 0; for (const x of this.rooms.values()) if (x.image !== this.image) left += x.bytes;
    for (const [k, x] of this.rooms) if (x.image !== this.image && (left > 128e6 || now - x.used > 5000)) { left -= x.bytes; x.t.depthTexture?.dispose(); x.t.dispose(); this.rooms.delete(k); }
    this.image++;
  }
  private set(m: THREE.ShaderMaterial, from: THREE.Texture, w: number, h: number, more: Record<string, unknown> = {}): THREE.ShaderMaterial { const u = m.uniforms; u.map!.value = from; (u.px!.value as THREE.Vector2).set(1 / w, 1 / h); for (const [k, v] of Object.entries(more)) u[k]!.value = v; return m; }
  /** Are all the shaders there that `run` will want? All are asked for, so the driver makes them beside each other. */
  ready(ctx: Ctx, look: Look, room: THREE.WebGLRenderTarget, sea: Sea | null, dots: boolean): boolean {
    const l: THREE.Material[] = [this.last]; if (ctx.smaller) l.push(...this.enlarge.steps); /* Before they are needed: then the driver would hold up the picture. */ if (!room.samples || sea) l.push(this.edge); if (look.shade > 0) l.push(...this.shade.steps); if (look.blur > 0) l.push(this.lens); if (look.bloom > 0) l.push(this.bright, this.down, this.up);
    const all = [ctx.passes(l), !sea || this.water.ready(ctx, sea.real), !dots || this.dots.ready(ctx)]; return all.every(Boolean);
  }
  run(ctx: Ctx, room: THREE.WebGLRenderTarget, look: Look, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, focus: number, into: THREE.WebGLRenderTarget, sea: Sea | null = null, day: Day | null = null, clouds: { all: readonly Hanging[]; fog: THREE.Fog | null; exposure: number } | null = null, clear: THREE.Texture | null = null): void {
    // The room may be smaller than the picture: then all is done at its size, and enlarged at the end.
    const w = room.width, h = room.height, small = w !== into.width || h !== into.height;
    let from = room.texture;
    const smooth = (x: THREE.Texture) => { const t = ctx.step(w, h, { half: true }); ctx.pass(this.set(this.edge, x, w, h, { film: +look.film }), t); return t.texture; };
    // Before the water: its depth is the one of the things in it.
    if (look.shade > 0 && room.depthTexture) from = this.shade.run(ctx, from, room.depthTexture, camera, w, h, look.shade, look.reach);
    const next = (t: THREE.Texture): void => { if (from !== t) ctx.done(from); from = t; };
    if (sea && day && room.depthTexture) next(this.water.run(ctx, sea, from, room.depthTexture, camera, w, h, day, smooth));
    if (!room.samples || sea) next(smooth(from));
    if (look.blur > 0 && room.depthTexture) {
      const t = ctx.step(w, h, { half: true });
      ctx.pass(this.set(this.lens, from, w, h, { deep: room.depthTexture, clear, clears: !!clear, near: camera.near, far: camera.far, focus: look.focus || focus, size: look.blur * 0.035, aspect: w / h, flatEye: (camera as THREE.OrthographicCamera).isOrthographicCamera === true }), t);
      next(t.texture);
    }
    if (clouds?.all.length && room.depthTexture) { const t = ctx.step(w, h, { half: true }); ctx.copy(from, t); this.dots.run(ctx, clouds.all, t, room.depthTexture, camera, look, focus, sea, clouds.fog, clouds.exposure); next(t.texture); }
    let glow: THREE.Texture | null = null;
    if (look.bloom > 0) {
      // The same size of glow at every resolution.
      const top = Math.min(into.height, 1080) / 2, wide = into.width * top / into.height, steps = [ctx.step(wide, top, { half: true })];
      ctx.pass(this.set(this.bright, from, wide, top, { from: look.from }), steps[0]!);
      for (let i = 1; i < LEVELS; i++) { const p = steps[i - 1]!, t = ctx.step(Math.max(2, p.width / 2), Math.max(2, p.height / 2), { half: true }); ctx.pass(this.set(this.down, p.texture, p.width, p.height), t); steps.push(t); }
      for (let i = LEVELS - 1; i > 0; i--) { const p = steps[i]!; ctx.pass(this.set(this.up, p.texture, p.width, p.height, { much: 1 }), steps[i - 1]!); }
      glow = steps[0]!.texture;
    }
    const seed = (ctx.now.seed * 7.13 + Math.floor(ctx.now.t / 40) * 17.7) % 4096, end = small ? ctx.step(w, h, { half: true }) : into;
    ctx.pass(this.set(this.last, from, w, h, { glow, bloom: look.bloom * 0.35, vignette: look.vignette, grain: small ? 0 : look.grain, noise: small ? 0 : 0.9, contrast: look.contrast, saturation: look.saturation, film: look.film, white: warm(look.warmth, WHITE), seed }), end);
    if (small) this.enlarge.run(ctx, end.texture, into, look.grain, seed);
    for (const m of [this.edge, this.lens, this.bright, this.down, this.up, this.last]) for (const u of ['map', 'deep', 'clear', 'glow']) if (m.uniforms[u]) m.uniforms[u].value = null;
  }
  dispose(): void { for (const r of this.rooms.values()) { r.t.depthTexture?.dispose(); r.t.dispose(); } this.rooms.clear(); this.water.dispose(); this.dots.dispose(); this.shade.dispose(); this.enlarge.dispose(); for (const m of [this.edge, this.bright, this.down, this.up, this.lens, this.last]) m.dispose(); }
}
