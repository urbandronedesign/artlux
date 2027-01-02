import React, { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { isWebGPURenderer } from '@/components/Simulator3D/renderer3d'; // host module — which renderer THIS window built
import { useGLTF } from '@react-three/drei';
import { EffectComposer } from '@react-three/postprocessing';
import { Effect } from 'postprocessing';
import * as THREE from 'three';
import type { Scene3D, SceneModel, ScreenBinding, ProjectorCalibration } from '../../../shared/protocol';
import { PROJECTOR_NEAR as NEAR, PROJECTOR_FAR as FAR, needsBlendPass, hasDistortion, distortionValues, blendValues, gridBytes, VENUE_LIGHTS, type BlendLook } from './renderLook';
import { modelScaleXYZ, isMeshModel } from '../../../shared/protocol';
import { cameraPose, glProjectionMatrix } from './cvCamera';
import { useLayerTexture } from '@/components/Simulator3D/useLayerTexture'; // host hook — transitional seam
import { blankMap } from '@/components/Simulator3D/blankMap'; // host helper — transitional seam
import { useStreamedSurfaceTexture } from './useStreamedSurfaceTexture';
import { makeProjectedMaterial, usesProjectedUv, usesProjectedOcclusion, DEFAULT_BIAS_M, type ProjectedMaterial, type ProjectedBasicMaterial } from '@/components/Simulator3D/projectedMapping'; // host module — the ONE projection definition
import { ProjectorDepthPass, registerDepthCaster, unregisterDepthCaster, setDepthRequest } from '@/components/Simulator3D/projectorDepth'; // host module — the ONE depth pass
import { recenterClone } from '@/components/Simulator3D/venuePlacement';   // host helper — same seam
import { findScreens, assignContentMaterials, newContentSwap, disposeContentSwap, type ContentSwap } from '@/components/Simulator3D/modelScreens'; // host module — the ONE screen rule
import { FrameRateCap } from '@/components/Simulator3D/FrameRateCap';      // host module — the ONE rate cap
import { SOFT_EDGE_GLSL } from '@/projector/blendGlsl';                     // the ONE soft-edge ramp

const DEG = Math.PI / 180;

/** How the venue is drawn from the projector: its materials, its crease edges, or every triangle. */
export type MeshLook = 'shaded' | 'edges' | 'wireframe';


// Hands this Canvas's DOM element to the projector window's base GL stage, so an operator can put a
// residual warp on the calibrated render — a solve is never perfect in a real venue, and the warp
// handles live in the host, not here. Lives INSIDE the Canvas on purpose: `useThree` sees the real
// element, and an effect gives a genuine unmount hook. An `onCreated` callback would say when the
// canvas appears and never when it goes away, leaving the host warping a dead element.
const PublishCanvas: React.FC<{ onCanvas: (c: HTMLCanvasElement | null) => void }> = ({ onCanvas }) => {
  const el = useThree((s) => s.gl.domElement) as HTMLCanvasElement;
  useEffect(() => { onCanvas(el); return () => onCanvas(null); }, [el, onCanvas]);
  return null;
};

// Renders the venue 3D scene from the matched virtual projector (true projection mapping). The camera
// is driven exactly from the calibration (position/orientation + an exact intrinsic projection matrix
// — see cvCamera), and a fullscreen post-pass applies the recovered lens distortion so the projected
// image matches the real optics. Mounted by ProjectorApp only for calibrated outputs in 'render' mode;
// otherwise the existing 2D-warp path is used. Models are placed identically to Simulator3D (recenter
// to bbox + transform) so world coords match the pose solve.

// How far two faces must diverge before their shared edge counts as a real edge of the object.
// 25° keeps a curved surface's tessellation quiet while every chamfer, panel seam and corner survives.
const CREASE_DEG = 25;

// THE CONTENT MATERIAL, shared by every kind of venue object.
//
// A screen and a GLB differ in exactly one thing — where the geometry comes from (generated vs loaded
// from `path`). Content binding, the authored/projected material pair, the ImageBitmap flip and the
// projector uniforms are identical, so they live here once rather than being written twice. The
// `kind` field stays in the project file as the geometry selector; only BEHAVIOUR is unified.
// ProjectedBasicMaterial, not MeshBasicMaterial: the projected twin is a MeshBasicNodeMaterial on the
// WebGPU path — a sibling class, not a subclass. Both satisfy what a mesh and this file actually need.
function useContentMaterial(model: SceneModel): { material: ProjectedBasicMaterial; hasContent: boolean } {
  const layerMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  // Born WITH a map — blankMap.ts. This window is on WebGL today, so it is not the one that froze; the
  // rule is kept identical in both because `renderer3d` is one flag away from putting it on WebGPU too,
  // and because assigning null back to a WATCHED map throws inside three's render loop.
  if (!layerMatRef.current) layerMatRef.current = new THREE.MeshBasicMaterial({ color: '#161616', toneMapped: false, side: THREE.DoubleSide, map: blankMap() });
  // The projected-UV twin, from the SAME shared module the editor uses — one definition of the
  // projection maths and of the V convention, so the two windows cannot disagree.
  const projMatRef = useRef<ProjectedMaterial | null>(null);
  // This window builds its OWN WebGL renderer, so it must say so — inferring from module state is
  // what turned the projector output black once the TSL modules began preloading. See
  // makeProjectedMaterial.
  const glNodes = isWebGPURenderer(useThree((st) => st.gl));
  if (!projMatRef.current) projMatRef.current = makeProjectedMaterial(glNodes);
  const projected = usesProjectedUv(model);

  const applyTex = (tex: THREE.Texture | null) => {
    for (const mat of [layerMatRef.current!, projMatRef.current!.material]) {
      mat.map = tex ?? blankMap(); mat.color.set(tex ? '#ffffff' : '#161616'); mat.needsUpdate = true;
    }
    // Fragment-computed UVs bypass three's vertex-stage texture matrix, which is where
    // matchBitmapOrientation's ImageBitmap flip compensation lives. Mirror it into the uniforms or the
    // content lands upside down ON THE REAL PROJECTOR with the geometry perfectly aligned.
    projMatRef.current!.syncMapTransform(tex);
  };
  useLayerTexture(model.layerId, applyTex);

  // SURFACE binding: ANY surface, not just this window's own. Main streams a render-active output
  // exactly what its visible geometry references (see App's frame pump) — the output's own surface is
  // simply one more entry in that set, and it stays free because the base canvas is already sent it.
  // A layer binding wins when both are somehow set, and the hook is inert without an id, so exactly
  // one of the two ever writes the map. Mirrors ModelObject's pair in the editor.
  const wantsSurface = !model.layerId && !!model.surfaceId;
  useStreamedSurfaceTexture(wantsSurface ? model.surfaceId : undefined, applyTex);

  // VP3-3 — the OUTER source (SceneModel.uvProjUnder), mirroring ModelObject's: streamed like any referenced surface
  // (modelBindings lists it), its camera already resolved into `view` on the `scene` message.
  const underId = projected ? model.uvProjUnder?.surfaceId : undefined;
  const underView = model.uvProjUnder?.from && model.uvProjUnder.view?.length === 16 ? model.uvProjUnder.view : undefined;
  const underTexRef = useRef<THREE.Texture | null>(null);
  const applyUnder = () => projMatRef.current!.setUnder(underId ? underTexRef.current : null,
    underView ? new THREE.Matrix4().fromArray(underView) : null);
  useStreamedSurfaceTexture(underId, (tex) => { underTexRef.current = tex; applyUnder(); });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- applyUnder reads exactly these
  useEffect(applyUnder, [underId, underView]);

  // The projecting camera arrives already resolved on the `scene` message (App runs
  // resolveProjectedScene — a projector window holds only its OWN calibration and could never resolve
  // another output's). So this is an effect, not a useFrame: it changes at operator rate.
  useEffect(() => {
    if (!projected) return;
    const pm = projMatRef.current!;
    pm.setProjector(new THREE.Matrix4().fromArray(model.uvProjView!),
      new THREE.Vector3(...(model.uvProjEye ?? [0, 0, 0])));
    pm.setLook(model.uvProjSoft ?? 0, !!model.uvProjCull);
    // Keyed on the projection FIELDS, not on the model object: a re-render that only moved the mesh
    // must not rebuild uniforms, and nothing here should depend on the caller keeping model identity
    // stable. resolveProjectedScene returns models by identity when unchanged, so these are stable.
  }, [projected, model.uvProjView, model.uvProjEye, model.uvProjSoft, model.uvProjCull]);

  // OCCLUSION — ask the depth pass for this projector's map. The CASTING half is registered by the
  // geometry components below, because only they hold the object; this half is the same in both.
  // The pass is the host's, so the wall and the editor shadow identically — the same reason the
  // projection maths itself is imported rather than re-typed.
  useEffect(() => {
    const pm = projMatRef.current!;
    const bias = model.uvProjBias ?? DEFAULT_BIAS_M;
    if (!usesProjectedOcclusion(model)) {
      setDepthRequest(model.id, null);
      pm.setOcclusion(null, bias);
      return;
    }
    setDepthRequest(model.id, {
      viewProj: model.uvProjView!,
      accept: (tex) => pm.setOcclusion(tex, model.uvProjBias ?? DEFAULT_BIAS_M),
    });
    return () => setDepthRequest(model.id, null);
  }, [model.id, projected, model.uvProjView, model.uvProjOccludeOff, model.uvProjBias]);

  useEffect(() => () => { layerMatRef.current?.dispose(); projMatRef.current?.dispose(); }, []);

  return {
    material: projected ? projMatRef.current!.material : layerMatRef.current!,
    hasContent: !!model.layerId || wantsSurface,
  };
}

// A flat screen. Geometry and sizing lifted verbatim from the editor's PlaneObject — the 16:9 base
// times the per-axis scale IS the convention, so re-deriving it would land a different size here than
// the operator sees in the 3D view. DoubleSide because a screen viewed from behind should still show.
// No material restore: a plane has no authored materials to put back.
const ProjectorPlane: React.FC<{ model: SceneModel; meshLook?: MeshLook }> = ({ model, meshLook = 'shaded' }) => {
  const { material } = useContentMaterial(model);
  const groupRef = useRef<THREE.Group>(null);
  const wireMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  if (!wireMatRef.current) wireMatRef.current = new THREE.LineBasicMaterial({ color: '#00ffaa', toneMapped: false });
  // A screen casts into the depth map: it is usually the nearest thing to the projector, so without
  // it content would land on the wall behind a screen that is physically blocking the light.
  useEffect(() => {
    const g = groupRef.current;
    if (!g || !model.visible) return;
    registerDepthCaster(model.id, g);
    return () => unregisterDepthCaster(model.id);
  }, [model.id, model.visible, meshLook]);
  // A screen's four borders are a genuinely useful alignment reference — it is already a first-class
  // calibration pick target — so the verify looks must not leave a hole where the screen is.
  const border = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(16 / 9, 1)), []);
  useEffect(() => () => { border.dispose(); wireMatRef.current?.dispose(); }, [border]);

  if (!model.visible) return null;
  return (
    <group
      ref={groupRef}
      position={[model.position.x, model.position.y, model.position.z]}
      rotation={[model.rotation.x * DEG, model.rotation.y * DEG, model.rotation.z * DEG]}
      scale={modelScaleXYZ(model)}
    >
      {meshLook === 'shaded'
        ? <mesh material={material}><planeGeometry args={[16 / 9, 1]} /></mesh>
        : <lineSegments geometry={border} material={wireMatRef.current!} />}
    </group>
  );
};

