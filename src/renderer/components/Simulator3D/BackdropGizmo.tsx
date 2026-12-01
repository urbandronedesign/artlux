import React, { useEffect, useMemo, useRef } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { ENV_MAP_DEFAULTS, type Scene3D, type Scene3DEnvironmentMap } from '../../../../shared/protocol';

// P4 — THE HDRI BACKDROP'S PROJECTION CENTRE, dragged in the 3D view (Unreal's Projection Center gizmo; owner,
// 2026-12-01). The Grounded backdrop projects its panorama from this point: its HEIGHT is the camera height the
// panorama was shot from, and its X / Z place the photo's ground under the venue — a venue built away from the origin
// gets the ground's least-stretched part under it. The handle is a small sphere on a stem down to the floor, with the
// LIGHTING DISTANCE drawn as a ring round its foot (inside it the ground catches the rig's light) — in the accent
// teal (DESIGN-SYSTEM: colour is selection or status; this is the active tool's handle).
//
// The drag WRITES AS IT GOES (throttled), unlike a fixture drag that commits on release: what it moves is a projection
// the operator judges by eye in both renderers — the editor's view and the engine window, which only hear a committed
// scene — so a release-only commit would mean dragging blind. One undo step a gesture: history is recorded on the
// first real movement (TransformControls fires mouseDown for a click that never drags).

const THROTTLE_MS = 80;

interface Props {
  env: Scene3DEnvironmentMap;
  onSceneConfig: (patch: Partial<Scene3D>) => void;
  onRecordHistory: () => void;
}

export const BackdropGizmo: React.FC<Props> = ({ env, onSceneConfig, onRecordHistory }) => {
  const anchor = useMemo(() => new THREE.Group(), []);
  const controls = useRef<THREE.Object3D & { addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void } | null>(null);
  const dragging = useRef(false);
  const moved = useRef(false);
  const last = useRef(0);
  const envRef = useRef(env);
  envRef.current = env;

  const h = env.groundHeight ?? ENV_MAP_DEFAULTS.groundHeight;
  const x = env.groundX ?? ENV_MAP_DEFAULTS.groundX;
  const z = env.groundZ ?? ENV_MAP_DEFAULTS.groundZ;
  const size = env.groundSize ?? ENV_MAP_DEFAULTS.groundSize;
  const ring = size * (env.lightingDistance ?? ENV_MAP_DEFAULTS.lightingDistance);

  // The handle follows the document — except mid-drag, when TransformControls owns it.
  useEffect(() => { if (!dragging.current) anchor.position.set(x, h, z); }, [anchor, x, h, z]);

  // The stem (from the floor up to the centre) and the ring, in the anchor's frame — they move with the handle.
  const stem = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1, 0)]);
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#27b6c4', depthTest: false, transparent: true, toneMapped: false }));
  }, []);
  const ringLine = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) { const a = (i / 128) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); }
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#27b6c4', transparent: true, opacity: 0.8, toneMapped: false }));
  }, []);
  useEffect(() => () => {
    stem.geometry.dispose(); (stem.material as THREE.Material).dispose();
    ringLine.geometry.dispose(); (ringLine.material as THREE.Material).dispose();
  }, [stem, ringLine]);
  // Stem length = the height; the ring lies on the floor (1 cm up, over the stage floor) at the lighting distance.
  stem.scale.set(1, h, 1);
  ringLine.scale.set(ring, 1, ring);
  ringLine.position.set(0, -h + 0.01, 0);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const write = () => {
      const p = anchor.position;
      const e = envRef.current;
      const s = e.groundSize ?? ENV_MAP_DEFAULTS.groundSize;
      const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
      onSceneConfig({ environmentMap: { ...e,
        groundX: Math.round(clamp(p.x, -s, s) * 100) / 100,
        groundZ: Math.round(clamp(p.z, -s, s) * 100) / 100,
        groundHeight: Math.round(clamp(p.y, 0.05, s * 0.9) * 100) / 100 } });
    };
    const onDown = () => { dragging.current = true; moved.current = false; };
    const onChange = () => {
      if (!dragging.current) return;
      if (anchor.position.y < 0.05) anchor.position.y = 0.05;   // the centre never goes under the floor
      if (!moved.current) { moved.current = true; onRecordHistory(); }
      const now = performance.now();
      if (now - last.current >= THROTTLE_MS) { last.current = now; write(); }
    };
    const onUp = () => {
      const was = moved.current;
      dragging.current = false;
      moved.current = false;
      if (was) write();
    };
    c.addEventListener('mouseDown', onDown);
    c.addEventListener('objectChange', onChange);
    c.addEventListener('mouseUp', onUp);
    return () => {
      c.removeEventListener('mouseDown', onDown);
      c.removeEventListener('objectChange', onChange);
      c.removeEventListener('mouseUp', onUp);
    };
  }, [anchor, onSceneConfig, onRecordHistory]);

  return (
    <>
      <primitive object={anchor}>
        <mesh renderOrder={999}>
          <sphereGeometry args={[0.08, 16, 12]} />
          <meshBasicMaterial color="#27b6c4" depthTest={false} transparent toneMapped={false} />
        </mesh>
        <primitive object={stem} />
        <primitive object={ringLine} />
      </primitive>
      <TransformControls ref={controls as never} object={anchor} mode="translate" size={0.8} />
    </>
  );
};
