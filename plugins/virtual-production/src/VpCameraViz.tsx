// The tracked cameras in the editor's 3D view: a small body and the frustum of its (fixed, VP1) lens, following the
// engine's live pose. Mounted inside Simulator3D's <Canvas> through the SDK's scene-viz contribution.
//
// RENDER-FREE MOTION: the transform is written in useFrame straight from vpStore (≤30 Hz poses, drawn at the view's
// rate) — never through React state. React re-renders only when the camera SET, a lens, the selection or a camera's
// stale/live status changes; that last one rebuilds the lines' material (PolyLine keys on opacity), which is rare.
//
// CONVENTION: the engine reports position in the scene's own units, Y-up, and an orientation whose FORWARD is −Z and
// UP is +Y (three.js' camera convention), so the quaternion is applied as-is. A camera with no pose yet (engine off,
// tracker not sending) is drawn dimmed at its stage origin, so the operator can see it exists and where it will start.
//
// UX4 (plans/vp-ux.md §6) adds the operator's MAP OF THE STAGE, each part switchable under the browser's "Show in 3D":
//   • the INNER-FRUSTUM BORDER on every screen a camera is projected onto (vpOverlay.ts — exact, from the same matrix the
//     projection uses): the camera's frame, the picture's edge, the feather's start, and the overscan band shaded;
//   • a STAGE EYE (fixed camera) as a distinct body — a sphere, not a box — with a long, faint frustum: it is a
//     viewpoint for the outer picture, not a camera on a tripod;
//   • the LATENCY GHOST — the camera as it was `delay` ms earlier, while the Health tab is open (where latency is judged);
//   • the PLACEMENT HANDLE on the selected camera while the VP workspace is open: a stage eye's own pose, or a tracked
//     camera's stage origin (move, or turn about the vertical).
//
// Colour is selection or status only (DESIGN-SYSTEM.md): neutral body/frustum, the accent when selected, dimmed when stale.

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { PolyLine } from '@/components/Simulator3D/PolyLine'; // host module — one line impl for both backends
import { vpFollowOf, vpViewProj } from '@/services/vpProjection'; // host module — THE matrix the projection itself uses
import type { Scene3D, TrackedCamera } from '../../../shared/protocol';
import * as vpStore from './vpStore';
import { verticalFovDeg, isFixed, patchCamera } from './vpModel';
import { addScreenOverlay, clearOverlay, makeOverlayOut, overlayLevels } from './vpOverlay';

const NEUTRAL = '#e8e8e8';
const ACCENT = '#27b6c4';
const FRUSTUM_LEN = 1.5;   // scene units (metres in a metric venue) — long enough to read the aim, short enough not to clutter
const EYE_LEN = 4;         // a stage eye's frustum: it sees the whole stage, so it is drawn reaching into it

function frustumLines(c: TrackedCamera, len = FRUSTUM_LEN): Array<Array<[number, number, number]>> {
  const h = Math.tan((Math.max(1, Math.min(170, c.fovDeg)) * Math.PI) / 360) * len;
  const v = Math.tan((verticalFovDeg(c) * Math.PI) / 360) * len;
  const z = -len;
  const o: [number, number, number] = [0, 0, 0];
  const a: [number, number, number] = [-h, v, z], b: [number, number, number] = [h, v, z];
  const cc: [number, number, number] = [h, -v, z], d: [number, number, number] = [-h, -v, z];
  // The far rectangle, the four edges, and an "up" tick so a rolled camera reads as rolled.
  return [[a, b, cc, d, a], [o, a], [o, b], [o, cc], [o, d], [[-h * 0.3, v, z], [0, v * 1.3, z], [h * 0.3, v, z]]];
}

/** Where a camera is drawn: its live pose, else (or always, for a stage eye) its stage origin. */
function placeGroup(g: THREE.Object3D, cam: TrackedCamera): ReturnType<typeof vpStore.pose> {
  const p = isFixed(cam) ? undefined : vpStore.pose(cam.id);
  if (p) {
    g.position.set(p.pos[0], p.pos[1], p.pos[2]);
    g.quaternion.set(p.quat[0], p.quat[1], p.quat[2], p.quat[3]);
  } else {
    g.position.set(cam.stage.t[0], cam.stage.t[1], cam.stage.t[2]);
    g.quaternion.set(cam.stage.r[0], cam.stage.r[1], cam.stage.r[2], cam.stage.r[3]);
  }
  return p;
}

