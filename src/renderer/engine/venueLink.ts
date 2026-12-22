import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { modelBindings, isSplatModel, type Scene3D, type SceneModel, type ProjectorCalibration, type FixtureProfile } from '../../../shared/protocol';
import type { Fixture } from '../types';
import { recenterClone, applyModelTransform } from '../components/Simulator3D/venuePlacement';
import { venueLayerSurface } from './venueLayerId';
import { cardOf, engineContent, engineProj, engineUnder, splatEntry, planeEntry, glbEntry, worldFlag, splatLookOf, splatCropOf, sceneMessage, sceneBeams, engineEnvMap } from '../components/Simulator3D/engineView';
import { envAtlasFile, envRestAtlas, type EnvSun } from '../services/envAtlas';
import { cameraPose, glProjectionMatrix, PROJECTOR_NEAR, PROJECTOR_FAR, VENUE_LIGHTS } from '@artlux/plugin-calibration/playback';

// E6f — RENDER-FROM-PROJECTOR, DESCRIBED FOR THE NATIVE ENGINE (engine half: engine/artlux-engine/src/calib3d.rs).
//
// A calibrated output in render mode shows the VENUE drawn from the solved projector (the calibration plugin's
// ProjectorScene, in the projector window's own three.js). The engine draws it instead while it owns the outputs —
// and it must draw the SAME picture, so nothing here is re-derived on the other side:
//   - the venue is placed by the editor's own functions (recenterClone + applyModelTransform — ProjectorScene's
//     ProjectorModel / ProjectorPlane place with exactly these), on GLBs loaded by three's own GLTFLoader;
//   - the camera is CalibCamera's: cameraPose + glProjectionMatrix, through a three.js camera — so its view
//     matrix is three's matrixWorldInverse;
//   - EVERY MESH'S MODEL-VIEW is computed HERE, in f64, as three's renderer computes `modelViewMatrix` per object
//     (camera.matrixWorldInverse × object.matrixWorld) before uploading it as f32 — the engine multiplies
//     P × (MV × p) in its vertex stage as three's does. A world matrix composed again on the other side would
//     differ in the last bits, and that moves a triangle edge across an MSAA sample;
//   - what each mesh wears is engineContent (the editor's E4a+ rule: a bound named screen its surface, every
//     other mesh the model's) — mesh i of the file in three's traversal order, the order the engine's loader
//     walks the file in.
//
// It does NOT need the editor's 3D view: in --broadcast no Simulator3D is mounted (the calibration plugin's
// venueRegistrar has the same reason to load the GLBs itself). Loaded once per file, geometry only.
//
// What the engine does not draw yet comes back as a REASON (the app then keeps every output — all or nothing):
// a timeline-layer binding, a mesh wearing its own (lit) material, a screen with nothing bound, projected mapping
// with occlusion. The output-level ones (distortion, blend pass, residual warp, NDI) are nativeLink's.

const loader = new GLTFLoader();
type Loaded = { state: 'loading' } | { state: 'ok'; scene: THREE.Object3D } | { state: 'error'; why: string };
const files = new Map<string, Loaded>();
let gen = 0;
let changed: () => void = () => {};

/** Called when a file finishes loading (or fails): the document must be built again. */
export function onVenueChange(cb: () => void): void { changed = cb; }
/** Bumped when a file lands — part of the document's change key. */
export function venueGen(): number { return gen; }

// A .blend re-exported over its .glb keeps the same path: forget it, so the next document loads it again.
try {
  window.artlux?.onBlendUpdated?.((r) => { if (r.ok && files.delete(r.glbPath)) { gen++; changed(); } });
} catch { /* no bridge (a test page) */ }