// One GLB venue mesh, placed to match Simulator3D exactly; optional timeline-layer texture (Phase A)
// or SURFACE texture — see `surfaceFrame`, which is this window's own streamed picture.
const ProjectorModel: React.FC<{ model: SceneModel; url: string; meshLook?: MeshLook }> = ({ model, url, meshLook = 'shaded' }) => {
  const { scene } = useGLTF(url);
  const { material, hasContent } = useContentMaterial(model);
  // TWO materials, one per look — and they must never be swapped. A material with `wireframe: true`
  // makes three re-index whatever it draws AS TRIANGLES (WebGLRenderer.renderBufferDirect →
  // getWireframeAttribute), whatever the object is. The 'edges' look used to share this one with its
  // LineSegments, so every crease segment list was redrawn as phantom triangles: edges paired with
  // the wrong vertices, one dropped, and an index read past the end of the buffer coming back as
  // (0,0,0) — lines from the corners to the model's origin, on the very overlay an operator aligns the
  // real object against (the Points underlay and Verify). Lines get a line material.
  const wireMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  if (!wireMatRef.current) wireMatRef.current = new THREE.MeshBasicMaterial({ color: '#00ffaa', wireframe: true, toneMapped: false });
  const edgeMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  if (!edgeMatRef.current) edgeMatRef.current = new THREE.LineBasicMaterial({ color: '#00ffaa', toneMapped: false });
  // Vertex dots on the wire look: the 3D-side pick snaps to vertices, so lighting the vertices on the
  // REAL object shows the operator exactly which physical spots have a model counterpart to aim at.
  const ptsMatRef = useRef<THREE.PointsMaterial | null>(null);
  if (!ptsMatRef.current) ptsMatRef.current = new THREE.PointsMaterial({ color: '#ffcc00', size: 5, sizeAttenuation: false, toneMapped: false });

  // Same recentre as ModelObject → identical world coords, because it is literally the same function.
  const cloned = useMemo(() => recenterClone(scene, model.origin), [scene, model.origin]);

  // Casts into the projector depth map. Unconditional, and independent of whether THIS mesh reads
  // one: a mesh with no content of its own still stands in front of one that has some, and must
  // shadow it. `cloned` rather than the outer group, so re-registering on a GLB swap is what tells
  // the pass to redraw. (In the wire verify looks `cloned` is hidden, so nothing casts — correct:
  // those looks draw edges, not content, and there is nothing to occlude.)
  useEffect(() => {
    if (!model.visible) return;
    registerDepthCaster(model.id, cloned);
    return () => unregisterDepthCaster(model.id);
  }, [model.id, model.visible, cloned]);

  // The verify look, drawn INSTEAD of the shaded mesh. Materials are legitimately near-black here —
  // a bound content layer isn't streamed to render-mode windows, and metallic CAD GLBs go dark
  // without an environment — and verify is about edges landing on edges, which bright lines show
  // regardless of what the mesh is made of.
  //
  // 'edges' (the default) draws only CREASE edges — the object's actual silhouette and panel lines.
  // A full wireframe of a tessellated CAD mesh is a haze of triangles you cannot align anything to;
  // the outline is what the eye matches against the real object. 'wireframe' keeps the old look for
  // meshes so coarse that every triangle IS an edge.
  //
  // Built as a flat group of line objects with each source mesh's matrix baked in, rather than a
  // clone with swapped materials: EdgesGeometry replaces the geometry, so there is nothing to swap.
  // The matrix is accumulated down from `cloned` (NOT matrixWorld) because this group is mounted as
  // its sibling — matrixWorld would apply the outer model transform a second time.
  const wireClone = useMemo(() => {
    if (meshLook === 'shaded') return null;
    const root = new THREE.Group();
    const walk = (obj: THREE.Object3D, parentMat: THREE.Matrix4) => {
      // `matrix` is only refreshed from position/rotation/scale when three renders the object, and this
      // memo runs BEFORE the first render — recenterClone writes `cloned.position`, so reading a stale
      // matrix dropped the recentre and drew every verify look offset by the model's bbox centre
      // (measured: 2 m high on the Blender test venue, right after Apply & finish). Refresh it here.
      obj.updateMatrix();
      const mat = parentMat.clone().multiply(obj.matrix);
      const m = obj as THREE.Mesh;
      if ((m as { isMesh?: boolean }).isMesh && m.geometry) {
        const geo = meshLook === 'edges'
          ? new THREE.EdgesGeometry(m.geometry as THREE.BufferGeometry, CREASE_DEG)
          : null;
        const line = geo
          ? new THREE.LineSegments(geo, edgeMatRef.current!)
          : new THREE.Mesh(m.geometry, wireMatRef.current!);
        line.applyMatrix4(mat);
        root.add(line);
        // Dots on the CREASE endpoints, not on every vertex. Drawing a point per mesh vertex is a
        // few hundred thousand sprites per frame on a real CAD venue — it was the single most
        // expensive thing on screen, and it also drew a dot on every tessellation vertex in the
        // middle of a flat panel, which is not a point anybody picks. The crease set IS the corners.
        // (Wireframe mode gets none: every vertex is already an edge junction there.)
        if (geo) {
          const dots = new THREE.Points(geo, ptsMatRef.current!);
          dots.applyMatrix4(mat);
          root.add(dots);
        }
      }
      for (const c of obj.children) walk(c, mat);
    };
    walk(cloned, new THREE.Matrix4());
    return root;
  }, [cloned, meshLook]);

  // EdgesGeometry allocates per mesh — release the ones this look built when it changes/unmounts.
  // Points SHARE the LineSegments' geometry, so dispose once per line and never per point.
  useEffect(() => () => {
    wireClone?.traverse((o) => {
      const l = o as THREE.LineSegments;
      if ((l as { isLineSegments?: boolean }).isLineSegments) l.geometry.dispose();
    });
  }, [wireClone]);

  // Swap in the content material — and swap the GLB's own materials BACK when the binding clears.
  // The restore half was missing: clearing a binding left the mesh on the flat #161616 material for
  // the rest of the session. Invisible while bindings were static, immediately visible now that an
  // operator can change one and watch the projector. Mirrors ModelObject's origMats.
  // Named screens get their own content — the editor's rule, from the editor's module, so the wall
  // and the 3D view agree on which meshes are a screen and which material each one wears.
  const swapRef = useRef<ContentSwap | null>(null);
  if (!swapRef.current) swapRef.current = newContentSwap();
  const screens = useMemo(() => findScreens(cloned), [cloned]);
  const [screenMats, setScreenMats] = useState<Record<string, THREE.Material>>({});
  const onScreenMat = useCallback((name: string, mat: THREE.Material | null) => {
    setScreenMats((prev) => {
      if ((prev[name] ?? null) === mat) return prev;
      const next = { ...prev };
      if (mat) next[name] = mat; else delete next[name];
      return next;
    });
  }, []);
  useEffect(() => {
    assignContentMaterials(cloned, screens, hasContent ? material : null, screenMats, swapRef.current!);
  }, [cloned, screens, screenMats, hasContent, material]);
  // The flipped screen geometries belong to THIS clone — release them when the file swaps or unmounts.
  useEffect(() => () => disposeContentSwap(swapRef.current!, cloned), [cloned]);

  useEffect(() => () => { wireMatRef.current?.dispose(); edgeMatRef.current?.dispose(); ptsMatRef.current?.dispose(); }, []);

  if (!model.visible) return null;
  return (
    <group
      position={[model.position.x, model.position.y, model.position.z]}
      rotation={[model.rotation.x * DEG, model.rotation.y * DEG, model.rotation.z * DEG]}
      scale={modelScaleXYZ(model)}
    >
      <primitive object={cloned} visible={meshLook === 'shaded'} />
      {wireClone && <primitive object={wireClone} />}
      {Object.entries(model.screens ?? {}).map(([name, b]) => (
        <ProjectorScreenContent key={name} name={name} binding={b} onMaterial={onScreenMat} />
      ))}
    </group>
  );
};

