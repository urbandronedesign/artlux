import React, { useEffect, useMemo, useRef } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import type { PlacedProjector, ProjectorOutput, ProjectorRig } from '../../../../shared/protocol';
import { projectorK, resolveProjector, throwLine } from '../../../../shared/projectorOptics';
import { useDocSlice } from '../../state/docStore';
import { ProjectedPicture, venueObjects } from './ProjectedPicture';
import { setVenueRay } from '../../services/venueRay';

const DEG = Math.PI / 180;
// PLANNED is violet: green / teal / grey already mean a SOLVED projector (ProjectorFrustum), and the native view
// copies lines without dashes, so the colour alone has to say which one is a plan.
const PLANNED = '#8f6bd8', PLANNED_SELECTED = '#c9b2ff';

interface ItemProps {
  p: PlacedProjector;
  /** What it plays, while that is a flat picture (a calibrated output draws the venue instead). */
  output?: ProjectorOutput;
  rig: ProjectorRig;
  selected: boolean;
  mode: string;
  space: 'world' | 'local';
  picking: boolean;
  onSelect?: (id: string) => void;
  onCommit?: (id: string, patch: Partial<PlacedProjector>) => void;
  onRecordHistory: () => void;
}

const NO_RAY = () => null;

// The machine, to the maker's measures: body, lens where the drawing puts it, as far out as it sticks. The details
// (feet, grilles, edges) are only there so that its front, its top and its size read at a glance; they are no maker's CAD.
const Body = React.memo(({ w, h, d, cx, cy, lensR, out, color, selected, noPick }: { w: number; h: number; d: number; cx: number; cy: number; lensR: number; out: number; color: string; selected: boolean; noPick: boolean }) => {
  const edges = useMemo(() => { const b = new THREE.BoxGeometry(w, h, d), e = new THREE.EdgesGeometry(b); b.dispose(); return e; }, [w, h, d]);
  useEffect(() => () => edges.dispose(), [edges]);
  const slats = [-2, -1, 0, 1, 2], foot = Math.min(w, d) * 0.07;
  return (
    <group position={[cx, cy, d / 2]}>
      <mesh {...(noPick ? { raycast: NO_RAY } : {})}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#34343a" roughness={0.75} metalness={0.1} emissive={color} emissiveIntensity={selected ? 0.1 : 0.03} />
      </mesh>
      <lineSegments geometry={edges} raycast={NO_RAY}><lineBasicMaterial color={selected ? color : '#6b6b76'} toneMapped={false} /></lineSegments>
      {/* Air grilles on both sides, towards the back. */}
      {[-1, 1].flatMap((side) => slats.map((k) => (
        <mesh key={`${side}${k}`} position={[side * (w / 2 + 0.001), k * h * 0.12, d * 0.18]} raycast={NO_RAY}>
          <boxGeometry args={[0.002, h * 0.05, d * 0.45]} /><meshBasicMaterial color="#141417" />
        </mesh>
      )))}
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => (
        <mesh key={`${x}${z}`} position={[x * w * 0.38, -h / 2 - 0.012, z * d * 0.38]} raycast={NO_RAY}>
          <cylinderGeometry args={[foot, foot, 0.024, 12]} /><meshBasicMaterial color="#141417" />
        </mesh>
      )))}
      {/* The lens: a barrel out of the front, and its glass. */}
      <group position={[-cx, -cy, -d / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh position={[0, -out / 2, 0]} raycast={NO_RAY}><cylinderGeometry args={[lensR, lensR, Math.max(0.01, out), 32]} /><meshStandardMaterial color="#1b1b1f" roughness={0.5} /></mesh>
        <mesh position={[0, -out - 0.001, 0]} raycast={NO_RAY}><cylinderGeometry args={[lensR * 0.78, lensR * 0.78, 0.004, 32]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      </group>
    </group>
  );
});