function load(path: string): Loaded {
  const hit = files.get(path);
  if (hit) return hit;
  const entry: Loaded = { state: 'loading' };
  files.set(path, entry);
  void (async () => {
    let next: Loaded;
    try {
      const bytes = await window.artlux?.readModel?.(path);
      if (!bytes) next = { state: 'error', why: `the venue model ${path} could not be read` };
      else {
        const gltf = await loader.parseAsync((bytes as Uint8Array).buffer.slice(0) as ArrayBuffer, '');
        next = { state: 'ok', scene: gltf.scene };
      }
    } catch (e) {
      next = { state: 'error', why: `the venue model ${path} did not load (${(e as Error).message})` };
    }
    if (files.get(path) !== entry) return;   // forgotten meanwhile
    files.set(path, next);
    gen++;
    changed();
  })();
  return entry;
}

const els = (m: THREE.Matrix4) => Array.from(m.elements);

/**
 * E6f: a venue mesh bound to a TIMELINE LAYER. The projector window textures it from getLayerDrawable(layerId) (the
 * program composite for PROGRAM_LAYER_ID) — App streams it as a `layerFrame` — and that is exactly what a LAYER
 * (PROGRAM) surface draws (surfaceMedia: "a single-track surface draws exactly timeline.getLayerDrawable"). So the
 * engine is handed one hidden surface per bound layer, `venuelayer:<id>` (nativeLink adds them), which it composites
 * as any timeline surface; the mesh names it as its source.
 */
export { venueLayerSurface };

/** Every timeline layer a visible model of the scene shows — its own binding and its named screens' (modelBindings,
 *  layerId winning — App's layerFrame pump walks the same). */
export function venueLayers(scene: Scene3D): string[] {
  const ids = new Set<string>();
  for (const m of scene.models ?? []) {
    if (!m.visible) continue;
    for (const b of modelBindings(m)) if (b.layerId) ids.add(b.layerId);
  }
  return [...ids].sort();
}

/**
 * A mesh's OWN material as three lights it in the projector window — or why the engine cannot. E6f: the window
 * lights a venue file's own materials with an ambient and a hemisphere light and NO environment map, and there three's
 * MeshStandardMaterial reduces to irradiance × diffuse × (1 − metalness) / π + emissive (calib3d.rs OWN). What that
 * reduction does not cover is refused (E6i step 4 drew maps and transparency — see below): a normal map, vertex
 * colours, flat shading, a mesh without normals, any other material type (a
 * KHR_materials_* extension makes a MeshPhysicalMaterial; unlit a MeshBasicMaterial).
 */
