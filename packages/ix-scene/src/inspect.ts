// What an author can get wrong in a thing that is drawn. three.js would only throw in the middle of the picture, without a name.
import * as THREE from 'three';

export type Drawn = THREE.Mesh & { isLine?: boolean; isPoints?: boolean; isSprite?: boolean };
export const drawn = (o: THREE.Object3D): o is Drawn => { const x = o as Drawn; return !!(x.isMesh || x.isLine || x.isPoints || x.isSprite); };
export const nameOf = (o: THREE.Object3D): string => `"${o.name || o.type}"`;
const list = (o: Drawn): unknown[] => Array.isArray(o.material) ? o.material : [o.material];
const said = (v: unknown): string => v === undefined ? 'undefined' : v === null ? 'null' : typeof v === 'string' ? `the text "${v}"` : (v as object).constructor?.name ?? typeof v;
const promise = (v: unknown): boolean => typeof (v as { then?: unknown } | null | undefined)?.then === 'function';

/** Cheap: asked for everything, in every image. three.js would stop the whole picture. */
export function cannotDraw(o: Drawn): string | null {
  const m = o.material as unknown;
  if (Array.isArray(m) ? !m.every(x => (x as THREE.Material | undefined)?.isMaterial) : !(m as THREE.Material | undefined)?.isMaterial) {
    const bad = Array.isArray(m) ? m.find(x => !(x as THREE.Material | undefined)?.isMaterial) : m;
    return `The material of ${nameOf(o)} is ${said(bad)}, not a material.`;
  }
  for (const k of ['customDepthMaterial', 'customDistanceMaterial'] as const) if (o[k] && !(o[k] as Partial<THREE.Material>).isMaterial) return `The ${k} of ${nameOf(o)} is ${said(o[k])}, not a material.`;
  if (!(o.geometry as THREE.BufferGeometry | undefined)?.isBufferGeometry) return `The shape (geometry) of ${nameOf(o)} is ${said(o.geometry)}.`;
  return null;
}
/** Looks at every field: only for a new layer, or to explain a fault. `stop`: it cannot be drawn like this. */
export function doubts(o: Drawn, most = Infinity): { text: string; stop: boolean }[] {
  const out: { text: string; stop: boolean }[] = [], of = `of the material of ${nameOf(o)}`;
  const coming = (k: string) => out.push({ text: `"${k}" ${of} is still being loaded: write "await" before it, in make().`, stop: true });
  for (const m of list(o)) {
    if (!(m as THREE.Material | undefined)?.isMaterial) continue;
    for (const [k, v] of Object.entries(m as object)) if (promise(v)) coming(k);
      else if ((v as THREE.Texture | null)?.isTexture) { const { width = 0, height = 0 } = ((v as THREE.Texture).image ?? {}) as { width?: number; height?: number }; if (Math.max(width, height) > most) out.push({ text: `The picture on "${k}" ${of} has ${width} × ${height} pixels, and this graphics card takes ${most} on a side: it is made smaller in each image that brings it. Save it smaller.`, stop: false }); }
    for (const [k, u] of Object.entries((m as THREE.ShaderMaterial).uniforms ?? {})) {
      if (typeof u !== 'object' || u === null || !('value' in u)) out.push({ text: `The uniform "${k}" ${of} must be written { value: … }.`, stop: false });
      else if (promise(u.value)) coming(k);
      else if (u.value === undefined) out.push({ text: `The uniform "${k}" ${of} has no value.`, stop: false });
    }
  }
  return out;
}

const tamed = new WeakSet<object>();
/**
 * The usual recipe keeps what `onBeforeCompile` is given: `m.onBeforeCompile = s => { s.uniforms.uT = { value: 0 }; shader = s; }`.
 * But three.js calls it again for each version of the shader (fading, other lights), and only the last `shader` would be heard:
 * the picture stands still in a fade. So all versions get the uniforms the author made the first time.
 */
export function tame(m: THREE.Material): void {
  const f = m.onBeforeCompile;
  if (f === THREE.Material.prototype.onBeforeCompile || tamed.has(f)) return;
  // By material: an author may give this function on to a copy (`copy.onBeforeCompile = first.onBeforeCompile`), and it must then speak for the copy.
  const all = new WeakMap<THREE.Material, Map<string, THREE.IUniform>>();
  const again = function (this: THREE.Material, shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer) {
    const before = { ...shader.uniforms }, mine = all.get(this) ?? new Map<string, THREE.IUniform>();
    all.set(this, mine);
    f.call(this, shader, renderer);
    for (const [k, u] of Object.entries(shader.uniforms)) if (u !== before[k]) { const first = mine.get(k); if (first) shader.uniforms[k] = first; else mine.set(k, u); }
  };
  // three.js tells two shaders apart by the text of this function.
  again.toString = () => f.toString();
  tamed.add(again);
  m.onBeforeCompile = again;
}

const SHOWN = ['map', 'alphaMap', 'emissiveMap', 'normalMap', 'bumpMap', 'displacementMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap'], had = new WeakMap<THREE.Material, string>();
/**
 * `material.map = inputs.Film`: the film comes later than the material, and three.js never notices, because a shader without a picture has no
 * place for one. Every author would meet this, so it is said for them.
 */
export function noticed(m: THREE.Material): void {
  let now = '';
  for (const k of SHOWN) { const t = (m as unknown as Record<string, THREE.Texture | null | undefined>)[k]; if (t) now += `${k}${t.colorSpace}${(t as THREE.VideoTexture).isVideoTexture ? ' film' : ''},`; }
  const before = had.get(m);
  if (before !== now) { had.set(m, now); if (before !== undefined) m.needsUpdate = true; }
}

/** What says that points have moved: three.js looks once where a thing is, then taps on the old place and hides it with it. */
const moved = new WeakMap<object, number>();
const changed = (o: object, version: number | undefined): boolean => { if (version === undefined || moved.get(o) === version) return false; moved.set(o, version); return true; };
const versionOf = (a: unknown): number | undefined => { const x = a as { version?: number; data?: { version: number } } | undefined; return x?.version ?? x?.data?.version; };
export function whereNow(o: Drawn): void {
  const x = o as Drawn & { isInstancedMesh?: boolean; isBatchedMesh?: boolean; isSkinnedMesh?: boolean; instanceMatrix?: unknown; _matricesTexture?: unknown; boundingSphere?: THREE.Sphere | null; boundingBox?: THREE.Box3 | null };
  if (changed(o.geometry, versionOf(o.geometry.attributes.position))) o.geometry.boundingSphere = o.geometry.boundingBox = null;
  if ((x.isInstancedMesh || x.isBatchedMesh) && changed(o, versionOf(x.isInstancedMesh ? x.instanceMatrix : x._matricesTexture))) x.boundingSphere = x.boundingBox = null;
  // To know where the bones have carried it, all its points would have to be computed here: it is always drawn instead.
  if (x.isSkinnedMesh) o.frustumCulled = false;
}
