import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useGLTF, TransformControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { isWebGPURenderer } from './renderer3d';
import * as THREE from 'three';
import { ledUnderPointer } from './pickPriority';
import { snapToVertex, updateSnapHover, setSnapHover } from './vertexSnap';
import { SceneModel, ScreenBinding } from '../../../../shared/protocol';
import { findScreens, assignContentMaterials, newContentSwap, disposeContentSwap, type ContentSwap, publishModelScreens, focusScreen, screenUnder, findProjectors, publishModelProjectors } from './modelScreens';
import { useLayerTexture } from './useLayerTexture';
import { useSurfaceTexture } from './useSurfaceTexture';
import { blankMap } from './blankMap';
import { recenterClone, applyModelTransform } from './venuePlacement';
import { makeProjectedMaterial, usesProjectedUv, usesProjectedOcclusion, DEFAULT_BIAS_M, type ProjectedMaterial } from './projectedMapping';
import { registerDepthCaster, unregisterDepthCaster, setDepthRequest } from './projectorDepth';
import { registerVenueMesh, unregisterVenueMesh, calibSession } from '@artlux/plugin-calibration/playback';
import { useModelDragTarget } from './ObjectDrag';
import { pointPick } from '../../services/pointPick';
import { engineLive } from './engineView';

const DEG = Math.PI / 180;

export interface ModelTransform {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number }; // degrees
  scale?: number;                       // uniform (legacy)
  scaleXYZ?: [number, number, number];  // per-axis (independent) scale
  /** G1-3d: a scan's own settings (its crop box) — committed by the crop handles through the same path as a move. */
  splat?: SceneModel['splat'];
}

interface Props {
  model: SceneModel;
  url: string;
  selected: boolean;
  mode: 'translate' | 'rotate' | 'scale';
  onSelect: (id: string) => void;
  onCommit: (id: string, t: ModelTransform) => void;
  onRecordHistory: () => void;
  /** Reports the model's intrinsic longest dimension (in GLB units) once loaded — for Auto-fit. */
  onNaturalSize?: (id: string, maxDim: number) => void;
  /** Projector pose-pick mode: clicks report the world hit point instead of selecting. */
  calibPickMode?: boolean;
  /** `source` names the surface the ray actually landed on — see the call site for why it matters. */
  onCalibPick?: (world: [number, number, number], source?: string) => void;
}

