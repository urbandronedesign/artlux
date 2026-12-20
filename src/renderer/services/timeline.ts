import { Timeline, VideoClip, SurfaceContent, SourceType, LayerBlendMode, StateMachine, isContentClip, clipFadeAlpha, defaultTimeline, timelineEnd, timelineStart, timelineDuration } from '../types';
import { resolveMediaUrl } from './mediaCache';
import * as contentSource from './contentSource';
import * as codecResidency from './codecResidency';
import { clipKindRegistry, videoCodecRegistry, smTriggerRegistry } from '../host/registries';
import { automationTargetRegistry } from '../host/registries';
import { sampleLane, type Cursor } from './automation';
import * as oscOut from './oscOut';
import { oscLaneDef } from './oscOut';
import { videoAudioOf, videoAudioOutlook } from './videoAudio';
import type { AutomationLane, Keyframe, TimelineAudio } from '../types';
import type { AutomationTargetProvider } from '@artlux/sdk/renderer';
import type { VideoCodecContribution } from '@artlux/sdk/renderer';
import * as fsm from './stateMachine';
import type { TransportIntent, SmContext } from './stateMachine';
import * as cueBus from './cueBus';
import * as oscInbox from './smOscInbox';
import * as renderClock from '../engine/renderClock';

// Per-window video-layer timeline engine. The single source of playback time so React
// never re-renders per frame (mirrors dmxSignal/livePreview). One <video> per layer
// (track); as the playhead crosses clip boundaries the layer video's source is swapped.
// The main window advances the playhead itself; the Scene window runs in `external` mode
// and is driven by the bridged transport.
//
// Files the browser <video> can't decode (HAP; later DXV / native MP4) are handled by a plugin
// VideoCodec: for those we pull the exact frame for the playhead from the codec and it paints a
// per-layer canvas we draw like a <video>.

// A layer's playback state: a browser <video> for normal clips, plus a lazily-created canvas fed by
// a plugin VideoCodec for codec clips. `mode` says which is live this frame.
type CodecState = { path: string; canvas: CanvasImageSource | null; codecId: string };
type LayerVid = {
  el: HTMLVideoElement; clipId: string | null; srcPath: string | null;
  // A WHOLE-FILE CLIP ON A LOOPING TIMELINE (syncCodecLayer): the laps played and the last clip time, for the codec's
  // running loop clock (the SDK's layerFrame `loopSec`).
  laps?: number; lastClipTime?: number;
  mode: 'video' | 'codec' | 'content' | null; codec: CodecState | null;
  // THE LAST GOOD FRAME. A seeking <video> reports readyState < 2 and is not drawable — and the
  // compositor clears then repaints from live drawables, so an undrawable element means BLACK, not a
  // frozen picture. Nothing else in the main-window path retains a frame. We snapshot the element the
  // moment before a seek destroys it, and draw this while the decoder catches up: a scrub then lags by
  // a frame or two instead of strobing black. Only written when a seek is actually issued — idle pause
  // and steady playback pay nothing for it.
  hold?: HTMLCanvasElement | null;
  // 'content' mode: a generalized source clip (image/effect/camera/spout/ndi/dmx/tracking) is live
  // on this layer; pixels come from contentSource keyed by `layer:<id>`.
  content?: SurfaceContent; contentClipId?: string | null; contentLocalTime?: number;
};

const layerKey = (layerId: string): string => `layer:${layerId}`;

// Per-scene decoupled timelines: each scene owns its own timeline, so each needs its own pool of
// per-layer <video> elements. `pools` is keyed by poolKey (scene.id, or '__global__' for the shared
// fallback timeline). Exactly ONE pool is ACTIVE (playing) at a time — `layerVideos` always points at
// pools.get(activeKey), so the frame loop / syncLayer / drawable readers are unchanged; a warm-swap
// just repoints `layerVideos` at an already-decoded standby pool. WARM standby pools hold paused
// <video>s (a decoder, ~0 CPU) pre-rolled to the timeline's first frame so promotion is hitless.
export const GLOBAL_POOL = '__global__';
type LayerPool = Map<string, LayerVid>;
const pools = new Map<string, LayerPool>([[GLOBAL_POOL, new Map()]]);
// The DOCUMENT behind each pool. The pools above hold <video> elements; judging whether a pool could
// go on stage (poolReadiness) needs its timeline too, and the state machine asks that of a scene it is
// about to cut to — see contentReadyFor / SmTransition.waitForContent. Written wherever a pool is, and
// dropped with it, so it cannot outlive what it describes.
const poolDocs = new Map<string, Timeline>();
let activeKey = GLOBAL_POOL;
let layerVideos: LayerPool = pools.get(GLOBAL_POOL)!;
// External mirror windows (Scene / projector) don't decode: the main window decodes once
// and streams each layer's frame here as a transferable ImageBitmap (keeps concurrent
// hardware-decode sessions to one — see App.tsx scene/projector frame pumps).
const layerBitmaps = new Map<string, ImageBitmap>();

// --- Program: the whole timeline composited (all contributing layers, z-ordered). Built once per
// frame in the main window only when a consumer wants it (a surface routed to SourceType.PROGRAM).
// Mirror windows receive the composited frame over the bridge like any other surface drawable.
// Sentinel layerId: a 3D plane/mesh (SceneModel.layerId) set to this shows the whole timeline
// program instead of a single layer — see useLayerTexture.
export { PROGRAM_LAYER_ID } from './programLayer';
import { PROGRAM_LAYER_ID } from './programLayer';
// The composite is sized to its biggest contributing source (see buildProgram), between these bounds.
// The floor is the historic fixed size, so a show that never had a source bigger than 720p renders
// byte-identically to before. The ceiling is a cost bound, not a quality one: every drawImage in the
// composite scales with the area, once per frame, in the main window — the same window running the
// frame engine.
const PROGRAM_MIN_W = 1280, PROGRAM_MAX_W = 3840;
let programW = PROGRAM_MIN_W, programH = 720;
let programCanvas: HTMLCanvasElement | null = null;
let programCtx: CanvasRenderingContext2D | null = null;
const programConsumers = new Set<string>(); // surfaces + 3D planes that want the program built
let programActive = false; // derived from programConsumers — build the composite each frame
let programReady = false;  // the canvas holds a freshly composited frame this run
const blendOp = (m?: LayerBlendMode): GlobalCompositeOperation =>
  m === 'add' ? 'lighter' : m === 'screen' ? 'screen' : m === 'multiply' ? 'multiply' : 'source-over';

const subs = new Set<(playhead: number) => void>();
// Transport intents emitted by the FSM control layer (main window only). App subscribes and
// turns them into React transport state, so App stays the single writer of `playing`.
const intentSubs = new Set<(i: TransportIntent) => void>();
const emitIntent = (i: TransportIntent): void => { intentSubs.forEach(cb => cb(i)); };

let data: Timeline = defaultTimeline();
let playing = false;
let external = false; // true in mirror windows (Scene/projector) — playhead set from the bridge
// In a mirror window, decode HAP layers locally instead of consuming streamed frames. HAP has
// no hardware-decode-session limit (it's CPU/SIMD + GPU block upload), so each visible window
// can decode it — and a VISIBLE window (the fullscreen projector) runs full-speed, whereas the
// hidden broadcast main window throttles its rAF and starves the streamed-frame pump.
let hapLocal = false;
// The layers THIS window actually draws (mirror windows only; null = every layer). See the frame
// loop's layer sync — a projector renders one surface, so decoding the whole document there is work
// nobody ever looks at, multiplied by the number of outputs.
let localLayers: Set<string> | null = null;
let playhead = 0;
// Monotonic clock anchor: performance.now() (ms) corresponding to playhead==0. The playhead is
// derived as (now - originMs), so it never accumulates rAF-jitter drift and the source-frame
// cadence stays uniform against the display refresh. Mirror windows phase-lock this anchor to the
// bridged transport (see seek) with a gentle slew instead of a hard resync snap.
let originMs = 0;
// ── THE SHOW CLOCK ───────────────────────────────────────────────────────────────────────────────
// ONE TRANSPORT, TWO PLAYHEADS. `playhead` is the SCENE clock (the BOUND document's time). `showTime`
// is the SHOW clock — the time the global audio bed and the GLOBAL timeline's automation (the base
// layer) ride. Both are DERIVED from performance.now() against their own anchor, both are gated on the
// SAME `playing` flag, and there is still exactly one rAF, one `playing`, one <video> pool. What is new
// is a second derived TIME VALUE, not a second transport.
//
// WHY IT NEEDS ITS OWN ANCHOR: originMs is re-anchored at several sites (mainSeek, the underrun branch,
// the loop wrap, the end-stop park, the paused hold, setPlaying(true), the mirror snap/slew — and since the
// engine, start() and a renderClock epoch change; `grep "originMs ="` is the count, not this list). A single
// anchor cannot carry two times that are REQUIRED to diverge — and divergence is the whole point: a
// scene recall mainSeeks the playhead to the scene's in-point, and the bed must not hear it.
//
// WHILE GLOBAL IS BOUND (the pill) THE TWO ARE THE SAME NUMBER. That identity is maintained by seek(), which
// tests clocksCoincident(). There used to be a second predicate here — isGlobalDocBound() — because a scene
// with no timeline of its own bound the GLOBAL doc under a scene's pool key, so "which document is bound"
// and "are the clocks equal" could disagree. That state was deleted on 2026-07-14 (Scene.timeline is now
// required), and the two questions collapsed into one. See clocksCoincident().
//
// THE SHOW CLOCK IS SILENT. It NEVER emits a TransportIntent and NEVER pulses hitEnd: the bed wrapping
// is not a show event, and firing 'onTimelineEnd' off it would advance the state machine behind the
// operator's back. It only WRAPS (global loop on) or PARKS (global loop off) — and the park is PUBLISHED
// on isShowAtEndBound(), because a consumer riding a frozen clock has to know it is frozen.
let showTime = 0;
let showOriginMs = 0;
// The GLOBAL timeline document, pushed by App. `data` is ALWAYS the BOUND doc, so this is the engine's
// only handle on the global one — and the show clock is bounded by ITS [start, end): the global
// timeline's Length is the SHOW's length, and the bed lives inside it.
let globalDoc: Timeline = defaultTimeline();
let raf = 0;
let prevPlayhead = 0; // previous frame's playhead — for FSM crossing detection
// End-of-timeline latch. The engine cannot write `playing` (App owns it), so it emits a 'pause'
// intent — which takes a React round-trip to come back. Without this latch we would emit one intent
// per frame for the whole trip. Cleared by any seek and by pressing play again.
let endLatched = false;
let hitEnd = false; // true for exactly the frame the playhead reached the end — feeds the FSM trigger
// ── THE HOLD (Timeline.holdAtEnd) ────────────────────────────────────────────────────────────────
// TRUE FOR EVERY FRAME THE SCENE CLOCK IS PARKED ON ITS LAST FRAME WITH THE TRANSPORT STILL RUNNING.
// The state's picture is over; the SHOW is not. `playing` is untouched, so the show clock, the audio
// bed and the global automation run straight through it — which is the entire difference between a
// hold and the plain end-stop (that one emits `pause`, and `playing:false` freezes both clocks).
//
// ⚠ DERIVED PER FRAME, NEVER LATCHED, and that is a correctness argument rather than a style one. A
// latch would have to be cleared by mainSeek, swap's two arms, setPlaying, the loop wrap, the
// document-edit clamp and setGlobalDoc — seven sites, the same seven that re-anchor originMs (see the
// show-clock note above). One missed site leaves the machine believing a running show is still held:
// `requireEnd` transitions fire early and the audio driver keeps a container silenced. Recomputing it
// where the park actually happens makes every one of those sites correct by construction, for free.
//
// Read by: the FSM (SmContext.held → SmTransition.requireEnd), the audio driver (via
// host.show.getStatus().held — a frozen clock must not be reconciled against; see isBoundHeld) and
// the HOLDING chips in the UI.
let held = false;
const SLEW = 0.1; // fraction of residual drift a mirror window corrects per transport update

// The project-level state machine (set by App via setStateMachine). Lives here — not in `data` — so
// it runs independently of the timeline document and can drive scenes while the transport is stopped.
let projectSm: StateMachine | undefined;
// The time THIS frame was computed for (ms, renderClock domain), for the live clock anchor (E5/W4,
// renderer/live/broker.ts): an anchor stamped with the moment a subscriber happened to run would carry
// the frame's own work time as clock error. Set at the top of runFrame, read through getFrameTimeMs().
let frameMs = 0;
let frameNowSec = 0; // wall clock (seconds) sampled each frame — the FSM's standalone clock

// ── THE COLD-START ARM ───────────────────────────────────────────────────────────────────────────
// The FSM is HELD while a freshly-opened project's first look is still loading (services/bootGate).
// warmPool() is fire-and-forget — it kicks blob reads, codec probes and first-frame seeks and returns
// immediately — so on the frame after applyProjectData the machine would otherwise initialize, enter
// `initialStateId`, run its `play` entry action and start the show against decoders that hold NOTHING:
// a <video> below readyState 2 is undrawable and buildProgram clears to black, so the opening seconds
// go out black on the projectors AND on the LED output. Worse, 'afterDelay' rides a WALL clock that
// starts the moment the state is entered — an opening state with a 5s dwell can expire before its
// content ever appeared on stage.
//
// It gates ONLY fsm.tick(). Not the clock (nothing plays yet — `playing` is false until something
// asks), not syncLayer (the pre-roll needs the compositor to keep drawing what it has), and not the
// end-stop's deferred pause (see the tick site). Defaults to TRUE so every window/path that never
// opens a project — mirrors, a bare session, the projector — behaves exactly as before.
let armed = true;
const armedSubs = new Set<(a: boolean) => void>();

// Is a clip live under the playhead on this layer? (for the FSM 'onClipEnd' trigger)
const clipActive = (layerId: string, t: number): boolean => activeClip(layerId, t) != null;
// Per-frame context handed to the FSM runtime. `atEnd` is the one-frame end-of-timeline pulse (hitEnd,
// reset at the top of every frame) — the FSM's 'onTimelineEnd' trigger, and hitEnd's only reader.
// PLUGIN-OWNED TRIGGERS, resolved here so stateMachine.ts keeps importing nothing but types. An
// UNREGISTERED source is INERT (false), never truthy: a project may name a trigger whose plugin is
// disabled or newer than this build, and an unknown condition must not advance a show. A source that
// THROWS is inert too — a plugin's evaluation bug must not take the state machine down with it, and
// the FSM tick's own try/catch is too coarse (it would skip every other transition that frame).
const pluginTrigger = (source: string, params: Record<string, unknown>, stateEnteredAtSec: number): boolean => {
  const t = smTriggerRegistry.get(source);
  if (!t) return false;
  try { return !!t.fires(params, { nowSec: frameNowSec, stateEnteredAtSec, held }); }
  catch (e) { console.error(`[timeline] trigger source "${source}" threw`, e); return false; }
};
// Would cutting to this scene put a picture on stage, or black? The pool key IS the scene id, and
// poolReadiness answers exactly this question for the boot gate — asking it here re-drives the
// pre-roll too, which is what makes a `waitForContent` wait actually productive rather than a pause.
// A scene with no warmed pool and no timeline to judge is "ready" by omission, same as the gate.
const contentReadyFor = (sceneId: string): boolean => {
  const tl = poolDocs.get(sceneId);
  return tl ? poolReadiness(sceneId, tl).ready : true;
};

const smContext = (): SmContext => ({ markers: data.markers ?? [], clipActive, emit: emitIntent, recallScene: (id, fadeSec) => cueBus.requestRecall(id, fadeSec), fireCue: (id) => cueBus.requestFireCue(id), nowSec: frameNowSec, atEnd: hitEnd, held, contentReady: contentReadyFor, pluginTrigger, oscHit: oscInbox.hit });

function getLayerVideo(layerId: string, pool: LayerPool = layerVideos): LayerVid {
  let lv = pool.get(layerId);
  if (!lv) {
    const el = document.createElement('video');
    el.muted = true; el.playsInline = true; el.loop = false; el.crossOrigin = 'anonymous';
    lv = { el, clipId: null, srcPath: null, mode: null, codec: null };
    pool.set(layerId, lv);
  }
  return lv;
}

// Topmost clip on a layer covering time t (later clips win on overlap).
function activeClip(layerId: string, t: number): VideoClip | null {
  let found: VideoClip | null = null;
  for (const c of data.clips) {
    if (c.layerId === layerId && t >= c.start && t < c.start + c.duration) found = c;
  }
  return found;
}

// E3k — the clip a track cuts to when `c` ends (activeClip at its end: none across a gap, the later of two
// overlapping clips as everywhere), and the codec playing it when it is a probed video (else null).
function nextOf(layerId: string, c: VideoClip | null): { clip: VideoClip; codec: string | null } | null {
  if (!c) return null;
  const n = activeClip(layerId, c.start + c.duration);
  if (!n || n.id === c.id) return null;
  if (isContentClip(n)) return { clip: n, codec: null };
  const codec = videoCodecRegistry.forPath(n.path);
  return { clip: n, codec: codec && codec.probed(n.path) === true ? codec.id : null };
}

// Stop holding any generalized-content source this layer had live (clip ended / changed away).
function releaseContent(lv: LayerVid, layerId: string): void {
  if (lv.mode === 'content' || lv.content) contentSource.release(layerKey(layerId));
  lv.content = undefined; lv.contentClipId = null;
}

// ── FORGET, IN EVERY POOL, THAT A LAYER HELD A CONTENT SOURCE ────────────────────────────────────
// PAIR THIS WITH EVERY BARE `contentSource.release(layerKey(...))` IN THIS FILE. The registry is keyed
// `layer:<id>` GLOBALLY; the "do I already hold this?" memo (`lv.content` / `lv.contentClipId`) is
// PER POOL. Four sites released the registry entry while leaving the memo standing, and
// syncContentLayer's guard — `lv.contentClipId !== clip.id || lv.content !== content` — then read
// "already acquired" and NEVER RE-ACQUIRED. The layer drew nothing for the rest of the session.
//
// That is exactly the shape of "an image on a track goes black once the show cycles back to its
// state": a swap away releases the outgoing scene's layers, and BOTH halves of the guard survive the
// round trip byte-identically — the clip id obviously, and `clip.content` because normalizeTimeline
// SHALLOW-copies each clip (sanitizeClip is `{...c, …numbers}`), so the content object keeps its
// identity across every re-normalisation of the same scene.
//
// Why only IMAGE was reported: getDrawable re-creates a missing EFFECT on the spot, so effects
// self-heal; IMAGE / VIDEO / CAMERA / DMX-in and every plugin live source return null on a missing
// entry and stay black. It is not an image bug — image is just the one that shows it.
//
// Every pool, not merely the outgoing one: the key it frees is global, so any pool holding that layer
// id has a memo that is now a lie.
function forgetLayerContent(layerId: string): void {
  for (const pool of pools.values()) {
    const lv = pool.get(layerId);
    if (!lv) continue;
    lv.content = undefined; lv.contentClipId = null;
    if (lv.mode === 'content') lv.mode = null;
  }
}

