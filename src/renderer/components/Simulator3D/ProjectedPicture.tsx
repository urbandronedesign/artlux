import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec, ProjectorOutput } from '../../../../shared/protocol';
import { projectorK, throwLine, asFitted, beamMatrix, beamOf, focusOf, opening, stacks } from '@artlux/projection';
import { PROXY_FLAG, extraCasters, registeredCasters, setDepthRequest } from './projectorDepth';
import { isWebGPURenderer } from './renderer3d';
import { useSurfaceTexture } from './useSurfaceTexture';
import { MAX_MAPS_PER_MESH, SHADOW_SIZE, makeLuxMaterial, makePictureMaterial, type BeamLight, type LuxMaterial, type PictureMaterial } from './beamMaterial';
import { bakeWraps, wrapShare, MAX_WRAPS, type WrapJob, type WrapMap } from './wrapBake';
import { scaleTop, setLightView, setProbe, useLightView, type Probe } from '../../services/lightView';

// WHAT PLACED PROJECTORS THROW on whatever their light meets: the live picture of each one's output, or (light view) the lux
// of all of them together.
//
// Each venue mesh is drawn once more per projector that can reach it, same shape, with a material that works the light out
// for every pixel (beamMaterial.ts). It is light, so pictures are ADDED to what is there: two projectors brighten their
// overlap, and two right soft edges make one even picture, which is what one wants to see before a job. How bright they are
// beside each other is true: the brightest one's white is white, the others are as much darker as their lux.

const LOOK_EVERY = 10;    // frames between two looks at which meshes there are
const PROBE_EVERY = 6;
const STILL_FOR = 2;       // looks without a change before the maps of the pictures on a model are made again: not while something is dragged

export interface LitProjector { p: PlacedProjector; model: ProjectorModelSpec; lens: ProjectorLensSpec; output?: ProjectorOutput; /** The machine as it was when its picture was fitted on a model. */ fitted?: { model: ProjectorModelSpec; lens: ProjectorLensSpec }; /** Its output draws the venue already. */ calibrated?: boolean }

const shown = (x: THREE.Object3D, scene: THREE.Object3D): boolean => {
  for (let n: THREE.Object3D | null = x; n; n = n.parent) { if (!n.visible) return false; if (n === scene) return true; }
  return false;
};
/** The venue meshes a projector can light: the depth pass's casters, hidden and virtual ones left out. */
export const venueObjects = (scene: THREE.Object3D): THREE.Object3D[] =>
  registeredCasters().map((c) => c.object).filter((x) => !x.userData.vpWorld && shown(x, scene));
/** People and machines standing in the light. */
const standing = (scene: THREE.Object3D) => extraCasters().filter((c) => shown(c.object, scene));

/** Lux in the middle of its own screen, head on. */
const middleLux = (q: LitProjector): number => {
  const { b } = throwLine(q.lens, q.p.zoom), d = q.p.throwDist - b;
  return d > 0.01 ? beamOf(q.model, q.lens, q.p).perMetre / (d * d) : 0;
};

/** `pictures`: by the side they are drawn on, made when the first mesh needs one. Null while nothing is to be drawn. */
interface Live extends BeamLight { id: string; frustum: THREE.Frustum; tex: THREE.Texture | null; pictures: Map<THREE.Side, PictureMaterial> | null; sharp: boolean; wrapped: boolean }

