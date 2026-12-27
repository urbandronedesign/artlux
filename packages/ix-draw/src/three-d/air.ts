// What fills the air: the soft studio that every scene has without a light, and panoramas of the author.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Texture } from '../api.ts';
import { CODING, pass, Passes } from '../core/pass.ts';
import type { SkyPart } from './entity.ts';

interface Made { version: number; used: number; turn?: number; light: THREE.WebGLRenderTarget; soft: THREE.WebGLRenderTarget | null; /** To be seen behind the scene. */ cube: THREE.WebGLCubeRenderTarget | null }

const letGo = (m: Made): void => { m.light.dispose(); m.soft?.dispose(); m.cube?.dispose(); };
export class Air {
  /** One for each size: made again into the same target, a sky would else meet the helpers of another size, and be black. */
  private readonly pmrem = new Map<number, THREE.PMREMGenerator>();
  private room: THREE.WebGLRenderTarget | null = null;
  private passes: Passes | null = null;
  /** One picture can be both, and three.js reads it in another way each time. */
  private readonly made = { sky: new Map<THREE.Texture, Made>(), slide: new Map<THREE.Texture, Made>(), mixed: new Map<THREE.Texture, Made>() };
  private readonly mixes = new Map<object, { sign: string; used: number; out: THREE.WebGLRenderTarget }>();
  private used = 0;
  private readonly decode = pass(`varying vec2 vUv; uniform sampler2D map; uniform bool light; ${CODING} void main() { vec4 c = texture2D(map, vUv); vec2 g = gl_FragCoord.xy; vec3 q = fract(vec3(g.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); vec3 dice = fract((q.xxy + q.yzz) * q.zyx);
  // A sky is kept in few bits: a grain of less than one step instead of rings in an evening sky.
  gl_FragColor = vec4(light ? c.rgb * (1.0 + (dice - 0.5) * vec3(1.0 / 96.0, 1.0 / 96.0, 1.0 / 48.0)) : toLight(c.rgb), 1.0); }`, { map: { value: null }, light: { value: false } });
  private gen(r: THREE.WebGLRenderer, wide = 0): THREE.PMREMGenerator { let g = this.pmrem.get(wide); if (!g) this.pmrem.set(wide, g = new THREE.PMREMGenerator(r)); return g; }
  private rest(): void { for (const g of this.pmrem.values()) g.dispose(); this.pmrem.clear(); }
  /** Large soft lights around: one sees the form of everything, also of metal. */
  studio(r: THREE.WebGLRenderer): THREE.Texture {
    this.used = performance.now();
    if (!this.room) { const s = new RoomEnvironment(); this.room = this.gen(r).fromScene(s, 0.04); s.dispose(); }
    return this.room.texture;
  }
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
    m.used = this.used = performance.now();
    if (m.version !== p.version || p.version === undefined) {
      m.version = p.version ?? 0; this.decode.uniforms.map!.value = p.texture; this.decode.uniforms.light!.value = p.light === true; (this.passes ??= new Passes(r)).run(this.decode, m.light); this.decode.uniforms.map!.value = null; if (p.light) p.texture.dispose(); // A sky is large, and the card needs only the copy.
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
      const m = this.take(r, p.picture, true, false, true), w = 1024 /* The same for all: only then do the two lie on each other. */;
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
  /** The files of these skies that are not on the card yet. */
  wants(all: readonly Texture[]): THREE.Texture[] { return all.filter(p => p.light && !this.made.mixed.has(p.texture) && !this.made.sky.has(p.texture)).map(p => p.texture); }
  /** After each image. `keep`: skies of scenes that will be seen again. The studio itself stays: it is small, and every first scene would wait for it. */
  end(keep: ReadonlySet<THREE.Texture> | null = null): void {
    const now = performance.now();
    for (const l of Object.values(this.made)) for (const [k, x] of l) if (now - x.used > 5000 && !keep?.has(k)) { letGo(x); l.delete(k); }
    for (const [k, x] of this.mixes) if (now - x.used > 5000) { x.out.dispose(); this.mixes.delete(k); }
    if (this.pmrem.size && now - this.used > 10_000) this.rest();
  }
  /** As `fromEquirectangularTexture` of three.js, which makes a new shader each time: too slow for a panorama that moves. */
  private box: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial> | null = null;
  private around(r: THREE.WebGLRenderer, map: THREE.Texture, cube: THREE.WebGLCubeRenderTarget): void {
    this.box ??= new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.ShaderMaterial({ side: THREE.BackSide, blending: THREE.NoBlending, toneMapped: false, uniforms: { map: { value: null } },
      vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: '#include <common>\nvarying vec3 vWay; uniform sampler2D map; void main() { gl_FragColor = textureLod(map, equirectUv(normalize(vWay)), 0.0); }' }));
    this.box.material.uniforms.map!.value = map; const c = new THREE.CubeCamera(1, 10, cube), was = r.getRenderTarget(), tone = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    try { c.update(r, this.box as unknown as THREE.Scene); } finally { r.setRenderTarget(was); r.toneMapping = tone; this.box.material.uniforms.map!.value = null; }
  }
  dispose(): void { this.box?.geometry.dispose(); this.box?.material.dispose(); this.box = null; for (const l of Object.values(this.made)) { for (const x of l.values()) letGo(x); l.clear(); } for (const x of this.mixes.values()) x.out.dispose(); this.mixes.clear(); this.small.dispose(); this.both.dispose(); this.room?.dispose(); this.room = null; this.rest(); this.passes?.dispose(); this.passes = null; this.decode.dispose(); }
}