// How long to wait for one layer <video> seek during a non-realtime render.
//
// Not "generous because a render may be slow" — that reasoning applies to the render, not to one seek
// inside a per-frame loop, where a wait that never succeeds multiplies by the frame count and reads as
// a hung application rather than as a failed seek.
const EXACT_SEEK_TIMEOUT_MS = 3_000;

/**
 * Seek a layer's <video> to `target` and WAIT for it. Resolves false when it cannot get there.
 *
 * The live path (syncVideoLayer, just above) deliberately does NOT wait: a show would rather draw a
 * frame one late than stall, and it holds the outgoing picture through the seek. A render cannot make
 * that trade — an unawaited seek means the element is still showing the PREVIOUS frame when the
 * compositor reads it, so the file gets a frame that was never at that time.
 */
function seekLayerVideoExact(el: HTMLVideoElement, target: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (el.readyState >= 2 && Math.abs(el.currentTime - target) < 1e-4) { resolve(true); return; }
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      el.removeEventListener('seeked', onSeeked);
      el.removeEventListener('error', onError);
      clearTimeout(timer);
      resolve(ok);
    };
    const onSeeked = () => done(el.readyState >= 2);
    const onError = () => done(false);
    el.addEventListener('seeked', onSeeked);
    el.addEventListener('error', onError);
    const timer = setTimeout(() => done(false), EXACT_SEEK_TIMEOUT_MS);
    try { el.currentTime = Math.max(0, target); } catch { done(false); }
  });
}

/**
 * Settle ONE layer on exactly the frame at `t`, awaited. Returns a refusal sentence, or null on success.
 *
 * ⚠ IT REUSES syncLayer FOR THE DISPATCH, and that is the point. Which clip is under the playhead,
 * whether it is a content clip, whether a codec claims the file, when to open a decoder and when to
 * release one are all decided in exactly one place; a second copy here would be a second definition of
 * what a layer IS, and the two would disagree the first time one learned something. This only UPGRADES
 * the two cases that can answer approximately — a codec frame and a <video> seek — after the fact.
 */
async function settleLayerExact(layerId: string, t: number): Promise<string | null> {
  syncLayer(layerId, t);                       // the one dispatch: opens/releases, sets mode + clipId
  const clip = activeClip(layerId, t);
  if (!clip) return null;                      // nothing under the playhead is legitimately black
  const lv = layerVideos.get(layerId);
  if (!lv) return null;
  const clipTime = t - clip.start + clip.inPoint;

  if (lv.mode === 'codec' && lv.codec) {
    const codec = videoCodecRegistry.get(lv.codec.codecId);
    if (!codec?.frameExact) return `the ${lv.codec.codecId} codec cannot answer an exact frame`;
    // NOT named `frame`: fnBody() in verify-invariants anchors on `const frame = ` to locate the rAF
    // frame() function, so a local by that name silently redirects a guard to this body instead.
    const exact = await codec.frameExact(layerId, lv.codec.path, clipTime);
    if (!exact) return `no frame at ${clipTime.toFixed(3)}s of ${clip.path.split(/[\\/]/).pop()}`;
    lv.codec.canvas = exact;
    return null;
  }
  if (lv.mode === 'video') {
    return (await seekLayerVideoExact(lv.el, clipTime))
      ? null
      : `could not seek ${clip.path.split(/[\\/]/).pop()} to ${clipTime.toFixed(3)}s`;
  }
  if (lv.mode === 'content' && clip.content) {
    return (await contentSource.prepareExact(layerKey(layerId), clip.content, clipTime))
      ? null
      : `a ${String(clip.content.type)} clip cannot be rendered off the wall clock`;
  }
  return null;
}

function syncLayer(layerId: string, t: number): void {
  const lv = getLayerVideo(layerId);
  const clip = activeClip(layerId, t);
  if (!clip) {
    if (!lv.el.paused) lv.el.pause();
    releaseContent(lv, layerId);
    // A REAL GAP MUST STILL GO BLACK. The hold covers a decoder opening mid-cut, never "this track has
    // nothing under the playhead" — keeping it here would freeze a finished clip on the wall forever.
    lv.hold = null;
    lv.clipId = null; lv.mode = null;
    return;
  }

  // Generalized content clip (image/effect/camera/spout/ndi/dmx/tracking).
  if (isContentClip(clip)) {
    // Mirror windows (Scene/projector) consume the streamed bitmap rather than opening their own
    // live receivers — keep this main-window-only, like the non-HAP <video> path below.
    if (external) { if (!lv.el.paused) lv.el.pause(); releaseContent(lv, layerId); lv.mode = null; lv.clipId = clip.id; return; }
    syncContentLayer(layerId, lv, clip, t);
    return;
  }
  // Switching from a content clip back to a video/HAP clip: drop the content source first.
  if (lv.mode === 'content' || lv.content) releaseContent(lv, layerId);

  // Codec clips (HAP, …) can't go through the <video>; pull the playhead's frame from the plugin codec.
  const codec = videoCodecRegistry.forPath(clip.path);
  if (codec) {
    const known = codec.probed(clip.path);
    if (known === undefined) { void codec.probe(clip.path); return; } // still probing
    if (known) { syncCodecLayer(layerId, lv, clip, t, codec); return; } // decode locally (any window)
    // known === false → the codec declined (e.g. a non-HAP .mov / H.264); fall through to <video>.
  }
  // Non-HAP clips are only decoded in the main window; mirror windows consume streamed frames.
  if (external) { lv.mode = null; return; }
  syncVideoLayer(lv, clip, t);
}

// Snapshot the element's current frame so we can keep showing it while a seek is in flight. Called
// ONLY on the frames where we are about to issue a seek — i.e. never during idle pause, and only on a
// real drift correction during playback. A no-op if there is nothing good to keep.
function captureHold(lv: LayerVid): void {
  const el = lv.el;
  if (el.readyState < 2 || !el.videoWidth || !el.videoHeight) return;
  if (!lv.hold) lv.hold = document.createElement('canvas');
  if (lv.hold.width !== el.videoWidth || lv.hold.height !== el.videoHeight) {
    lv.hold.width = el.videoWidth; lv.hold.height = el.videoHeight;
  }
  const ctx = lv.hold.getContext('2d');
  if (!ctx) return;
  try { ctx.drawImage(el, 0, 0); } catch { /* not drawable this frame — keep whatever we had */ }
}

function syncVideoLayer(lv: LayerVid, clip: VideoClip, t: number): void {
  if (lv.srcPath !== clip.path) {
    // A streaming url is valid the instant it is built, so there is no "not loaded yet" branch to
    // return from any more — the element simply starts fetching the ranges it needs. What used to be
    // here (bail, kick a whole-file read, hope a later pass finds it) is the shape that let a pool
    // promote on an empty element; see warmPoolVideos.
    lv.el.src = resolveMediaUrl(clip.path); lv.srcPath = clip.path; lv.hold = null; // new FILE: the held frame is a lie
  }
  lv.clipId = clip.id;
  lv.mode = 'video';
  const target = t - clip.start + clip.inPoint;
  if (lv.el.readyState >= 1) {
    const drift = Math.abs(lv.el.currentTime - target);
    // Seek when the element is NOT WHERE WE WANT IT — and only then. This used to read
    // `if (!playing || drift > 0.25)`, which short-circuits: while paused, `drift` was never
    // consulted, so EVERY rAF frame assigned `currentTime` — to the value the element already held.
    // In Chromium an assignment starts a seek; the next one lands 16 ms later, before the previous can
    // finish. The element never completed a seek, `seeking` never cleared, `readyState` never climbed
    // back to 2 — so layerDrawable() (below) returned null, buildProgram() cleared and skipped the
    // layer, and THE OUTPUT WENT BLACK ON PAUSE, on the main window and on every projector. It
    // re-seeked 60×/s to where it already was and starved itself of the frame it had already decoded.
    // (Measured: playhead 1.962, currentTime 1.962, seeking=true, readyState=1. See
    // scratch/videoseek-sim.mjs, which reproduces the black and proves this predicate holds the frame.)
    // Paused, the threshold is HALF A FRAME: below that the element is already showing the frame we
    // want, and touching currentTime can only destroy it. A real scrub still moves the target by more
    // than that, so scrubbing still seeks, frame-exactly, exactly as before.
    if (drift > (playing ? 0.25 : frameSec(data) * 0.5)) {
      captureHold(lv);   // keep the frame we are about to destroy — a seek makes the element undrawable
      try { lv.el.currentTime = Math.max(0, target); } catch { /* ignore */ }
    }
  }
  if (playing) { if (lv.el.paused) lv.el.play().catch(() => {}); }
  else if (!lv.el.paused) lv.el.pause();
}

// ── MEASUREMENT ONLY: when does a layer have NO PICTURE? ─────────────────────────────────────────
// layerFrame() returns null when the codec cannot supply the frame asked for — still opening the
// file, or its ring has not decoded that index. That is the codec-agnostic signal for what an
// operator sees as a stutter, and it is the one earlier attempts LACKED: resident bytes say
// something is cached, not that the frame being requested is there.
//
// Logs clip SWITCHES and GAPS so the two can be correlated — a burst of gaps right after a switch
// means the next clip on a track is being loaded when the playhead reaches it. One comparison per
// layer per frame; a push only on a transition. Changes no behaviour.
// Read with window.__artluxLayerGaps() / reset with __artluxLayerGapsReset().
const GAP_LOG_MAX = 500;
interface GapEvent { t: number; kind: 'switch' | 'gap'; layerId: string; clipId: string; name: string; head: number }
const gapLog: GapEvent[] = [];
function gapNote(kind: GapEvent['kind'], layerId: string, clip: VideoClip, head: number): void {
  gapLog.push({ t: Math.round(performance.now()), kind, layerId, clipId: clip.id,
    name: (clip.path.split(/[\/]/).pop() || clip.path).slice(0, 40), head: +head.toFixed(3) });
  if (gapLog.length > GAP_LOG_MAX) gapLog.shift();
}
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>)['__artluxLayerGaps'] = () => gapLog.slice();
  (window as unknown as Record<string, unknown>)['__artluxLayerGapsReset'] = () => { gapLog.length = 0; };
}

// Snapshot whatever the codec last gave this layer, so a BOUNDARY does not black the output.
//
// ⚠ A COPY, NOT THE SOURCE OBJECT. The mp4 codec hands back a live `VideoFrame` from a bounded ring
// (MAX_BUFFER) and CLOSES it on eviction; holding that reference would hand the compositor a closed
// frame a moment later. HAP hands back a canvas it repaints in place, which is just as wrong to keep.
// One drawImage per clip change is the whole cost, and only at a change.
function captureCodecHold(lv: LayerVid): void {
  const src = lv.codec?.canvas;
  if (!src) return;
  const w = drawableWidth(src), h = Math.round(w / (drawableAspect(src) || 1));
  if (!(w > 0 && h > 0)) return;
  if (!lv.hold) lv.hold = document.createElement('canvas');
  if (lv.hold.width !== w || lv.hold.height !== h) { lv.hold.width = w; lv.hold.height = h; }
  const ctx = lv.hold.getContext('2d');
  if (!ctx) return;
  try { ctx.drawImage(src, 0, 0, w, h); } catch { /* already closed — keep whatever we had */ }
}

function syncCodecLayer(layerId: string, lv: LayerVid, clip: VideoClip, t: number, codec: VideoCodecContribution): void {
  if (!lv.el.paused) lv.el.pause(); // not using the <video> for this clip
  if (!lv.codec || lv.codec.path !== clip.path) {
    // THE CUT. The next file's decoder has to open and seek before it can answer, and until it does
    // layerFrame returns null — which the compositor draws as BLACK, and which the projector pump
    // reports as `frameIdle`, blacking every mirror too. Measured on two outputs: a hole at EVERY
    // boundary, 19-125 ms each, ~6 per lap, for the life of the show. Keep the outgoing frame and show
    // it through the gap — the same trade the <video> path has always made with `hold`.
    captureCodecHold(lv);
    lv.codec = { path: clip.path, canvas: null, codecId: codec.id };
  }
  // MEASUREMENT: this layer just changed clip — the boundary any gap would follow.
  if (lv.clipId !== clip.id) { gapNote('switch', layerId, clip, t); lv.laps = 0; lv.lastClipTime = undefined; }
  lv.clipId = clip.id;
  lv.mode = 'codec';
  // The codec samples the exact frame for this clip-local playhead time and paints its per-layer
  // canvas (GPU decompress); it tracks the decoded index internally so it only re-uploads on advance.
  const clipTime = t - clip.start + clip.inPoint;
  // THE LOOP PLAYED THROUGH, NOT SCRUBBED BACK TO (2026-12-20, test:video-loop with the engine off). When this clip IS
  // the timeline's loop — the loop is on, its region is exactly the clip, and the clip plays its whole file — the codec
  // is also handed the time on a clock that runs on across the wrap (clip time + laps × length), and plays the wrap as
  // the file's own loop: read ahead, no reset. A lap is a fall of more than half the clip while playing — a wrap; a
  // shorter jump back is a scrub, and the running clock goes back with it (the codec resets, as for any scrub).
  const a = timelineStart(data), b = timelineEnd(data);
  const whole = data.loop && Math.abs(a - clip.start) < 1e-3 && Math.abs(b - (clip.start + clip.duration)) < 1e-3
    && Math.abs(clip.inPoint) < 1e-3 && clip.sourceDuration != null && Math.abs(clip.sourceDuration - clip.duration) < 0.02;
  if (!whole) lv.laps = 0;
  else if (playing && lv.lastClipTime != null && clipTime < lv.lastClipTime - clip.duration / 2) lv.laps = (lv.laps ?? 0) + 1;
  lv.lastClipTime = clipTime;
  // A LOOP REGION INSIDE THE CLIP (not the whole clip): the clip time its wrap jumps back to, so the codec can have the
  // region's first frame decoded before the wrap instead of seeking to it after (see the SDK's layerFrame `wrapToSec`).
  const end = clip.start + clip.duration;
  const inside = data.loop && !whole && a >= clip.start - 1e-3 && a < end && b > a && b <= end + 1e-3;
  lv.codec.canvas = codec.layerFrame(layerId, clip.path, clipTime, whole ? clipTime + (lv.laps ?? 0) * clip.duration : undefined,
    inside ? a - clip.start + clip.inPoint : undefined);
  // MEASUREMENT: null = this layer has no picture this frame. Only while PLAYING — a paused or
  // scrubbing transport legitimately asks for frames nobody has decoded, which would drown the signal.
  if (!lv.codec.canvas && playing) gapNote('gap', layerId, clip, t);
}

// A generalized content clip: route its SurfaceContent onto the layer via the shared contentSource
// registry (same producers as surfaces). Acquire on first activation / content edit; the per-frame
// drawable is pulled in getLayerDrawable. Effects use clip-local time; live sources ignore it.
function syncContentLayer(layerId: string, lv: LayerVid, clip: VideoClip, t: number): void {
  if (!lv.el.paused) lv.el.pause(); // the <video> isn't used for this clip
  const content = clip.content!;
  const key = layerKey(layerId);
  // (Re)acquire when the active clip or its content changes; idempotent so a re-acquire is cheap.
  if (lv.contentClipId !== clip.id || lv.content !== content) {
    contentSource.acquire(key, content);
    lv.contentClipId = clip.id;
    lv.content = content;
  }
  lv.clipId = clip.id;
  lv.mode = 'content';
  lv.contentLocalTime = t - clip.start + clip.inPoint;
}

// --- Per-scene timeline swap helpers (main window only) ------------------------------------------

// ── WARMING IS A RELEVANCE WINDOW, NOT THE WHOLE DOCUMENT ────────────────────────────────────────
// warmMedia used to loop EVERY clip of the timeline and read each one's whole file over IPC — at
// project open, on every GO, and for every FSM look-ahead state. A 40-clip scene was 40 whole-file
// reads for material that might play twenty minutes from now, and it was the single largest share of
// a heavy project's open I/O (measured with scripts/bench-open.cjs — metric D). Now it warms only
// what a promoted pool can actually SHOW soon:
//   · the start clip of every layer — exactly the set warmPoolVideos seeks and poolReadiness judges,
//     so the boot gate's contract is unchanged;
//   · plus clips intersecting the next WARM_AHEAD_SEC of playback, a window frame() advances ahead
//     of the playhead while playing (and mainSeek re-bases on every jump).
// Everything else loads ON DEMAND, which already works and is why this is safe: syncVideoLayer points
// the element at the clip the moment it becomes active, and poolReadiness re-drives warmPoolVideos
// every gate poll. The fallback existed before this window did — the window only stops the flood.
//
// WARM_AHEAD_SEC stays generous even though media now STREAMS (artlux-media://), for a different
// reason than before: a plain <video> given a src does not decode until it needs to, so a wide window
// costs a few HTTP-range handshakes rather than the whole-file IPC read it used to. The number is
// about giving Chromium time to buffer ahead of a cut, not about hiding an I/O stall.
const WARM_AHEAD_SEC = 20;

// ⚠ THE WINDOW NOW ONLY MEANS SOMETHING FOR CODEC CLIPS, and that is not an oversight.
//
// A plain <video> layer has exactly ONE element, showing the clip that is currently active — so a
// clip five seconds in the future has nowhere to be loaded INTO. Under the old blob path there was
// still something useful to do (read the file early, so the src assignment at the cut was instant),
// which is what the FIFO here bounded. Streaming removes both halves: there is no read to start
// early, and Chromium buffers ahead of the src it has by itself.
//
// So `warmWindow` warms codec paths (a decoder is path-keyed and genuinely can be opened ahead of
// time) and leaves <video> clips to `warmPoolVideos` — which handles the one case that CAN be warmed,
// each layer's start clip, by creating the element and seeking it. That is also precisely the set the
// cold-start gate judges, so nothing the gate waits on has been weakened.

