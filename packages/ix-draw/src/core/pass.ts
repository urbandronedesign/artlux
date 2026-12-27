// One triangle over a whole target, and the few shaders that every part needs: copy a picture, take in a film, lay pictures over each other.
import * as THREE from 'three';

export const PASS_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: PASS_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...more });
/** Does this shader of an author count the pixels of the picture? */
export const inPixels = (text: string): boolean => /\bgl_(FragCoord|PointSize)\b/.test(text);
/** Between what a screen shows and light. */
export const CODING = `vec3 toLight(vec3 c) { return mix(c / 12.92, pow((max(c, 0.0) + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toScreen(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }`;

export class Passes {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mesh: THREE.Mesh;
  private readonly plain = pass('varying vec2 vUv; uniform sampler2D map; void main() { gl_FragColor = texture2D(map, vUv); }', { map: { value: null } });
  /** From a texture as three.js holds it (straight alpha; coded, or decoded by the card) to ours. */
  private readonly taken = pass(`varying vec2 vUv; uniform sampler2D map; uniform bool light; ${CODING} void main() { vec4 c = texture2D(map, vUv); if (light) c.rgb = toScreen(c.rgb); gl_FragColor = vec4(c.rgb * c.a, c.a); }`, { map: { value: null }, light: { value: false } });
  /** A picture, or a colour, moved and faded, over (or added to) what is there. */
  private readonly laid = pass('varying vec2 vUv; uniform sampler2D map; uniform vec4 fill; uniform bool plain; uniform float amount; void main() { gl_FragColor = (plain ? fill : texture2D(map, vUv)) * amount; }', { map: { value: null }, fill: { value: new THREE.Vector4() }, plain: { value: false }, amount: { value: 1 }, to: { value: new THREE.Matrix3() } },
    { vertexShader: 'varying vec2 vUv; uniform mat3 to; void main() { vUv = uv; gl_Position = vec4((to * vec3(position.xy, 1.0)).xy, 0.0, 1.0); }', blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, transparent: true, side: THREE.DoubleSide });
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    // A square, not one large triangle: `laid` moves its corners.
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    this.scene.matrixWorldAutoUpdate = false;
  }
  run(m: THREE.Material, into: THREE.WebGLRenderTarget | null, mesh: THREE.Mesh | null = null): void {
    const r = this.renderer, was = r.getRenderTarget(), auto = r.autoClear;
    (mesh ?? this.mesh).material = m; r.autoClear = false;
    if (into !== was || into) r.setRenderTarget(into);
    try { r.render(mesh ?? this.scene, this.eye); } finally { r.setRenderTarget(was); r.autoClear = auto; }
  }
  private readonly there = new WeakSet<THREE.Material>(); private readonly asked = new WeakSet<THREE.Material>(); private readonly spot = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  /** Are the programs of these there? The driver makes them beside us, all at once; who draws with one before that waits for it, often half a second. Asked with the mesh that draws them: for another one, three.js makes another program.
   *  It finishes one when it is drawn with for the first time, in some 30 ms: so each is drawn once where nobody looks, one in each image. `mesh`: another one that draws them, by itself. */
  ready(all: readonly THREE.Material[], mesh: THREE.Mesh | null = null): boolean {
    const r = this.renderer, by = mesh ?? this.mesh, scene = mesh ?? this.scene; let ok = true, drawn = false;
    for (const m of mesh ? all : [...all, this.plain]) {
      if (this.there.has(m)) continue;
      if (!this.asked.has(m)) { this.asked.add(m); const was = r.getRenderTarget(); by.material = m; r.setRenderTarget(this.spot); try { r.compile(scene, this.eye); } finally { r.setRenderTarget(was); } }
      if ((r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true) { if (drawn) ok = false; else { drawn = true; this.run(m, this.spot, mesh); this.there.add(m); } } else ok = false;
    }
    return ok;
  }
  copy(from: THREE.Texture, into: THREE.WebGLRenderTarget | null): void { this.plain.uniforms.map!.value = from; this.run(this.plain, into); this.plain.uniforms.map!.value = null; }
  take(from: THREE.Texture, into: THREE.WebGLRenderTarget): void {
    const u = this.taken.uniforms;
    u.map!.value = from; u.light!.value = from.colorSpace === THREE.SRGBColorSpace && !(from as THREE.VideoTexture).isVideoTexture;
    this.run(this.taken, into); u.map!.value = null;
  }
  /** `to`: from the whole target (−1 to 1) to where it stands in it. */
  lay(what: THREE.Texture | { r: number; g: number; b: number }, amount: number, to: THREE.Matrix3, add: boolean, into: THREE.WebGLRenderTarget): void {
    const u = this.laid.uniforms, t = (what as THREE.Texture).isTexture ? what as THREE.Texture : null;
    u.map!.value = t; u.plain!.value = !t; if (!t) { const c = what as { r: number; g: number; b: number }; (u.fill!.value as THREE.Vector4).set(c.r, c.g, c.b, 1); }
    u.amount!.value = amount; (u.to!.value as THREE.Matrix3).copy(to);
    this.laid.blendDst = this.laid.blendDstAlpha = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
    this.run(this.laid, into); u.map!.value = null;
  }
  clear(into: THREE.WebGLRenderTarget | null): void {
    const r = this.renderer, was = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha();
    r.setRenderTarget(into); r.setClearColor(0, 0); r.clear(true, true, true); r.setClearColor(c, a); r.setRenderTarget(was);
  }
  dispose(): void { this.spot.dispose(); this.mesh.geometry.dispose(); this.plain.dispose(); this.taken.dispose(); this.laid.dispose(); }
}