// A single GLB mesh with its own move/rotate/scale gizmo when selected. The container
// group is STABLE (useMemo) — TransformControls attaches to it via `object`, so selecting
// never remounts/resets the transform. Each instance clones the shared loaded scene so the
// same file can be placed many times (clones share geometry + materials = cheap).
export const ModelObject: React.FC<Props> = ({ model, url, selected, mode, onSelect, onCommit, onRecordHistory, onNaturalSize, calibPickMode, onCalibPick }) => {
  const { scene } = useGLTF(url);
  const size = useThree((s) => s.size); // css pixels — the snap gate is a SCREEN distance
  // Tagged with the model id so the view's "zoom to selected" can find it in the scene (FrameController).
  const group = useMemo(() => { const g = new THREE.Group(); g.userData.modelId = model.id; return g; }, [model.id]);
  // VP3-2: a VIRTUAL WORLD model — the engine's 3D view keeps it out of projector depth and projection (engineView).
  group.userData.vpWorld = model.vpWorld === true;
  const controls = useRef<any>(null);
  // G1-3c: how a world point (a click in the ENGINE's window) becomes this model's coordinates (align to venue).
  useEffect(() => { pointPick.toLocalOf(model.id, (w) => { group.updateMatrixWorld(true); const v = group.worldToLocal(new THREE.Vector3(...w)); return [v.x, v.y, v.z]; }); return () => pointPick.toLocalOf(model.id, null); }, [group, model.id]);
  // G1-3b: no gizmo while a scan tool asks for points (align to venue clicks this model).
  const picking = useSyncExternalStore(pointPick.subscribe, () => !!pointPick.current());

  // Recentred so the group origin (and thus the gizmo) sits at the mesh's bounding-box centre rather
  // than the GLB's authored origin — unless the model keeps its file's origin (a .blend import, see
  // SceneModel.origin). Shared with the calibration render + raycast paths — see venuePlacement.ts
  // for why a private copy here would be a silent metric error.
  const cloned = useMemo(() => recenterClone(scene, model.origin), [scene, model.origin]);
  // E4a: the engine's 3D view loads the SAME file and places its root by this object's world matrix
  // (Simulator3D/engineView.ts), so the recentre and every transform match by construction.
  useEffect(() => { cloned.userData.enginePath = model.path; }, [cloned, model.path]);
  // …and what each of its meshes WEARS (a surface through its UVs, projected, a named screen's own) — the
  // record as drawn here, live projection already resolved (engineView.engineContent reads it).
  cloned.userData.engineModel = model;

  // Optional timeline-layer texturing: when model.layerId is set, override every mesh's material
  // with one shared MeshBasicMaterial fed by the layer's live frame (UV-mapped via the GLB's own
  // UVs, v turned to glTF's convention — see flippedUv); restore the original GLB materials when
  // cleared. Shares the binding path with planes. A named screen with a binding of its own is the
  // exception — see assignContentMaterials.
  const layerMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  // Born WITH a map (the 1x1 stand-in), never mapless — blankMap.ts: three's WebGPU observer snapshots
  // a material's uniforms once and skips whatever was null, so a map attached later is never watched.
  if (!layerMatRef.current) layerMatRef.current = new THREE.MeshBasicMaterial({ color: '#161616', toneMapped: false, map: blankMap() });
  // The projected-UV twin. A SECOND instance rather than a patch toggled on the one above — see
  // makeProjectedMaterial for why (three's program cache would otherwise hand back the wrong shader).
  const projMatRef = useRef<ProjectedMaterial | null>(null);
  // From THIS Canvas's renderer, never from module state — see makeProjectedMaterial.
  const glNodes = isWebGPURenderer(useThree((st) => st.gl));
  if (!projMatRef.current) projMatRef.current = makeProjectedMaterial(glNodes);
  const swapRef = useRef<ContentSwap | null>(null);
  if (!swapRef.current) swapRef.current = newContentSwap();

  const projected = usesProjectedUv(model);
  const applyTex = (tex: THREE.Texture | null) => {
    for (const mat of [layerMatRef.current!, projMatRef.current!.material]) {
      mat.map = tex ?? blankMap();   // never null — see blankMap.ts
      mat.color.set(tex ? '#ffffff' : '#161616');
      mat.needsUpdate = true;
    }
    // The projected path computes its UV in the FRAGMENT stage and so bypasses the texture matrix
    // three would normally apply in the vertex stage — including matchBitmapOrientation's flip
    // compensation. Mirror it into the uniforms here, right where the texture identity changes.
    projMatRef.current!.syncMapTransform(tex);
  };
  // Two sources, one material. A layer binding wins when both are somehow set (see SceneModel), and
  // each hook is inert when its own id is absent — so exactly one of them ever writes the map.
  useLayerTexture(model.layerId, applyTex);
  useSurfaceTexture(model.layerId ? undefined : model.surfaceId, applyTex);

  // Named screens in the file (modelScreens.ts) — found once per load, and published so the Model
  // card can list them without ever holding the GLB itself.
  const screens = useMemo(() => findScreens(cloned), [cloned]);
  useEffect(() => {
    publishModelScreens(model.id, [...screens.keys()]);
    return () => publishModelScreens(model.id, null);
  }, [model.id, screens]);
  // Each bound screen's material, reported by its <ScreenContent> once it exists. State, not a ref:
  // a binding added or cleared must re-run the assignment below, and that happens at operator rate.
  const [screenMats, setScreenMats] = useState<Record<string, THREE.Material>>({});
  const onScreenMat = useCallback((name: string, mat: THREE.Material | null) => {
    setScreenMats((prev) => {
      if ((prev[name] ?? null) === mat) return prev;
      const next = { ...prev };
      if (mat) next[name] = mat; else delete next[name];
      return next;
    });
  }, []);

  useEffect(() => {
    const layered = !!model.layerId || !!model.surfaceId;
    const want = projected ? projMatRef.current!.material : layerMatRef.current!;
    assignContentMaterials(cloned, screens, layered ? want : null, screenMats, swapRef.current!);
  }, [cloned, screens, screenMats, model.layerId, model.surfaceId, projected]);
  // The swap belongs to THIS clone: put its own materials and geometry back when the file swaps or unmounts.
  useEffect(() => () => disposeContentSwap(swapRef.current!, cloned), [cloned]);

  useEffect(() => () => { layerMatRef.current?.dispose(); projMatRef.current?.dispose(); }, []);

  // Mount the cloned mesh into the stable group.
  useEffect(() => {
    group.add(cloned);
    return () => { group.remove(cloned); };
  }, [group, cloned]);

  // Projected UVs, in the SHADER — see projectedMapping.ts for the maths and for why the V flip and
  // the ImageBitmap compensation both live there. Drives the same chunks the projector window
  // interpolates, so the editor and the wall cannot disagree.
  //
  // This replaced a per-vertex bake that wrote a `uv` attribute onto a private geometry clone (the
  // clone existed only so the loader's SHARED geometry was never poisoned). The shader needs no clone,
  // no revert bookkeeping, handles vertices behind the projector — which the bake mirror-smeared —
  // and RE-PROJECTS LIVE, so moving the mesh or re-solving the projector updates the mapping instead
  // of leaving it glued to wherever things were at bake time.
  useEffect(() => {
    if (!usesProjectedUv(model)) return;
    const pm = projMatRef.current!;
    pm.setProjector(new THREE.Matrix4().fromArray(model.uvProjView!),
      new THREE.Vector3(...(model.uvProjEye ?? [0, 0, 0])));
    pm.setLook(model.uvProjSoft ?? 0, !!model.uvProjCull);
    // Keyed on the projection FIELDS, not the model object — moving the mesh must not rebuild
    // uniforms, and this must not depend on the caller keeping model identity stable.
  }, [projected, model.uvProjView, model.uvProjEye, model.uvProjSoft, model.uvProjCull]);

  // VP3-3 — THE OUTER SOURCE (SceneModel.uvProjUnder): what the projected material shows where its projection does
  // not reach, blended by the projection's own feather (projectedMapping BODY_FRAG). Its texture through the same hook
  // as the inner one; its camera (`from = 'vp:<id>'`) already resolved into `view` by resolveVpProjectedScene — none
  // (authored UVs, or a camera that no longer exists) is what engineView.engineUnder sends the engine too.
  const underId = projected ? model.uvProjUnder?.surfaceId : undefined;
  const underView = model.uvProjUnder?.from && model.uvProjUnder.view?.length === 16 ? model.uvProjUnder.view : undefined;
  const underTexRef = useRef<THREE.Texture | null>(null);
  const applyUnder = () => projMatRef.current!.setUnder(underId ? underTexRef.current : null,
    underView ? new THREE.Matrix4().fromArray(underView) : null);
  useSurfaceTexture(underId, (tex) => { underTexRef.current = tex; applyUnder(); });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- applyUnder reads exactly these
  useEffect(applyUnder, [underId, underView]);

  // OCCLUSION — this mesh both CASTS into the projector's depth map and READS it. Casting is
  // unconditional (a mesh with no content of its own still stands in front of one that has some, and
  // must shadow it); reading is what the model's own occlusion setting controls.
  //
  // The caster is `cloned`, not the outer group: its world matrix already carries the group's
  // transform, and re-registering when the GLB swaps is exactly what tells the pass to redraw.
  useEffect(() => {
    registerDepthCaster(model.id, cloned);
    return () => unregisterDepthCaster(model.id);
  }, [model.id, cloned]);

  useEffect(() => {
    const pm = projMatRef.current!;
    const bias = model.uvProjBias ?? DEFAULT_BIAS_M;
    if (!usesProjectedOcclusion(model)) {
      setDepthRequest(model.id, null);
      pm.setOcclusion(null, bias);
      return;
    }
    setDepthRequest(model.id, {
      viewProj: model.uvProjView!,
      accept: (tex) => pm.setOcclusion(tex, model.uvProjBias ?? DEFAULT_BIAS_M),
    });
    return () => setDepthRequest(model.id, null);
  }, [model.id, projected, model.uvProjView, model.uvProjOccludeOff, model.uvProjBias]);

  // Register the world-space group for the markerless calibration's batch raycaster (only while
  // visible). Lets the controller cast camera rays onto this venue geometry to sample 3D points.
  useEffect(() => {
    if (model.visible) registerVenueMesh(model.id, group);
    else unregisterVenueMesh(model.id);
    return () => unregisterVenueMesh(model.id);
  }, [group, model.id, model.visible]);

  // Report intrinsic (scale-1) size once for Auto-fit.
  useEffect(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) onNaturalSize?.(model.id, maxDim);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, model.id]);

  // Keep the group transform synced to the model record (per-axis scale). In place, not rebuilt:
  // TransformControls attaches to `group`, so its identity must survive a re-render.
  useEffect(() => {
    applyModelTransform(group, model);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, model.position, model.rotation, model.scale, model.scaleXYZ]);

  // PROJECTORS PLACED IN THE FILE (modelScreens.ts). Published in WORLD space — after the recentre and
  // this model's transform, the same world the picks and the solve live in — so calibration can start
  // from where the modeller put each one. Re-published when the model moves; the wizard reads the
  // latest. Each gets a frustum marker so the operator can see it before calibrating.
  //
  // The marker reaches as far as the venue (the distance to the model's bounds centre), not one unit:
  // a 1-deep marker 9 m from the screen was a speck, and a projector turned 20° in Blender and saved
  // looked like "the reload did nothing" — the update had arrived; nobody could see it.
  //
  // The markers hang off `group`, NOT `cloned`: `cloned` is this model's depth caster, and lines
  // radiating from the projector's own eye would shadow content in the very projector's depth map.
  // They are not raycastable either, so they never steal a pick or a calibration ray.
  const projectors = useMemo(() => findProjectors(cloned), [cloned]);
  // ArtLux Calibrator's focus (calibSession): while one projector is in focus the accent belongs to its
  // calibrated frustum alone, so these placement markers step back to grey. No focus — the combined app,
  // or nothing picked — keeps them the cyan they have always been.
  const focus = useSyncExternalStore(calibSession.subscribeFocus, calibSession.getFocus);
  const markerMat = useRef<THREE.LineBasicMaterial | null>(null);
  useEffect(() => { markerMat.current?.color.set(focus ? '#8a8a8a' : '#22d3ee'); }, [focus]);
  useEffect(() => {
    if (projectors.length === 0) return;
    const mat = new THREE.LineBasicMaterial({ color: calibSession.getFocus() ? '#8a8a8a' : '#22d3ee', toneMapped: false });
    markerMat.current = mat;
    // Unit frustum (depth 1) in the camera's own space; `place` scales it out to the venue.
    const frustumPoints = (cam: THREE.PerspectiveCamera, depth: number): THREE.Vector3[] => {
      const ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * cam.aspect;
      const c = [[-tx, -ty], [tx, -ty], [tx, ty], [-tx, ty]].map(([x, y]) => new THREE.Vector3(x * depth, y * depth, -depth));
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 4; i++) pts.push(new THREE.Vector3(), c[i], c[i], c[(i + 1) % 4]);
      return pts;
    };
    const marks = projectors.map((cam) => {
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(frustumPoints(cam, 1)), mat);
      line.raycast = () => {};
      line.matrixAutoUpdate = false;
      line.userData.engineLine = true;   // the engine's 3D view draws it too (engineView.tsx)
      group.add(line);
      return { cam, line };
    });
    const place = () => {
      group.updateWorldMatrix(true, true);
      const inv = group.matrixWorld.clone().invert();
      // The venue's centre in world space — cameras have no geometry, so they do not stretch the box.
      const centre = new THREE.Box3().setFromObject(cloned).getCenter(new THREE.Vector3());
      const eye = new THREE.Vector3();
      for (const { cam, line } of marks) {
        line.matrix.multiplyMatrices(inv, cam.matrixWorld);
        // Depth in the camera's LOCAL units: its world matrix may carry the model's scale.
        const depth = Math.max(0.5, eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(centre)) / (cam.matrixWorld.getMaxScaleOnAxis() || 1);
        line.geometry.setFromPoints(frustumPoints(cam, depth));
      }
      publishModelProjectors(model.id, marks.map(({ cam }) => ({
        modelId: model.id, modelName: model.name, name: cam.name,
        matrixWorld: cam.matrixWorld.toArray(), fovY: cam.fov, aspect: cam.aspect,
      })));
    };
    place();
    placeProjectors.current = place;
    return () => {
      placeProjectors.current = null;
      publishModelProjectors(model.id, null);
      for (const { line } of marks) { group.remove(line); line.geometry.dispose(); }
      if (markerMat.current === mat) markerMat.current = null;
      mat.dispose();
    };
  }, [projectors, group, cloned, model.id, model.name]);
  const placeProjectors = useRef<(() => void) | null>(null);
  useEffect(() => { placeProjectors.current?.(); }, [model.position, model.rotation, model.scale, model.scaleXYZ]);

  // Record history on the first real drag movement, commit the new transform on drag end. Scale is
  // per-axis — the gizmo's X/Y/Z handles scale each axis independently and we persist all three.
  // Latch on `objectChange`, not `mouseDown` (which fires on a grab that never drags), so a click on a
  // handle no longer pushes a junk undo entry. Mirrors the Stage drag latch. See plans/timeline-undo.md.
  const moved = useRef(false);
  useEffect(() => {
    const c = controls.current;
    if (!c || !selected) return;
    // G1-3d: while the handles are held the engine's window gets the scene at the live rate (engineView engineLive).
    const onDown = () => { moved.current = false; engineLive.begin(); };
    const onChange = () => { if (!moved.current) { moved.current = true; onRecordHistory(); } };
    const onUp = () => {
      engineLive.end();
      if (!moved.current) return; // pure click on a handle — nothing to record or commit
      onCommit(model.id, {
        position: { x: group.position.x, y: group.position.y, z: group.position.z },
        rotation: { x: group.rotation.x / DEG, y: group.rotation.y / DEG, z: group.rotation.z / DEG },
        scaleXYZ: [Math.max(0.0001, group.scale.x), Math.max(0.0001, group.scale.y), Math.max(0.0001, group.scale.z)],
      });
    };
    c.addEventListener('mouseDown', onDown);
    c.addEventListener('objectChange', onChange);
    c.addEventListener('mouseUp', onUp);
    return () => { c.removeEventListener('mouseDown', onDown); c.removeEventListener('objectChange', onChange); c.removeEventListener('mouseUp', onUp); };
  }, [selected, group, model.id, onCommit, onRecordHistory]);

  // Press-and-drag the selected object itself, with object snaps (ObjectDrag.tsx) — the same commit
  // as the gizmo's release, so one undo step.
  useModelDragTarget(!!selected && !calibPickMode, group, () => onCommit(model.id, {
    position: { x: group.position.x, y: group.position.y, z: group.position.z },
    rotation: { x: group.rotation.x / DEG, y: group.rotation.y / DEG, z: group.rotation.z / DEG },
    scaleXYZ: [Math.max(0.0001, group.scale.x), Math.max(0.0001, group.scale.y), Math.max(0.0001, group.scale.z)],
  }), onRecordHistory);

  if (!model.visible) return null;

  return (
    <>
      <primitive
        object={group}
        onClick={(e: any) => {
          // G1-3: a scan's "align to the venue" asking for the venue's point takes the click (pointPick.ts).
          if (pointPick.take(e, model.id, 'mesh', (w) => { const v = group.worldToLocal(new THREE.Vector3(...w)); return [v.x, v.y, v.z]; })) return;
          // Yield to a fixture under the same pointer — see pickPriority.ts. NOT while calibrating:
          // a pose pick wants the point on the MESH, which is the whole purpose of that mode.
          if (!calibPickMode && ledUnderPointer(e)) return;
          e.stopPropagation();
          if (calibPickMode && onCalibPick) {
            // AN ORBIT IS NOT A CLICK. r3f fires onClick on any press/release pair over the object,
            // however far the pointer travelled in between — so every drag that orbited the camera
            // while starting and ending on the venue dropped an anchor nobody asked for. r3f hands us
            // the travel in `delta` (css px) and leaves the threshold to the caller; it never applied
            // one of its own. This is the whole reason moving the camera placed points.
            if (e.delta > 2) return;
            // Snap to the nearest vertex when the cursor is on one — see
            // vertexSnap.ts. Report WHICH surface carried the hit, and whether it snapped: an anchor
            // that lands somewhere unexpected is otherwise undiagnosable, because a world point alone
            // cannot tell you whether you hit the venue mesh, a screen plane in front of it, or a
            // stray sub-mesh of the GLB.
            const snap = snapToVertex(e, size.width, size.height);
            setSnapHover(null);
            const where = `${model.name || model.id}${e.object?.name ? ` / ${e.object.name}` : ''}`;
            onCalibPick(snap.point, `${where}${snap.snapped ? ' ▸ vertex' : ''}`);
            return;
          }
          onSelect(model.id);
          // Clicking a screen points the Model card at that screen's row; clicking the venue clears it.
          focusScreen(model.id, screenUnder(e.object, cloned));
        }}
        // Only while calibrating: a move handler makes r3f raycast this mesh on every pointer move,
        // which is not a cost a venue GLB should carry when nobody is placing anchors.
        onPointerMove={calibPickMode ? ((e: any) => { e.stopPropagation(); updateSnapHover(e, size.width, size.height); }) : undefined}
        onPointerOut={calibPickMode ? (() => setSnapHover(null)) : undefined}
      />
      {selected && !calibPickMode && !picking && <TransformControls ref={controls} object={group} mode={mode} size={0.8} />}
      {Object.entries(model.screens ?? {}).map(([name, b]) => (
        <ScreenContent key={name} name={name} binding={b} onMaterial={onScreenMat} />
      ))}
    </>
  );
};