// Open the CODEC decoders for every clip intersecting [fromSec, fromSec + WARM_AHEAD_SEC). Idempotent
// — codec preWarm and the residency refcount are both path-keyed. Plain <video> clips are skipped by
// design (see the note above: a future clip has no element to load into).
//
// `owner` is the POOL KEY that will hold the decoders this opens. Every codec.preWarm here creates a
// path-keyed decoder that only closeSurface() can free, and for a long time nothing did: releasePool
// freed a pool's <video>s and its layer-keyed codec state while the path decoders it had opened
// stayed resident for the session, so a "COLD" pool was not cold. Retaining under the pool key is
// what gives releasePool something to release. See services/codecResidency.
function warmWindow(t: Timeline, fromSec: number, owner: string): void {
  for (const c of t.clips) {
    if ((c.kind && clipKindRegistry.has(c.kind)) || isContentClip(c)) continue; // non-video / lazy content
    if (c.start >= fromSec + WARM_AHEAD_SEC || c.start + c.duration <= fromSec) continue; // outside the window
    const codec = videoCodecRegistry.forPath(c.path);
    if (!codec) continue; // a <video> clip: nothing to open ahead of time — warmPoolVideos owns the start clip
    codec.preWarm(c.path);
    codecResidency.retain(c.path, owner, codec.id);
  }
}

// Warm what a pool needs to PROMOTE cleanly: each layer's start clip plus the opening window. Shared
// by setData (cold), warmPool (standby) and swap. <video> start clips are handled by warmPoolVideos,
// which creates and seeks the element — the only form of warming that means anything for one.
function warmMedia(t: Timeline, owner: string): void {
  const startT = timelineStart(t);
  for (const l of t.layers) {
    if (clipKindRegistry.get(l.kind ?? '')?.skipVideoSync) continue;
    const sc = startClip(t, l.id);
    if (!sc || isContentClip(sc.clip)) continue;
    const codec = videoCodecRegistry.forPath(sc.clip.path);
    if (codec) { codec.preWarm(sc.clip.path); codecResidency.retain(sc.clip.path, owner, codec.id); }
  }
  // ⚠ THE LOOK-AHEAD WINDOW WAITS FOR THE SHOW TO BE ARMED, and this is the same doctrine the
  // thumbnail and waveform pumps already follow: nothing cosmetic or speculative competes with the
  // frame the audience is about to see.
  //
  // Opening a decoder is not free — it is a native decode ring filling at once. The window spans
  // WARM_AHEAD_SEC across every layer, which on a 4-layer 1080p60 HAP scene is ~16 files decoding
  // simultaneously, and they contend with the START clips the gate is actually waiting on. Measured:
  // a 93% HAP ring miss rate during the hold, with the gate stuck at 47/48 on one clip that could not
  // get a look in. `armed` is false exactly while the cold-start gate holds (bootGate.setArmed), so
  // this reads the hold without importing it — services/bootGate imports THIS module, and the reverse
  // edge would be a cycle.
  //
  // Nothing is lost: frame()'s advancing window fills the look-ahead the moment the show runs, and the
  // gate never judged these clips in the first place.
  if (armed) warmWindow(t, startT, owner);
}

// How far ahead of the ACTIVE document's playhead media has been queued. -Infinity forces the next
// frame to re-warm around wherever the playhead now is — set on every seek/swap/edit, because a jump
// invalidates the window and re-scanning t.clips once is cheaper than being wrong about it.
let warmHorizon = -Infinity;

// The clip visible at a timeline's start on a given layer — the frame a clean restart shows. Uses the
// GUARDED start (timelineStart), not the raw in-point: a junk `inPoint` would make startT NaN, match no
// clip, and silently skip the pre-roll — the standby pool would then promote on a black first frame.
function startClip(t: Timeline, layerId: string): { clip: VideoClip; startT: number } | null {
  const startT = timelineStart(t);
  let found: VideoClip | null = null;
  for (const c of t.clips) if (c.layerId === layerId && startT >= c.start && startT < c.start + c.duration) found = c;
  return found ? { clip: found, startT } : null;
}

// Pre-roll a standby pool: for each layer, create a paused <video> seeked to the exact first frame the
// timeline shows at its start, so readyState climbs to >=2 BEFORE the swap (no black/partial first
// frame). Video/codec only — content/live clips are lazy and only ever acquired by the ACTIVE pool.
//
// ⚠ IT MUST BE SAFE TO CALL REPEATEDLY ON A POOL THAT IS ALREADY WARM, and it is called that way:
// setData, warmPool, swap's cold fallback and — every poll — the boot gate's poolReady() below. The
// seek is therefore conditional. Assigning `currentTime` unconditionally RESTARTS the seek even when
// the element is already parked on that exact frame: readyState drops back under 2, the element is
// undrawable again, and a gate that polls at 10 Hz would hold a pool one seek short of ready forever
// while the compositor showed black.
function warmPoolVideos(pool: LayerPool, t: Timeline): void {
  for (const l of t.layers) {
    if (clipKindRegistry.get(l.kind ?? '')?.skipVideoSync) continue;
    const sc = startClip(t, l.id);
    if (!sc) continue;
    if (isContentClip(sc.clip)) {
      // AN IMAGE IS THE ONE CONTENT TYPE WORTH WARMING, and it is warmed for the same reason a
      // <video> start clip is: it is neither live nor instant. contentSource decodes it
      // ASYNCHRONOUSLY (fetch → createImageBitmap), so a layer whose start clip is an image draws
      // NOTHING for the frames between the acquire and the bitmap landing — a black flash on every
      // entry to that scene, every cycle of the show, because a swap away releases it again.
      //
      // Nothing else here: a live receiver (camera / Spout / NDI / DMX-in / tracking) is deliberately
      // held ONLY by the ACTIVE pool — warming one would open a capture device for a scene that may
      // never be cut to — and an EFFECT costs nothing to acquire at the cut.
      //
      // Idempotent, like everything else this function does: contentSource.acquire early-returns when
      // the key already holds that url, so the boot gate's 10 Hz re-drive is free. It is NOT recorded
      // in the pool's `lv` memo on purpose — syncContentLayer still does its own acquire at the cut
      // (also idempotent), so the memo keeps meaning exactly what forgetLayerContent says it means.
      const c = sc.clip.content;
      if (c && c.type === SourceType.IMAGE && c.url) contentSource.acquire(layerKey(l.id), c);
      continue;
    }
    const codec = videoCodecRegistry.forPath(sc.clip.path);
    if (codec) {
      // Prime BOTH decoders a codec may use: the path-keyed one (preWarm) and — where the codec keys
      // its timeline decoder differently, as mp4 does per layer — the one this layer will actually
      // read from. Without the second, the gate can pass while the layer is still opening, and the
      // layer is black through a whole demux with the show already running.
      codec.preWarm(sc.clip.path);
      codec.preWarmLayer?.(l.id, sc.clip.path, Math.max(0, sc.startT - sc.clip.start + sc.clip.inPoint));
      continue;
    }
    // The source is available immediately (a streaming url is just a string), so the pre-roll can
    // always set it and seek. This used to bail whenever the blob had not been read yet and rely on a
    // later pass to come back — which, for the scene a cold project opens on, never came: the pool
    // promoted on an empty element and the show started on black. The state that bug lived in no
    // longer exists. Readiness is still judged by readyState in poolReadiness, which is the honest
    // question ("can this element draw?") rather than a proxy for it.
    const lv = getLayerVideo(l.id, pool);
    if (lv.srcPath !== sc.clip.path) { lv.el.src = resolveMediaUrl(sc.clip.path); lv.srcPath = sc.clip.path; }
    lv.el.pause();
    const target = Math.max(0, sc.startT - sc.clip.start + sc.clip.inPoint);
    // Half a source frame of slop: exact equality never holds (a decoder lands on the nearest frame
    // boundary, not on the number we asked for), and re-asking is what the note above forbids.
    if (!lv.el.seeking && Math.abs(lv.el.currentTime - target) > frameSec(t) / 2) {
      try { lv.el.currentTime = target; } catch { /* seek once metadata lands */ }
    }
  }
}

// How much decoded material a codec layer must hold before the show is allowed to start. Matched to
// the HAP ring's own 300 ms look-ahead: less and the buffer is still filling when playback begins,
// more and the venue waits for material the ring would evict anyway. The gate's timeout is the
// backstop — a source that cannot reach this never holds the show past the operator's patience.
const PREROLL_SEC = 0.3;

// ── COLD-START READINESS OF A POOL ───────────────────────────────────────────────────────────────
// "Would promoting this pool put a PICTURE on stage, or black?" — asked by services/bootGate while the
// FSM is held. Re-drives the pre-roll first (idempotent, see above), so a blob that landed since the
// last poll is turned into a seeked <video> here rather than waiting for a warm() nobody will call.
//
// Only the frame the timeline OPENS on is judged: that is the one the audience sees on GO. Layers with
// nothing under the start, content/live clips (lazy by design, and a live receiver may never arrive)
// and non-video lanes are all `ready` by omission — a boot gate that waited on an NDI feed would hold
// a venue dark until the sending machine woke up.
function poolReadiness(poolKey: string, t: Timeline): { ready: boolean; pending: string[] } {
  if (external) return { ready: true, pending: [] };
  let pool = pools.get(poolKey);
  if (!pool) { pool = new Map(); pools.set(poolKey, pool); }
  warmPoolVideos(pool, t);
  const pending: string[] = [];
  for (const l of t.layers) {
    if (clipKindRegistry.get(l.kind ?? '')?.skipVideoSync) continue;
    const sc = startClip(t, l.id);
    if (!sc || isContentClip(sc.clip)) continue;
    const name = sc.clip.path.split(/[\\/]/).pop() || sc.clip.path;
    const codec = videoCodecRegistry.forPath(sc.clip.path);
    if (codec) {
      // A codec pulls frames on demand, so there is no element to watch — the honest "it is open and it
      // is really this codec" signal is the probe having ANSWERED (true or false: false means the host
      // falls back to a <video>, which is a decision, not a wait).
      const probed = codec.probed(sc.clip.path);
      if (probed === undefined) { pending.push(`${name} (${codec.id})`); continue; }
      // …AND THEN WAIT FOR A BUFFER, NOT A FRAME. A codec that decodes ahead starts EMPTY, so a show
      // armed on "the first frame exists" opens by missing the next hundred: the compositor paints the
      // nearest decoded neighbour and the first seconds visibly stutter (measured: 167 misses in the
      // first ten seconds of a 1080p60 HAP show, then ~none). preRoll both TOPS UP and reports, and the
      // gate's polling is what fills it. Clip-local time, because that is the source offset the layer
      // opens on. Codecs without preRoll behave exactly as before.
      if (probed && codec.preRoll) {
        const at = Math.max(0, sc.startT - sc.clip.start + sc.clip.inPoint);
        // `l.id` so a codec keying its timeline decoder per layer (mp4) pre-rolls the decoder this
        // layer will actually read from, not the surface one nobody here is about to ask.
        if (!codec.preRoll(sc.clip.path, at, PREROLL_SEC, l.id)) pending.push(`${name} (buffering)`);
      }
      continue;
    }
    const lv = pool.get(l.id);
    if (!lv || lv.srcPath !== sc.clip.path || lv.el.readyState < 2) pending.push(name);
  }
  return { ready: pending.length === 0, pending };
}

// Tear down per-layer <video>s in a pool that its timeline no longer references. Codec/content release
// is keyed by layerId GLOBALLY, so only release for a layerId the ACTIVE timeline doesn't also use.
function pruneStaleLayers(pool: LayerPool, t: Timeline): void {
  for (const id of [...pool.keys()]) {
    if (t.layers.find(l => l.id === id)) continue;
    const lv = pool.get(id)!;
    lv.el.pause(); lv.el.removeAttribute('src');
    pool.delete(id);
    if (!data.layers.find(l => l.id === id)) { // not held by the active timeline → safe to free shared state
      for (const c of videoCodecRegistry.all()) c.releaseLayer(id);
      contentSource.release(layerKey(id)); forgetLayerContent(id);
    }
  }
}

// One frame in the document's own timebase — the distance from `end` back to the LAST FRAME, where a
// non-looping show parks. A corrupt/absent fps must never poison the clock (a NaN here would make the
// parked playhead NaN), so anything non-finite or sub-1 falls back to defaultTimeline()'s 30.
function frameSec(t: Timeline): number {
  const fps = t.fps;
  return 1 / (typeof fps === 'number' && Number.isFinite(fps) && fps >= 1 ? fps : 30);
}

// ── THE TRANSPORT ANCHOR — what the native engine keeps its OWN clock from (E3, plans/native-engine.md §4) ──
// Both clocks are `(now - origin) / 1000`, wrapped or parked by runFrame's rules. Those rules are pure
// functions of (now, origin, region) — the loop wrap and the end park re-anchor, but only to a value the
// same rule reproduces — so a reader that knows the ORIGINS and the REGIONS can run the transport itself,
// and is told nothing per frame. What it cannot derive are the EVENTS: play / pause, a seek, a recall's
// swap, a region edit, the underrun clamp, the render-clock flip. Each of those records an anchor here, and
// nothing else does. The engine (engine/artlux-engine/src/transport.rs) runs runFrame's rules on its own
// from the latest anchor and CHECKS its playhead and show time against the app's every frame
// (`transport: differs`), so an event site missing from this list is a logged difference, not a guess.
//
// `at` is the renderClock time the anchor became true: a frame computed BEFORE it (fm < at) still carries
// the previous anchor's numbers (a seek from an event handler lands between two frames), so it is not
// checked. Origins are in the renderClock domain, `w0` (performance.timeOrigin) maps them to the wall.
export interface TransportAnchor {
  rev: number; at: number; off: boolean; playing: boolean; w0: number;
  o: number; p: number; a: number; b: number; loop: boolean; f: number;
  so: number; s: number; ga: number; gb: number; gloop: boolean; gf: number;
}
let anchor: TransportAnchor | null = null;
let anchorRev = 0;
function markAnchor(at: number = renderClock.now()): void {
  if (external) return; // a mirror is told its clock; it does not own one
  anchor = {
    rev: ++anchorRev, at, off: renderClock.isOffline(), playing, w0: performance.timeOrigin,
    o: originMs, p: playhead, a: timelineStart(data), b: timelineEnd(data), loop: !!data.loop, f: frameSec(data),
    so: showOriginMs, s: showTime, ga: timelineStart(globalDoc), gb: timelineEnd(globalDoc), gloop: !!globalDoc.loop, gf: frameSec(globalDoc),
  };
}

// Main-window seek (mirror-window phase-lock lives in the seek() method). Re-anchors the monotonic
// clock and suppresses FSM crossings across the jump — the clean first-frame start on every trigger.
function mainSeek(sec: number): void {
  const clamped = Math.max(0, sec);
  playhead = clamped;
  originMs = renderClock.now() - clamped * 1000;
  prevPlayhead = clamped;
  endLatched = false; // a deliberate jump re-arms the end
  warmHorizon = -Infinity; // the warm window was built around the OLD playhead — re-base next frame
  markAnchor();
}

// The show clock's mainSeek — the ONLY thing that moves showTime from outside the frame loop.
// DELIBERATELY SEPARATE from mainSeek: mainSeek is reached from five semantically different events
// (Stop, a user seek, a scene recall, play-from-the-parked-end, project open) and the show-clock policy
// DISCRIMINATES among them — a recall must not reset it, a Stop must. So the policy lives at the CALL
// SITES, never in here. See the reset table in docs/TIMELINE.md.
//
// There is no prevShowTime to re-baseline (invariant 4's second half): nothing crossing-detects on this
// clock. fsm.tick() runs on `playhead` alone, by design.
function showSeekInternal(sec: number): void {
  const clamped = Math.max(0, sec);
  showTime = clamped;
  showOriginMs = renderClock.now() - clamped * 1000;
  markAnchor();
}

// Is the SHOW clock parked at the global end (global loop off)? The twin of atEndBound(), asked of the
// GLOBAL document instead of the bound one. Without it, a show that ran out its global Length while a
// scene looped underneath would have a permanently parked bed: setPlaying()'s restart test only ever
// looks at the BOUND doc, which is still merrily looping.
function showAtEndBound(): boolean {
  return !globalDoc.loop && showTime >= timelineEnd(globalDoc) - frameSec(globalDoc) - 1e-6;
}

// IS THE GLOBAL PILL BOUND? One question, one test — but it took deleting a state to get here.
//
// There used to be TWO functions, and the file carried forty lines arguing that they were different
// questions that must never be confused:
//
//   isGlobalDocBound()  = `activeKey === GLOBAL_POOL || data === globalDoc`   — WHICH DOCUMENT is bound.
//                         Decided which CLOCK an automation lane rides.
//   clocksCoincident()  = `activeKey === GLOBAL_POOL`                         — are the two clocks EQUAL.
//                         Decided whether a seek may drag the show clock with it.
//
// They differed in exactly ONE state: a scene with NO TIMELINE OF ITS OWN, which bound the GLOBAL doc under
// the scene's pool key — so `data === globalDoc` was true while `activeKey` was the scene's id. That state
// was deleted on 2026-07-14 (Scene.timeline is now required, types.ts). A scene's document is always
// `normalizeTimeline(scene.timeline)`, a freshly minted object, so `data === globalDoc` can now ONLY be true
// on the Global pill — which makes the two tests provably identical, and the distinction they were drawing
// vanishes with the state that made it necessary.
//
// The argument the deleted comments were making is still worth keeping, because it is why the SEEK gate must
// be this and not something looser: on the Global pill, and only there, no restart-swap has pulled the clocks
// apart ('reconverge' snaps the playhead onto the show clock on the way in), so both run off the same wall
// clock against the same document bounds and stay equal. Anywhere else they are diverged ON PURPOSE — that
// divergence IS the show clock — and a seek that dragged showTime to a scene-relative number would hurl a
// 20-minute ambient bed back to its top on every entry to that state, forever, in an empty room.
//
// Same rule as the mixer's own seek lock (AudioBedPanel: `sceneBound = activeSceneId != null`) and the same
// rule App uses to decide whether the bed's lanes may be drawn against the ruler at all. One place.
function clocksCoincident(): boolean {
  return activeKey === GLOBAL_POOL;
}

// Is the transport PARKED AT THE END (loop off)? A position test, not the `endLatched` flag — see the
// long argument in setPlaying(), which owns the reasoning. Hoisted out of setPlaying so App's 'play'
// intent handler can ask the same question: an FSM `play` entry action reached ON the end frame lands
// on a `playing` value React already holds, so setIsVideoPlaying(true) is a no-op, setPlaying() is
// never called, and the latch would never clear — the show freezes on one frame while still reporting
// itself as playing. App re-seeks imperatively instead (see isAtEndBound below).
function atEndBound(): boolean {
  return !data.loop && playhead >= timelineEnd(data) - frameSec(data) - 1e-6;
}

