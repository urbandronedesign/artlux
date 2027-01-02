import React, { Suspense, useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls, GizmoHelper, GizmoViewport } from '@react-three/drei';
import type * as THREE from 'three';
import { Move3d, Rotate3d, Maximize, BoxSelect, Video, Globe, Box, Magnet, Scan, Cuboid, LayoutGrid, Crosshair, ChevronDown, Sparkles, Ruler, AppWindow, Sun, Moon } from 'lucide-react';
import { Button } from '../ui';
import { Fixture, Vec3, Euler3, FixtureProfile } from '../../types';

// One shared empty map, so a scene with no profiled fixtures allocates nothing per render.
const EMPTY_PROFILES: ReadonlyMap<string, FixtureProfile> = new Map();
import { lightState, profileOf } from '../../services/fixtureKind';
import * as placement from '../../services/fixturePlacement';
import { PlacementPlane } from './PlacementPlane';
import { Scene3D, SceneModel, defaultScene3D, ProjectorCalibration, type ProjectorRig, type PlacedProjector, ENV_MAP_DEFAULTS, RENDER_DEFAULTS, isSplatModel } from '../../../../shared/protocol';
import { SplatObject } from './SplatObject';
import { PickMarks } from './PickMarks';
import { pointPick } from '../../services/pointPick';
import { dragHandles } from '../../services/dragHandles';
import { ProjectorFrustum } from './ProjectorFrustum';
import { PlacedProjectors } from './ProjectorObject';
import { LightLegend } from './LightLegend';
import { setLightView, useLightView } from '../../services/lightView';
import { registerView } from '../../services/viewBus';
import { cameraPose, glProjectionMatrix, resolveProjectedScene, calibSession } from '@artlux/plugin-calibration/playback';
import { vpStore } from '@artlux/plugin-virtual-production/renderer';
import { resolveVpProjectedScene, vpFollowOf, vpUnderOf, vpHideInner } from '../../services/vpProjection';
import { useDocSlice } from '../../state/docStore';
import { AnchorMarker } from './AnchorMarker';
import { SnapCursor } from './SnapCursor';
import { setSnapHover, getSnapHover } from './vertexSnap';
import { registerViewerCamera, getViewerCamera } from './viewerCamera';
import { InstancedLeds } from './InstancedLeds';
import { FixtureBodies } from './FixtureBodies';
import { FixtureGizmo } from './FixtureGizmo';
import { GizmoReadout } from './GizmoReadout';
import { nudgeUpdates, nudgeStep, type NudgeDir } from './nudge';
import { MarqueePicker, type MarqueeRect } from './MarqueePicker';
import { MoverBodies } from './MoverBodies';
import { GdtfFixture } from './GdtfFixture';
import { Beams } from './Beams';
import { MoverLights } from './MoverLights';
import { FixtureLights } from './FixtureLights';
import { ModelObject, ModelTransform } from './ModelObject';
import { PlaneObject } from './PlaneObject';
import { ProjectorDepthPass } from './projectorDepth';
import { ModelBoundary } from './ModelBoundary';
import { GroundGrid } from './GroundGrid';
import { OrthoCamera, ViewController, FrameController, DisplayModeController } from './ViewControls';
import { setGridPlane, gridQuaternion, registerGridGroup } from './gridSpace';
import { GizmoOrbitGuard } from './GizmoOrbitGuard';
import { ObjectDrag, FixtureDragTarget } from './ObjectDrag';
import { RenderedMode, RENDERED_LIGHT_GAIN } from './RenderedMode';
import { BackdropGizmo } from './BackdropGizmo';
import { useBackdropGizmo } from '../../services/backdropGizmo';
import { envAtlasFile, envRestAtlas, type EnvSun } from '../../services/envAtlas';
import { MeasureTool } from './MeasureTool';
import * as nativeLink from '../../engine/nativeLink';
import { EngineViewLink, sceneBeams, engineEnvMap, type EngineBeams, EngineCameraBridge, currentEditorCamera, applyEngineGizmo, applyEngineModelGizmo } from './engineView';
import { getOsnap, setOsnap, subscribeOsnap, toggleOsnapKind, OSNAP_KINDS, OSNAP_LABEL, OSNAP_HINT } from '../../services/snap3d';
import { MultiView, multiViewEvents } from './MultiView';
import { htmlPosition } from './htmlPosition';
import { getView, setView, subscribeView, isOrtho, viewLabel, viewAlong, VIEW_ORDER, requestFrame, capturePose, applyPose, getDisplayMode, subscribeDisplayMode, cycleDisplayMode, toggleRendered, displayLabel, getLayout, setLayout, subscribeLayout, maximisePane, QUAD_PANES, getActivePane, subscribeActivePane, type ViewKind } from '../../services/view3d';
import { usePrompt } from '../ui/feedback';
import { nextNumberedName } from '@artlux/sdk/renderer';
import { OriginGnomon } from './OriginGnomon';
import { GridLabels } from './GridLabels';
import { Lighting } from './Lighting';
import { sceneVizRegistry } from '../../host/registries';
import {
  useRenderScale, useMaxFps, useGizmoSpace, getGizmoSpace, setGizmoSpace,
  useSnap, getSnap, setSnap, SNAP_MOVE_CHOICES, SNAP_ROTATE_CHOICES, SNAP_SCALE_CHOICES,
} from '../../services/scene3dQuality';
import { FrameRateCap } from './FrameRateCap';
import { glProp, wantsWebGPU, SCENE3D_LOST_EVENT } from './renderer3d';
import { ClickableAxisTriad } from './AxisTriad';
import { ErrorBoundary } from '../ErrorBoundary';
import { Tooltip } from '../ui/Tooltip';
import { help } from '../../services/helpBus';
import { keymap } from '../../shortcuts/keymapStore';
import { formatChord, eventToChord } from '../../shortcuts/chord';

/** " (W)" for a bound action, "" for one the operator has unbound. Read live, never hardcoded. */
function keyHint(id: string): string {
  const c = keymap.resolve(id)[0];
  return c ? ` (${formatChord(c)})` : '';
}

// Streams the dragged anchor's new position while a marker drag is live: the venue meshes update the
// snap-hover channel on every pointermove (ModelObject/PlaneObject), so the drag target is simply
// "whatever the cursor snaps to right now" — identical preview + snap rules as placing a new anchor.
// Skips unchanged frames; the workspace throttles the store/solve behind onMove.
const PickDragRunner: React.FC<{ index: number; onMove: (i: number, world: [number, number, number]) => void }> = ({ index, onMove }) => {
  const last = React.useRef('');
  useFrame(() => {
    const h = getSnapHover();
    if (!h) return; // cursor is off the venue — the pick stays where it last was
    const key = `${h.point.x},${h.point.y},${h.point.z}`;
    if (key === last.current) return;
    last.current = key;
    onMove(index, [h.point.x, h.point.y, h.point.z]);
  });
  return null;
};

interface Props {
  fixtures: Fixture[];
  selectedFixtureId: string | null;
  /** Every selected fixture — the bodies highlight all of them, not just the primary. */
  selectedFixtureIds?: string[];
  scene3D?: Scene3D;
  /** Resolved Blob/object URLs for each scene model, keyed by model id. */
  modelUrls?: Record<string, string>;
  selectedModelId?: string | null;
  /** Resolved DMX profiles — a profiled fixture is drawn as an articulated mover, not a bar. */
  fixtureProfiles?: ReadonlyMap<string, FixtureProfile>;
  onSelectFixture: (id: string) => void;
  /** Replace (or extend) the whole fixture selection — the marquee's output. */
  onSelectFixtures?: (ids: string[]) => void;
  onSelectModel?: (id: string | null) => void;
  /**
   * Commit a transform gesture. Takes an ARRAY because the gizmo moves the whole selection: ten
   * fixtures dragged together must land as ONE state change and therefore one undo step.
   */
  onCommitFixture3D: (updates: Array<{ id: string; position3D?: Vec3; rotation3D?: Euler3; scaleXYZ?: [number, number, number]; scale3D?: number }>) => void;
  onCommitModel?: (id: string, t: ModelTransform) => void;
  onModelNaturalSize?: (id: string, maxDim: number) => void;
  onSceneConfig?: (patch: Partial<Scene3D>) => void;
  onRecordHistory: () => void;
  /** Projector calibration: pose-pick mode + frustum overlays. */
  calibPickMode?: boolean;
  onCalibPick?: (world: [number, number, number], source?: string) => void;
  projectorCalibs?: Array<{ surfaceId: string; name?: string; calibration: ProjectorCalibration }>;
  /** Real projectors placed in the venue (planned, not solved). No handlers = drawn only (Show). */
  projectorRig?: ProjectorRig;
  selectedProjectorId?: string | null;
  onSelectProjector?: (id: string | null) => void;
  onCommitProjector?: (id: string, patch: Partial<PlacedProjector>) => void;
  activePicks?: Array<{ world: [number, number, number] }>;
  selectedPick?: number | null;                       // highlight the correspondence being edited
  onSelectPick?: (i: number) => void;                 // click a numbered marker → select it for editing
  /** Drag a numbered marker across the venue to MOVE its pick (vertex-snapped, streamed live). */
  onMovePick?: (i: number, world: [number, number, number]) => void;
  /** Released — the holder of the provisional position commits it (see calibWorkspace.endPickDrag). */
  onMovePickEnd?: () => void;
  /**
   * Stop rendering without unmounting. The workspace shell keeps this canvas MOUNTED across context
   * switches (remounting it would rebuild the WebGL context and reload every model), so while it is
   * hidden it must not keep burning a render loop on a zero-width pane — r3f's default `frameloop`
   * is 'always' and does not care that the canvas is invisible.
   */
  paused?: boolean;
}

// 'select' is a MARQUEE tool, not a transform: it takes the left button away from OrbitControls for
// the duration, which is why it is a mode rather than a modifier. Shift/Ctrl-drag were both already
// taken by orbit and pan.
type Mode = 'translate' | 'rotate' | 'scale' | 'select';

// NO TONE MAPPING — see the Canvas's `flat` prop below.