// One bound screen's material on the wall — the projector-window twin of the editor's ScreenContent.
// Authored UVs only (screens carry their own from Blender). A surface arrives over the stream, which
// App's frame pump sends because modelBindings() lists screens; a layer arrives as a layerFrame.
const ProjectorScreenContent: React.FC<{
  name: string;
  binding: ScreenBinding;
  onMaterial: (name: string, mat: THREE.Material | null) => void;
}> = ({ name, binding, onMaterial }) => {
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);
  // Born with a map and DoubleSide, exactly as useContentMaterial's — see the notes there.
  if (!matRef.current) matRef.current = new THREE.MeshBasicMaterial({ color: '#161616', toneMapped: false, side: THREE.DoubleSide, map: blankMap() });
  const applyTex = (tex: THREE.Texture | null) => {
    const mat = matRef.current!;
    mat.map = tex ?? blankMap(); mat.color.set(tex ? '#ffffff' : '#161616'); mat.needsUpdate = true;
  };
  useLayerTexture(binding.layerId, applyTex);
  useStreamedSurfaceTexture(binding.layerId ? undefined : binding.surfaceId, applyTex);
  const bound = !!binding.layerId || !!binding.surfaceId;
  useEffect(() => {
    onMaterial(name, bound ? matRef.current : null);
    return () => onMaterial(name, null);
  }, [name, bound, onMaterial]);
  useEffect(() => () => { matRef.current?.dispose(); }, []);
  return null;
};