// REPOINTING `data` UNDER A LIVE PLAYHEAD MUST NEVER SYNTHESISE A TRANSPORT EVENT.
//
// The clock re-reads timelineEnd(data) every frame, so the instant `data` becomes a document whose end
// is at or behind the current playhead, the very next frame takes the end-stop branch. That branch is
// written for PLAYBACK reaching the end: it re-anchors originMs to the new (nearer) end, which drags
// the playhead backwards live on the projectors, emits `pause`, and PULSES hitEnd — firing the FSM's
// 'onTimelineEnd' edge and putting the wrong scene on stage, from something that was never playback.
//
// setData() IS THE SOLE CALLER — a document EDIT (Length lowered, `O` at the playhead, the out-handle
// dragged left, fps changed). Nothing else routes through here, and nothing else should.
//
// ⚠ swap() DOES NOT CALL THIS, AND MUST NOT BE ASSUMED TO. It used to, on the old
// `transport:'preserve'` path — which is exactly how a click on the scene pill → Global emitted a
// `pause` and killed the audio bed. That mode is GONE. The UI-CLICK case (pill → Global, deleting the
// bound scene) is now swap()'s `'reconverge'` arm, which snaps the playhead onto the SHOW CLOCK — a
// number that is by construction inside the global doc's [start, end), so there is normally nothing to
// clamp at all. The one case that is NOT free — a PARKED show clock, sitting exactly one frame inside
// the end — carries its OWN copy of the latch-without-pulse treatment below, inside that arm. If you
// are reading this because you changed swap(), go read swap(): the guard is there, not here.
//
// So handle the EDIT case HERE, where we know it was an edit and not playback:
//   • mainSeek to the new last frame — re-anchors originMs AND re-baselines prevPlayhead, so the move
//     is not read as a window the playhead traversed (no phantom atTime/onMarker/onClipEnd crossings).
//   • latch the end WITHOUT pulsing hitEnd: the machine must never be advanced by an edit or a click.
//     The latch also keeps the end-stop below from re-emitting while App's `playing` round-trips.
//   • ask App to pause (the engine still never writes `playing` itself).
// Ordering matters: mainSeek() CLEARS the latch, so it is re-set after.
//
// LOOP ON IS EXCLUDED, and must be: a looping clock has no end-stop — it WRAPS an out-of-range
// playhead back into [start, end) on the next frame, emitting nothing and pulsing nothing (and it
// re-baselines prevPlayhead itself). Pausing a looping show because its Length was shortened, or
// because the operator clicked back to Global, would be a regression invented by this guard.
function clampPlayheadIntoDoc(t: Timeline): void {
  if (!playing || t.loop || playhead < timelineEnd(t)) return;
  mainSeek(Math.max(timelineStart(t), timelineEnd(t) - frameSec(t)));
  endLatched = true;
  emitIntent({ kind: 'pause' });
}


// ── Automation ──────────────────────────────────────────────────────────────────────────────────
// Lanes ride the Timeline, so they arrive with `data` for free — the ACTIVE timeline's lanes, layered
// over the GLOBAL timeline's as a BASE (shadowed per targetPath, so a scene can override one curve
// without disturbing the rest of the show's automation).
//
// The lane set is COMPILED (resolve the provider, cache the range/epsilon, preallocate the cursor) on
// setData/swap/setBaseAutomation — never per frame. Per frame we only sample and, if the value actually
// moved, push it. Nothing here allocates: the audio provider's write() ends in an audio-lock acquisition,
// so a value that hasn't changed must never be pushed.
interface LaneRT {
  kfs: Keyframe[];
  path: string;
  provider: AutomationTargetProvider;
  log: boolean;
  eps: number;          // change-detect epsilon: half a UI step — below it, nothing can represent the difference
  cursor: Cursor;       // preallocated; carries last frame's segment index
  last: number;         // last value pushed; NaN ⇒ never ⇒ the first sample always lands
  // WHICH CLOCK THIS LANE READS. A BASE lane belongs to the GLOBAL timeline, so it must ride the SHOW
  // clock — otherwise a global curve authored over five minutes is re-sampled at scene-relative 0-30 s
  // on every recall, which is what happens today and is a bug (the audio bed is global, so its curves
  // must outlive a scene swap: that is exactly why setBaseAutomation exists). An ACTIVE lane belongs to
  // the BOUND document and rides its playhead. Resolved HERE, at compile time, because compileAutomation
  // is the only place that still knows which DOCUMENT a lane came from.
  clock: 'show' | 'scene';
}
let lanesRT: LaneRT[] = [];
let lanesGen = 0;   // E3d: bumped per compile — every lane's change-detect restarts (last = NaN), in the engine too
let ownedPaths = new Set<string>();
let baseAutomation: AutomationLane[] = [];   // the GLOBAL timeline's lanes (the base layer)
let frameEndProviders: AutomationTargetProvider[] = []; // cached at compile — registry.all() allocates

function compileAutomation(): void {
  if (external) return; // the projector's playhead is slew-corrected, so re-sampling there would differ
  // Active lanes shadow base lanes by targetPath. The global timeline IS the base, so it must not also
  // stack on itself when it happens to be the active one.
  const active = data.automation ?? [];
  const activePaths = new Set(active.map(l => l.targetPath));
  // WHICH CLOCK DOES A LANE RIDE? A lane of the GLOBAL doc is a BASE lane and rides the SHOW clock (it is
  // the base layer under every scene, like the bed). A lane of a SCENE's doc rides the PLAYHEAD.
  //
  // THIS IS SOUND ONLY BECAUSE OF AN INVARIANT, so state it: A SCENE'S `automation` NEVER HOLDS A LANE
  // COPIED FROM THE GLOBAL TIMELINE. Break it and the copy is tagged 'scene' AND shadows the real base lane
  // by targetPath on the very next line — so the genuine show-clock lane is DELETED from this compile and
  // replaced by a playhead-riding impostor. That was a merge blocker: a house fade on audio.master.gain
  // jumped +9.6 dB in one frame on a GO, and the scene's copy was persisted, so it recurred forever.
  //
  // Two writers used to break it, and BOTH are now structurally impossible rather than guarded:
  //   · a timeline-less scene materialised a copy of the global doc on its first edit — that state is gone
  //     (Scene.timeline is required, types.ts);
  //   · Capture Scene deep-cloned the bound doc, automation and all — it now strips `automation` (App.tsx).
  // No fix HERE could ever have worked: by the time we run, a copied lane is byte-identical to one the
  // operator drew on the scene. The fact that told them apart was destroyed by the writer.
  const onGlobalDoc = clocksCoincident();
  const base = onGlobalDoc ? [] : baseAutomation.filter(l => !activePaths.has(l.targetPath));
  // Tag each lane with the clock it rides BEFORE the concat — afterwards there is no way to tell them
  // apart. When the global doc is bound, `base` is empty (the global timeline IS the base and must not
  // stack on itself) and its own lanes are the base layer ⇒ 'show'. When Global is bound on the pill the
  // two clocks are the same number anyway (the identity), so 'show' is exactly right there too.
  const lanes: { lane: AutomationLane; clock: 'show' | 'scene' }[] = [
    ...base.map(lane => ({ lane, clock: 'show' as const })),
    ...active.map(lane => ({ lane, clock: (onGlobalDoc ? 'show' : 'scene') as 'show' | 'scene' })),
  ];

  const next: LaneRT[] = [];
  const nextPaths = new Set<string>();
  for (const { lane, clock } of lanes) {
    if (lane.enabled === false || !lane.keyframes?.length) continue;
    const head = lane.targetPath.split('.')[0];
    const provider = automationTargetRegistry.get(head);
    if (!provider) continue; // unknown namespace (a plugin is disabled) — the lane persists, but is inert
    // An OSC TRACK describes its own target (the device on the far end of a cable has no other record
    // in the project), so its def is derived from the lane, not looked up — see services/oscOut.ts.
    const def = lane.osc ? oscLaneDef(lane) : provider.enumerate().find(d => d.path === lane.targetPath);
    if (!def) continue;      // dangling target (the clip was deleted) — kept in the file, not evaluated
    if (lane.osc) oscOut.bind(lane.targetPath, lane.osc);
    // Trust nothing: the cursor needs sorted keys, and the value must sit inside the target's range.
    // A hand-edited project could carry cutoff: 0 on a LOG target — Math.log(0) is -Infinity, which would
    // propagate a NaN into the lane's SVG path and into setClipEffects. Clamp it here, where the range is
    // known (normalizeAutomation can't clamp: it has no idea what the target is).
    const kfs = lane.keyframes
      .map(k => ({ ...k, v: Math.min(def.max, Math.max(def.min, k.v)) }))
      .sort((a, b) => a.t - b.t);
    next.push({
      kfs,
      path: lane.targetPath,
      provider,
      log: !!def.log,
      eps: (def.step ?? (def.max - def.min) / 1000) * 0.5,
      cursor: { i: -1 },
      last: NaN,
      clock,
    });
    nextPaths.add(lane.targetPath);
  }
  // RELEASE-ON-DROP. A path we owned last compile but not now — the lane was deleted, disabled, or
  // dropped by a scene swap — must be handed back to manual control, or the target would be STRANDED at
  // the outgoing curve's last value forever (a bed clip stuck at whatever gain the curve happened to be
  // holding when the scene changed).
  for (const p of ownedPaths) {
    if (nextPaths.has(p)) continue;
    automationTargetRegistry.get(p.split('.')[0])?.release(p);
  }
  lanesRT = next;
  lanesGen++;
  ownedPaths = nextPaths;
  frameEndProviders = automationTargetRegistry.all().filter(p => !!p.frameEnd);
}

function sampleAutomation(playheadSec: number, showTimeSec: number): void {
  const n = lanesRT.length;
  if (n === 0) return; // the no-automation cost is one compare
  let wrote = false;
  for (let i = 0; i < n; i++) {
    const rt = lanesRT[i];
    // The GLOBAL timeline's lanes (the base layer) ride the SHOW clock; the bound document's own lanes
    // ride its playhead. See LaneRT.clock.
    const t = rt.clock === 'show' ? showTimeSec : playheadSec;
    const v = sampleLane(rt.kfs, t, rt.cursor, rt.log);
    if (Math.abs(v - rt.last) < rt.eps) continue; // unchanged — do NOT push (every audio push takes the audio lock)
    rt.last = v;
    rt.provider.write(rt.path, v);
    wrote = true;
  }
  if (wrote) for (let i = 0; i < frameEndProviders.length; i++) frameEndProviders[i].frameEnd!();
}

function frame(rafNow: number): void {
  raf = requestAnimationFrame(frame); // reschedule first so a throw below can never kill the loop
  // ── THE OFFLINE GATE ──────────────────────────────────────────────────────────────────────────
  // An offline render (a bake) owns the clock and calls stepFrame() itself, once per rendered frame,
  // awaiting every source in between. If this loop also ran, the transport would advance at WALL speed
  // underneath it: layers would be synced to a playhead the bake never asked for, and `syncVideoLayer`
  // would seek the same decoders the bake is reading — which mp4Decoder sees as a backward scrub and
  // answers by dropping its buffer. The render would then bake neighbouring frames, silently.
  //
  // The rAF keeps rescheduling above, so the transport resumes the instant the bake ends with nothing
  // needing to restart it. The anchors are re-derived on the mode flip (see the subscription below).
  if (renderClock.isOffline()) return;
  // The rAF timestamp, NOT renderClock.now(): in live mode they are the same clock, but the rAF
  // argument is the frame's own start time, and deriving cadence from it is what keeps the playhead
  // uniform against the display refresh (see the anchor note at the top of this file).
  runFrame(rafNow);
}

/**
 * ONE frame of the transport at `now` (ms, renderClock domain). Two drivers and only two: the rAF
 * above in live mode, and an offline bake through stepFrame(). Kept as one body on purpose — a second
 * copy would be a second definition of what a frame does to the playhead, the show clock, automation
 * and the state machine, and those four would drift apart the first time one of them was taught
 * something the other was not.
 */