// E6i step 4 — MAPS. Drawn: the BASE-COLOUR map (diffuseColor ×= texel), the EMISSIVE map (totalEmissiveRadiance ×=
// texel), the METALNESS map (metalnessFactor ×= texel.b) and the AO map (indirectDiffuse ×= (texel.r − 1) × intensity
// + 1) — glTF's base colour, emissive, metallic-roughness and occlusion textures, the engine reading each image from the
// GLB itself as GLTFLoader does and mipmapping it as WebGL does. A ROUGHNESS map is harmless (roughness only shapes
// specular, and with no environment map and no direct light there is none). Only a map three uses plainly: UV set 0,
// no transform (KHR_texture_transform), not flipped (glTF's), the colour space its slot expects, no anisotropy.
// Still refused: normal (three's tangent-space maths), alpha, light, bump, displacement, env maps.
// E6i step 4c: a tangent-space NORMAL map too, on a mesh without tangents (three's screen-space tangent frame,
// getTangentFrame — the engine runs it as written); one with a TANGENT attribute takes three's other path: refused.
const MAPS = ['alphaMap', 'lightMap', 'bumpMap', 'displacementMap', 'envMap'] as const;
function plainMap(t: THREE.Texture, srgb: boolean): string | null {
  if (t.channel !== 0) return `a map on UV set ${t.channel}`;
  if (t.offset.x !== 0 || t.offset.y !== 0 || t.repeat.x !== 1 || t.repeat.y !== 1 || t.rotation !== 0) return 'a transformed map';
  if (t.flipY) return 'a flipped map';
  if (srgb ? t.colorSpace !== THREE.SRGBColorSpace : t.colorSpace === THREE.SRGBColorSpace) return srgb ? 'a colour map not in sRGB' : 'a data map in sRGB';
  if (t.anisotropy > 1) return 'an anisotropic map';
  if ((t as THREE.CompressedTexture).isCompressedTexture) return 'a compressed map';
  return null;
}
// A map that is not a PNG is decoded by CHROMIUM for three and by the engine's own decoder otherwise — and JPEG decoders
// differ (measured: up to 4 levels on 90 198 pixels, chroma upsampling). So the engine gets the APP's decode instead:
// the picture three uploads, shipped once as a raster `vmap:<texture uuid>` (nativeLink.shipVenueMaps). PNG is
// lossless and decodes the same everywhere: the engine reads it from the file (measured identical).
const venueMaps = new Map<string, CanvasImageSource>();
/** The map pictures the engine takes from the app (key → three's own decoded image). */
export function venueMapImages(): ReadonlyMap<string, CanvasImageSource> { return venueMaps; }
type MapSpec = { wrapS: number; wrapT: number; mag: number; min: number; raster?: string };
function mapSpec(t: THREE.Texture | null, srgb: boolean): MapSpec | null | { why: string } {
  if (!t) return null;
  const bad = plainMap(t, srgb);
  if (bad) return { why: bad };
  let raster: string | undefined;
  if ((t.userData as { mimeType?: string } | undefined)?.mimeType !== 'image/png') {
    const img = t.image as (CanvasImageSource & { width?: number; height?: number }) | null;
    if (!img || !img.width || !img.height) return { why: 'a map whose picture has not loaded' };
    raster = `vmap:${t.uuid}`;
    venueMaps.set(raster, img);
  }
  return { wrapS: t.wrapS, wrapT: t.wrapT, mag: t.magFilter, min: t.minFilter, ...(raster ? { raster } : {}) };
}
type OwnSpec = {
  color: number[]; metalness: number; emissive: number[]; side: number; maps: (MapSpec | null)[]; normalScale: number[];
  opacity: number; alphaTest: number; transparent: boolean; depthWrite: boolean; forceSinglePass: boolean; aoMapIntensity: number; z?: number;
  vertexColors: boolean; vertexAlpha: boolean; tangents: boolean;
};
function ownMaterial(o: THREE.Mesh): OwnSpec | { why: string } {
  const m = o.material as THREE.MeshStandardMaterial | THREE.Material[];
  if (Array.isArray(m)) return { why: 'several materials on one mesh' };
  if (m.type !== 'MeshStandardMaterial') return { why: `a ${m.type}` };
  const other = MAPS.find((k) => (m as unknown as Record<string, unknown>)[k]);
  if (other) return { why: `a material with a ${other}` };
  const maps: (MapSpec | null)[] = [];
  if (m.normalMap && m.normalMapType !== THREE.TangentSpaceNormalMap) return { why: 'an object-space normal map' };
  // E6i step 4d: a mesh's own TANGENT attribute (three's USE_TANGENT frame) and VERTEX COLOURS are drawn too — the
  // engine reads both from the GLB (COLOR_0, TANGENT). Colours asked for with none on the mesh would be WebGL's
  // default attribute (black): refused rather than guessed.
  const tangent = o.geometry.getAttribute('tangent'), color = o.geometry.getAttribute('color');
  if (m.vertexColors && !color) return { why: 'vertex colours on a mesh with none' };
  for (const [t, srgb] of [[m.map, true], [m.emissiveMap, true], [m.metalnessMap, false], [m.aoMap, false], [m.normalMap, false]] as const) {
    const r = mapSpec(t, srgb);
    if (r && 'why' in r) return { why: r.why };
    maps.push(r as MapSpec | null);
  }
  // E6i step 4b — TRANSPARENCY as three draws it: NormalBlending (straight alpha), after the opaque, far to near; an
  // alpha test (glTF MASK) discards. What else changes the blend or the order is refused.
  if (m.alphaHash) return { why: 'an alpha-hashed material' };
  if (m.alphaToCoverage) return { why: 'alpha to coverage' };
  if (m.transparent && (m.blending !== THREE.NormalBlending || m.premultipliedAlpha)) return { why: 'a blending other than normal' };
  if (o.renderOrder !== 0) return { why: 'a render order' };
  if (!m.depthTest || m.depthFunc !== THREE.LessEqualDepth || !m.colorWrite) return { why: 'a depth test or colour write of its own' };
  if (m.flatShading || !o.geometry.getAttribute('normal')) return { why: 'flat shading' };
  if (m.wireframe) return { why: 'a wireframe material' };
  // The uniforms as three uploads them: diffuse = color, emissive = emissive × emissiveIntensity (linear, its
  // working space), metalness; the side decides the culling and the double-sided normal flip.
  return {
    color: [m.color.r, m.color.g, m.color.b], metalness: m.metalness, emissive: m.emissive.clone().multiplyScalar(m.emissiveIntensity).toArray(), side: m.side,
    vertexColors: m.vertexColors, vertexAlpha: !!color && color.itemSize === 4, tangents: !!tangent && !!m.normalMap,
    maps, normalScale: [m.normalScale.x, m.normalScale.y], opacity: m.opacity, alphaTest: m.alphaTest, transparent: m.transparent, depthWrite: m.depthWrite, forceSinglePass: m.forceSinglePass, aoMapIntensity: m.aoMapIntensity,
  };
}