// In 'demand' mode R3F draws only when asked. A new solve arrives as a prop, not as scene-graph
// churn, so ask explicitly — otherwise the underlay would freeze at whatever it last drew.
const RedrawOn: React.FC<{ dep: unknown }> = ({ dep }) => {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { invalidate(); }, [dep, invalidate]);
  return null;
};

// Drives the R3F camera from the calibration each frame (overrides R3F's fov/aspect projection with
// the exact intrinsic matrix).
const CalibCamera: React.FC<{ calibration: ProjectorCalibration }> = ({ calibration }) => {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const { position, quaternion } = cameraPose(calibration.rotation, calibration.translation as [number, number, number]);
    camera.position.set(position[0], position[1], position[2]);
    camera.quaternion.set(quaternion[0], quaternion[1], quaternion[2], quaternion[3]);
    camera.updateMatrixWorld(true);
    camera.projectionMatrix.fromArray(glProjectionMatrix(calibration.intrinsics, calibration.imageSize, NEAR, FAR));
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  });
  return null;
};

// Lens-distortion post-pass (radial k1,k2,k3 + tangential p1,p2), applied to the sampling UVs. For
// zero distortion it is identity. The forward-distortion convention may need validation on hardware
// (a sign flip) — the geometry/pose is exact regardless.
const distortFrag = /* glsl */`
uniform vec2 uFocal;   // fx, fy (projector px)
uniform vec2 uCenter;  // cx, cy (projector px)
uniform vec3 uRadial;  // k1, k2, k3
uniform vec2 uTang;    // p1, p2
void mainUv(inout vec2 uv) {
  vec2 px = uv * resolution;
  vec2 nd = (px - uCenter) / uFocal;
  float r2 = dot(nd, nd);
  float radial = 1.0 + uRadial.x * r2 + uRadial.y * r2 * r2 + uRadial.z * r2 * r2 * r2;
  vec2 dt = vec2(2.0 * uTang.x * nd.x * nd.y + uTang.y * (r2 + 2.0 * nd.x * nd.x),
                 uTang.x * (r2 + 2.0 * nd.y * nd.y) + 2.0 * uTang.y * nd.x * nd.y);
  vec2 ndd = nd * radial + dt;
  uv = (ndd * uFocal + uCenter) / resolution;
}`;

