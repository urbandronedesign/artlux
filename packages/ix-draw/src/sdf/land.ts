// Land without an edge, as a thing of the scene. Pictures of its height lie around the eye (land-pictures.ts); a net of squares, fine near and coarse far away, takes its height from them, so
// edges, depth, the shadows of all lamps, fog and water are those of every other mesh. Its own long shadow, of a mountain over a valley, is walked through the same pictures: no shadow picture reaches so far.
// Nothing trembles far from the start: the land counts its places in whole steps, and what goes to the card is only how far things are from the eye.
// The pictures and the net have the measures of the form (LAND_SIZE). Size is a scale of the whole thing, Height and Strength are two numbers in `one`: a visitor may turn them, and no page is counted.
//
// THIRD-PARTY NOTICE. The soft edge of the shadow on the way to the sun (`sunny`: the least clearance for its distance) is written after Inigo Quilez, https://iquilezles.org/articles/rmshadows/
// The MIT License. Copyright © 2017 Inigo Quilez
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
// following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three';
import { groundAt, LAND_SIZE, landPlan, landScale, type LandNow, type LandPlan } from '@artlux/ix-contracts';
import { biomesOf, GROUND, LAID, Tiles } from './land-look.ts';
import { near as within, Pictures } from './land-pictures.ts';

const N = 32, MOST = 4096;
export interface LandMade { /** Of each side of a picture, and how many. */ pictures?: number; levels?: number; /** Places of the finest picture from one large form to the next. */ fine?: number; /** Places of a picture for one square of the net. */ net?: number; /** Shared with other lands. */ tiles?: Tiles }
/** What reads the pictures, in every shader here. p: from `middle`. */
export const reads = (levels: number): string => `
precision highp sampler2DArray; uniform sampler2DArray ixLand, ixWhat; uniform vec4 ixLv[${levels}]; uniform vec2 ixEye; uniform float ixStep, ixSeaAt, ixSeaOn, ixTop, ixUp, ixZero, ixRain;
/** Which picture, and how much of the next: it goes over slowly, long before the picture ends. */
float lodOf(vec2 p) { vec2 a = abs(p - ixEye); float d = max(a.x, a.y); for (int l = 0; l < ${levels - 1}; l++) if (d < ixLv[l].w) return float(l) + smoothstep(0.55, 0.96, d / ixLv[l].w); return ${levels - 1}.0; }
float one(int l, vec2 p) { vec2 h = textureLod(ixLand, vec3(p * ixLv[l].z + ixLv[l].xy, float(l)), 0.0).rg; return (h.x + (h.y - h.x) * ixRain - ixZero) * ixUp; }
float read(float lod, vec2 p) { lod = clamp(lod, 0.0, ${levels - 1}.0); int l = int(lod); float f = lod - float(l); float h = one(l, p); return f > 0.0 ? mix(h, one(l + 1, p), f) : h; }
vec4 what(float lod, vec2 p) { lod = clamp(lod, 0.0, ${levels - 1}.0); int l = int(lod); float f = lod - float(l); vec4 h = textureLod(ixWhat, vec3(p * ixLv[l].z + ixLv[l].xy, float(l)), 0.0); return f > 0.0 ? mix(h, textureLod(ixWhat, vec3(p * ixLv[l + 1].z + ixLv[l + 1].xy, float(l + 1)), 0.0), f) : h; }
`;
/** The net. A square knows its corner, size and level; near the end of its level every second point slides onto its neighbour, so it fits the coarser net beside it without a gap. */
const NET = `uniform highp sampler2D ixPatch; uniform vec4 ixRange; uniform float ixPush; varying vec3 vIxAt;
float ixDown;
vec3 net() {
  vec4 s = texelFetch(ixPatch, ivec2(gl_InstanceID & 63, gl_InstanceID >> 6), 0); float q = s.z / ${N}.0; vec2 g = position.xz, p = s.xy + g * q, a = abs(p - ixEye); float d = max(max(a.x, a.y), ixRange.y), m = s.w >= ixRange.z ? 0.0 : smoothstep(0.7, 0.97, d / (ixRange.x * exp2(s.w)));
  p -= fract(g * 0.5) * 2.0 * q * m; ixDown = ixPush + q * 0.9; /* From the next softer picture: a net that is coarser than what it stands on cuts teeth into every ridge. The light still sees the fine one. */ return vec3(p.x, read(lodOf(p) + 1.0, p), p.y);
}
`;
/** The light of a sun on its way over the land. \`way\`: to the sun. */
const SUN = `
float clear(vec3 p, vec3 way, float t) { vec3 q = p + way * t; return (q.y - read(max(lodOf(q.xz), log2(t * 0.03 / ixStep)), q.xz) + ixStep * 0.4) / t; }
float sunny(vec3 p, vec3 way) {
  if (way.y <= 0.0) return 0.0; float t = max(ixStep * 1.5, ixPixel * 1.5), least = 1e3, there = t;
  for (int i = 0; i < 34; i++) { if (p.y + way.y * t > ixTop) break; float a = clear(p, way, t); if (a < least) { least = a; there = t; } if (a < -0.06) return 0.0; t *= 1.27; }
  // Between two steps the ridge that throws the shadow was missed: nearer and nearer to it, or the edge of the shadow has teeth.
  for (float d = 0.12; d > 0.012; d *= 0.5) { float a = clear(p, way, there * (1.0 - d)), b = clear(p, way, there * (1.0 + d)); if (min(a, b) < least) { least = min(a, b); there *= a < b ? 1.0 - d : 1.0 + d; } }
  float s = 0.5 + least / 0.022;
  s = clamp(s, 0.0, 1.0); return s * s * (3.0 - 2.0 * s);
}
`;

