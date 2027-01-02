import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Surface, SourceType } from '../types';
import { defaultCornerPin, defaultSoftEdge, type CornerPin, type BezierWarp, type SoftEdge } from '../../../shared/protocol';
import { syncSurfaces, getDrawable, getDrawableGeneration, resolveSource } from '../services/surfaceMedia';
import { timeline as engine } from '../services/timeline';
import type { BootPhase } from '../services/bootGate'; // type-only — erased, no module edge
import { ProjectorGL } from './ProjectorGL';
import { squareToQuad, applyH } from './homography';
import { makeBezierWarp, tessellateBezier, evalBezier, hasResidualWarp, BEZIER_CORNERS } from './warp';
import type { MainToProjector, ProjectorToMain, ProjectorRender } from './bridge';
import { HeldPicture } from './HeldPicture';
import { outputTitle } from './outputTitle';
import { createStillGenerations, stillVersion } from './stillGeneration';
import { activateRendererPlugins } from '../host/plugins';
import { keymap } from '../shortcuts/keymapStore';
import { eventToChord } from '../shortcuts/chord';
import { contentSourceRegistry, projectorChannelRegistry, projectorPanelRegistry } from '../host/registries';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { badgeBitmap, BADGE } from '../components/brand/badge';
import { ndiCap } from './ndiCap';
import { AlignAids, type AlignAidSpec } from './AlignAids';
import { rasterizeAidSvg } from './aidRaster';
import { reportFault } from '../services/faultReporter';
import type { ProjectorPanelContext } from '@artlux/sdk/renderer';

// IMAGE (one cheap decode) + EFFECT and SHADER (procedural) render locally. Everything HW-decoded —
// camera/Spout/DMX-in/NDI AND file video / timeline layers — is decoded once in the main
// window and streamed here as ImageBitmaps, so the same media isn't decoded per window.
//
// A CONTENT TYPE IN NEITHER SET RENDERS NOTHING. Not an error, not a fallback — a black output, in the
// mode with no operator watching. 'SLICE' shipped that way once (see the note in App.tsx's frame pump)
// and 'SHADER' did it again the day it was added: the plugin registered a content source, the stage
// and the fixtures were correct, and the projector window silently drew nothing because these two
// sets are the one place a new type must ALSO be named. Whoever adds the next one: this line, or the
// output is black.
// Content-type-string membership sets (SurfaceContent.type is an open string space; SourceType values
// are strings, so a Set<string> both constructs from the enum and accepts any plugin type id at .has()).
// 'TEXT' self-renders, and for type that is not a nicety: streaming it would ship a bitmap rasterised
// at the MAIN window's density and stretch it onto the projector's raster, which is exactly the way to
// make glyph edges mushy. Rasterising here means the type is drawn at this output's native resolution.
// MEDIAPIPE and AUGMENTA were MISSING here until 2026-09-11, which is this comment's own warning coming
// true for the third time: both plugins register a content source, both already push a snapshot to
// projector windows over their own data channel — the entire pipeline was built — and a surface using
// either one still drew NOTHING on a projector, because these two sets are the one place a type must
// also be named. Found by the invariant that now guards this line, not by anyone looking.
const SELF_RENDER = new Set<string>([
  SourceType.IMAGE, 'EFFECT', SourceType.TRACKING, SourceType.MEDIAPIPE, SourceType.AUGMENTA, 'SHADER', 'TEXT',
]);
const STREAMED = new Set<string>([SourceType.CAMERA, SourceType.SPOUT, SourceType.SYPHON, SourceType.DMX_IN, SourceType.NDI, SourceType.VIDEO, SourceType.LAYER, SourceType.PROGRAM]);
// A type ONLY THE NATIVE ENGINE DRAWS (it has a previewDrawable: a Virtual camera, a camera feed, a Key). Its picture is
// pushed from the main window like a stream; this window shows it while the operator's tools hold the output.
const isStreamed = (type: string): boolean => STREAMED.has(type) || !!contentSourceRegistry.get(type)?.previewDrawable;
/**
 * A surface's own opacity, 0..1 — the value frameEngine has always applied for the LED sampler, the 2D
 * preview and the 3D scene, and which no projector ever read.
 *
 * Clamped, and total over a malformed project: a NaN here would multiply the master brightness into
 * NaN and put the output black with nothing to explain it.
 */
function surfaceOpacity(s: Surface | null): number {
  const v = s?.content?.opacity;
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}

// Silence on the port for this long means the main window is no longer producing — see the liveness
// check in the render loop for why a frozen picture is worse than a black one. Generous next to the
// ~30 Hz frame rate and the transport/config traffic that punctuates an idle output, because a false
// positive blacks out a live show: this must only fire when the producer is genuinely gone.
const PRODUCER_TIMEOUT_MS = 5000;
// A SLICE shows another surface's picture, so it is classified by that surface's type, not its own —
// a slice of an EFFECT still renders here at display rate, a slice of a VIDEO is still streamed
// (already cropped to this output's region, so it is SMALLER than an unsliced push, not larger).
// These types own no media of their own, so registering them in a projector window costs nothing —
// which is what lets a slice resolve its source here without ever decoding it twice.
const OWNS_NO_MEDIA = (s: Surface): boolean =>
  s.content.type === SourceType.SLICE || s.content.type === SourceType.LAYER
  || s.content.type === SourceType.PROGRAM || s.content.type === SourceType.NONE;
const CORNER_KEYS: (keyof CornerPin)[] = ['tl', 'tr', 'br', 'bl'];
const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'];
const AA_SAMPLES = 4;
// Repaint at least this often even when nothing appears to have changed — the backstop behind every
// skip condition in the draw loop. 250 ms is invisible for a static picture and bounds any missed
// invalidation to a quarter second rather than "for the rest of the show".
const REPAINT_MS = 250;
const RENDER_TESS = 24; // patch → render mesh subdivisions per axis
// Identity feather, hoisted so the calibrated-warp path does not allocate one per frame per window.
const NO_FEATHER = defaultSoftEdge();
// The NDI capture cap (720p, 1080p in broadcast) is shared with the native engine link — ndiCap.ts.

// One fullscreen projector output for a Surface. Renders content through a corner-pin or a
// bicubic Bézier warp (tessellated to a mesh) with soft-edge + gamma, MSAA-resolved. Edit
// mode overlays draggable handles (4 corners, or the 16 Bézier control points) + a curved
// calibration grid.
// ── MEASUREMENT: WHAT THIS WINDOW ACTUALLY PUTS ON THE WALL ──────────────────────────────────────
// A CDP screencast cannot answer this: it reports the COMPOSITOR's output, so an occluded or
// unfocused window reads as "stuck" no matter how well playback is going, and two runs of the same
// build disagree by 10x. That mistake cost real time. These four counters live on the consumer side
// of every gate, so they measure the picture this projector is drawing regardless of who is on top.
//   received — `frame` bitmaps arrived from main. NOT 0 when this window decodes locally: main
//              streams every LAYER surface regardless (the fallback for content/<video> clips and a
//              codec still opening), and a local decode simply wins over the bitmap at draw time.
//   draws    — rAF passes that reached the GL draw
//   uploads  — passes that carried a NEW picture; this is the number that must match the source fps
// Read with window.__artluxProjStats().
const projStats = { received: 0, draws: 0, uploads: 0, skipped: 0, lastGen: NaN, since: 0 };
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>)['__artluxProjStats'] = () => {
    const secs = (performance.now() - projStats.since) / 1000;
    return { ...projStats, secs: +secs.toFixed(1),
      skippedPerSec: +(projStats.skipped / secs).toFixed(1),
      receivedPerSec: +(projStats.received / secs).toFixed(1),
      drawsPerSec: +(projStats.draws / secs).toFixed(1),
      uploadsPerSec: +(projStats.uploads / secs).toFixed(1) };
  };
  (window as unknown as Record<string, unknown>)['__artluxProjStatsReset'] = () => {
    projStats.received = 0; projStats.draws = 0; projStats.uploads = 0; projStats.skipped = 0; projStats.since = performance.now();
  };
  projStats.since = performance.now();
}