/** The window's two lights as WebGLLights uploads them for a camera with this view matrix. */
function venueLights(view: THREE.Matrix4) {
  const amb = new THREE.AmbientLight(); amb.intensity = VENUE_LIGHTS.ambient;
  const hemi = new THREE.HemisphereLight(); hemi.intensity = VENUE_LIGHTS.hemisphere; hemi.groundColor.set(VENUE_LIGHTS.ground);
  hemi.updateMatrixWorld(true);
  const dir = new THREE.Vector3().setFromMatrixPosition(hemi.matrixWorld).transformDirection(view);
  return {
    ambient: [amb.color.r * amb.intensity, amb.color.g * amb.intensity, amb.color.b * amb.intensity],
    sky: hemi.color.clone().multiplyScalar(hemi.intensity).toArray(),
    ground: hemi.groundColor.clone().multiplyScalar(hemi.intensity).toArray(),
    dir: dir.toArray(),
  };
}

/** One projected or plain content source, as the engine's 3D view takes it (engineView's EngineSrc). */
function planeSrc(m: SceneModel) {
  const src = {
    surface: m.layerId ? venueLayerSurface(m.layerId) : m.surfaceId!,
    // engineProj: the same answer the editor's engine view gets — including VP3-1's `follow` for a tracked camera.
    proj: engineProj(m),
  };
  // VP3-3: the OUTER source (engineUnder) — only next to a projection, exactly as engineContent sends it.
  const under = src.proj ? engineUnder(m) : undefined;
  return { ...src, ...(under ? { under } : {}) } as typeof src & { under?: typeof under };
}

/** Who draws the models: the camera whose view matrix every model-view is taken through (`matrixWorldInverse`) and
 *  its projection-view for the transparent sort depth (null: no sort depth — the engine computes it per tick). */
interface ViewCam { matrixWorldInverse: THREE.Matrix4 }

/**
 * ONE model as the engine's calib3d renderer takes it, seen through `cam` — shared by the calibrated venue (calibDoc)
 * and VP3-2's virtual world (vpWorldDoc). `null`: nothing to draw (no file yet, a splat). `why`: what the engine cannot
 * draw of it. The surfaces it shows are added to `surfaces`.
 */
