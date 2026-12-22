import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { Fixture, FixtureProfile } from '../../types';
import { computeLedPositions, effectivePos, effectiveRot, meanScale, authoredRot, effectiveScale, effectiveScale3 } from '../../services/led3dLayout';
import { dims as moverDims } from './MoverBodies';
import { gizmoDelta, gestureSummary, type GizmoBasis, type GizmoStart } from './gizmoDelta';
import { setPreview, clearPreview, beginPreview, type FixtureTransform } from './fixturePreview';
import { getLivePreview, type SnapSettings } from '../../services/scene3dQuality';
import { isResolvedLight } from '../../services/fixtureKind';
import { rigMetrics, mountShift } from '../../services/profileRig';
import { isLight } from '../../services/fixtureKind';
import { modelScaleXYZ, SPLAT_LOOK_DEFAULTS, ENV_MAP_DEFAULTS, type Scene3D, type SceneModel, type EngineGizmoGesture, type Scene3DBackdrop } from '../../../../shared/protocol';
import type { EnvSun } from '../../services/envAtlas';
import { RENDERED_LIGHT_GAIN } from './RenderedMode';
import { findScreens } from './modelScreens';
import { usesProjectedUv, DEFAULT_BIAS_M } from './projectedMapping';
import { vpEngineProj, vpUnderOf, vpViewProj } from '../../services/vpProjection';
import { docStore } from '../../state/docStore';
import { venueLayerSurface } from '../../engine/venueLayerId';

// E4a — THE ENGINE'S 3D VIEW, editor half (engine half: engine/artlux-engine/src/view3d.rs; plans/
// native-engine.md E4, plans/3d-workbench.md Phase 4).
//
// The detached 3D view is drawn by the NATIVE ENGINE in its own window — any screen, its own swapchain,
// nothing rebuilt when it moves (a GPU viewport cannot leave the editor window, native-engine.md §9a). The
// engine already has every surface's picture and the LED colours; what it does not have is WHERE THINGS
// ARE in 3D. This sends exactly that, read off the editor's own three.js scene — so a model's recentre, a
// gizmo drag's commit, a .blend reload all reach the engine as the world matrices the editor itself draws
// with, and nothing is re-derived on the other side:
//   - models: each venue GLB's file and the world matrix of its recentred root (ModelObject tags it
//     `userData.enginePath`), each screen's quad and the surface it shows (PlaneObject `enginePlane`);
//   - leds: every pixel fixture's LED world positions (led3dLayout.computeLedPositions — the editor's
//     InstancedLeds positions), in the order of their texels in the engine's composed buffer;
//   - lights: each light fixture's housing position and, for a light whose profile resolves, its BEAM's fixed
//     half — the lens apex in world space (effectivePos + the rig's lens offset turned by the fixture's rotation +
//     the mounting lift, exactly Beams.tsx), that base rotation, the pan / tilt mid-points and the lens half-angle.
//     The moving half (intensity, colour, pan, tilt, zoom) the ENGINE resolves itself each tick (E4b,
//     lightpack.rs Head::resolve); `beams` carries the look (haze, diagram cones, Rendered) and the selection;
//   - content: what every mesh of a venue file WEARS — a named screen's surface, the whole model's
//     surface through its UVs or PROJECTED from a projector (engineContent below);
//   - lines: the projector frustums (anything tagged `userData.engineLine`), in world space.
// Sent only while the view is open, at most four times a second, and only when it changed (one string
// compare). Pointer-rate work stays out of React: this is a timer, not state.

const PERIOD_MS = 250;
/** While a drag is under way (a model's gizmo, a crop handle — LIVE.begin / end), the scene goes out every LIVE_MS:
 *  the owner asked for realtime feedback in BOTH 3D views while translating / rotating / scaling (2026-12-02) — at 4 Hz
 *  the engine's window jumped after the drag instead of following it. Idle, it stays at 4 Hz (the scene can be large). */
const LIVE_MS = 33;
let liveDrags = 0;
export const engineLive = {
  begin() { liveDrags += 1; },
  end() { liveDrags = Math.max(0, liveDrags - 1); },
};
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** One content source as the engine draws it: a surface's live picture (null = a binding the engine cannot
 *  draw, e.g. a timeline layer — dark, as the editor shows a binding with no frame), optionally projected. */
interface EngineSrc {
  surface: string | null;
  /** The timeline layer a null `surface` is bound to (E6f: a calibrated output draws it — venueLink). */
  layer?: string;
  /** `throw` (D5d): clip w of the model's bounds centre — how far along the projector's axis its target sits; the
   *  engine's projector LIGHT lands at the picture's own brightness there. */
  proj?: { view: number[]; eye: number[]; soft: number; cull: boolean; occlude: boolean; bias: number; throw?: number;
    /** VP3-1: the tracked camera this projection follows (the engine re-aims it per frame from its tracker). */
    follow?: string };
  /** VP3-3: the OUTER source — what the mesh shows where `proj` does not reach (`mix(under, inner, w)`, w = proj's
   *  own edge ramp × facing × visibility). `proj` absent = the mesh's authored UVs. Only next to a `proj`. */
  under?: { surface: string; proj?: NonNullable<EngineSrc['proj']> };
}

