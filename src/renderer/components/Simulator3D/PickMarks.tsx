// G1-3b (plans/engine-g-gaussian-splats.md) — the points a scan tool has picked, as MARKS in the 3D view
// (services/pointPick.ts pickMarks): a small three-axis cross in the accent, drawn over everything. LINES, not dots, and
// tagged `engineLine`, so the engine's 3D window draws the very same marks (engineView.tsx sends every engineLine
// segment) — the owner asked for one-to-one parity between the detached view and this one (2026-12-02): a pick made in
// either window shows in both.
import React, { useMemo, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { pointPick, pickMarks } from '../../services/pointPick';

const ARM = 0.06;   // metres either side of the point

export const PickMarks: React.FC = () => {
  const list = useSyncExternalStore(pointPick.subscribe, pickMarks.get);
  const obj = useMemo(() => {
    if (!list.length) return null;
    const pos: number[] = [];
    for (const [x, y, z] of list) pos.push(x - ARM, y, z, x + ARM, y, z, x, y - ARM, z, x, y + ARM, z, x, y, z - ARM, x, y, z + ARM);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const seg = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#f5a524', depthTest: false, transparent: true }));
    seg.renderOrder = 1000;
    seg.raycast = () => {};
    seg.userData.engineLine = true;
    return seg;
  }, [list]);
  React.useEffect(() => () => { if (obj) { obj.geometry.dispose(); (obj.material as THREE.Material).dispose(); } }, [obj]);
  return obj ? <primitive object={obj} /> : null;
};
