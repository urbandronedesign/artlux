// How a layer fades. Tried first (test/bench.cjs): see-through copies of the materials. They look wrong as soon as two things
// stand one behind the other: you see through a stone into its own back, its shadow stays black until the last image, and in
// the middle of a change from one block to another a quarter of the bare background shines through.
// Kept: each PIXEL shows one layer or the other, and the share of pixels follows the weight. Nothing is see-through, so
// depth, shadows, glass, glow and shaders of the author stay right, in one render. The price is a fine grain during the fade.
import * as THREE from 'three';

/** Which part of the pixels this layer owns: those whose threshold is in [from, to). */
export interface Share { from: number; to: number }
type Uniform = { value: THREE.Vector2 };

// Interleaved gradient noise (Jimenez 2014): every 3 × 3 pixels hold nearly all levels, so the grain is as fine as it can be.
// It depends on the pixel only: the same picture for the same weights.
const PATTERN = `
uniform vec2 ixShare;
void ixFade() { float n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (n < ixShare.x || n >= ixShare.y) discard; }
`;
/** The author's `main` is not touched: ours comes first and leaves the pixel to the others. */
export function fadeShader(fragment: string): string {
  const main = /\bvoid\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
  return main.test(fragment) ? fragment.replace(main, m => `${PATTERN}${m} ixFade();`) : fragment;
}

let nextId = 1e9; // Far from three's own counter: it compares ids to know that the material changed.
/**
 * Not a copy: an object that READS THROUGH to the author's material, so what `update` changes there (a colour, a texture, a
 * uniform) is seen at once. Only what three keeps for each material is its own.
 */
function through(material: THREE.Material, share: Uniform): THREE.Material {
  const own: Record<string, unknown> = {
    id: nextId++, uuid: THREE.MathUtils.generateUUID(), _listeners: undefined,
    onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) {
      material.onBeforeCompile(shader, renderer);
      shader.uniforms.ixShare = share;
      shader.fragmentShader = fadeShader(shader.fragmentShader);
    },
    customProgramCacheKey: () => `ix-fade ${material.customProgramCacheKey()}`,
  };
  const m = Object.create(material, Object.getOwnPropertyDescriptors(own)) as THREE.Material;
  // A shader of the author hands out its own list of uniforms, and ours must not appear in it.
  if ('uniforms' in material) Object.defineProperty(m, 'uniforms', { value: Object.assign(Object.create((material as THREE.ShaderMaterial).uniforms), { ixShare: share }) });
  return m;
}

type Drawn = THREE.Mesh;
interface Kept { o: Drawn; material: THREE.Material | THREE.Material[]; depth?: THREE.Material; distance?: THREE.Material }

const PLAIN = new THREE.Material();

/** The fading materials of one layer. They are put on just before the render and taken off after it, so the author never meets them. */
export class Fader {
  private readonly share: Uniform = { value: new THREE.Vector2(0, 1) };
  private readonly made = new Map<THREE.Material, THREE.Material>();
  private readonly shadows = new Map<THREE.Material, [THREE.Material, THREE.Material]>();
  private readonly kept: Kept[] = [];

  private of(m: THREE.Material): THREE.Material {
    let f = this.made.get(m);
    if (!f) this.made.set(m, f = through(m, this.share));
    return f;
  }
  /** A shadow fades in the shadow map, with the same grain; its soft edge then makes a lighter shadow of it. */
  private shadow(m: THREE.Material): [THREE.Material, THREE.Material] {
    const own = m as THREE.MeshStandardMaterial;
    // One for all, as three does, except where the shadow has a shape of its own (leaves, relief). One for each cost 2 ms for 225 things.
    const key = own.alphaTest > 0 || own.displacementMap || own.clippingPlanes ? m : PLAIN;
    let s = this.shadows.get(key);
    if (!s) this.shadows.set(key, s = [through(new THREE.MeshDepthMaterial(), this.share), through(new THREE.MeshDistanceMaterial(), this.share)]);
    return s;
  }
  on(group: THREE.Object3D, share: Share): void {
    this.off(); // Never twice: the fading material of a fading material would be refused by the card.
    this.share.value.set(share.from, share.to);
    try { this.put(group); } catch (e) { this.off(); throw e; }
  }
  private put(group: THREE.Object3D): void {
    group.traverse(x => {
      const o = x as Drawn;
      if (!o.material) return;
      const k: Kept = { o, material: o.material };
      const one = Array.isArray(o.material) ? o.material[0] : o.material;
      if (o.castShadow && one) {
        k.depth = o.customDepthMaterial; k.distance = o.customDistanceMaterial;
        const [d, p] = this.shadow(one);
        o.customDepthMaterial = k.depth ? this.of(k.depth) : d;
        o.customDistanceMaterial = k.distance ? this.of(k.distance) : p;
      }
      o.material = Array.isArray(o.material) ? o.material.map(m => this.of(m)) : this.of(o.material);
      this.kept.push(k);
    });
  }
  off(): void {
    for (const k of this.kept) {
      k.o.material = k.material;
      if (!k.o.castShadow) continue;
      // `undefined` is what three looks for.
      k.o.customDepthMaterial = k.depth; k.o.customDistanceMaterial = k.distance;
    }
    this.kept.length = 0;
  }
  dispose(): void {
    for (const m of this.made.values()) m.dispose();
    for (const s of this.shadows.values()) for (const m of s) m.dispose();
    this.made.clear(); this.shadows.clear();
  }
}