// A projector standing in the venue: its body, and the light it would throw as far as its screen. Everything is drawn
// in the body's own axes (origin = the front of the body, −Z forward), so a gizmo drag moves the light with it and
// nothing is recomputed per frame.
const ProjectorObject: React.FC<ItemProps> = ({ p, output, rig, selected, mode, space, picking, onSelect, onCommit, onRecordHistory }) => {
  const group = useMemo(() => new THREE.Group(), []);
  const controls = useRef<any>(null);
  const r = useMemo(() => resolveProjector(rig.models, p), [rig.models, p]);

  useEffect(() => {
    group.position.set(p.position.x, p.position.y, p.position.z);
    group.rotation.set(p.rotation.x * DEG, p.rotation.y * DEG, p.rotation.z * DEG);
  }, [group, p.position, p.rotation]);

  const cone = useMemo(() => {
    if (!r) return null;
    const K = projectorK(r.model, r.lens, p, r.model.chip), { b } = throwLine(r.lens, p.zoom);
    const depth = Math.max(0.01, p.throwDist - b), apex = [0, 0, -b];
    const at = (u: number, v: number) => [((u * r.model.chip[0] - K[2]) / K[0]) * depth, -((v * r.model.chip[1] - K[5]) / K[4]) * depth, -b - depth];
    const c = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...c.flatMap((x) => [...apex, ...x]), ...c.flatMap((x, i) => [...x, ...c[(i + 1) % 4]])], 3));
    return g;
  }, [r, p]);
  useEffect(() => () => cone?.dispose(), [cone]);

  // The gizmo: history on the first real movement, one commit on release (PlaneObject has the reasons).
  const moved = useRef(false);
  const gizmo = selected && !picking && !!onCommit && (mode === 'translate' || mode === 'rotate');
  useEffect(() => {
    const c = controls.current;
    if (!c || !gizmo) return;
    const down = () => { moved.current = false; };
    const change = () => { if (!moved.current) { moved.current = true; onRecordHistory(); } };
    const up = () => {
      if (!moved.current) return;
      const q = group.position, e = group.rotation;
      onCommit?.(p.id, { position: { x: q.x, y: q.y, z: q.z }, rotation: { x: e.x / DEG, y: e.y / DEG, z: e.z / DEG } });
    };
    c.addEventListener('mouseDown', down); c.addEventListener('objectChange', change); c.addEventListener('mouseUp', up);
    return () => { c.removeEventListener('mouseDown', down); c.removeEventListener('objectChange', change); c.removeEventListener('mouseUp', up); };
  }, [gizmo, group, p.id, onCommit, onRecordHistory]);

  if (!p.visible || !r) return null;
  const [w, h, d] = r.model.size ?? [0.5, 0.2, 0.5];
  // The body is built AROUND the lens, which is the origin: a lens off to one side puts the machine off to the other.
  const [lx, ly] = r.model.lensAt ?? [0, h / 2];
  const cx = -lx, cy = h / 2 - ly, lensR = Math.min(h * 0.32, 0.11);
  const color = selected ? PLANNED_SELECTED : PLANNED;
  // While a calibration point is being picked, the click belongs to the venue behind the machine.
  const noPick = picking || !onSelect ? () => null : undefined;
  return (
    <>
      <primitive object={group}>
        {/* `projectorId` lets "zoom to selected" find the machine without its light. */}
        <group userData={{ projectorId: p.id }} rotation={[0, 0, p.mount === 'ceiling' ? Math.PI : 0]}
          onClick={(e: ThreeEvent<MouseEvent>) => { if (picking || !onSelect || e.delta > 2) return; e.stopPropagation(); onSelect(p.id); }}>
          <Body w={w} h={h} d={d} cx={cx} cy={cy} lensR={lensR} out={r.lens.out ?? 0.05} color={color} selected={selected} noPick={!!noPick} />
        </group>
        {cone && (
          // engineLine: the engine's 3D window draws the light too (engineView.tsx).
          <lineSegments geometry={cone} raycast={() => null} userData={{ engineLine: true }}>
            <lineBasicMaterial color={color} toneMapped={false} />
          </lineSegments>
        )}
      </primitive>
      {output && !picking && <ProjectedPicture p={p} model={r.model} lens={r.lens} output={output} />}
      {gizmo && <TransformControls ref={controls} object={group} mode={mode as 'translate' | 'rotate'} space={space} size={0.8} />}
    </>
  );
};

/** Answers services/venueRay from the meshes a projector can light: the depth pass's casters, hidden ones left out. */
const VenueRay: React.FC = () => {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const ray = new THREE.Raycaster();
    setVenueRay((o, d) => {
      const shown = venueObjects(scene);
      shown.forEach((x) => x.updateWorldMatrix(true, true));
      ray.set(new THREE.Vector3(...o), new THREE.Vector3(...d));
      return ray.intersectObjects(shown, true)[0]?.distance ?? null;
    });
    return () => setVenueRay(null);
  }, [scene]);
  return null;
};

export const PlacedProjectors: React.FC<Omit<ItemProps, 'p' | 'output' | 'selected'> & { selectedId: string | null }> = ({ selectedId, ...rest }) => {
  const outputs = useDocSlice('projectorOutputs');
  const playing = (p: PlacedProjector) => outputs.find((o) => o.surfaceId === p.outputId && !(o.useCalibration && o.calibration?.poseRms != null));
  return (
    <>
      <VenueRay />
      {rest.rig.projectors.map((p) => <ProjectorObject key={p.id} p={p} output={playing(p)} selected={p.id === selectedId} {...rest} />)}
    </>
  );
};