const OneCamera: React.FC<{ cam: TrackedCamera; selected: boolean; showEye: boolean }> = ({ cam, selected, showEye }) => {
  const group = useRef<THREE.Group>(null);
  const [stale, setStale] = useState(true);
  const staleRef = useRef(true);
  const fixed = isFixed(cam);
  const lines = useMemo(() => frustumLines(cam, fixed ? EYE_LEN : FRUSTUM_LEN), [cam, fixed]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const p = placeGroup(g, cam);
    // VP3-3: a FIXED camera has no tracker — always "ok", never dimmed.
    const s = fixed ? false : vpStore.isStale(p);
    if (s !== staleRef.current) { staleRef.current = s; setStale(s); }   // a transition, not a frame
  });

  if (fixed && !showEye && !selected) return null;
  const color = selected ? ACCENT : NEUTRAL;
  if (fixed) {
    // UX4: the stage eye — a sphere (a point of view, not a camera body) and a long, faint frustum.
    return (
      <group ref={group}>
        <mesh raycast={() => null}>
          <sphereGeometry args={[0.07, 16, 12]} />
          <meshBasicMaterial color={color} transparent opacity={0.7} depthWrite={false} toneMapped={false} />
        </mesh>
        {lines.map((pts, i) => <PolyLine key={i} points={pts} color={color} opacity={selected ? 0.7 : 0.3} />)}
      </group>
    );
  }
  const opacity = stale ? 0.3 : 1;
  return (
    <group ref={group}>
      {/* The body sits BEHIND the lens (+Z), so the frustum's apex is the entrance pupil. */}
      <mesh position={[0, 0, 0.1]} raycast={() => null}>
        <boxGeometry args={[0.1, 0.12, 0.2]} />
        <meshBasicMaterial color={color} transparent opacity={stale ? 0.25 : 0.85} depthWrite={false} toneMapped={false} />
      </mesh>
      {lines.map((pts, i) => <PolyLine key={i} points={pts} color={color} opacity={opacity} />)}
    </group>
  );
};

// ── UX4: the latency ghost ──────────────────────────────────────────────────────────────────────────
// The camera `delayMs` before its newest reported pose — dashed and faint. The gap between the two is how far the camera
// travels in the delay, which is exactly what the overscan band has to cover on a pan: latency made visible.
// Test hook (scripts/test-vp-overlay-e2e.cjs): which ghosts drew last frame — the ghost is faint by design, so pixels
// are a poor judge of it. Read-only, window-guarded like __artluxView3d.
const ghostShown = new Map<string, boolean>();
if (typeof window !== 'undefined') (window as unknown as { __vpGhosts?: unknown }).__vpGhosts = () => [...ghostShown].filter(([, v]) => v).map(([k]) => k);
const Ghost: React.FC<{ cam: TrackedCamera }> = ({ cam }) => {
  const group = useRef<THREE.Group>(null);
  const lines = useMemo(() => frustumLines(cam), [cam]);
  const buf = useMemo(() => new Float32Array(7), []);
  useEffect(() => () => { ghostShown.delete(cam.id); }, [cam.id]);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const live = vpStore.pose(cam.id);
    const ok = !vpStore.isStale(live) && vpStore.poseAgo(cam.id, cam.delayMs, buf);
    g.visible = ok;
    ghostShown.set(cam.id, ok);
    if (ok) { g.position.set(buf[0], buf[1], buf[2]); g.quaternion.set(buf[3], buf[4], buf[5], buf[6]); }
  });
  return (
    <group ref={group} visible={false}>
      {lines.map((pts, i) => <PolyLine key={i} points={pts} color={NEUTRAL} opacity={0.45} dashed dashSize={0.05} gapSize={0.04} />)}
    </group>
  );
};

// ── UX4: the inner-frustum border on the screens ───────────────────────────────────────────────────
// Fixed-capacity buffers REWRITTEN IN PLACE with a draw range (GridLabels.tsx's pattern): a moving camera changes the
// border every pose, and replacing a drawn object's geometry freezes the WebGPU view (PolyLine.tsx). The objects are
// built once; per change only their arrays, `needsUpdate` and the draw range move. frustumCulled off: the bounding
// sphere would be the first frame's.
const MAX_SEGMENTS = 16384;
const MAX_BAND_TRIS = 32768;
interface ScreenCache { group: THREE.Object3D | null; meshes: THREE.Mesh[]; mats: Float64Array; tris: Float32Array; n: number }