// One bound screen's content: its own material fed by its own layer or surface, mapped through the
// UVs the file carries (screens are authored in Blender WITH their UVs — no projected mode here).
// Renders nothing; it exists so each screen can call the texture hooks, which a loop cannot.
const ScreenContent: React.FC<{
  name: string;
  binding: ScreenBinding;
  onMaterial: (name: string, mat: THREE.Material | null) => void;
}> = ({ name, binding, onMaterial }) => {
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);
  // Born with a map — blankMap.ts, for the same WebGPU reason as the model's own material.
  if (!matRef.current) matRef.current = new THREE.MeshBasicMaterial({ color: '#161616', toneMapped: false, map: blankMap() });
  const applyTex = (tex: THREE.Texture | null) => {
    const mat = matRef.current!;
    mat.map = tex ?? blankMap();
    mat.color.set(tex ? '#ffffff' : '#161616');
    mat.needsUpdate = true;
  };
  useLayerTexture(binding.layerId, applyTex);
  useSurfaceTexture(binding.layerId ? undefined : binding.surfaceId, applyTex);
  const bound = !!binding.layerId || !!binding.surfaceId;
  useEffect(() => {
    onMaterial(name, bound ? matRef.current : null);
    return () => onMaterial(name, null);
  }, [name, bound, onMaterial]);
  useEffect(() => () => { matRef.current?.dispose(); }, []);
  return null;
};
