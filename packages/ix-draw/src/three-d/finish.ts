// From light to a picture: the scene is drawn in light (half float, premultiplied), here it gets its glow, its sharpness and its look, and is coded for a screen.
import * as THREE from 'three';
import type { Ctx } from '../api.ts';
import { CODING, pass } from '../core/pass.ts';
import type { Look } from './entity.ts';

const HEAD = 'varying vec2 vUv; uniform sampler2D map; uniform vec2 px;', LEVELS = 6;

export class Finish {
  /** The scene, in light, by size: shared by all renderers, which are drawn one after the other. */
  private readonly rooms = new Map<string, { t: THREE.WebGLRenderTarget; used: number; image: number; bytes: number }>();
  private image = 0;
  private readonly bright = pass(`${HEAD} uniform float from; void main() { vec4 c = vec4(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i % 2, i / 2) * 2.0 - 1.0; vec4 s = min(texture2D(map, vUv + o * px * 0.5), 64.0); c += s / (1.0 + max(s.r, max(s.g, s.b))); } c /= 4.0; c.rgb /= max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); float p = max(c.r, max(c.g, c.b)), k = max(from * 0.3, 1e-3), soft = clamp(p - from + k, 0.0, 2.0 * k); soft = soft * soft / (4.0 * k); gl_FragColor = vec4(c.rgb * max(soft, p - from) / max(p, 1e-4), 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() }, from: { value: 1 } });
  private readonly down = pass(`${HEAD} void main() { vec3 c = texture2D(map, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture2D(map, vUv + (vec2(i % 2, i / 2) * 2.0 - 1.0) * px).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() } });
  private readonly up = pass(`${HEAD} uniform float much; void main() { vec3 c = vec3(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(map, vUv + vec2(x, y) * px).rgb * float((2 - abs(x)) * (2 - abs(y))); gl_FragColor = vec4(c / 16.0 * much, 1.0); }`, { map: { value: null }, px: { value: new THREE.Vector2() }, much: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  /** What is out of focus: around each pixel in a spiral; nothing sharp in front runs into what lies behind it. */
  private readonly lens = pass(`${HEAD} uniform sampler2D deep; uniform float near, far, focus, size, aspect; uniform bool flatEye;
float away(vec2 uv) { float d = texture2D(deep, uv).r; return flatEye ? mix(near, far, d) : near * far / (far - d * (far - near)); }
float soft(float z) { return clamp(abs(1.0 - focus / z) * 1.6, 0.0, 1.0) * size; }
void main() { float z0 = away(vUv), r0 = soft(z0); vec4 sum = texture2D(map, vUv); float all = 1.0, a = 0.0;
  for (int i = 1; i <= 48; i++) { a += 2.39996; float r = sqrt(float(i) / 48.0) * size; vec2 at = vUv + vec2(cos(a) / aspect, sin(a)) * r; float z = away(at), s = soft(z); if (z > z0) s = min(s, r0 * 1.5); float w = smoothstep(r - size * 0.08, r + size * 0.04, s) / max(s * s, size * size * 0.02) * size * size; sum += min(texture2D(map, at), 32.0) * w; all += w; }
  gl_FragColor = sum / all; }`, { map: { value: null }, px: { value: new THREE.Vector2() }, deep: { value: null }, near: { value: 1 }, far: { value: 2 }, focus: { value: 1 }, size: { value: 0 }, aspect: { value: 1 }, flatEye: { value: false } });
  private readonly last = pass(`${HEAD} ${CODING} uniform sampler2D glow; uniform float bloom, vignette, grain, contrast, saturation, seed;
float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 c = texture2D(map, vUv);
  if (bloom > 0.0) { vec3 g = texture2D(glow, vUv).rgb * bloom; c.rgb += g; c.a = max(c.a, min(1.0, max(g.r, max(g.g, g.b)))); }
  c.a = clamp(c.a, 0.0, 1.0);
  vec3 x = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
  // What was brighter than a screen comes back into it, with its colour.
  x = toScreen(x / max(1.0, max(x.r, max(x.g, x.b))));
  if (saturation != 1.0) x = max(mix(vec3(dot(x, vec3(0.299, 0.587, 0.114))), x, saturation), 0.0);
  if (contrast != 1.0) x = clamp((x - 0.5) * contrast + 0.5, 0.0, 1.0);
  vec2 m = (vUv - 0.5) * 1.4142; x *= 1.0 - vignette * smoothstep(0.35, 1.05, length(m));
  if (grain > 0.0) x += (dice(gl_FragCoord.xy + seed) - 0.5) * grain * 0.35 * (1.0 - 0.5 * dot(x, vec3(0.333)));
  // Less than half a step: a plain colour stays what it is, and a soft light has no rings.
  x += (dice(gl_FragCoord.xy) - 0.5) * 0.9 / 255.0;
  x = clamp(x, 0.0, 1.0); gl_FragColor = vec4(x * c.a, c.a);
}`, { map: { value: null }, glow: { value: null }, px: { value: new THREE.Vector2() }, bloom: { value: 0 }, vignette: { value: 0 }, grain: { value: 0 }, contrast: { value: 1 }, saturation: { value: 1 }, seed: { value: 0 } });

  room(w: number, h: number, deep: boolean): THREE.WebGLRenderTarget {
    const key = `${w}x${h}${deep}`, now = performance.now();
    let r = this.rooms.get(key);
    if (!r) {
      const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, samples: w * h <= 4.5e6 ? 4 : 0, ...(deep && { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }) });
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
  run(ctx: Ctx, room: THREE.WebGLRenderTarget, look: Look, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, focus: number, into: THREE.WebGLRenderTarget): void {
    const w = into.width, h = into.height;
    let from = room.texture;
    if (look.blur > 0 && room.depthTexture) {
      const t = ctx.step(w, h, { half: true });
      ctx.pass(this.set(this.lens, from, w, h, { deep: room.depthTexture, near: camera.near, far: camera.far, focus: look.focus || focus, size: look.blur * 0.035, aspect: w / h, flatEye: (camera as THREE.OrthographicCamera).isOrthographicCamera === true }), t);
      from = t.texture;
    }
    let glow: THREE.Texture | null = null;
    if (look.bloom > 0) {
      // The same size of glow at every resolution.
      const top = Math.min(h, 1080) / 2, k = top / h, steps = [ctx.step(w * k, top, { half: true })];
      ctx.pass(this.set(this.bright, from, w * k, top, { from: look.from }), steps[0]!);
      for (let i = 1; i < LEVELS; i++) { const p = steps[i - 1]!, t = ctx.step(Math.max(2, p.width / 2), Math.max(2, p.height / 2), { half: true }); ctx.pass(this.set(this.down, p.texture, p.width, p.height), t); steps.push(t); }
      for (let i = LEVELS - 1; i > 0; i--) { const p = steps[i]!; ctx.pass(this.set(this.up, p.texture, p.width, p.height, { much: 1 }), steps[i - 1]!); }
      glow = steps[0]!.texture;
    }
    ctx.pass(this.set(this.last, from, w, h, { glow, bloom: look.bloom * 0.35, vignette: look.vignette, grain: look.grain, contrast: look.contrast, saturation: look.saturation, seed: (ctx.now.seed * 7.13 + Math.floor(ctx.now.t / 40) * 17.7) % 4096 }), into);
    for (const m of [this.lens, this.bright, this.down, this.up, this.last]) for (const u of ['map', 'deep', 'glow']) if (m.uniforms[u]) m.uniforms[u].value = null;
  }
  dispose(): void { for (const r of this.rooms.values()) { r.t.depthTexture?.dispose(); r.t.dispose(); } this.rooms.clear(); for (const m of [this.bright, this.down, this.up, this.lens, this.last]) m.dispose(); }
}
