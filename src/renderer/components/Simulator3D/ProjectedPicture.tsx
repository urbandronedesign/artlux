import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec, ProjectorOutput } from '../../../../shared/protocol';
import { opticalCentre, projectorK, rotationOf } from '../../../../shared/projectorOptics';
import { registeredCasters } from './projectorDepth';
import { isWebGPURenderer } from './renderer3d';
import { useSurfaceTexture } from './useSurfaceTexture';
import { blankMap } from './blankMap';

// WHAT A PLACED PROJECTOR THROWS, lying on whatever the light meets: the live picture of its output, with its soft edge.
//
// A sheet of points is shot from the optical centre onto the venue and the picture is stretched over them. It is light,
// so it is ADDED to what is there: two projectors brighten their overlap, and two right soft edges make one even picture
// (which is exactly what one wants to see before a job). Real brightness in lux is not simulated.

const CELLS = 32;
// The shooting is spread over frames: a venue of a million triangles costs milliseconds a ray, and a drag must not stall.
const BUDGET_MS = 5;
const LOOK_EVERY = 30;   // frames between two looks at whether the venue moved

/** The venue meshes a projector can light: the depth pass's casters, hidden and virtual ones left out. */
export function venueObjects(scene: THREE.Object3D): THREE.Object3D[] {
  return registeredCasters().map((c) => c.object).filter((x) => {
    if (x.userData.vpWorld) return false;
    for (let n: THREE.Object3D | null = x; n; n = n.parent) { if (!n.visible) return false; if (n === scene) return true; }
    return false;
  });
}

function signature(objs: THREE.Object3D[]): string {
  let s = '';
  for (const o of objs) {
    s += `${o.uuid}:`;
    for (const e of o.matrixWorld.elements) s += `${Math.round(e * 1e4)},`;
    o.traverse((c) => { const g = (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry; if (g) s += `${g.id}${c.visible ? '' : 'h'};`; });
  }
  return s;
}

// The light share is a straight ramp, and a triangle draws a straight ramp exactly IF a grid line stands at each end of it.
function gridLines(a: number, b: number): number[] {
  const s = new Set<number>([a, 1 - b]);
  for (let i = 0; i <= CELLS; i++) s.add(i / CELLS);
  return [...s].filter((v) => v >= 0 && v <= 1).sort((x, y) => x - y);
}
const feather = (d: number, w: number) => (w <= 0 ? 1 : Math.min(1, Math.max(0, d / w)));

interface Hit { p: THREE.Vector3; n: THREE.Vector3; d: number }

interface Props { p: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec; output: ProjectorOutput }

export const ProjectedPicture: React.FC<Props> = ({ p, model, lens, output }) => {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const geo = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const mesh = useRef<THREE.Mesh>(null), mat = useRef<THREE.MeshBasicMaterial>(null);

  const edge = output.softEdge;
  const el = edge?.left ?? 0, er = edge?.right ?? 0, et = edge?.top ?? 0, eb = edge?.bottom ?? 0;
  const plan = useMemo(() => {
    const us = gridLines(el, er), vs = gridLines(et, eb);
    const K = projectorK(model, lens, p, model.chip), m = rotationOf(p.rotation), C = opticalCentre(lens, p);
    const dirs: THREE.Vector3[] = [], uv: number[] = [], col: number[] = [];
    // WebGPU adds in linear light. WebGL adds the encoded values, where the same share has to be encoded too.
    const g = isWebGPURenderer(gl) ? 1 : 2.2;
    for (const v of vs) for (const u of us) {
      const x = (u * model.chip[0] - K[2]) / K[0], y = -(v * model.chip[1] - K[5]) / K[4];
      dirs.push(new THREE.Vector3(m[0] * x + m[1] * y - m[2], m[3] * x + m[4] * y - m[5], m[6] * x + m[7] * y - m[8]).normalize());
      uv.push(u, 1 - v);
      const w = (feather(u, el) * feather(1 - u, er) * feather(v, et) * feather(1 - v, eb)) ** g;
      col.push(w, w, w);
    }
    return { us, vs, dirs, uv, col, from: new THREE.Vector3(...C), cell: Math.max(model.chip[0] / K[0], model.chip[1] / K[4]) / CELLS };
  }, [model, lens, p, el, er, et, eb, gl]);

  const job = useRef<{ plan: typeof plan; sig: string; objs: THREE.Object3D[]; hits: (Hit | null)[]; done: boolean } | null>(null);
  const frame = useRef(0);
  const ray = useMemo(() => new THREE.Raycaster(), []);

  useFrame(() => {
    let j = job.current;
    if (!j || j.plan !== plan || frame.current++ % LOOK_EVERY === 0) {
      const objs = venueObjects(scene), sig = signature(objs);
      if (!j || j.plan !== plan || j.sig !== sig) j = job.current = { plan, sig, objs, hits: [], done: false };
    }
    if (j.done) return;
    const t0 = performance.now();
    while (j.hits.length < plan.dirs.length) {
      const d = plan.dirs[j.hits.length];
      ray.set(plan.from, d);
      const h = ray.intersectObjects(j.objs, true).find((x) => x.face);
      // A centimetre towards the lens, so the light never fights with the wall it lies on.
      j.hits.push(h ? { p: h.point.clone().addScaledVector(d, -0.01), n: h.face!.normal.clone().transformDirection(h.object.matrixWorld), d: h.distance } : null);
      if (performance.now() - t0 > BUDGET_MS) break;
    }
    if (j.hits.length < plan.dirs.length) return;
    j.done = true;
    const H = j.hits, w = plan.us.length, index: number[] = [];
    // Two neighbours lie on one surface when the step between them stays in the plane of one of them. Otherwise the
    // light went past an edge, and a triangle there would hang a curtain of picture in the air.
    const joined = (a: Hit, b: Hit) => {
      const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z;
      return Math.min(Math.abs(dx * a.n.x + dy * a.n.y + dz * a.n.z), Math.abs(dx * b.n.x + dy * b.n.y + dz * b.n.z)) < 1.5 * plan.cell * Math.min(a.d, b.d);
    };
    const tri = (a: number, b: number, c: number) => { const A = H[a], B = H[b], D = H[c]; if (A && B && D && joined(A, B) && joined(B, D) && joined(D, A)) index.push(a, b, c); };
    for (let r = 0; r + 1 < plan.vs.length; r++) for (let c = 0; c + 1 < w; c++) { const i = r * w + c; tri(i, i + w, i + 1); tri(i + 1, i + w, i + w + 1); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(H.flatMap((h) => (h ? [h.p.x, h.p.y, h.p.z] : [0, 0, 0])), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(plan.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(plan.col, 3));
    geo.setIndex(index);
    if (mesh.current) mesh.current.visible = index.length > 0;
  });

  useSurfaceTexture(output.surfaceId, (tex) => {
    const m = mat.current;
    if (!m) return;
    m.map = tex ?? blankMap();                       // never null: blankMap.ts
    m.color.set(tex ? '#ffffff' : '#000000');        // no picture is no light
    m.needsUpdate = true;
  });

  return (
    <mesh ref={mesh} geometry={geo} visible={false} frustumCulled={false} renderOrder={2} raycast={() => null}>
      <meshBasicMaterial ref={mat} map={blankMap()} color="#000000" vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
};