function runFrame(now: number): void {
  frameMs = now;
  try {
    hitEnd = false; // one frame only: set below when the playhead lands on the end, read by the FSM tick
    // Cleared here and re-established below on every frame the hold branch actually parks — so ANY
    // other outcome (a seek, a recall's swap, loop switched on, the transport stopped, the document
    // edited shorter) drops it without needing to know it exists. See the flag's own note.
    held = false;
    // The end-stop's `pause` intent is RAISED in the clock below but only EMITTED after fsm.tick() —
    // see the deferral just past the tick. Frame-local: it must never survive into the next frame.
    let pausePending = false;
    // The main window owns the clock; a hapLocal mirror (the fullscreen projector) runs the same
    // monotonic clock so it plays at full speed while the hidden main window's bridged transport is
    // throttled. Deriving the playhead from a fixed origin (not += dt) keeps cadence uniform against
    // the display refresh and never drifts; seek() phase-locks mirror windows to the authority.
    if (!external || hapLocal) {
      if (playing) {
        // Bounded timeline: `Length` (duration), or an explicit out-point, IS the end.
        //   loop ON  → wrap over [start, end), re-anchoring originMs so cadence stays uniform
        //   loop OFF → hold on the last frame and ask App to pause (the engine never writes `playing`)
        //
        // EVERY branch below that MOVES the playhead somewhere it did not travel to must also
        // re-baseline `prevPlayhead` — the FSM is ticked with (playhead, prevPlayhead) and reads that
        // pair as a window the playhead TRAVERSED. A jump left in it is a window of triggers that
        // never played, and firing one recalls its bound scene: the wrong scene goes on stage.
        // (This is what mainSeek() does for a deliberate seek; the clock has to do the same.)
        let t = (now - originMs) / 1000;
        const a = timelineStart(data), b = timelineEnd(data);
        if (t < a) {
          // Below the in-point (press Play at 0 on a region starting at 5s; or the in-point was
          // dragged past the playhead mid-show). This is a JUMP to the region start, NOT playback of
          // (playhead, a] — so re-baseline prev, or fsm.tick() takes its FORWARD branch over that
          // whole window and fires every atTime/onMarker in it, plus onClipEnd for every layer whose
          // clip was live at 0 and isn't at 5. Pressing Play would put the wrong scene on stage.
          t = a;
          originMs = now - t * 1000;
          prevPlayhead = t;
          playhead = t; markAnchor(now); // a jump, not a rule: the engine is told (anchor note above mainSeek)
        }
        if (t >= b) {
          if (data.loop) {
            t = a + ((t - a) % (b - a));
            originMs = now - t * 1000;
            // The wrap is a BACKWARD jump, and crossed()'s backward branch is an OR (`T > prev ||
            // T <= cur`) — deliberately, but written assuming the wrap spans the WHOLE timeline
            // (end → 0). Over a partial region (in-point > 0), or with triggers authored past `end`,
            // that OR matches everything outside the region and re-fires it on EVERY pass, forever
            // (region [2,6) + an atTime at 1.0: prev=5.98, cur=2.02 → `1.0 <= 2.02` → fires, each lap).
            // Baselining prev at the region start turns the wrap frame into the small, real FORWARD
            // window (a, t] that was actually played.
            // KNOWN LIMITATION: a trigger authored in the region's final frame-time — between the last
            // sampled playhead and `end` — is missed on the wrap frame (a ~1-frame, ~33ms window).
            // That is vastly preferable to firing every out-of-region trigger on every lap. Do NOT
            // "fix" it by ticking the FSM twice: it evaluates at most ONE transition per frame by
            // design, and a double tick could fire two.
            prevPlayhead = a;
          } else {
            // Park on the LAST FRAME, not on `end` itself. activeClip() is half-open
            // (`t >= c.start && t < c.start + c.duration`), so a playhead sitting exactly ON the end
            // has NO clip under it: syncLayer nulls the layer, layerDrawable returns null and
            // buildProgram clears to black — every non-looping show would end with the projectors and
            // the LED output going black. One frame back, in the document's own timebase: the last
            // frame of a 10s/30fps timeline genuinely IS at 9.9667s (standard NLE semantics).
            const eps = frameSec(data);
            // Hold the RAW clock at the end boundary rather than at the parked playhead. If we
            // re-anchored to `t` (a frame BEFORE `b`), the next frame's raw time would be < b, the
            // clock would sail past the end again, and the playhead would sawtooth over the last frame
            // until App's pause round-trips — and each sawtooth step BACKWARD is exactly what
            // crossed() reads as a loop wrap. Anchoring at `b` re-parks deterministically instead.
            originMs = now - b * 1000;
            t = Math.max(a, b - eps);
            // Crossings are NOT suppressed here: reaching the end is real forward PLAYBACK, not a jump,
            // so an atTime at 9.95 must still fire on the frame that parks at 9.9667 — hence a clamp
            // and not a mainSeek-style `prevPlayhead = t`.
            //
            // But the park can still be a step BACKWARD, and that has to be caught. The last sampled
            // playhead before the clock passed `end` lands somewhere in [b - dt, b) (dt = one rAF, ~16ms)
            // — which is AHEAD of the parked b - eps (eps = one source frame, ~33ms). At 60Hz on a 30fps
            // document that is true on essentially every run: prev=9.9833 > cur=9.9667. crossed() would
            // then take its backward/wrap branch (`T > prev || T <= cur`) and fire the first trigger at
            // or below the parked time — an atTime at 3s would recall its scene as the show ends.
            // Clamping prev to the parked time makes that window empty instead. Nothing is lost: any
            // trigger in (t, prev] ALREADY fired on the frame that sampled prev. Only a trigger in the
            // never-sampled sub-frame window (prev, end) is missed — the same accepted ~1-frame gap as
            // the loop wrap above.
            prevPlayhead = Math.min(prevPlayhead, t);
            // ── HOLD vs STOP — the only thing Timeline.holdAtEnd changes. ────────────────────────
            // The park above is IDENTICAL either way, and deliberately so: every line of it (the
            // last-frame clamp, the re-anchor at `b`, the prevPlayhead clamp) encodes a shipped bug,
            // and a held show must hold the same picture a stopped one does — on the projectors and
            // on the LED output alike. What differs is what we TELL the rest of the app.
            //
            // A hold does not touch `playing`, so this branch is re-entered every frame: the raw
            // clock passes `b`, we re-anchor at `b` and re-park at `b - eps`. That is stable, not a
            // sawtooth (the re-anchor is exactly why), and it is what keeps `held` true without a
            // latch. `endLatched` still gates the ONE-FRAME hitEnd pulse, so 'onTimelineEnd' fires
            // exactly once on a hold too — a held state that HAS such an edge still auto-advances.
            const holding = !!data.holdAtEnd;
            if (holding) held = true;
            // Latch: emit ONCE, not every frame until App's state round-trips back to us.
            if (!endLatched) {
              endLatched = true;
              hitEnd = true;                 // consumed by the FSM tick below, this frame only
              // …but NEVER the pause when holding. `playing` is what the SHOW clock is gated on, so
              // pausing here is what stops the bed and the global automation in a room that is
              // waiting for a person to walk in. Holding writes nothing to the transport at all.
              if (!holding) pausePending = true; // NOT emitted here — deferred until after fsm.tick(). See below.
            }
          }
        }
        playhead = Math.max(0, t);
      } else {
        originMs = now - playhead * 1000; // keep the anchor live while paused so resume is seamless
      }
    }
    // ── THE SHOW CLOCK — a PARALLEL derivation on the same wall clock and the same `playing` flag.
    //
    // `!external` only — NOT `|| hapLocal`. A hapLocal projector runs the SCENE clock (so it plays at
    // full speed while the hidden main window's rAF is throttled), but nothing show-clock-driven exists
    // in a projector: the audio driver early-returns for non-main windows, and the transport bridge
    // streams only {playing, playhead}. This matches sampleAutomation and the FSM block below.
    //
    // Every branch that MOVES showTime re-anchors showOriginMs — the same rule the scene clock follows
    // for originMs. There is NO prevShowTime to re-baseline, because nothing crossing-detects on this
    // clock: fsm.tick() runs on `playhead` alone, by design (the show clock reaching the global loop's
    // end must NOT fire 'onTimelineEnd' — that would advance the machine behind the operator's back).
    //
    // AND NOTE THE ABSENCE, BELOW: no emitIntent, no hitEnd, no endLatched. The show clock is SILENT.
    if (!external) {
      if (playing) {
        let s = (now - showOriginMs) / 1000;
        const ga = timelineStart(globalDoc), gb = timelineEnd(globalDoc);
        if (s < ga) {                                   // underrun: below the GLOBAL in-point
          s = ga;
          showOriginMs = now - s * 1000;
          showTime = s; markAnchor(now);                // a jump: the engine is told
        }
        if (s >= gb) {
          if (globalDoc.loop) {                         // THE SHOW LOOPS — and the bed restarts with it.
            // This wrap IS a big backward jump, and the audio driver's inferred-seek test will read it
            // as a seek and hard-resync the bed at the wrapped position. That is CORRECT: the show
            // looped. (The bug this whole clock exists to fix is a SCENE's loop/recall doing that — and
            // under showTime it no longer can, because a scene's clock never touches this number.)
            s = ga + ((s - ga) % (gb - ga));
            showOriginMs = now - s * 1000;
          } else {                                      // THE SHOW ENDED — park, silently.
            // Anchor at the RAW end boundary (gb), not at the parked value — the same reason the scene
            // clock does it (see the end-stop above): re-anchoring to a value BEFORE gb would let the raw
            // clock sail past the end again next frame and sawtooth over the last frame forever.
            showOriginMs = now - gb * 1000;
            s = Math.max(ga, gb - frameSec(globalDoc));
          }
        }
        showTime = Math.max(0, s);
      } else {
        showOriginMs = now - showTime * 1000; // keep the anchor live while paused so resume is seamless
      }
    } else if (playing) {
      // ── MIRROR WINDOWS: THE SHOW CLOCK IS TOLD, NOT RUN ──────────────────────────────────────────────
      // A projector does not derive showTime — it receives it over the transport bridge at ~30 Hz
      // (setExternalShowTime, below) and INTERPOLATES between messages here, so a 60 fps effect surface does
      // not judder at half the frame rate. Each bridge message re-anchors showOriginMs, so it cannot drift.
      //
      // No clamping, no wrap, no end-stop, no intent: the main window has already applied every one of those
      // and sent us the answer. This arm exists purely so a generative surface has a coherent time axis on
      // the projector — before Task 10 an effect surface there ran on the window's OWN performance.now(),
      // whose epoch is that window's navigation start, so the audience saw a different phase from the
      // operator's preview, permanently.
      showTime = Math.max(0, (now - showOriginMs) / 1000);
    }
    // Automation: sample the lanes and push what moved. Deliberately NOT a subscribe() callback — `subs`
    // is insertion-ordered and the audio driver is one of them, so a late subscriber's values would land
    // AFTER reconcile() had already run this frame, costing a permanent frame of latency. It also sits
    // OUTSIDE the `playing` gate above, so scrubbing while paused still moves the curve (which is what
    // makes the bed sound right the instant you hit play).
    if (!external) {
      try { sampleAutomation(playhead, showTime); } catch (e) { console.error('[timeline] automation error', e); }
    }
    // FSM control layer (main window only — mirrors receive the resulting transport via the bridge).
    // Ticks every frame regardless of `playing` so the standalone wall clock advances while stopped.
    if (!external) {
      frameNowSec = now / 1000;
      // `armed`: HELD during a cold start until the first look is resident — see the flag's own note.
      // Only the TICK is skipped. frameNowSec above still advances (getSmElapsedSec and any later
      // afterDelay measure from the arm, not from the load), and the deferred pause below still
      // emits: the end-stop can only have raised it under `playing`, and a transport that is running
      // during a boot hold is one a human started, which arms the gate anyway.
      if (armed) try { fsm.tick(projectSm, playhead, prevPlayhead, smContext()); } catch (e) { console.error('[timeline] fsm error', e); }
      // OSC trigger presses are ONE-FRAME pulses: whatever the tick above did not take is dropped now —
      // armed or not, enabled or not — or it would fire later, from a state the sender never saw. See
      // services/smOscInbox.
      oscInbox.drain();
      // THE END-STOP'S `pause`, DEFERRED TO HERE — the whole point of the 'onTimelineEnd' feature.
      //
      // The end-stop and the FSM edge it feeds happen on the SAME frame: hitEnd is set up in the clock
      // and consumed by the tick above. If the pause were emitted where it is raised (~20 lines up), an
      // 'onTimelineEnd' transition would fire immediately AFTER it — and its destination's recall
      // (swap → mainSeek) re-seeks the clock but, correctly, never writes `playing` (App owns it). The
      // already-queued setIsVideoPlaying(false) would still land: the destination scene's look on the
      // projectors, its timeline parked at frame 0, and the transport STOPPED. The auto-advance chain
      // freezes after exactly one hop — with the show reporting itself healthy. That is the failure this
      // ordering exists to prevent.
      //
      // So: emit only if the tick did NOT re-arm the clock. `endLatched` is precisely that signal —
      // mainSeek() clears it, and every way the FSM can put the show back in motion goes through
      // mainSeek SYNCHRONOUSLY inside the tick above (recallScene → cueBus → App → swap(restart);
      // a `seek`/`jumpMarker` action → App → seek(); a `play` action → App → seek() when parked at the
      // end). If nothing re-seeked, the show really did end and the pause stands — which is the normal,
      // non-FSM case and must keep working.
      //
      // Mirror windows never reach here (`!external`), so they still cannot emit intents.
      if (pausePending && endLatched) emitIntent({ kind: 'pause' });
    }
    // ADVANCE THE WARM WINDOW ahead of a running playhead — the other half of warmMedia's relevance
    // window. One comparison per frame; the rescan runs only when the playhead crosses the half-window
    // boundary (every WARM_AHEAD_SEC/2 of playback) or after a seek/swap reset the horizon. Mirror
    // windows never warm (no blobs to manage there — see `external` above).
    if (!external && playing && playhead + WARM_AHEAD_SEC / 2 > warmHorizon) {
      warmWindow(data, playhead, activeKey);
      warmHorizon = playhead + WARM_AHEAD_SEC;
    }
    // Main window decodes everything; mirror windows decode only HAP locally (when hapLocal),
    // otherwise they consume streamed frames and skip decoding entirely.
    //
    // ⚠ AND A MIRROR DECODES ONLY WHAT IT SHOWS. A projector window renders exactly ONE surface, but
    // this loop used to walk EVERY layer in the document — so a wall of three outputs ran four decode
    // rings (main + three mirrors) over every HAP layer in the show, and a projector whose surface is
    // an IMAGE decoded the timeline's video anyway. Each ring is a real cost: native decode, disk
    // reads, IPC, and a GPU upload per frame. `localLayers` is the set that window actually draws
    // (ProjectorApp pushes it from its config); null = no filter, which is what the MAIN window wants
    // and what a mirror falls back to before its first config arrives.
    if (!external || hapLocal) for (const l of data.layers) {
      if (clipKindRegistry.get(l.kind ?? '')?.skipVideoSync) continue; // non-video lanes (e.g. tracking takes) — see the plugin's clip-kind contribution
      if (external && localLayers && !localLayers.has(l.id)) continue;
      try { syncLayer(l.id, playhead); } catch (e) { console.error('[timeline] syncLayer error', e); }
    }
    // Composite the whole-timeline program once per frame when a surface routes to it (main window
    // only; mirror windows receive the result as a streamed surface drawable).
    if (!external && programActive) { try { buildProgram(); } catch (e) { console.error('[timeline] program error', e); } }
    else programReady = false;
    // …and each per-surface track stack, on the same terms and for the same reason.
    if (!external) { for (const e of stacks.values()) { try { buildStack(e); } catch (err) { console.error('[timeline] stack error', err); } } }
    else for (const e of stacks.values()) e.ready = false;
    prevPlayhead = playhead;
    subs.forEach(cb => cb(playhead));
  } catch (e) {
    console.error('[timeline] frame error', e);
  }
}

// The local (non-mirror) drawable for a layer: HAP canvas, generalized content, or the <video>.
// ⚠ Returning null here is not "draw nothing" — buildProgram() has already CLEARED the canvas, so a
// null is BLACK ON THE OUTPUT. A seeking <video> reports readyState < 2 and is undrawable, which is
// why a scrub used to strobe black. Fall back to the last good frame (captureHold) rather than cutting
// to black: the docs promise the output holds a picture, and a venue would rather see a frame one or
// two late than a black projector. Only a layer with NO CLIP under the playhead is legitimately black.
// ── MEASUREMENT: WHY DOES A LAYER HAVE NO PICTURE? ───────────────────────────────────────────────
// A null here is what the projector pump turns into `frameIdle` — a mirror going BLACK. COUNTING the
// events was not enough to fix them: the count matched the clip-boundary count, a change that closed
// the boundary hole did NOT move it, and only naming the reason showed why (the hold was empty,
// because a VideoFrame measured zero). Correlation sent this the wrong way twice; a reason does not.
//
// Consecutive nulls with the same reason coalesce into ONE run, so the log is the handful of real
// events rather than one line per frame. Read with window.__artluxNullLog().
interface NullRun { layer: string; why: string; t0: number; t1: number; head0: number; head1: number; frames: number; clip: string | null }
const nullLog: NullRun[] = [];
const nullOpen = new Map<string, NullRun>();
function noteNull(layerId: string, why: string): null {
  const cur = nullOpen.get(layerId);
  if (cur && cur.why === why) { cur.t1 = performance.now(); cur.head1 = playhead; cur.frames++; return null; }
  const run: NullRun = { layer: layerId, why, t0: performance.now(), t1: performance.now(),
    head0: +playhead.toFixed(3), head1: +playhead.toFixed(3), frames: 1,
    clip: activeClip(layerId, playhead)?.id ?? null };
  nullOpen.set(layerId, run);
  nullLog.push(run);
  if (nullLog.length > 200) nullLog.shift();
  return null;
}
const noteOk = (layerId: string): void => { nullOpen.delete(layerId); };
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>)['__artluxNullLog'] = () => nullLog.map(r => ({
    layer: r.layer, why: r.why, clip: r.clip, ms: +(r.t1 - r.t0).toFixed(1), frames: r.frames,
    head: r.head0 + '->' + r.head1,
  }));
  (window as unknown as Record<string, unknown>)['__artluxNullLogReset'] = () => { nullLog.length = 0; nullOpen.clear(); };
}

/**
 * A layer's CLIP ALPHA right now: the active clip's own opacity times its fade envelope.
 *
 * This is where `SurfaceContent.opacity` finally does something on a layer. A clip has always carried
 * one — it holds a whole SurfaceContent — and nothing applied it: the layer composite used the LAYER's
 * opacity, and a single-layer surface used the SURFACE's. Both fold in here instead.
 */
function layerAlpha(layerId: string): number {
  const c = activeClip(layerId, playhead);
  if (!c) return 1;
  const base = c.content?.opacity ?? 1;
  return Math.max(0, Math.min(1, base * clipFadeAlpha(c, playhead - c.start)));
}

// One scratch canvas per FADING layer. Allocated the first time a layer actually fades and grown to
// fit — never per frame, and never at all for a layer that never fades.
const fades = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null }>();

/**
 * The layer's picture with its clip alpha baked IN.
 *
 * ⚠ BAKED, not applied by each consumer, and that is the whole design. Consumer-side alpha is how
 * `Surface.content.opacity` works — and it does not reach a projector output at all: nothing in the
 * projector path reads an opacity. A fade done that way would play on the LEDs and on the stage and
 * simply not happen on the wall, which is worse than no fade. Baking it into the picture gives it to
 * every consumer for free: the LED sampler, the 2D preview, the 3D scene, the program, a per-surface
 * track stack, and the frames streamed to each projector window.
 *
 * AT REST IT COSTS NOTHING. Alpha 1 returns the raw drawable untouched — the path every project that
 * uses no fades keeps taking. The composite happens only while a fade is actually running.
 */
function fadedDrawable(layerId: string, d: CanvasImageSource, alpha: number): CanvasImageSource {
  const w = Math.max(1, Math.round(drawableWidth(d)));
  const h = Math.max(1, Math.round(w / (drawableAspect(d) || (16 / 9))));
  let e = fades.get(layerId);
  if (!e) { const canvas = document.createElement('canvas'); e = { canvas, ctx: canvas.getContext('2d') }; fades.set(layerId, e); }
  if (!e.ctx) return d;
  if (e.canvas.width !== w || e.canvas.height !== h) { e.canvas.width = w; e.canvas.height = h; }
  e.ctx.clearRect(0, 0, w, h);
  e.ctx.globalAlpha = alpha;
  try { e.ctx.drawImage(d, 0, 0, w, h); } catch { return d; }   // source not decodable this frame
  e.ctx.globalAlpha = 1;
  return e.canvas;
}

function layerDrawable(layerId: string): CanvasImageSource | null {
  const raw = rawLayerDrawable(layerId);
  if (!raw) return null;
  const a = layerAlpha(layerId);
  // 0.999 rather than 1: a fade's first and last frames land fractionally off unity, and re-compositing
  // a picture at 0.9997 alpha is a canvas allocation to change nothing anyone can see.
  return a >= 0.999 ? raw : fadedDrawable(layerId, raw, a);
}

function rawLayerDrawable(layerId: string): CanvasImageSource | null {
  const lv = layerVideos.get(layerId);
  if (!lv) return noteNull(layerId, 'no-layer-state');
  if (!lv.clipId) return noteNull(layerId, activeClip(layerId, playhead) ? 'clipId-unset-but-clip-active' : 'no-clip-under-playhead');
  if (lv.mode === 'content') {
    const d = lv.content ? contentSource.getDrawable(layerKey(layerId), lv.content, lv.contentLocalTime ?? 0) : null;
    if (!d) return noteNull(layerId, lv.content ? 'content-not-ready' : 'content-unset');
    noteOk(layerId); return d;
  }
  // `?? lv.hold` is what turns a boundary from a black flash into a held frame — see captureCodecHold.
  if (lv.mode === 'codec') {
    const d = lv.codec?.canvas ?? lv.hold ?? null;
    if (!d) return noteNull(layerId, lv.codec ? 'codec-no-frame-and-no-hold' : 'codec-state-unset');
    noteOk(layerId); return d;
  }
  if (lv.mode !== 'video') return noteNull(layerId, 'mode-' + lv.mode);
  const d = lv.el.readyState >= 2 ? lv.el : (lv.hold ?? null);
  if (!d) return noteNull(layerId, 'video-readyState-' + lv.el.readyState + '-no-hold');
  noteOk(layerId); return d;
}

// "Has this layer got NEW pixels since last time?" — the layer twin of contentSource's
// getDrawableGeneration, dispatched over exactly the same modes as layerDrawable above so the two
// can never disagree about what they are describing. undefined means "cannot say, assume it changed",
// which is the safe answer and the one every consumer already handles.
function layerGeneration(layerId: string): number | undefined {
  const lv = layerVideos.get(layerId);
  if (!lv || !lv.clipId) return undefined;
  // A FADING layer is a new picture every frame even when its source is still — layerDrawable bakes
  // the clip alpha into a scratch canvas — so the source's generation would freeze the fade on every
  // consumer that dedups (the projector pump, the 3D upload). Same threshold as layerDrawable, so the
  // two agree on exactly which frames are composited.
  if (layerAlpha(layerId) < 0.999) return undefined;
  if (lv.mode === 'content') return lv.content ? contentSource.getDrawableGeneration(layerKey(layerId), lv.content) : undefined;
  // The codec keys layer state by layerId — the same key it was handed in syncCodecLayer.
  if (lv.mode === 'codec') return lv.codec ? videoCodecRegistry.get(lv.codec.codecId)?.layerGeneration?.(layerId) : undefined;
  if (lv.mode !== 'video') return undefined;
  // currentTime is a <video>'s natural frame identity; a repeated value means a repeated frame. While
  // holding (`lv.hold`, readyState < 2) we cannot say — the hold canvas has no clock of its own.
  return lv.el.readyState >= 2 ? lv.el.currentTime : undefined;
}