/** One projector's numbers, kept in `lives` for the frame loop; asks for its depth map and borrows its output's picture. */
const Feed: React.FC<{ q: LitProjector; lux: boolean; brightest: number; lives: Map<string, Live>; gpu: boolean }> = ({ q, lux, brightest, lives, gpu }) => {
  const { p, model, lens, output } = q, wrapped = !!p.wrap, e = wrapped ? undefined : output?.softEdge;
  const live = useMemo<Live>(() => ({
    id: p.id, matrix: new THREE.Matrix4(), eye: new THREE.Vector3(), perMetre: 0, edge: new THREE.Vector4(), texel: 0, blur: new THREE.Vector2(), aspect: 1,
    depth: null, frustum: new THREE.Frustum(), tex: null, pictures: null, sharp: true, wrapped: false,
  }), [p.id]);
  const matrix = useMemo(() => beamMatrix(model, lens, p, gpu), [model, lens, p, gpu]);
  const known = focusOf(model, lens, p) != null;

  // In render, not in an effect: a frame must never see half of a change, and nothing outside this object is touched.
  const beam = beamOf(model, lens, p), K = projectorK(model, lens, p, model.chip), { b } = throwLine(lens, p.zoom), mid = middleLux(q);
  live.matrix.fromArray(matrix); live.eye.set(...beam.from);
  live.frustum.setFromProjectionMatrix(live.matrix);
  // Without lumens on its sheet a projector cannot be compared: in the picture it counts as the brightest, in lux not at all.
  live.perMetre = lux ? beam.perMetre : (mid > 0 && brightest > 0 ? beam.perMetre / brightest : (p.throwDist - b) ** 2);
  live.edge.set(e?.left ?? 0, e?.right ?? 0, e?.top ?? 0, e?.bottom ?? 0);
  live.texel = Math.max(model.chip[0] / K[0], model.chip[1] / K[4]) / SHADOW_SIZE;
  live.aspect = model.chip[0] / model.chip[1];
  live.blur.set(known ? ((opening(model, lens, p.zoom) ?? 0) / 2) * (K[0] / model.chip[0]) : 0, (p.focus ?? p.throwDist) - b);

  useEffect(() => { lives.set(p.id, live); return () => { lives.delete(p.id); }; }, [lives, p.id, live]);
  useEffect(() => {
    const id = `placed:${p.id}`;
    setDepthRequest(id, { viewProj: matrix, extras: true, accept: (t) => { live.depth = t; } });
    return () => setDepthRequest(id, null);
  }, [p.id, matrix, live]);
  useEffect(() => {
    if (lux) return;
    const made = new Map<THREE.Side, PictureMaterial>();
    live.pictures = made; live.sharp = !known;
    return () => { live.pictures = null; made.forEach((m) => m.material.dispose()); };
  }, [live, lux, gpu, known, wrapped]);
  live.wrapped = wrapped;
  useSurfaceTexture(lux ? null : p.wrap ? p.wrap.surfaceId : output?.surfaceId, (t) => { live.tex = t; });
  return null;
};

interface Copy { mesh: THREE.Mesh; src: THREE.Mesh }