/**
 * VP3-3: a projected model's OUTER source as the engine takes it (`under` next to `surface`/`proj`), or undefined.
 * Projected from a camera (`uvProjUnder.from = 'vp:<id>'`, usually a FIXED stage eye) it is a projection like any
 * other — `follow` included, so a tracked one is re-aimed by the engine too — with a hard edge, no facing test and no
 * occlusion: the three.js twin (projectedMapping.ts) has no second depth map, and the two must draw the same picture.
 * A `vp:` camera that no longer exists falls back to authored UVs, in both renderers. Shared with venueLink.
 */
export function engineUnder(model: SceneModel, r: (v: number) => number = (v) => v): EngineSrc['under'] {
  const u = model.uvMode === 'projected' ? model.uvProjUnder : undefined;
  if (!u?.surfaceId) return undefined;
  const id = vpUnderOf(model);
  const c = id ? docStore.getSlice('vp')?.cameras.find((x) => x.id === id) : undefined;
  if (!c) return { surface: u.surfaceId };
  const v = vpViewProj(c);
  return { surface: u.surfaceId,
    proj: { view: v.view.map(r), eye: v.eye.map(r), soft: 0, cull: false, occlude: false, bias: DEFAULT_BIAS_M, follow: c.id } };
}

/**
 * What each mesh of a venue file wears, with the precedence modelScreens.assignContentMaterials applies
 * (a BOUND named screen wears its own; every other mesh the model's; neither → the file's material).
 * `mesh[i]` is the i-th Mesh of `root` in three's traversal order — the order the engine's loader walks
 * the file's (node, triangle primitive) pairs in — an index into `src`, or −1 for the file's own material.
 * `exact`: the projection unrounded (E6f: a calibrated OUTPUT is held to the projector window's pixels; the
 * view's 1e-4 is ~0.06 texel at 1280 — fine for a preview, a visible ±1 on the wall).
 */
/** D5d: clip w of `root`'s world bounds centre under a projector's view-projection (column-major, three's) — the
 *  distance along the projector's axis to what it is projecting onto. 0 when the bounds are empty or behind it. */
function projThrow(root: THREE.Object3D, vp: number[]): number {
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return 0;
  const c = box.getCenter(new THREE.Vector3());
  return Math.max(0, vp[3] * c.x + vp[7] * c.y + vp[11] * c.z + vp[15]);
}

/**
 * A model's projection as the engine takes it, or undefined. VP3-1: a model projected from a TRACKED CAMERA
 * (`uvProjFrom = 'vp:<id>'`) carries `follow: <id>` — the engine re-aims it from its own tracker every frame — and a
 * POSE-INDEPENDENT view (the camera at its stage origin, services/vpProjection.ts), never the editor's live copy: a
 * moving camera must not change this JSON, or the whole scene3d message would be rebuilt and re-sent at tracker rate.
 * Shared with venueLink (the calibrated-output doc), so both paths say the same thing.
 */
export function engineProj(model: SceneModel, throwOf?: (view: number[]) => number, r: (v: number) => number = (v) => v):
  EngineSrc['proj'] {
  const vp = vpEngineProj(model, docStore.getSlice('vp'));
  const base = vp ? { view: vp.view, eye: vp.eye } : usesProjectedUv(model) ? { view: model.uvProjView!, eye: model.uvProjEye ?? [0, 0, 0] } : null;
  if (!base) return undefined;
  return {
    view: base.view.map(r), eye: base.eye.map(r),
    soft: model.uvProjSoft ?? 0, cull: !!model.uvProjCull,
    // Occlusion asks usesProjectedOcclusion, which needs a matrix; a followed model has one by construction.
    occlude: !model.uvProjOccludeOff, bias: model.uvProjBias ?? DEFAULT_BIAS_M,
    ...(throwOf ? { throw: r(throwOf(base.view)) } : {}),
    ...(vp ? { follow: vp.follow } : {}),
  };
}

