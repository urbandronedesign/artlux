// What fills the air: the soft studio that every scene has without a light, and panoramas of the author.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Texture } from '../api.ts';
import { CODING, pass, Passes } from '../core/pass.ts';
import type { Sky, SkyPart } from './entity.ts';

interface Made { version: number; used: number; turn?: number; light: THREE.WebGLRenderTarget; soft: THREE.WebGLRenderTarget | null; /** To be seen behind the scene. */ cube: THREE.WebGLCubeRenderTarget | null }

/** The parts of three.js's helper that it only makes in the middle of its work. */
interface Inside { _setSize(cube: number): void; _allocateTargets(): THREE.WebGLRenderTarget; _ggxMaterial: THREE.Material | null; _blurMaterial: THREE.Material | null; _equirectMaterial: THREE.Material | null; _lodMeshes: THREE.Mesh[]; _pingPongRenderTarget: THREE.WebGLRenderTarget | null }
interface Helper { g: THREE.PMREMGenerator; used: number; /** Its large sheet lies on the card. */ sheet: boolean; ready: boolean }
/** What the scenes that live will want again. */
export interface Needs { skies: ReadonlySet<THREE.Texture>; /** Of the pictures that become light around us; 0: the studio. */ wide: ReadonlySet<number> }
/** Skies that are mixed have all this width. */
export const MIXED = 1024;

