// How far away the clear things are: for the blur, and for nothing else. They leave no depth in the scene, so the blur would take a glassy animal for the
// wall behind it. They are drawn once more here, without light and colour, and only when Effects asks for it.
import * as THREE from 'three';

/** Fainter than this, it is a veil or a ray of light and no thing: what one sees there is what lies behind. Glass leaves its own depth and needs nothing. */
const FAINT = 0.1;
const isClear = (m: THREE.Material): boolean => m.transparent && !m.depthWrite && m.opacity >= FAINT;

export class Clear {
  /** A scene of its own whose children hang elsewhere: the lamps of the other one do not hear of it, and nothing is moved from its place. */
  private readonly scene = new THREE.Scene();
  private readonly deep = new Map<THREE.Material, THREE.MeshDepthMaterial>();
  private room: THREE.WebGLRenderTarget | null = null; private used = 0;
  constructor() { this.scene.matrixWorldAutoUpdate = false; }
  /** Kinds of things each of them was asked for: a shader is made once for each kind. */
  private readonly asked = new WeakMap<THREE.Material, Set<string>>();
  private readonly all: THREE.Mesh[] = [];
  /** With all clear things of this scene in their other dress. */
  private dressed<T>(r: THREE.WebGLRenderer, from: THREE.Scene, w: number, h: number, run: (all: readonly THREE.Mesh[], t: THREE.WebGLRenderTarget) => T): T | null {
    const all = this.all, was: THREE.Mesh['material'][] = []; all.length = 0;
    from.traverseVisible(o => { const m = o as THREE.Mesh, of = m.isMesh ? m.material : null; if (!of || !(Array.isArray(of) ? of : [of]).some(isClear)) return;
      // Whoever moves its points with own code and says nothing of its depth would stand at the wrong place.
      if (!m.customDepthMaterial && (Array.isArray(of) ? of : [of]).some(x => (x as THREE.ShaderMaterial).isShaderMaterial)) return; all.push(m); });
    if (!all.length) return null;
    const old = { target: r.getRenderTarget(), colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), tone: r.toneMapping };
    for (const m of all) { was.push(m.material); m.material = Array.isArray(m.material) ? m.material.map(x => this.of(m, x)) : this.of(m, m.material); }
    this.scene.children = all;
    try {
      if (this.room && (this.room.width !== w || this.room.height !== h)) this.free();
      const t = this.room ??= new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.used = performance.now();
      r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(t); r.setClearColor(0, 0); return run(all, t);
    } finally { this.scene.children = []; all.forEach((m, k) => { m.material = was[k]!; }); all.length = 0; r.toneMapping = old.tone; r.setClearColor(old.colour, old.alpha); r.setRenderTarget(old.target); }
  }
  /** Are its shaders there? The driver makes them beside the picture. */
  ready(r: THREE.WebGLRenderer, from: THREE.Scene, camera: THREE.Camera, w: number, h: number): boolean {
    return this.dressed(r, from, w, h, all => {
      let fresh = false; for (const m of all) { const kind = `${(m as THREE.SkinnedMesh).isSkinnedMesh === true} ${m.morphTargetInfluences?.length ?? 0} ${!!(m as THREE.InstancedMesh).instanceColor}`; for (const x of [m.material].flat()) { let k = this.asked.get(x); if (!k) this.asked.set(x, k = new Set()); if (!k.has(kind)) { k.add(kind); fresh = true; } } }
      if (fresh) r.compile(this.scene, camera);
      return all.every(m => [m.material].flat().every(x => [...(r.properties.get(x) as { programs?: Map<string, { isReady(): boolean }> }).programs?.values() ?? []].every(p => p.isReady())));
    }) ?? true;
  }
  /** The depth of the clear things as this eye sees them. Null: there are none. */
  run(r: THREE.WebGLRenderer, from: THREE.Scene, camera: THREE.Camera, w: number, h: number): THREE.DepthTexture | null {
    return this.dressed(r, from, w, h, (_, t) => { r.render(this.scene, camera); return t.depthTexture; });
  }
  private of(m: THREE.Mesh, x: THREE.Material): THREE.Material {
    const of = x as THREE.MeshStandardMaterial, own = m.customDepthMaterial as THREE.MeshDepthMaterial | undefined; let d = own ?? this.deep.get(x);
    if (!d) { this.deep.set(x, d = new THREE.MeshDepthMaterial()); const mine = d, gone = (): void => { x.removeEventListener('dispose', gone); mine.dispose(); this.deep.delete(x); }; x.addEventListener('dispose', gone); }
    d.side = of.side; d.map = of.map ?? null; d.alphaMap = of.alphaMap ?? null; d.displacementMap = of.displacementMap ?? null; d.displacementScale = of.displacementScale ?? 1; d.displacementBias = of.displacementBias ?? 0;
    d.alphaTest = d.map || d.alphaMap ? Math.max(FAINT, of.alphaTest) : 0; d.visible = !Array.isArray(m.material) || isClear(x); if (!own) d.colorWrite = false; return d;
  }
  private free(): void { this.room?.depthTexture?.dispose(); this.room?.dispose(); this.room = null; }
  /** After each image: a picture that nobody asked for since five seconds goes. */
  end(): void { if (this.room && performance.now() - this.used > 5000) this.free(); }
  dispose(): void { this.free(); for (const d of this.deep.values()) d.dispose(); this.deep.clear(); }
}