export function engineContent(root: THREE.Object3D, model: SceneModel, exact = false): { src: EngineSrc[]; mesh: number[] } | null {
  const src: EngineSrc[] = [];
  const r = exact ? (v: number) => v : r4;
  let whole = -1;
  if (model.layerId || model.surfaceId) {
    whole = src.length;
    const proj = engineProj(model, (v) => r(projThrow(root, v)), r);
    const under = proj ? engineUnder(model, r) : undefined;
    src.push({
      surface: model.layerId ? null : model.surfaceId!,
      ...(model.layerId ? { layer: model.layerId } : {}),
      proj,
      ...(under ? { under } : {}),
    });
  }
  const screenSrc = new Map<string, number>();
  for (const [name, b] of Object.entries(model.screens ?? {})) {
    if (!b.layerId && !b.surfaceId) continue;
    screenSrc.set(name, src.length);
    src.push({ surface: b.layerId ? null : b.surfaceId!, ...(b.layerId ? { layer: b.layerId } : {}) });
  }
  if (src.length === 0) return null;
  const screenOf = new Map<string, string>();
  for (const [name, meshes] of findScreens(root)) for (const m of meshes) screenOf.set(m.uuid, name);
  const mesh: number[] = [];
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const s = screenOf.get(o.uuid);
    mesh.push((s !== undefined ? screenSrc.get(s) : undefined) ?? whole);
  });
  return { src, mesh };
}

// ── THE MODEL ENTRIES — one writer per kind, shared by the two paths that describe the 3D world to the engine: the
// CANVAS path (buildScene, reading the editor's own three.js scene for the engine's 3D window) and the DOCUMENT path
// (venueLink.vpWorld3d, VP3-4: a Full-look Virtual camera's world, built with no canvas so a headless show has it).
// The key order IS the wire format; the scene3d message is compared byte for byte across this refactor.
type WorldFlag = { vpWorld?: true };
/** VP3-2: a VIRTUAL WORLD model is flagged, so the engine keeps it out of projector depth / occlusion and never projects
 *  venue content onto it. */
export const worldFlag = (on: boolean): WorldFlag => (on ? { vpWorld: true } : {});
/** G1-2: a Gaussian-splat capture — its cache (main's prepareSplat), placed by its group's world matrix. */
export function splatEntry(id: string, cache: string, matrix: THREE.Matrix4, crop: unknown, look: unknown, world: WorldFlag) {
  return { id, kind: 'splat', path: cache, matrix: matrix.elements.map(r4), ...(crop ? { crop } : {}), ...((look as object | undefined) ?? {}), ...world };
}
/** A flat screen: the surface it shows (a timeline-layer binding names its hidden `venuelayer:` surface — null draws
 *  dark) and its quad. */
/** KC4: a talent card's settings as the engine takes them (view3d.rs Card). */
export interface EngineCard { crop: number[]; face: boolean }
export function planeEntry(id: string, surfaceId: string | null, w: number, h: number, matrix: THREE.Matrix4, world: WorldFlag, cutout = false, card: EngineCard | null = null) {
  // KC3: `cutout` only when on — a screen without it serializes byte-for-byte as before. KC4: a cut-out screen is a
  // talent card: `matrix` is then its FEET (the model's own transform), and the engine sizes and turns it (card_matrix).
  return { id, kind: 'plane', surfaceId, w, h, matrix: matrix.elements.map(r4), ...world, ...(cutout ? { cutout: true } : {}), ...(cutout && card ? { card: { crop: card.crop.map(r4), face: card.face } } : {}) };
}
/** KC4: a model's talent card, or null (a cut-out plane is one). */
export function cardOf(m: SceneModel): EngineCard | null {
  return m.kind === 'plane' && m.cutout ? { crop: m.cardCrop ?? [0, 0, 0, 0], face: m.cardFixed !== true } : null;
}
/** A venue file: its recentred root's world matrix and what each of its meshes wears (engineContent). */
export function glbEntry(id: string, path: string, root: THREE.Object3D, model: SceneModel | undefined, world: WorldFlag) {
  return { id, kind: 'glb', path, matrix: root.matrixWorld.elements.map(r4), content: model ? engineContent(root, model) : null, ...world };
}
/** G4-1: a scan's look as the engine takes it (SplatObject tags its group with this). */
export function splatLookOf(m: SceneModel) {
  const lk = m.splat;
  return { look: lk?.look ?? SPLAT_LOOK_DEFAULTS.look, house: lk?.house ?? SPLAT_LOOK_DEFAULTS.house, exposure: lk?.exposure ?? SPLAT_LOOK_DEFAULTS.exposure, shine: lk?.shine ?? SPLAT_LOOK_DEFAULTS.shine };
}
/** G1-3d: a scan's crop as the engine takes it (null: none). */
export const splatCropOf = (crop: { on?: boolean; min: number[]; max: number[] } | null | undefined) => (crop?.on ? { min: crop.min, max: crop.max } : null);

/** THE scene3d message, from the editor's three.js scene. `keep` narrows the MODELS (and splats / screens) it lists,
 *  nothing else: absent, every visible model — byte-for-byte what it always was. */
