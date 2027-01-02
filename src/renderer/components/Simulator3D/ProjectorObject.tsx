import React, { useEffect, useMemo, useRef } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlacedProjector, ProjectorRig, RigPerson } from '../../../../shared/protocol';
import { asFitted, projectorK, resolveProjector, throwLine } from '@artlux/projection';
import { useDocSlice } from '../../state/docStore';
import { ProjectedLight, venueObjects, type LitProjector } from './ProjectedPicture';
import { registerDepthCaster, registeredCasters, unregisterDepthCaster } from './projectorDepth';
import { useLightView } from '../../services/lightView';
import { setVenueHit } from '../../services/venueRay';
import { useWaiting } from '../../assistant/proposalStore';
import { modelScaleXYZ } from '../../../../shared/protocol';

const DEG = Math.PI / 180;
// PLANNED is violet: green / teal / grey already mean a SOLVED projector (ProjectorFrustum), and the native view
// copies lines without dashes, so the colour alone has to say which one is a plan.
const PLANNED = '#8f6bd8', PLANNED_SELECTED = '#c9b2ff';

interface ItemProps {
  p: PlacedProjector;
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
const Body = React.memo(({ id, w, h, d, cx, cy, lensR, out, color, selected, noPick }: { id: string; w: number; h: number; d: number; cx: number; cy: number; lensR: number; out: number; color: string; selected: boolean; noPick: boolean }) => {
  const edges = useMemo(() => { const b = new THREE.BoxGeometry(w, h, d), e = new THREE.EdgesGeometry(b); b.dispose(); return e; }, [w, h, d]);
  useEffect(() => () => edges.dispose(), [edges]);
  // The box alone stands in other projectors' light: the details would cost a draw each in every shadow map and change no shadow.
  const box = useRef<THREE.Mesh>(null);
  useEffect(() => { if (box.current) registerDepthCaster(id, box.current, true); return () => unregisterDepthCaster(id); }, [id]);
  const slats = [-2, -1, 0, 1, 2], foot = Math.min(w, d) * 0.07;
  return (
    <group position={[cx, cy, d / 2]}>
      <mesh ref={box} {...(noPick ? { raycast: NO_RAY } : {})}>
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
const ProjectorObject: React.FC<ItemProps> = ({ p, rig, selected, mode, space, picking, onSelect, onCommit, onRecordHistory }) => {
  const group = useMemo(() => new THREE.Group(), []);
  const controls = useRef<any>(null);
  const { night } = useLightView();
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
          <Body id={p.id} w={w} h={h} d={d} cx={cx} cy={cy} lensR={lensR} out={r.lens.out ?? 0.05} color={color} selected={selected} noPick={!!noPick} />
        </group>
        {cone && (
          // engineLine: the engine's 3D window draws the light too (engineView.tsx).
          // A rig of many: the outlines of all beams hide the picture that they are about, so only the selected one shows its own.
          // The same at night, where the picture is all there is to see.
          (selected || (!night && rig.projectors.length <= 4)) && <lineSegments geometry={cone} raycast={() => null} userData={{ engineLine: true }}>
            <lineBasicMaterial color={color} toneMapped={false} />
          </lineSegments>
        )}
      </primitive>
      {gizmo && <TransformControls ref={controls} object={group} mode={mode as 'translate' | 'rotate'} space={space} size={0.8} />}
    </>
  );
};

/** Answers services/venueRay from the meshes a projector can light: the depth pass's casters, hidden ones left out. */
const VenueRay: React.FC = () => {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const ray = new THREE.Raycaster();
    setVenueHit((o, d) => {
      const shown = venueObjects(scene);
      shown.forEach((x) => x.updateWorldMatrix(true, true));
      ray.set(new THREE.Vector3(...o), new THREE.Vector3(...d));
      const hit = ray.intersectObjects(shown, true)[0]; if (!hit) return null;
      const of = registeredCasters().find((c) => { for (let n: THREE.Object3D | null = hit.object; n; n = n.parent) if (n === c.object) return true; return false; });
      return { distance: hit.distance, id: of?.id ?? '' };
    });
    return () => setVenueHit(null);
  }, [scene]);
  return null;
};

// Someone in the room, to see where they would stand in the light and what their shadow hides. One shape, so one draw in
// each shadow map: legs, trunk, arms and head, 1.8 m tall and scaled from there.
let figure: THREE.BufferGeometry | null = null;
const figureGeometry = (): THREE.BufferGeometry => {
  if (figure) return figure;
  const limb = (r: number, len: number, x: number, y: number) => new THREE.CapsuleGeometry(r, len, 6, 14).translate(x, y, 0);
  const parts = [limb(0.075, 0.72, -0.1, 0.435), limb(0.075, 0.72, 0.1, 0.435), limb(0.16, 0.36, 0, 1.13), limb(0.05, 0.52, -0.25, 1.1), limb(0.05, 0.52, 0.25, 1.1), new THREE.SphereGeometry(0.115, 20, 14).translate(0, 1.685, 0)];
  figure = mergeGeometries(parts) ?? parts[2];
  return figure;
};

const PersonObject: React.FC<{ q: RigPerson; selected: boolean } & Pick<ItemProps, 'mode' | 'space' | 'picking' | 'onSelect' | 'onCommit' | 'onRecordHistory'>> = ({ q, selected, mode, space, picking, onSelect, onCommit, onRecordHistory }) => {
  const group = useMemo(() => new THREE.Group(), []), body = useRef<THREE.Mesh>(null), controls = useRef<any>(null);
  useEffect(() => { group.position.set(q.position.x, q.position.y, q.position.z); }, [group, q.position]);
  useEffect(() => { if (body.current) registerDepthCaster(q.id, body.current, true); return () => unregisterDepthCaster(q.id); }, [q.id]);
  const moved = useRef(false), gizmo = selected && !picking && !!onCommit && mode === 'translate';
  useEffect(() => {
    const c = controls.current;
    if (!c || !gizmo) return;
    const down = () => { moved.current = false; };
    const change = () => { if (!moved.current) { moved.current = true; onRecordHistory(); } };
    const up = () => { const at = group.position; if (moved.current) onCommit?.(q.id, { position: { x: at.x, y: at.y, z: at.z } }); };
    c.addEventListener('mouseDown', down); c.addEventListener('objectChange', change); c.addEventListener('mouseUp', up);
    return () => { c.removeEventListener('mouseDown', down); c.removeEventListener('objectChange', change); c.removeEventListener('mouseUp', up); };
  }, [gizmo, group, q.id, onCommit, onRecordHistory]);
  return (
    <>
      <primitive object={group}>
        <mesh ref={body} geometry={figureGeometry()} scale={q.height / 1.8} userData={{ projectorId: q.id }} {...(picking || !onSelect ? { raycast: NO_RAY } : {})}
          onClick={(e: ThreeEvent<MouseEvent>) => { if (picking || !onSelect || e.delta > 2) return; e.stopPropagation(); onSelect(q.id); }}>
          <meshStandardMaterial color="#5a5a62" roughness={0.9} emissive={PLANNED} emissiveIntensity={selected ? 0.25 : 0} />
        </mesh>
      </primitive>
      {gizmo && <TransformControls ref={controls} object={group} mode="translate" space={space} size={0.8} />}
    </>
  );
};

// What an assistant proposes, drawn before anything is accepted: bodies, light and screens as orange lines, nothing to click.
const PROPOSED = '#f0a040';
const Lines: React.FC<{ at: { x: number; y: number; z: number }; turn: { x: number; y: number; z: number }; points: number[] }> = ({ at, turn, points }) => {
  const g = useMemo(() => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); return b; }, [points]);
  useEffect(() => () => g.dispose(), [g]);
  return (
    <lineSegments geometry={g} raycast={NO_RAY} position={[at.x, at.y, at.z]} rotation={[turn.x * DEG, turn.y * DEG, turn.z * DEG]} userData={{ engineLine: true }}>
      <lineBasicMaterial color={PROPOSED} toneMapped={false} />
    </lineSegments>
  );
};
const boxLines = (w: number, h: number, d: number, c: number[]): number[] => {
  const k = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (i: number, z: number) => [c[0] + (k[i % 4][0] * w) / 2, c[1] + (k[i % 4][1] * h) / 2, c[2] + (z * d) / 2];
  return [0, 1, 2, 3].flatMap((i) => [...at(i, -1), ...at(i + 1, -1), ...at(i, 1), ...at(i + 1, 1), ...at(i, -1), ...at(i, 1)]);
};
const Proposed: React.FC<{ rig: ProjectorRig }> = ({ rig }) => {
  const w = useWaiting();
  const drawn = useMemo(() => {
    if (!w) return [];
    const old = new Map(rig.projectors.map((p) => [p.id, JSON.stringify(p)]));
    const machines = w.rig.projectors.filter((p) => old.get(p.id) !== JSON.stringify(p)), many = machines.length > 4;
    return [
      ...machines.flatMap((p) => {
        const r = resolveProjector(w.rig.models, p); if (!r) return [];
        const K = projectorK(r.model, r.lens, p, r.model.chip), { b } = throwLine(r.lens, p.zoom), depth = Math.max(0.01, p.throwDist - b), s = p.mount === 'ceiling' ? -1 : 1;
        const c = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => [((u * r.model.chip[0] - K[2]) / K[0]) * depth, -((v * r.model.chip[1] - K[5]) / K[4]) * depth, -b - depth]);
        const [bw, bh, bd] = r.model.size ?? [0.5, 0.2, 0.5], [lx, ly] = r.model.lensAt ?? [0, bh / 2];
        return [{ id: p.id, at: p.position, turn: p.rotation, points: [...boxLines(bw, bh, bd, [-lx * s, (bh / 2 - ly) * s, bd / 2]), ...(many ? [] : c.flatMap((x) => [0, 0, -b, ...x])), ...c.flatMap((x, i) => [...x, ...c[(i + 1) % 4]])] }];
      }),
      ...w.models.filter((m) => m.kind === 'plane').map((m) => { const [sx, sy] = modelScaleXYZ(m); return { id: m.id, at: m.position, turn: m.rotation, points: boxLines((16 / 9) * sx, sy, 0.01, [0, 0, 0]) }; }),
    ];
  }, [w, rig]);
  return <>{drawn.map((d) => <Lines key={`${w?.n}${d.id}`} at={d.at} turn={d.turn} points={d.points} />)}</>;
};