// THE CLIP PLANES FOLLOW THE ORBIT DISTANCE, because the scene has no fixed scale. r3f's default near
// plane is a fixed 0.1 world units — fine for a 12 m venue, a wall you cannot get past on a 20 cm
// model: you zoom in to place a calibration anchor precisely and the mesh is sliced away before it
// fills the viewport. Tying near to how far the camera is from what it is orbiting makes "close" mean
// the same thing at every scale.
//
// NEAR_MAX is today's fixed 0.1, so this can only ever clip LESS than before, and FAR_MIN is today's
// fixed 1000, so nothing that renders today stops rendering. The far/near ratio does widen at extreme
// close range; that costs depth precision only for things hundreds of units away, which is not what
// you are looking at when you have zoomed to 2 cm. (drei's Grid is `infiniteGrid` and fades at 22
// units, so it is never what pins the far plane.)
const NEAR_FRAC = 0.005;                     // near = 0.5% of the orbit distance
const NEAR_MIN = 1e-4, NEAR_MAX = 0.1;
const FAR_FRAC = 50, FAR_MIN = 1000;
// Expose the viewport camera to the Model panel (UV projection bake) — see viewerCamera.ts.
const ViewerCameraBridge: React.FC = () => {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    registerViewerCamera(camera);
    return () => registerViewerCamera(null);
  }, [camera]);
  return null;
};

// LOOK THROUGH A CALIBRATED PROJECTOR (Scene3D.viewFrom). Drives the viewport camera from the solved
// calibration each frame — the same pose + exact intrinsic projection the projector window itself
// uses (cvCamera), so what you see here is what that projector covers, including the content on the
// mesh. Everything else in the scene keeps working: picking, gizmos and the calibration overlays all
// read this camera.
//
// THE PROJECTION IS REFITTED, NOT REUSED VERBATIM. The projector's matrix maps its own raster; a
// pane with a different aspect would stretch the image and quietly lie about coverage. Scaling the
// axis that has spare room letterboxes it instead — the picture stays the projector's, with slack
// around it (the toolbar draws the raster frame so the slack is legible as slack).
const ProjectorView: React.FC<{ calibration: ProjectorCalibration }> = ({ calibration }) => {
  // The fields written below belong to the ORBIT camera once this view is left — put them back, or the
  // editor view comes back at the projector's field of view (AdaptiveClipping rebuilds the matrix from
  // them on its next frame).
  const cameraOwn = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const paneSize = useThree((s) => s.size);
  const paneRef = useRef(paneSize); paneRef.current = paneSize;
  useEffect(() => {
    const cam = cameraOwn;
    if (!cam.isPerspectiveCamera) return;
    const saved = { fov: cam.fov, zoom: cam.zoom };
    return () => {
      // Aspect from the pane as it is NOW — it may have been resized while looking through.
      const { width, height } = paneRef.current;
      cam.fov = saved.fov; cam.zoom = saved.zoom;
      if (width > 0 && height > 0) cam.aspect = width / height;
      cam.updateProjectionMatrix();
    };
  }, [cameraOwn]);
  useFrame(({ camera, size }) => {
    const { position, quaternion } = cameraPose(calibration.rotation, calibration.translation as [number, number, number]);
    camera.position.set(position[0], position[1], position[2]);
    camera.quaternion.set(quaternion[0], quaternion[1], quaternion[2], quaternion[3]);
    camera.updateMatrixWorld(true);
    const [rw, rh] = calibration.imageSize;
    const m = glProjectionMatrix(calibration.intrinsics, calibration.imageSize, 0.05, 500);
    if (rw > 0 && rh > 0 && size.width > 0 && size.height > 0) {
      const rasterAR = rw / rh, viewAR = size.width / size.height;
      if (viewAR > rasterAR) { const s = rasterAR / viewAR; m[0] *= s; m[8] *= s; } // pane wider → fit height
      else { const s = viewAR / rasterAR; m[5] *= s; m[9] *= s; }                    // pane taller → fit width
    }
    camera.projectionMatrix.fromArray(m);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // Keep the camera's own FIELDS honest too. The matrix above is what draws, but anything that sizes
    // itself in screen space reads `fov` — TransformControls scales its gizmo by distance × tan(fov/2),
    // and with the orbit camera's fov left behind it drew a model's gizmo across the whole pane while
    // looking through a projector. m[5] = 1/tan(vfov/2) once refitted, so this is the fov the pane
    // actually shows. Fields only: updateProjectionMatrix() would rebuild the matrix from them and
    // throw away the principal point the projector's intrinsics carry.
    const cam = camera as THREE.PerspectiveCamera;
    if (cam.isPerspectiveCamera && m[5] > 0) {
      cam.fov = (2 * Math.atan(1 / m[5]) * 180) / Math.PI;
      cam.aspect = size.height > 0 ? size.width / size.height : cam.aspect;
      cam.zoom = 1;
    }
  });
  return null;
};

// The viewport's rate cap lives in FrameRateCap.tsx — SHARED with the calibrated projector's scene,
// which can saturate this machine the same way. Its own header carries the why and the vsync-rounding
// subtlety. What was measured HERE, for this Canvas:
//
// The throttle is exact: WebGPU presents fall linearly with the setting (60/s uncapped → 25/s at
// 10 fps; the 10-against-15 ratio came out 0.675 against a predicted 0.667) and the scene keeps
// animating at every step. But with the pane at 705x217 and the viewport already on WebGPU, capping did
// NOT measurably raise the engine's own rate: 20.4/20.6 fps uncapped against 21.2/24.0 capped is inside
// the run-to-run noise, and one pair of runs collapsed to 8.1 fps at BOTH settings. Read that as the
// WebGPU swap having already bought back what this would have. The lever still matters where the
// viewport is genuinely expensive — a maximized pane, a hiDPI panel, a machine forced onto WebGL —
// which is why it defaults to uncapped instead of guessing a value on the operator's behalf.

// The camera's door to the outside (services/viewBus.ts — the audience seat). Inside the Canvas because
// only here are the camera and OrbitControls (`makeDefault`, so `controls`) reachable.
const ViewBridge: React.FC = () => {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3; update?: () => void } | null;
  useEffect(() => registerView({
    capture: () => {
      const t = controls?.target;
      if (!t) return null;
      return { position: camera.position.toArray() as [number, number, number], target: t.toArray() as [number, number, number] };
    },
    apply: (v) => {
      camera.position.set(...v.position);
      controls?.target?.set(...v.target);
      controls?.update?.();
    },
  }), [camera, controls]);
  return null;
};

// The view keys (registry scope 'scene3d'). Module-level: the key listener attaches once.
const VIEW_KEYS: Array<[string, ViewKind]> = [
  ['scene3d.viewFront', 'front'], ['scene3d.viewBack', 'back'],
  ['scene3d.viewRight', 'right'], ['scene3d.viewLeft', 'left'],
  ['scene3d.viewTop', 'top'], ['scene3d.viewBottom', 'bottom'],
  ['scene3d.viewPersp', 'persp'],
];

// Carries the grid-space rotation (gridSpace.ts). Copied each frame from the module's quaternion rather
// than passed as a prop: it changes with the view, and a direct write keeps React out of it.
const GridPlaneGroup: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => (ref.current ? registerGridGroup(ref.current) : undefined), []);
  useFrame(() => { ref.current?.quaternion.copy(gridQuaternion()); });
  return <group ref={ref}>{children}</group>;
};

const AdaptiveClipping: React.FC<{ off?: boolean }> = ({ off }) => {
  useFrame(({ camera, controls }) => {
    if (off) return; // a projector view owns the projection matrix — see ProjectorView
    const cam = camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    // OrbitControls is `makeDefault`, so its target is the point the operator is working around —
    // a better reference than the origin, which they may have panned far away from.
    const target = (controls as { target?: THREE.Vector3 } | null)?.target;
    const d = Math.max(1e-5, target ? cam.position.distanceTo(target) : cam.position.length());
    const near = Math.min(NEAR_MAX, Math.max(NEAR_MIN, d * NEAR_FRAC));
    const far = Math.max(FAR_MIN, d * FAR_FRAC);
    // Only rebuild the projection matrix on a real change — this runs every frame.
    if (Math.abs(cam.near - near) > near * 0.02 || Math.abs(cam.far - far) > far * 0.02) {
      cam.near = near; cam.far = far; cam.updateProjectionMatrix();
    }
  });
  return null;
};

// `helpId` opts the tool into the rich help system: it spreads help() onto the host <button> and wraps
// it in a Tooltip (the button is a real DOM element, which is what Tooltip needs to clone + ref).
// OrbitControls button maps (see the OrbitControls mount), as three's MOUSE values — ROTATE 0, DOLLY 1,
// PAN 2 — because THREE is a type-only import here. -1 = that button does nothing to the camera.
const TOOL_MOUSE = { LEFT: 0 as THREE.MOUSE, MIDDLE: 1 as THREE.MOUSE, RIGHT: 2 as THREE.MOUSE };
const SELECT_MOUSE = { LEFT: -1 as THREE.MOUSE, MIDDLE: 2 as THREE.MOUSE, RIGHT: 0 as THREE.MOUSE };
const SELECT_MOUSE_FLAT = { LEFT: -1 as THREE.MOUSE, MIDDLE: 2 as THREE.MOUSE, RIGHT: 2 as THREE.MOUSE };   // a flat view never rotates

/** Object snaps: the button turns them on/off (O); the chevron opens the list of kinds. */
const OsnapControl: React.FC = () => {
  const os = useSyncExternalStore(subscribeOsnap, getOsnap);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [open]);
  return (
    <div ref={ref} className="relative flex items-center">
      <ToolBtn active={os.on} title={`Object snaps ${os.on ? 'on' : 'off'}${keyHint('scene3d.toggleOsnap')} — drag a selected object onto corners, edges, surfaces, centres, fixture ends; hold Alt to ignore`} helpId="scene3d.osnap" onClick={() => setOsnap({ on: !os.on })}>
        <Crosshair size={14} />
      </ToolBtn>
      <button
        onClick={() => setOpen((o) => !o)}
        title="Which object snaps are on"
        aria-expanded={open}
        className="ml-px px-0.5 py-1.5 rounded-sm text-fg-3 hover:text-fg-1"
      ><ChevronDown size={12} /></button>
      {open && (
        <div className="absolute left-0 top-full mt-1 z-30 min-w-[13rem] p-1 rounded-sm bg-surface-1 border border-line-2 shadow-lg">
          {OSNAP_KINDS.map((k) => (
            <label key={k} title={OSNAP_HINT[k]} className="flex items-center gap-2 px-1.5 py-1 rounded-sm text-micro text-fg-1 hover:bg-surface-2 cursor-pointer">
              <input type="checkbox" checked={os.kinds.includes(k)} onChange={() => toggleOsnapKind(k)} />
              <span className="w-12">{OSNAP_LABEL[k]}</span>
              <span className="text-fg-3 truncate">{OSNAP_HINT[k]}</span>
            </label>
          ))}
          <div className="my-1 h-px bg-line-1" />
          <label title="Dropped on a Face snap, a fixture or a screen also turns to lie flat against that surface, facing out" className="flex items-center gap-2 px-1.5 py-1 rounded-sm text-micro text-fg-1 hover:bg-surface-2 cursor-pointer">
            <input type="checkbox" checked={os.align} onChange={() => setOsnap({ align: !os.align })} />
            <span>Turn to face the surface</span>
          </label>
        </div>
      )}
    </div>
  );
};