function modelEntry(m: SceneModel, cam: ViewCam, projScreen: THREE.Matrix4 | null, surfaces: Set<string>): { model: unknown } | { why: string } | null {
  const mv = (o: THREE.Object3D) => els(new THREE.Matrix4().multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld));
  // G1-2: a splat capture is not projector geometry — the projectors calibrate on and draw the venue MESHES.
  if (m.kind === 'splat') return null;
  const name = m.name || m.id;
  if (m.kind === 'plane') {
    // ProjectorPlane: a 16/9 × 1 PlaneGeometry in a group carrying the model's transform.
    if (!m.surfaceId && !m.layerId) return { why: `screen '${name}' has nothing bound (drawn dark grey by the app)` };
    const src = planeSrc(m);
    const g = new THREE.Group();
    applyModelTransform(g, m);
    g.updateMatrixWorld(true);
    surfaces.add(src.surface);
    if (src.under) surfaces.add(src.under.surface);   // VP3-3: the outer source is streamed too
    return { model: { id: m.id, kind: 'plane', w: 16 / 9, h: 1, mv: mv(g), world: els(g.matrixWorld), src } };
  }
  if (!m.path) return null;   // ProjectorScene mounts a mesh only once it has a file
  const f = load(m.path);
  if (f.state === 'loading') return { why: `the venue model '${name}' is still loading` };
  if (f.state === 'error') return { why: f.why };
  // ProjectorModel: recenterClone inside a group carrying the model's transform.
  const cloned = recenterClone(f.scene, m.origin);
  const g = new THREE.Group();
  g.add(cloned);
  applyModelTransform(g, m);
  g.updateMatrixWorld(true);
  // No binding at all: every mesh wears the file's own material (assignContentMaterials with no content).
  let count = 0;
  cloned.traverse((o) => { if ((o as THREE.Mesh).isMesh) count++; });
  const content = engineContent(cloned, m, true) ?? { src: [], mesh: new Array<number>(count).fill(-1) };
  const shown: string[] = [];
  for (const s of content.src) {
    if (s.surface === null) {
      if (!s.layer) return { why: `'${name}' shows a binding the engine cannot draw` };
      s.surface = venueLayerSurface(s.layer);
    }
    shown.push(s.surface);
    if (s.under) shown.push(s.under.surface);   // VP3-3: the outer source is a surface this output needs too
  }
  // Per mesh, in three's traversal order (engineContent's): its model-view and world matrix — and, for a mesh in its
  // OWN material, that material and three's normalMatrix (getNormalMatrix of the f64 model-view).
  const meshes: unknown[] = [];
  let refused: string | null = null;
  let k = 0;
  cloned.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || refused) return;
    const entry: Record<string, unknown> = { mv: mv(o), world: els(o.matrixWorld) };
    if ((content.mesh[k++] ?? -1) < 0) {
      const own = ownMaterial(o as THREE.Mesh);
      if ('why' in own) { refused = `a mesh of '${name}' shows its own material, ${own.why} (not drawn by the engine yet)`; return; }
      const mvm = new THREE.Matrix4().multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld);
      // E6i step 4b: a transparent mesh's sort depth, as WebGLRenderer.projectObject takes it — the geometry's
      // bounding-sphere centre through matrixWorld and the projection-view (divided by w). VP3-2's world has no
      // fixed camera: the engine sorts from its tracker every tick, so the depth is left out there.
      if (own.transparent && projScreen) {
        const g = (o as THREE.Mesh).geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        own.z = g.boundingSphere!.center.clone().applyMatrix4(o.matrixWorld).applyMatrix4(projScreen).z;
      }
      entry.own = own;
      entry.nm = Array.from(new THREE.Matrix3().getNormalMatrix(mvm).elements);
    }
    meshes.push(entry);
  });
  if (refused) return { why: refused };
  for (const s of shown) surfaces.add(s);
  return { model: { id: m.id, kind: 'glb', path: m.path, meshes, content } };
}

