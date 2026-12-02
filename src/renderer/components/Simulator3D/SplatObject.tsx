// G1-2 (plans/engine-g-gaussian-splats.md) — A GAUSSIAN-SPLAT CAPTURE IN THE EDITOR'S 3D VIEW.
//
// The editor does not draw splats yet (G7 gives it its own WebGPU splat renderer); it shows the capture's PREVIEW —
// up to 300 000 of its splats' centres in their colours, the cache's own section (main/splatCache.ts) — so the scan
// can be seen, selected, moved, turned and scaled where it belongs. Each point is a small eight-sided solid (one
// InstancedMesh: one draw), sized from the scan's spacing so the surfaces close up and read as the room: THREE.Points
// was tried first and WebGPU draws points ONE PIXEL wide whatever their size — a scan was a faint dust the owner could
// not see ("i don't see the splat in the 3d view", 2026-12-02). The engine's 3D window draws the real thing from
// the same cache through this group's world matrix (engineView.tsx reads `userData.engineSplat`): the preview and the
// splats cannot disagree about where the capture is.
//
// The group is in the capture's OWN coordinates (no recentre — a scan is to scale and already Y-up, origin 'file'), so
// the gizmo sits at the capture's origin. Selection and commits are ModelObject's (one undo step a drag).
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import type { SceneModel } from '../../../../shared/protocol';
import { applyModelTransform } from './venuePlacement';
import { ledUnderPointer } from './pickPriority';
import { useModelDragTarget } from './ObjectDrag';
import type { ModelTransform } from './ModelObject';
import { pointPick, splatPreviews } from '../../services/pointPick';

const DEG = Math.PI / 180;

/** The preview (x y z f32 + RGBA8 a point) as one InstancedMesh of small octahedra in the points' colours. Their size:
 *  the spacing of points spread over the scan's surfaces — √(area / count), the area that of its ROBUST bounds (2nd–98th
 *  percentile on each axis: a scan's floaters and sky would otherwise make the box, and every point, huge). */
type Crop = NonNullable<NonNullable<SceneModel['splat']>['crop']>;
/** The preview's positions (its own coordinates) — what the panel's tools compute from (pointPick.splatPreviews). */
function previewPositions(b: Uint8Array): Float32Array {
  const n = Math.floor(b.byteLength / 16);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = dv.getFloat32(i * 16 + k * 4, true);
  return out;
}

function previewMesh(b: Uint8Array, crop?: Crop): THREE.InstancedMesh {
  const n = Math.floor(b.byteLength / 16);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const px = (i: number, k: number) => dv.getFloat32(i * 16 + k * 4, true);
  const pct = (k: number, q: number) => {
    const v: number[] = [];
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 20000))) v.push(px(i, k));
    v.sort((a, c) => a - c);
    return v[Math.min(v.length - 1, Math.floor(q * (v.length - 1)))] ?? 0;
  };
  const ext = [0, 1, 2].map((k) => Math.max(1e-3, pct(k, 0.98) - pct(k, 0.02)));
  const area = 2 * (ext[0] * ext[1] + ext[1] * ext[2] + ext[2] * ext[0]);
  const r = Math.min(Math.max(0.6 * Math.sqrt(area / Math.max(1, n)), 0.002), 0.25);
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  const m = mesh.instanceMatrix.array as Float32Array;
  const colors = new Float32Array(Math.max(1, n) * 3);
  const c = new THREE.Color();
  // G1-3: the crop as the engine applies it (the capture's own coordinates) — a point outside is not shown.
  const inside = (i: number) => !crop?.on || [0, 1, 2].every((k) => px(i, k) >= crop.min[k] && px(i, k) <= crop.max[k]);
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (!inside(i)) continue;
    const o = j * 16;
    m[o] = r; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = r; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = r; m[o + 11] = 0; m[o + 12] = px(i, 0); m[o + 13] = px(i, 1); m[o + 14] = px(i, 2); m[o + 15] = 1;
    // The preview's colours are display (sRGB) values; three works in linear.
    const bo = i * 16;
    c.setRGB(b[bo + 12] / 255, b[bo + 13] / 255, b[bo + 14] / 255, THREE.SRGBColorSpace);
    colors[j * 3] = c.r; colors[j * 3 + 1] = c.g; colors[j * 3 + 2] = c.b;
    j++;
  }
  mesh.count = j;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.computeBoundingBox();
  mesh.name = 'splat preview';
  return mesh;
}

interface Props {
  model: SceneModel;
  selected: boolean;
  mode: 'translate' | 'rotate' | 'scale';
  onSelect: (id: string) => void;
  onCommit: (id: string, t: ModelTransform) => void;
  onRecordHistory: () => void;
}