/** The model's group in the r3f scene — ModelObject / PlaneObject tag it `userData.modelId`. */
function findGroup(scene: THREE.Object3D, id: string): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  scene.traverse((o) => { if (!hit && o.userData?.modelId === id) hit = o; });
  return hit;
}
/** Every visible mesh under the model's group (never a gizmo — TransformControls is the group's sibling, not a child). */
function meshesOf(g: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  g.traverseVisible((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && m.geometry?.getAttribute('position')) out.push(m); });
  return out;
}
/** The meshes' triangles in world space (9 floats each). */
function worldTris(meshes: THREE.Mesh[]): { tris: Float32Array; n: number } {
  let total = 0;
  for (const m of meshes) { const g = m.geometry; total += (g.index ? g.index.count : g.getAttribute('position').count) / 3; }
  const tris = new Float32Array(Math.floor(total) * 9);
  const v = new THREE.Vector3();
  let n = 0;
  for (const m of meshes) {
    const g = m.geometry, pos = g.getAttribute('position'), idx = g.index;
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(i + k) : i + k;
        v.fromBufferAttribute(pos, vi).applyMatrix4(m.matrixWorld);
        tris[n * 9 + k * 3] = v.x; tris[n * 9 + k * 3 + 1] = v.y; tris[n * 9 + k * 3 + 2] = v.z;
      }
      n++;
    }
  }
  return { tris, n };
}