/**
 * VP3-2 — the PHYSICAL venue: every model but the virtual world's (`vpWorld`). A world model is shown in the editor's
 * 3D view (that is where the world is laid out) and drawn only by a Virtual camera surface (vpWorldDoc); a projector
 * never draws it, never occludes with it and never projects onto it. verify:invariants holds calibDoc to this filter.
 */
export const venueModels = (scene: Scene3D): SceneModel[] => (scene.models ?? []).filter((m) => m.visible && !m.vpWorld);
/** VP3-2: the virtual world's models (the complement of venueModels, visible ones only). */
export const worldModels = (scene: Scene3D): SceneModel[] => (scene.models ?? []).filter((m) => m.visible && m.vpWorld === true);
/** UX6: every model marked as the virtual world, HIDDEN ONES INCLUDED — a VP world preset parks the other worlds' models
 *  hidden, and the Simple-look world document carries them (`hidden: true`: loaded, never drawn) so a world switch is a
 *  document change with nothing to parse (engine vpworld.rs `rebase`). Never a venue model either way. */
export const worldModelsAll = (scene: Scene3D): SceneModel[] => (scene.models ?? []).filter((m) => m.vpWorld === true);

/**
 * The calibrated venue as the engine draws it for one output, or the reason it cannot. `scene` is the one App
 * hands the projector window (resolveProjectedScene applied). The surfaces it shows come back in `surfaces`.
 */
export function calibDoc(cal: ProjectorCalibration, scene: Scene3D): { doc: unknown; surfaces: string[] } | { why: string } {
  // CalibCamera, through a three.js camera: its matrixWorldInverse IS the view matrix three renders with.
  const cam = new THREE.PerspectiveCamera();
  const { position, quaternion } = cameraPose(cal.rotation, cal.translation as [number, number, number]);
  cam.position.set(position[0], position[1], position[2]);
  cam.quaternion.set(quaternion[0], quaternion[1], quaternion[2], quaternion[3]);
  cam.updateMatrixWorld(true);
  const projScreen = new THREE.Matrix4().fromArray(glProjectionMatrix(cal.intrinsics, cal.imageSize, PROJECTOR_NEAR, PROJECTOR_FAR)).multiply(cam.matrixWorldInverse);
  const models: unknown[] = [];
  const surfaces = new Set<string>();
  for (const m of venueModels(scene)) {
    const r = modelEntry(m, cam, projScreen, surfaces);
    if (!r) continue;
    if ('why' in r) return r;
    models.push(r.model);
  }
  if (!models.length) return { why: 'the venue scene has no visible geometry' };
  return {
    doc: { proj: glProjectionMatrix(cal.intrinsics, cal.imageSize, PROJECTOR_NEAR, PROJECTOR_FAR), models, lights: venueLights(cam.matrixWorldInverse) },
    surfaces: [...surfaces],
  };
}

/**
 * VP3-2 — THE VIRTUAL WORLD, for a Virtual camera (VP_CAMERA) surface: the `vpWorld` models as calib3d's renderer
 * takes them, in WORLD SPACE. Built with the IDENTITY view, so every `mv` IS the mesh's world matrix, `nm` its world
 * normal matrix and the lights' `dir` a world direction; `proj` is an identity placeholder. The engine re-takes all of
 * them per tick from its own tracker and the camera's lens (lens.rs) — so a moving camera never changes this JSON.
 * Unlike calibDoc it never refuses as a whole: a world model it cannot describe (still loading, a material the engine
 * does not draw) is LEFT OUT, and its reason comes back in `skipped` (the inspector shows it, the log has it once).
 */