type ModelKeep = (o: THREE.Object3D) => boolean;
export function buildScene(scene: THREE.Scene, fixtures: Fixture[], beams: EngineBeams, keep?: ModelKeep): string {
  const models: unknown[] = [];
  scene.updateMatrixWorld();
  scene.traverse((o) => {
    if (!o.userData?.modelId || !o.visible) return;
    if (keep && !keep(o)) return;
    const world = worldFlag(o.userData.vpWorld === true);
    // G1-2: a Gaussian-splat capture (SplatObject) — its cache, placed by the group's world matrix (the engine draws the
    // splats; the editor shows their point preview). Absent until main has made the cache.
    if (typeof o.userData.engineSplat === 'string' && o.userData.engineSplat) {
      models.push(splatEntry(o.userData.modelId, o.userData.engineSplat, o.matrixWorld, o.userData.engineSplatCrop, o.userData.engineSplatLook, world));
      return;
    }
    const plane = o.userData.enginePlane as { surfaceId: string | null; layerId?: string | null } | undefined;
    if (plane) {
      const mesh = o.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh | undefined;
      if (!mesh) return;
      const g = mesh.geometry as THREE.PlaneGeometry;
      // A screen bound to a TIMELINE LAYER shows that layer's hidden surface (nativeLink composites it while the engine
      // window is open — setEngineViewOpen), as vpWorld3d and a calibrated venue do. It was sent as null and the engine
      // window drew the screen BLACK (the owner saw it on the truck scan, v0.39.0-rc.6).
      const sid = plane.layerId ? venueLayerSurface(plane.layerId) : plane.surfaceId;
      const card = (o.userData.engineCard as EngineCard | null | undefined) ?? null;
      // KC4: a card sends its feet (the group's matrix); a plain screen its quad's own.
      models.push(planeEntry(o.userData.modelId, sid, g.parameters?.width ?? 16 / 9, g.parameters?.height ?? 1, card ? o.matrixWorld : mesh.matrixWorld, world, o.userData.engineCutout === true, card));
      return;
    }
    o.traverse((c) => {
      if (typeof c.userData?.enginePath === 'string' && c.userData.enginePath) {
        // The same for a venue file's meshes bound to a layer (engineContent leaves their surface null, `layer` set).
        const e = glbEntry(o.userData.modelId, c.userData.enginePath, c, c.userData.engineModel as SceneModel | undefined, world);
        for (const s of e.content?.src ?? []) if (s.surface === null && s.layer) s.surface = venueLayerSurface(s.layer);
        models.push(e);
      }
    });
  });
  // G1-3d: DRAG HANDLES the editor owns (a crop box's faces — userData.engineHandle {id, r}): where they are, how big,
  // so a press on one in the engine's window grabs it there (view3dHandle) instead of orbiting.
  const handles: unknown[] = [];
  const hv = new THREE.Vector3(), hs = new THREE.Vector3();
  scene.traverse((o) => {
    const h = o.userData?.engineHandle as { id: string; r: number } | undefined;
    if (!h || !o.visible) return;
    o.getWorldPosition(hv); o.getWorldScale(hs);
    handles.push({ id: h.id, at: [r4(hv.x), r4(hv.y), r4(hv.z)], r: r4(h.r * Math.max(hs.x, hs.y, hs.z)) });
  });
  // Projector frustums (ProjectorFrustum, the file-projector markers): world-space segments, colour
  // LINEAR (three keeps material colours in its linear working space; the engine's target is sRGB).
  const lines: number[] = [];
  const v = new THREE.Vector3();
  scene.traverseVisible((o) => {
    if (!o.userData?.engineLine || !(o as THREE.LineSegments).isLineSegments) return;
    const seg = o as THREE.LineSegments;
    const pos = seg.geometry.getAttribute('position');
    const col = ((Array.isArray(seg.material) ? seg.material[0] : seg.material) as THREE.LineBasicMaterial).color ?? new THREE.Color(1, 1, 1);
    if (!pos) return;
    for (let i = 0; i + 1 < pos.count; i += 2) {
      for (const k of [i, i + 1]) {
        v.fromBufferAttribute(pos, k).applyMatrix4(seg.matrixWorld);
        lines.push(r4(v.x), r4(v.y), r4(v.z), r4(col.r), r4(col.g), r4(col.b));
      }
    }
  });
  return sceneMessage(models, handles, lines, fixtures, beams);
}

/** The rest of the scene3d message — LEDs, lights, the look, the editor's overlays — around the models, handles and
 *  lines either path collected. The document path (venueLink.vpWorld3d) passes no handles or lines. */
