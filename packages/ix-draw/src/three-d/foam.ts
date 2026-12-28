// The foam that an author lays on a Sea [3D]: FoamRing around what stands in the water, Wake behind a boat, FoamPatch that floats.
// None of them is a thing in the scene. Before the surface is drawn, each is laid flat on the calm water into a sheet of its own, as the camera sees it: how much foam, and how
// pale the water is around it. The surface then looks there and tears it into lace. So it looks the same from above and from the side, and a hundred of them cost one draw.
import * as THREE from 'three';
import type { Value } from '@artlux/ix-contracts';
import type { Maker } from '../api.ts';
import { count, num } from '../core/copies.ts';
import { pass, Passes } from '../core/pass.ts';
import { placed, times, type Foam } from './entity.ts';

/** So many are drawn in one scene. */
export const MOST_FOAM = 4000;
const KINDS = { ring: 0, wake: 1, patch: 2 } as const, over0 = (v: Value | undefined, k: number, or: number) => Math.max(0, num(v, k, or)), share = (v: Value | undefined, k: number, or: number) => Math.min(1, Math.max(0, num(v, k, or))), ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const maker = (use: string, kind: keyof typeof KINDS, much: number, pins: string[], row: (i: Record<string, Value>, k: number) => [number, number, number]): Maker<Foam> => ({
  use: `artlux/${use}@1`, make: () => ({ is: 'foam', stamp: 0, kind: KINDS[kind], count: 0, m: new Float32Array(0), rows: new Float32Array(0) }), gives: s => s,
  update(_, s, i) {
    const n = i.Enabled === false ? 0 : Math.min(MOST_FOAM, count(i, ['Transform', 'Amount', ...pins])); s.count = n;
    if (s.m.length < n * 16) { s.m = new Float32Array(n * 16); s.rows = new Float32Array(n * 4); }
    for (let k = 0; k < n; k++) { s.m.set(placed(i.Transform, k) ?? ONE, k * 16); s.rows.set([...row(i, k), share(i.Amount, k, much)], k * 4); }
  },
});
export const foams = [
  maker('foam-ring', 'ring', 0.8, ['Radius', 'Width', 'Streak'], (i, k) => [over0(i.Radius, k, 50), over0(i.Width, k, 30), over0(i.Streak, k, 150)]),
  maker('wake', 'wake', 0.8, ['Length', 'Width', 'Spread'], (i, k) => [over0(i.Length, k, 600), over0(i.Width, k, 80), share(i.Spread, k, 0.3)]),
  maker('foam-patch', 'patch', 0.6, ['Size X', 'Size Z'], (i, k) => [over0(i['Size X'], k, 300) / 2, over0(i['Size Z'], k, 200) / 2, 0]),
];

/** What the stage has found: the foam, and the places of the groups around it. */
export interface Laid { of: Foam; over: { m: Float32Array; count: number } | null }

/** For the surface: foam from an amount of 0 to 1. A little of it is lace with holes, much of it is nearly closed. Where its cells are smaller than a pixel only their mean is left. */
export const LACE = `uniform sampler2D foamed;
vec2 laidOn(vec3 at) { vec4 c = onto * vec4(at.x, level, at.z, 1.0); return texture2D(foamed, c.xy / c.w * 0.5 + 0.5).rg; }
vec2 froth(vec2 p, float much) {
  vec2 q = p * 20.0; q += 1.5 * vec2(soft(q * 0.31 + tick * vec2(4.0, -3.0)), soft(q * 0.31 + 50.0 - tick * vec2(3.0, 5.0))) + 0.5 * vec2(soft(q * 1.3 - tick * vec2(9.0, 4.0)), soft(q * 1.3 + 90.0 + tick * vec2(5.0, 8.0)));
  float n = 0.0, a = 0.46, all = 0.0; mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) { float see = 1.0 - smoothstep(0.3, 1.0, max(length(dFdx(q)), length(dFdy(q)))), x = soft(q); n += a * mix(0.62, 1.0 - abs(x * 2.0 - 1.0), see); all += a; a *= 0.66; q = r * q * 2.03 + 11.0; }
  // From near, as behind a small boat, finer lace yet: only where it can be seen, so nothing changes from further away.
  for (int i = 0; i < 3; i++) { float see = 1.0 - smoothstep(0.3, 1.0, max(length(dFdx(q)), length(dFdy(q)))); if (see > 0.0) { n += a * see * (1.0 - abs(soft(q) * 2.0 - 1.0)); all += a * see; } a *= 0.66; q = r * q * 2.03 + 11.0; }
  n /= all; return vec2(smoothstep(1.0 - much * 1.02, 1.3 - much * 0.8, n + 0.1), n);
}
`;