export const SplatObject: React.FC<Props> = ({ model, selected, mode, onSelect, onCommit, onRecordHistory }) => {
  const group = useMemo(() => { const g = new THREE.Group(); g.userData.modelId = model.id; return g; }, [model.id]);
  const controls = useRef<any>(null);
  const [points, setPoints] = useState<THREE.InstancedMesh | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const crop = model.splat?.crop;
  // G1-3b: no gizmo while a tool asks for points — it sits on the scan's origin, often ON the floor being clicked, and a
  // click on it moved the scan instead of picking (the first real three-click floor).
  const picking = useSyncExternalStore(pointPick.subscribe, () => !!pointPick.current());

  // The cache (built by main now if missing or stale), then its preview: x y z f32 + RGBA8 a point.
  useEffect(() => {
    let alive = true;
    group.userData.engineSplat = null;
    (async () => {
      const r = await window.artlux?.prepareSplat?.(model.path);
      if (!alive || !r?.ok) { const why = (r as { error?: string } | undefined)?.error; if (why) console.warn(`[splats] ${model.name}: ${why}`); return; }
      group.userData.engineSplat = r.cache;
      const b = await window.artlux?.splatPreview?.(r.cache);
      if (!alive || !b) return;
      splatPreviews.set(model.id, previewPositions(b));
      setBytes(b);
    })();
    return () => { alive = false; splatPreviews.set(model.id, null); };
  }, [model.path, model.name, model.id, group]);
  // The preview mesh — rebuilt when the crop changes (≤ 300 000 points: a few ms).
  const cropKey = crop ? JSON.stringify(crop) : '';
  useEffect(() => { if (bytes) setPoints(previewMesh(bytes, crop)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [bytes, cropKey]);
  // The engine reads the crop with the cache (engineView.tsx).
  useEffect(() => { group.userData.engineSplatCrop = crop?.on ? { min: crop.min, max: crop.max } : null; }, [group, cropKey, crop]);
  // The crop box, drawn while the scan is selected and cropped (in the scan's own coordinates: a child of the group).
  const cropBox = useMemo(() => {
    if (!crop?.on) return null;
    const h = new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(...crop.min), new THREE.Vector3(...crop.max)), new THREE.Color('#f5a524'));
    h.raycast = () => {};
    // The engine's 3D window draws it too (engineView.tsx sends every `engineLine` segment): the owner asked for "one to
    // one parity between the detached 3D view and the regular one" (2026-12-02).
    h.userData.engineLine = true;
    return h;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropKey]);
  useEffect(() => {
    if (!cropBox || !selected) return;
    group.add(cropBox);
    return () => { group.remove(cropBox); cropBox.geometry.dispose(); (cropBox.material as THREE.Material).dispose(); };
  }, [group, cropBox, selected]);
  useEffect(() => () => { if (points) { points.geometry.dispose(); (points.material as THREE.Material).dispose(); points.dispose(); } }, [points]);
  useEffect(() => {
    if (!points) return;
    group.add(points);
    return () => { group.remove(points); };
  }, [group, points]);

  // G1-3c: how a world point (a click in the ENGINE's window) becomes this scan's own coordinates.
  useEffect(() => { pointPick.toLocalOf(model.id, (w) => { group.updateMatrixWorld(true); const v = group.worldToLocal(new THREE.Vector3(...w)); return [v.x, v.y, v.z]; }); return () => pointPick.toLocalOf(model.id, null); }, [group, model.id]);
  useEffect(() => {
    applyModelTransform(group, model);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, model.position, model.rotation, model.scale, model.scaleXYZ]);

  const commit = () => onCommit(model.id, {
    position: { x: group.position.x, y: group.position.y, z: group.position.z },
    rotation: { x: group.rotation.x / DEG, y: group.rotation.y / DEG, z: group.rotation.z / DEG },
    scaleXYZ: [Math.max(0.0001, group.scale.x), Math.max(0.0001, group.scale.y), Math.max(0.0001, group.scale.z)],
  });
  const moved = useRef(false);
  useEffect(() => {
    const c = controls.current;
    if (!c || !selected) return;
    const onDown = () => { moved.current = false; };
    const onChange = () => { if (!moved.current) { moved.current = true; onRecordHistory(); } };
    const onUp = () => { if (moved.current) commit(); };
    c.addEventListener('mouseDown', onDown);
    c.addEventListener('objectChange', onChange);
    c.addEventListener('mouseUp', onUp);
    return () => { c.removeEventListener('mouseDown', onDown); c.removeEventListener('objectChange', onChange); c.removeEventListener('mouseUp', onUp); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, group, model.id, onCommit, onRecordHistory]);
  useModelDragTarget(selected, group, commit, onRecordHistory);

  if (!model.visible) return null;
  return (
    <>
      <primitive
        object={group}
        onClick={(e: any) => {
          // A fixture under the same pointer wins (pickPriority.ts); an orbit is not a click.
          // G1-3: a tool asking for a point on this scan takes the click (pointPick.ts).
          if (pointPick.take(e, model.id, 'splat', (w) => { const v = group.worldToLocal(new THREE.Vector3(...w)); return [v.x, v.y, v.z]; })) return;
          if (ledUnderPointer(e) || e.delta > 2) return;
          e.stopPropagation();
          onSelect(model.id);
        }}
      />
      {selected && !picking && <TransformControls ref={controls} object={group} mode={mode} size={0.8} />}
    </>
  );
};