export function sceneMessage(models: unknown[], handles: unknown[], lines: number[], fixtures: Fixture[], beams: EngineBeams): string {
  const leds = fixtures.filter((f) => !isLight(f) && (f.ledCount | 0) > 0).map((f) => ({ id: f.id, pos: Array.from(computeLedPositions(f), r4) }));
  const lights = fixtures.filter((f) => isLight(f)).map((f) => {
    const p = effectivePos(f);
    const out: Record<string, unknown> = { id: f.id, pos: [r4(p.x), r4(p.y), r4(p.z)] };
    if (isResolvedLight(f, beams.profiles)) {
      // Beams.tsx, the fixed half: the beam leaves the LENS, turned with the fixture, lifted by its mount.
      const rm = rigMetrics(beams.profiles.get(`${f.profileId}`)!);
      const scale = meanScale(f);
      const q = new THREE.Quaternion().setFromEuler(effectiveRot(f));
      const apex = new THREE.Vector3(rm.lens.x * scale, rm.lens.y * scale, rm.lens.z * scale).applyQuaternion(q).add(p);
      apex.y += mountShift(f.mount, rm, scale);
      Object.assign(out, { apex: [r4(apex.x), r4(apex.y), r4(apex.z)], q: [q.x, q.y, q.z, q.w].map((x) => Math.round(x * 1e6) / 1e6), panMid: rm.panMid, tiltMid: rm.tiltMid, lensHalf: rm.lensHalf,
        // Q1: the beam's field edge and the lens's radius (× the fixture's scale).
        fieldRatio: rm.fieldRatio, lensR: r4(rm.lensR * scale) });
      // MoverBodies' body: base, yoke and barrel head from the profile's physical size, × the fixture's per-axis scale,
      // the base lifted so its MOUNTING face sits at position3D (mountShift on scale.y, as MoverBodies does); the yoke
      // and the head's pivot stacked up the fixture's local Y. The engine turns them with the live pan / tilt.
      const d = moverDims(beams.profiles.get(`${f.profileId}`));
      const s3 = effectiveScale3(f);
      const root = p.clone(); root.y += mountShift(f.mount, rm, s3.y);
      const sz = (v: readonly number[]) => [r4(v[0] * s3.x), r4(v[1] * s3.y), r4(v[2] * s3.z)];
      out.body = { root: [r4(root.x), r4(root.y), r4(root.z)], base: sz(d.base), yoke: sz(d.yoke), head: sz(d.head),
        yokeY: r4((d.base[1] * 0.5 + d.yoke[1] * 0.5) * s3.y), headY: r4((d.base[1] * 0.5 + d.yoke[1]) * s3.y) };
    }
    return out;
  });
  const gz = beams.gizmo;
  const tool = gz && (gz.mode === 'translate' || gz.mode === 'rotate' || gz.mode === 'scale') ? gz.mode : null;
  const g = gz && tool ? gizmoAnchor(gz.fixtures, gz.space, gz.activeId) : null;
  // A selected VENUE MODEL has its own handles (ModelObject / PlaneObject's TransformControls: world space, no snap,
  // Move even in Box select) — the engine draws those instead; the fixture gizmo is empty then anyway.
  const mg = beams.model ? modelGizmo(beams.model, beams.modelMode ?? 'translate') : null;
  // THE HANDLES' AXES, as three's TransformControls orients them: Move and Rotate follow the space toggle (the
  // anchor's rotation in Object, the room's in World); Scale is ALWAYS the anchor's own (three refuses to world-
  // align scale handles — gizmoDelta's scale is read in that frame). The snap is the one for this tool.
  const handleQ = g && (tool === 'scale' || g.space === 'local') ? [g.q.x, g.q.y, g.q.z, g.q.w] : [0, 0, 0, 1];
  const snap = gz?.snap?.on ? (tool === 'rotate' ? gz.snap.rotate : tool === 'scale' ? gz.snap.scale : gz.snap.move) : null;
  return JSON.stringify({ models, leds, lights, lines, handles, beams: { haze: r4(beams.haze), cones: beams.cones, rendered: beams.rendered, selected: beams.selected, lightGain: r4(beams.lightGain ?? 0), env: !!beams.env, glow: r4(beams.glow ?? 1), projBeams: r4(beams.projBeams ?? 1), ledLights: r4(beams.ledLights ?? 1), upscaling: beams.upscaling ?? 'auto', refineStill: !!beams.refineStill, render: beams.render ?? {}, envMap: beams.envMap ?? null },
    grid: { visible: beams.grid, labels: beams.gridLabels },
    gizmo: mg ?? (g ? { mode: tool, at: [r4(g.at.x), r4(g.at.y), r4(g.at.z)], q: handleQ.map((x) => Math.round(x * 1e6) / 1e6), snap } : null),
    selectedModel: beams.selectedModel ?? null,
    // D4d: the four views (Top / Perspective / Front / Right) — the engine window draws them when the editor does.
    layout: beams.quad ? 'quad' : 'single' });
}

/** E4b: a venue model's handles, as its TransformControls draws them — at the model's position; room axes for Move
 *  and Rotate (the default 'world' space), the model's own for Scale; no snap. */
function modelGizmo(m: SceneModel, mode: 'translate' | 'rotate' | 'scale') {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rotation.x * DEG, m.rotation.y * DEG, m.rotation.z * DEG));
  return { mode, model: true, at: [r4(m.position.x), r4(m.position.y), r4(m.position.z)],
    q: (mode === 'scale' ? [q.x, q.y, q.z, q.w] : [0, 0, 0, 1]).map((x) => Math.round(x * 1e6) / 1e6), snap: null };
}
const DEG = Math.PI / 180;

