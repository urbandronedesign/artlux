// VP3-1 — PROJECTED MAPPING FROM A TRACKED CAMERA (plans/virtual-production.md §6.1 step 3, the inner frustum).
//
// A model in projected UV mode can take its projector from three places: a frozen bake of the editor's view
// (`uvProjView`), a calibrated ProjectorOutput (`uvProjFrom = <surfaceId>`, the calibration plugin resolves it), and
// — this file — a TRACKED CINEMA CAMERA: `uvProjFrom = 'vp:<cameraId>'`. The surface then lands on the screen mesh
// exactly as the real camera must see it, which is the whole inner-frustum mechanism of in-camera VFX.
//
// THE PREFIX IS THE TYPE TAG. A ProjectorOutput's surfaceId is a plain generated id and never starts with `vp:`, so a
// tracked-camera source can sit in the same field with no migration and no collision. EVERY reader that treats
// `uvProjFrom` as a surface id must ask `isVpSource()` first (the calibration resolver, projectImport's id remap) —
// verify:invariants holds both to it.
//
// TWO CONSUMERS, TWO RATES, ONE MATRIX:
//   • the BROWSER / editor three.js path resolves with the LAST KNOWN pose (the VP plugin's vpStore, ≤4 Hz change
//     notifications) — `resolveVpProjectedScene`;
//   • the NATIVE ENGINE follows the tracker itself at its own rate (`proj.follow = <cameraId>` — engine/…/trackin.rs
//     overrides view/eye every frame). Its message therefore carries a POSE-INDEPENDENT placeholder view (the camera
//     at its stage origin) — `vpEngineProj` — so a moving camera never changes the scene3d JSON and never makes the
//     editor republish the whole scene at tracker rate. Same lens, same clip range as the engine's `vp` message
//     (vpModel.engineMessage: fovDeg, aspect, near 0.05, far 250), so the placeholder and the followed view agree the
//     instant the tracker speaks.
// Never written back into the document: the tracker is the source of truth, exactly as the projector's solve is.

import * as THREE from 'three';
import type { Scene3D, SceneModel, TrackedCamera, VpProjectData } from '../../../shared/protocol';
import { vpPictureAspect } from '../../../shared/protocol';

import { vpFollowOf, isVpSource, VP_SOURCE_PREFIX } from './vpSource';
export { VP_SOURCE_PREFIX, isVpSource, vpSourceOf, vpFollowOf, withoutVpWorld } from './vpSource';

/** The clip range the engine renders a tracked camera with (vpModel.engineMessage) — keep them in step. */
export const VP_NEAR = 0.05, VP_FAR = 250;

export interface VpPoseLike { pos: [number, number, number]; quat: [number, number, number, number] }

/** The picture's aspect (w/h) — the RECORDING format's, shared/protocol vpPictureAspect (the one rule). */
export const vpAspect = (c: TrackedCamera): number => vpPictureAspect(c);

const cam = new THREE.PerspectiveCamera();
/**
 * The camera's world → clip (three's proj × viewInverse, column-major) and its eye. With no pose, the camera's stage
 * origin (the same place the 3D overlay draws a camera that has not spoken yet), looking down its −Z.
 */
export function vpViewProj(c: TrackedCamera, pose?: VpPoseLike): { view: number[]; eye: [number, number, number] } {
  const aspect = vpAspect(c);
  const fovX = (Math.max(1, Math.min(170, c.fovDeg)) * Math.PI) / 180;
  // VP3-3 OVERSCAN (plan §5.2): both tangents × (1 + overscan) — the engine's `vp` message carries the same fraction
  // and widens its followed projection identically, so the editor's preview and the wall agree. Same aspect.
  const tanX = Math.tan(fovX / 2) * (1 + Math.max(0, c.overscan ?? 0));
  cam.fov = (2 * Math.atan(tanX / aspect) * 180) / Math.PI;   // three's fov is VERTICAL
  cam.aspect = aspect; cam.near = VP_NEAR; cam.far = VP_FAR;
  cam.updateProjectionMatrix();
  const p = pose?.pos ?? c.stage.t, q = pose?.quat ?? c.stage.r;
  cam.position.set(p[0], p[1], p[2]);
  cam.quaternion.set(q[0], q[1], q[2], q[3]);
  cam.updateMatrixWorld(true);
  const view = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).toArray();
  return { view, eye: [p[0], p[1], p[2]] };
}

/** The engine's placeholder for a followed model (see the header): view + eye at the stage origin, and `follow`. */
export function vpEngineProj(m: Pick<SceneModel, 'uvMode' | 'uvProjFrom'>, vp: VpProjectData | undefined):
  { view: number[]; eye: [number, number, number]; follow: string } | null {
  const id = vpFollowOf(m);
  const c = id ? vp?.cameras.find((x) => x.id === id) : undefined;
  return c ? { ...vpViewProj(c), follow: c.id } : null;
}