const ToolBtn: React.FC<{ active: boolean; title: string; helpId?: string; onClick: () => void; children: React.ReactNode }> = ({ active, title, helpId, onClick, children }) => {
  const btn = (
    <button
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`p-1.5 rounded-sm border transition-colors ${active ? 'bg-accent/15 border-accent text-accent' : 'bg-surface-2 border-line-1 text-fg-2 hover:bg-surface-3 hover:text-fg-1'}`}
      {...(helpId ? help(helpId) : {})}
    >
      {children}
    </button>
  );
  return helpId ? <Tooltip id={helpId}>{btn}</Tooltip> : btn;
};

const Simulator3D: React.FC<Props> = ({
  fixtures, selectedFixtureId, selectedFixtureIds = [], scene3D = defaultScene3D(), modelUrls = {},
  selectedModelId = null,
  fixtureProfiles = EMPTY_PROFILES, onSelectFixture, onSelectFixtures, onSelectModel, onCommitFixture3D, onCommitModel, onModelNaturalSize, onRecordHistory, onSceneConfig,
  calibPickMode = false, onCalibPick, projectorCalibs = [], projectorRig, selectedProjectorId = null, onSelectProjector, onCommitProjector, activePicks = [], selectedPick = null, onSelectPick, onMovePick, onMovePickEnd,
  paused = false,
}) => {
  const [mode, setMode] = useState<Mode>('translate');
  // The MEASURE tool (Phase 3) — a mode beside the transform tools: it changes what a click does and
  // leaves the selection, the gizmo and the camera alone. See MeasureTool.tsx.
  const [measuring, setMeasuring] = useState(false);
  // E4a: the 3D view in its own ENGINE window (engineView.tsx / engine view3d.rs). Only with the native
  // engine running (`--native-engine`); closing the window from its title bar comes back as an event.
  const [engineView, setEngineView] = useState(false);
  const [engineAvailable, setEngineAvailable] = useState(false);
  // WHILE THE ENGINE'S WINDOW SHOWS THE SCENE, THIS VIEW STOPS DRAWING (D0 bench, 2026-11-27 —
  // plans/engine-optimisation-and-deferred-3d.md "What is NOT in this plan"). It kept drawing the same rig
  // behind the engine window: 52–63 % of a core and most of the machine's GPU with 100 heads, against the
  // engine's 1–10 % for the window that was actually being looked at. Paused exactly as a hidden context
  // pauses it (frameloop 'never'; nothing unmounts — the lazy-but-sticky rule), and the engine link keeps
  // working: EngineViewLink runs on a timer, not useFrame, and buildScene refreshes the world matrices
  // itself. `drawHereToo` is the operator's way back, for content the engine does not draw yet, or for
  // calibration picks in this view; it lasts until the engine window closes.
  const [drawHereToo, setDrawHereToo] = useState(false);
  // G1-3c: a scan tool is asking for a point (services/pointPick.ts) — the engine window's handles hide meanwhile.
  const picking = useSyncExternalStore(pointPick.subscribe, () => !!pointPick.current());
  useEffect(() => { if (!engineView) setDrawHereToo(false); }, [engineView]);
  // P3: the HDRI environment's prefiltered atlas for the engine window — made once per panorama (envAtlas.ts) while
  // the window is open; until it is ready the engine keeps its studio room.
  const envPath = scene3D.environmentMap?.path ?? '';
  const [envAtlas, setEnvAtlas] = useState<{ path: string; file: string } | null>(null);
  useEffect(() => {
    if (!engineView || !envPath) return;
    let live = true;
    void envAtlasFile(envPath).then((file) => { if (live && file) setEnvAtlas({ path: envPath, file }); });
    return () => { live = false; };
  }, [engineView, envPath]);
  // P5: and its bright part lifted out as lights (envAtlas.ts liftSuns) — the engine casts their shadows with rays,
  // lighting with what is left. Made after the full atlas (the backdrop's), so the panorama lights at once.
  const [envRest, setEnvRest] = useState<{ path: string; file: string; suns: EnvSun[] } | null>(null);
  useEffect(() => {
    if (!engineView || !envPath || envAtlas?.path !== envPath) return;
    let live = true;
    void envRestAtlas(envPath).then((r) => { if (live && r) setEnvRest({ path: envPath, ...r }); });
    return () => { live = false; };
  }, [engineView, envPath, envAtlas?.path]);
  const engineCovers = engineView && !drawHereToo;
  useEffect(() => {
    let alive = true;
    void window.artlux?.nativeEngineEnabled?.().then((v) => { if (alive) setEngineAvailable(!!v); }, () => {});
    const off = window.artlux?.onNativeEngineView3dClosed?.(() => setEngineView(false));
    return () => { alive = false; off?.(); };
  }, []);
  // E4b: a click in the engine's window selects HERE — the editor owns the selection, and everything that
  // follows it (inspector, channel strip, the beams' full diagram, the engine window's own highlight, which
  // comes back with the scene) follows from this one call. The same rules as a click in this view: a fixture
  // replaces the selection, Shift / Ctrl toggles it in or out, empty space clears it (and the model selection,
  // as onPointerMissed does).
  // E4b: a drag on the engine window's move gizmo — applied by engineView.applyEngineGizmo through this view's
  // own gizmo maths, preview, undo and commit. Refs, because the listener lives for the component's life.
  const gizmoRef = useRef({ fixtures: [] as Fixture[], mode: 'translate' as string, space: 'world' as 'world' | 'local', activeId: selectedFixtureId, onRecordHistory, onCommitFixture3D,
    model: null as SceneModel | null, onCommitModel });
  useEffect(() => window.artlux?.onNativeEngineView3dGizmo?.((phase, gesture) => {
    const g = gizmoRef.current;
    // A selected venue model's handles first (the fixture gizmo is empty while a model is selected).
    if (g.model && g.onCommitModel && applyEngineModelGizmo(phase, gesture, { model: g.model, onRecordHistory: g.onRecordHistory ?? (() => {}), onCommit: g.onCommitModel })) return;
    if (!g.onCommitFixture3D) return;
    applyEngineGizmo(phase, gesture, { fixtures: g.fixtures, mode: g.mode, space: g.space, activeId: g.activeId, onRecordHistory: g.onRecordHistory ?? (() => {}), onCommit: g.onCommitFixture3D });
  }), []);
  // D4d-2: Ctrl+Alt+Q pressed in the engine's window flips THIS view's layout — one state; the window follows it.
  useEffect(() => window.artlux?.onNativeEngineView3dLayout?.(() => setLayout(getLayout() === 'quad' ? 'single' : 'quad')), []);
  const pickRef = useRef({ selectedFixtureIds, onSelectFixture, onSelectFixtures, onSelectModel });
  pickRef.current = { selectedFixtureIds, onSelectFixture, onSelectFixtures, onSelectModel };
  // G1-3d: a handle the editor gave the engine's window (a crop box face), dragged THERE — driven here (dragHandles.ts).
  useEffect(() => window.artlux?.onNativeEngineView3dHandle?.((phase, id, o, d) => {
    const h = dragHandles.get(id);
    if (!h) return;
    if (phase === 'end') h.end(); else if (o && d) (phase === 'start' ? h.start : h.move)({ o, d });
  }), []);
  useEffect(() => window.artlux?.onNativeEngineView3dPick?.((id, add, model, point) => {
    const p = pickRef.current;
    // G1-3c: a Scan-card tool asking for a point takes a click in the ENGINE's window too (the owner could not pick in
    // the detached view, 2026-12-02) — the engine says where the ray met the scan's splats or a venue mesh. While a tool
    // asks, a click never changes the selection (a miss waits, as in this view).
    if (pointPick.current()) {
      if (point) pointPick.takeWorld(point.model, point.scan ? 'splat' : 'mesh', point.world);
      return;
    }
    // A venue model or screen: the editor's model selection (which clears the fixtures, as a click on a model
    // in this view does — ModelObject / PlaneObject onSelect).
    if (!id && model) { p.onSelectModel?.(model); return; }
    if (!id) { if (!add) { p.onSelectFixture(''); p.onSelectModel?.(null); } return; }
    if (add && p.onSelectFixtures) {
      const cur = p.selectedFixtureIds;
      p.onSelectFixtures(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
    } else {
      p.onSelectFixture(id);
      p.onSelectModel?.(null);
    }
  }), []);
  // The engine composites a timeline layer's hidden surface only for a view that shows it — its 3D window's screens
  // bound to a layer among them (engineView.buildScene names that surface; without it they drew black).
  useEffect(() => { nativeLink.setEngineViewOpen(engineView); return () => nativeLink.setEngineViewOpen(false); }, [engineView]);
  const toggleEngineView = useCallback(() => {
    setEngineView((on) => {
      const next = !on;
      window.artlux?.nativeEngineView3d?.(next, next ? currentEditorCamera() : null);
      return next;
    });
  }, []);
  // ── TOOL KEYS ─────────────────────────────────────────────────────────────────────────────
  // W/E/R/Q, scoped to this viewport by HOVER — the same gate the timeline uses, and the only one
  // available here: the canvas is not a focusable element and clicking it is a selection gesture, so
  // there is nothing to focus. Hover is tracked on a ref rather than in state because a bare pointer
  // crossing must not re-render a tree that owns a WebGL context.
  //
  // These are single unmodified letters, which is only safe because of the scope: bare W/E/R/Q are
  // free everywhere else in the app, and both this and the timeline's block bail out while an input is
  // focused, so typing a fixture name never reaches here.
  const hovered = useRef(false);
  // What the key handler needs to read at press time. Mirrored into a ref, not closed over: the
  // listener attaches once (a re-registering window listener per render is its own bug), and a nudge
  // has to act on the CURRENT selection and step, not the ones that existed when it mounted.
  const keyCtx = useRef<{
    fixtures: Fixture[]; mode: Mode; step: number;
    commit: Props['onCommitFixture3D']; record: () => void;
  }>({ fixtures: [], mode: 'translate', step: 0.01, commit: () => {}, record: () => {} });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!hovered.current) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (keymap.matches(e, 'scene3d.modeTranslate')) setMode('translate');
      else if (keymap.matches(e, 'scene3d.modeRotate')) setMode('rotate');
      else if (keymap.matches(e, 'scene3d.modeScale')) setMode('scale');
      else if (keymap.matches(e, 'scene3d.modeSelect')) setMode('select');
      else if (keymap.matches(e, 'scene3d.gizmoSpace')) setGizmoSpace(getGizmoSpace() === 'world' ? 'local' : 'world');
      else if (keymap.matches(e, 'scene3d.toggleSnap')) setSnap({ on: !getSnap().on });
      else if (keymap.matches(e, 'scene3d.toggleOsnap')) setOsnap({ on: !getOsnap().on });
      else if (keymap.matches(e, 'scene3d.measure')) setMeasuring((m) => !m);
      // VIEWS (3d-workbench Phase 1) — Blender's numpad layout; Ctrl gives the opposite side.
      else if (VIEW_KEYS.some(([id, v]) => keymap.matches(e, id) && (setView(v), true))) e.preventDefault();
      else if (keymap.matches(e, 'scene3d.zoomExtents')) { e.preventDefault(); requestFrame('extents'); }
      else if (keymap.matches(e, 'scene3d.zoomSelected')) { e.preventDefault(); requestFrame('selected'); }
      else if (keymap.matches(e, 'scene3d.toggleRendered')) { e.preventDefault(); toggleRendered(); }
      else if (keymap.matches(e, 'scene3d.cycleDisplay')) { e.preventDefault(); cycleDisplayMode(); }
      else if (keymap.matches(e, 'scene3d.toggleQuad')) { e.preventDefault(); setLayout(getLayout() === 'quad' ? 'single' : 'quad'); }
      else {
        // NUDGE. One press = one commit and one history entry, exactly like the projector's warp
        // nudge — holding a key repeats, and each repeat is its own undo step, which is the behaviour
        // an operator can predict without being told.
        const dirs: Array<[string, NudgeDir]> = [
          ['scene3d.nudgeLeft', 'left'], ['scene3d.nudgeRight', 'right'],
          ['scene3d.nudgeFwd', 'fwd'], ['scene3d.nudgeBack', 'back'],
          ['scene3d.nudgeUp', 'up'], ['scene3d.nudgeDown', 'down'],
        ];
        // Shift/Alt are ORTHOGONAL step modifiers, not part of the binding, so match with any leading
        // modifier stripped — the same trick the timeline's ripple-delete uses.
        const chord = eventToChord(e).replace(/^(?:Shift|Alt)\+/, '');
        const hit = dirs.find(([id]) => keymap.resolve(id).includes(chord));
        if (!hit) return;
        const c = keyCtx.current;
        if (c.mode === 'select' || !c.fixtures.length) return;
        const updates = nudgeUpdates(
          c.fixtures, hit[1], nudgeStep(c.step, e), c.mode, getViewerCamera(),
        );
        if (!updates.length) return;   // e.g. PageUp in rotate mode — no meaning, so no keystroke eaten
        e.preventDefault();            // arrows would otherwise scroll the workspace behind the canvas
        c.record();
        c.commit(updates);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Per-machine render scale (Preferences › GPU rendering). Subscribed here rather than passed down,
  // so a slider drag re-renders this component and nothing else — see services/scene3dQuality.
  const renderScale = useRenderScale();
  const maxFps = useMaxFps();
  // Which axes the gizmo handles follow. Per-machine (see scene3dQuality) — a grip preference, not
  // anything about the show, so it must not travel inside a project.
  const gizmoSpace = useGizmoSpace();
  const snap = useSnap();
  // The renderer is built ONCE, at Canvas mount. Memoized with no deps on purpose: r3f only reads `gl`
  // when it has no renderer yet, and handing it a new factory later would do nothing but churn.
  const [glFallback, setGlFallback] = useState<string | null>(null);
  const glConfig = useMemo(() => glProp(setGlFallback), []);
  const webgpuSpike = useMemo(() => wantsWebGPU(), []);
  // ── A LOST GPU DEVICE REMOUNTS THE CANVAS ──────────────────────────────────────────────────
  // A renderer cannot move to a new device, so after a GPU-process crash this viewport stayed black
  // until the window reloaded (measured 2026-10-24). A new <Canvas> key builds a fresh renderer on a
  // fresh device through the same factory. Deferred until the pane is VISIBLE: mounting r3f at 0x0
  // leaves its raycaster dead (the lazy-but-sticky rule), and a hidden pane loses nothing by waiting.
  // Still ONE scene: the key swap unmounts the old canvas before the new one mounts.
  const [glEpoch, setGlEpoch] = useState(0);
  const [glLost, setGlLost] = useState(false);
  useEffect(() => {
    const on = () => setGlLost(true);
    window.addEventListener(SCENE3D_LOST_EVENT, on);
    return () => window.removeEventListener(SCENE3D_LOST_EVENT, on);
  }, []);
  useEffect(() => {
    if (!glLost || paused) return;
    const t = setTimeout(() => { setGlLost(false); setGlEpoch((e) => e + 1); }, 600); // let the GPU process come back
    return () => clearTimeout(t);
  }, [glLost, paused]);
  // Leaving pick mode drops the snap preview. It lives outside React (pointer-rate channel), so
  // unmounting SnapCursor would otherwise leave a stale vertex behind for the next session.
  useEffect(() => { if (!calibPickMode) setSnapHover(null); return () => setSnapHover(null); }, [calibPickMode]);
  // ── DRAG-A-PICK ───────────────────────────────────────────────────────────────────────────
  // Direct manipulation of a calibration anchor: press ON its marker and drag across the venue —
  // the pick follows the snap-hover position (vertex-snapped, same preview as placing). Grabbing
  // the marker IS the consent, so this needs no armed mode (the trap was selection-implies-move,
  // not drag-implies-move). Orbit is suspended for the gesture; pointerup anywhere ends it.
  const [dragPick, setDragPick] = useState<number | null>(null);
  useEffect(() => {
    if (dragPick == null) return;
    const up = () => { setDragPick(null); onMovePickEnd?.(); };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragPick]);
  useEffect(() => { if (!calibPickMode) setDragPick(null); }, [calibPickMode]);
  // ── CLICK-TO-PLACE ────────────────────────────────────────────────────────────────────────
  // Armed from outside (adding a light from the library), consumed by one click on the pick plane.
  // Subscribed rather than read as a prop so arming does not re-render App and the whole 3D tree.
  const [placing, setPlacing] = useState(placement.get());
  useEffect(() => placement.subscribe(setPlacing), []);
  // Escape cancels — the same key that closes every other transient mode in the app. Bound only
  // while armed, so it never competes with anything else for the key.
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') placement.disarm(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing]);
  const place = useCallback((p: Vec3) => {
    const req = placement.consume();
    if (!req) return;
    onRecordHistory();
    onCommitFixture3D([{ id: req.fixtureId, position3D: p }]);
  }, [onCommitFixture3D, onRecordHistory]);
  // The live marquee rectangle, in CSS pixels relative to the canvas. Drawn as a DOM overlay rather
  // than in the scene: it is screen-space chrome, and painting it in 3D would put it behind geometry.
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  // The gizmo drives the WHOLE selection. `selectedModelId` still wins — Simulator3D gates the
  // fixture gizmo on it so the two never fight over the same handles.
  const gizmoFixtures = useMemo(
    () => (selectedModelId ? [] : fixtures.filter(f => selectedFixtureIds.includes(f.id) || f.id === selectedFixtureId)),
    [selectedModelId, fixtures, selectedFixtureIds, selectedFixtureId],
  );
  const selectionCount = gizmoFixtures.length;
  gizmoRef.current = { fixtures: gizmoFixtures, mode, space: gizmoSpace, activeId: selectedFixtureId, onRecordHistory, onCommitFixture3D,
    model: selectedModelId ? (scene3D.models ?? []).find((m) => m.id === selectedModelId) ?? null : null, onCommitModel };
  // ⚠ InstancedLeds and FixtureLights still receive the FULL list: they index the canonical pixel
  // buffer by cumulative ledCount, so handing them a filtered array would silently misalign every
  // fixture after the first profiled one. Only the BODY is split.
  // ⚠ This deliberately keeps 'light-unresolved' OUT of the mover renderers AND out of here, so a
  // light we cannot describe is drawn by neither path rather than as a stray LED sphere — the two
  // predicates used to disagree about exactly that case. (Its buffer slot is untouched — see above.)
  const pixelFixtures = useMemo(
    () => fixtures.filter(f => lightState(f, fixtureProfiles) === 'pixel'),
    [fixtures, fixtureProfiles]);
  // Fixtures whose GDTF meshes turned out to be unusable. Held here rather than inside GdtfFixture so
  // the fallback is decided ONCE per fixture and the procedural body takes over cleanly.
  const [meshFailed, setMeshFailed] = useState<Set<string>>(() => new Set());
  const onMeshUnavailable = useCallback((id: string) => {
    setMeshFailed(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);
  // A profiled fixture is drawn from its REAL GDTF geometry when it has some, and from the
  // procedural base/yoke/head otherwise — which stays the permanent fallback, because a rig always
  // contains a fixture nobody has a GDTF for.
  const gdtfFixtures = useMemo(() => fixtures.filter((f) => {
    const p = profileOf(f, fixtureProfiles);
    return !!p?.geometry?.nodes.length && !meshFailed.has(f.id);
  }), [fixtures, fixtureProfiles, meshFailed]);
  const proceduralFixtures = useMemo(
    () => fixtures.filter(f => !gdtfFixtures.includes(f)),
    [fixtures, gdtfFixtures],
  );
  // ArtLux Calibrator's FOCUS (calibSession): the focused projector's frustum in the accent, the others
  // grey — the design's "one projector in focus". Null (the combined app, or nothing picked) keeps every
  // frustum the colour it has always had.
  const focusedProjector = useSyncExternalStore(calibSession.subscribeFocus, calibSession.getFocus);
  // The stored projector viewpoint (Scene3D.viewFrom), resolved against the calibrated outputs. A
  // saved id whose output was un-calibrated or deleted simply falls back to the editor camera rather
  // than freezing the view — the selector then shows "Editor camera" and the scene is orbitable again.
  const viewFrom = useMemo(
    () => (scene3D.viewFrom ? projectorCalibs.find((p) => p.surfaceId === scene3D.viewFrom) ?? null : null),
    [scene3D.viewFrom, projectorCalibs]);
  // THE VIEW (services/view3d — Top, Front…, plans/3d-workbench.md Phase 1). Looking through a calibrated
  // projector drives the camera from the calibration, so it wins: an ortho choice waits underneath and
  // comes back when the look-through ends.
  const chosenView = useSyncExternalStore(subscribeView, getView);
  // FOUR VIEWS (Phase 2): the working pane is the perspective camera; the flat panes have their own.
  // A projector look-through owns the camera, so it keeps one view.
  const layout = useSyncExternalStore(subscribeLayout, getLayout);
  const quad = layout === 'quad' && !viewFrom;
  const activePane = useSyncExternalStore(subscribeActivePane, getActivePane);
  const shownView: ViewKind = viewFrom || quad ? 'persp' : chosenView;
  const ortho = isOrtho(shownView);
  // The ruler lies on the plane the view looks at (Front → the XY wall plane…), before the grid solves.
  useLayoutEffect(() => { setGridPlane(shownView); }, [shownView]);
  // NAMED VIEWS (3d-workbench Phase 1, item 5) — saved in the project (Scene3D.views), picked from the
  // same select as the standard views. Saving is a document edit, so it is one undo step.
  const prompt = usePrompt();
  const savedViews = scene3D.views ?? [];
  // How the venue is drawn (item 6): Shaded / Wireframe / X-ray. Fixtures always draw as they are.
  const displayMode = useSyncExternalStore(subscribeDisplayMode, getDisplayMode);
  const { on: lightOn, night } = useLightView();
  // With the last projector its button goes too, so the scene must not stay dark.
  const nightOn = night && !!projectorRig?.projectors.length;
  const onPickView = async (value: string) => {
    if (value === '__save') {
      const pose = capturePose();
      if (!pose || !onSceneConfig) return;
      const name = await prompt({ title: 'Save view', initial: nextNumberedName('View', savedViews), confirmLabel: 'Save' });
      if (!name) return;
      const id = `view_${Date.now().toString(36)}`;
      onSceneConfig({ views: [...savedViews, { id, name, ...pose }] });
      return;
    }
    if (value.startsWith('named:')) {
      const v = savedViews.find((x) => x.id === value.slice(6));
      if (v) applyPose(v);
      return;
    }
    setView(value as ViewKind);
  };
  // Model gizmos only understand the three transform modes. 'select' is a fixture-marquee tool, so
  // models fall back to translate rather than the mode type leaking into their props.
  const transformMode = mode === 'select' ? 'translate' : mode;
  // Refresh what the key handler reads. The nudge step is the SNAP step when snapping is on, so the
  // header's one control governs both ways of moving a fixture exactly; with the magnet off it falls
  // back to a fine 10 mm / 1°, which is a nudge rather than a jump.
  keyCtx.current = {
    fixtures: gizmoFixtures,
    mode,
    step: mode === 'rotate' ? (snap.on ? snap.rotate : 1) : (snap.on ? snap.move : 0.01),
    commit: onCommitFixture3D,
    record: onRecordHistory,
  };
  // Resolve any LIVE projected-mapping source (a model's uvProjFrom → that projector's solved matrix)
  // before rendering. The same call runs at App's scene push for the projector windows, so the editor
  // and the wall are driven by one function rather than two implementations of the same matrix.
  // VP3-1: a model projected from a TRACKED CAMERA (uvProjFrom 'vp:<id>') re-aims from the camera's last known pose.
  // The VP store notifies at most ~4 Hz, and this view subscribes to it ONLY while some model follows a camera, so a
  // project without VP never re-renders for it. (The native engine follows the tracker itself, at its own rate.)
  const vpDoc = useDocSlice('vp');
  const follows = useMemo(() => !!scene3D.models?.some((m) => vpFollowOf(m) || vpUnderOf(m)), [scene3D.models]);
  const vpRev = useSyncExternalStore(vpStore.subscribe, () => (follows ? vpStore.getRev() : 0));
  const models: SceneModel[] = useMemo(
    // UX6: Shoot mode's Hide inner (vpHideInner — live, never saved), before the projections are resolved.
    () => resolveVpProjectedScene(resolveProjectedScene(vpHideInner(scene3D, vpStore.hiddenInnerSet()), projectorCalibs), vpDoc, vpStore.pose).models ?? [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vpRev is the pose clock: vpStore.pose reads the newest pose
    [scene3D, projectorCalibs, vpDoc, vpRev]);
  // Does the venue want SIMULATED fixture lighting at all? Absent gain means 1 (the historical
  // default), so only an explicit 0 turns the real lights off — see the two mount sites below.
  // Rendered (the lighting-simulation look) always lights the room from the rig — that is its purpose
  // — at the authored gain, or 1 when the scene had it at 0. See RenderedMode.tsx.
  const renderedLook = displayMode === 'rendered' && !quad;
  const backdropGizmo = useBackdropGizmo();
  const venueLit = renderedLook || (scene3D.lightIntensity ?? 1) > 0;
  const lightGain = renderedLook ? Math.max(1, scene3D.lightIntensity ?? 1) * RENDERED_LIGHT_GAIN : scene3D.lightIntensity;

  // THE ENGINE'S LOOK for its 3D window: the scene's half (engineView.sceneBeams — shared with VP3-4's Full-look Virtual
  // camera, which builds it with no component mounted) in the editor's look, plus the editor's half.
  const engineBeams = (look: boolean): EngineBeams => ({
    ...sceneBeams(scene3D, fixtureProfiles, look,
      engineEnvMap(scene3D, envPath && envAtlas?.path === envPath ? envAtlas.file : null, envRest?.path === envPath ? envRest : null)),
    quad,
    selected: selectedFixtureIds,
    grid: scene3D.gridVisible !== false,
    gridLabels: scene3D.gridLabels !== false,
    gizmo: { fixtures: gizmoFixtures, mode, space: gizmoSpace, activeId: selectedFixtureId, snap },
    selectedModel: selectedModelId ?? null,
    // G1-3c: no model handles in the engine's window while a scan tool asks for points — as in this view
    // (SplatObject / ModelObject hide theirs): a click on them would grab the gizmo instead of picking.
    model: selectedModelId && !picking ? (scene3D.models ?? []).find((m) => m.id === selectedModelId) ?? null : null,
    modelMode: transformMode,
  });

  return (
    <div
      className="flex flex-col w-full h-full bg-surface-0"
      // The tool keys above answer only while the pointer is over this viewport. Ref writes, not state.
      onPointerEnter={() => { hovered.current = true; }}
      onPointerLeave={() => { hovered.current = false; }}
    >
      {/* Docked viewport header — transform-mode tools live in reserved chrome, not over the canvas
          (Houdini-style). The 3D view below renders clean with nothing painted on top. */}
      <div className="h-9 shrink-0 flex items-center gap-1 px-2 bg-surface-1 border-b border-line-1">
        {/* The key in each tooltip is READ FROM THE KEYMAP, never spelled out here. A hardcoded "(W)"
            is how these tooltips came to promise four keys that nothing was listening for, and it
            would go wrong a second way now that they are rebindable. */}
        <ToolBtn active={mode === 'translate'} title={`Move${keyHint('scene3d.modeTranslate')}`} helpId="scene3d.gizmo-translate" onClick={() => setMode('translate')}><Move3d size={14} /></ToolBtn>
        <ToolBtn active={mode === 'rotate'} title={`Rotate${keyHint('scene3d.modeRotate')}`} helpId="scene3d.gizmo-rotate" onClick={() => setMode('rotate')}><Rotate3d size={14} /></ToolBtn>
        <ToolBtn active={mode === 'scale'} title={`Scale${keyHint('scene3d.modeScale')}`} helpId="scene3d.gizmo-scale" onClick={() => setMode('scale')}><Maximize size={14} /></ToolBtn>
        {/* WORLD ⇄ OBJECT. Not a ToolBtn pair: this is one setting with two states, and the label is
            the state it is IN — a rigger reads "Object" and knows the handles are on the fixture.
            Only the axes change; the pivot stays on the middle of the selection (see FixtureGizmo). */}
        <ToolBtn
          active={gizmoSpace === 'local'}
          title={`Handle axes: ${gizmoSpace === 'local' ? 'the selected fixture\'s own' : "the room's"}${keyHint('scene3d.gizmoSpace')} — the pivot stays on the selection's centre either way`}
          helpId="scene3d.gizmo-space"
          onClick={() => setGizmoSpace(gizmoSpace === 'local' ? 'world' : 'local')}
        >
          {gizmoSpace === 'local' ? <Box size={14} /> : <Globe size={14} />}
        </ToolBtn>
        <span className="text-micro text-fg-3 -ml-0.5 mr-0.5 select-none">{gizmoSpace === 'local' ? 'Object' : 'World'}</span>
        <div className="w-px h-4 bg-line-1 mx-1" />
        {/* SNAP — a magnet and the step for whichever gesture is armed. The step select follows the
            mode rather than showing three of them: only one can apply to the drag you are about to
            make, and a header is not a preferences page. */}
        <ToolBtn
          active={snap.on}
          title={`Snap ${snap.on ? 'on' : 'off'}${keyHint('scene3d.toggleSnap')} — hold Ctrl during a drag to invert it`}
          helpId="scene3d.gizmo-snap"
          onClick={() => setSnap({ on: !snap.on })}
        >
          <Magnet size={14} />
        </ToolBtn>
        <select
          value={String(mode === 'rotate' ? snap.rotate : mode === 'scale' ? snap.scale : snap.move)}
          onChange={(e) => setSnap(
            mode === 'rotate' ? { rotate: Number(e.target.value) }
              : mode === 'scale' ? { scale: Number(e.target.value) }
                : { move: Number(e.target.value) },
          )}
          title="Step a snapped drag — and an arrow-key nudge — lands on"
          className={`bg-surface-0 border rounded px-1 py-0.5 text-micro focus:outline-none ${snap.on ? 'border-line-2 text-fg-1' : 'border-line-1 text-fg-3'}`}
        >
          {mode === 'rotate'
            ? SNAP_ROTATE_CHOICES.map((v) => <option key={v} value={v}>{v}°</option>)
            : mode === 'scale'
              ? SNAP_SCALE_CHOICES.map((v) => <option key={v} value={v}>{v}×</option>)
              : SNAP_MOVE_CHOICES.map((v) => <option key={v} value={v}>{v < 1 ? `${v * 1000} mm` : `${v} m`}</option>)}
        </select>
        {/* OBJECT SNAPS (Phase 3) — on/off, and a menu of which ones. A popover, not a second strip:
            the header must not grow. */}
        <OsnapControl />
        <ToolBtn active={engineView} title={engineAvailable
            ? `${engineView ? 'Close' : 'Open'} the 3D view in its own window — drawn by the native engine, so it can go on any screen at full speed; orbit / pan / zoom with the mouse in that window`
            : `The 3D view in its own window needs the native engine — ${/win/i.test(navigator.platform) ? 'turn it on in Preferences ▸ Engine (from the next start)' : 'it runs on Windows only'}`}
          helpId="scene3d.engine-view" onClick={() => { if (engineAvailable) toggleEngineView(); }}><AppWindow size={14} /></ToolBtn>
        <ToolBtn active={measuring} title={`Measure${keyHint('scene3d.measure')} — click two points: distance, X / Y / Z and the angle from level. Snaps to corners, edges, surfaces and fixture ends; Esc clears`} helpId="scene3d.measure" onClick={() => setMeasuring((m) => !m)}><Ruler size={14} /></ToolBtn>
        <div className="w-px h-4 bg-line-1 mx-1" />
        <ToolBtn active={mode === 'select'} title={`Box select${keyHint('scene3d.modeSelect')} — drag to select fixtures; hold Shift to add; right-drag orbits`} helpId="scene3d.gizmo-select" onClick={() => setMode('select')}><BoxSelect size={14} /></ToolBtn>
        <div className="w-px h-4 bg-line-1 mx-1" />
        {/* ONE VIEW ⇄ FOUR (Phase 2) — Rhino's Top / Perspective / Front / Right. Per machine. */}
        <ToolBtn active={quad} title={`${quad ? 'Back to one view' : 'Four views — Top, Perspective, Front, Right'}${keyHint('scene3d.toggleQuad')}`} helpId="scene3d.layout" onClick={() => setLayout(layout === 'quad' ? 'single' : 'quad')}><LayoutGrid size={14} /></ToolBtn>
        {/* THE VIEW. One compact select rather than seven buttons — the header must not grow (36 px,
            gizmo-precision constraint) — and the keys are the fast way (numpad 1/3/7, Ctrl = opposite). */}
        <Tooltip id="scene3d.view">
          <select
            value={shownView}
            disabled={!!viewFrom || quad}
            onChange={(e) => { void onPickView(e.target.value); }}
            title={viewFrom ? 'Looking through a projector — choose "Editor camera" to pick a view' : 'View — numpad 1 Front · 3 Right · 7 Top (Ctrl = opposite side) · 5 Perspective'}
            className={`bg-surface-0 border rounded px-1 py-0.5 text-micro focus:outline-none disabled:opacity-40 ${ortho ? 'border-accent text-fg-1' : 'border-line-1 text-fg-2'}`}
            {...help('scene3d.view')}
          >
            {VIEW_ORDER.map((v) => <option key={v} value={v}>{viewLabel(v)}</option>)}
            {savedViews.length > 0 && (
              <optgroup label="Saved views">
                {savedViews.map((v) => <option key={v.id} value={`named:${v.id}`}>{v.name}</option>)}
              </optgroup>
            )}
            {onSceneConfig && <option value="__save">Save current view…</option>}
          </select>
        </Tooltip>
        {/* DISPLAY MODE — the label is the mode it is IN, like World/Object; a click (or the key) steps on. */}
        <ToolBtn active={displayMode !== 'shaded'} title={`Venue display: ${displayLabel(displayMode)}${keyHint('scene3d.cycleDisplay')} — Shaded → Wireframe → X-ray (models and screens only; fixtures always draw)`} helpId="scene3d.display-mode" onClick={cycleDisplayMode}><Cuboid size={14} /></ToolBtn>
        <span className="text-micro text-fg-3 -ml-0.5 mr-0.5 select-none">{displayLabel(displayMode)}</span>
        {/* RENDERED — the lighting-simulation look, its own toggle (it was unfindable as a 4th cycle step). */}
        <ToolBtn active={displayMode === 'rendered'} title={`Rendered look${keyHint('scene3d.toggleRendered')} — solid beams to the floor, pools of light, shadows and glow, for lighting simulation (colours are tone-mapped: use Shaded to judge content). One view, WebGPU`} helpId="scene3d.rendered" onClick={toggleRendered}><Sparkles size={14} /></ToolBtn>
        {/* LIGHT — only once a projector stands in the scene: without one it would show a black room. */}
        {!!projectorRig?.projectors.length && <ToolBtn active={lightOn} title="Light view: how much light the placed projectors put on each surface, in lux. Point at a surface to read it" helpId="scene3d.light-view" onClick={() => setLightView({ on: !lightOn })}><Sun size={14} /></ToolBtn>}
        {!!projectorRig?.projectors.length && <ToolBtn active={nightOn} title="Night view: switches the 3D view's own light off, so the projected pictures look as they do in a dark place. Hides the outlines of the beams, except the selected projector's" helpId="scene3d.night-view" onClick={() => setLightView({ night: !night })}><Moon size={14} /></ToolBtn>}
        <ToolBtn active={false} title={`Zoom extents${keyHint('scene3d.zoomExtents')} — frame every model and fixture (zoom to the selection: ${keymap.resolve('scene3d.zoomSelected').map(formatChord).join(' / ')})`} helpId="scene3d.zoom-extents" onClick={() => requestFrame('extents')}><Scan size={14} /></ToolBtn>
        {/* LOOK THROUGH A PROJECTOR. Only calibrated outputs can offer a viewpoint, so the control
            appears once one exists rather than sitting there empty. The choice is stored on the
            scene (Scene3D.viewFrom), so it is still the view you left when the project reopens. */}
        {projectorCalibs.length > 0 && (
          <>
            <div className="w-px h-4 bg-line-1 mx-1" />
            <Video size={13} className={viewFrom ? 'text-accent' : 'text-fg-3'} />
            <select
              value={viewFrom?.surfaceId ?? ''}
              onChange={(e) => onSceneConfig?.({ viewFrom: e.target.value || undefined })}
              title="Render the scene from a calibrated projector's own viewpoint"
              className={`bg-surface-0 border rounded px-1 py-0.5 text-micro focus:outline-none ${viewFrom ? 'border-accent text-fg-1' : 'border-line-1 text-fg-2'}`}
            >
              <option value="">Editor camera</option>
              {projectorCalibs.map((p) => <option key={p.surfaceId} value={p.surfaceId}>{p.name ?? 'Projector'}</option>)}
            </select>
          </>
        )}
        {selectionCount > 1 && (
          <span className="ml-2 text-mini text-fg-3 tabular-nums">{selectionCount} selected</span>
        )}
        {/* The live drag readout. Pushed right by its own `ml-auto`; empty (and so invisible) between
            gestures. It writes its own text node — see GizmoReadout on why it must not re-render. */}
        {!placing && !calibPickMode && <GizmoReadout />}
        {/* AN ARMED MODE WITH NO INDICATOR IS A TRAP: the next click would do something the operator
            has forgotten they asked for. Says what is being placed and how to get out. */}
        {placing && (
          <div className="ml-auto flex items-center gap-2 text-mini">
            <span className="text-accent">Click the floor to place <strong>{placing.label}</strong></span>
            <button
              onClick={() => placement.disarm()}
              className="px-1.5 py-0.5 rounded-sm border border-line-1 bg-surface-2 text-fg-2 hover:text-fg-1"
            >Esc to cancel</button>
          </div>
        )}
        {/* Calibration picking is an armed mode too, and snapping silently moves the point you clicked
            — so both have to be on screen. Same rule as `placing` above. */}
        {calibPickMode && !placing && (
          // ONE LINE, TRUNCATED: the header is a fixed-height toolbar, and in a narrow viewport (ArtLux
          // Calibrator's centre pane between two columns) the wrapped hint spilled over the 3D view.
          // The full sentence stays in the tooltip.
          <div className="ml-auto min-w-0 flex items-center gap-1.5 text-mini text-fg-3 whitespace-nowrap"
            title="Click the model to place an anchor · the amber dot is the vertex it will snap to — solid means it captures the click · hold Alt for the exact surface point">
            <span className="text-accent shrink-0">Click the model to place an anchor</span>
            <span className="truncate">· the <span style={{ color: '#ffd400' }}>amber dot</span> is the vertex it will snap to — solid means it captures the click · hold <strong>Alt</strong> for the exact surface point</span>
          </div>
        )}
      </div>

      {/* Canvas region — fills the pane below the header. The inspector overlays only this area.
          `min-h-0` is load-bearing: a flex child's min-height defaults to its CONTENT, and the content
          is a canvas r3f sized in pixels from this very box. Once the pane had been tall (the Calib
          context's 772 px), the canvas held the box at that height after the pane shrank — the slot
          clipped the overflow, the view's centre sat under the dock, and looking through a projector
          showed the picture shifted down with its bottom cut off. */}
      <div className="flex-1 min-h-0 relative">
      {/* The floating transform inspector that used to overlay this canvas is GONE. It was already
          dead code — App always passed `hideInspector`, so it never rendered in the main window — and
          the `3d` context's `core.inspector.model.transform` panel is its real replacement. */}

      <Canvas
        key={glEpoch}
        // 'never' covers BOTH reasons this viewport stops driving itself: hidden (paused), and capped
        // — in which case <FrameRateCap> below is what advances it. Uncapped and visible is r3f's
        // ordinary 'always', i.e. exactly what this has always done.
        frameloop={paused || engineCovers || maxFps > 0 ? 'never' : 'always'}
        // NOT `[1, 2]`. That range let a hiDPI panel render this viewport at twice the linear
        // resolution — four times the pixels, and four times every per-fragment cost in it (the
        // ground grid's full-screen shader plane, additive beam overdraw, every textured screen) —
        // with no way for an operator on a weak GPU to decline. It is now a per-machine preference
        // that defaults to 1; see services/scene3dQuality for why it is a pref and not a Scene3D field.
        dpr={renderScale}
        // `flat` = NO TONE MAPPING, and it is r3f's own switch for it: without it r3f installs
        // ACESFilmic. (It also once kept the Glow toggle from swinging the viewport through a tone
        // curve — postprocessing's EffectComposer forces NoToneMapping while mounted and restores what
        // it found on unmount. Glow is gone since 2026-10-22; the reason below is the one that stands.)
        //
        // Nothing here needs a tone curve: LEDs, beams and content-bearing meshes are all unlit
        // MeshBasicMaterial rendered at the colour they were authored in, and what an operator is
        // judging is whether the picture matches the wall — a filmic roll-off on the highlights
        // would actively lie about that. `Scene3D.exposure` was removed with this (see protocol.ts).
        flat
        // WebGL config object, or — when this machine opted into the WebGPU spike — an async factory
        // r3f awaits so `renderer.init()` can complete. See renderer3d.ts for the flag and the why.
        gl={glConfig}
        camera={{ position: [0, 1.2, 3], fov: 50 }}
        // FOUR VIEWS (MultiView.tsx): picks go through the camera of the pane under the pointer. Only while
        // the layout is up — a single view keeps r3f's own mapping.
        {...(quad ? { events: multiViewEvents } : {})}
        // G1-3b: while a scan tool asks for a point, a click that misses keeps it waiting — it must not deselect the scan
        // (which closes its card and drops the pick: seen on the first real three-click floor).
        onPointerMissed={() => { if (pointPick.current()) return; onSelectFixture(''); onSelectModel?.(null); onSelectProjector?.(null); }}
      >
        <color attach="background" args={['#0d0d0d']} />
        {/* Not while paused: a hidden canvas must draw nothing at all, which is the whole point of the
            `paused` prop. Mounting it capped-but-hidden would redraw a zero-width pane at `maxFps`. */}
        {maxFps > 0 && !paused && !engineCovers && <FrameRateCap hz={maxFps} />}
        <AdaptiveClipping off={!!viewFrom} />
        {viewFrom && <ProjectorView calibration={viewFrom.calibration} />}
        {/* Top / Front / …: an orthographic camera becomes the default while one is shown; the controller
            places it (and hands the perspective target back on return). See ViewControls.tsx. */}
        {ortho && <OrthoCamera />}
        <ViewController view={shownView} />
        <ViewerCameraBridge />
        <Lighting env={scene3D.environment} dim={renderedLook} night={nightOn} />
        {/* No reflective floor (removed 2026-10-22). It was drei's MeshReflectorMaterial, whose useFrame
            calls gl.state.buffers — WebGL-only. On the WebGPU renderer the scene defaults to, gl.state is
            undefined, so it threw on every frame and the whole viewport went black. Guarded by
            verify:invariants; Scene3D.reflectiveFloor is still read from old projects and ignored. */}
        {/* THE RULER — the floor, the origin mark and the numbers, in this order and for this reason.
            GroundGrid is the single writer of the solved grid frame (gridScale.ts); the other two read
            it, and r3f runs equal-priority useFrame subscribers in mount order, so they cannot see a
            stale section. All three sit after AdaptiveClipping and ProjectorView above, which are the
            only things in this scene that rewrite the camera's projection matrix.
            The gnomon rides with the grid rather than taking a third toggle: it marks the origin the
            grid no longer marks (the grid follows the view now), so they are one idea. */}
        {scene3D.gridVisible !== false && (
          <>
            {/* Grid + numbers in GRID space (gridSpace.ts): on a flat side view they lie on its plane.
                The gnomon stays in the world — it marks the world's own axes and is never turned. */}
            <GridPlaneGroup><GroundGrid /></GridPlaneGroup>
            <OriginGnomon />
            {scene3D.gridLabels !== false && <GridPlaneGroup><GridLabels /></GridPlaneGroup>}
          </>
        )}
        {/* Mounted ONLY while armed: an always-present pick plane would sit in front of the venue and
            swallow clicks meant for the models behind it. While armed, swallowing IS the job. */}
        {placing && <PlacementPlane onPlace={place} />}
        {/* Plugin-contributed 3D overlays (e.g. LiDAR blob viz). Each plugin registers a scene-viz
            component + an `enabled` gate; the host stays agnostic of what they draw. */}
        {/* `silent` — this is INSIDE the R3F <Canvas>, where a DOM fallback is illegal (the same
            reason ModelBoundary renders null). A throwing scene-viz plugin drops its own objects and
            the rest of the scene keeps rendering, instead of taking the canvas with it. */}
        {sceneVizRegistry.all().map((v) => (v.enabled?.(scene3D) ?? true)
          ? <ErrorBoundary key={v.id} scope={`plugin:${v.id}`} pluginId={v.id} silent>
              <v.Component scene3D={scene3D} htmlPosition={htmlPosition} />
            </ErrorBoundary>
          : null)}
        {/* Renders the projector depth maps that make projected mapping occlude, once per frame and
            only when the venue or a projector actually moved. Must be INSIDE the Canvas — it borrows
            this renderer and this scene. Without it the models still register, nothing ever draws,
            and occlusion is silently off. See projectorDepth.ts. */}
        <ProjectorDepthPass />
        {/* G1-3b: the points a scan tool has picked (three floor points, scale, align). */}
        <PickMarks />
        {models.map((m) => m.kind === 'plane' ? (
          <PlaneObject
            key={m.id}
            model={m}
            selected={selectedModelId === m.id}
            mode={transformMode}
            onSelect={(id) => onSelectModel?.(id)}
            onCommit={(id, t) => onCommitModel?.(id, t)}
            onRecordHistory={onRecordHistory}
            calibPickMode={calibPickMode}
            onCalibPick={onCalibPick}
          />
        ) : isSplatModel(m) ? (
          // G1-2: a Gaussian-splat capture — its point preview here, the splats in the engine's window.
          <SplatObject
            key={m.id}
            model={m}
            rendered={!!renderedLook}
            roomFill={scene3D.render?.envIntensity ?? RENDER_DEFAULTS.envIntensity}
            selected={selectedModelId === m.id}
            mode={transformMode}
            onSelect={(id) => onSelectModel?.(id)}
            onCommit={(id, t) => onCommitModel?.(id, t)}
            onRecordHistory={onRecordHistory}
          />
        ) : modelUrls[m.id] ? (
          <ModelBoundary key={m.id}>
            <Suspense fallback={null}>
              <ModelObject
                model={m}
                url={modelUrls[m.id]}
                selected={selectedModelId === m.id}
                mode={transformMode}
                onSelect={(id) => onSelectModel?.(id)}
                onCommit={(id, t) => onCommitModel?.(id, t)}
                onNaturalSize={onModelNaturalSize}
                onRecordHistory={onRecordHistory}
                calibPickMode={calibPickMode}
                onCalibPick={onCalibPick}
              />
            </Suspense>
          </ModelBoundary>
        ) : null)}
        {projectorRig && <PlacedProjectors rig={projectorRig} selectedId={selectedProjectorId} mode={mode} space={gizmoSpace} picking={calibPickMode || !!viewFrom}
          onSelect={onSelectProjector} onCommit={onCommitProjector} onRecordHistory={onRecordHistory} />}
        {/* The frustum you are looking THROUGH is skipped: from its own apex it collapses to lines
            radiating out of the camera, drawn over everything it is meant to help you judge. */}
        {projectorCalibs.filter((p) => p.surfaceId !== viewFrom?.surfaceId).map(({ surfaceId, calibration }) => (
          <ProjectorFrustum key={surfaceId} calibration={calibration}
            color={focusedProjector == null ? undefined : focusedProjector === surfaceId ? '#27b6c4' : '#8a8a8a'} />
        ))}
        {/* Calibration anchor markers — one numbered marker per placed correspondence (board pose picks
            or Auto-Align anchors). Rendered independently of a solved calibration so they appear as you
            place them. Cyan + number match the camera-preview markers, and so does their SIZE: see
            AnchorMarker on why a world-sized marker made a small mesh unpickable. Clickable only when
            an edit handler is wired (markerless), so selecting from the 3D side mirrors selecting from
            the camera/list; display-only in the board flow. */}
        {activePicks.map((p, i) => (
          // `live` on the dragged one: its committed world point stays put until release now (the
          // document is written once, not per tick), so the marker follows the snap cursor itself.
          <AnchorMarker key={`apick-${i}`} world={p.world} index={i} selected={selectedPick === i} onSelect={onSelectPick}
            live={dragPick === i}
            onDragStart={calibPickMode && onMovePick ? ((idx) => { setDragPick(idx); onSelectPick?.(idx); }) : undefined} />
        ))}
        {dragPick != null && onMovePick && <PickDragRunner index={dragPick} onMove={onMovePick} />}
        {/* The vertex the next click will snap to. Mounted only while picking — see vertexSnap.ts. */}
        {calibPickMode && <SnapCursor />}
        {/* A LIGHT AT INTENSITY 0 IS NOT A FREE LIGHT. three forward-renders every MOUNTED light for
            every fragment of every lit material and the intensity only scales the result, so at
            "Light gain 0" the 12 point lights here and the 8 spots in MoverLights were still being
            evaluated per pixel, and still forcing a lights-heavy shader permutation on every
            MeshStandardMaterial in the venue. Unmounting them at zero gain is provably free of visual
            change — both components multiply by this exact gain — and it is the single biggest saving
            available to a scene that drives its look from content rather than from simulated fixtures.
            The cost of the switch is one shader recompile when the gain leaves or returns to 0. */}
        {venueLit && <FixtureLights fixtures={fixtures} scene3D={scene3D} />}
        {/* The housing goes in FIRST so the LEDs draw over it. It is also the click target — see
            FixtureBodies: a 12mm sphere is not something an operator can reliably hit. */}
        {/* Pixel fixtures get a bar sized from their LED run; PROFILED fixtures get an articulated
            base/yoke/head instead, because a moving head is not a strip and must visibly aim.
            Split by list rather than inside the components so each keeps its instanceId → fixture
            mapping intact. */}
        <FixtureBodies fixtures={pixelFixtures} selectedIds={selectedFixtureIds} onSelectFixture={onSelectFixture} />
        {gdtfFixtures.map((f) => (
          <GdtfFixture
            key={f.id}
            fixture={f}
            profile={fixtureProfiles.get(f.profileId!)!}
            selected={selectedFixtureIds.includes(f.id)}
            onSelect={onSelectFixture}
            onUnavailable={onMeshUnavailable}
          />
        ))}
        <MoverBodies fixtures={proceduralFixtures} profiles={fixtureProfiles} selectedIds={selectedFixtureIds} onSelectFixture={onSelectFixture} />
        {/* Tier 1 of the beam budget: every lit fixture's volumetric cone, in ONE draw call. */}
        <Beams
          fixtures={fixtures}
          profiles={fixtureProfiles}
          // Rendered is a lighting simulation: a room with Haze at 0 would show no beam at all there, so it
          // never goes below the default haze (Shaded keeps the honest value — see Beams on why).
          hazeDensity={renderedLook ? Math.max(scene3D.hazeDensity ?? 0.35, 0.35) : scene3D.hazeDensity}
          // The heads being aimed get the whole diagram; see Beams' `selectedIds`.
          selectedIds={selectedFixtureIds}
          // Rendered is a picture, not an aiming aid: no diagram, solid beams to the floor.
          cones={scene3D.beamCones !== false && !renderedLook}
          look={renderedLook ? 'rendered' : 'diagram'}
        />
        {/* Tier 2: a few REAL spotlights so the brightest beams actually light the room. Capped —
            see MoverLights on why lights are not additive in cost — and skipped outright at zero
            gain, for the reason spelled out on FixtureLights above. */}
        {venueLit && <MoverLights fixtures={fixtures} profiles={fixtureProfiles} gain={lightGain} />}
        <InstancedLeds fixtures={fixtures} onSelectFixture={onSelectFixture} />
        {mode !== 'select' && <FixtureGizmo
          fixtures={gizmoFixtures}
          mode={mode}
          space={gizmoSpace}
          // The handles orient to the fixture the operator clicked LAST — the one they are thinking in
          // the frame of — not to whichever happens to sort first in the selection.
          activeId={selectedFixtureId}
          snap={snap}
          onRecordHistory={onRecordHistory}
          onCommit={onCommitFixture3D}
        />}
        {mode === 'select' && onSelectFixtures && (
          <MarqueePicker
            fixtures={fixtures}
            selectedIds={selectedFixtureIds}
            onRect={setMarquee}
            onSelect={(ids) => onSelectFixtures(ids)}
          />
        )}
        {/* The marquee owns the left button while it is active, so orbit keeps only pan/zoom. */}
        {/* Suspended (not unmounted) during a pick drag — the same gesture must not also orbit — and
            while looking through a projector, whose camera is driven from the calibration. */}
        {/* An orthographic view only pans and zooms — rotation locked, as in Rhino (owner, 2026-11-23). */}
        {/* BOX SELECT keeps the camera turning, the Rhino way (owner, 2026-11-24: "I can't move in the
            perspective view" — Box select left the mouse no way to rotate, and object drags made it the
            tool people sit in). There the left button belongs to the box and to dragging the selection,
            so RIGHT-drag orbits and MIDDLE-drag pans. Every other tool keeps left = orbit, right = pan. */}
        <OrbitControls makeDefault enabled={dragPick == null && !viewFrom} enableRotate={!ortho}
          mouseButtons={mode === 'select' ? (ortho ? SELECT_MOUSE_FLAT : SELECT_MOUSE) : TOOL_MOUSE} />
        <GizmoOrbitGuard />
        <EngineCameraBridge />
        {engineView && <EngineViewLink fixtures={fixtures} beams={engineBeams(renderedLook)} />}
        {/* Press-and-drag the selection itself, with object snaps — after the guard, whose window
            listener must decide "gizmo handle?" first. Not while picking calibration anchors or looking
            through a projector. */}
        <ObjectDrag fixtures={fixtures} enabled={!calibPickMode && !viewFrom && dragPick == null && !measuring} />
        {measuring && !calibPickMode && !viewFrom && <MeasureTool fixtures={fixtures} />}
        <FixtureDragTarget fixtures={gizmoFixtures} onRecordHistory={onRecordHistory} onCommit={onCommitFixture3D} />
        <ViewBridge />
        <DisplayModeController mode={displayMode} />
        {/* RENDERED — the lighting-simulation look (tone curve, bloom, AO, environment, mover shadows).
            One view, WebGPU only: the four-view renderer draws its own passes. */}
        {renderedLook && <RenderedMode quality="high" glow={scene3D.glowStrength ?? 1} env={scene3D.environmentMap}
          noFloor={(scene3D.models ?? []).some((m) => isSplatModel(m) && m.visible)} />}
        {/* P4: the Grounded backdrop's projection centre, dragged (Rendering ▸ Environment ▸ Move centre). */}
        {renderedLook && backdropGizmo && scene3D.environmentMap?.backdrop === 'grounded' && onSceneConfig && !calibPickMode && !viewFrom &&
          <BackdropGizmo env={scene3D.environmentMap} onSceneConfig={onSceneConfig} onRecordHistory={onRecordHistory} />}
        {quad && <MultiView orbitEnabled={dragPick == null && !viewFrom} />}
        <FrameController fixtures={fixtures} selectedFixtureIds={gizmoFixtures.map((f) => f.id)} selectedModelId={selectedModelId ?? selectedProjectorId ?? null} view={shownView} />
        {/* drei's GizmoViewport builds its axis-head sprites through `gl.capabilities.getMaxAnisotropy()`,
            which only a WebGLRenderer has — on the WebGPU path it throws during render, and because that
            happens inside the Canvas it takes the whole viewport down rather than just the widget. The
            GizmoHelper frame itself is fine on both, so only the viewport contents are swapped. */}
        {/* THE CORNER WIDGET SWITCHES VIEW (3d-workbench Phase 1, item 4): an axis end → the flat view
            looking along it. On WebGL drei's own head click is DISABLED (it would tween the perspective
            camera instead of switching view) and the click is taken here as it bubbles from the head. */}
        {/* NOT IN FOUR VIEWS: drei's HUD at its default priority RE-RENDERS THE WHOLE SCENE full-canvas
            before drawing the widget (measured — it wiped the panes), and its corner would sit in the
            Right pane while showing the Perspective camera. The pane titles carry the views there. */}
        {!quad && <GizmoHelper alignment="bottom-right" margin={[64, 64]}>
          {webgpuSpike
            ? <ClickableAxisTriad onPick={(d) => setView(viewAlong(d))} />
            : (
              <group onPointerDown={(e) => { e.stopPropagation(); const p = e.object.position; setView(viewAlong([Math.sign(p.x), Math.sign(p.y), Math.sign(p.z)])); }}>
                <GizmoViewport labelColor="white" axisHeadScale={1} disabled />
              </group>
            )}
        </GizmoHelper>}
        {/* No Glow (bloom) — removed 2026-10-22. It was @react-three/postprocessing's EffectComposer,
            a WebGL library, so it was already skipped on the WebGPU renderer this scene defaults to:
            the toggle did nothing on any venue machine, and on the WebGL fallback it cost a full-screen
            pass plus a blur chain every frame. A bloom for this viewport would be three's own
            PostProcessing + a TSL bloom node. Scene3D.glow is still read from old projects and ignored. */}
      </Canvas>

      {lightOn && !!projectorRig?.projectors.length && !engineCovers && <LightLegend rig={projectorRig} />}

      {/* FOUR-VIEW CHROME: a title per pane (double-click → that view, maximised) and the dividers. DOM over
          the canvas, pointer-transparent except the titles, so it never steals a pick. */}
      {quad && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-line-2" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-line-2" />
          {QUAD_PANES.map((p) => (
            <button
              key={p.id}
              onDoubleClick={() => maximisePane(p)}
              title={`${viewLabel(p.view)} — double-click to make it the only view`}
              className={`pointer-events-auto absolute px-1.5 py-0.5 rounded-sm text-micro bg-surface-1/80 border ${p.id === activePane ? 'border-accent text-fg-1' : 'border-line-1 text-fg-2'}`}
              style={{ left: `calc(${p.col * 50}% + 6px)`, top: `calc(${p.row * 50}% + 6px)` }}
            >{viewLabel(p.view)}</button>
          ))}
        </div>
      )}

      {/* The engine's window has the scene: this view is paused (see engineCovers) and says so, covering the
          frozen last frame so nobody orbits or clicks a picture that no longer answers. */}
      {engineCovers && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-0/85">
          <div className="max-w-sm px-4 text-center">
            <div className="text-xs font-medium text-fg-1">The 3D view is in its own window</div>
            <div className="mt-1 text-mini text-fg-2">This view is paused while the engine draws the scene there, so the editor stays light.</div>
            <div className="mt-3 flex items-center justify-center gap-2">
              <Button size="sm" onClick={() => setDrawHereToo(true)} title="Keep this view drawing too — for content only the editor draws, or calibration picks here">Draw here too</Button>
              <Button size="sm" variant="ghost" onClick={toggleEngineView} title="Close the engine's 3D window and draw the scene here">Close the window</Button>
            </div>
          </div>
        </div>
      )}

      {marquee && (
        <div
          className="pointer-events-none absolute border border-accent bg-accent/15"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}

      {/* SAY SO ONLY WHEN THIS IS NOT THE NORMAL PATH. WebGPU is the default now, so a permanent badge
          would be chrome nobody reads — but BOTH ways of ending up on WebGL stay loud, for the same
          reason the Stage banners the WebGL mapper fallback: on this hardware WebGL puts the GPU
          process at 99.8% occupancy for a scene of two planes, so "why is the viewport slow" must be
          answerable by looking at it. `glFallback` is the machine's answer (no adapter, init threw);
          `!webgpuSpike` is the operator's (Preferences ▸ GPU rendering, or the localStorage opt-out). */}
      {(glFallback || !webgpuSpike) && (
        <div className="pointer-events-none absolute left-2 bottom-2 px-1.5 py-0.5 rounded-sm border num text-micro bg-warn/15 border-warn text-warn">
          {glFallback ? `3D: WebGL (WebGPU failed — ${glFallback})` : '3D: WebGL (forced)'}
        </div>
      )}
      </div>
    </div>
  );
};

// React.memo'd (E5/W2): App hands this stable props, so an App render that touches nothing in the
// 3D view no longer reconciles the whole r3f tree. Per-frame state (LED colours, beams, pan/tilt) is
// read inside useFrame and by the children's own subscriptions, never through a parent render.
export default React.memo(Simulator3D);