export function vpWorldDoc(scene: Scene3D): { world: unknown; surfaces: string[]; skipped: { id: string; name: string; why: string }[] } {
  const cam = new THREE.PerspectiveCamera();   // at the origin, unrotated: matrixWorldInverse = identity
  cam.updateMatrixWorld(true);
  const models: unknown[] = [];
  const surfaces = new Set<string>();
  const skipped: { id: string; name: string; why: string }[] = [];
  for (const m of worldModelsAll(scene)) {
    const r = modelEntry(m, cam, null, surfaces);
    if (!r) continue;
    if ('why' in r) { if (m.visible) skipped.push({ id: m.id, name: m.name || m.id, why: r.why }); continue; }
    // UX6: a parked (hidden) world model is sent loaded-but-not-drawn — see worldModelsAll.
    models.push(m.visible ? r.model : { ...(r.model as object), hidden: true });
  }
  return {
    world: { proj: new THREE.Matrix4().toArray(), models, lights: venueLights(cam.matrixWorldInverse) },
    surfaces: [...surfaces], skipped,
  };
}

/**
 * VP-K K3 — THE GREEN SCREEN's meshes for a Key that learns its screen (`content.key.screens`): the models `ids`, in
 * world space like vpWorldDoc's, whatever they show — a green-screen plane normally shows NOTHING (it is painted cloth),
 * which a venue entry refuses, so a plane is written here with an empty source; a GLB goes through the venue writer
 * (an unbound one wears its own material: fine, only its geometry is read). A model still loading is left out — the
 * document is sent again when it lands (venueGen).
 */
export function screensDoc(scene: Scene3D, ids: readonly string[]): { world: unknown; missing: string[] } {
  const cam = new THREE.PerspectiveCamera();
  cam.updateMatrixWorld(true);
  const models: unknown[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const m = (scene.models ?? []).find((x) => x.id === id);
    if (!m || m.kind === 'splat') { missing.push(id); continue; }
    if (m.kind === 'plane') {
      const g = new THREE.Group();
      applyModelTransform(g, m);
      g.updateMatrixWorld(true);
      const w = els(g.matrixWorld);
      models.push({ id: m.id, kind: 'plane', w: 16 / 9, h: 1, mv: w, world: w, src: { surface: '' } });
      continue;
    }
    const r = modelEntry(m, cam, null, new Set<string>());
    if (r && 'model' in r) models.push(r.model); else missing.push(id);
  }
  return { world: { proj: new THREE.Matrix4().toArray(), models, lights: venueLights(cam.matrixWorldInverse) }, missing };
}

// ── VP3-4 — THE FULL LOOK's world (`content.world3d`), FROM THE DOCUMENT ───────────────────────────────────────────
// The engine's real 3D renderer draws a Full-look Virtual camera's picture, so it is handed the scene3d message itself —
// written by the SAME entry writers and sceneMessage as the 3D view's (engineView.tsx), narrowed to the world models.
// Built here, from the project and with no canvas, because OUTPUT NEVER DEPENDS ON A COMPONENT BEING MOUNTED: a
// headless / broadcast show never opens the 3D view, and it must draw Full exactly as the editor does. Each model is
// placed as its component places it (ModelObject: recenterClone in a group carrying the transform; PlaneObject: the
// 16/9 × 1 quad in such a group; SplatObject: the group itself), and a scan's cache and the HDRI's atlases are asked
// of main / envAtlas here, landing through `gen` like a venue file. Always the Rendered look; no editor overlays.
type Pending<T> = { state: 'loading' } | { state: 'ok'; v: T } | { state: 'error' };
const splatCaches = new Map<string, Pending<string>>();
try {
  // G9-2: a hosted scan's better cache is ready — ask again (SplatObject does the same for the editor).
  window.artlux?.onSplatReady?.((p) => { if (splatCaches.delete(p)) { gen++; changed(); } });
} catch { /* no bridge (a test page) */ }
function splatCache(path: string): Pending<string> {
  const hit = splatCaches.get(path);
  if (hit) return hit;
  const entry: Pending<string> = { state: 'loading' };
  splatCaches.set(path, entry);
  void (async () => {
    let next: Pending<string> = { state: 'error' };
    try {
      const r = await window.artlux?.prepareSplat?.(path);
      if (r?.ok) next = { state: 'ok', v: r.cache };
      else console.warn(`[vp] the scan ${path} has no cache for the virtual world: ${(r as { error?: string } | undefined)?.error ?? 'no bridge'}`);
    } catch (e) { console.warn(`[vp] the scan ${path} has no cache for the virtual world`, e); }
    if (splatCaches.get(path) !== entry) return;
    splatCaches.set(path, next);
    gen++;
    changed();
  })();
  return entry;
}
const envFiles = new Map<string, { atlas: string | null; rest: { file: string; suns: EnvSun[] } | null; asked: boolean }>();
function envOf(path: string): { atlas: string | null; rest: { file: string; suns: EnvSun[] } | null } {
  let e = envFiles.get(path);
  if (!e) {
    const made = { atlas: null as string | null, rest: null as { file: string; suns: EnvSun[] } | null, asked: true };
    envFiles.set(path, made);
    // The same promises the 3D view's window uses (envAtlas caches per path): made once, whoever asks first.
    void envAtlasFile(path).then((f) => {
      if (!f) return;
      made.atlas = f; gen++; changed();
      void envRestAtlas(path).then((r) => { if (r) { made.rest = r; gen++; changed(); } });
    });
    e = made;
  }
  return e;
}