/**
 * E4b — WHERE THE GIZMO SITS, exactly as FixtureGizmo parks its anchor: the selection's centroid; oriented to the
 * ACTIVE fixture with "Object" axes, to a lone fixture's own rotation in "World" (three world-aligns translate
 * handles regardless), identity for a group. The engine draws the handles there; a drag comes back as an offset.
 */
export function gizmoAnchor(fixtures: readonly Fixture[], space: 'world' | 'local', activeId: string | null | undefined) {
  if (!fixtures.length) return null;
  const at = new THREE.Vector3();
  for (const f of fixtures) at.add(effectivePos(f));
  at.divideScalar(fixtures.length);
  const active = (activeId && fixtures.find((f) => f.id === activeId)) || fixtures[0];
  const e = space === 'local' ? effectiveRot(active) : fixtures.length === 1 ? effectiveRot(fixtures[0]) : new THREE.Euler();
  return { at, q: new THREE.Quaternion().setFromEuler(e), space };
}

// ── E4b: a drag on the ENGINE window's gizmo, applied as the editor's own gizmo applies one ──────────────────
// The same `gizmoDelta` as FixtureGizmo (the one definition of what a drag means), the same preview channel
// (fixturePreview: the editor's views follow at pointer rate, no document write), undo recorded on the FIRST
// movement, one commit on release. The engine sends the gesture (offset, world rotation, per-axis scale); the
// anchor is re-derived here from the selection as it was at the grab and the gesture composed onto it exactly as
// three's TransformControls moves its object — position + offset, rotation · anchor quaternion (world), scale ×
// factor — so gizmoDelta reads it the way it reads the editor's own handles. The tool is the one at the grab.
let engineGesture: { start: GizmoStart[]; basis: GizmoBasis; mode: 'translate' | 'rotate' | 'scale'; moved: boolean } | null = null;
// A VENUE MODEL's drag: the model as it was at the grab. The gesture is composed onto it as its TransformControls
// moves its group (position + offset, rotation · quaternion in world, scale × factor in its own frame) and
// committed once through the model's own commit (onCommitModel), one undo step.
let engineModelGesture: { model: SceneModel; moved: boolean } | null = null;
export function applyEngineModelGizmo(
  phase: 'start' | 'move' | 'end', gesture: EngineGizmoGesture,
  ctx: { model: SceneModel | null | undefined; onRecordHistory: () => void; onCommit: (id: string, t: { position: { x: number; y: number; z: number }; rotation: { x: number; y: number; z: number }; scaleXYZ: [number, number, number] }) => void },
): boolean {
  if (phase === 'start') { engineModelGesture = ctx.model ? { model: ctx.model, moved: false } : null; return !!ctx.model; }
  const g = engineModelGesture;
  if (!g) return false;
  const { delta, rot, scale } = gesture;
  const moved = delta.some((x) => Math.abs(x) > 1e-9) || Math.abs(rot[3]) < 1 - 1e-9 || scale.some((x) => Math.abs(x - 1) > 1e-9);
  if (phase === 'move') { if (moved && !g.moved) { g.moved = true; ctx.onRecordHistory(); } return true; }
  engineModelGesture = null;
  if (!moved) return true;
  if (!g.moved) ctx.onRecordHistory();
  const m = g.model;
  const q = new THREE.Quaternion(rot[0], rot[1], rot[2], rot[3]).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(m.rotation.x * DEG, m.rotation.y * DEG, m.rotation.z * DEG)));
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  const [sx, sy, sz] = modelScaleXYZ(m);
  ctx.onCommit(m.id, {
    position: { x: m.position.x + delta[0], y: m.position.y + delta[1], z: m.position.z + delta[2] },
    rotation: { x: e.x / DEG, y: e.y / DEG, z: e.z / DEG },
    scaleXYZ: [Math.max(0.0001, sx * scale[0]), Math.max(0.0001, sy * scale[1]), Math.max(0.0001, sz * scale[2])],
  });
  return true;
}