const ScreenBorders: React.FC<{ scene3D: Scene3D; highlight: string | null }> = ({ scene3D, highlight }) => {
  const scene = useThree((s) => s.scene);
  const out = useMemo(() => makeOverlayOut(MAX_SEGMENTS, MAX_BAND_TRIS), []);
  const objs = useMemo(() => {
    const seg = (arr: Float32Array, opacity: number): THREE.LineSegments => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: NEUTRAL, transparent: true, opacity, depthWrite: false, toneMapped: false }));
      l.frustumCulled = false; l.raycast = () => { /* never a pick target */ }; l.renderOrder = 3;
      return l;
    };
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(out.band, 3).setUsage(THREE.DynamicDrawUsage));
    bg.setDrawRange(0, 0);
    const band = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: NEUTRAL, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    band.frustumCulled = false; band.raycast = () => { /* never a pick target */ }; band.renderOrder = 2;
    // The band's opacity is LOW on purpose: blending happens in linear light, so 0.06 already reads as a clear tint over
    // the picture once encoded (0.14 looked like a pink frame and swallowed the edge line — test:vp-overlay-e2e).
    // The camera's FRAME is the line the operator reads ("where is the lens looking"): full strength. The picture's
    // edge (overscan included) and the feather's start are quieter — they are margins, not the shot.
    return { frame: seg(out.frame, 1), picture: seg(out.picture, 0.55), feather: seg(out.feather, 0.3), band };
  }, [out]);
  useEffect(() => () => {
    for (const o of [objs.frame, objs.picture, objs.feather, objs.band]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
  }, [objs]);
  const followed = useMemo(() => (scene3D.models ?? [])
    .filter((m) => m.visible !== false && vpFollowOf(m))
    .map((m) => ({ id: m.id, cam: vpFollowOf(m)!, soft: m.uvProjSoft ?? 0 })), [scene3D.models]);
  // Colour follows the selection (the selected camera, or the selected Stage's) — a material colour change, not a rebuild.
  const lit = !!highlight && followed.some((f) => f.cam === highlight);
  useEffect(() => {
    for (const o of [objs.frame, objs.picture, objs.feather, objs.band]) (o.material as THREE.MeshBasicMaterial).color.set(lit ? ACCENT : NEUTRAL);
  }, [objs, lit]);
  const cache = useRef(new Map<string, ScreenCache>());
  const lastSig = useRef('');
  const vpRev = useRef(-1);

  useFrame(() => {
    const on = vpStore.overlays().border;
    let dirty = false;
    const c = cache.current;
    // Forget screens that stopped following a camera.
    const ids = new Set(followed.map((f) => f.id));
    for (const k of [...c.keys()]) if (!ids.has(k)) { c.delete(k); dirty = true; }
    if (on) {
      for (const f of followed) {
        let e = c.get(f.id);
        if (!e || !e.group || !e.group.parent) {
          const g = findGroup(scene, f.id);
          e = { group: g, meshes: g ? meshesOf(g) : [], mats: new Float64Array(0), tris: new Float32Array(0), n: 0 };
          c.set(f.id, e);
          dirty = true;
        }
        if (!e.group) continue;
        // Moved, re-loaded or re-shaped? Compare every mesh's world matrix (16 numbers each) — cheap next to a rebuild.
        e.group.updateWorldMatrix(true, true);
        const meshes = e.meshes.every((m) => m.parent) ? e.meshes : meshesOf(e.group);
        let same = meshes === e.meshes && e.mats.length === meshes.length * 16;
        if (same) for (let i = 0; i < meshes.length && same; i++) { const el = meshes[i].matrixWorld.elements; for (let k = 0; k < 16; k++) if (el[k] !== e.mats[i * 16 + k]) { same = false; break; } }
        if (!same) {
          e.meshes = meshes;
          e.mats = new Float64Array(meshes.length * 16);
          meshes.forEach((m, i) => e!.mats.set(m.matrixWorld.elements, i * 16));
          const w = worldTris(meshes);
          e.tris = w.tris; e.n = w.n;
          dirty = true;
        }
      }
    }
    // The cameras' side: each followed camera's newest pose, and the document (lens, overscan, stage).
    let sig = on ? '1' : '0';
    for (const f of followed) { const p = vpStore.pose(f.cam); sig += `|${f.cam}:${p?.at ?? 0}:${f.soft}`; }
    const rev = vpStore.getRev();
    if (rev !== vpRev.current) { vpRev.current = rev; dirty = true; }
    if (!dirty && sig === lastSig.current) return;
    lastSig.current = sig;

    clearOverlay(out);
    if (on) {
      const vp = vpStore.doc();
      for (const f of followed) {
        const cam = vp.cameras.find((x) => x.id === f.cam);
        const e = c.get(f.id);
        if (!cam || !e || !e.n) continue;
        // THE SAME CALL the projection resolves with (Simulator3D → resolveVpProjectedScene): a fixed eye from its stage
        // offset, a tracked camera from its newest pose — so the line sits on the projected picture's own edge.
        const { view, eye } = vpViewProj(cam, isFixed(cam) ? undefined : vpStore.pose(cam.id));
        addScreenOverlay(e.tris, e.n, view, eye, overlayLevels(cam.overscan ?? 0, f.soft), out);
      }
    }
    const push = (o: THREE.Object3D & { geometry: THREE.BufferGeometry }, verts: number): void => {
      (o.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      o.geometry.setDrawRange(0, verts);
    };
    push(objs.frame, out.nFrame * 2); push(objs.picture, out.nPicture * 2); push(objs.feather, out.nFeather * 2); push(objs.band, out.nBand * 3);
    // Test hook (scripts/test-vp-overlay-e2e.cjs): how much border there is, and where its points are in WORLD space.
    (window as unknown as { __vpOverlay?: unknown }).__vpOverlay = { frame: out.nFrame, picture: out.nPicture, feather: out.nFeather, band: out.nBand, pictureSeg: Array.from(out.picture.subarray(0, Math.min(out.nPicture, 64) * 6)) };
  });

  return (
    <>
      <primitive object={objs.band} />
      <primitive object={objs.feather} />
      <primitive object={objs.picture} />
      <primitive object={objs.frame} />
    </>
  );
};

// ── UX4: the placement handle ──────────────────────────────────────────────────────────────────────
// On the selected camera, while the VP workspace is open: a STAGE EYE is moved / turned as itself; a TRACKED camera's
// handle sits on its STAGE ORIGIN (where the tracker's zero lands in the scene) — moving it carries the whole tracked
// space, and turning is about the vertical only (the tracker's floor calibration owns tilt and roll). Writes as it goes,
// throttled, like the HDRI backdrop's handle (BackdropGizmo.tsx): what it moves is judged by eye on the wall.
const THROTTLE_MS = 80;
const PlacementHandle: React.FC<{ cam: TrackedCamera; mode: 'move' | 'rotate' }> = ({ cam, mode }) => {
  const anchor = useMemo(() => new THREE.Group(), []);
  const controls = useRef<(THREE.Object3D & { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void }) | null>(null);
  const dragging = useRef(false);
  const last = useRef(0);
  const camRef = useRef(cam);
  camRef.current = cam;
  const fixed = isFixed(cam);

  // The handle follows the document — except mid-drag, when TransformControls owns it.
  useEffect(() => {
    if (dragging.current) return;
    anchor.position.set(cam.stage.t[0], cam.stage.t[1], cam.stage.t[2]);
    anchor.quaternion.set(cam.stage.r[0], cam.stage.r[1], cam.stage.r[2], cam.stage.r[3]);
  }, [anchor, cam.stage]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const write = (): void => {
      const k = camRef.current;
      const r4 = (x: number): number => Math.round(x * 1e4) / 1e4;
      const q = anchor.quaternion;
      vpStore.setDoc(patchCamera(vpStore.doc(), k.id, { stage: { ...k.stage,
        t: [r4(anchor.position.x), r4(anchor.position.y), r4(anchor.position.z)],
        r: [q.x, q.y, q.z, q.w].map((x) => Math.round(x * 1e7) / 1e7) as [number, number, number, number] } }));
    };
    const onDown = (): void => { dragging.current = true; };
    const onChange = (): void => {
      if (!dragging.current) return;
      const now = performance.now();
      if (now - last.current >= THROTTLE_MS) { last.current = now; write(); }
    };
    const onUp = (): void => { if (dragging.current) { dragging.current = false; write(); } };
    c.addEventListener('mouseDown', onDown);
    c.addEventListener('objectChange', onChange);
    c.addEventListener('mouseUp', onUp);
    return () => { c.removeEventListener('mouseDown', onDown); c.removeEventListener('objectChange', onChange); c.removeEventListener('mouseUp', onUp); };
  }, [anchor, mode]);

  // A tracked camera's stage origin, marked so the handle is not floating on nothing: three short axes and a stem.
  const marker = useMemo<Array<Array<[number, number, number]>>>(() => [[[0, 0, 0], [0.3, 0, 0]], [[0, 0, 0], [0, 0.3, 0]], [[0, 0, 0], [0, 0, -0.3]]], []);
  const rotate = mode === 'rotate';
  return (
    <>
      <primitive object={anchor}>
        {!fixed && marker.map((pts, i) => <PolyLine key={i} points={pts} color={ACCENT} opacity={i === 2 ? 1 : 0.6} />)}
      </primitive>
      <TransformControls ref={controls as never} object={anchor} mode={rotate ? 'rotate' : 'translate'} size={0.7}
        showX={!rotate || fixed} showZ={!rotate || fixed} space={rotate && fixed ? 'local' : 'world'} />
    </>
  );
};

