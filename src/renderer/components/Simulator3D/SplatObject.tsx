// G1-2 (plans/engine-g-gaussian-splats.md) — A GAUSSIAN-SPLAT CAPTURE IN THE EDITOR'S 3D VIEW.
//
// G7: on WebGPU the editor draws the REAL splats (splatDraw.ts — a fixed cut of at most EDITOR_SPLAT_BUDGET, as
// captured). Under them, hidden, and alone on the WebGL path, is the capture's PREVIEW — up to 300 000 of its splats'
// centres in their colours, the cache's own section (main/splatCache.ts) — which is what PICKS: a click on the scan
// lands on its solids, so it can be selected, moved, turned, scaled and picked on where it belongs. Each point is a small eight-sided solid (one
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
import { EDITOR_SPLAT_BUDGET, RENDER_DEFAULTS, SPLAT_LOOK_DEFAULTS, type SceneModel } from '../../../../shared/protocol';
import { applyModelTransform } from './venuePlacement';
// VP3-4: the look / crop as the engine takes them — one writer, shared with the document path (venueLink.vpWorld3d).
import { splatLookOf, splatCropOf } from './engineView';
import { ledUnderPointer } from './pickPriority';
import { useModelDragTarget } from './ObjectDrag';
import type { ModelTransform } from './ModelObject';
import { pointPick, splatPreviews } from '../../services/pointPick';
import { engineLive } from './engineView';
import { holdOrbit, swallowNextClick } from './GizmoOrbitGuard';
import { dragHandles } from '../../services/dragHandles';
import { useFrame, useThree } from '@react-three/fiber';
import { makeSplatDraw, type SplatDraw } from './splatDraw';
import SplatWorker from './splatWorker?worker&inline';
import type { CutJob, PreviewJob, Answer as SplatAnswer } from './splatWorker';
import type { PreviewArrays } from './splatPrep';
import { mediaUrl } from '../../../../shared/mediaUrl';
import { nodes, isWebGPURenderer } from './renderer3d';

const DEG = Math.PI / 180;

type Crop = NonNullable<NonNullable<SceneModel['splat']>['crop']>;

// 2026-12-21: the scan's arrays are built on a worker (splatWorker.ts, splatPrep.ts) — on the page the 1 M-splat truck
// scan's first appearance held the editor ~250 ms (its preview, its cut's ~100 MB through IPC, the draw arrays), and the
// engine's ticks with it. One worker, made on first need and kept; jobs answered by id.
let splatWorker: Worker | null = null;
let splatJob = 0;
const splatJobs = new Map<number, (a: SplatAnswer) => void>();
function runSplat(job: Omit<CutJob, 'id'> | Omit<PreviewJob, 'id'>, transfer: Transferable[] = []): Promise<SplatAnswer> {
  if (!splatWorker) {
    splatWorker = new SplatWorker();
    splatWorker.onmessage = (e: MessageEvent<SplatAnswer>) => { const r = splatJobs.get(e.data.id); splatJobs.delete(e.data.id); r?.(e.data); };
    // A worker that dies answers nothing: fail what it holds, and make a new one next time.
    splatWorker.onerror = (e) => {
      for (const [id, r] of splatJobs) r({ id, ok: false, error: e.message || 'the splat worker failed' });
      splatJobs.clear(); splatWorker?.terminate(); splatWorker = null;
    };
  }
  const id = ++splatJob;
  return new Promise((resolve) => { splatJobs.set(id, resolve); splatWorker!.postMessage({ ...job, id }, transfer); });
}

/** The picking preview as one InstancedMesh of small octahedra (splatPrep.ts previewArrays — sizes, colours, bounds), the
 *  arrays the worker made wrapped as they are: no per-instance loop on the page (three's own constructor and bounds
 *  walked every instance). */
function meshFrom(p: PreviewArrays): THREE.InstancedMesh {
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, 1);
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(p.matrices, 16);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(p.colors, 3);
  mesh.count = p.count;
  mesh.boundingBox = new THREE.Box3(new THREE.Vector3(...p.min), new THREE.Vector3(...p.max));
  mesh.boundingSphere = mesh.boundingBox.getBoundingSphere(new THREE.Sphere());
  mesh.name = 'splat preview';
  return mesh;
}