export class Land {
  /** What hangs in the scene. */ readonly object: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  readonly pictures: Pictures; plan: LandPlan; now: LandNow; /** Of the water in its scene, in units of the scene. Null: there is none. */ sea: number | null = null;
  readonly uniforms: Record<string, THREE.IUniform>; /** Squares of the net in the last picture. */ squares = 0;
  private readonly tiles: Tiles; private readonly own: boolean; private readonly net: number; private readonly seen = patches(); private readonly cast = patches(); private readonly middle = { x: 0, z: 0 }; private readonly eye = new THREE.Vector3(); private readonly passes = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  constructor(now: LandNow, o: LandMade = {}) {
    this.plan = landPlan(now.form); this.now = now; this.own = !o.tiles; this.tiles = o.tiles ?? new Tiles(); this.net = o.net ?? 2; const p = this.pictures = new Pictures(this.plan, { step: LAND_SIZE / (o.fine ?? 4096), levels: o.levels ?? 6, size: o.pictures ?? 2048 }), L = p.levels, v = (value: unknown): THREE.IUniform => ({ value });
    this.uniforms = { ixLand: v(p.target.textures[0]), ixWhat: v(p.target.textures[1]), ixLv: v(Array.from({ length: L }, () => new THREE.Vector4())), ixEye: v(new THREE.Vector2()), ixStep: v(p.step), ixSeaAt: v(0), ixSeaOn: v(0), ixTop: v(0), ixUp: v(1), ixZero: v(0), ixRain: v(1), ixRange: v(new THREE.Vector4()), ixPush: v(0), ixRock: v(this.tiles.rock.texture), ixTops: v(this.tiles.tops.texture), ixLay: v(LAID.map(() => new THREE.Vector4())), ixLayAt: v(LAID.map(() => new THREE.Vector2())), ixSideAt: v(LAID.map(() => new THREE.Vector2())), ixWindAt: v(new THREE.Vector2()), ixGrow: v(new THREE.Vector4()), ixGrow2: v(new THREE.Vector4()), ixCol: v(Array.from({ length: 7 }, () => new THREE.Vector3())), ixTall: v(1), ixWide: v(LAND_SIZE) };
    const g = new THREE.InstancedBufferGeometry(), at = new Float32Array((N + 1) ** 2 * 3), index: number[] = []; for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { at[k++] = i; at[k++] = 0; at[k++] = j; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (i + j & 1) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b); }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setIndex(index); g.boundingBox = new THREE.Box3(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    const m = new THREE.MeshStandardMaterial({ name: 'land', metalness: 0, roughness: 1 }), object = this.object = new THREE.Mesh(g, m); object.frustumCulled = false; object.matrixAutoUpdate = false; object.userData.guest = object; object.castShadow = object.receiveShadow = true;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, this.uniforms, { ixPatch: v(this.seen.t) }); s.vertexShader = vertex(s.vertexShader, L); s.fragmentShader = fragment(s.fragmentShader, L); }; m.customProgramCacheKey = () => `land ${L}`;
    const deep = (d: THREE.Material, name: string): THREE.Material => { d.onBeforeCompile = s => { Object.assign(s.uniforms, this.uniforms, { ixPatch: v(this.cast.t) }); s.vertexShader = vertex(s.vertexShader, L); }; d.customProgramCacheKey = () => `land ${name} ${L}`; return d; };
    object.customDepthMaterial = deep(new THREE.MeshDepthMaterial(), 'depth'); object.customDistanceMaterial = deep(new THREE.MeshDistanceMaterial(), 'distance');
    object.onBeforeRender = (_r, _s, c) => { this.squares = this.choose(c, this.seen); }; object.onAfterRender = () => { g.instanceCount = 1; };
    object.onBeforeShadow = (_r, _o, _c, c) => {
      // Lower than it is: over the land itself the walk speaks, and its shadow is the larger one. Here the land only has to darken what stands on it.
      const k = c as THREE.OrthographicCamera; this.uniforms.ixPush!.value = k.isOrthographicCamera ? (k.right - k.left) / 2048 * 2 / this.object.scale.x : this.pictures.step * 2; this.choose(c, this.cast);
    };
    object.raycast = (ray, out) => { const m = this.meet(ray.ray, ray.near, ray.far); if (m) out.push({ distance: m.distance, point: m.point, object, face: { a: 0, b: 0, c: 0, normal: m.normal, materialIndex: 0 } }); };
    this.quad.frustumCulled = false; this.set(now);
  }
  /** The land as it is now. Only another form counts pictures; all else are numbers, at once. */
  set(now: LandNow): void {
    const f = this.plan.form, same = f.kind === now.form.kind && Math.trunc(f.seed) === Math.trunc(now.form.seed) && f.valleys === now.form.valleys, p = same ? this.plan : landPlan(now.form); this.now = now; if (p !== this.plan) { this.plan = p; this.pictures.set(p); }
    const u = this.uniforms, b = biomesOf(now.form.kind, now.biomes); u.ixTall!.value = p.tall; u.ixUp!.value = now.height; u.ixRain!.value = now.strength; u.ixZero!.value = landScale(now).zero; (u.ixGrow!.value as THREE.Vector4).set(b.snow, b.trees, b.green, b.sand); (u.ixGrow2!.value as THREE.Vector4).set(0, b.layers, b.grassy, b.wooded);
    [b.rock, b.rock2, b.earth, b.grass, b.dry, b.wood, b.beach].forEach((c, k) => (u.ixCol!.value as THREE.Vector3[])[k]!.fromArray(c as unknown as number[]));
  }
  /** Lowest and highest place that there can be, in the measures of the form. */
  private get low(): number { return (-this.plan.tall * 1.2 - (this.uniforms.ixZero!.value as number)) * this.now.height; } private get top(): number { return (this.plan.tall * 1.75 - (this.uniforms.ixZero!.value as number)) * this.now.height + 1; }
  /** Before each picture: the eye is here, in the scene. `most`: so many pages of the pictures now; without it all that is missing. */
  follow(r: THREE.WebGLRenderer, from: { x: number; y: number; z: number }, most?: number): void {
    const { wide } = landScale(this.now), eye = { x: within(from.x / wide) * wide, y: within(from.y / wide) * wide, z: within(from.z / wide) * wide }, p = this.pictures, x = eye.x / wide, z = eye.z / wide, u = this.uniforms; this.tiles.make(r, (m, into) => { const was = r.getRenderTarget(); this.quad.material = m as THREE.MeshBasicMaterial; r.setRenderTarget(into); try { r.render(this.quad, this.passes); } finally { r.setRenderTarget(was); } });
    if (most === undefined) p.all(r, x, z); else p.follow(r, x, z, most);
    // The middle of the net stands on a step of the coarsest squares, so its points never slide over the land.
    const grid = p.step * this.net * 2 ** p.levels, mx = Math.round(x / grid) * grid, mz = Math.round(z / grid) * grid; this.middle.x = mx; this.middle.z = mz; this.eye.set(eye.x, eye.y, eye.z);
    this.object.position.set(mx * wide, 0, mz * wide); this.object.scale.setScalar(wide); this.object.updateMatrix(); this.object.updateMatrixWorld(true); u.ixSeaAt!.value = (this.sea ?? 0) / wide; u.ixSeaOn!.value = this.sea === null ? 0 : 1; (u.ixEye!.value as THREE.Vector2).set(x - mx, z - mz);
    const round = (a: number) => a - Math.floor(a); let end = Infinity;
    for (let l = p.levels - 1; l >= 0; l--) { const step = p.step * 2 ** l, across = step * p.size; end = Math.min(end, p.reach[l]!); (u.ixLv!.value as THREE.Vector4[])[l]!.set(round(mx / across) + 0.5 / p.size, round(mz / across) + 0.5 / p.size, 1 / across, end); }
    LAID.forEach(([long, turn], k) => { const s = 1 / (long * LAND_SIZE), c = Math.cos(turn) * s, n = Math.sin(turn) * s; (u.ixLay!.value as THREE.Vector4[])[k]!.set(c, n, -n, c); (u.ixLayAt!.value as THREE.Vector2[])[k]!.set(round(c * mx + n * mz), round(-n * mx + c * mz)); (u.ixSideAt!.value as THREE.Vector2[])[k]!.set(round(mx * s), round(mz * s)); });
    const wind = 1 / (LAND_SIZE * 0.02); (u.ixWindAt!.value as THREE.Vector2).set(round((mx * 0.852 + mz * 0.523) * 5 * wind), round((mz * 0.852 - mx * 0.523) * wind));
    u.ixTop!.value = this.top; const ground = groundAt(this.now, eye.x, eye.z).y; (u.ixRange!.value as THREE.Vector4).set(p.full(0) * 0.9, Math.max(0, eye.y - Math.max(ground, this.sea ?? -Infinity)) / wide * 0.7, p.levels - 1, 0);
    const far = p.full(p.levels - 1) * 0.98; this.object.geometry.boundingBox!.set(new THREE.Vector3(x - mx - far, this.low, z - mz - far), new THREE.Vector3(x - mx + far, this.top, z - mz + far));
  }
  /** Which squares of the net this camera sees, coarser and coarser. */
  private choose(camera: THREE.Camera, to: Patches): number {
    const p = this.pictures, { x: ex, y: ey } = this.uniforms.ixEye!.value as THREE.Vector2, up = (this.uniforms.ixRange!.value as THREE.Vector4).y, near = p.full(0) * 0.9, end = p.full(p.levels - 1) * 0.98, base = p.step * this.net * N, ox = this.object.position.x, oz = this.object.position.z; let n = 0; const d = to.t.image.data as unknown as Float32Array, low = this.low, top = this.top, k = this.object.scale.x;
    F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), (camera as THREE.PerspectiveCamera).coordinateSystem);
    const go = (x: number, z: number, l: number): void => {
      const s = base * 2 ** l, dx = Math.max(x - ex, ex - x - s, 0), dz = Math.max(z - ey, ey - z - s, 0), far = Math.max(dx, dz); if (l === p.levels - 1 && far > end) return;
      B.min.set(ox + x * k, low * k, oz + z * k); B.max.set(ox + (x + s) * k, top * k, oz + (z + s) * k); if (!F.intersectsBox(B)) return;
      if (l > 0 && Math.max(far, up) < near * 2 ** (l - 1)) { const h = s / 2; go(x, z, l - 1); go(x + h, z, l - 1); go(x, z + h, l - 1); go(x + h, z + h, l - 1); return; }
      if (n < MOST) { d[n * 4] = x; d[n * 4 + 1] = z; d[n * 4 + 2] = s; d[n * 4 + 3] = l; n++; }
    };
    const s = base * 2 ** (p.levels - 1), from = (e: number) => Math.floor((e - end) / s), to2 = (e: number) => Math.ceil((e + end) / s); for (let j = from(ey); j < to2(ey); j++) for (let i = from(ex); i < to2(ex); i++) go(i * s, j * s, p.levels - 1);
    to.t.needsUpdate = true; this.object.geometry.instanceCount = n; return n;
  }
  heightAt(x: number, z: number): { y: number; normal: [number, number, number] } { const g = groundAt(this.now, x, z, this.pictures.step), l = 1 / Math.hypot(g.sx, 1, g.sz); return { y: g.y, normal: [-g.sx * l, l, -g.sz * l] }; }
  ready(r: THREE.WebGLRenderer): boolean { return this.pictures.ready(r); }
  /** The land that is there, around the eye, in units of the scene. */
  box(to: THREE.Box3): THREE.Box3 { return to.copy(this.object.geometry.boundingBox!).applyMatrix4(this.object.matrix); }
  /** Where this ray meets the ground: walked on the processor, by the same sums, so it is where it is drawn. */
  meet(ray: THREE.Ray, near = 0, far = Infinity): { distance: number; point: THREE.Vector3; normal: THREE.Vector3 } | null {
    const k = this.object.scale.x, { origin: o, direction: d } = ray, top = this.top * k, low = this.low * k, end = Math.min(far, this.pictures.full(this.pictures.levels - 1) * 0.98 * k + o.length()), flat = Math.hypot(d.x, d.z), at = (t: number, step: number): number => o.y + d.y * t - groundAt(this.now, o.x + d.x * t, o.z + d.z * t, step).y, fine = this.pictures.step;
    let t = Math.max(near, o.y > top && d.y < 0 ? (top - o.y) / d.y : 0), was = t;
    for (let n = 0; n < 400 && t <= end; n++) {
      if (d.y >= 0 && o.y + d.y * t > top || o.y + d.y * t < low - 1) return null;
      const step = Math.max(fine, t / k * 0.0008), h = at(t, step);
      if (h <= t * 1e-5) { let a = was, b = t; for (let i = 0; i < 24 && b - a > 1e-3; i++) { const c = (a + b) / 2; if (at(c, fine) > 0) a = c; else b = c; } if (b < near || b > far) return null; const point = ray.at(b, new THREE.Vector3()), g = groundAt(this.now, point.x, point.z, fine); return { distance: b, point, normal: new THREE.Vector3(-g.sx, 1, -g.sz).normalize() }; }
      was = t; t += Math.max(h * 0.5 / (flat + Math.abs(d.y)), step * k * 0.5);
    }
    return null;
  }
  /** On the card. */ get bytes(): number { return this.pictures.bytes + 2 * 1024 * 1024 * 4 * 4 / 3; }
  dispose(): void { this.object.removeFromParent(); this.pictures.dispose(); if (this.own) this.tiles.dispose(); this.seen.t.dispose(); this.cast.t.dispose(); this.quad.geometry.dispose(); this.object.geometry.dispose(); this.object.material.dispose(); this.object.customDepthMaterial?.dispose(); this.object.customDistanceMaterial?.dispose(); }
}
interface Patches { t: THREE.DataTexture }
const patches = (): Patches => { const t = new THREE.DataTexture(new Float32Array(MOST * 4), 64, MOST / 64, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return { t }; };
const F = new THREE.Frustum(), M = new THREE.Matrix4(), B = new THREE.Box3();

const vertex = (s: string, levels: number): string => s.replace('void main() {', () => `${reads(levels)}${NET}void main() { vec3 ixAt = net(); vIxAt = ixAt;`)
  .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', `vec3 transformed = ixAt;
#ifndef STANDARD
  transformed.y -= ixDown;
#endif`);
const chunk = (name: keyof typeof THREE.ShaderChunk) => `#include <${name}>`;
/** Our ground in the material of the scene. The sun of each lamp is asked for on its way over the land. Haze takes the red of what is far first, as air does. */
export const fragment = (s: string, levels: number, begin = /* The height as the pictures have it, not as the net cuts it: else its own squares throw teeth of shadow. */ 'vec3 ixP = vIxAt; ixPixel = sqrt(max(length(dFdx(ixP.xz)) * length(dFdy(ixP.xz)), 1e-12)); ixP.y = read(lodOf(ixP.xz), ixP.xz);'): string => s.replace('void main() {', () => `${reads(levels)}varying vec3 vIxAt; float ixPixel; ${GROUND}${SUN}void main() { ${begin} Ground ixG = ground(ixP, ixPixel); /* In the clearest air it still ends in the sky, not with an edge. */ float ixGone = smoothstep(0.6, 0.97, length(ixP.xz - ixEye) / ixLv[${levels - 1}].w);`)
  .replace(chunk('map_fragment'), 'diffuseColor.rgb = ixG.colour;').replace(chunk('roughnessmap_fragment'), 'float roughnessFactor = ixG.rough;')
  .replace(chunk('normal_fragment_maps'), 'normal = normalize((viewMatrix * vec4(ixG.normal, 0.0)).xyz);')
  .replace(chunk('lights_fragment_begin'), THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); if (directLight.visible && dot(geometryNormal, directLight.direction) > 0.0) directLight.color *= sunny(ixP, inverseTransformDirection(directLight.direction, viewMatrix));'))
  .replace(chunk('aomap_fragment'), 'reflectedLight.indirectDiffuse *= ixG.open; reflectedLight.indirectSpecular *= ixG.open * ixG.open * 0.6; reflectedLight.directSpecular *= 0.5;')
  .replace(chunk('fog_fragment'), THREE.ShaderChunk.fog_fragment.replace('fogColor, fogFactor )', 'fogColor, 1.0 - pow(vec3(1.0 - max(fogFactor, ixGone)), vec3(0.82, 1.0, 1.22)) )'));