export const PlacedProjectors: React.FC<Omit<ItemProps, 'p' | 'selected'> & { selectedId: string | null }> = ({ selectedId, ...rest }) => {
  const outputs = useDocSlice('projectorOutputs'), scene3D = useDocSlice('scene3D'), surfaces = useDocSlice('surfaces');
  const wearable = useMemo(() => new Set([...(scene3D.models ?? []).map((m) => m.id), ...surfaces.map((s) => s.id)]), [scene3D.models, surfaces]);
  const planes = useMemo(() => new Set((scene3D.models ?? []).filter((m) => m.kind === 'plane').map((m) => m.id)), [scene3D.models]);
  const { projectors, models, people = [] } = rest.rig;
  // A calibrated output draws the venue itself, so its flat picture stays away; its light still counts in lux.
  const list = useMemo(() => projectors.filter((p) => p.visible).flatMap((p): LitProjector[] => {
    const r = resolveProjector(models, p);
    // The model or the picture is gone from the project: the flat picture is back.
    if (p.wrap && !(wearable.has(p.wrap.modelId) && wearable.has(p.wrap.surfaceId))) p = { ...p, wrap: undefined };
    return r ? [{ p, ...r, fitted: p.wrap && (resolveProjector(models, asFitted(p)) ?? r), calibrated: outputs.some((o) => o.surfaceId === p.outputId && o.useCalibration && o.calibration?.poseRms != null), output: outputs.find((o) => o.surfaceId === p.outputId && !(o.useCalibration && o.calibration?.poseRms != null)) }] : [];
  }), [projectors, models, outputs, wearable]);
  return (
    <>
      <VenueRay />
      <Proposed rig={rest.rig} />
      {rest.rig.projectors.map((p) => <ProjectorObject key={p.id} p={p} selected={p.id === selectedId} {...rest} />)}
      {people.map((q) => <PersonObject key={q.id} q={q} selected={q.id === selectedId} {...rest} />)}
      {!rest.picking && list.length > 0 && <ProjectedLight list={list} planes={planes} />}
    </>
  );
};