export const ProjectorApp: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<ProjectorGL | null>(null);
  // A baked calibration map, held until the draw loop can upload it (see the 'bakedMap' handler).
  // `tried` separates "not uploaded yet" from "cannot be uploaded here", which are opposite answers to
  // the question applyCalibMode asks — the first must not yet supersede the venue render, the second
  // must never do so.
  const bakedRef = useRef<{ w: number; h: number; uv: Float32Array; alpha?: { w: number; h: number; data: Uint8Array }; uploaded: boolean; tried: boolean } | null>(null);
  const portRef = useRef<MessagePort | null>(null);
  const surfaceRef = useRef<Surface | null>(null);
  // Content type this window actually renders: the surface's own, or — when it is a SLICE — the type
  // of the surface it crops. Drives the self-render / streamed decision in the frame loop.
  const effTypeRef = useRef<string>(SourceType.NONE);
  // The surfaces this window's surface depends on (a slice's source). Kept so the sync set can be
  // DERIVED on every re-sync rather than replayed from a snapshot: a transport tick arrives ~30×/s
  // and re-syncs, and handing it a stale (or, after a hot reload, empty) snapshot would wipe the
  // surface lookup a slice resolves through — the window then goes black and never recovers,
  // because no new config is coming.
  const sourcesRef = useRef<Surface[]>([]);
  const frameRef = useRef<ImageBitmap | null>(null);
  // Ticks once per streamed frame received from main. Handed to ProjectorGL.draw so an unchanged
  // generation skips the texture upload — frames arrive at ~30 fps but we draw at display rate.
  const frameGenRef = useRef(0);
  // The same for a STILL picture drawn here (an image, or a slice of one): a number per finished drawable, negative
  // so it can never be mistaken for a pushed frame's. See stillGeneration.ts for what is allowed one.
  const stillGensRef = useRef<ReturnType<typeof createStillGenerations> | null>(null);
  // Producer liveness. `lastMsgRef` is stamped by EVERY inbound port message (the one choke point);
  // `producerLostRef` edge-triggers the blackout + its single report, so the rAF neither re-reports
  // at 60 Hz nor re-renders React on every frame of an outage. Seeded now, which gives the handshake
  // one full timeout's grace before this window can declare a producer it has never heard from dead.
  const lastMsgRef = useRef(performance.now());
  const producerLostRef = useRef(false);
  // Memoized Bézier render mesh: tessellateBezier is a pure function of (warp, RENDER_TESS) and the
  // warp only changes when a config arrives or a handle is dragged, but this ran EVERY frame in
  // EVERY output window. Keyed on the warp object identity (warpRef is reassigned, never mutated).
  const meshRef = useRef<{ src: BezierWarp | null; mesh: ReturnType<typeof tessellateBezier> | null }>({ src: null, mesh: null });
  const playingRef = useRef(true);

  const pinRef = useRef<CornerPin>(defaultCornerPin());
  const warpRef = useRef<BezierWarp | null>(null);
  const softRef = useRef<SoftEdge>(defaultSoftEdge());
  const gammaRef = useRef(1);
  const brightnessRef = useRef(1);
  const colorGainRef = useRef<[number, number, number]>([1, 1, 1]);
  const blackLiftRef = useRef<[number, number, number]>([0, 0, 0]);
  const fpsCapRef = useRef(0);
  const ndiSendRef = useRef(false);
  const ndiFullResRef = useRef(false);
  const lastNdiRef = useRef(0);
  const draggingRef = useRef<number | null>(null);
  const commitTimer = useRef<number | null>(null);
  // A full-window projector panel (calibration's render-from-projector) can offer ITS canvas as this
  // window's picture — see the panel context's setRenderSource and the calib branch of the frame loop.
  // `consumingPanelRef` tracks whether we are currently warping it, so the visibility write below
  // happens on the transition rather than once per frame.
  const panelSourceRef = useRef<HTMLCanvasElement | null>(null);
  const consumingPanelRef = useRef(false);

  // Calibration's projector-window rendering (structured-light pattern / pose crosshair / render-from-
  // projector) is a plugin projector-panel contribution now — see the panel-context + mount below.

  const [pin, setPinState] = useState<CornerPin>(defaultCornerPin());
  const [warp, setWarpState] = useState<BezierWarp | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(0);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [connected, setConnected] = useState(false);
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState(''); // the display this output is bound to, for IDENTIFY
  const [identify, setIdentify] = useState(false);    // transient rigging aid — see bridge.ts 'identify'
  const [windowed, setWindowed] = useState(false);    // a preview window on the operator's screen, not a projector
  const [aid, setAid] = useState<AlignAidSpec | null>(null); // physical-setup pattern — see AlignAids.tsx
  // WARPED AIDS. The aid's own SVG node, rasterised and handed to the GL pass so the pattern takes the
  // corner-pin / Bézier mesh with the picture. `aidWarped` is what actually hides the DOM copy, and it
  // is set only once the texture is resident — a toggle that removed the visible aid before its
  // replacement existed would blank the wall mid-alignment.
  const aidSvgRef = useRef<SVGSVGElement | null>(null);
  const [aidWarped, setAidWarped] = useState(false);
  // `{ dim }` or null, read by the frame loop — the scrim travels with the pattern into the GL pass
  // (see AlignAids' note). A ref, so dragging the Dim slider changes a uniform and nothing else.
  const aidWarpedRef = useRef<{ dim: number } | null>(null);
  // The main window's cold-start hold, mirrored here (see bridge.ts 'boot'). The REF is what the frame
  // loop reads — it must not wait for a React commit to stop drawing — and the state drives the sign.
  const bootingRef = useRef(false);
  // E1f-3: COVERED by the native engine's own output window on this display (main/projector.ts). The window
  // stays open and keeps its last frame but does not DRAW — the engine's window is on top, and two renderers
  // for one projector would double the GPU work. Uncovered (the engine gave the output back, or died), the
  // next frame draws as usual: the fallback is this window, already on the display.
  const coveredRef = useRef(false);
  // E6i step 3: as state too — the plugin panels (calibration's render-from-projector) own their render loops, and are
  // told to stop drawing while covered (ProjectorPanelContext.paused): nothing of this window draws under the engine.
  const [covered, setCovered] = useState(false);
  useEffect(() => window.artlux?.onProjectorCovered?.((c) => { coveredRef.current = c; setCovered(c); }), []);
  const [boot, setBoot] = useState<{ booting: boolean; ready: number; total: number; phase?: BootPhase }>({ booting: false, ready: 0, total: 0 });

  // Re-register this window's surfaces with surfaceMedia. Media is only ACQUIRED for content this
  // window renders itself; a slice and its source own no media, so they are always safe to register
  // (that registration is what lets getDrawable resolve the crop here). Derived, never snapshotted.
  const resync = (playing: boolean) => {
    const s = surfaceRef.current;
    if (!s) return;
    const all = [s, ...sourcesRef.current];
    const self = SELF_RENDER.has(effTypeRef.current);
    syncSurfaces(self ? all : all.filter(OWNS_NO_MEDIA), playing);
  };

  // Both bump the repaint counter: a handle being dragged or nudged is this window's own input, with no message
  // behind it. Over a streamed video the next frame repainted anyway; over a still picture nothing else would, and
  // the wall would follow the handle only at the REPAINT_MS backstop.
  const setPin = (n: CornerPin) => { pinRef.current = n; paintDirtyRef.current++; setPinState(n); };
  const setWarp = (n: BezierWarp | null) => { warpRef.current = n; paintDirtyRef.current++; setWarpState(n); };
  const send = (m: ProjectorToMain) => portRef.current?.postMessage(m);
  // Projector-panel plugins (e.g. calibration's pattern/crosshair/render overlay) subscribe to the
  // main→projector message stream and send acks back through this stable context.
  const panelMsgSubs = useRef(new Set<(m: unknown) => void>());
  // THE LATEST STATE MESSAGES, replayed to a panel when it subscribes. Main pushes `config`, `scene`
  // and `calib` once, on the handshake and on change — and a panel can subscribe AFTER that, because
  // plugins activate asynchronously. One that missed them never learned this window's state: a
  // calibrated output came up flat after a restart (render mode lost) about half the time — measured
  // on the curved-calibration template, where it reproduced across restarts and window re-opens,
  // while a page reload (a different timing) came up right. `calib` holds the EFFECTIVE mode (after
  // the baked-map override in applyCalibMode), never the raw request.
  const panelStateRef = useRef(new Map<string, unknown>());
  const PANEL_STATE = ['config', 'scene', 'calib'] as const;
  // State, not a ref: a panel has to RE-RENDER to change its own loop. It moves on project load, not
  // per frame, so rebuilding the context that rarely costs nothing — the message subscriptions it
  // carries live in a ref and survive the new identity.
  const [panelFpsCap, setPanelFpsCap] = useState(0);
  const panelCtx = useMemo<ProjectorPanelContext>(() => ({
    fpsCap: panelFpsCap,
    paused: covered,
    onMessage: (cb) => {
      panelMsgSubs.current.add(cb);
      for (const t of PANEL_STATE) { const m = panelStateRef.current.get(t); if (m) cb(m); }
      return () => { panelMsgSubs.current.delete(cb); };
    },
    send: (m) => portRef.current?.postMessage(m as ProjectorToMain),
    setRenderSource: (c) => {
      const prev = panelSourceRef.current;
      if (prev === c) return;
      // Hand the outgoing canvas its visibility back. Without this, a panel that unmounts while we
      // were warping it leaves an invisible element behind, and its NEXT mount reuses the node —
      // the projector then shows black with nothing in the logs to say why.
      if (prev) prev.style.visibility = '';
      panelSourceRef.current = c;
      consumingPanelRef.current = false; // re-decided on the next frame against the new canvas
    },
  }), [panelFpsCap, covered]);
  const commit = () => { if (warpRef.current) send({ t: 'warp', warp: warpRef.current }); else send({ t: 'cornerPin', cornerPin: pinRef.current }); };
  const commitDebounced = () => {
    if (commitTimer.current) window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(commit, 250);
  };

  const applyRender = (r: ProjectorRender) => {
    if (!draggingRef.current) {
      setPin(r.cornerPin ?? defaultCornerPin());
      setWarp(r.warp ?? null);
    }
    softRef.current = r.softEdge ?? defaultSoftEdge();
    gammaRef.current = r.gamma ?? 1;
    brightnessRef.current = r.brightness ?? 1;
    colorGainRef.current = r.colorGain ?? [1, 1, 1];
    blackLiftRef.current = r.blackLift ?? [0, 0, 0];
    fpsCapRef.current = r.fpsCap ?? 0;
    // A panel that draws the whole picture runs its own loop, so it cannot be throttled from here —
    // it has to be told. Without this, "performance mode" capped the warp/blend stage and left the
    // calibrated 3D scene above it running at display rate, which is the expensive half.
    setPanelFpsCap(r.fpsCap ?? 0);
    // Hand the render config to any projector channel that applies to this surface (e.g. LiDAR reads
    // trackingSmoothing/PredictMs). The host no longer knows which fields are plugin-specific.
    const cs = surfaceRef.current;
    if (cs) for (const ch of projectorChannelRegistry.all()) if (ch.appliesTo?.(cs)) ch.onConfig?.(cs, r);
    ndiSendRef.current = !!r.ndiSend;
    ndiFullResRef.current = !!r.ndiFullRes;
  };

  // ── EVERYTHING THAT CAN CHANGE THIS OUTPUT'S PICTURE, COUNTED ────────────────────────────────
  // The draw loop below repaints only when this number, the source generation, or the canvas size
  // has moved. Bump it from EVERY input that feeds the draw — a message, a resize, a warp keystroke,
  // an alignment aid landing. Miss one and that output freezes on a stale frame until something else
  // happens to move it, which is a far worse failure than the repaint it saves. See canSkipPaint.
  const paintDirtyRef = useRef(0);
  // What the last painted frame was painted FROM. Compared against the live values each vsync.
  const paintedRef = useRef({ gen: undefined as number | undefined, dirty: -1, w: 0, h: 0, at: -1e9 });

  // External mirror, but decode codec layers locally: this window is visible/full-speed, so it
  // plays smoothly even when the hidden broadcast main window throttles its frame pump.
  //
  // ⚠ `setHapLocal` IS NAMED FOR HAP AND HAS NEVER BEEN ABOUT HAP. It gates a codec-AGNOSTIC path —
  // this window's own monotonic clock (slew-locked to the bridged transport), its syncLayer decode
  // loop, and getLayerDrawable preferring a locally-decoded canvas over the streamed bitmap. The
  // name is why mp4 was never wired up here.
  useEffect(() => { engine.setExternal(true); engine.setHapLocal(true); }, []);

  // This is a SEPARATE renderer window (projector.html) with its own module instances, so it must adopt
  // the user's shortcut overrides itself — the main editor's keymap.hydrate() doesn't reach here. Absent
  // overrides fall through to the registry defaults, so warp keys work before prefs even resolve.
  useEffect(() => { window.artlux?.getPrefs?.().then((p) => keymap.hydrate(p?.shortcuts)).catch(() => {}); }, []);

  useEffect(() => {
    const onResize = () => { paintDirtyRef.current++; setSize({ w: window.innerWidth, h: window.innerHeight }); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // ── WARPED AIDS: rasterise the aid's own SVG and hand it to the GL pass ────────────────────────
  //
  // Runs when the PICTURE of the aid changes — pattern, hue, label, soft edge, raster size — and
  // deliberately not when `dim` does: the scrim is a DOM layer that never reaches the texture, so
  // dragging the Dim slider costs nothing here. That is the whole reason the two are separate layers.
  //
  // Flat fields and the 1:1 checker are excluded at the source: they are CSS, they have no SVG, and
  // the checker measures DEVICE pixels — bending it destroys the only thing it is for.
  //
  // The overlay is dropped (freeing a full-raster texture) the moment any of that stops holding.
  const aidSig = aid && aid.warp && aid.pattern !== 'white' && aid.pattern !== 'black' && aid.pattern !== 'checker'
    ? `${aid.pattern}|${aid.hue}|${aid.label}|${aid.soft.left},${aid.soft.right},${aid.soft.top},${aid.soft.bottom}|${size.w}x${size.h}`
    : '';
  // Dim is deliberately outside `aidSig` — it must not re-rasterise anything, it is one uniform on a
  // pass that is already running. This keeps the live object in step without touching the texture.
  useEffect(() => {
    if (aidWarpedRef.current) aidWarpedRef.current = { dim: aid?.dim ?? 0 };
    paintDirtyRef.current++;
  }, [aid?.dim]);
  useEffect(() => {
    const drop = () => {
      glRef.current?.setOverlay(null);
      aidWarpedRef.current = null; paintDirtyRef.current++;
      setAidWarped(false);
    };
    if (!aidSig) { drop(); return; }
    const svg = aidSvgRef.current;
    // No GL context yet (the canvas effect has not run) or no node to read: keep the DOM aid, which
    // is already on the wall, and let the next change try again.
    if (!svg || !glRef.current) { drop(); return; }
    let dead = false;
    void rasterizeAidSvg(svg, size.w, size.h, window.devicePixelRatio || 1).then((img) => {
      if (dead) return;
      if (!img || !glRef.current) { drop(); return; }
      glRef.current.setOverlay(img);
      // Only NOW does the DOM copy come off the wall — see the ref's declaration.
      aidWarpedRef.current = { dim: aid?.dim ?? 0 }; paintDirtyRef.current++;
      setAidWarped(true);
    });
    return () => { dead = true; };
  }, [aidSig]);

  // Activate first-party plugins in this projector window so projector-channel `apply()` (e.g. the
  // LiDAR tracking snapshot → its store) runs here before any pluginData messages arrive.
  useEffect(() => { activateRendererPlugins('projector'); }, []);

  // The mirror's local decode set has two independent contributors: the surface config (this
  // window's own layer / tracking background) and — while render-from-projector is on — the layers
  // bound to the 3D scene's venue meshes, so a locally-decodable codec clip on a mesh runs at
  // display rate instead of the ~30 fps streamed fallback. Merged here because whichever message
  // arrives last must not clobber the other's contribution.
  const configLocalRef = useRef<string[]>([]);
  const sceneLayersRef = useRef<string[]>([]);
  const calibRenderRef = useRef(false);
  // The calib mode as REQUESTED by main, before the baked-map override in applyCalibMode(). Kept
  // because the override can flip long after the mode arrived — a venue file is imported while an
  // output is already rendering — and the panels then have to be told the effective mode again.
  const lastCalibRef = useRef<Extract<MainToProjector, { t: 'calib' }> | null>(null);
  const reportedRenderRef = useRef<boolean | null>(null); // last renderMode told to main — see applyCalibMode
  const applyLocalLayers = () => {
    engine.setLocalLayers([...new Set([...configLocalRef.current, ...(calibRenderRef.current ? sceneLayersRef.current : [])])]);
  };

  // ── A BAKED MAP SUPERSEDES RENDER-FROM-PROJECTOR ────────────────────────────────────────────────
  //
  // Both describe the same thing — where this projector's content lands on the venue — and a baked map
  // is that answer already computed: the unwrap, the occlusion and the footprint edge are in its
  // pixels. Running both would be a second, redundant scene render whose output is thrown away.
  //
  // It has to be decided HERE, in the window, and it has to reach the PANELS, because render mode is
  // two cooperating pieces: this window's frame loop skips its own draw (see the calibRenderRef branch
  // below), and the calibration panel mounts an opaque full-window 3D scene ON TOP. Suppressing only
  // the first leaves the map drawing underneath a scene that covers it — which is exactly the bug this
  // fixes, and why the map appeared to work: both paths draw the same silhouette, so the wrong one
  // looked right.
  //
  // Main is NOT the place for this decision. It drives render mode from `useCalibration + poseRms`
  // (App's pushProjectorState), and whether a baked map exists is the calibration PLUGIN's state —
  // core asking a plugin what to render would put the plugin boundary the wrong way round. The window
  // already receives both facts, so it is the one place that needs no new channel.
  //
  // Only 'render' is superseded. 'pattern' and 'crosshair' are authoring modes — an operator running a
  // wizard is re-solving, and must see the projector itself, not a map. ⚠ The corollary: a wizard's
  // Verify step on an output that already HAS an imported map shows the map, not the live solve.
  // Withdraw the import before re-calibrating that output.
  const applyCalibMode = (): void => {
    const req = lastCalibRef.current;
    if (!req) return;
    const eff = req.mode === 'render' && bakedRef.current?.uploaded ? { ...req, mode: 'idle' as const } : req;
    calibRenderRef.current = eff.mode === 'render';
    // TELL MAIN WHAT THIS WINDOW REALLY DRAWS, on every change (and once at first). Main streams from
    // its own rendersVenue(), which cannot see a loaded calibration file — so with the venue model
    // present and a file imported, it withheld this window's own surface (it thought the window drew
    // the venue) while the window, superseded, drew exactly that surface: BLACK. And it went on
    // streaming the venue's pictures to nobody — a 5760×2880 clip, twice, every frame (measured).
    // Entering render also makes main re-send the venue's pictures: the calibration panel dropped them
    // on leaving, and a static surface is never sent again by itself (an unload came back blank grey).
    if (calibRenderRef.current !== reportedRenderRef.current) {
      reportedRenderRef.current = calibRenderRef.current;
      send({ t: 'renderMode', render: calibRenderRef.current });
    }
    applyLocalLayers();
    panelStateRef.current.set('calib', eff);
    panelMsgSubs.current.forEach((cb) => cb(eff));
  };

  // --- MessagePort handshake ---
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data;
      if (!d || d.kind !== 'artlux:projector-port' || !e.ports[0]) return;
      const port = e.ports[0];
      // A SECOND port is normal now: the editor reloaded and main re-bridged this output
      // (projector.ts → rebridgeAllProjectors). The old one's peer died with the old page — close it
      // rather than leave a handler on a dead port.
      if (portRef.current && portRef.current !== port) { try { portRef.current.close(); } catch { /* already gone */ } }
      portRef.current = port;
      port.onmessage = (ev: MessageEvent) => {
        // A DENY-LIST, NOT AN ALLOW-LIST — the polarity is the safety property. Anything not named
        // here counts as "might have changed the picture" and forces a repaint, so a message type
        // added later is safe by default; an allow-list would silently freeze this output the day
        // someone adds one. What is excluded, and why each is genuinely invisible to `gl.draw`:
        //   frame     — its change IS `srcGen`; counting it too would defeat the skip entirely
        //   transport — moves the playhead. For a streamed mirror the resulting pixels arrive as a
        //               `frame`; for a window that decodes locally `srcGen` is undefined and the
        //               skip never engages in the first place
        //   timeline  — same: a new document changes what will be decoded, not what is on screen now
        //   pluginData— projector-channel data (LiDAR snapshots); it reaches the wall through the
        //               render-from-projector branch, which returns long before the skip
        // Measured: without this the dirty counter moved ~60x/s and the skip fired once a second.
        const mt = (ev.data as MainToProjector)?.t;
        if (mt !== 'frame' && mt !== 'transport' && mt !== 'timeline' && mt !== 'pluginData') paintDirtyRef.current++;
        const m = ev.data as MainToProjector;
        // The single choke point for everything the main window says to this output — so it is also
        // the only honest liveness signal we have about the producer. See PRODUCER_TIMEOUT_MS.
        lastMsgRef.current = performance.now();
        // RECEIPT, acknowledged first and unconditionally: main holds this stream's next bitmap until
        // it hears this, so a branch below that throws or returns early must not withhold it — that
        // would throttle the output to main's ack timeout (~1 fps). See bridge.ts `frameAck`.
        if ((m.t === 'frame' || m.t === 'layerFrame' || m.t === 'surfaceFrame') && m.ack) {
          (port.postMessage as (x: ProjectorToMain) => void)({ t: 'frameAck', key: m.ack });
        }
        if (m.t === 'config') {
          surfaceRef.current = m.surface;
          playingRef.current = m.playing;
          // The operator's label for this projector when there is one, else the surface's name —
          // which is what this said before, so an unlabelled rig reads exactly as it always did.
          {
            const label = m.identity?.label || m.surface.name;
            setName(label);
            setDisplayName(m.identity?.display ?? '');
            setWindowed(!!m.identity?.windowed);
            // THE WINDOW'S OWN TITLE. Every output window was called "ARTLux — Output", which is the
            // one thing they all are: with four of them open in windowed mode the taskbar, the
            // window list and Alt-Tab offered four identical entries and no way to tell them apart.
            // Set from the renderer rather than at creation in main/projector.ts because main does
            // not know the label — it is project state, and it changes while the window is open.
            // Electron forwards a document.title change to the native title bar, which is also why
            // projector.html carries the fallback <title> for the moment before the first config.
            document.title = outputTitle(label, m.identity?.display);
          }
          setConnected(true);
          applyRender(m.render);
          // A slice borrows its source's picture, so it is classified by the SOURCE's type — that is
          // what decides whether this window renders locally or waits for pushed frames.
          sourcesRef.current = m.sources ?? [];
          const eff = resolveSource(m.surface, [m.surface, ...sourcesRef.current]) ?? m.surface;
          effTypeRef.current = eff.content.type;
          resync(m.playing);
          // DECODE ONLY WHAT THIS WINDOW DRAWS. A projector renders exactly one surface, but the
          // engine's mirror loop walked every layer in the document — so each output ran its own
          // decode ring over the whole show, and a window showing an IMAGE still decoded the
          // timeline's HAP video. At most two layers matter here: the one this surface (or the
          // surface a SLICE crops) is bound to, and a TRACKING surface's background layer — that one
          // stays in the set deliberately, because this window decodes it at display rate whereas the
          // streamed `layerFrame` fallback arrives at ~30 fps.
          const local: string[] = [];
          if (eff.content.type === SourceType.LAYER && eff.content.layerId) local.push(eff.content.layerId);
          if (eff.content.type === SourceType.TRACKING && eff.content.bgLayerId) local.push(eff.content.bgLayerId);
          configLocalRef.current = local;
          applyLocalLayers();
          if (!isStreamed(eff.content.type)) { frameRef.current?.close(); frameRef.current = null; }
        } else if (m.t === 'frame') {
        projStats.received++;
          frameRef.current?.close();
          frameRef.current = m.bitmap;
          frameGenRef.current++;
        } else if (m.t === 'frameIdle') {
          // The source has nothing to show — drop the held frame so we render black instead of
          // freezing on the last one. Bump the generation so the next real frame always uploads.
          frameRef.current?.close();
          frameRef.current = null;
          frameGenRef.current++;
        } else if (m.t === 'layerFrame') {
          engine.setLayerBitmap(m.layerId, m.bitmap); // TRACKING background / render-mode mesh layer
        } else if (m.t === 'layerFrameIdle') {
          engine.clearLayerBitmap(m.layerId); // main stopped sending — don't hold the last frame
        } else if (m.t === 'scene') {
          // Venue-mesh layer bindings, for the render-mode local decode set (the panel plugins get
          // the same message via the fan-out below — this is the window's own bookkeeping).
          sceneLayersRef.current = (m.scene3D.models ?? [])
            // Planes included: a screen bound to a locally-decodable codec clip (HAP/MP4) should
            // decode in this window at display rate like any mesh, not ride the ~30 fps stream.
            .filter((x) => x.visible && x.layerId)
            .map((x) => x.layerId!);
          applyLocalLayers();
        } else if (m.t === 'bakedMap') {
          // Held as DATA, not uploaded here: this handler can run before the canvas has a GL context
          // (the port is bridged on did-finish-load, the renderer builds the context in an effect),
          // and a map dropped on the floor would leave the output on the mesh warp with nothing
          // saying why. The draw loop uploads it on the next frame it can.
          bakedRef.current = m.map ? { ...m.map, uploaded: false, tried: false } : null;
          if (!m.map) glRef.current?.clearBakedMap();
          // Arriving or being withdrawn CHANGES THE MODE — see applyCalibMode.
          applyCalibMode();
        } else if (m.t === 'calib') {
          lastCalibRef.current = m;
          applyCalibMode();
          // applyCalibMode fans the EFFECTIVE message to the panels itself, so this must not also
          // fall through to the raw fan-out at the bottom — a panel that saw both would mount the
          // venue scene from the raw 'render' and never hear that it lost.
          return;
        } else if (m.t === 'timeline') {
          engine.setData(m.timeline);
        } else if (m.t === 'transport') {
          playingRef.current = m.playing;
          engine.setPlaying(m.playing); engine.seek(m.playhead);
          // A mirror is TOLD the show clock, never derives it — an effect SURFACE is drawn against it.
          engine.setExternalShowTime(m.showTime);
          resync(m.playing);
        } else if (m.t === 'boot') {
          bootingRef.current = m.booting;
          setBoot({ booting: m.booting, ready: m.ready, total: m.total });
        } else if (m.t === 'brightness') {
          brightnessRef.current = m.value;
        } else if (m.t === 'pluginData') {
          projectorChannelRegistry.get(m.channel)?.apply?.(m.payload); // e.g. LiDAR tracking snapshot → its store
        } else if (m.t === 'identify') {
          setIdentify(m.on);
        } else if (m.t === 'aid') {
          setAid(m.aid);
        } else if (m.t === 'edit') {
          setEditing(m.on);
          if (m.on) window.focus();
        }
        // Fan out to projector-panel plugins (calibration's calib / calibPattern / scene overlay).
        if (m.t === 'config' || m.t === 'scene') panelStateRef.current.set(m.t, m);
        panelMsgSubs.current.forEach((cb) => cb(m));
      };
      port.start();
      (port.postMessage as (m: ProjectorToMain) => void)({ t: 'ready' });
      lastMsgRef.current = performance.now(); // the producer is alive as of the handshake
    };
    window.addEventListener('message', onMsg);
    window.postMessage('artlux:projector-ready', '*');
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // --- render loop (refs only; fps-capped for performance mode) ---
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // ── A LOST GL CONTEXT RELOADS THIS OUTPUT ─────────────────────────────────────────────────────
    // A GPU-process crash (driver reset/TDR, driver crash, GPU OOM) kills this window's WebGL context,
    // and with it every program, texture and the calibration map. Nothing handled that: measured
    // 2026-10-24 with CDP Browser.crashGpuProcess in broadcast, both outputs went BLACK and stayed black
    // while the editor and the LEDs carried on. A reload rebuilds all of it from the editor's state on
    // the re-bridged port (main bridges on every load) — simpler and more complete than re-creating
    // each GL object, and a projector window holds nothing a reload loses. preventDefault() so Chromium
    // may restore contexts at all; the short delay lets the GPU process come back first. If WebGL still
    // cannot be created after the reload, try again every 2 s rather than sitting black.
    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    const reloadSoon = (why: string, ms: number) => {
      if (reloadTimer) return;
      console.error(`[projector] ${why} — reloading this output to rebuild it`);
      reloadTimer = setTimeout(() => location.reload(), ms);
    };
    const onContextLost = (e: Event) => { e.preventDefault(); reloadSoon('WebGL context lost (GPU crash or driver reset)', 500); };
    canvas.addEventListener('webglcontextlost', onContextLost);
    let gl: ProjectorGL;
    try { gl = new ProjectorGL(canvas); } catch (err) {
      console.error(err);
      reloadSoon('WebGL unavailable', 2000);
      return () => { canvas.removeEventListener('webglcontextlost', onContextLost); if (reloadTimer) clearTimeout(reloadTimer); };
    }
    glRef.current = gl;
    // Publish this output as NDI (~30 fps, capped resolution) when enabled. Extracted from the tail of
    // the loop because the calibrated-warp branch returns early and must still send — a calibrated
    // output's NDI feed was black for exactly that reason.
    const captureNdi = (now: number) => {
      if (!ndiSendRef.current || now - lastNdiRef.current < 33) return;
      lastNdiRef.current = now;
      const id = surfaceRef.current?.id;
      if (!id) return;
      const [mw, mh] = ndiCap(ndiFullResRef.current);
      const shot = gl.captureRGBA(mw, mh);
      if (shot) window.artlux?.pluginSend?.('ndi:send-frame', id, shot.width, shot.height, shot.data.buffer as ArrayBuffer);
    };
    let raf = 0; let lastDraw = -1e9;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (coveredRef.current) return;   // E1f-3: the native engine's window shows this output
      const cap = fpsCapRef.current;
      if (cap > 0 && now - lastDraw < 1000 / cap - 0.5) return;
      lastDraw = now;
      gl.setSize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
      const s = surfaceRef.current;
      const warp = warpRef.current;
      if (meshRef.current.src !== warp) meshRef.current = { src: warp, mesh: warp ? tessellateBezier(warp, RENDER_TESS) : null };
      const mesh = meshRef.current.mesh;
      // `overlay` is the warped alignment aid — a blended second pass through this same geometry,
      // drawn only once the texture is actually resident (aidWarpedRef), so the DOM copy and the GL
      // copy can never both be on the wall.
      // ⚠ THE SURFACE'S OWN OPACITY RIDES THE MASTER BRIGHTNESS, and until now it reached the wall
      // nowhere at all: frameEngine applies `content.opacity` for the LED sampler, the 2D preview and
      // the 3D scene, and NOTHING in the projector path ever read it. A surface dimmed to 40%, or
      // faded out by a cue, played at full on the projector — the one output an audience is looking at.
      //
      // Brightness is the right carrier rather than an alpha: a projector has nothing behind it to
      // blend with, so "less opaque" on a wall IS "less light". Multiplying into the existing uniform
      // also means it lands on every stage that already honours brightness, with no new plumbing and
      // no extra messages — the surface is already in this window's config.
      const opacity = surfaceOpacity(s);
      const opts = { cornerPin: pinRef.current, warp: mesh, softEdge: softRef.current, gamma: gammaRef.current, brightness: brightnessRef.current * opacity, colorGain: colorGainRef.current, blackLift: blackLiftRef.current, aa: AA_SAMPLES, overlay: aidWarpedRef.current };
      // ── THE COLD-START HOLD ─────────────────────────────────────────────────────────────────────
      // The main window is still decoding a freshly-opened project, so THIS OUTPUT SHOWS NOTHING —
      // black under the "PRELOADING SHOW" sign below. Half a look is worse than none: the warm pool has
      // parked layer 1 on its first frame while layers 2-4 are still empty, and a venue reading that as
      // "the show is broken" is exactly the call an operator should not have to make. Held at the DRAW,
      // not at the source, so everything else (transport, config, warp geometry, calibration overlays)
      // keeps flowing and the moment the gate arms the real picture is already there.
      //
      // ⚠ The sign is DOM, so an NDI send of this output carries the BLACK, not the words. That is the
      // right way round — an NDI consumer is another machine's input, not a person to be told things.
      // (Every early path below that draws something else forgets what was painted — `paintedRef.current.gen` — or a
      // still picture coming back with the same number could be skipped while this other frame is on the wall.)
      if (bootingRef.current) { gl.draw(null, opts); paintedRef.current.gen = undefined; return; }
      // ── UPLOAD THE BAKED MAP, ONCE, BEFORE THE BRANCH IT DECIDES ────────────────────────────────
      // Done here rather than in the message handler because the GL context only exists inside this
      // loop's closure, and a map can arrive before the canvas has one. Done BEFORE the
      // render-from-projector branch below because whether the map is USABLE is what releases that
      // branch — deciding on the map's presence instead would suppress the venue render on a machine
      // that then cannot draw the map, leaving a flat warp and no calibration at all.
      //
      // One attempt, not per frame: both failure modes are permanent (see ProjectorGL.canDrawBaked)
      // and the upload repacks ~10 MB into RGBA32F, which is not something to retry at 60 Hz.
      {
        const b = bakedRef.current;
        if (b && !b.tried) {
          b.tried = true;
          b.uploaded = gl.setBakedMap(b.w, b.h, b.uv) && gl.canDrawBaked();
          if (b.uploaded) gl.setBakedAlpha(b.alpha ?? null); // the rig blend, when the file carries one
          // Say which path is live, once. Two paths that draw the SAME silhouette is what made the
          // shadowed map look like it worked, and an operator at a venue has even less to go on than
          // a screenshot — so the window states it rather than leaving it to be inferred.
          if (b.uploaded) console.log(`[projector] baked calibration map ACTIVE — ${b.w}×${b.h}, render-from-projector superseded`);
          else console.warn('[projector] baked map unusable in this context — keeping the mesh path');
          applyCalibMode(); // usability is only knowable now, and it may release the venue render
        }
      }
      // ── NOTHING UNDER AN OPAQUE OVERLAY — UNLESS THERE IS A RESIDUAL WARP ───────────────────────
      // Render-from-projector mounts the calibrated 3D scene as an OPAQUE full-window layer above
      // this canvas, so every pixel drawn here is thrown away — while still costing a full-resolution
      // upload of the streamed frame plus the warp/blend pass, per frame, on the machine that can
      // least afford it. Skipped rather than paused: the loop keeps running, so the moment the mode
      // ends (or the overlay fails and unmounts) the very next frame paints normally.
      //
      // EXCEPT: neither manual nor auto calibration lands perfect in a real venue, so an operator has
      // to be able to nudge the result to finalise the mapping — and the warp stage lives HERE, not in
      // the panel. When a residual warp exists, the panel's canvas stops being an overlay and becomes
      // this stage's SOURCE, so the ordinary corner-pin / Bézier handles (and gamma, brightness, colour
      // gain) apply to the calibrated render exactly as they do to a flat output. One warp
      // representation, one handle editor, both paths.
      //
      // The identity case keeps the original early-return: no upload, no pass, nothing read — so an
      // output nobody has nudged is pixel-identical and cost-identical to before this existed. That is
      // the whole safety property; see hasResidualWarp for why it is not just `warp == null`.
      if (calibRenderRef.current) {
        paintedRef.current.gen = undefined;
        const src = panelSourceRef.current;
        const consume = !!src && hasResidualWarp(pinRef.current, warpRef.current);
        if (consume !== consumingPanelRef.current) {
          consumingPanelRef.current = consume;
          // Transition only, and `visibility` rather than `display`: a display:none canvas has no
          // layout box, so its drawing buffer collapses and we would sample a blank texture the frame
          // after we started warping. Hidden keeps it laid out and still rendering — it is the source
          // now, not the picture.
          if (src) src.style.visibility = consume ? 'hidden' : '';
        }
        // PATH C — a calibrated output with NO residual warp. ProjectorGL draws nothing here: the
        // panel's own canvas IS the output, shown directly. So the only place left to apply the
        // surface's opacity is the element, which blends it against the window's black — the same
        // result the brightness uniform gives on the other two paths, for no GPU work at all.
        if (src) {
          const dim = brightnessRef.current * opacity;
          const want = dim >= 0.999 ? '' : String(dim);
          if (src.style.opacity !== want) src.style.opacity = want;
        }
        if (!consume || !src) return;
        // ⚠ GEOMETRY ONLY — every photometric stage stays identity here, and NOT passing `opts`
        // wholesale is the point.
        //
        // The panel's composer has ALREADY applied the soft edge, the solved rig blend, the colour
        // gain and the black lift to these pixels (see ProjectorScene's BlendEffect / BlendLook).
        // Re-applying them here would square the blend alpha — a dark band at every projector overlap
        // that reads exactly like a mis-set blend gamma, which is the hardest thing to diagnose on a
        // wall at 2am. This is the same double-apply hazard `hwOwnsGeometry` guards on the NVAPI side.
        //
        // GAMMA stays identity, and for the reason this comment has always given: it does not apply on
        // this path, and honouring it only for warped outputs would make a calibration trim work on
        // some calibrated projectors and not others. Whether a gamma belongs on a calibrated render is
        // a separate question from bending it.
        //
        // BRIGHTNESS NO LONGER DOES, because it now carries the SURFACE'S OPACITY — and that is a show
        // value, not a trim. A cue that fades a surface out must take the light off the wall on every
        // output, calibrated or not; leaving this identity meant a calibrated projector kept playing at
        // full through a fade. It cannot double-apply: the panel's composer applies the soft edge, the
        // rig blend, the colour gain and the black lift — and no brightness at all (verified: there is
        // no brightness or opacity anywhere in ProjectorScene). The identity-warp case is handled
        // above, on the element itself, because this stage does not run there.
        //
        // aa:1 — the panel's canvas is already antialiased (its 3D geometry edges are the ones that
        // matter); this stage's MSAA would only smooth the warp mesh's outer boundary, which the soft
        // edge and blend already feather. At 1080p that is 2.1 M samples instead of 8.3 M per frame.
        //
        // No `srcGen`: a live canvas mutates in place, so it must re-upload every frame — the same
        // rule as a locally-decoded drawable below.
        gl.draw(src, { cornerPin: pinRef.current, warp: mesh, softEdge: NO_FEATHER, brightness: brightnessRef.current * opacity, aa: 1, overlay: aidWarpedRef.current });
        // An NDI send of a calibrated output used to be BLACK, because the capture below sat after the
        // early return. Warping restores it.
        captureNdi(now);
        return;
      }
      // ── PRODUCER LIVENESS — do not let a dead show LOOK healthy ─────────────────────────────────
      // This window has its own root and its own rAF, so it survives the main window's tree dying. It
      // used to survive it by lying: `frameRef` holds the last ImageBitmap and is only replaced by a
      // newer one, so a STREAMED surface froze on its final frame indefinitely, while a SELF_RENDER
      // surface (IMAGE/EFFECT/TRACKING) went right on animating off this window's own clock and
      // looked completely fine. The room saw a plausible picture with no show behind it — and on the
      // wire the native pacer's keep-alive held the rig at its last look, so that lied too.
      //
      // Nothing punctuates the port at a guaranteed rate except frames (~30 Hz) and transport/config
      // messages, so silence past PRODUCER_TIMEOUT_MS means the producer is gone. Drop the held frame
      // (black, not frozen) and re-show the existing "Waiting for the main window…" caption. A black
      // projector with a legible caption is the truth. Reported once per outage, as an 'aux' fault:
      // audited, never a relaunch — the main window's own detectors own that decision, and two
      // windows racing to relaunch the show is a bug.
      if (now - lastMsgRef.current > PRODUCER_TIMEOUT_MS) {
        if (!producerLostRef.current) {
          producerLostRef.current = true;
          setConnected(false);
          if (frameRef.current) { frameRef.current.close(); frameRef.current = null; frameGenRef.current++; }
          reportFault({ window: 'projector', scope: 'producer-lost',
            message: `no message from the main window for ${Math.round((now - lastMsgRef.current) / 1000)}s (output "${surfaceRef.current?.name ?? '?'}")` });
        }
        gl.draw(null, opts);
        paintedRef.current.gen = undefined;
        return;
      }
      if (producerLostRef.current) { producerLostRef.current = false; setConnected(true); }
      // A projector channel may GPU-render this surface's content itself (e.g. LiDAR tracking): the
      // plugin composites a source texture, we warp it — no CPU canvas, no host knowledge of content.
      const rch = s ? projectorChannelRegistry.all().find((c) => c.renderSource && c.appliesTo?.(s)) : undefined;
      const srcSize = rch && s ? rch.projectorSourceSize?.(s) : null;
      if (rch && s && srcSize) {
        gl.drawComposited(srcSize.w, srcSize.h,
          (rgl) => rch.renderSource!(rgl, s, { timeMs: now, getLayerDrawable: (id) => engine.getLayerDrawable(id) }),
          opts);
        paintedRef.current.gen = undefined;
      } else {
        // For HAP LAYER content getDrawable returns this window's locally-decoded canvas; for
        // other streamed sources it's null, so we fall back to the frame pushed from main.
        let src: CanvasImageSource | ImageBitmap | null = null;
        let srcGen: number | undefined;
        if (s) {
          // Classified by the EFFECTIVE type (a slice's source), but drawn from the surface itself —
          // getDrawable resolves the crop, so a slice hands back only its own region.
          if (SELF_RENDER.has(effTypeRef.current)) {
            src = getDrawable(s);
            // A finished still gets a generation, so it is uploaded once and not repainted on every vsync. Everything
            // else drawn here is procedural or moving and keeps none: upload every frame.
            const version = src && effTypeRef.current === SourceType.IMAGE ? stillVersion({
              surfaceType: s.content.type, sourceType: effTypeRef.current,
              isBitmap: src instanceof ImageBitmap, isCanvas: src instanceof HTMLCanvasElement,
              generation: getDrawableGeneration(s), sliceRect: s.content.sliceRect,
              width: (src as { width?: number }).width as number, height: (src as { height?: number }).height as number,
            }) : null;
            if (src && version !== null) srcGen = (stillGensRef.current ??= createStillGenerations())(src as object, version);
          }
          else if (isStreamed(effTypeRef.current)) {
            // (An engine-drawn type's own drawable here is only its info card: the pushed picture wins.)
            src = STREAMED.has(effTypeRef.current) ? getDrawable(s) : null;
            // Only the pushed ImageBitmap carries a generation. A locally-decoded drawable is a
            // live canvas that mutates in place, so it must be re-uploaded unconditionally.
            if (!src) { src = frameRef.current; srcGen = frameGenRef.current; }
          }
        }
        // ── THE BAKED PATH, PREFERRED WHEN A CALIBRATION FILE IS LOADED ────────────────────────
        // A baked map already encodes everything the mesh warp plus a render-from-projector scene
        // would have computed: the unwrap, the occlusion, the footprint edge. So it REPLACES the warp
        // rather than composing with it — running both would bend an already-bent picture.
        //
        // Uploaded here rather than in the message handler because the GL context only exists inside
        // this loop's closure, and the map can arrive before the canvas has one.
        // Uploaded above, before the render-from-projector branch — see the note there for why the
        // order matters. Still falls through to the mesh path if drawBaked declines, so a machine that
        // cannot take this path keeps exactly the output it had before.
        // ── DO NOT REPAINT PIXELS THAT DID NOT CHANGE ────────────────────────────────────────
        // `gl.draw` runs a 4xMSAA pass at output resolution plus a resolve blit — ~8.3 M samples and
        // a whole-frame copy — and it ran on EVERY vsync, whether or not the picture had moved. Only
        // the texture UPLOAD was ever gated. Against 25 fps content on a 60 Hz output that repainted
        // an identical frame ~58% of the time, per window; with several outputs visible at once on
        // one GPU that waste is what tips the rig from smooth into stuttering (measured: three
        // windows visible 55.4 draws/s and p95 49.6 ms, versus 59.5 and 33.8 with two of them
        // covered — the cost tracks how many are compositing, not which one has focus).
        //
        // ONLY a streamed bitmap or a finished still can be skipped, and the conditions are deliberately narrow:
        //   · `srcGen !== undefined` — a generation is the only honest "these pixels are the same"
        //     signal. A locally-decoded drawable (HAP, or mp4 in a window that decodes its own) is a
        //     live canvas/VideoFrame mutating IN PLACE, so it carries none and must always repaint.
        //   · nothing else that feeds the draw has moved — see paintDirtyRef.
        //   · not sending NDI: captureNdi reads the framebuffer back, and with no
        //     preserveDrawingBuffer there is nothing to read after a skipped pass.
        //   · REPAINT_MS is the backstop. Every skip condition above is a claim about state I might
        //     have got wrong; this bounds the damage of being wrong to a quarter second instead of
        //     "until the operator notices". A frozen output is worse than a wasted pass.
        //
        // Safe to simply not draw: the context is created without preserveDrawingBuffer, so the last
        // presented frame stays on screen. It is CLEARING and then not drawing that would go black.
        // The DRAWING BUFFER's size, not the CSS size: a move to a display with another scale factor resizes (and so
        // clears) the buffer while innerWidth/innerHeight stay as they were.
        const vw = canvas.width, vh = canvas.height;
        const canSkip = srcGen !== undefined && srcGen === paintedRef.current.gen
          && paintDirtyRef.current === paintedRef.current.dirty
          && vw === paintedRef.current.w && vh === paintedRef.current.h
          && !ndiSendRef.current
          && now - paintedRef.current.at < REPAINT_MS;
        if (canSkip) { projStats.skipped++; return; }
        paintedRef.current = { gen: srcGen, dirty: paintDirtyRef.current, w: vw, h: vh, at: now };

        projStats.draws++;
        if (srcGen !== undefined && srcGen !== projStats.lastGen) { projStats.uploads++; projStats.lastGen = srcGen; }
        else if (srcGen === undefined && src) projStats.uploads++; // a live canvas re-uploads every pass
        if (!(bakedRef.current?.uploaded && gl.drawBaked(src as TexImageSource | null, opts, srcGen))) {
          gl.draw(src as TexImageSource | null, opts, srcGen);
        }
      }
      captureNdi(now);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      canvas.removeEventListener('webglcontextlost', onContextLost); if (reloadTimer) clearTimeout(reloadTimer);
      cancelAnimationFrame(raf); gl.dispose(); glRef.current = null; frameRef.current?.close(); frameRef.current = null;
    };
  }, []);

  // Editable handles: the 16 Bézier control points, or the 4 corner-pin points.
  const handlePoints: [number, number][] = warp ? warp.points : [pin.tl, pin.tr, pin.br, pin.bl];
  const setHandle = (i: number, p: [number, number]) => {
    if (warpRef.current) {
      const pts = warpRef.current.points.slice(); pts[i] = p;
      setWarp({ points: pts });
    } else {
      setPin({ ...pinRef.current, [CORNER_KEYS[i]]: p });
    }
  };

  // --- dragging ---
  useEffect(() => {
    if (!editing) return;
    const norm = (e: PointerEvent): [number, number] => [
      Math.min(1, Math.max(0, e.clientX / window.innerWidth)),
      Math.min(1, Math.max(0, e.clientY / window.innerHeight)),
    ];
    const onMove = (e: PointerEvent) => { if (draggingRef.current != null) setHandle(draggingRef.current, norm(e)); };
    const onUp = () => { if (draggingRef.current != null) { draggingRef.current = null; commit(); } };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, warp]);

  // --- keyboard: nudge / reset / dismiss ---
  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => {
      // Esc-to-dismiss stays hardcoded (universal cancel). Reset + the four nudges resolve through the
      // keymap (defaults R / arrows) — see shortcuts/registry.ts `projector.*`.
      if (e.key === 'Escape') { setEditing(false); send({ t: 'editOff' }); return; }
      if (keymap.matches(e, 'projector.warpReset')) {
        if (warpRef.current) setWarp(makeBezierWarp(pinRef.current));
        else setPin(defaultCornerPin());
        commit(); return;
      }
      // Shift is an ORTHOGONAL modifier here (×10 step, read below), not part of the binding — so match
      // each direction against its binding with any leading Shift stripped (mirrors the timeline delete).
      const bare = eventToChord(e).replace(/^Shift\+/, '');
      const hit = (id: string) => keymap.resolve(id).includes(bare);
      const dxy: [number, number] | undefined =
        hit('projector.warpNudgeLeft')  ? [-1, 0] :
        hit('projector.warpNudgeRight') ? [1, 0]  :
        hit('projector.warpNudgeUp')    ? [0, -1] :
        hit('projector.warpNudgeDown')  ? [0, 1]  : undefined;
      if (!dxy) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const pts = warpRef.current ? warpRef.current.points : [pinRef.current.tl, pinRef.current.tr, pinRef.current.br, pinRef.current.bl];
      const idx = Math.min(selected, pts.length - 1);
      const [cx, cy] = pts[idx];
      setHandle(idx, [
        Math.min(1, Math.max(0, cx + (dxy[0] * step) / window.innerWidth)),
        Math.min(1, Math.max(0, cy + (dxy[1] * step) / window.innerHeight)),
      ]);
      commitDebounced();
    };
    window.addEventListener('keydown', () => { paintDirtyRef.current++; });
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, selected, warp]);

  // Calibration overlay: curved iso-lines for the Bézier patch, or the homography grid.
  const px = (p: [number, number]) => `${(p[0] * size.w).toFixed(1)},${(p[1] * size.h).toFixed(1)}`;
  const curveLines = (): string[] => {
    const lines: string[] = [];
    if (warp) {
      const LINES = 4, STEPS = 24;
      for (let a = 0; a <= LINES; a++) {
        const v = a / LINES, u = a / LINES;
        lines.push(Array.from({ length: STEPS + 1 }, (_, k) => px(evalBezier(warp, k / STEPS, v))).join(' '));
        lines.push(Array.from({ length: STEPS + 1 }, (_, k) => px(evalBezier(warp, u, k / STEPS))).join(' '));
      }
    } else {
      const m = squareToQuad(pin), N = 4;
      const seg = (uF: number | null, vF: number | null) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return px(applyH(m, uF ?? t, vF ?? t)); }).join(' ');
      for (let i = 0; i <= N; i++) { lines.push(seg(i / N, null)); lines.push(seg(null, i / N)); }
    }
    return lines;
  };
  // Faint Bézier control net (rows + columns of the 4×4 net).
  const netLines = (): string[] => {
    if (!warp) return [];
    const out: string[] = [];
    for (let j = 0; j < 4; j++) out.push([0, 1, 2, 3].map(i => px(warp.points[j * 4 + i])).join(' '));
    for (let i = 0; i < 4; i++) out.push([0, 1, 2, 3].map(j => px(warp.points[j * 4 + i])).join(' '));
    return out;
  };

  const sel = Math.min(selected, handlePoints.length - 1);
  const cornerOf = (i: number) => warp ? BEZIER_CORNERS.indexOf(i) : i; // -1 if interior/edge control point

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#000', overflow: 'hidden', cursor: editing ? 'default' : 'none' }}>
      <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />

      {/* Projector-panel plugins: full-window overlays on top of the base canvas (e.g. calibration's
          structured-light pattern / pose crosshair / render-from-projector). They own their own modes
          via the message stream — inert until their plugin gets a relevant message. */}
      {/* Contained, and `silent`: THE CANVAS ABOVE MUST SURVIVE. A throw in one of these unmounted
          ProjectorApp and took the <canvas> out of the DOM with it — the only path this app had to a
          genuinely black projector, from a plugin overlay that is inert most of the time. */}
      {projectorPanelRegistry.all().map((p) => (
        <ErrorBoundary key={p.id} scope={`plugin:${p.id}`} pluginId={p.id} faultWindow="projector" silent>
          <p.Component ctx={panelCtx} size={size} />
        </ErrorBoundary>
      ))}

      {/* Branding, top-left — WINDOWED OUTPUTS ONLY. A windowed output is a preview on the operator's
          own screen (testing a rig on one monitor), so a mark in the corner costs nothing and tells
          you at a glance which app the window belongs to. On a REAL projector the same mark would be
          a watermark burnt onto a venue wall for the length of the show, which is why it is gated
          rather than always on. Drawn from the one sanctioned source (shared/brandMarks, via components/brand), not
          hand-rolled — see the invariant.

          E6f: ONE BITMAP (components/brand/badge.ts), not DOM — the native engine composites the very
          same bitmap in its window of this output, so the two windows agree to the pixel. */}
      {/* E6i step 3: across an engine restart, the engine's last picture of this output (main hands it; it covers all of
          the above, which does not draw meanwhile). Under the badge: the engine draws the badge on its window, not
          into the picture it keeps. */}
      <HeldPicture />

      {windowed && <BadgeCanvas name={name} />}

      {/* ALIGNMENT AIDS — the physical-setup patterns. Under Identify and the boot sign (both are
          about "stop and read this"), over the content and the plugin panels (an aid you cannot see
          through a calibration overlay is no aid). */}
      {aid && (
        <AlignAids
          aid={aid} size={size} warped={hasResidualWarp(pin, warp)} dpr={window.devicePixelRatio || 1}
          svgOut={aidSvgRef} offscreenSvg={aidWarped}
        />
      )}

      {!connected && <div style={overlayCenter}>Waiting for the main window… {name}</div>}

      {/* PRELOADING SHOW — the cold-start hold, said on the output itself. Read from the floor of a
          venue, not from the operator's screen: big, dim (this is a projector pointed at a wall, and a
          white flash between shows is worse than the wait), and it names the output so a wall of six
          projectors tells you WHICH one you are looking at. It disappears by itself. */}
      {boot.booting && (
        <div style={overlayCenter}>
          <div style={{ textAlign: 'center', color: '#8a8f98' }}>
            <div style={{ font: '600 clamp(18px, 3.2vw, 54px) system-ui', letterSpacing: '0.14em' }}>PRELOADING SHOW</div>
            <div style={{ marginTop: '1.2em', font: '400 clamp(11px, 1.1vw, 18px) system-ui', color: '#5a5f68' }}>
              {name}{boot.total > 0 ? ` · ${boot.ready}/${boot.total} · ${boot.phase}` : ''}
            </div>
          </div>
        </div>
      )}

      {/* IDENTIFY — which physical machine is this? Nothing else in the app can answer that: the
          Outputs list knows the display id, and the room knows a projector in the ceiling, and only
          the projection itself joins the two. So the operator's label goes on the wall, large, with
          the display it is bound to and this window's actual raster underneath — the second line is
          what turns "the picture is wrong" into "that cable is in the wrong output".

          Over the content rather than instead of it, and dimmed behind a scrim: you identify a rig
          while it is showing something, and a full-white card on a projector aimed at an audience is
          not a neutral act. UNWARPED on purpose (it is DOM, not canvas) so it stays square and
          readable whatever the corner-pin, calibration or blend is doing to the picture below. */}
      {identify && (
        <div style={{ ...overlayCenter, background: 'rgba(0,0,0,0.55)' }}>
          <div style={{ textAlign: 'center', color: '#fff' }}>
            <div style={{ font: '700 clamp(28px, 7vw, 132px) system-ui', letterSpacing: '0.04em', lineHeight: 1.05 }}>{name || 'OUTPUT'}</div>
            <div style={{ marginTop: '0.8em', font: '500 clamp(12px, 1.6vw, 26px) system-ui', color: '#9aa0a8', letterSpacing: '0.12em' }}>
              {[displayName, `${size.w} × ${size.h}`].filter(Boolean).join('  ·  ')}
            </div>
          </div>
        </div>
      )}

      {editing && (
        <>
          <svg width={size.w} height={size.h} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {netLines().map((pts, i) => (
              <polyline key={`n${i}`} points={pts} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={1} strokeDasharray="4 4" />
            ))}
            {curveLines().map((pts, i) => (
              <polyline key={`c${i}`} points={pts} fill="none" stroke="rgba(0,255,170,0.55)" strokeWidth={1} />
            ))}
          </svg>
          {handlePoints.map(([nx, ny], i) => {
            const active = sel === i;
            const ci = cornerOf(i);
            const r = ci >= 0 ? 14 : 8;
            return (
              <div
                key={i}
                onPointerDown={(e) => { e.preventDefault(); setSelected(i); draggingRef.current = i; }}
                style={{
                  position: 'absolute', left: nx * size.w - r, top: ny * size.h - r, width: r * 2, height: r * 2,
                  borderRadius: '50%', border: `2px solid ${active ? '#00ffaa' : ci >= 0 ? '#ffffff' : 'rgba(255,255,255,0.7)'}`,
                  background: active ? 'rgba(0,255,170,0.25)' : 'rgba(255,255,255,0.12)',
                  cursor: 'grab', touchAction: 'none', boxSizing: 'border-box',
                }}
              >
                {ci >= 0 && (
                  <span style={{ position: 'absolute', left: r * 2 + 2, top: 2, font: '11px system-ui', color: active ? '#00ffaa' : '#fff', textShadow: '0 1px 2px #000', whiteSpace: 'nowrap' }}>
                    {CORNER_LABELS[ci]}
                  </span>
                )}
              </div>
            );
          })}
          <div style={hintBox}>
            {warp ? 'Drag Bézier points (corners + curve handles)' : 'Drag corners'} · arrows nudge (Shift ×10) · <b>R</b> reset · <b>Esc</b> done
          </div>
        </>
      )}
    </div>
  );
};