export function applyEngineGizmo(
  phase: 'start' | 'move' | 'end', gesture: EngineGizmoGesture,
  ctx: { fixtures: readonly Fixture[]; mode: string; space: 'world' | 'local'; activeId: string | null | undefined; onRecordHistory: () => void; onCommit: (u: Array<{ id: string } & FixtureTransform>) => void },
): void {
  if (phase === 'start') {
    const a = gizmoAnchor(ctx.fixtures, ctx.space, ctx.activeId);
    const mode = ctx.mode === 'rotate' || ctx.mode === 'scale' ? ctx.mode : ctx.mode === 'translate' ? 'translate' : null;
    if (!a || !mode) { engineGesture = null; return; }
    engineGesture = {
      basis: { centroid: a.at.clone(), quat: a.q.clone(), scale: new THREE.Vector3(1, 1, 1) },
      start: ctx.fixtures.map((f) => ({ id: f.id, pos: effectivePos(f), rot: authoredRot(f), scale: effectiveScale(f) })),
      mode, moved: false,
    };
    beginPreview(getLivePreview());
    return;
  }
  const g = engineGesture;
  if (!g) return;
  const { delta, rot, scale } = gesture;
  const anchor = new THREE.Object3D();
  anchor.position.copy(g.basis.centroid).add(new THREE.Vector3(delta[0], delta[1], delta[2]));
  anchor.quaternion.set(rot[0], rot[1], rot[2], rot[3]).multiply(g.basis.quat);
  anchor.scale.set(scale[0], scale[1], scale[2]);
  const moved = delta.some((x) => Math.abs(x) > 1e-9) || Math.abs(rot[3]) < 1 - 1e-9 || scale.some((x) => Math.abs(x - 1) > 1e-9);
  if (phase === 'move') {
    if (!moved) return;
    if (!g.moved) { g.moved = true; ctx.onRecordHistory(); }
    setPreview(gizmoDelta(g.start, g.basis, anchor, g.mode), gestureSummary(g.start, g.basis, anchor, g.mode));
    return;
  }
  // end
  engineGesture = null;
  clearPreview();
  if (!moved) return;   // grabbed and let go where it was: nothing to record or commit
  if (!g.moved) ctx.onRecordHistory();
  ctx.onCommit(gizmoDelta(g.start, g.basis, anchor, g.mode));
}

/** How the beams look, as the editor's Beams is told (Simulator3D): haze, the cone diagram, the Rendered look, and
 *  the heads being aimed (they get the whole diagram). */
export interface EngineBeams { profiles: ReadonlyMap<string, FixtureProfile>; haze: number; cones: boolean; rendered: boolean; selected: readonly string[];
  /** The editor's fixture gizmo: the selection it drives, its tool and axes, the snap — the engine draws Move. */
  gizmo?: { fixtures: readonly Fixture[]; mode: string; space: 'world' | 'local'; activeId: string | null | undefined; snap?: SnapSettings };
  /** The heads' spotlights' gain, as MoverLights is given it (0: the rig does not light the venue). */
  lightGain?: number;
  /** The scene's Environment toggle (Lighting.tsx `env`) — Shaded's ambient / hemisphere fill, 0.8 / 0.7 or 0.35 / 0.3. */
  env?: boolean;
  /** scene3D.glowStrength (the bloom's strength × it) and scene3D.projectorBeams (the projectors' light in the haze × it). */
  glow?: number;
  projBeams?: number;
  /** scene3D.ledLights — the LED fixtures' light on the room × it (D6a). */
  ledLights?: number;
  /** scene3D.upscaling — 'auto' (R4-5: DLAA up to 1440p, Quality above), DLAA, a DLSS Super Resolution mode, or 'off' (SMAA) (R3). */
  upscaling?: string;
  /** scene3D.refineStill — photo mode: a path tracer refines the still view (R2). */
  refineStill?: boolean;
  /** scene3D.render — the engine's render settings (the Rendering section). */
  render?: Record<string, number | boolean>;
  /** P3: scene3D.environmentMap, once its prefiltered atlas is made (envAtlas.ts) — the atlas file, its intensity,
   *  its turn about the vertical (radians), P4's backdrop (blur; Grounded's projection height and dome radius, m).
   *  null: the studio room. */
  envMap?: { atlas: string; intensity: number; rotation: number; backdrop: Scene3DBackdrop; blur: number; groundHeight: number; groundSize: number;
    groundX: number; groundZ: number; lightingDistance: number;
    /** P5: the atlas with the bright part lifted out, and that part as lights (envAtlas.ts liftSuns) — absent: none. */
    restAtlas?: string; suns?: { dir: [number, number, number]; cos: number; e: [number, number, number] }[] } | null;
  /** The venue model / screen selected in the editor — outlined in the engine window, with its own handles. */
  selectedModel?: string | null;
  model?: SceneModel | null;
  modelMode?: 'translate' | 'rotate' | 'scale';
  /** The editor's floor grid and its numbers (scene3D.gridVisible / gridLabels) — the engine view follows them. */
  grid: boolean; gridLabels: boolean;
  /** D4d: the editor's 3D view is in the four-view layout (services/view3d `quad`) — the engine window follows it. */
  quad?: boolean }

/** THE SCENE'S half of EngineBeams — what the project says about the look (haze, light gain, glow, the render settings,
 *  the HDRI), computable with no component mounted: Simulator3D adds the editor's half (selection, gizmo, grid, quad)
 *  for the engine's window, and VP3-4's Full-look Virtual camera (venueLink.vpWorld3d) uses it as it is. `look`: the
 *  Rendered look (the camera's always is) or Shaded. `envMap`: engineEnvMap, once its atlas is made. */