const letGo = (m: Made): void => { m.light.dispose(); m.soft?.dispose(); m.cube?.dispose(); };
export class Air {
  /** One for each size: made again into the same target, a sky would else meet the helpers of another size, and be black. */
  private readonly pmrem = new Map<number, Helper>();
  private room: THREE.WebGLRenderTarget | null = null;
  private passes: Passes | null = null;
  /** One picture can be both, and three.js reads it in another way each time. */
  private readonly made = { sky: new Map<THREE.Texture, Made>(), slide: new Map<THREE.Texture, Made>(), mixed: new Map<THREE.Texture, Made>() };
  private readonly mixes = new Map<object, { sign: string; used: number; out: THREE.WebGLRenderTarget }>();
  private readonly decode = pass(`varying vec2 vUv; uniform sampler2D map; uniform bool light; ${CODING} void main() { vec4 c = texture2D(map, vUv); vec2 g = gl_FragCoord.xy; vec3 q = fract(vec3(g.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); vec3 dice = fract((q.xxy + q.yzz) * q.zyx);
  // A sky is kept in few bits: a grain of less than one step instead of rings in an evening sky.
  gl_FragColor = vec4(light ? c.rgb * (1.0 + (dice - 0.5) * vec3(1.0 / 96.0, 1.0 / 96.0, 1.0 / 48.0)) : toLight(c.rgb), 1.0); }`, { map: { value: null }, light: { value: false } });
  private helper(r: THREE.WebGLRenderer, wide: number): Helper { let h = this.pmrem.get(wide); if (!h) this.pmrem.set(wide, h = { g: new THREE.PMREMGenerator(r), used: 0, sheet: false, ready: false }); h.used = performance.now(); return h; }
  private gen(r: THREE.WebGLRenderer, wide = 0): THREE.PMREMGenerator { const h = this.helper(r, wide); h.sheet = true; return h.g; }
  /** Its shaders are made for one size, and one of them takes the driver half a second. three.js asks for them only when it draws with them. */
  private made3(r: THREE.WebGLRenderer, wide: number): boolean {
    const h = this.helper(r, wide), g = h.g as unknown as Inside; if (h.ready) return true;
    if (!g._ggxMaterial) { const was = r.getRenderTarget(); r.setRenderTarget(this.still); try { g._setSize(wide ? wide / 4 : 256); g._allocateTargets(); if (wide) h.g.compileEquirectangularShader(); } finally { r.setRenderTarget(was); } }
    const all = [g._ggxMaterial, wide ? g._equirectMaterial : g._blurMaterial].filter(m => !!m), mesh = g._lodMeshes[0]; return h.ready = !mesh || (this.passes ??= new Passes(r)).ready(all, mesh);
  }
  /** Where shaders are asked for: into a target they are others than for a screen. */
  private readonly still = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  /** The studio as three.js draws it, and the box that it puts around it, by itself. */ private lit: { all: THREE.Object3D[]; free: () => void; ready: boolean } | null = null;
  private studioReady(r: THREE.WebGLRenderer): boolean {
    if (this.room) return true; const own = this.made3(r, 0);
    if (!this.lit) {
      const scene = new RoomEnvironment(), g = new THREE.BoxGeometry(), m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false }), box = new THREE.Mesh(g, m), was = r.getRenderTarget(), eye = new THREE.PerspectiveCamera(); this.lit = { all: [scene, box], free: () => { scene.dispose(); g.dispose(); m.dispose(); }, ready: false };
      r.setRenderTarget(this.still); try { for (const x of this.lit.all) r.compile(x, eye); } finally { r.setRenderTarget(was); }
    }
    if (!this.lit.ready) { let all = true; for (const x of this.lit.all) x.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && (r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() === false) all = false; }); this.lit.ready = all; }
    return own && this.lit.ready;
  }
  /** Can this air be made without waiting: are its skies on the card, and all shaders there? It asks for all at once. `lamps`: a lamp throws a picture. */
  ready(r: THREE.WebGLRenderer, sky: Sky | null, lamps: boolean, sent: (all: THREE.Texture[]) => boolean): boolean {
    const p = (this.passes ??= new Passes(r)), l: THREE.Material[] = [], all: boolean[] = [];
    if (lamps || sky?.picture) l.push(this.decode);
    if (sky?.mixed) { l.push(this.small, this.both); all.push(sent(this.wants(sky)), this.made3(r, MIXED)); }
    else if (sky?.picture) { all.push(sent(this.wants(sky)), this.made3(r, sky.picture.width)); if (sky.background && !sky.blur) all.push(p.ready([this.cube.material as THREE.Material], this.cube)); }
    else all.push(this.studioReady(r));
    if (l.length) all.push(p.ready(l)); return !all.includes(false);
  }
  /** Large soft lights around: one sees the form of everything, also of metal. */
  studio(r: THREE.WebGLRenderer): THREE.Texture {
    if (!this.room) { const s = new RoomEnvironment(); this.room = this.gen(r).fromScene(s, 0.04); s.dispose(); this.dark(); }
    return this.room.texture;
  }
  private dark(): void { this.lit?.free(); this.lit = null; }
  /** A picture as light, not as numbers of a screen. `sky`: also as light from all sides. Made again only when the picture is another. */
  take(r: THREE.WebGLRenderer, p: Texture, sky: boolean, seen = false, mixed = false): Made {
    const made = this.made[mixed ? 'mixed' : sky ? 'sky' : 'slide']; let m = made.get(p.texture), fresh = false;
    if (m && (m.light.width !== p.width || m.light.height !== p.height)) { letGo(m); m = undefined; }
    if (!m) {
      const light = new THREE.WebGLRenderTarget(p.width, p.height, { .../* Half the bytes for a sky of real light, which is the largest thing on the card. */ (p.light ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } as const : { type: THREE.HalfFloatType }), colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      light.texture.mapping = sky ? THREE.EquirectangularReflectionMapping : THREE.UVMapping;
      if (mixed) light.texture.wrapS = THREE.RepeatWrapping;
      made.set(p.texture, m = { version: -1, used: 0, light, soft: null, cube: null });
    }
    m.used = performance.now();
    if (m.version !== p.version || p.version === undefined) {
      m.version = p.version ?? 0; this.decode.uniforms.map!.value = p.texture; this.decode.uniforms.light!.value = p.light === true; (this.passes ??= new Passes(r)).run(this.decode, m.light); this.decode.uniforms.map!.value = null; if (p.light && !p.ours) p.texture.dispose(); // A sky is large, and the card needs only the copy.
      if (mixed) m.turn = undefined; else if (sky) { m.soft = this.gen(r, p.width).fromEquirectangular(m.light.texture, m.soft); fresh = true; }
    }
    if (!seen && fresh) { m.cube?.dispose(); m.cube = null; }
    if (seen && (fresh || !m.cube)) { m.cube ??= new THREE.WebGLCubeRenderTarget(Math.min(2048, m.light.height), { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace }); this.around(r, m.light.texture, m.cube); }
    return m;
  }
  private readonly small = pass('varying vec2 vUv; uniform sampler2D map; uniform float turn, lod; void main() { gl_FragColor = vec4(textureLod(map, vec2(fract(vUv.x - turn), vUv.y), lod).rgb, 1.0); }', { map: { value: null }, turn: { value: 0 }, lod: { value: 0 } });
  private readonly both = pass('varying vec2 vUv; uniform sampler2D a, b; uniform float share; void main() { gl_FragColor = mix(texture2D(a, vUv), texture2D(b, vUv), share); }', { a: { value: null }, b: { value: null }, share: { value: 0 } });
  /** Skies that go over into each other. What a rough thing sees of each is made once and small, already turned; a mix of the two is as good as made from a mix of the skies, so an image on the way costs one pass over a small picture. All stay on the card: going back must not wait. */
  mix(r: THREE.WebGLRenderer, of: object, { all, a, b, share }: { all: SkyPart[]; a: SkyPart; b: SkyPart; share: number }): { soft: THREE.Texture; a: THREE.Texture; b: THREE.Texture } {
    const made = all.map(p => {
      const m = this.take(r, p.picture, true, false, true), w = MIXED /* The same for all: only then do the two lie on each other. */;
      if (!m.soft || m.turn !== p.turn) {
        const t = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false }), u = this.small.uniforms; t.texture.mapping = THREE.EquirectangularReflectionMapping;
        u.map!.value = m.light.texture; u.turn!.value = p.turn / 360; u.lod!.value = Math.max(0, Math.log2(p.picture.width / w)); this.passes!.run(this.small, t); u.map!.value = null; m.soft = this.gen(r, w).fromEquirectangular(t.texture, m.soft); m.turn = p.turn; t.dispose();
      }
      return m;
    }), one = made[all.indexOf(a)]!, two = made[all.indexOf(b)]!, end = { a: one.light.texture, b: two.light.texture };
    if (one === two || share <= 0) return { ...end, soft: one.soft!.texture };
    let x = this.mixes.get(of); const s = one.soft!, sign = `${s.texture.uuid} ${two.soft!.texture.uuid} ${one.version} ${two.version} ${a.turn} ${b.turn} ${share}`;
    if (x && (x.out.width !== s.width || x.out.height !== s.height)) { x.out.dispose(); x = undefined; }
    if (!x) { const out = new THREE.WebGLRenderTarget(s.width, s.height, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, generateMipmaps: false }); out.texture.mapping = THREE.CubeUVReflectionMapping; out.texture.name = s.texture.name; this.mixes.set(of, x = { sign: '', used: 0, out }); }
    x.used = performance.now(); if (x.sign !== sign) { x.sign = sign; const u = this.both.uniforms; u.a!.value = s.texture; u.b!.value = two.soft!.texture; u.share!.value = share; this.passes!.run(this.both, x.out); u.a!.value = u.b!.value = null; }
    return { ...end, soft: x.out.texture };
  }
  /** The files of this sky that are not on the card yet. One alone and one that is mixed are kept in two ways. */
  wants(sky: Sky | null): THREE.Texture[] { const from = sky?.mixed ? this.made.mixed : this.made.sky; return (sky?.mixed ? sky.mixed.all.map(x => x.picture) : sky?.picture ? [sky.picture] : []).filter(p => p.light && !p.ours && !from.has(p.texture)).map(p => p.texture); }
  /** After each image. `needs`: what the scenes that live will want again. Their skies stay if `keep`; the shaders for them always, for they are small, and without them the first image would wait. The studio itself stays as well. */
  end(needs: Needs, keep: boolean): void {
    const now = performance.now();
    for (const l of Object.values(this.made)) for (const [k, x] of l) if (now - x.used > 5000 && !(keep && needs.skies.has(k))) { letGo(x); l.delete(k); }
    for (const [k, x] of this.mixes) if (now - x.used > 5000) { x.out.dispose(); this.mixes.delete(k); }
    for (const [k, h] of this.pmrem) if (now - h.used > 10_000) { if (!needs.wide.has(k)) { h.g.dispose(); this.pmrem.delete(k); } else if (h.sheet) { h.sheet = false; (h.g as unknown as Inside)._pingPongRenderTarget?.dispose(); } }
  }
  /** As `fromEquirectangularTexture` of three.js, which makes a new shader each time: too slow for a panorama that moves. */
  private readonly cube: THREE.Mesh = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.NoBlending, toneMapped: false, uniforms: { map: { value: null } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: '#include <common>\nvarying vec3 vWay; uniform sampler2D map; void main() { gl_FragColor = textureLod(map, equirectUv(normalize(vWay)), 0.0); }' }));
  private around(r: THREE.WebGLRenderer, map: THREE.Texture, cube: THREE.WebGLCubeRenderTarget): void {
    const u = (this.cube.material as THREE.ShaderMaterial).uniforms.map!; u.value = map; const c = new THREE.CubeCamera(1, 10, cube), was = r.getRenderTarget(), tone = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    try { c.update(r, this.cube as unknown as THREE.Scene); } finally { r.setRenderTarget(was); r.toneMapping = tone; u.value = null; }
  }
  dispose(): void { this.cube.geometry.dispose(); (this.cube.material as THREE.Material).dispose(); this.dark(); this.still.dispose(); for (const l of Object.values(this.made)) { for (const x of l.values()) letGo(x); l.clear(); } for (const x of this.mixes.values()) x.out.dispose(); this.mixes.clear(); this.small.dispose(); this.both.dispose(); this.room?.dispose(); this.room = null; for (const h of this.pmrem.values()) h.g.dispose(); this.pmrem.clear(); this.passes?.dispose(); this.passes = null; this.decode.dispose(); }
}