/** `planes`: the flat screens, whose uv counts from the bottom already. */
export const ProjectedLight: React.FC<{ list: LitProjector[]; planes: ReadonlySet<string> }> = ({ list, planes }) => {
  const scene = useThree((s) => s.scene), gl = useThree((s) => s.gl), gpu = isWebGPURenderer(gl);
  const { on: lux, max } = useLightView();
  const lives = useMemo(() => new Map<string, Live>(), []);
  const root = useMemo(() => { const g = new THREE.Group(); g.userData.projectedLight = true; return g; }, []);
  const shining = useMemo(() => (lux ? list : list.filter((q) => q.output || (q.p.wrap && !q.calibrated))), [list, lux]);
  const brightest = useMemo(() => Math.max(0, ...shining.map(middleLux)), [shining]);
  useEffect(() => {
    setLightView({ max: scaleTop(Math.max(0, ...list.map(middleLux)) * 1.25), unknown: list.filter((q) => !q.model.lumens).map((q) => q.p.name) });
  }, [list]);

  // ── pictures that follow a model ── made from where each was fitted, and again when the venue changes.
  const jobs = useMemo<WrapJob[]>(() => {
    const on = list.filter((q) => q.p.wrap).map((q) => ({ ...q, ...q.fitted, p: asFitted(q.p) })).slice(0, MAX_WRAPS), stack = stacks(on);
    return on.map((q, i) => ({ id: q.p.id, viewProj: beamMatrix(q.model, q.lens, q.p, false), modelId: q.p.wrap!.modelId, aspect: q.model.chip[0] / q.model.chip[1], stack: stack[i] }));
  }, [list]);
  const wraps = useRef({ maps: new Map<string, WrapMap>(), made: '', seen: '', still: 0 });
  const dropWraps = () => { wraps.current.maps.forEach((m) => m.texture.dispose()); wraps.current.maps.clear(); };
  useEffect(() => dropWraps, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const lookAtWraps = () => {
    const w = wraps.current;
    if (!jobs.length) { if (w.maps.size) { dropWraps(); w.made = ''; } return; }
    const venue = registeredCasters().filter((c) => !c.object.userData.vpWorld && shown(c.object, scene)), mark = [JSON.stringify(jobs)];
    for (const v of venue) { v.object.updateWorldMatrix(true, false); let n = 0, points = 0; v.object.traverseVisible((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData[PROXY_FLAG]) { n++; points += m.geometry.attributes.position?.count ?? 0; } }); mark.push(v.id, `${n}/${points}`, v.object.matrixWorld.elements.map((x) => x.toFixed(4)).join()); }
    const now = mark.join('|');
    if (now !== w.seen) { w.seen = now; w.still = 0; return; }
    if (now === w.made || ++w.still < STILL_FOR) return;
    w.made = now;
    const maps = bakeWraps(jobs, venue, (id, g) => !planes.has(id) && !g.userData.vUp);
    dropWraps(); w.maps = maps ?? new Map();
  };

  const copies = useRef(new Map<string, Copy>()), lux$ = useRef(new Map<string, LuxMaterial>()), meshes = useRef<Array<{ mesh: THREE.Mesh; owner: string }>>([]), frame = useRef(0);
  const box = useMemo(() => new THREE.Box3(), []);
  const clear = () => {
    copies.current.forEach((c) => c.mesh.removeFromParent()); copies.current.clear();
    lux$.current.forEach((m) => m.material.dispose()); lux$.current.clear();
  };
  useEffect(() => clear, [lux, gpu]);   // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    if (!lives.size && !lux) { if (copies.current.size) clear(); return; }
    if (frame.current++ % LOOK_EVERY === 0) {
      lookAtWraps();
      meshes.current = [];
      const take = (root2: THREE.Object3D, owner: string) => root2.traverseVisible((o) => {
        const m = o as THREE.Mesh;
        // A skinned or instanced shape cannot be drawn again from its geometry alone.
        if (!m.isMesh || m.userData[PROXY_FLAG] || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
        meshes.current.push({ mesh: m, owner });
      });
      for (const o of venueObjects(scene)) take(o, '');
      for (const c of standing(scene)) take(c.object, c.id);
    }
    const keep = new Set<string>();
    const place = (key: string, src: THREE.Mesh, material: THREE.Material, order: number) => {
      let c = copies.current.get(key);
      if (!c || c.src !== src) {
        c?.mesh.removeFromParent();
        const mesh = new THREE.Mesh(src.geometry, material);
        // Its place is copied, not computed: it hangs on no one, so the depth pass, the picker and the exporter never meet it.
        mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = false; mesh.raycast = () => {};
        root.add(mesh);
        c = { mesh, src };
        copies.current.set(key, c);
      }
      if (c.mesh.geometry !== src.geometry) c.mesh.geometry = src.geometry;
      if (c.mesh.material !== material) c.mesh.material = material;
      c.mesh.matrixWorld.copy(src.matrixWorld); c.mesh.renderOrder = order;
      keep.add(key);
    };
    for (const l of lives.values()) l.wrap = l.wrapped ? wraps.current.maps.get(l.id)?.texture ?? null : null;
    for (const l of lives.values()) l.pictures?.forEach((m) => m.set(l, l.tex));
    const used = new Set<string>();
    let capped = false;
    for (const { mesh, owner } of meshes.current) {
      if (!shown(mesh, scene)) continue;
      mesh.updateWorldMatrix(true, false);
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
      // A flat wall has a box of no thickness; a machine does not light its own body.
      const reach = [...lives.values()].filter((l) => owner !== l.id && l.frustum.intersectsBox(box));
      // Light shows where the surface shows: a wall that is not drawn from behind must not hide the room in black from there.
      const own = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material, side = own?.side ?? THREE.DoubleSide;
      if (!lux) {
        for (const l of reach) {
          if (!l.pictures || !l.tex) continue;
          let m = l.pictures.get(side);
          if (!m) { m = makePictureMaterial(gpu, l.sharp, l.wrapped); m.material.side = side; m.set(l, l.tex); l.pictures.set(side, m); }
          place(`${mesh.uuid}|${l.id}`, mesh, m.material, 2);
        }
        continue;
      }
      const maps = () => reach.reduce((n, l) => n + (l.wrapped ? 2 : 1), 0);
      if (maps() > MAX_MAPS_PER_MESH) { capped = true; reach.sort((a, b) => b.perMetre - a.perMetre); while (maps() > MAX_MAPS_PER_MESH) reach.pop(); }
      reach.sort((a, b) => (a.id < b.id ? -1 : 1));
      const key = `${side}|${reach.map((l) => l.id + (l.wrapped ? '*' : '')).join('|')}`;
      let m = lux$.current.get(key);
      if (!m) { m = makeLuxMaterial(gpu, reach.map((l) => l.wrapped)); m.material.side = side; lux$.current.set(key, m); }
      if (!used.has(key)) { m.set(reach, max); used.add(key); }
      place(mesh.uuid, mesh, m.material, 1);
    }
    if (lux) setLightView({ capped });
    for (const [key, c] of copies.current) if (!keep.has(key)) { c.mesh.removeFromParent(); copies.current.delete(key); }
    for (const [key, m] of lux$.current) if (!used.has(key)) { m.material.dispose(); lux$.current.delete(key); }
  });

  return (
    <>
      <primitive object={root} />
      {shining.map((q) => <Feed key={q.p.id} q={q} lux={lux} brightest={brightest} lives={lives} gpu={gpu} />)}
      {lux && <LightProbe list={list} wraps={wraps} />}
    </>
  );
};