/** VP3-3: the camera a model's OUTER source (uvProjUnder) is projected from, or undefined (authored UVs / none). */
export function vpUnderOf(m: Pick<SceneModel, 'uvMode' | 'uvProjUnder'>): string | undefined {
  const u = m.uvMode === 'projected' ? m.uvProjUnder : undefined;
  return u?.surfaceId && isVpSource(u.from) ? u.from.slice(VP_SOURCE_PREFIX.length) : undefined;
}

const sameNums = (a: readonly number[] | undefined, b: readonly number[]): boolean =>
  !!a && a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Resolve every `vp:` source into the matrix + eye the shared shader consumes, from the pose `poseOf` reports (none →
 * the stage origin). IDEMPOTENT like resolveProjectedScene: unchanged models come back by identity and an unchanged
 * scene is the very object given, so a per-frame caller does not churn every 3D object's identity. A camera that no
 * longer exists leaves the model as it is (its last bake, or authored UVs) — never a wrong matrix.
 */
export function resolveVpProjectedScene(
  scene: Scene3D, vp: VpProjectData | undefined, poseOf?: (cameraId: string) => VpPoseLike | undefined,
): Scene3D {
  const models = scene.models;
  if (!models?.length || !vp?.cameras.length || !models.some((m) => vpFollowOf(m) || vpUnderOf(m))) return scene;
  const cache = new Map<string, { view: number[]; eye: [number, number, number] } | null>();
  let changed = false;
  const resolve = (id: string) => {
    if (!cache.has(id)) {
      const c = vp.cameras.find((x) => x.id === id);
      // VP3-3: a FIXED camera has no tracker — its stage offset is the whole pose, whatever the store holds.
      cache.set(id, c ? vpViewProj(c, c.source.kind === 'fixed' ? undefined : poseOf?.(id)) : null);
    }
    return cache.get(id) ?? null;
  };
  const next = models.map((m) => {
    let out = m;
    const id = vpFollowOf(m);
    const r = id ? resolve(id) : null;
    if (r && !(sameNums(m.uvProjView, r.view) && sameNums(m.uvProjEye, r.eye))) out = { ...out, uvProjView: r.view, uvProjEye: r.eye };
    // VP3-3: the OUTER source's camera, resolved the same way into uvProjUnder.view/eye (derived, never saved).
    const uid = vpUnderOf(m);
    const u = uid ? resolve(uid) : null;
    if (u && m.uvProjUnder && !(sameNums(m.uvProjUnder.view, u.view) && sameNums(m.uvProjUnder.eye, u.eye))) {
      out = { ...out, uvProjUnder: { ...m.uvProjUnder, view: u.view, eye: u.eye } };
    }
    if (out !== m) changed = true;
    return out;
  });
  return changed ? { ...scene, models: next } : scene;
}

/**
 * UX6 — SHOOT MODE'S "HIDE INNER" (plans/vp-ux.md §5.3: outer only, for lighting reference shots). A screen projected
 * from a camera in `hidden` shows its OUTER source alone: the under becomes the screen's only source — projected from
 * its own camera (a stage eye) when it was, else through the mesh's UVs. A screen with no under is left as it is (there
 * is nothing to show instead; the Shoot panel does not offer Hide inner without an outside view).
 *
 * Live state, never written to the document — applied on the way out at EVERY consumer of the resolved scene, before
 * resolveVpProjectedScene (which then aims the promoted under like any projection): the editor's 3D view
 * (Simulator3D), the engine's venue (App → nativeLink.setVenue) and a projector window's scene (App). Identity-
 * preserving: with nothing hidden the very scene given comes back.
 */
export function vpHideInner(scene: Scene3D, hidden: ReadonlySet<string>): Scene3D {
  if (!hidden.size || !scene.models?.length) return scene;
  let changed = false;
  const models = scene.models.map((m) => {
    const id = vpFollowOf(m);
    const u = m.uvProjUnder;
    if (!id || !hidden.has(id) || !u?.surfaceId) return m;
    changed = true;
    const { uvProjUnder: _u, ...rest } = m;
    return u.from
      ? { ...rest, surfaceId: u.surfaceId, uvProjFrom: u.from, uvProjSoft: 0, uvProjCull: false, uvProjView: undefined, uvProjEye: undefined }
      : { ...rest, surfaceId: u.surfaceId, uvMode: undefined, uvProjFrom: undefined, uvProjSoft: undefined, uvProjView: undefined, uvProjEye: undefined };
  });
  return changed ? { ...scene, models } : scene;
}
