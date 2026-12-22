import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ledUnderPointer } from './pickPriority';
import { snapToVertex, updateSnapHover, setSnapHover } from './vertexSnap';
import { SceneModel, modelScaleXYZ } from '../../../../shared/protocol';
import { ModelTransform } from './ModelObject';
import { useLayerTexture } from './useLayerTexture';
import { useSurfaceTexture } from './useSurfaceTexture';
import { registerDepthCaster, unregisterDepthCaster } from './projectorDepth';
import { blankMap } from './blankMap';
import { useModelDragTarget } from './ObjectDrag';

const DEG = Math.PI / 180;

interface Props {
  model: SceneModel;
  selected: boolean;
  mode: 'translate' | 'rotate' | 'scale';
  onSelect: (id: string) => void;
  onCommit: (id: string, t: ModelTransform) => void;
  onRecordHistory: () => void;
  /** Projector pose-pick mode: clicks report the world hit point instead of selecting. */
  calibPickMode?: boolean;
  onCalibPick?: (world: [number, number, number], source?: string) => void;
}

// A flat screen/projection plane that displays a timeline video layer (model.layerId).
// Mirrors ModelObject's stable-group + gizmo pattern. The texture is bound to whatever
// <video> the timeline engine currently drives for that layer (null when no clip is live).
export const PlaneObject: React.FC<Props> = ({ model, selected, mode, onSelect, onCommit, onRecordHistory, calibPickMode, onCalibPick }) => {
  const size = useThree((s) => s.size); // css pixels — the snap gate is a SCREEN distance
  // Tagged with the model id so the view's "zoom to selected" can find it in the scene (FrameController).
  const group = useMemo(() => { const g = new THREE.Group(); g.userData.modelId = model.id; return g; }, [model.id]);
  // VP3-2: a VIRTUAL WORLD model — the engine's 3D view keeps it out of projector depth and projection (engineView).
  group.userData.vpWorld = model.vpWorld === true;
  // E4a: what the engine's 3D view shows on this screen — the surface's picture (a timeline-layer binding
  // is the editor's own; the engine shows such a screen dark). Simulator3D/engineView.ts.
  useEffect(() => { group.userData.enginePlane = { surfaceId: model.layerId ? null : (model.surfaceId ?? null), layerId: model.layerId ?? null }; }, [group, model.layerId, model.surfaceId]);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  // KC4: the picture's aspect (w / h) as last uploaded — a talent card is that wide (after its crop).
  const [aspect, setAspect] = useState(16 / 9);
  const controls = useRef<any>(null);

  // Bind the live frame to the plane's material — from a timeline layer or a whole surface (shared
  // with GLB meshes via the two hooks; a layer binding wins, and each hook is inert without its id).
  const applyTex = (tex: THREE.Texture | null) => {
    const mat = matRef.current;
    if (!mat) return;
    // NEVER null — see blankMap.ts. A material whose map was null when three's WebGPU observer first
    // snapshotted it stops monitoring `map` forever, and the plane freezes on its first frame.
    mat.map = tex ?? blankMap();
    const img = tex?.image as { width?: number; height?: number } | undefined;
    if (img?.width && img.height) { const a = img.width / img.height; setAspect((p) => (Math.abs(p - a) > 1e-3 ? a : p)); }
    mat.color.set(tex ? '#ffffff' : '#161616');
    mat.needsUpdate = true;
  };
  useLayerTexture(model.layerId, applyTex);
  // KC2 — CUT OUT: the picture's alpha is the screen's (a Key ▸ Over ▸ Transparent: the person alone). The core is drawn
  // with depth (alphaTest), so it hides what is behind it and what is in front hides it; the soft edge blends. A change
  // of `transparent` is a new program — three only notices on needsUpdate.
  const cut = model.cutout === true;
  useEffect(() => {
    const mat = matRef.current;
    if (!mat) return;
    mat.transparent = cut; mat.alphaTest = cut ? 0.02 : 0; mat.depthWrite = true;
    mat.needsUpdate = true;
  }, [cut, model.visible]);
  group.userData.engineCutout = cut;
  // KC4 — A TALENT CARD (a cut-out screen): it stands on its FEET (the group's origin is the bottom centre), the model's
  // scale is its height, its width is the picture's aspect after the crop, and it turns about the vertical to face this
  // view's camera unless `cardFixed`. The engine draws the same card from its own camera (view3d.rs card_matrix) — the
  // group's matrix and these two settings are what it is sent (engineView.buildScene).
  const card = cut;
  const face = card && model.cardFixed !== true;
  const crop = model.cardCrop ?? [0, 0, 0, 0];
  group.userData.engineCard = card ? { crop, face } : null;
  const cardGeo = useMemo(() => {
    if (!card) return null;
    const [l, r, t, b] = crop;
    const cw = Math.max(0.05, 1 - l - r), ch = Math.max(0.05, 1 - t - b);
    const g = new THREE.PlaneGeometry(aspect * cw / ch, 1);
    // The plane's uv: (0, 1) top-left … (1, 0) bottom-right — the crop keeps [l, 1 − r] × [b, 1 − t].
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, l + uv.getX(i) * cw, b + uv.getY(i) * ch);
    uv.needsUpdate = true;
    g.translate(0, 0.5, 0);   // the feet at the origin
    return g;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, aspect, crop[0], crop[1], crop[2], crop[3]]);
  useEffect(() => () => cardGeo?.dispose(), [cardGeo]);
  const tmpP = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!face) { if (mesh.rotation.y !== 0) mesh.rotation.y = 0; return; }
    // Facing: the group carries no rotation (below), so the mesh's yaw is the world's — toward the camera, level.
    group.getWorldPosition(tmpP);
    mesh.rotation.y = Math.atan2(camera.position.x - tmpP.x, camera.position.z - tmpP.z);
  });
  useSurfaceTexture(model.layerId ? undefined : model.surfaceId, applyTex);

  // A screen CASTS into the projector depth map even though it never reads one (a plane has no
  // projected-UV mode of its own). It is usually the nearest thing to the projector, so leaving it
  // out would let content land on the wall behind a screen that is physically blocking the light.
  useEffect(() => {
    registerDepthCaster(model.id, group);
    return () => unregisterDepthCaster(model.id);
  }, [model.id, group]);

  useEffect(() => {
    group.position.set(model.position.x, model.position.y, model.position.z);
    const [sx, sy, sz] = modelScaleXYZ(model);
    // KC4: a facing card keeps no rotation of its own (it turns to the camera), and is scaled by its HEIGHT alone.
    if (face) group.rotation.set(0, 0, 0);
    else group.rotation.set(model.rotation.x * DEG, model.rotation.y * DEG, model.rotation.z * DEG);
    if (card) group.scale.setScalar(sy);
    else group.scale.set(sx, sy, sz);
  }, [group, model.position, model.rotation, model.scale, model.scaleXYZ, card, face]);

  // Latch history on the first real drag movement (objectChange), not on the gizmo grab (mouseDown),
  // so a click on a handle that never drags no longer pushes a junk undo entry, and skip the commit
  // when nothing moved. Mirrors the Stage drag latch. See plans/timeline-undo.md §5.1/§5.5.
  const moved = useRef(false);
  useEffect(() => {
    const c = controls.current;
    if (!c || !selected) return;
    const onDown = () => { moved.current = false; };
    const onChange = () => { if (!moved.current) { moved.current = true; onRecordHistory(); } };
    const onUp = () => {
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
  }), onRecordHistory, true);   // a screen has a front: it is turned flush onto a surface

  if (!model.visible) return null;

  return (
    <>
      <primitive
        object={group}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          // Yield to a fixture under the same pointer: not stopping propagation lets r3f carry the
          // click through to the LED mesh behind this screen. See pickPriority.ts. NOT while
          // calibrating: a pose pick wants the point on the SURFACE, which is the purpose of that mode.
          if (!calibPickMode && ledUnderPointer(e)) return;
          e.stopPropagation();
          // A SCREEN IS A PICKABLE SURFACE TOO. Only ModelObject took the calibration pick, so a click
          // on a venue plane — which is usually the nearest thing to the camera and always stops
          // propagation — was consumed as a model selection: no anchor appeared, and nothing said why.
          if (calibPickMode && onCalibPick) {
            // An orbit is not a click — see ModelObject for why r3f needs this and does not do it.
            if (e.delta > 2) return;
            // A screen's four corners are the most nameable points on it, so it snaps like a mesh.
            const snap = snapToVertex(e, size.width, size.height);
            setSnapHover(null);
            onCalibPick(snap.point, `screen ${model.name || model.id}${snap.snapped ? ' ▸ vertex' : ''}`);
            return;
          }
          onSelect(model.id);
        }}
        onPointerMove={calibPickMode ? ((e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); updateSnapHover(e as unknown as ThreeEvent<MouseEvent>, size.width, size.height); }) : undefined}
        onPointerOut={calibPickMode ? (() => setSnapHover(null)) : undefined}
      >
        <mesh ref={meshRef} geometry={cardGeo ?? undefined}>
          {!cardGeo && <planeGeometry args={[16 / 9, 1]} />}
          {/* `map` is set HERE, at construction, not only in applyTex — blankMap.ts explains why a
              material that is born mapless can never be given a live texture on WebGPU. */}
          <meshBasicMaterial ref={matRef} map={blankMap()} side={THREE.DoubleSide} toneMapped={false} color="#161616" />
        </mesh>
      </primitive>
      {/* Hidden while calibrating — the gizmo sits over the very surface being picked and would eat
          the clicks. Mirrors ModelObject. */}
      {selected && !calibPickMode && <TransformControls ref={controls} object={group} mode={mode} size={0.8} />}
    </>
  );
};