const overlayCenter: React.CSSProperties = {
  position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
  color: '#666', font: '12px system-ui', pointerEvents: 'none',
};
const hintBox: React.CSSProperties = {
  position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)',
  padding: '6px 12px', borderRadius: 6, background: 'rgba(0,0,0,0.7)', color: '#ddd',
  font: '12px system-ui', whiteSpace: 'nowrap', pointerEvents: 'none',
};

/** E6f: the windowed output's badge — the one bitmap (components/brand/badge.ts) the engine composites too. */
export function BadgeCanvas({ name }: { name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [css, setCss] = useState<[number, number] | null>(null);
  useEffect(() => {
    let live = true;
    const dpr = window.devicePixelRatio || 1;
    void badgeBitmap(name, dpr).then((b) => {
      const c = ref.current;
      if (!live || !b || !c) return;
      c.width = b.width; c.height = b.height;
      c.getContext('2d')?.drawImage(b, 0, 0);
      setCss([b.width / dpr, b.height / dpr]);
    });
    return () => { live = false; };
  }, [name]);
  return (
    <canvas ref={ref} style={{ position: 'absolute', left: BADGE.left, top: BADGE.top, opacity: BADGE.opacity, pointerEvents: 'none',
      width: css?.[0] ?? 0, height: css?.[1] ?? 0 }} />
  );
}