class DistortionEffect extends Effect {
  constructor(calibration: ProjectorCalibration) {
    // The values are renderLook's — the native engine is handed the same ones (calib3d.rs draws this pass too).
    const [fx, fy, cx, cy, k1, k2, k3, p1, p2] = distortionValues(calibration);
    super('DistortionEffect', distortFrag, {
      uniforms: new Map<string, THREE.Uniform>([
        ['uFocal', new THREE.Uniform(new THREE.Vector2(fx, fy))],
        ['uCenter', new THREE.Uniform(new THREE.Vector2(cx, cy))],
        ['uRadial', new THREE.Uniform(new THREE.Vector3(k1, k2, k3))],
        ['uTang', new THREE.Uniform(new THREE.Vector2(p1, p2))],
      ]),
    });
  }
}

const Distortion = forwardRef<DistortionEffect, { calibration: ProjectorCalibration }>(({ calibration }, ref) => {
  const effect = useMemo(() => new DistortionEffect(calibration), [calibration]);
  return <primitive object={effect} ref={ref} dispose={null} />;
});
Distortion.displayName = 'Distortion';

// ── Soft-edge / world blend ─────────────────────────────────────────────────────────────────────
//
// THE BUG THIS FIXES: render-from-projector draws this scene as an opaque overlay ON TOP of the
// projector window's base GL canvas, so ProjectorGL's soft-edge shader never touches the picture.
// Turning on `useCalibration` therefore SILENTLY DISABLED BLENDING — including the manual soft edge
// the operator had already set. Two calibrated overlapping projectors doubled up with a hard border.
// The ramp itself is imported, not re-typed, so this and ProjectorGL cannot drift (see blendGlsl.ts).
//
// TWO THINGS ABOUT SPACE, both load-bearing:
//
// 1. Why gl_FragCoord and not the `uv` argument. DistortionEffect is a `mainUv` effect, so in the
//    merged shader `uv` is the DISTORTED lookup coordinate — where to read the ideal render from.
//    The blend belongs in PHYSICAL raster space (which pixel of the panel is lit), because that is
//    what the blend map is indexed by: blendCompute's input comes from the Gray-code decode, whose
//    projector coordinates are literal framebuffer addresses (native/calib decode_dense). Deriving
//    the screen uv from gl_FragCoord makes this independent of every other effect in the chain.
// 2. Why y is flipped. gl_FragCoord's origin is bottom-left; the blend map, the projector raster and
//    ProjectorGL's feather all put v=0 at the TOP.
const blendFrag = /* glsl */`
uniform vec4 uSoft;        // left, right, top, bottom feather widths (0 = hard)
uniform float uBlendGamma; // the projector's gamma — the ramp is share^(1/g)
uniform vec3 uColorGain;
uniform vec3 uBlackLift;
uniform sampler2D uBlendTex;  // world-space partition-of-unity alpha (blendCompute), R8
uniform sampler2D uBlackTex;  // per-cell black-lift weight, R8
uniform float uHasBlend;      // 0 = analytic soft edge only (no rig blend solved)
${SOFT_EDGE_GLSL}
// THE BLEND IS APPLIED TO THE SIGNAL, AND HERE THE SIGNAL IS NOT WHAT inputColor HOLDS. An Effect runs
// in LINEAR light and the composer sRGB-encodes the result afterwards. blendSignal already returns the
// display-referred multiplier (share^(1/g)), so multiplying the linear colour by it encoded the blend
// TWICE: an alpha of 0.52 came out as sRGB(0.74) = 0.87 instead of 0.74, and two projectors gave 1.45x
// the light across their overlap — measured on the multi-projector template (the 2D path, which writes
// its canvas directly, was right). So: encode, apply the blend where ProjectorGL applies it, decode,
// and the composer's own encode then restores exactly the value the 2D path would have written.
vec3 blendEncodeSRGB(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 blendDecodeSRGB(vec3 c) { c = max(c, 0.0); return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 suv = vec2(gl_FragCoord.x / resolution.x, 1.0 - gl_FragCoord.y / resolution.y);
  float share = softEdgeShare(suv, uSoft) * mix(1.0, texture2D(uBlendTex, suv).r, uHasBlend);
  float a = blendSignal(share, uBlendGamma);
  // Black floor. With a solved rig blend, use its per-cell weight — 1 where this projector sees the
  // LEAST overlap, because that is the region whose black must be raised to match the N-times black
  // of the deepest overlap. Without one, fall back to ProjectorGL's analytic (1 - a) so an output
  // with only a hand-set soft edge behaves exactly as it does on the 2D path — no silent change.
  float blackW = mix(1.0 - a, texture2D(uBlackTex, suv).r, uHasBlend);
  vec3 signal = blendEncodeSRGB(inputColor.rgb) * a * uColorGain + uBlackLift * blackW;
  outputColor = vec4(blendDecodeSRGB(signal), inputColor.a);
}`;