/** One sheet of half the size for all of them. */
export class FoamSheet {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private where!: THREE.InstancedBufferAttribute; private how!: THREE.InstancedBufferAttribute;
  private sheet: THREE.WebGLRenderTarget | null = null;
  readonly wind = new THREE.Vector2(1, 0); private readonly eye = new THREE.Camera(); private readonly m = new Float32Array(16);
  constructor(head: string, own: Record<string, THREE.IUniform>) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.widen(g, 16);
    const more = { ...own, wind: { value: this.wind }, one: { value: 1 } };
    this.mesh = new THREE.Mesh(g, pass(`${head} varying vec2 p; varying vec4 kept; varying vec4 more; uniform float one;
void main() {
  float kind = floor(more.x + 0.5), seed = more.y, lift = more.z, unit = more.w, much = kept.w, thick = 0.0, halo = 0.0;
  if (kind == 0.0) {
    // Around a thing: broader and narrower along the ring, and more of it while a crest goes by. It tails off down the wind.
    float l = length(p), d = l - kept.x, n = soft(p / max(l, 1e-4) * 1.9 + seed + tick * vec2(5.0, -3.0)) * 0.65 + soft(p / max(l, 1e-4) * 5.3 + seed * 1.7 - tick * vec2(7.0, 6.0)) * 0.35;
    float wide = max(kept.y * (0.35 + 1.3 * n) * (0.7 + 0.6 * lift), unit * 1.3); thick = pow(1.0 - clamp(d / (wide * 1.8), 0.0, 1.0), 1.3); halo = 1.0 - smoothstep(0.0, kept.y * 4.0 + unit, d);
    if (kept.z > 0.0 && p.x > 0.0) { float s = p.x / (kept.x + kept.z), side = p.y + (soft(vec2(p.x / (kept.x * 3.0 + 1.0) - tick * 6.0, seed)) - 0.5) * kept.x * 1.6 * s, half_ = (kept.x + kept.y * 0.5) * (1.0 + 0.7 * s) + unit; float tail = (1.0 - smoothstep(half_ * 0.35, half_, abs(side))) * pow(max(1.0 - s, 0.0), 1.4); thick = max(thick, tail * 0.72); halo = max(halo, tail); }
  } else if (kind == 1.0) {
    // Behind a boat: two arms that open, and the churned water between them.
    float half_ = kept.y * 0.5, back_ = half_ - p.x, s = back_ / (kept.x + half_), side = abs(p.y), n = soft(vec2(p.x / (kept.y * 0.35 + 1e-3) + tick * 4.0, p.y > 0.0 ? seed : seed + 40.0));
    if (s > 0.0 && s < 1.0) { float gone = pow(1.0 - s, 1.3), arm = half_ * min(1.0, back_ / half_) + max(back_ - half_, 0.0) * kept.z, band = max(kept.y * 0.12 + back_ * 0.035, unit), e = (side - arm) / band; thick = exp(-e * e) * gone * (0.5 + 0.7 * n);
      float after = smoothstep(0.0, half_, back_ - half_), churn = (1.0 - smoothstep(0.35, 1.0, side / (half_ * (0.8 + 0.9 * s) + unit))) * after; thick = max(thick, churn * pow(1.0 - s, 0.9) * 0.85); halo = max(churn, exp(-e * e)) * gone; }
  } else {
    vec2 q = p / max(kept.xy, vec2(1e-3)); float r = length(q) + (soft(q * 1.7 + seed + tick) - 0.5) * 0.8 + (soft(q * 4.3 + seed - tick * 2.0) - 0.5) * 0.35; thick = (1.0 - smoothstep(0.25, 1.0, r)) * 0.85; halo = thick * 0.7;
  }
  gl_FragColor = vec4(clamp(thick, 0.0, 1.0) * much, clamp(halo, 0.0, 1.0) * much, 0.0, 1.0);
}`, more, { vertexShader: `${head} attribute vec4 where, how; uniform vec2 wind; uniform float one; varying vec2 p; varying vec4 kept; varying vec4 more;
void main() {
  float kind = floor(where.w + 0.5); vec2 mid = where.xy, way = kind == 0.0 ? wind : vec2(cos(where.z), sin(where.z)); vec4 c = onto * vec4(mid.x, level, mid.y, 1.0); float unit = one * abs(c.w), pad = unit * 3.0; vec2 low, high;
  if (kind == 0.0) { float r = how.x + how.y * 5.0 + pad; low = vec2(-r); high = vec2(max(r, how.x + how.z), r); }
  else if (kind == 1.0) { float r = how.y * 1.6 + how.x * (how.z + 0.12) + pad; low = vec2(-how.x - pad, -r); high = vec2(how.y + pad, r); }
  else { low = -how.xy * 1.7 - pad; high = -low; }
  p = mix(low, high, position.xy); kept = how; more = vec4(kind, dice(floor(mid)) * 200.0, clamp(0.5 + waveAt(mid).x / max(tall, 1e-3), 0.0, 1.0), unit);
  vec2 at = mid + way * p.x + vec2(-way.y, way.x) * p.y; gl_Position = onto * vec4(at.x, level, at.y, 1.0); gl_Position.z = 0.0;
}`, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    this.mesh.frustumCulled = false; this.mesh.matrixWorldAutoUpdate = false;
  }
  /** On the card a list cannot grow: a longer one is another one. */
  private widen(g: THREE.InstancedBufferGeometry, n: number): void { g.dispose(); g.setAttribute('where', this.where = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('how', this.how = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); }
  private passes: Passes | null = null;
  ready(r: THREE.WebGLRenderer): boolean { return (this.passes ??= new Passes(r)).ready([this.mesh.material], this.mesh); }
  /** Null: there is none. `onto` and the waves of the Sea stand in the uniforms already. */
  run(r: THREE.WebGLRenderer, all: readonly Laid[], camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, w: number, h: number): THREE.Texture | null {
    let n = 0; for (const l of all) n += l.of.count * (l.over?.count ?? 1); n = Math.min(n, MOST_FOAM); if (!n) return null;
    const g = this.mesh.geometry; let at = 0; if (this.where.array.length < n * 4) this.widen(g, Math.ceil(n * 1.25));
    for (const { of, over } of all) for (let a = 0; a < (over?.count ?? 1); a++) for (let k = 0; k < of.count && at < n; k++) {
      let m: Float32Array = of.m, o = k * 16; if (over) { times(this.m, 0, over.m, a * 16, of.m, o); m = this.m; o = 0; }
      const x = Math.hypot(m[o]!, m[o + 1]!, m[o + 2]!), z = Math.hypot(m[o + 8]!, m[o + 9]!, m[o + 10]!), j = k * 4, ring = of.kind === 0, wake = of.kind === 1;
      this.where.setXYZW(at, m[o + 12]!, m[o + 14]!, Math.atan2(m[o + 2]!, m[o]!), of.kind);
      this.how.setXYZW(at, of.rows[j]! * x, of.rows[j + 1]! * (ring ? x : z), wake ? of.rows[j + 2]! : of.rows[j + 2]! * x, of.rows[j + 3]!); at++;
    }
    g.instanceCount = at; this.where.needsUpdate = this.how.needsUpdate = true;
    this.mesh.material.uniforms.one!.value = 2 / (camera.projectionMatrix.elements[5]! * h);
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1);
    if (this.sheet?.width !== W || this.sheet.height !== H) { this.sheet?.dispose(); this.sheet = new THREE.WebGLRenderTarget(W, H, { format: THREE.RGFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false }); }
    const was = r.getRenderTarget(), auto = r.autoClear, c = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(); r.autoClear = false; r.setRenderTarget(this.sheet); r.setClearColor(0, 0);
    try { r.clear(true, false, false); r.render(this.mesh, this.eye); } finally { r.setClearColor(c, alpha); r.setRenderTarget(was); r.autoClear = auto; }
    return this.sheet.texture;
  }
  dispose(): void { this.sheet?.dispose(); this.passes?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
