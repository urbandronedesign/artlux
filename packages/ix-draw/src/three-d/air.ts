// What fills the air: the soft studio that every scene has without a light, and panoramas of the author.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Texture } from '../api.ts';
import { CODING, pass, Passes } from '../core/pass.ts';

interface Made { version: number; used: number; light: THREE.WebGLRenderTarget; soft: THREE.WebGLRenderTarget | null; /** To be seen behind the scene. */ cube: THREE.WebGLCubeRenderTarget | null }

const letGo = (m: Made): void => { m.light.dispose(); m.soft?.dispose(); m.cube?.dispose(); };
export class Air {
  private pmrem: THREE.PMREMGenerator | null = null;
  private room: THREE.WebGLRenderTarget | null = null;
  private passes: Passes | null = null;
  /** One picture can be both, and three.js reads it in another way each time. */
  private readonly made = { sky: new Map<THREE.Texture, Made>(), slide: new Map<THREE.Texture, Made>() };
  private used = 0;
  private readonly decode = pass(`varying vec2 vUv; uniform sampler2D map; ${CODING} void main() { vec4 c = texture2D(map, vUv); gl_FragColor = vec4(toLight(c.rgb), 1.0); }`, { map: { value: null } });
  private gen(r: THREE.WebGLRenderer): THREE.PMREMGenerator { return this.pmrem ??= new THREE.PMREMGenerator(r); }
  /** Large soft lights around: one sees the form of everything, also of metal. */
  studio(r: THREE.WebGLRenderer): THREE.Texture {
    this.used = performance.now();
    if (!this.room) { const s = new RoomEnvironment(); this.room = this.gen(r).fromScene(s, 0.04); s.dispose(); }
    return this.room.texture;
  }
  /** A picture as light, not as numbers of a screen. `sky`: also as light from all sides. Made again only when the picture is another. */
  take(r: THREE.WebGLRenderer, p: Texture, sky: boolean, seen = false): Made {
    const made = this.made[sky ? 'sky' : 'slide']; let m = made.get(p.texture), fresh = false;
    if (m && (m.light.width !== p.width || m.light.height !== p.height)) { letGo(m); m = undefined; }
    if (!m) {
      const light = new THREE.WebGLRenderTarget(p.width, p.height, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      light.texture.mapping = sky ? THREE.EquirectangularReflectionMapping : THREE.UVMapping;
      made.set(p.texture, m = { version: -1, used: 0, light, soft: null, cube: null });
    }
    m.used = this.used = performance.now();
    if (m.version !== p.version || p.version === undefined) {
      m.version = p.version ?? 0; this.decode.uniforms.map!.value = p.texture; (this.passes ??= new Passes(r)).run(this.decode, m.light); this.decode.uniforms.map!.value = null;
      if (sky) { m.soft = this.gen(r).fromEquirectangular(m.light.texture, m.soft); fresh = true; }
    }
    if (!seen && fresh) { m.cube?.dispose(); m.cube = null; }
    if (seen && (fresh || !m.cube)) { m.cube ??= new THREE.WebGLCubeRenderTarget(Math.min(2048, m.light.height), { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace }); this.around(r, m.light.texture, m.cube); }
    return m;
  }
  /** After each image. The studio itself stays: it is small, and every first scene would wait for it. */
  end(): void {
    const now = performance.now();
    for (const l of Object.values(this.made)) for (const [k, x] of l) if (now - x.used > 5000) { letGo(x); l.delete(k); }
    if (this.pmrem && now - this.used > 10_000) { this.pmrem.dispose(); this.pmrem = null; }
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
  dispose(): void { this.box?.geometry.dispose(); this.box?.material.dispose(); this.box = null; for (const l of Object.values(this.made)) { for (const x of l.values()) letGo(x); l.clear(); } this.room?.dispose(); this.room = null; this.pmrem?.dispose(); this.pmrem = null; this.passes?.dispose(); this.passes = null; this.decode.dispose(); }
}