interface Props {
  model: SceneModel;
  /** G7-2b: the Rendered look is on (one view, WebGPU) — a Relit scan is lit by the editor's lights there. */
  rendered?: boolean;
  /** G7-2b: the project's Room fill (Rendering ▸ envIntensity) — how much of the room's fill a relit scan gets. */
  roomFill?: number;
  selected: boolean;
  mode: 'translate' | 'rotate' | 'scale';
  onSelect: (id: string) => void;
  onCommit: (id: string, t: ModelTransform) => void;
  onRecordHistory: () => void;
}

export const SplatObject: React.FC<Props> = ({ model, rendered = false, roomFill = RENDER_DEFAULTS.envIntensity, selected, mode, onSelect, onCommit, onRecordHistory }) => {
  const group = useMemo(() => { const g = new THREE.Group(); g.userData.modelId = model.id; return g; }, [model.id]);
  // VP3-2: a VIRTUAL WORLD model — the engine's 3D view keeps it out of projector depth and projection (engineView).
  group.userData.vpWorld = model.vpWorld === true;
  const controls = useRef<any>(null);
  const [points, setPoints] = useState<THREE.InstancedMesh | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  // G1-3d: the crop while a handle is dragged (live: the box, the preview and the engine follow it), else the model's.
  const [liveCrop, setLiveCrop] = useState<Crop | null>(null);
  const crop = liveCrop ?? model.splat?.crop;
  // G1-3b: no gizmo while a tool asks for points — it sits on the scan's origin, often ON the floor being clicked, and a
  // click on it moved the scan instead of picking (the first real three-click floor).
  const picking = useSyncExternalStore(pointPick.subscribe, () => !!pointPick.current());
  // G7: the REAL splats (splatDraw.ts) where the renderer is WebGPU; the WebGL fallback keeps the point preview.
  const webgpu = isWebGPURenderer(useThree((s) => s.gl)) && !!nodes();
  const [draw, setDraw] = useState<SplatDraw | null>(null);
  const albedoK = useRef(1);

  // G9-2: main says this scan's better cache is ready (a hosted Streamed SOG: its finest level after the coarse first
  // look) — everything below is prepared again from it (the preview, the editor's splats, the engine's path).
  const [rev, setRev] = useState(0);
  useEffect(() => window.artlux?.onSplatReady?.((p) => { if (p === model.path) setRev((r) => r + 1); }), [model.path]);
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
      // The panel's tools' positions — made on the worker (a copy goes: `bytes` stays here for the crop's rebuilds).
      const pos = await runSplat({ kind: 'preview', bytes: b, positions: true, mesh: false });
      if (!alive) return;
      if (pos.ok && pos.positions) splatPreviews.set(model.id, pos.positions);
      setBytes(b);
      // G7: then the splats themselves — the cache's fixed cut (≤ EDITOR_SPLAT_BUDGET), drawn by splatDraw.ts. The worker
      // READS a local cache's cut itself (splatEditorPlan: its byte ranges); a hosted scan, or a read that fails, comes
      // through IPC as before — prepared on the worker either way.
      const mods = webgpu ? nodes() : null;
      if (!mods) return;
      const plan = await window.artlux?.splatEditorPlan?.(r.cache, EDITOR_SPLAT_BUDGET);
      if (!alive) return;
      let ans: SplatAnswer | null = plan && plan.n > 0 ? await runSplat({ kind: 'cut', plan: { ...plan, url: mediaUrl(plan.file) } }) : null;
      if (!alive) return;
      if (!ans?.ok) {
        if (ans) console.warn(`[splats] ${model.name}: the cut could not be read by the worker (${(ans as { error: string }).error}) — through IPC`);
        const g = await window.artlux?.splatEditorCut?.(r.cache, EDITOR_SPLAT_BUDGET);
        if (!alive || !g?.gpu?.byteLength) return;
        ans = await runSplat({ kind: 'cut', gpu: g.gpu, sh: g.sh, shDegree: g.shDegree, shBytes: g.shBytes, albedoK: g.albedoK }, [g.gpu.buffer, ...(g.sh ? [g.sh.buffer] : [])]);
        if (!alive) return;
      }
      const cut = ans.ok ? ans.cut : undefined;
      if (!cut || !cut.n) { if (!ans.ok) console.warn(`[splats] ${model.name}: ${(ans as { error: string }).error}`); return; }
      try { made = makeSplatDraw(mods, cut); albedoK.current = cut.albedoK || 1; setDraw(made); console.info(`[splats] ${model.name}: ${made.count} splats in the editor's view${cut.deg ? `, SH ${cut.deg}` : ''}`); }
      catch (e) { console.warn(`[splats] ${model.name}: the editor's splat renderer failed — the point preview stays`, e); }
    })();
    let made: SplatDraw | null = null;
    return () => { alive = false; splatPreviews.set(model.id, null); made?.dispose(); setDraw(null); };
  }, [model.path, model.name, model.id, group, webgpu, rev]);
  // G7: the splats in the group (its own coordinates, like the preview), sorted for the camera each frame (a still
  // view costs nothing — splatDraw re-sorts only when the view of the scan moved), cropped as the engine crops.
  useEffect(() => {
    if (!draw) return;
    group.add(draw.mesh);
    const w = window as unknown as { __artluxSplats?: Record<string, number> };
    (w.__artluxSplats ??= {})[model.id] = draw.count;
    return () => { group.remove(draw.mesh); if (w.__artluxSplats) delete w.__artluxSplats[model.id]; };
  }, [group, draw, model.id]);
  useFrame(({ camera }) => draw?.update(camera));
  // The preview mesh — rebuilt when the crop changes (≤ 300 000 points, on the worker); while a handle is dragged at most
  // every 120 ms (the box and the engine follow the handle at the live rate meanwhile).
  const cropKey = crop ? JSON.stringify(crop) : '';
  const lastBuild = useRef(0);
  useEffect(() => {
    if (!bytes) return;
    let live = true;
    const wait = liveCrop ? Math.max(0, 120 - (performance.now() - lastBuild.current)) : 0;
    // Built on the worker (a later crop's answer replaces an earlier one; a superseded build is dropped).
    const t = setTimeout(() => {
      lastBuild.current = performance.now();
      void runSplat({ kind: 'preview', bytes, crop }).then((a) => { if (live && a.ok && a.preview) setPoints(meshFrom(a.preview)); });
    }, wait);
    return () => { live = false; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes, cropKey]);
  // G4-1: and its look (relit / captured, house, exposure) — engineView.tsx sends them with it.
  const lk = model.splat;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the four fields ARE what splatLookOf reads
  useEffect(() => { group.userData.engineSplatLook = splatLookOf(model); }, [group, lk?.look, lk?.house, lk?.exposure, lk?.shine]);
  // The engine reads the crop with the cache (engineView.tsx).
  useEffect(() => { group.userData.engineSplatCrop = splatCropOf(crop); }, [group, cropKey, crop]);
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
  // With the splats drawn the preview is NOT shown but stays in the group: its solids answer the picking ray (a hidden
  // material is skipped by the renderer, not by the raycaster).
  useEffect(() => { if (points) (points.material as THREE.Material).visible = !draw; }, [points, draw]);
  useEffect(() => { draw?.setCrop(crop); }, [draw, cropKey, crop]);
  // G7-2b: its light — Relit in the Rendered look (as the engine's window lights it), as captured otherwise.
  useEffect(() => {
    const relit = rendered && (lk?.look ?? SPLAT_LOOK_DEFAULTS.look) === 'relit';
    draw?.setLook({ relit, house: lk?.house ?? SPLAT_LOOK_DEFAULTS.house, exposure: lk?.exposure ?? SPLAT_LOOK_DEFAULTS.exposure, shine: lk?.shine ?? SPLAT_LOOK_DEFAULTS.shine, albedoK: albedoK.current, fill: roomFill / RENDER_DEFAULTS.envIntensity });
  }, [draw, rendered, roomFill, lk?.look, lk?.house, lk?.exposure, lk?.shine]);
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
    // G1-3d: while the handles are held the engine's window gets the scene at the live rate (engineView engineLive).
    const onDown = () => { moved.current = false; engineLive.begin(); };
    const onChange = () => { if (!moved.current) { moved.current = true; onRecordHistory(); } };
    const onUp = () => { engineLive.end(); if (moved.current) commit(); };
    c.addEventListener('mouseDown', onDown);
    c.addEventListener('objectChange', onChange);
    c.addEventListener('mouseUp', onUp);
    return () => { c.removeEventListener('mouseDown', onDown); c.removeEventListener('objectChange', onChange); c.removeEventListener('mouseUp', onUp); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, group, model.id, onCommit, onRecordHistory]);
  useModelDragTarget(selected, group, commit, onRecordHistory);

  // G1-3d — THE CROP BOX'S HANDLES (the owner: "i need handles on the crop box", 2026-12-02): one on each face, in the
  // scan's own coordinates (children of the group, so they move with it). A press on one drags THAT face along its axis
  // — the box, the preview and the engine's window follow live — and the release commits the crop (one undo step).
  // A window CAPTURE listener decides the press, before the orbit sees it (GizmoOrbitGuard's rule), and its click is
  // swallowed so the release selects nothing.
  const { camera, gl, controls: orbit } = useThree((s) => ({ camera: s.camera, gl: s.gl, controls: s.controls }));
  // Made ONCE while the crop is on (a drag must survive the crop changing under it — rebuilt per move, the first move
  // tore its own drag down); placeHandles moves them (and their engine lines) as the crop changes.
  const cropOn = !!crop?.on;
  const handles = useMemo(() => {
    if (!cropOn) return null;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: '#f5a524', depthTest: false, transparent: true, opacity: 0.95 });
    const g = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    for (let k = 0; k < 3; k++) for (const side of [0, 1] as const) {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 1001;
      // Its id (the engine's window grabs it by this) and its size, for the engine (engineView sends engineHandle).
      m.userData.cropHandle = { id: `${model.id}:crop:${k}:${side}`, k, side };
      m.userData.engineHandle = { id: `${model.id}:crop:${k}:${side}`, r: 0.02 };
      g.add(m); meshes.push(m);
    }
    // The same handles as LINES for the engine's window (a small square on each face, across its axis).
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#f5a524', depthTest: false, transparent: true }));
    lines.userData.engineLine = true;
    lines.raycast = () => {};
    g.add(lines);
    return { g, meshes, lines, dispose: () => { geo.dispose(); mat.dispose(); lines.geometry.dispose(); (lines.material as THREE.Material).dispose(); } };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropOn, model.id]);
  useEffect(() => {
    if (!handles || !crop?.on) return;
    const lo = crop.min, hi = crop.max;
    const r = Math.max(0.012 * Math.max(...[0, 1, 2].map((k) => hi[k] - lo[k])), 0.01);
    const marks: number[] = [];
    for (const m of handles.meshes) {
      const { k, side } = m.userData.cropHandle as { k: number; side: 0 | 1 };
      const c = [0, 1, 2].map((j) => (j === k ? (side ? hi[j] : lo[j]) : 0.5 * (lo[j] + hi[j]))) as [number, number, number];
      m.position.set(...c);
      m.scale.setScalar(2 * r);
      m.userData.engineHandle.r = r;
      const a = (k + 1) % 3, b = (k + 2) % 3;
      const corner = (sa: number, sb: number) => { const p = [...c]; p[a] += sa * r * 1.6; p[b] += sb * r * 1.6; return p; };
      const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      for (let i = 0; i < 4; i++) marks.push(...q[i], ...q[(i + 1) % 4]);
    }
    handles.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(marks, 3));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handles, cropKey]);
  useEffect(() => {
    if (!handles || !selected || picking) return;
    group.add(handles.g);
    return () => { group.remove(handles.g); };
  }, [group, handles, selected, picking]);
  useEffect(() => () => handles?.dispose(), [handles]);
  const cropRef = useRef(crop); cropRef.current = crop;
  const modelRef = useRef(model); modelRef.current = model;
  useEffect(() => {
    if (!handles || !selected || picking) return;
    // ONE drag, whichever view it is in: start / move / end on the pointer's WORLD ray (the editor's own pointer below;
    // the engine's window through dragHandles — services/dragHandles.ts).
    let drag: { k: number; side: 0 | 1; p0: THREE.Vector3; cur: Crop } | null = null;
    const start = (k: number, side: 0 | 1, p0: THREE.Vector3) => {
      const c = cropRef.current;
      if (!c?.on) return;
      drag = { k, side, p0: p0.clone(), cur: { ...c, min: [...c.min], max: [...c.max] } as Crop };
      engineLive.begin();
    };
    const move = (oW: THREE.Vector3, dW: THREE.Vector3) => {
      if (!drag) return;
      // The ray in the scan's own coordinates; the face follows the point of its axis line nearest to it.
      group.updateMatrixWorld(true);
      const inv = group.matrixWorld.clone().invert();
      const o = oW.clone().applyMatrix4(inv);
      const d = oW.clone().add(dW).applyMatrix4(inv).sub(o);
      const u = new THREE.Vector3().setComponent(drag.k, 1);
      const w0 = drag.p0.clone().sub(o);
      const b = u.dot(d), c = d.dot(d), dd = u.dot(w0), ee = d.dot(w0);
      const den = c - b * b;
      if (Math.abs(den) < 1e-9) return;
      const face = drag.p0.getComponent(drag.k) + (b * ee - c * dd) / den;
      const next = { ...drag.cur, min: [...drag.cur.min], max: [...drag.cur.max] } as Crop;
      const eps = 0.01;
      if (drag.side) next.max[drag.k] = Math.max(face, next.min[drag.k] + eps); else next.min[drag.k] = Math.min(face, next.max[drag.k] - eps);
      drag.cur = next;
      setLiveCrop(next);
    };
    const end = () => {
      if (!drag) return;
      const done = drag.cur;
      drag = null;
      engineLive.end();
      const m = modelRef.current;
      onRecordHistory();
      onCommit(m.id, { position: m.position, rotation: m.rotation, scaleXYZ: m.scaleXYZ, splat: { ...m.splat, crop: done } });
      setLiveCrop(null);
    };
    // The engine's window: each handle by its id (the same id engineView sends it under).
    for (const h of handles.meshes) {
      const { id, k, side } = h.userData.cropHandle as { id: string; k: number; side: 0 | 1 };
      dragHandles.set(id, { start: () => start(k, side, h.position), move: (r) => move(new THREE.Vector3(...r.o), new THREE.Vector3(...r.d)), end });
    }
    // The editor's own pointer: a window CAPTURE listener decides the press before the orbit sees it.
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    const toNdc = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    const over = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || !over(e) || !cropRef.current?.on) return;
      ray.setFromCamera(toNdc(e), camera);
      const hit = ray.intersectObjects(handles.meshes, false)[0];
      if (!hit) return;
      e.stopPropagation(); e.preventDefault();
      holdOrbit(orbit); swallowNextClick();
      const { k, side } = hit.object.userData.cropHandle as { k: number; side: 0 | 1 };
      start(k, side, hit.object.position);
    };
    const onMove = (e: PointerEvent) => { if (!drag) return; ray.setFromCamera(toNdc(e), camera); move(ray.ray.origin, ray.ray.direction); };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', end, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', end, true);
      for (const h of handles.meshes) dragHandles.set((h.userData.cropHandle as { id: string }).id, null);
      if (drag) engineLive.end();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handles, selected, picking, camera, gl, orbit, group, model.id]);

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
