// G1-3b (plans/engine-g-gaussian-splats.md) — the points a scan tool has picked, as dots in the editor's 3D view
// (services/pointPick.ts pickMarks): accent, drawn over everything (no depth test) and a fixed screen-ish size, so a
// click that landed on a stray splat in front of the floor shows where it really went.
import React, { useMemo, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { pointPick, pickMarks } from '../../services/pointPick';

export const PickMarks: React.FC = () => {
  const list = useSyncExternalStore(pointPick.subscribe, pickMarks.get);
  const geo = useMemo(() => new THREE.SphereGeometry(0.04, 12, 8), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f5a524', depthTest: false, transparent: true, opacity: 0.95 }), []);
  return (
    <>
      {list.map((p, i) => (
        <mesh key={i} geometry={geo} material={mat} position={p} renderOrder={1000} raycast={() => {}} />
      ))}
    </>
  );
};