/** The world3d message for a Full-look Virtual camera, and the world models not (yet) in it. */
export function vpWorld3d(scene: Scene3D, fixtures: Fixture[], profiles: ReadonlyMap<string, FixtureProfile>): { json: string; pending: string[] } {
  const models: unknown[] = [];
  const pending: string[] = [];
  const world = worldFlag(true);
  for (const m of worldModels(scene)) {
    const g = new THREE.Group();
    if (isSplatModel(m)) {
      if (!m.path) continue;
      const c = splatCache(m.path);
      if (c.state !== 'ok') { if (c.state === 'loading') pending.push(m.id); continue; }
      applyModelTransform(g, m);
      g.updateMatrixWorld(true);
      models.push(splatEntry(m.id, c.v, g.matrixWorld, splatCropOf(m.splat?.crop), splatLookOf(m), world));
    } else if (m.kind === 'plane') {
      applyModelTransform(g, m);
      g.updateMatrixWorld(true);   // the quad is the group's only child, unmoved: its world matrix is the group's
      // A screen bound to a TIMELINE LAYER shows that layer's hidden surface (venueLayerSurface — nativeLink composites
      // it whenever a Virtual camera surface exists), as the Simple look's modelEntry does. It was passed as null here,
      // and the engine drew the screen BLACK in the camera's picture — a full-frame screen then hid the HDRI too.
      // KC4: a talent card — its group is its feet (applyModelTransform, as the editor's PlaneObject), the engine sizes and
      // turns it to the tracked camera (view3d.rs card_matrix).
      models.push(planeEntry(m.id, m.layerId ? venueLayerSurface(m.layerId) : (m.surfaceId ?? null), 16 / 9, 1, g.matrixWorld, world, m.cutout === true, cardOf(m)));
    } else {
      if (!m.path) continue;
      const f = load(m.path);
      if (f.state !== 'ok') { if (f.state === 'loading') pending.push(m.id); continue; }
      const cloned = recenterClone(f.scene, m.origin);
      g.add(cloned);
      applyModelTransform(g, m);
      g.updateMatrixWorld(true);
      // The same for a venue file's meshes bound to a layer (engineContent leaves their surface null, `layer` set).
      const e = glbEntry(m.id, m.path, cloned, m, world) as { content: { src: { surface: string | null; layer?: string }[] } | null };
      for (const s of e.content?.src ?? []) if (s.surface === null && s.layer) s.surface = venueLayerSurface(s.layer);
      models.push(e);
    }
  }
  const env = scene.environmentMap?.path ? envOf(scene.environmentMap.path) : { atlas: null, rest: null };
  const beams = sceneBeams(scene, profiles, true, engineEnvMap(scene, env.atlas, env.rest));
  return { json: sceneMessage(models, [], [], fixtures, beams), pending };
}
