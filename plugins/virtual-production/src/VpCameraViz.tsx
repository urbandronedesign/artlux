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
// Colour is selection or status only (DESIGN-SYSTEM.md): neutral body/frustum, the accent when selected, dimmed when stale.

import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PolyLine } from '@/components/Simulator3D/PolyLine'; // host module — one line impl for both backends
import type { TrackedCamera } from '../../../shared/protocol';
import * as vpStore from './vpStore';
import { verticalFovDeg, isFixed } from './vpModel';

const NEUTRAL = '#e8e8e8';
const ACCENT = '#27b6c4';
const FRUSTUM_LEN = 1.5;   // scene units (metres in a metric venue) — long enough to read the aim, short enough not to clutter

function frustumLines(c: TrackedCamera): Array<Array<[number, number, number]>> {
  const h = Math.tan((Math.max(1, Math.min(170, c.fovDeg)) * Math.PI) / 360) * FRUSTUM_LEN;
  const v = Math.tan((verticalFovDeg(c) * Math.PI) / 360) * FRUSTUM_LEN;
  const z = -FRUSTUM_LEN;
  const o: [number, number, number] = [0, 0, 0];
  const a: [number, number, number] = [-h, v, z], b: [number, number, number] = [h, v, z];
  const cc: [number, number, number] = [h, -v, z], d: [number, number, number] = [-h, -v, z];
  // The far rectangle, the four edges, and an "up" tick so a rolled camera reads as rolled.
  return [[a, b, cc, d, a], [o, a], [o, b], [o, cc], [o, d], [[-h * 0.3, v, z], [0, v * 1.3, z], [h * 0.3, v, z]]];
}

const OneCamera: React.FC<{ cam: TrackedCamera; selected: boolean }> = ({ cam, selected }) => {
  const group = useRef<THREE.Group>(null);
  const [stale, setStale] = useState(true);
  const staleRef = useRef(true);
  const lines = useMemo(() => frustumLines(cam), [cam]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const p = isFixed(cam) ? undefined : vpStore.pose(cam.id);
    if (p) {
      g.position.set(p.pos[0], p.pos[1], p.pos[2]);
      g.quaternion.set(p.quat[0], p.quat[1], p.quat[2], p.quat[3]);
    } else {
      g.position.set(cam.stage.t[0], cam.stage.t[1], cam.stage.t[2]);
      g.quaternion.set(cam.stage.r[0], cam.stage.r[1], cam.stage.r[2], cam.stage.r[3]);
    }
    // VP3-3: a FIXED camera has no tracker — always "ok", never dimmed.
    const s = isFixed(cam) ? false : vpStore.isStale(p);
    if (s !== staleRef.current) { staleRef.current = s; setStale(s); }   // a transition, not a frame
  });

  const color = selected ? ACCENT : NEUTRAL;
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

/** All tracked cameras. Keeps the SceneVizContribution's `{ scene3D }` prop shape; reads the VP document instead. */
const VpCameraViz: React.FC<{ scene3D: unknown }> = () => {
  useSyncExternalStore(vpStore.subscribe, vpStore.getRev);
  const vp = vpStore.doc();
  const sel = vpStore.selectedId();
  return <group>{vp.cameras.map((c) => <OneCamera key={c.id} cam={c} selected={c.id === sel} />)}</group>;
};

export default VpCameraViz;
