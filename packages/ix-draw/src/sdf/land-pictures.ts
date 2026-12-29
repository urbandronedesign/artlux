// The heights around who looks, in pictures: each twice as wide as the one before, with the same number of places. A picture is made of pages that keep their place when the eye goes on
// (its columns go round, as on a wheel): only pages that come in at the edge are counted. A page is always counted from its own corner, so it is the same, bit by bit, when one comes back.
import * as THREE from 'three';
import { LAND_FRAMES as FRAMES, landKept as kept, type LandPlan as Plan } from '@artlux/ix-contracts';
import { FORM } from './land-form.ts';

const PAGE = 128, MOST = 256; /** Pages for one drawing. */
export interface PicturesIn { /** From one place to the next in the finest picture, in units. */ step: number; levels?: number; /** Of each side. */ size?: number }
/** Farther out one page more is no other number, and counting pages would never end; and cells must stay whole numbers of 32 bits. */ export const FAR = 1e9, near = (x: number): number => Number.isFinite(x) ? Math.min(FAR, Math.max(-FAR, x)) : 0;
export class Pictures {
  readonly step: number; readonly levels: number; readonly size: number; readonly target: THREE.WebGLArrayRenderTarget;
  /** How far around the eye each picture is whole, in units, and never more than it may be used. It grows slowly: so nothing jumps when finer land arrives. */ readonly reach: Float64Array;
  /** All that was ever counted. */ made = 0; /** Pages that are still to come. */ due = 0;
  private readonly wide: number; private readonly has: Float64Array[]; private readonly cells: THREE.DataTexture; private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private plan: Plan; private readonly slots = new Float32Array(MOST * 2);
  constructor(plan: Plan, o: PicturesIn) {
    this.plan = plan; this.step = o.step; this.levels = o.levels ?? 6; this.size = o.size ?? 2048; this.wide = this.size / PAGE; this.reach = new Float64Array(this.levels);
    this.has = Array.from({ length: this.levels }, () => new Float64Array(this.wide * this.wide * 2).fill(NaN));
    const t = this.target = new THREE.WebGLArrayRenderTarget(this.size, this.size, this.levels, { count: 2, depthBuffer: false }), what = new THREE.DataArrayTexture(null, this.size, this.size, this.levels); what.isRenderTargetTexture = true; (what as unknown as { renderTarget: unknown }).renderTarget = t; t.textures[1] = what;
    t.textures.forEach((x, k) => { x.format = k ? THREE.RGBAFormat : THREE.RGFormat; /* Before the rain and after it. */ x.type = k ? THREE.UnsignedByteType : THREE.FloatType; x.internalFormat = k ? 'RGBA8' : 'RG32F'; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; });
    this.cells = new THREE.DataTexture(new Int32Array(FRAMES * MOST * 4), FRAMES, MOST, THREE.RGBAIntegerFormat, THREE.IntType); this.cells.internalFormat = 'RGBA32I'; this.cells.minFilter = this.cells.magFilter = THREE.NearestFilter;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('slot', new THREE.InstancedBufferAttribute(this.slots, 2).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'land heights', glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
      uniforms: { ixCells: { value: this.cells }, ixM: { value: Array.from({ length: FRAMES }, () => new THREE.Vector4()) }, ixKeep: { value: new Float32Array(FRAMES) }, ixLong: { value: plan.long }, ixPitch: { value: 1 }, ixTall: { value: 1 }, ixKind: { value: 0 }, ixSalt: { value: 0 } },
      vertexShader: `in vec2 slot; flat out int vPage; void main() { vPage = gl_InstanceID; gl_Position = vec4((slot + position.xy) * ${(2 / this.wide).toFixed(8)} - 1.0, 0.0, 1.0); }`,
      fragmentShader: `precision highp isampler2D; flat in int vPage; uniform isampler2D ixCells; layout(location = 0) out highp vec2 outHeight; layout(location = 1) out highp vec4 outWhat;
ivec4 cellOf(int i) { return texelFetch(ixCells, ivec2(i, vPage), 0); }
${FORM}
void main() { float before; vec4 l = landAt(vec2(ivec2(gl_FragCoord.xy) & ${PAGE - 1}), before); outHeight = vec2(before, l.x); outWhat = vec4(l.y, l.z * 0.5 + 0.5, l.w / (1.0 + l.w), 1.0); }` }));
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.set(plan);
  }
  private asked = false; private there = false;
  /** Is the shader that counts the pages there? The driver makes it beside us. */
  ready(r: THREE.WebGLRenderer): boolean {
    if (this.there) return true; const m = this.mesh.material;
    if (!this.asked) { this.asked = true; const was = r.getRenderTarget(); r.setRenderTarget(this.target, 0); try { r.compile(this.mesh, this.eye); } finally { r.setRenderTarget(was); } }
    return this.there = (r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true;
  }
  /** Finer land goes on spreading: the next image is another one. */ get growing(): boolean { return this.reach.some((x, l) => x < this.full(l) * 0.999); }
  /** All pages are there: nothing has to come slowly. */ grown(): void { if (!this.due) for (let l = 0; l < this.levels; l++) this.reach[l] = this.full(l); }
  /** Another land: all is counted anew, the widest picture first. */
  set(plan: Plan): void { this.plan = plan; const u = this.mesh.material.uniforms; u.ixLong!.value = Float32Array.from(plan.long); u.ixTall!.value = plan.tall; u.ixKind!.value = plan.kind; u.ixSalt!.value = plan.salt; for (const h of this.has) h.fill(NaN); this.reach.fill(0); }
  /** Units from the eye up to which a whole picture may be used. */
  full(level: number): number { return (this.size / 2 - PAGE / 2 - 4) * this.step * 2 ** level; }
  get bytes(): number { return this.size * this.size * this.levels * 12; }
  /** The eye is over this place of the land. At most `most` pages are counted now: first those of the widest picture, and of each the nearest. */
  follow(r: THREE.WebGLRenderer, x: number, z: number, most = 32): void {
    x = near(x); z = near(z); let left = most; this.due = 0;
    for (let l = this.levels - 1; l >= 0; l--) {
      const p = PAGE * this.step * 2 ** l, h = this.has[l]!, cx = Math.round(x / p), cz = Math.round(z / p), n = this.wide / 2, miss: { i: number; j: number; far: number }[] = [];
      for (let j = cz - n; j < cz + n; j++) for (let i = cx - n; i < cx + n; i++) { const s = this.slot(i, j) * 2; if (h[s] !== i || h[s + 1] !== j) miss.push({ i, j, far: Math.max(Math.abs((i + 0.5) * p - x), Math.abs((j + 0.5) * p - z)) - p / 2 }); }
      miss.sort((a, b) => a.far - b.far); const now = miss.splice(0, Math.min(left, MOST)); left -= now.length; this.due += miss.length;
      if (now.length) { this.count(r, l, now); for (const { i, j } of now) { const s = this.slot(i, j) * 2; h[s] = i; h[s + 1] = j; } }
      const may = Math.min(this.full(l), (miss[0]?.far ?? Infinity) - 2 * this.step * 2 ** l), was = this.reach[l]!; this.reach[l] = Math.max(0, may < was || !(was > 0) && l === this.levels - 1 ? may : Math.min(may, was + this.full(l) / 24));
    }
  }
  /** Without waiting: all of it, for a picture that is saved, or the very first. */
  all(r: THREE.WebGLRenderer, x: number, z: number): void { do this.follow(r, x, z, MOST); while (this.due); this.grown(); }
  private slot(i: number, j: number): number { const w = this.wide; return ((j % w + w) % w) * w + (i % w + w) % w; }
  private count(r: THREE.WebGLRenderer, l: number, pages: readonly { i: number; j: number }[]): void {
    const { plan: p, wide: w } = this, u = this.mesh.material.uniforms, step = this.step * 2 ** l, data = this.cells.image.data as unknown as Int32Array; u.ixPitch!.value = step;
    for (let i = 0; i < FRAMES; i++) { (u.ixM!.value as THREE.Vector4[])[i]!.set(p.m[i * 4]! * step, p.m[i * 4 + 1]! * step, p.m[i * 4 + 2]! * step, p.m[i * 4 + 3]! * step); (u.ixKeep!.value as Float32Array)[i] = kept(p, i, step); }
    pages.forEach(({ i: a, j: b }, n) => {
      this.slots[n * 2] = (a % w + w) % w; this.slots[n * 2 + 1] = (b % w + w) % w; const x = a * PAGE * step, z = b * PAGE * step;
      for (let i = 0; i < FRAMES; i++) { const q = p.m[i * 4]! * x + p.m[i * 4 + 1]! * z + p.at[i * 2]!, v = p.m[i * 4 + 2]! * x + p.m[i * 4 + 3]! * z + p.at[i * 2 + 1]!, Q = Math.floor(q), V = Math.floor(v), k = (n * FRAMES + i) * 4; data[k] = Q; data[k + 1] = V; data[k + 2] = Math.floor((q - Q) * 16777216); data[k + 3] = Math.floor((v - V) * 16777216); }
    });
    this.cells.needsUpdate = true; const g = this.mesh.geometry; g.instanceCount = pages.length; g.attributes.slot!.needsUpdate = true;
    const was = r.getRenderTarget(), layer = r.getActiveCubeFace(), level = r.getActiveMipmapLevel(), auto = r.autoClear, shade = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    try { r.setRenderTarget(this.target, l); r.render(this.mesh, this.eye); } finally { r.setRenderTarget(was, layer, level); r.autoClear = auto; r.shadowMap.autoUpdate = shade; }
    this.made += pages.length;
  }
  dispose(): void { this.target.dispose(); this.cells.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
