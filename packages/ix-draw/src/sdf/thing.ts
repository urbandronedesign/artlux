// An SDF thing in our scene: a box, hung as every other shape (stage.ts), whose material walks inside it. So lamps, sky, fog, the Sea, shadows and copies go on working.
import * as THREE from 'three';
import type { Surface } from '../api.ts';
import { stamp, times, type Part3, type Shape } from '../three-d/entity.ts';
import type { Tree } from './api.ts';
import { CellMaker, type Cells } from './cells.ts';
import { List } from './list.ts';
import { distanceText, shadowPatch, surfacePatch, type Walk } from './march.ts';

const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], BOX = new Float32Array(16), KEYS = ['ix-sdf', 'ix-sdf-plain'] as const;
const made = (r: THREE.WebGLRenderer, m: THREE.Material): boolean => [...(r.properties.get(m) as { programs?: Map<string, { isReady(): boolean }> }).programs?.values() ?? []].every(p => p.isReady());
/** What all SDF things share: the text of the shader, the box, and what makes the cells. */
export class Sdf {
  readonly cells = new CellMaker(); /** [for everything, for a plain list]. */ readonly patches: { surface: ReturnType<typeof surfacePatch>; shadow: ReturnType<typeof shadowPatch> }[]; readonly geometry = new THREE.BoxGeometry(2, 2, 2);
  constructor() { this.patches = [distanceText(), distanceText(true)].map(t => ({ surface: surfacePatch(t), shadow: shadowPatch(t) })); this.geometry.computeBoundingSphere(); this.geometry.computeBoundingBox(); }
  thing(): SdfThing { return new SdfThing(this); }
  /** Whose shader the driver still makes: thrown away now, it would be asked for all the same. They go when they are made. */
  private graves: { r: THREE.WebGLRenderer; m: THREE.Material }[] = [];
  bury(r: THREE.WebGLRenderer, m: THREE.Material): void { this.graves.push({ r, m }); this.sweep(); }
  sweep(): void { if (this.graves.length) this.graves = this.graves.filter(({ r, m }) => { if (!made(r, m)) return true; m.dispose(); return false; }); }
  dispose(): void { for (const { m } of this.graves.splice(0)) m.dispose(); this.cells.dispose(); this.geometry.dispose(); }
}
export class SdfThing {
  readonly list = new List(); /** The one for everything, and the quick one for a plain list. Who dresses it dresses both. */ readonly materials: THREE.MeshStandardMaterial[]; private readonly surfaces: Surface[]; private quick = false; /** To hang in a Renderer. */ readonly entity: Shape;
  /** How dark corners are, 0 to 1, and how far around they look, in the size of the thing. */ readonly shade: THREE.Vector2;
  /** To compare: without cells. */ all = false;
  private readonly of: Sdf; private readonly u: Walk; private readonly part: Part3; private grid: Cells | null = null; private places: Float32Array | null = null; private box = -1;
  constructor(of: Sdf) {
    this.of = of; const l = this.list;
    const u = this.u = { ixsList: { value: l.texture }, ixsCellA: { value: null }, ixsCellB: { value: null }, ixsAir: { value: null }, ixsMany: { value: 0 }, ixsMid: { value: l.mid }, ixsHalf: { value: l.half }, ixsLies: { value: 1 }, ixsShade: { value: new THREE.Vector2(0.7, 40) }, ixsSamples: { value: false } } as Walk; this.shade = u.ixsShade.value;
    const make = (which: 0 | 1): Surface => {
    // The back of the box, so that who looks may stand in it. At an outer edge the opacity says how many samples it covers; there it must not make the picture itself clear, so the higher one stays.
    const m = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.BackSide, shadowSide: THREE.BackSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    m.onBeforeCompile = s => of.patches[which]!.surface(s, u); m.customProgramCacheKey = () => KEYS[which];
    m.onBeforeRender = r => { u.ixsSamples.value = (r.getRenderTarget()?.samples ?? 0) > 0; };
    const dark = <M extends THREE.Material>(d: M): M => { d.onBeforeCompile = s => of.patches[which]!.shadow(s, u); d.customProgramCacheKey = () => KEYS[which]; return d; };
    return { material: m, depth: dark(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide })), distance: dark(new THREE.MeshDistanceMaterial({ side: THREE.BackSide })), none: true };
    };
    this.surfaces = [make(0), make(1)]; this.materials = this.surfaces.map(s => s.material as THREE.MeshStandardMaterial);
    this.materials[0]!.userData.beside = (r: THREE.WebGLRenderer, mesh: THREE.Mesh, camera: THREE.Camera, scene: THREE.Scene, room: THREE.WebGLRenderTarget, small: () => THREE.WebGLRenderTarget) => { this.beside(r, mesh, camera, scene, room, small); };
    this.part = { geometry: of.geometry, surface: this.surfaces[0]!, m: new Float32Array(ONE), count: 1, walks: true };
    this.entity = { is: 'shape', stamp: stamp(), parts: [this.part], copies: 1, shadow: true };
  }
  /** What it is made of. `places`: 16 numbers for each copy of the whole, another list when they change; null is one, as it stands. `far`: how far what has no end reaches. */
  set(tree: Tree | null, places: Float32Array | null = null, far?: number): void {
    const l = this.list; l.write(tree, far); this.u.ixsMany.value = l.shapes; this.u.ixsLies.value = l.lies; this.choose();
    if (this.box !== l.version || places !== this.places) { this.box = l.version; this.places = places; this.stand(); }
  }
  get surface(): Surface { return this.part.surface; }
  /** A plain list takes the quick shader, as soon as that is there. The other one is always there: so a patch that gets a bend goes on without a pause. */
  private choose(): void { const to = this.surfaces[+(this.quick && this.list.plain)]!, was = this.part.surface; if (to === was) return; to.none = was.none; this.part.surface = to; this.entity.stamp = stamp(); }
  /** Who makes the quick one. */ private by: THREE.WebGLRenderer | null = null;
  private readonly asked = new WeakMap<THREE.Scene, string>();
  /** After a picture with the shader for everything: the driver makes the quick one for the same scene, beside us, and nobody waits for it. */
  private beside(r: THREE.WebGLRenderer, mesh: THREE.Mesh, camera: THREE.Camera, scene: THREE.Scene, room: THREE.WebGLRenderTarget, small: () => THREE.WebGLRenderTarget): void {
    if (this.quick || !this.list.plain) return; this.by = r;
    const q = this.surfaces[1]!, was = mesh.material, target = r.getRenderTarget(); let round = false; if (mesh.castShadow) scene.traverseVisible(o => { round ||= !!(o as THREE.PointLight).isPointLight && o.castShadow; });
    const deep = [...mesh.castShadow ? [q.depth!] : [], ...round ? [q.distance!] : []], sign = (r.properties.get(was as THREE.Material) as { currentProgram?: { cacheKey?: string } }).currentProgram?.cacheKey ?? '';
    if (this.asked.get(scene) === sign) { if ([q.material, ...deep].every(m => made(r, m))) { this.quick = true; this.choose(); } return; }
    this.asked.set(scene, sign);
    try { mesh.material = q.material; r.setRenderTarget(room); r.compile(mesh, camera, scene); if (deep.length) r.setRenderTarget(small()); for (const d of deep) { d.side = THREE.BackSide; d.alphaTest = 0.5; mesh.material = d; r.compile(mesh, camera, scene); } } finally { mesh.material = was; r.setRenderTarget(target); }
  }
  /** The box around it is part of its place: so all that the scene asks of a shape stays true. */
  private stand(): void {
    const { mid, half } = this.list, p = this.part, n = this.places ? this.places.length / 16 : 1; BOX.fill(0); BOX[0] = half.x; BOX[5] = half.y; BOX[10] = half.z; BOX[12] = mid.x; BOX[13] = mid.y; BOX[14] = mid.z; BOX[15] = 1;
    if (p.m.length !== n * 16) p.m = new Float32Array(n * 16); for (let i = 0; i < n; i++) times(p.m, i * 16, this.places ?? ONE, i * 16, BOX, 0);
    p.count = this.entity.copies = n; this.entity.stamp = stamp();
  }
  /** Brings what is new to the card. False: its first program is still made, and it is not to be seen yet. */
  ready(r: THREE.WebGLRenderer): boolean {
    this.of.sweep(); const l = this.list; if (!l.shapes) { this.surface.none = true; return true; }
    if (!this.of.cells.ready(r)) return false;
    const c = this.grid ??= this.of.cells.room(); if (c.made !== l.version) { this.of.cells.run(r, l, c, this.all); this.u.ixsCellA.value = c.target.textures[0]; this.u.ixsCellB.value = c.target.textures[1]; this.u.ixsAir.value = c.target.textures[2]; }
    this.surface.none = false; return true;
  }
  dispose(): void { this.list.dispose(); this.grid?.target.dispose(); this.grid = null; for (const s of this.surfaces) for (const m of [s.material, s.depth!, s.distance!]) if (this.by && s === this.surfaces[1]) this.of.bury(this.by, m); else m.dispose(); }
}