// Natural w/h of whatever a layer is showing right now, or null when nothing is under the playhead
// / it isn't measurable yet. A layer's drawable is a <video>, a codec canvas or a content drawable,
// and each reports its intrinsic size under a different property — hence the ordered probe.
// (`width`/`height` last: on an HTMLVideoElement those are the DISPLAY attributes, not the frame,
// so videoWidth has to win.)
function drawableAspect(d: CanvasImageSource | null): number | null {
  if (!d) return null;
  // WITHOUT `displayWidth/Height` THIS MEASURES AN mp4 LAYER AS ZERO, and the boundary hold below
  // then bails on its `w > 0` guard and never captures — so every clip cut goes black on every output
  // with the hold code present and looking correct. Measured: 18 `codec-no-frame-and-no-hold` runs in
  // 40 s, one per cut, nothing thrown and nothing logged. A VideoFrame (what the mp4 codec returns)
  // has none of the other three spellings. surfaceMedia.drawableSize duck-types all four already.
  const anyD = d as unknown as { videoWidth?: number; videoHeight?: number; naturalWidth?: number; naturalHeight?: number; displayWidth?: number; displayHeight?: number; width?: number; height?: number };
  const w = anyD.videoWidth || anyD.naturalWidth || anyD.displayWidth || anyD.width || 0;
  const h = anyD.videoHeight || anyD.naturalHeight || anyD.displayHeight || anyD.height || 0;
  return w > 0 && h > 0 ? w / h : null;
}

// Composite all contributing layers into the program canvas (bottom of the track list = back, top =
// front). enabled/muted/solo gate contribution; per-layer opacity + blendMode drive the mix.
// Intrinsic pixel width of whatever a drawable currently holds, or 0 when it cannot say. Same ordered
// probe as drawableAspect, and for the same reason: on an HTMLVideoElement `width` is the DISPLAY
// attribute, so videoWidth has to win.
function drawableWidth(d: CanvasImageSource | null): number {
  if (!d) return 0;
  // `displayWidth` for a VideoFrame — see drawableAspect for what omitting it costs.
  const a = d as unknown as { videoWidth?: number; naturalWidth?: number; displayWidth?: number; width?: number };
  return a.videoWidth || a.naturalWidth || a.displayWidth || a.width || 0;
}

// How often buildProgram re-probes its sources for a size (in builds, so ~1/s at 30 fps).
//
// Probing every frame would mean walking every layer's drawable twice per build, and — far worse —
// a source that momentarily reports 0 (a <video> between clips, a codec canvas mid-swap) would drop
// the computed size to the floor and then back, RESIZING THE CANVAS on alternate frames. Assigning
// canvas.width reallocates the backing store and clears it, so that thrash is far more expensive
// than the upscale it was meant to avoid. Throttled AND monotonic within a document: it only ever
// grows here, and setData resets it when the timeline itself changes.
const PROGRAM_PROBE_EVERY = 30;
let programProbeTick = 0;

function buildProgram(): void {
  if (!programCanvas) {
    programCanvas = document.createElement('canvas');
    programCanvas.width = programW; programCanvas.height = programH;
    programCtx = programCanvas.getContext('2d');
  }
  const ctx = programCtx;
  if (!ctx) return;
  // SIZE THE COMPOSITE TO ITS BIGGEST SOURCE, not to a constant. This was pinned at 1280×720, which
  // was fine while the program fed a preview and the LED sampler — and quietly wrong the moment it
  // became the content for a venue mesh on 1080p projectors, where it arrived upscaled 1.5× and soft
  // with nothing to say why. Still 16:9 (layers are stretched to fill, so the frame's aspect is a
  // choice, not a property of the sources) and still floored at 720p so nothing regresses.
  // Re-allocated only when the maximum actually moves — never per frame.
  if (programProbeTick++ % PROGRAM_PROBE_EVERY === 0) {
    let maxW = 0;
    for (const l of data.layers) {
      if (clipKindRegistry.get(l.kind ?? '')?.excludeFromProgram || l.enabled === false || l.muted) continue;
      maxW = Math.max(maxW, drawableWidth(layerDrawable(l.id)));
    }
    const wantW = Math.max(programW, Math.min(PROGRAM_MAX_W, maxW)); // grow only — see PROGRAM_PROBE_EVERY
    if (wantW !== programW) {
      programW = wantW; programH = Math.round(wantW * 9 / 16);
      programCanvas.width = programW; programCanvas.height = programH;
    }
  }
  compositeLayers(ctx, programW, programH, null);
  programReady = true;
}

/**
 * STACK TRACKS INTO A FRAME — the one compositor, used by the program AND by a surface that names a
 * SET of tracks (`SurfaceContent.layerIds`).
 *
 * `only` null ⇒ every contributing track, which is the program. A set ⇒ just those, still drawn
 * back-to-front in TIMELINE order rather than in the order they were picked: the track stack is what
 * an operator reads z-order off, and letting a picker reorder it would make the same two tracks
 * composite differently on two surfaces.
 *
 * ⚠ ONE FUNCTION ON PURPOSE. A second copy of this loop would be a second definition of what
 * `muted`, `solo`, `opacity` and `blendMode` MEAN — and the two would drift the first time one of
 * them was taught something the other was not. Guarded by verify:invariants.
 */
/**
 * Is ANY track soloed? Extracted from compositeLayers so the compositor and anything that needs to
 * ASK the same question (an offline render refuses to bake while a solo is live, because a soloed
 * track elsewhere legitimately makes a ticked track composite black) read one definition rather than
 * two that drift. `excludeFromProgram` kinds are not soloable — they never contribute a picture.
 */
function anySoloActive(): boolean {
  return data.layers.some(l => l.solo && !clipKindRegistry.get(l.kind ?? '')?.excludeFromProgram);
}

/**
 * The tracks that contribute to a composite, BACK-MOST FIRST — the one definition of what `muted`, `solo`,
 * `enabled` and a non-picture lane mean for a picture. compositeLayers draws them; the native engine's link
 * (nativeLayers, E3a) reads the same list, so the engine composites exactly the tracks the app does.
 */
function contributingLayers(only: ReadonlySet<string> | null): Timeline['layers'] {
  // Solo is judged across the WHOLE timeline, not within the subset: soloing a track is a statement
  // about the document ("show me only this"), and a surface that does not name the soloed track
  // should go dark exactly as the program does, rather than quietly ignoring the solo.
  const anySolo = anySoloActive();
  const out: Timeline['layers'] = [];
  for (let i = data.layers.length - 1; i >= 0; i--) { // last in the list is the back-most layer
    const l = data.layers[i];
    if (only && !only.has(l.id)) continue;
    if (clipKindRegistry.get(l.kind ?? '')?.excludeFromProgram || l.enabled === false || l.muted) continue;
    if (anySolo && !l.solo) continue;
    out.push(l);
  }
  return out;
}

function compositeLayers(ctx: CanvasRenderingContext2D, w: number, h: number, only: ReadonlySet<string> | null): void {
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);
  for (const l of contributingLayers(only)) {
    const d = layerDrawable(l.id);
    if (!d) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, l.opacity ?? 1));
    ctx.globalCompositeOperation = blendOp(l.blendMode);
    try { ctx.drawImage(d, 0, 0, w, h); } catch { /* drawable not ready this frame */ }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// ── Per-surface track stacks ───────────────────────────────────────────────────────────────────────
// One canvas per CONSUMER (a surface id), because two surfaces naming different sets need different
// pictures — which is the whole point, and the one thing the global program could never do.
//
// Composited in run(), ONCE per frame, exactly like the program. Not lazily on the first getDrawable:
// the frame engine asks for a surface's drawable and then the 3D view asks again in its own loop, and
// a lazy build would re-stack every track for the second asker.
interface StackEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  ids: readonly string[];
  aspect: number;
  ready: boolean;
}
const stacks = new Map<string, StackEntry>();

const STACK_MIN_W = 640, STACK_MAX_W = 3840;

function buildStack(e: StackEntry): void {
  e.ready = false;
  if (!e.ctx || !e.ids.length) return;
  // SIZED TO THE BIGGEST CONTRIBUTING TRACK, spent in THIS SURFACE'S proportions — not 16:9 like the
  // program. The compositor stretches each track to fill, and the surface stretches this to fill in
  // turn, so a frame shaped like anything else is two stretches where one would do. Quantised and
  // GROWN ONLY, so dragging a surface does not reallocate the canvas every frame.
  let maxW = 0;
  for (const id of e.ids) maxW = Math.max(maxW, drawableWidth(layerDrawable(id)));
  const side = Math.min(STACK_MAX_W, Math.max(STACK_MIN_W, maxW));
  // ⚠ `side` is a WIDTH; the thing to spend in the surface's aspect is an AREA. Spending the width as
  // if it were sqrt(area) allocates 1920 -> 2560x1440 for a 16:9 surface: 3.7 Mpx where the program
  // uses 2.1, i.e. 78% more pixels composited AND uploaded every frame, per stacked surface. The
  // budget is the program's own area for that width, so a stack costs what the program costs.
  const budget = side * (side * 9 / 16);
  const a = Number.isFinite(e.aspect) && e.aspect > 0 ? e.aspect : 16 / 9;
  const q = (v: number) => Math.min(STACK_MAX_W, Math.max(64, Math.round(v / 16) * 16));
  const w = q(Math.sqrt(budget * a)), h = q(Math.sqrt(budget / a));
  if (w > e.canvas.width || h > e.canvas.height) {
    e.canvas.width = Math.max(e.canvas.width, w);
    e.canvas.height = Math.max(e.canvas.height, h);
  }
  compositeLayers(e.ctx, e.canvas.width, e.canvas.height, new Set(e.ids));
  e.ready = true;
}