// BlendLook and needsBlendPass live in renderLook.ts (pure — the engine link asks the same questions).
export type { BlendLook } from './renderLook';
export { needsBlendPass } from './renderLook';

// A ProjectorBlend's alpha grid as an 8-bit red texture. 1/255 of alpha is far below the visible
// threshold once it has been through share^(1/2.2) and an 8-bit panel, and UNSIGNED_BYTE is the one
// format whose LINEAR filtering is guaranteed everywhere — a float map sampled NEAREST would band
// visibly across the whole overlap, which is the opposite of the point.
function gridTexture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, Math.max(1, w), Math.max(1, h), THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
const WHITE_1X1 = (): THREE.DataTexture => gridTexture(gridBytes([1], 1, 1), 1, 1);

class BlendEffect extends Effect {
  constructor(look: BlendLook) {
    // The values are renderLook's — the native engine is handed the same ones (calib3d.rs draws this pass too).
    const v = blendValues(look), m = v.map;
    super('BlendEffect', blendFrag, {
      uniforms: new Map<string, THREE.Uniform>([
        ['uSoft', new THREE.Uniform(new THREE.Vector4(...v.soft))],
        ['uBlendGamma', new THREE.Uniform(v.gamma)],
        ['uColorGain', new THREE.Uniform(new THREE.Vector3(...v.gain))],
        ['uBlackLift', new THREE.Uniform(new THREE.Vector3(...v.lift))],
        ['uBlendTex', new THREE.Uniform(m ? gridTexture(m.alpha, m.w, m.h) : WHITE_1X1())],
        ['uBlackTex', new THREE.Uniform(m ? gridTexture(m.black, m.w, m.h) : WHITE_1X1())],
        ['uHasBlend', new THREE.Uniform(m ? 1 : 0)],
      ]),
    });
  }