/** All tracked cameras. Keeps the SceneVizContribution's `{ scene3D }` prop shape; reads the VP document instead. */
const VpCameraViz: React.FC<{ scene3D: unknown }> = ({ scene3D }) => {
  useSyncExternalStore(vpStore.subscribe, vpStore.getRev);
  const vp = vpStore.doc();
  const sel = vpStore.selectedId();
  const prefs = vpStore.overlays();
  // The Stage selected in the browser lights its camera, so its border reads as "this Stage's".
  const stageCam = vpStore.stages().find((s) => s.id === vpStore.selectedStageId())?.camera ?? null;
  const hi = sel ?? stageCam;
  const selCam = sel ? vp.cameras.find((c) => c.id === sel) : undefined;
  const gizmo = vpStore.gizmoMode();
  const ghosts = prefs.ghost && vpStore.isHealthOpen() ? vp.cameras.filter((c) => !isFixed(c) && c.delayMs > 0) : [];
  return (
    <group>
      {vp.cameras.map((c) => <OneCamera key={c.id} cam={c} selected={c.id === hi} showEye={prefs.eyes} />)}
      {ghosts.map((c) => <Ghost key={`g-${c.id}`} cam={c} />)}
      <ScreenBorders scene3D={(scene3D ?? {}) as Scene3D} highlight={hi} />
      {selCam && gizmo !== 'off' && vpStore.isWorkspaceOpen() && !vpStore.isShoot() && <PlacementHandle key={selCam.id} cam={selCam} mode={gizmo} />}
    </group>
  );
};

export default VpCameraViz;