export function sceneBeams(scene3D: Scene3D, profiles: ReadonlyMap<string, FixtureProfile>, look: boolean, envMap: EngineBeams['envMap']): EngineBeams {
  // venueLit / lightGain (Simulator3D): Rendered always lights the room from the rig, at the authored gain or 1.
  const venueLit = look || (scene3D.lightIntensity ?? 1) > 0;
  const lightGain = look ? Math.max(1, scene3D.lightIntensity ?? 1) * RENDERED_LIGHT_GAIN : scene3D.lightIntensity;
  return {
    profiles,
    // The same look Beams is given, so the engine's window draws what the editor does.
    haze: look ? Math.max(scene3D.hazeDensity ?? 0.35, 0.35) : (scene3D.hazeDensity ?? 0.35),
    cones: scene3D.beamCones !== false && !look,
    rendered: !!look,
    selected: [], grid: false, gridLabels: false,
    lightGain: venueLit ? lightGain : 0,
    // The Environment toggle, as <Lighting env> is given it: Shaded's fill is brighter with it on.
    env: !!scene3D.environment,
    glow: scene3D.glowStrength ?? 1,
    projBeams: scene3D.projectorBeams ?? 1,
    ledLights: scene3D.ledLights ?? 1,
    upscaling: scene3D.upscaling ?? 'auto',
    refineStill: !!scene3D.refineStill,
    render: (scene3D.render ?? {}) as Record<string, number | boolean>,
    envMap,
  };
}
/** P3/P5: the scene's HDRI as the engine takes it, from its prefiltered atlas and (once made) the lifted suns. null
 *  until the atlas exists — the engine keeps its studio room meanwhile. */
export function engineEnvMap(scene3D: Scene3D, atlas: string | null, rest: { file: string; suns: EnvSun[] } | null): EngineBeams['envMap'] {
  if (!atlas) return null;
  const e = scene3D.environmentMap;
  return {
    atlas,
    ...(rest && rest.suns.length ? { restAtlas: rest.file, suns: rest.suns } : {}),
    intensity: e?.intensity ?? ENV_MAP_DEFAULTS.intensity,
    rotation: ((e?.rotation ?? ENV_MAP_DEFAULTS.rotation) * Math.PI) / 180,
    backdrop: e?.backdrop ?? ENV_MAP_DEFAULTS.backdrop,
    blur: e?.blur ?? ENV_MAP_DEFAULTS.blur,
    groundHeight: e?.groundHeight ?? ENV_MAP_DEFAULTS.groundHeight,
    groundSize: e?.groundSize ?? ENV_MAP_DEFAULTS.groundSize,
    groundX: e?.groundX ?? ENV_MAP_DEFAULTS.groundX,
    groundZ: e?.groundZ ?? ENV_MAP_DEFAULTS.groundZ,
    lightingDistance: e?.lightingDistance ?? ENV_MAP_DEFAULTS.lightingDistance,
  };
}

/** Mounted inside the Canvas while the engine's 3D view is open: keeps the engine's scene current. */
export const EngineViewLink: React.FC<{ fixtures: Fixture[]; beams: EngineBeams }> = ({ fixtures, beams }) => {
  const get = useThree((s) => s.get);
  const fx = useRef(fixtures); fx.current = fixtures;
  const bm = useRef(beams); bm.current = beams;
  useEffect(() => {
    let last = '';
    let at = 0;
    const send = () => {
      at = performance.now();
      const json = buildScene(get().scene, fx.current, bm.current);
      if (json !== last) { last = json; window.artlux?.nativeEngineScene3d?.(json); }
    };
    send();
    // Ticks at the live rate; builds at 4 Hz unless a drag is live.
    const t = setInterval(() => { if (liveDrags > 0 || performance.now() - at >= PERIOD_MS) send(); }, LIVE_MS);
    return () => clearInterval(t);
  }, [get]);
  return null;
};

/** Where the editor is looking from — the engine's view opens there. */
export function editorCamera(camera: THREE.Camera, controls: unknown): { position: number[]; target: number[]; fov: number } {
  const t = (controls as { target?: THREE.Vector3 } | null)?.target ?? new THREE.Vector3();
  const fov = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? (camera as THREE.PerspectiveCamera).fov : 50;
  return { position: camera.position.toArray(), target: t.toArray(), fov };
}

// The editor camera, for the header button (outside the Canvas). Module state: one Simulator3D (guarded).
let cameraNow: (() => { position: number[]; target: number[]; fov: number }) | null = null;
export function currentEditorCamera() { return cameraNow?.() ?? null; }
/** Always mounted inside the Canvas: lets the header read where the editor is looking from. */
export const EngineCameraBridge: React.FC = () => {
  const get = useThree((s) => s.get);
  useEffect(() => {
    cameraNow = () => { const { camera, controls } = get(); return editorCamera(camera, controls); };
    return () => { cameraNow = null; };
  }, [get]);
  return null;
};