  override dispose(): void {
    for (const name of ['uBlendTex', 'uBlackTex']) {
      (this.uniforms.get(name)?.value as THREE.Texture | undefined)?.dispose();
    }
    super.dispose();
  }
}

const Blend = forwardRef<BlendEffect, { look: BlendLook }>(({ look }, ref) => {
  // Rebuilt (not mutated) when the look changes: the textures are sized by the blend map, so a new
  // solve is a new upload anyway, and a solve happens at most once per calibration — never per frame.
  const effect = useMemo(() => new BlendEffect(look), [look]);
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} ref={ref} dispose={null} />;
});
Blend.displayName = 'Blend';

export const ProjectorScene: React.FC<{
  scene3D: Scene3D;
  modelUrls: Record<string, string>;
  calibration: ProjectorCalibration;
  /** Soft edge / colour match / solved rig blend for THIS output. Absent = no blend pass. */
  look?: BlendLook;
  /** Verify look: the venue's materials, its crease edges, or a full wireframe (see wireClone). */
  meshLook?: MeshLook;
  /** 'demand' renders only when something changes — correct for the PICKING underlay, whose picture
   *  moves only when the solve does (a few times a second while dragging, never while thinking).
   *  Render mode stays 'always': it plays content. Left as a prop rather than inferred, because
   *  getting it wrong in the show direction would freeze a projector. */
  frameloop?: 'always' | 'demand';
  /** The output's frame-rate ceiling (`ProjectData.projectorFpsCap`; 0 = uncapped), from the host's
   *  panel context. THIS is the expensive Canvas: the host's warp/blend stage already honoured the
   *  cap, but this scene did not, so "performance mode" throttled the cheap half and left a full venue
   *  render — plus the depth pass and two post effects — running at display rate. Measured on the dev
   *  laptop: a calibrated output open put the WHOLE app at 17.6 fps, including editor contexts drawing
   *  no 3D at all, against 60 with it closed. Ignored in 'demand' mode, which is already event-driven. */
  fpsCap?: number;
  /** E6i step 3: the native engine shows this output (the window is covered) — draw NOTHING until uncovered. */
  paused?: boolean;
  /** Offer this Canvas to the projector window's base GL stage so a residual warp can be applied to
   *  the calibrated render (see PublishCanvas). Set ONLY for render mode — never for the crosshair
   *  underlay, whose pixels are an aiming reference that must stay in true projector raster. */
  onCanvas?: (c: HTMLCanvasElement | null) => void;
  /** Will the host READ this canvas's pixels (a residual warp)? Only then is preserveDrawingBuffer worth its
   *  copy. Separate from onCanvas since E6f: the host also needs the ELEMENT without reading it — path C dims it
   *  by the output's brightness × the surface's opacity (ProjectorApp). Defaults to !!onCanvas. */
  readPixels?: boolean;
}> = ({ scene3D, modelUrls, calibration, look, meshLook, frameloop = 'always', fpsCap = 0, onCanvas, readPixels = !!onCanvas, paused = false }) => {
  // A screen authored as a projection PLANE used to be filtered out here entirely, so nothing bound
  // to one could ever appear on a calibrated output — on a venue built mostly of flat screens the
  // render was simply empty. `modelUrls` still gates meshes only: a GLB that has not loaded yet must
  // not mount, whereas a plane has no file to wait for.
  const meshes = (scene3D.models ?? []).filter(m => isMeshModel(m) && modelUrls[m.id]);
  const planes = (scene3D.models ?? []).filter(m => m.kind === 'plane');
  const distorted = hasDistortion(calibration);
  const wantsBlend = !!look && needsBlendPass(look);
  // A cap only means anything on the loop that runs every frame. 'demand' already draws on change.
  const capped = frameloop === 'always' && fpsCap > 0;
  return (
    <Canvas
      frameloop={paused || capped ? 'never' : frameloop}
      // preserveDrawingBuffer ONLY when the host may read this canvas. A WebGL drawing buffer is
      // cleared once presented to the compositor, and the host's loop and this Canvas run on two
      // INDEPENDENT rAFs with no ordering between them — without it the host intermittently samples a
      // cleared buffer and the projector flickers black, which reads as a dead producer rather than a
      // warp bug. It costs a stable copy, so it stays off on the path that is never read.
      gl={{ powerPreference: 'high-performance', antialias: true, preserveDrawingBuffer: readPixels }}
      dpr={[1, 2]}
      style={{ width: '100%', height: '100%' }}
    >
      {onCanvas && <PublishCanvas onCanvas={onCanvas} />}
      {/* The host's shared driver — one implementation with the editor viewport, so a 30 fps cap does
          not silently deliver 20 in one window and not the other. See FrameRateCap.tsx. */}
      {capped && !paused && <FrameRateCap hz={fpsCap} />}
      {frameloop === 'demand' && <RedrawOn dep={calibration} />}
      <color attach="background" args={['#000']} />
      {/* Same rig as Simulator3D's Lighting (env look) — ambient alone left standard materials darker
          here than in the editor, which read as "the render shows nothing" on dim GLBs. */}
      {/* The values are renderLook's VENUE_LIGHTS — the native engine lights a mesh's own material from them. */}
      <ambientLight intensity={VENUE_LIGHTS.ambient} />
      <hemisphereLight intensity={VENUE_LIGHTS.hemisphere} groundColor={VENUE_LIGHTS.ground} />
      <CalibCamera calibration={calibration} />
      {/* Renders the depth maps that make projected mapping occlude — the host's pass, so the wall
          and the editor shadow identically. Only draws when the venue or a projector moved. */}
      <ProjectorDepthPass />
      {meshes.map(m => <ProjectorModel key={m.id} model={m} url={modelUrls[m.id]} meshLook={meshLook} />)}
      {planes.map(m => <ProjectorPlane key={m.id} model={m} meshLook={meshLook} />)}
      {/* Distortion FIRST, blend LAST. Distortion maps the ideal pinhole render onto the real optics,
          so only after it does the framebuffer hold physical raster pixels — which is the space the
          blend map is indexed in. Reversing these puts the ramp a few pixels off the footprint edge,
          worsening with lens distortion, exactly where you would blame the lens instead. */}
      {(distorted || wantsBlend) && (
        <EffectComposer>
          <>
            {distorted && <Distortion calibration={calibration} />}
            {wantsBlend && <Blend look={look!} />}
          </>
        </EffectComposer>
      )}
    </Canvas>
  );
};