export const timeline = {
  // Feed the ACTIVE timeline document (initial load, editing the active timeline, projector bridge).
  // Per-scene recall does NOT go through here — it uses swap() to promote a warm standby pool. Keeps
  // `data` and the active pool in sync: pre-warm the incoming media and prune the active pool's stale
  // layers. Tracking-take clips (.lblob) aren't video — trackingPlayback handles them.
  setData(t: Timeline): void {
    data = t;
    // The program size only ever GROWS while a document is playing (a momentarily-unmeasurable source
    // must not shrink it and thrash the canvas). A new document is where it is allowed to come back
    // down, so a show whose sources are all 720p does not keep a 4K composite from the last one.
    programProbeTick = 0;
    if (programW !== PROGRAM_MIN_W) {
      programW = PROGRAM_MIN_W; programH = 720;
      if (programCanvas) { programCanvas.width = programW; programCanvas.height = programH; }
    }
    if (external) return; // mirror windows don't decode — no blobs / video elements to manage
    // A DOCUMENT EDIT MUST NEVER SYNTHESISE A TRANSPORT EVENT — the whole argument lives on
    // clampPlayheadIntoDoc above. setData is its ONLY caller: swap()'s click case is 'reconverge', which
    // carries its own copy of the latch-without-pulse guard.
    clampPlayheadIntoDoc(t);
    warmMedia(t, activeKey); // this document IS the active pool's — retain under its key
    pruneStaleLayers(layerVideos, t);
    compileAutomation();
    markAnchor(); // the region (in / out, Length, loop, fps) the engine's clock wraps and parks on may have moved
  },
  // Pre-warm a scene's timeline into a standby pool WITHOUT going live (WARM tier): shared media by
  // path + a paused, first-frame-seeked <video> per layer, so a later swap() is hitless. Idempotent.
  warmPool(poolKey: string, t: Timeline): void {
    if (external) return;
    let pool = pools.get(poolKey);
    if (!pool) { pool = new Map(); pools.set(poolKey, pool); }
    poolDocs.set(poolKey, t);
    warmMedia(t, poolKey);
    warmPoolVideos(pool, t);
  },
  // Promote a (warm, ideally) pool to ACTIVE — the seamless per-scene timeline swap. Only ONE pool is
  // ever live: the outgoing one is paused (kept warm for the preloader to evict), orphaned content
  // sources are released, and by default the incoming timeline restarts at its first frame.
  //
  // transport:
  //   'restart'    (default) — the incoming document plays from its first frame (a scene recall).
  //   'reconverge'           — RETURNING TO GLOBAL. The playhead SNAPS TO THE SHOW CLOCK, so the picture
  //                            rejoins the bed. While a scene was bound the two diverged; the show clock
  //                            is the one that never stopped, and it is BY CONSTRUCTION inside the global
  //                            doc's [start, end) (the clock wraps or parks it there). So — unlike the
  //                            'preserve' this replaces — there is normally nothing to clamp and NO
  //                            `pause` intent to emit. That emit is what used to kill the bed on a click
  //                            back to Global: clampPlayheadIntoDoc → emitIntent({kind:'pause'}) → App
  //                            sets playing=false → the audio driver's stopAllSounding().
  //
  // showClock:
  //   'preserve'   (default) — THE BED ROLLS ON. The defining requirement of the show clock: a scene
  //                            recall, an FSM hop, enterAuthor and handleCreateState all land here.
  //   'reset'                — project open. A recall, project open and handleCreateState ALL reach
  //                            swap() with transport:'restart' and cannot be told apart in here, so the
  //                            CALLER says which it is.
  swap(poolKey: string, t: Timeline, opts?: { transport?: 'restart' | 'reconverge'; showClock?: 'preserve' | 'reset'; holdMs?: number }): void {
    if (external) { data = t; return; } // mirror windows just track the doc; App bridges it separately
    const prevData = data;
    const prevKey = activeKey;
    data = t;
    let pool = pools.get(poolKey);
    poolDocs.set(poolKey, t);
    if (!pool) { pool = new Map(); pools.set(poolKey, pool); warmMedia(t, poolKey); warmPoolVideos(pool, t); } // cold fallback
    activeKey = poolKey;
    layerVideos = pool;
    // One transport at a time: pause the outgoing pool's videos (kept warm; preloader evicts later).
    if (prevKey !== poolKey) { const prev = pools.get(prevKey); if (prev) for (const lv of prev.values()) { if (!lv.el.paused) lv.el.pause(); } }
    // Only ACTIVE holds live receivers — release generalized-content the swap orphaned (layers the old
    // timeline had but the new one doesn't).
    for (const l of prevData.layers) { if (!t.layers.find(nl => nl.id === l.id)) { contentSource.release(layerKey(l.id)); forgetLayerContent(l.id); } }
    pruneStaleLayers(pool, t);
    poolDocs.set(poolKey, t);
    warmMedia(t, poolKey);
    // Clean first-frame start — via the GUARDED start, never the raw in-point. mainSeek() feeds `playhead`,
    // `originMs` and `prevPlayhead` from this one number, so a scene whose timeline carries a junk inPoint
    // (hand-edit, bad import, plugin-written project — normalizeTimeline does not coerce it) would NaN the
    // whole clock: every activeClip(NaN) matches nothing, so the projectors and the LED output go black and
    // the transport stays dead until someone seeks.
    //
    // 'reconverge' RETURNS THE PICTURE TO THE BED. The show clock never stopped and is by construction
    // inside the global doc's [start, end), so snapping the playhead onto it cannot drop it outside the
    // incoming document — which is what the old 'preserve' path had to guard (and it guarded it by
    // emitting a `pause`, which killed the bed on a click back to Global).
    if ((opts?.transport ?? 'restart') === 'restart') mainSeek(timelineStart(t));
    else {
      // 'reconverge' — the picture rejoins the bed.
      mainSeek(showTime);
      // ⚠ THE BOUNDARY CASE, AND IT IS AN INVARIANT-5 BUG IF YOU SKIP IT.
      // A PARKED show clock sits at EXACTLY `globalEnd - frameSec` — one rAF INSIDE the end. mainSeek()
      // has just CLEARED endLatched, so within two frames the raw clock crosses `b`, takes the end-stop,
      // PULSES hitEnd and fires an 'onTimelineEnd' transition — FROM A MOUSE CLICK. (Reachable from the
      // pill → Global and from deleting the bound scene, once the show has run past its global Length
      // with a scene on air — which the default 60 s global Length makes easy.)
      // So: the same LATCH-WITHOUT-PULSE treatment clampPlayheadIntoDoc gives a document edit, and the
      // pause it also gives — the show really is over (stop + hold on the last frame). The machine is
      // never advanced by a click; the transport is simply told the truth.
      // In the NORMAL case showAtEndBound() is false, nothing latches, nothing pauses, and reconverge's
      // whole point survives intact.
      //
      // THE `pause` IS GATED ON `playing`, exactly as clampPlayheadIntoDoc gates its own. A `pause`
      // intent on an ALREADY-STOPPED transport is a lie on a channel that is PUBLIC — dispatchTransportIntent
      // opens it to OSC and to plugins, and a consumer that treats `pause` as an EVENT (a fade-out, a
      // cue, a log line, a DMX blackout) would fire it from a mouse click on a show that was not running.
      // App survives it today only because setIsVideoPlaying(false) on an already-false value is a React
      // bail-out; that is luck, not a contract.
      //
      // THE LATCH IS *NOT* GATED. It is what stops the next Play from pulsing hitEnd, and it costs
      // nothing when stopped (the end-stop branch only runs under `playing`). It is cleared by the next
      // mainSeek — including the one inside setPlaying(true)'s parked-end restart.
      if (showAtEndBound()) { endLatched = true; if (playing) emitIntent({ kind: 'pause' }); }
    }
    if (opts?.showClock === 'reset') showSeekInternal(timelineStart(globalDoc));
    compileAutomation(); // AFTER the seek, so the first post-recall sample is taken at the new playhead
    markAnchor(); // a new bound document: a new region for the engine's clock
  },
  // The GLOBAL timeline's lanes, which run as a BASE under every scene (the global audio bed is global,
  // so its curves must outlive a scene swap). Pushed by App whenever the global timeline changes.
  setBaseAutomation(lanes: AutomationLane[]): void {
    baseAutomation = lanes;
    compileAutomation();
  },
  // The set of AUTOMATABLE TARGETS changed, though the timeline didn't. Compiling resolves each lane
  // against its provider's enumerate(), so a lane can only be evaluated while its target exists — and the
  // audio bed is NOT the timeline. Delete the clip or the effect a lane drives, or add the one it wants,
  // and nothing above fires. Without this the stale lane would keep sampling a dead path forever, and a
  // lane waiting on a target that just appeared would never wake up. App calls it when the bed changes,
  // and once after the plugins have registered their providers.
  recompileAutomation(): void { compileAutomation(); },
  // Demote a standby pool to COLD: tear down its <video>s (decoders) and free codec/content it uniquely
  // holds. Never drops the global fallback or the currently-active pool. Driven by the preloader.
  releasePool(poolKey: string): void {
    if (poolKey === GLOBAL_POOL || poolKey === activeKey) return;
    const pool = pools.get(poolKey);
    if (!pool) return;
    for (const [id, lv] of pool) {
      lv.el.pause(); lv.el.removeAttribute('src');
      if (!data.layers.find(l => l.id === id)) { for (const c of videoCodecRegistry.all()) c.releaseLayer(id); contentSource.release(layerKey(id)); forgetLayerContent(id); }
    }
    // …AND THE PATH-KEYED DECODERS THIS POOL'S WARMING OPENED. Everything above is keyed by LAYER,
    // which is why demoting a pool used to leave it holding decoders: warmMedia opens a decoder per
    // PATH (mp4 keeps every compressed sample of the track; HAP a ring of decoded frames) and only
    // closeSurface() frees one. A pool the LRU had demoted to COLD therefore kept the heaviest thing
    // it owned, for the life of the session — the tier table in docs/SCENE-TIMELINES.md described a
    // teardown that never happened. codecResidency refcounts them across pools AND surfaces, so a
    // file still shown somewhere else survives this.
    poolDocs.delete(poolKey);
    codecResidency.releaseOwner(poolKey);
    pools.delete(poolKey);
  },
  // Which pool keys currently hold decoders (active + warm standby) — for the preloader's LRU budget.
  warmPoolKeys(): string[] { return [...pools.keys()]; },
  activePoolKey(): string { return activeKey; },
  /**
   * TOP UP EVERY STANDBY POOL UNTIL IT COULD GO ON STAGE. Returns true once they all could.
   *
   * A WARM pool used to mean "decoders held, first frame seeked" — which is not enough to cut to.
   * A codec's ring starts nearly EMPTY (measured on a real show: a standby scene holding ~6 decoded
   * frames against the active scene's ~40), so promoting it began with an underrun: the compositor
   * painted the nearest decoded neighbour while the ring caught up, and the operator saw the video
   * stop and start again. That is precisely the stutter the boot gate's pre-roll prevents at project
   * open — a cut deserves the same.
   *
   * ⚠ THIS IS A ONE-TIME COST PER WARM SCENE, NOT A RUNNING ONE, and that is what makes it
   * affordable. poolReadiness re-drives the pre-roll, and both halves stop asking once satisfied:
   * hapDecode.fill requests only frames it does not already hold, and warmPoolVideos' seek is
   * conditional. Once a standby ring is full it stays full (nothing evicts it — the ring retains the
   * union of its consumers' windows), so the steady-state cost of a warm pool is back to ~zero. The
   * caller stops calling as soon as this returns true.
   *
   * Never touches the ACTIVE pool (playback owns it) or GLOBAL. Skipped entirely while the cold-start
   * gate holds: nothing speculative may compete with the look the audience is about to see.
   */
  topUpWarmPools(): boolean {
    if (external || !armed) return true; // mirror windows decode nothing; a held gate owns the decoders
    let allReady = true;
    for (const [key, doc] of poolDocs) {
      if (key === activeKey || key === GLOBAL_POOL || !pools.has(key)) continue;
      if (!poolReadiness(key, doc).ready) allReady = false;
    }
    return allReady;
  },
  setPlaying(p: boolean): void {
    if (p === playing) return;
    playing = p;
    if (p) {
      // Pressing play while parked at (or past) the end restarts from the top — otherwise we would reach
      // the end again within a frame or two, pause straight back, and the button would look dead.
      //
      // The test is POSITION-based, and deliberately NOT the `endLatched` flag. The latch says "the clock
      // stopped at the end" — but it says nothing about WHERE the end is NOW, and the end is a document
      // value the user can move while parked: play a 10s show out, then set Length to 20 (or drag the
      // out-point later). setData touches neither the playhead nor the latch, so a latch-gated test would
      // still read "at the end" and restart from 0 instead of playing on into the new 10–20s region.
      //
      // A plain `playhead >= timelineEnd(data)` doesn't work either: the end-stop parks a whole frame
      // SHORT of the end (parking exactly ON it leaves no clip under the playhead — activeClip is
      // half-open — and the show would end on black), so a slop-sized test never matches and Play would
      // replay the last frame and stop again. The park lands at EXACTLY `end - frameSec`, in the
      // document's own timebase, so a frame-aware bound is exact rather than slop-dependent.
      //   • parked at the end            → playhead == end - frameSec  → restarts ✓
      //   • Length moved out from under it → the bound moved with it, playhead is now short of it → resumes ✓
      //   • scrubbed to 30s on a 10s show → way past the bound          → restarts ✓ (no latch was ever set)
      //   • paused mid-show at 4s        → well short of the bound      → resumes ✓
      // Only needed when loop is OFF: a looping clock wraps an out-of-range playhead into the region itself.
      // (The test itself is atEndBound(), hoisted so App's 'play' intent can ask the same question.)
      if (!external && atEndBound()) mainSeek(timelineStart(data));
      // The SHOW clock has its own end — on the GLOBAL document — and needs its own restart. The test
      // above only ever looks at the BOUND doc, so without this a show whose global Length ran out while
      // a scene looped underneath would come back from a pause with a permanently dead bed.
      if (!external && showAtEndBound()) showSeekInternal(timelineStart(globalDoc));
      // Re-arm the end regardless: the latch's ONLY job is to keep the end-stop from re-emitting a `pause`
      // intent every frame while App's state round-trips. Leave it set on a resume that did NOT restart
      // (the Length-moved case above) and the next end-stop would park silently, never emitting `pause` and
      // never pulsing hitEnd — the show would run past its new end with the FSM's onTimelineEnd dead.
      endLatched = false;
      originMs = renderClock.now() - playhead * 1000;     // re-anchor the monotonic clock on resume
      showOriginMs = renderClock.now() - showTime * 1000; // …and the show clock's, identically
    }
    markAnchor(); // play AND pause: the engine's clock starts and stops on this event, not on a frame
  },
  setExternal(e: boolean): void { external = e; },
  setHapLocal(v: boolean): void { hapLocal = v; },
  // Restrict this window's local layer decode to the layers it draws (mirror windows). Pass null to
  // decode every layer — the main window's behaviour, and a mirror's default until its first config.
  // Layers dropped from the set release what they held, or a window that stops showing a layer keeps
  // its decoder and its <video> alive for the rest of the show.
  setLocalLayers(ids: string[] | null): void {
    const next = ids ? new Set(ids) : null;
    if (next && localLayers && next.size === localLayers.size && [...next].every(id => localLayers!.has(id))) return;
    const prev = localLayers;
    localLayers = next;
    if (!external || !next) return;
    for (const l of data.layers) {
      if (next.has(l.id) || (prev && !prev.has(l.id))) continue; // still shown, or already not decoded
      const lv = layerVideos.get(l.id);
      if (!lv) continue;
      lv.el.pause(); lv.el.removeAttribute('src');
      lv.srcPath = null; lv.clipId = null; lv.mode = null;
      for (const c of videoCodecRegistry.all()) c.releaseLayer(l.id);
      contentSource.release(layerKey(l.id)); forgetLayerContent(l.id);
    }
  },
  seek(sec: number): void {
    // PLAYBACK is bounded by [timelineStart, timelineEnd); SEEKING is not. Only the floor is enforced
    // here: the canvas still renders clips that overrun `Length`, so scrubbing past the end has to keep
    // working — it is how you find them. Pressing play from out there restarts from the top (setPlaying).
    const clamped = Math.max(0, sec); // time never goes negative — that is the only bound a seek gets
    if (external && hapLocal) {
      // The projector free-runs its own monotonic clock; the bridged transport is the authority.
      // Phase-lock to it with a gentle slew (continuous, invisible) instead of a hard resync snap —
      // that snap was the periodic hitch. Big jumps (manual seek, loop wrap) still snap instantly.
      const err = clamped - playhead;
      if (Math.abs(err) > 0.5) { playhead = clamped; originMs = renderClock.now() - clamped * 1000; }
      else originMs -= err * 1000 * SLEW;
      return;
    }
    mainSeek(clamped); // don't fire FSM crossings across a deliberate jump
    // THE IDENTITY. While the two clocks ARE THE SAME NUMBER, a seek moves both — so a ruler scrub, an OSC
    // /transport/seek, the Home key, an AutomationLane click-to-seek and the Stop button all stay coherent
    // without any of them knowing the show clock exists. Once they have DIVERGED, a seek moves the playhead
    // only: seeking a scene must not move the bed.
    //
    // ⚠ clocksCoincident() — the full argument is on the function itself. The clocks are equal in exactly
    // one state, the Global pill; everywhere else they are diverged ON PURPOSE, and that divergence IS the
    // show clock. A seek gated on anything looser would drag showTime to a scene-relative number and
    // hard-restart a 20-minute bed on every entry to that scene.
    //
    // It has to be HERE, not in App: Timeline.tsx's seekTo() calls engine.seek() DIRECTLY (it does not go
    // through the TransportIntent funnel), so a rule living only in App's seek handler would let a ruler
    // scrub break the identity.
    //
    // `!external`: a projector that is NOT hapLocal falls through the mirror arm above into mainSeek, and
    // a mirror has no show clock at all. Guard it here rather than relying on the early return.
    if (!external && clocksCoincident()) showSeekInternal(clamped);
  },
  getPlayhead(): number { return playhead; },
  // The document's "Length" — guarded, so junk (NaN / "10" / null) can't leak out to a plugin status
  // readout. NOT the playable end: an out-point overrides Length — that's getEnd().
  getDuration(): number { return timelineDuration(data); },
  /**
   * The bound document's nominal frame rate.
   *
   * ⚠ It is declared as a TIMECODE rate (`Timeline.fps`, "frame rate for HH:MM:SS:FF", default 30), so
   * it describes what the ruler counts in rather than what the media is. Good enough to DEFAULT an
   * export rate to — it is what the operator sees — and not good enough to trust silently: 60p material
   * in a document left at 30 renders at half the motion, so anything using this should show the number
   * rather than apply it quietly.
   */
  getFps(): number { return 1 / frameSec(data); },
  /**
   * The distinct source FILES a set of tracks shows anywhere in [startSec, endSec).
   *
   * For sizing and rating an export. A render's honest output resolution and frame rate are properties
   * of the material it will contain, not of the ruler — and not of whichever clip happens to sit under
   * the playhead when the operator opens a panel, which is what `buildStack` uses and why a render must
   * not reuse it (see compositeInto).
   *
   * `ids` null = every contributing track (what a PROGRAM surface shows). Content clips carry a
   * SurfaceContent rather than a file and are skipped: they are generative, so they have no native rate
   * to match and any rate renders them truthfully.
   */
  contributingSources(ids: readonly string[] | null, startSec: number, endSec: number): Array<{ path: string; layerId: string }> {
    const want = ids ? new Set(ids) : null;
    const seen = new Set<string>();
    const out: Array<{ path: string; layerId: string }> = [];
    for (const c of data.clips) {
      if (want && !want.has(c.layerId)) continue;
      if (isContentClip(c) || !c.path) continue;
      if (c.start >= endSec || c.start + c.duration <= startSec) continue; // no overlap with the range
      if (seen.has(c.path)) continue;
      seen.add(c.path);
      out.push({ path: c.path, layerId: c.layerId });
    }
    return out;
  },
  getEnd(): number { return timelineEnd(data); },
  getStart(): number { return timelineStart(data); },
  // THE BOUND DOCUMENT'S OWN AUDIO — the container that rides the PLAYHEAD (unlike the bed, which rides
  // the show clock). Read from `data`, i.e. from the ENGINE, NOT from React state, and that is the whole
  // point of it existing:
  //
  //   A scene recall runs SYNCHRONOUSLY inside one rAF frame — swap() repoints `data` and mainSeeks the
  //   playhead to the scene's in-point, and the audio driver's tick runs later IN THAT SAME FRAME (it is
  //   a `subs` callback). App's `activeTimeline` is React state and does not exist until the commit, a
  //   frame or more later. A driver reading the bound audio through a render-assigned ref would therefore
  //   spend that frame reconciling the OUTGOING document's clips against the INCOMING document's playhead
  //   — and since a recall lands the playhead on the scene's in-point (usually 0), an outgoing clip that
  //   starts at 0 would be START-ED, from its top, for one or two frames, before syncLoaded caught up and
  //   unloaded it. An audible click on every single GO. Sourcing it from `data` closes that window by
  //   construction: the doc and the playhead always move together, because swap() moves both.
  //
  // May be undefined (a project saved before Timeline.audio existed) — the caller defaults it.
  getBoundAudio(): TimelineAudio | undefined { return data.audio; },
  // THE BOUND DOCUMENT'S VIDEO-CLIP AUDIO — the same clock as getBoundAudio (the playhead), a different
  // owner. See videoAudioOf() for the whole argument; read from `data` for exactly the reason above.
  getBoundVideoAudio(): TimelineAudio { return videoAudioOf(data); },
  // Would these layers' sound reach a render, asked of the BOUND document before one is paid for.
  // Thin on purpose: the rule lives in videoAudio.ts, and this only lends it `data` — which is exactly
  // why the caller cannot read the wrong document (see the note on getBoundVideoAudio above).
  videoAudioOutlook(layerIds: readonly string[] | null | undefined, startSec: number, endSec: number) {
    return videoAudioOutlook(data, layerIds, startSec, endSec);
  },
  // The GLOBAL timeline document. `data` is always the BOUND doc, so this is the engine's only handle on
  // the global one — and the SHOW clock is bounded by it. Pushed by App on every global-timeline change.
  //
  // IT ALSO RE-ANCHORS THE SHOW CLOCK INTO THE NEW REGION. Lowering the global Length, or dragging its
  // out-handle left, while a SCENE is bound does NOT reach setData's clampPlayheadIntoDoc guard
  // (activeTimeline is the scene's) — and the show clock re-reads globalDoc every frame, so it would park
  // on the next frame anyway. Do it HERE, deterministically, in the same call: same doctrine as
  // clampPlayheadIntoDoc — REPOINTING A DOCUMENT UNDER A LIVE CLOCK MUST NEVER SYNTHESISE A TRANSPORT
  // EVENT. So: no intent, no hitEnd, no FSM crossing.
  //
  // BE HONEST ABOUT WHAT THE OPERATOR HEARS: shortening the global region below showTime IS a big
  // backward move, the audio driver reads it as a seek, and the bed hard-cuts (and then STOPS, because
  // isShowAtEndBound() is now true). That is correct — you just told the show it is over — but it is not
  // a no-op.
  //
  // ⚠ WHEN LOOPING, WRAP — DO NOT REWIND. The overrun branch used to send the show clock to `ga`, the
  // region start. But the PLAYHEAD is not rewound: setData's clampPlayheadIntoDoc RETURNS EARLY on a
  // looping doc, so the playhead is left where it was and the next rAF wraps it MODULO
  // (`t = (t - ga) % (gb - ga) + ga`). Shorten Length from 60 to 40 at playhead 45 and you get
  // playhead = 5 while showTime = 0 — and both then free-run over the same region with the same period,
  // so the five-second offset NEVER CLOSES. It opened on the GLOBAL PILL: the one and only state where
  // clocksCoincident() asserts the two clocks are the same number. Land the show clock exactly where the
  // playhead is about to land, by wrapping it the same way. (Loop OFF is unchanged: park one frame before
  // the end. An underrun is unchanged: clamp up to the in-point.)
  setGlobalDoc(t: Timeline): void {
    globalDoc = t;
    if (external) return;
    const ga = timelineStart(globalDoc), gb = timelineEnd(globalDoc);
    if (showTime < ga) showSeekInternal(ga);
    else if (showTime >= gb) {
      const span = gb - ga;
      showSeekInternal(
        globalDoc.loop && span > 0
          ? ((showTime - ga) % span) + ga           // wrap, exactly as the playhead is about to
          : Math.max(ga, gb - frameSec(globalDoc)), // not looping: park one frame before the end
      );
    }
    markAnchor(); // the show clock's region may have moved
  },
  // THE SHOW CLOCK, in seconds. In a MIRROR window this is the number the bridge last told us (plus the
  // frame-loop's interpolation), not a number this window derived — see setExternalShowTime.
  getShowTime(): number { return showTime; },
  /** The renderClock time the current playhead and show time were computed for (see `frameMs`). */
  getFrameTimeMs(): number { return frameMs; },
  // TELL A MIRROR WINDOW THE SHOW CLOCK. The counterpart to showSeek(), which deliberately REFUSES in a
  // mirror (`if (!external)`): a projector must never MOVE the show, only be told where it is. Called from
  // the transport bridge at ~30 Hz alongside setPlaying/seek; the frame loop interpolates between messages
  // so a 60 fps effect surface does not judder, and re-anchoring here on every message means it cannot drift.
  //
  // WITHOUT THIS, an effect surface on a projector would be frozen at 0: getShowTime() used to be
  // "always 0 in mirror windows", and surfaceMedia now reads it. It also fixes something that was ALWAYS
  // broken — each window ran its own performance.now(), whose epoch is that window's navigation start, so
  // the same generative effect sat at a different phase on the audience's projector than in the operator's
  // preview, and the drift was permanent.
  setExternalShowTime(sec: number): void {
    if (!external) return;                        // the main window DERIVES this clock; it is not told it
    const s = Number.isFinite(sec) ? Math.max(0, sec) : 0;
    showTime = s;
    showOriginMs = renderClock.now() - s * 1000;  // re-anchor, so the interpolation continues from here
  },
  getGlobalStart(): number { return timelineStart(globalDoc); },
  getGlobalEnd(): number { return timelineEnd(globalDoc); },
  // THE PARK, PUBLISHED. The audio driver MUST be able to ask this: a parked show clock is a FROZEN
  // NUMBER, and a drift re-lock against a frozen number re-seeks every sounding clip back to the same
  // source offset every ~50 ms — forever. That is a buzz, not silence. `playing` is not the signal (a
  // scene looping underneath keeps it true), and the park is deliberately silent on the intent channel —
  // so it is published as a READABLE STATE instead.
  isShowAtEndBound(): boolean { return showAtEndBound(); },
  // Move the SHOW clock explicitly. The POLICY lives at the call sites (Stop; project open; New Project)
  // — see the reset table in docs/TIMELINE.md. No-op in mirror windows, which have no show clock.
  showSeek(sec: number): void { if (!external) showSeekInternal(sec); },
  isPlaying(): boolean { return playing; },
  // Is the transport parked on the last frame with loop OFF (the non-looping end-stop's resting place)?
  // Exposed for App's 'play' intent handler, which must re-arm the clock IMPERATIVELY there: a `play`
  // that arrives while `playing` is already true (an FSM 'play' entry action on the end frame) is a
  // React no-op and would otherwise leave the engine latched at the end forever — playing, frozen, and
  // reporting itself healthy. Same position-based test the Play button uses (see setPlaying).
  isAtEndBound(): boolean { return atEndBound(); },
  // IS THE SCENE CLOCK HELD ON ITS LAST FRAME (Timeline.holdAtEnd) WHILE THE TRANSPORT RUNS ON?
  //
  // The twin of isShowAtEndBound(), asked of the BOUND document instead of the global one, and
  // published for the same non-obvious reason: A FROZEN CLOCK MUST NOT BE RECONCILED AGAINST. The
  // audio driver's drift re-lock compares each sounding clip's DESIRED offset (derived from the
  // clock) against its ESTIMATED one (derived from the wall clock) — park the clock and desired
  // freezes while estimated runs on, so it re-seeks every playhead-clocked clip back to the same
  // offset every ~50 ms, forever. That is a buzz, not silence.
  //
  // `playing` is NOT the signal (a hold deliberately leaves it true), and the hold is silent on the
  // intent channel by design — so, exactly like the show-clock park, it is published as a READABLE
  // STATE. Scoped to the PLAYHEAD-clocked containers (this timeline's own audio + video-clip
  // soundtracks); the BED rides the show clock and must play straight through a hold, which is the
  // whole point of holding instead of pausing.
  isBoundHeld(): boolean { return held; },
  // FSM control layer (main window). App subscribes to intents and turns them into transport state.
  subscribeIntent(cb: (i: TransportIntent) => void): () => void { intentSubs.add(cb); return () => { intentSubs.delete(cb); }; },
  // Inject a transport intent from outside the FSM (e.g. external OSC control). Flows through the
  // same subscribeIntent consumers, so App remains the single writer of `playing`.
  dispatchTransportIntent(i: TransportIntent): void { if (!external) emitIntent(i); },
  subscribeSmState(cb: (id: string | null) => void): () => void { return fsm.subscribeState(cb); },
  // Subscribe to "a transition just fired" events (for the editor's active-edge pulse).
  subscribeSmFired(cb: (transitionId: string) => void): () => void { return fsm.subscribeFired(cb); },
  // Seconds spent in the current state on the standalone wall clock (for the main-UI status chip).
  getSmElapsedSec(): number { return fsm.getStateElapsedSec(); },
  // The current state's id (null = none / the machine is off), for a reader that samples rather than
  // subscribes (the 'sm.state' live stream).
  getSmStateId(): string | null { return fsm.getCurrentStateId(); },
  // Register the project-level state machine to drive each frame. App calls this whenever it changes.
  setStateMachine(sm: StateMachine | undefined): void { projectSm = sm; },
  getStateMachine(): StateMachine | undefined { return projectSm; },
  // ── THE COLD-START ARM (services/bootGate owns the policy; this is only the seam) ──────────────
  // Hold the machine while a freshly-opened project's first look loads, then arm it. Deliberately NOT
  // `stateMachine.enabled`: that flag is PERSISTED PROJECT DATA, and flipping it off to wait would
  // write the show back to disk disabled the next time anything called buildProjectData().
  setArmed(a: boolean): void {
    if (a === armed) return;
    armed = a;
    armedSubs.forEach(cb => cb(a));
  },
  isArmed(): boolean { return armed; },
  subscribeArmed(cb: (armed: boolean) => void): () => void { armedSubs.add(cb); cb(armed); return () => { armedSubs.delete(cb); }; },
  // Is this pool's FIRST FRAME decoded and drawable? Re-drives the pre-roll as a side effect. See
  // poolReadiness — the boot gate polls it, and nothing else should need it.
  poolReady(poolKey: string, t: Timeline): { ready: boolean; pending: string[] } { return poolReadiness(poolKey, t); },
  // Fire a manual FSM transition out of the current state (wired to the state-lane buttons).
  triggerSmTransition(id: string): void { if (!external) fsm.triggerManual(projectSm, id, playhead, smContext()); },
  // Force-enter a state by id, independent of the timeline (UI double-click test + future external
  // triggers like OSC/MIDI). Queued and applied on the next tick once the machine is enabled.
  enterSmState(id: string): void { if (!external) fsm.requestEnter(id); },
  // Store the latest streamed frame for a layer (mirror windows only). Closes the prior
  // bitmap it replaces so transferred frames don't leak.
  setLayerBitmap(layerId: string, bmp: ImageBitmap): void {
    const prev = layerBitmaps.get(layerId);
    if (prev && prev !== bmp) prev.close();
    layerBitmaps.set(layerId, bmp);
  },
  // Main has stopped streaming this layer (the binding went away, the model was hidden, the output
  // left render mode). Needed because the mirror's own expiry re-derives activeClip(), and
  // PROGRAM_LAYER_ID has no clips of its own — a streamed composite would otherwise be un-expirable
  // and hold its last frame on the mesh for the rest of the show.
  clearLayerBitmap(layerId: string): void {
    const b = layerBitmaps.get(layerId);
    if (b) { b.close(); layerBitmaps.delete(layerId); }
  },
  // The live drawable for a layer: a streamed ImageBitmap in mirror windows, else the HAP
  // canvas (HAP clips) or the decoding <video>. Null when nothing is under the playhead / ready.
  getLayerDrawable(layerId?: string): CanvasImageSource | null {
    if (!layerId) return null;
    if (external) {
      // ⚠ A MIRROR DECIDES "NO CLIP → BLACK" FOR ITSELF. `layerBitmaps` only ever grows: the main
      // window's pump simply STOPS sending once a layer has nothing under the playhead, so a mirror
      // that trusted the last streamed frame kept a finished clip's finalframe on screen for the
      // rest of the show — and with several video tracks, whichever track ended first stayed frozen
      // over everything after it. Nothing in the stream says "now show nothing".
      //
      // It doesn't need to be told: a mirror holds the timeline (setData) and the playhead (seek),
      // so activeClip() answers this locally, with the same half-open predicate the main window
      // uses. Worst case at a clip boundary the two disagree by the mirror's slew error (sub-frame),
      // which is a frame early/late — not a frame held forever.
      if (!activeClip(layerId, playhead)) {
        const stale = layerBitmaps.get(layerId);
        if (stale) { stale.close(); layerBitmaps.delete(layerId); } // release the held frame too
        return null;
      }
      // Locally-decoded HAP wins (the projector decodes its own); else the streamed frame.
      const lv = layerVideos.get(layerId);
      if (hapLocal && lv && lv.clipId && lv.mode === 'codec' && lv.codec) return lv.codec.canvas;
      return layerBitmaps.get(layerId) ?? null;
    }
    return layerDrawable(layerId);
  },
  // Companion to getLayerDrawable for consumers that pay per frame (the 3D texture upload). See
  // layerGeneration. Two cases answer undefined on purpose rather than guessing:
  //  • a MIRROR window is fed a freshly transferred ImageBitmap per frame — identity already changes
  //    every frame, so there is nothing to skip and nothing to know;
  //  • the PROGRAM composite is rebuilt from N layers each frame, so it has no single source clock.
  getLayerGeneration(layerId?: string): number | undefined {
    if (!layerId || external || layerId === PROGRAM_LAYER_ID) return undefined;
    return layerGeneration(layerId);
  },
  // Refcount consumers that want the whole-timeline program composite built each frame (a surface
  // routed to SourceType.PROGRAM, or a 3D plane bound to PROGRAM_LAYER_ID). Build only when wanted.
  retainProgram(key: string): void { programConsumers.add(key); programActive = true; },
  releaseProgram(key: string): void { programConsumers.delete(key); if (programConsumers.size === 0) { programActive = false; programReady = false; } },

  // ── Per-surface track stacks (SurfaceContent.layerIds) ─────────────────────────────────────────
  /** Register/refresh a consumer's stack. Called every sync, so a re-pick or a resize just lands. */
  acquireStack(key: string, ids: readonly string[], aspect: number): void {
    let e = stacks.get(key);
    if (!e) {
      const canvas = document.createElement('canvas');
      canvas.width = 16; canvas.height = 16;   // grown to fit on the first build
      e = { canvas, ctx: canvas.getContext('2d'), ids, aspect, ready: false };
      stacks.set(key, e);
    }
    e.ids = ids;
    e.aspect = aspect;
  },
  releaseStack(key: string): void { stacks.delete(key); },
  /**
   * A consumer's composited stack, or null before its first build this frame.
   *
   * Null is NOT "draw nothing" for a mirror: like the program, a projector window cannot composite
   * (it has no layer videos) and is streamed the result instead, so this answers only in main.
   */
  getStackDrawable(key: string): CanvasImageSource | null {
    const e = stacks.get(key);
    return e && e.ready ? e.canvas : null;
  },
  // The composited program drawable. A MIRROR cannot build it — buildProgram reads `layerVideos`,
  // which a projector window does not have, and would composite black — so main decodes the composite
  // once and streams it under the PROGRAM_LAYER_ID sentinel. Resolving it here rather than in
  // useLayerTexture keeps that hook identical in both windows.
  getProgramDrawable(): CanvasImageSource | null {
    if (external) return layerBitmaps.get(PROGRAM_LAYER_ID) ?? null;
    return programReady && programCanvas ? programCanvas : null;
  },
  programSize(): { w: number; h: number } { return { w: programW, h: programH }; },
  /**
   * E3a — WHAT THE NATIVE ENGINE COMPOSITES (plans/native-engine.md E3). For a set of tracks (null = the
   * program; `single` = one LAYER surface, which shows its track's faded picture with no gating, opacity
   * or blend — getLayerDrawable), the contributing tracks back-most first (contributingLayers — the SAME
   * list compositeLayers draws) with each one's active clip, its clip alpha (content opacity × fades,
   * layerAlpha), the clip-local time its content is drawn at, and the track's opacity and blend mode.
   * Main window only: a mirror cannot composite.
   */
  /**
   * E3d — THE AUTOMATION LANES THE NATIVE ENGINE EVALUATES ITSELF (plans/native-engine.md §4): the compiled
   * lanes (keys clamped to the target's range and sorted, as sampled here) whose path `take` accepts, with
   * their interpolation, change-detect epsilon and the clock each rides (`show` = the show time, `scene` =
   * the playhead). `gen` restarts every lane's change-detect, as a compile does here. Main window only.
   */
  nativeLanes(take: (path: string) => boolean): { gen: number; lanes: { path: string; kfs: Keyframe[]; log: boolean; eps: number; clock: 'show' | 'scene' }[] } {
    if (external) return { gen: lanesGen, lanes: [] };
    return { gen: lanesGen, lanes: lanesRT.filter((l) => take(l.path)).map((l) => ({ path: l.path, kfs: l.kfs, log: l.log, eps: l.eps, clock: l.clock })) };
  },
  nativeLayers(only: readonly string[] | null, single = false): { layerId: string; clip: VideoClip | null; next: { clip: VideoClip; codec: string | null } | null; spans: { id: string; start: number; duration: number }[]; alpha: number; time: number; opacity: number; blend: string; codec: { id: string; path: string; frame: unknown; gen: number | undefined } | null; element: boolean }[] {
    if (external) return [];
    const layers = single ? data.layers.filter((l) => only?.includes(l.id)) : contributingLayers(only ? new Set(only) : null);
    return layers.map((l) => {
      const c = activeClip(l.id, playhead);
      // E3b: a VIDEO clip on this track — played by a codec plugin (HAP / MP4: the frame it shows and that
      // frame's identity, the codec's own layerGeneration) or by a <video> element (`element`: no exact frame).
      const lv = layerVideos.get(l.id);
      const codec = c && lv && lv.clipId === c.id && lv.mode === 'codec' && lv.codec
        ? { id: lv.codec.codecId, path: lv.codec.path, frame: lv.codec.canvas, gen: videoCodecRegistry.get(lv.codec.codecId)?.layerGeneration?.(l.id) }
        : null;
      return {
        // E3i: every clip of the track in activeClip's order (data.clips), for the engine to choose from.
        spans: data.clips.filter((x) => x.layerId === l.id).map((x) => ({ id: x.id, start: x.start, duration: x.duration })),
        // E3k: the clip the track CUTS TO when this one ends (activeClip at its end — none across a gap), with
        // the codec that plays it when it is a video the codec has probed, so the engine can decode it ahead.
        next: nextOf(l.id, c),
        layerId: l.id, clip: c, alpha: layerAlpha(l.id), time: c ? playhead - c.start + c.inPoint : 0,
        opacity: single ? 1 : Math.max(0, Math.min(1, l.opacity ?? 1)), blend: single ? 'normal' : (l.blendMode ?? 'normal'),
        codec, element: !!(c && lv && lv.clipId === c.id && lv.mode === 'video'),
      };
    });
  },
  // Natural aspect (w/h) of what this layer is currently showing, or null when nothing is under the
  // playhead / it isn't measurable yet. Exists so a SURFACE fed by a timeline track can auto-fit its
  // rect the same way a direct VIDEO surface does — contentSource can't answer for LAYER (the
  // timeline owns it, not the content-source registry), so it returned null and LAYER surfaces
  // never adapted at all. Uses the same drawable the compositor draws, so it needs no clip lookup.
  getLayerAspect(layerId?: string): number | null {
    if (!layerId) return null;
    return drawableAspect(this.getLayerDrawable(layerId));
  },
  subscribe(cb: (playhead: number) => void): () => void { subs.add(cb); return () => { subs.delete(cb); }; },
  start(): void {
    if (!raf) {
      originMs = renderClock.now() - playhead * 1000;
      showOriginMs = renderClock.now() - showTime * 1000;
      raf = requestAnimationFrame(frame);
      markAnchor();
    }
  },
  /** The latest transport anchor (see TransportAnchor) — the events the native engine's clock runs from. */
  transportAnchor(): TransportAnchor | null { return anchor; },
  /**
   * ADVANCE THE TRANSPORT BY ONE FRAME, OFF THE WALL — the offline render's driver.
   *
   * Same body as the live loop (runFrame), so layers, per-surface stacks, the program composite,
   * automation lanes and the state machine all step exactly as they do in a show. The caller sets the
   * time first with renderClock.stepTo(); this only pumps.
   *
   * Refuses in live mode rather than running an extra frame: two drivers on one transport is the
   * failure this whole gate exists to prevent, and a silent extra frame would be indistinguishable
   * from a dropped one.
   */
  stepFrame(): void {
    if (!renderClock.isOffline()) return;
    runFrame(renderClock.now());
  },
  /**
   * SETTLE TIMELINE TRACKS ON EXACTLY THE FRAME AT THE CURRENT PLAYHEAD, awaited, then recomposite.
   * Returns a refusal sentence naming what could not be answered, or null when every track is exact.
   *
   * stepFrame() above has already run the ordinary sync, which opens the decoders and decides what is
   * under the playhead but does NOT wait for any of it — correctly, for a show. This is the second
   * pass a render needs: wait for each track, then rebuild the composites so the pictures the
   * compositor hands out are the ones that were waited for.
   *
   * `ids` null = every track (what a PROGRAM surface shows); otherwise just the ticked set.
   */
  async settleLayersExact(ids: readonly string[] | null): Promise<string | null> {
    if (!renderClock.isOffline()) return 'not rendering';
    const want = ids ? data.layers.filter((l) => ids.includes(l.id)) : data.layers;
    for (const l of want) {
      if (clipKindRegistry.get(l.kind ?? '')?.excludeFromProgram) continue; // contributes no picture
      const why = await settleLayerExact(l.id, playhead);
      if (why) return `track "${l.name || l.id}": ${why}`;
    }
    // Recomposite from the settled frames. The build in stepFrame() ran against whatever the decoders
    // happened to hold; this one is the picture the render actually writes.
    try { if (programActive) buildProgram(); } catch (e) { console.error('[timeline] program error', e); }
    for (const e of stacks.values()) { try { buildStack(e); } catch (e2) { console.error('[timeline] stack error', e2); } }
    return null;
  },
  /**
   * COMPOSITE A CHOSEN SET OF TRACKS INTO SOMEONE ELSE'S CANVAS, AT THEIR SIZE.
   *
   * The third caller of the one `compositeLayers` — beside the program and the per-surface stacks —
   * and it exists so an offline render does NOT grow a fourth copy of the stacking loop. Everything
   * that makes a stack look the way it does (`enabled`, `muted`, `solo`, `opacity`, `blendMode`, and
   * back-to-front TIMELINE order rather than the order the operator ticked) therefore has exactly one
   * definition, which is what verify:invariants guards.
   *
   * ⚠ WHY A RENDER MUST NOT REUSE THE LIVE STACK CANVAS instead of calling this. `buildStack` sizes
   * for playback and all three of its rules are wrong for an export: it spends an AREA BUDGET rather
   * than the source size (a 1:1 surface fed by a 1920-wide track gets 1440×1440, deliberately); it is
   * GROW-ONLY, so forcing it bigger would raise the live compositing cost for the rest of the session
   * — a bake that makes the show slower afterwards; and it takes its size from whatever clip is under
   * the playhead at that instant, so a render starting on a 720p clip would upscale the 4K one later
   * in the same range.
   *
   * `ids` null = every contributing track (the program). `ids` empty = nothing, cleared — spelled
   * apart from null on purpose, so a bug that produces an empty selection paints black instead of
   * silently baking the entire program.
   */
  compositeInto(ctx: CanvasRenderingContext2D, w: number, h: number, ids: readonly string[] | null): void {
    if (ids && ids.length === 0) {
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
      return;
    }
    compositeLayers(ctx, w, h, ids ? new Set(ids) : null);
  },
  /**
   * Is any track soloed right now? An offline render asks before it starts: a solo elsewhere makes a
   * ticked-but-unsoloed track composite BLACK — correctly, matching the program — so a bake run with
   * a stray solo would record black and look like a bug in the renderer.
   */
  hasSolo(): boolean { return anySoloActive(); },
};

// ── RE-ANCHOR ON EVERY MODE FLIP ────────────────────────────────────────────────────────────────
// Both clocks are `(now - anchor) / 1000`, and `now` changes EPOCH when the render clock is taken or
// given back: stepped time is seeded from the wall but then stops advancing, while the wall keeps
// going — by the whole length of the bake, which may be minutes. Leave the anchors alone and the
// playhead leaps forward by exactly that much on the first frame after a render ends.
//
// Re-deriving both from their CURRENT positions makes the flip invisible in either direction: the
// transport is at the same second before and after, and only the epoch underneath it changed. This is
// the counterpart of renderClock.subscribe()'s own note — that module cannot do this itself, because
// it deliberately does not know what a playhead is.
renderClock.subscribe(() => {
  const n = renderClock.now();
  originMs = n - playhead * 1000;
  showOriginMs = n - showTime * 1000;
  markAnchor(n); // a new epoch (and `off` flips): the engine re-anchors with it
});

timeline.start();