/** The numbers under the pointer, by the same formula and with real shadow rays. */
const LightProbe: React.FC<{ list: LitProjector[]; wraps: React.RefObject<{ maps: Map<string, WrapMap> }> }> = ({ list, wraps }) => {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  const over = useRef(false), moved = useRef(true), frame = useRef(0);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const beams = useMemo(() => list.map((q) => ({ q, beam: beamOf(q.model, q.lens, q.p, q.p.wrap ? null : q.output?.softEdge), focus: focusOf(q.model, q.lens, q.p) })), [list]);
  useEffect(() => {
    const el = gl.domElement, move = () => { over.current = true; moved.current = true; }, out = () => { over.current = false; setProbe(null); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', out);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', out); setProbe(null); };
  }, [gl]);
  useEffect(() => { moved.current = true; }, [beams]);
  useFrame(({ camera, pointer }) => {
    if (!over.current || !moved.current || frame.current++ % PROBE_EVERY) return;
    moved.current = false;
    const venue = venueObjects(scene), extra = standing(scene), all = [...venue, ...extra.map((c) => c.object)];
    ray.near = 0; ray.far = Infinity; ray.setFromCamera(pointer, camera);
    const h = ray.intersectObjects(all, true).find((x) => x.face);
    if (!h) { setProbe(null); return; }
    const n = h.face!.normal.clone().transformDirection(h.object.matrixWorld), q: [number, number, number] = [h.point.x, h.point.y, h.point.z];
    const probe: Probe = { lux: 0, beams: [] };
    for (const { q: pr, beam, focus } of beams) {
      const at = beam.at(q, [n.x, n.y, n.z]);
      if (!at) continue;
      if (pr.p.wrap) { const m = wraps.current.maps.get(pr.p.id); at.lux *= m ? wrapShare(m, at.u, at.v) : 0; }
      const from = new THREE.Vector3(...beam.from);
      // Past its own front, and a centimetre short of the point.
      ray.near = Math.max(0, (pr.lens.out ?? 0.05) - throwLine(pr.lens, pr.p.zoom).b); ray.far = at.range - 0.01;
      ray.ray.set(from, h.point.clone().sub(from).normalize());
      const others = [...venue, ...extra.filter((c) => c.id !== pr.p.id).map((c) => c.object)];
      const shaded = ray.intersectObjects(others, true).length > 0;
      if (!shaded) probe.lux += at.lux;
      probe.beams.push({ name: pr.p.name, lux: shaded ? 0 : at.lux, shaded, pixel: at.pixel, blur: focus ? focus.blur(at.depth) : null });
    }
    setProbe(probe);
  });
  return null;
};
