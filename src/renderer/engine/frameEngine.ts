import { Fixture, Surface, Controller, FixtureProfile, type ChannelRole, type OutputProtocol } from '../types';
import { IPixelMapper } from '../services/PixelMapper';
import { GPUMapper } from '../services/GPUMapper';
import { WebGPUMapper } from '../gpu/WebGPUMapper';
import { publishGpuDevice } from '../gpu/gpuDevice';
import { GPU_LOST_EVENT } from '@artlux/sdk/renderer';
import { sendArtNetFrame } from '../services/mockSocketService';
import { dmxSignal } from '../services/dmxSignal';
import { livePreview } from '../services/livePreview';
import { isLight } from '../services/fixtureKind';
import * as surfaceMedia from '../services/surfaceMedia';
import { isLocked } from '../services/surfaceAspect';
import * as contentSource from '../services/contentSource';
import * as transitions from '../services/transitions';
import * as automationOverlay from '../services/automationOverlay';
import { fixtureFootprint } from '../services/addressing';
import * as profilePack from '../services/profilePack';
import * as fixtureSignal from '../services/fixtureSignal';
import * as lightingOverlay from '../services/lightingOverlay';
import * as lightingCue from '../services/lightingCue';
import * as colorOverlay from '../services/colorOverlay';
import * as colorEngine from '../services/colorEngine';
import { perfMonitor } from '../services/perfMonitor';
import * as renderClock from './renderClock';
import { packUniverses, buildGammaLut } from './packUniverses';
import * as nativeLink from './nativeLink';
import { ledSamplerIdle, SamplerWarmth } from './ledGate';


// THE RENDER/OUTPUT ENGINE — composite, sample, pack, publish.
//
// This is the pipeline that was living inside a React component. Everything it needs was already
// framework-free (services/, gpu/), and the component was reaching all of it through refs mirrored
// out of props — which is to say the input contract below already existed, written as a dozen
// useEffects. This file is that contract, stated once.
//
// WHY IT MOVED. `Stage` owned the requestAnimationFrame loop, so the app's Art-Net output existed
// only for as long as one React element stayed mounted. That is the root of the "Stage must never
// unmount" rule, and therefore of a workspace whose panels cannot be rearranged: a viewport that may
// not move is a viewport the layout has to be built around. Output should not be a property of the
// view tree.
//
// NOT REACT-AWARE, DELIBERATELY. No React import, no hooks, no DOM ownership beyond the optional
// preview canvas handed to it. The same discipline as services/timeline and services/perfMonitor,
// and what lets the loop keep running while the UI does whatever it likes.
//
// IT OWNS ITS OWN LOOP. The singleton starts a requestAnimationFrame at module load — the same idiom
// services/timeline.ts uses — so the pipeline is running before any component mounts and keeps running
// after every one of them has gone. Nothing here reads the DOM to decide whether to run a frame, which
// is the property the whole exercise was for: the Stage is now an ordinary view that may unmount,
// remount, or exist twice, and the output does not care.
//
// WHAT STILL LIVES IN THE VIEW: mapper construction + the backend/error reporting (WP-1.3).
// See plans/engine-decoupling.md.

/**
 * Everything the frame loop reads. One struct, pushed in with setInputs() — the successor to the
 * ref-mirroring effects that used to sit at the top of Stage. Any caller may set any subset; the
 * engine works out for itself what that invalidates.
 */
export interface FrameInputs {
  surfaces: Surface[];
  fixtures: Fixture[];
  controllers: Controller[];
  /**
   * Resolved DMX fixture profiles, by id. A profiled fixture's DMX footprint and its channel bytes
   * both come from here, so the SAME map must reach fixtureFootprint() and the packer or the patch
   * and the wire disagree.
   */
  fixtureProfiles: ReadonlyMap<string, FixtureProfile>;
  gamma: number;
  /** Committed brightness. The per-frame value comes from livePreview so a slider drag is free. */
  brightness: number;
  targetIp: string;
  broadcast: boolean;
  protocol: OutputProtocol;
  engineRunning: boolean;
  videoPlaying: boolean;
  /** Whether packed frames are actually sent to the transport. The operator's output switch. */
  outputEnabled: boolean;
  artNetPort: number;
  /** Engine tick rate (AppSettings.engineFps). Caps engine work and mp4 SURFACE asks — not HAP asks (see the constructor).
   *  Unset: nativeLink.defaultEngineFps() — 60 with the native engine, 30 without, decided per tick because whether the
   *  engine is on is learned after this loop starts. */
  engineFps?: number;
  /**
   * Whether the 512² composite is actually on screen. Broadcast/headless run with no visible preview,
   * where compositing is dead work on the WebGPU path (fixtures sample per-surface, not the composite).
   */
  showPreview: boolean;
}

/** Things the engine has to tell the document about. Kept to the minimum that genuinely flows back. */
export interface FrameHost {
  /**
   * A surface was auto-fitted to its content's aspect ratio. This is the engine ASKING the document
   * to change — it used to be a setState called from inside the frame loop.
   */
  onSurfacesAutoFitted?: (surfaces: Surface[]) => void;
}

/**
 * Which GPU path came up, and whether it came up at all. The UI reports this honestly rather than
 * degrading in silence: the WebGL fallback does NOT do strict per-surface sampling, so a back-linked
 * fixture can pick up an overlapping front surface, and an operator is entitled to know.
 */
export interface EngineStatus {
  backend: 'webgpu' | 'webgl' | null;
  /** No GPU path at all — nothing will be sampled, and the UI says so in full. */
  failed: boolean;
  /**
   * The WebGPU device was lost and the LED sampler has not been rebuilt yet. While true the output
   * repeats the last sampled frame — see recoverFromDeviceLoss. Absent/false = healthy.
   */
  gpuLost?: boolean;
  /** Device losses since this renderer started (recovered or not). Reported to main as a metric. */
  gpuLosses?: number;
}

// Hoisted so the composite z-sort doesn't allocate a fresh comparator every frame.
const byZIndex = (a: Surface, b: Surface) => a.zIndex - b.zIndex;

/** One shared empty map, so a rig with no profiled fixtures allocates nothing. */
export const EMPTY_PROFILES: ReadonlyMap<string, FixtureProfile> = new Map();

/** No sampled pixels, for a frame that packs the lights alone (see tick). */
const NO_PIXELS = new Uint8Array(0);

/** Is anything reading dmxSignal (the 3D view's LEDs, the DMX monitor, its stream to a panel window)? (ledGate) */
const dmxWatched = (): boolean => dmxSignal.watched();

// How long the sampler's state must hold before main is told (its machine log): a fade re-sends the document every
// frame and would otherwise write a line per flip.
const REPORT_AFTER_MS = 1000;

// Refresh cap for the operator's per-surface preview canvases. 30 Hz reads as smooth for
// monitoring while halving the raster work on a 60 Hz display. The LED/output path is never
// throttled by this — and neither is the WebGL fallback's composite, which is a sampling source,
// not a preview.
const PREVIEW_MS = 1000 / 30;

// Rebuild schedule after a lost GPU device (ms before each attempt; the last repeats). See
// FrameEngine.recoverFromDeviceLoss.
const RECOVER_BACKOFF_MS = [250, 1000, 2000, 5000];

// A subtractive flag and the primary it takes out. Used by the lighting overlay's role lookup so a
// colour recorded in RGB can drive a CMY head — see the comment at its call site in packAndPublish.
const CMY_FROM_RGB: Partial<Record<ChannelRole, ChannelRole>> = { cyan: 'red', magenta: 'green', yellow: 'blue' };


const DEFAULT_INPUTS: FrameInputs = {
  surfaces: [], fixtures: [], controllers: [], fixtureProfiles: EMPTY_PROFILES,
  gamma: 1, brightness: 1, targetIp: '', broadcast: false, protocol: 'artnet',
  engineRunning: false, videoPlaying: false, outputEnabled: false, artNetPort: 6454,
  showPreview: true,
};

class FrameEngine {
  private inputs: FrameInputs = DEFAULT_INPUTS;
  private host: FrameHost = {};
  private mapper: IPixelMapper | null = null;

  // ── D2: the sampler stands down while the engine owns the wire and nobody reads the result (engine/ledGate) ──
  private warmth = new SamplerWarmth();
  private idle = false;
  private idleSince = 0;
  private reportedIdle = false;
  /** Frames sampled / stood down since load — for a real-app test (window.__artluxLedPipeline()). */
  private ledFrames = { sampled: 0, skipped: 0 };

  // ── Derived from the inputs, rebuilt only when their source actually changes ──
  private gammaLut = buildGammaLut(1);
  /** E1f-2: the light fixtures' channel values from the LAST pack (fixture id → values, as written). */
  private lightBytes: Record<string, number[]> = {};
  private stage: { surfaces: Surface[]; fixtures: Fixture[]; globalBrightness: number; at: number } | null = null;

  /**
   * THE LOOK AS THE LAST FRAME PUT IT ON STAGE — the committed look with every automation lane and any running
   * fade applied — or null when no frame has run lately (the engine idle, or nothing for 250 ms).
   *
   * A GO (a scene recall, a cue) fades FROM this, not from the committed look. Fading from the committed value
   * made every GO over a running lane SNAP: the stage showed the curve (0.78), the fade began at the outgoing
   * scene's authored value (0.6) and only then glided back onto the incoming curve — a 38% drop for one frame
   * and a visible dip on every crossfade, found by the native engine's fade-over-lane wire test, where the
   * engine faithfully reproduced it. A GO landing mid-fade snapped the same way: the new leg restarted from
   * the committed value instead of where the running fade had got to.
   */
  onStage(): { surfaces: Surface[]; fixtures: Fixture[]; globalBrightness: number } | null {
    const s = this.stage;
    return s && renderClock.now() - s.at < 250 ? s : null;
  }
  /** E3f: what the live layer said per light channel this frame (fixture id → channel key → value), for the engine. */
  private lightLive: Record<string, Record<string, number>> = {};
  /** Controller lookup, so the per-frame packing loop does an O(1) get() instead of an O(n) find(). */
  private controllerMap = new Map<string, Controller>();
  /** Change detection that used to be three useMemo signature strings + two effects. */
  private fixtureLayoutSig = '';
  private surfaceLayoutSig = '';
  private fixtureParamSig = '';

  // ── Compositing ──
  // The engine composites into its OWN canvas. The inversion is the point of this step: the
  // composite used to be drawn straight into the Stage's visible canvas, and on the WebGL fallback
  // that canvas WAS the sampling source — so LED output was reading pixels out of a DOM node owned
  // by a React component, and unmounting the component left the output with nothing to sample.
  // Since the per-surface preview (below) the composite exists ONLY as the WebGL fallback's
  // sampling source; on WebGPU it is never built. (WP-3.2 makes this an OffscreenCanvas, once the
  // engine is in a worker; a plain detached element is the smaller step and behaves identically to
  // texImage2D.)
  private composite: HTMLCanvasElement | null = null;
  private compositeCtx: CanvasRenderingContext2D | null = null;
  /**
   * Where the operator sees it — when there is an operator. One lent canvas PER SURFACE, painted
   * and positioned by the engine, so a surface placed outside the unit document still shows its
   * content (the old single 512² composite blit silently dropped anything off the square's raster).
   * Optional, and never load-bearing: an empty map costs the operator a picture and the show nothing.
   */
  private surfacePreviews = new Map<string, { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null; geomSig: string }>();
  private lastPreviewPaint = -1e9;
  private lastPreviewBrightness = -1;

  // ── Per-frame scratch, reused so the hot loop allocates nothing ──
  private orderedSurfaces: Surface[] = [];
  private universeBuffers: Record<string, number[]> = {};
  /** The same, for a lights-only pack: the arrays above may still be held by whoever read the last real frame. */
  private lightOnlyBuffers: Record<string, number[]> = {};
  // Per-frame memo for "is this fixture's mode subtractive?", consulted only by the RGB→CMY bridge
  // below. A field rather than a local so the packer still allocates nothing per frame; cleared each
  // pass because a re-patch can change a fixture's mode between frames.
  private cmySubtractive = new Map<string, boolean>();
  /** Per-frame memo for the colour lane: fixture id → its realised roles, or null for "cannot". */
  private colorRoles = new Map<string, Partial<Record<ChannelRole, number>> | null>();
  /** Per-surface key of the content already aspect-fitted, so we fit once per source. */
  private fittedAspect = new Map<string, string>();

  /** The loop's own handle. Started on construction, stopped by nothing. */
  private raf = 0;
  private status: EngineStatus = { backend: null, failed: false };
  private statusSubs = new Set<() => void>();

  // ── Lifecycle ─────────────────────────────────────────────────────────────────────────────────

  /**
   * The loop starts with the object, and there is deliberately no stop(): running the output is not
   * something the UI gets to decide. Every previous way of stopping it — unmounting a component,
   * losing a canvas, an ErrorBoundary catching a render throw — was a bug that took the show with it.
   * `engineRunning` in the inputs gates OUTPUT; the loop itself simply runs.
   */
  constructor() {
    if (typeof requestAnimationFrame === 'undefined') return; // no rAF (a test harness) — stay idle
    // DIAGNOSTIC (read-only), like __artluxView3d.
    if (typeof window !== 'undefined') (window as unknown as { __artluxLedPipeline?: () => unknown }).__artluxLedPipeline = () => ({ idle: this.idle, ...this.ledFrames });
    void this.initMapper();
    // ── WHAT THE TICK RATE CAPS — AND WHAT IT DOES NOT ──────────────────────────────────────────
    // It caps the ENGINE's work: composite, GPU sample, pack, publish (the projector pump has its own
    // 15/33 ms timer in App.tsx), and the one codec ask that rides on this tick — an mp4 SURFACE (contentSource →
    // surfaceFrame → mp4 `dec.frame`). It does NOT cap HAP. A timeline layer is asked by
    // services/timeline's own rAF (syncLayer → codec.layerFrame) and a HAP surface by hapPlayer's own
    // rAF, both at display rate; for HAP this tick only reads a canvas already drawn. That was already
    // true when this cap shipped (5908794), so this heading used to read "the tick rate is also the
    // decode ask rate" and was WRONG for HAP. Corrected 2026-10-22.
    //
    // The measurement stands; its explanation does not. 1080p60 HAP show looping every 14 s: uncapped,
    // 19% of exact frames missed, ~78 in the half second after each loop wrap; capped at "25", 0.27%,
    // worst half-second 9, every scene cut clean. The projector window — which decodes only the one
    // surface it draws — missed 0.007% throughout. HAP asks were not reduced, so the likelier cause is
    // the lighter main-window load leaving decode replies room to land in time. NOT re-measured: do
    // not build on either explanation until a run caps the asks themselves and compares.
    //
    // ⚠ THE GATE BELOW DOES NOT HOLD AN ARBITRARY RATE. `lastTick = now` restarts from the rAF frame
    // that passed, so ticks land on a whole division of the display refresh: on 60 Hz, 20–29 run at
    // 20 and 30–58 at 30; on 144 Hz, 60 runs at 48. The "25" run above was therefore probably 20 Hz
    // (the display's refresh was not recorded). The default 30 holds 30 on 60 Hz with 0.5 ms of slack.
    //
    // NOT the Art-Net wire rate. The native pacer sends at AppSettings.fps (44 by default) with
    // keep-alive, so a slower engine repeats the last frame on the wire rather than starving a node;
    // what changes is how often NEW pixel data is produced. Rate comes from AppSettings.engineFps.
    let lastTick = -1e9;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      // ── THE OFFLINE GATE ────────────────────────────────────────────────────────────────────────
      // A non-realtime render (services/bake) owns the clock and drives the sources itself, frame by
      // frame, awaiting each one. If this loop kept running it would ask the same decoders for frames
      // at the WALL playhead in between — which is a second driver on a single-playhead decoder, and
      // mp4Decoder reads that as a backward scrub and drops its buffer. The bake would then never get
      // an exact frame and would silently bake neighbours.
      //
      // Note what this is NOT: not a view condition, not a canvas check, not a domReady gate — the
      // three shapes verify:invariants forbids here, all of which made OUTPUT depend on the UI. This
      // is the engine standing down for another renderer, and the rAF keeps rescheduling above, so
      // output resumes the instant the bake ends without anything restarting the loop.
      if (renderClock.isOffline()) return;
      const cap = this.inputs.engineFps ?? nativeLink.defaultEngineFps();
      if (cap > 0 && now - lastTick < 1000 / cap - 0.5) return;
      lastTick = now;
      this.tick();
    };
    this.raf = requestAnimationFrame(loop);
  }

  /**
   * Bring up a GPU path: WebGPU compute first, the WebGL sampler as a fallback, and an honest failure
   * if neither works. This used to be an effect inside the Stage, which meant the app's ability to
   * sample pixels was created and destroyed by a component's lifecycle.
   */
  private async initMapper(recovering = false): Promise<boolean> {
    let m: IPixelMapper | null = null;
    try {
      m = await WebGPUMapper.create();
      if (m) {
        console.log('[engine] using the WebGPU compute mapper');
        this.setStatus({ ...this.status, backend: 'webgpu', failed: false });
        const wm = m as WebGPUMapper;
        wm.onDeviceLost = (reason, message) => this.recoverFromDeviceLoss(wm, reason, message);
      }
    } catch {
      m = null;
    }
    // Publish the device — or the absence of one — before anything else. The 3D scene blocks on this
    // to decide whether it can share (see gpu/gpuDevice); a fallback that never published would leave
    // it waiting forever instead of building its own renderer.
    publishGpuDevice(m instanceof WebGPUMapper ? m.getDevice() : null);
    if (!m) {
      try {
        m = new GPUMapper(512, 512);
        console.log('[engine] using the WebGL mapper (fallback)');
        this.setStatus({ ...this.status, backend: 'webgl', failed: false });
      } catch (e) {
        // During a rebuild this is expected for a while (the GPU process restarting) and is logged by
        // recoverFromDeviceLoss on its own schedule; the full "no GPU" overlay would hide its banner.
        if (recovering) return false;
        console.error('[engine] no GPU mapper could be initialized:', e);
        this.setStatus({ ...this.status, backend: null, failed: true });
        return false;
      }
    }
    this.setMapper(m);
    return true;
  }

  // ── A LOST GPU DEVICE IS REBUILT, NOT RIDDEN TO THE END OF THE SHOW ─────────────────────────────
  // When the GPU process dies (a driver reset/TDR, a driver crash, GPU out-of-memory, sleep/resume)
  // every object on the mapper's GPUDevice dies with it, and a restarted GPU process does not revive
  // them. The mapper's read-back then fails on every frame, and it used to fail SILENTLY: `latest`
  // kept the last good colours, so the output engine sent one frozen frame at full rate forever while
  // render_fps, output_fps and the mp4 decoders (which DO recover — v0.33.6) all read healthy. Measured
  // 2026-10-24 on the installed v0.33.8 with CDP Browser.crashGpuProcess: universe 0's payload frozen
  // for 59 of 60 s, in editor and in broadcast; the only tell was gpuP99 collapsing to 0.02 ms.
  // (plans/battle-test-v0.33.8.md, Phase 3.)
  //
  // So: drop the dead mapper and build a new one on a NEW device — setMapper() re-applies every input,
  // which is all a mapper needs. Until it lands, tick() has no mapper and publishes nothing, so the
  // native pacer's keep-alive repeats the last frame: the same picture as before, but now LABELLED
  // (status.gpuLost → the Stage banner, the render-stats heartbeat → a metric, the watchdog and the
  // machine log). Retried with backoff because the GPU process can take a moment to come back.
  //
  // NOT covered here: the 3D view shares this device (gpu/gpuDevice settles once) and stays dead until
  // the window reloads; projector windows own their own contexts. The LED/DMX output is what an
  // unattended show cannot lose, and it is what this restores.
  private recoverFromDeviceLoss(dead: WebGPUMapper, reason: string, message: string): void {
    if (this.mapper !== dead && this.mapper !== null) return; // an old mapper's late notice — already replaced
    const losses = (this.status.gpuLosses ?? 0) + 1;
    const t0 = performance.now();
    console.error(`[engine] WebGPU DEVICE LOST (${reason}${message ? `: ${message}` : ''}) — LED sampling stopped, output holds the last frame; rebuilding (loss #${losses})`);
    this.mapper = null;
    try { dead.dispose(); } catch { /* it is already dead */ }
    this.setStatus({ ...this.status, gpuLost: true, gpuLosses: losses });
    // Tell everything else in this window that cached GPU-backed pixels (text rasters, WebGL renderers):
    // the same crash killed theirs, and a cache that still reads "fresh" hands out black. See the SDK's
    // GPU_LOST_EVENT.
    try { window.dispatchEvent(new Event(GPU_LOST_EVENT)); } catch { /* no window (test harness) */ }
    let attempt = 0;
    const retry = async (): Promise<void> => {
      attempt++;
      const ok = await this.initMapper(true).catch(() => false);
      if (ok && this.mapper) {
        console.info(`[engine] LED sampling recovered on a new GPU device after ${Math.round(performance.now() - t0)} ms (attempt ${attempt}, backend ${this.status.backend})`);
        this.setStatus({ ...this.status, gpuLost: false });
        return;
      }
      const wait = RECOVER_BACKOFF_MS[Math.min(attempt - 1, RECOVER_BACKOFF_MS.length - 1)];
      if (attempt === 1 || attempt % 12 === 0) console.error(`[engine] GPU mapper rebuild failed (attempt ${attempt}); retrying in ${wait} ms`);
      setTimeout(() => { void retry(); }, wait);
    };
    // The first rebuild waits a beat: requesting an adapter while the GPU process is still restarting
    // just fails, and the first answer is the one that decides whether the next is a fallback.
    setTimeout(() => { void retry(); }, RECOVER_BACKOFF_MS[0]);
  }

  // ── Status ────────────────────────────────────────────────────────────────────────────────────

  getStatus = (): EngineStatus => this.status;
  subscribeStatus = (cb: () => void): (() => void) => { this.statusSubs.add(cb); return () => { this.statusSubs.delete(cb); }; };

  private setStatus(next: EngineStatus): void {
    if (next.backend === this.status.backend && next.failed === this.status.failed
      && !!next.gpuLost === !!this.status.gpuLost && (next.gpuLosses ?? 0) === (this.status.gpuLosses ?? 0)) return;
    this.status = next;
    // Recorded per machine so Settings ▸ GPU rendering can report which path is live.
    if (next.backend) { try { localStorage.setItem('artlux.activeBackend', next.backend); } catch { /* ignore */ } }
    for (const cb of this.statusSubs) cb();
  }

  // ── Inputs ────────────────────────────────────────────────────────────────────────────────────

  setHost(host: FrameHost): void { this.host = host; }

  setMapper(m: IPixelMapper | null): void {
    this.mapper = m;
    if (!this.warmth.fresh) this.warmth.cool();   // a fence on the old sampler says nothing about this one
    if (!m) return;
    // Apply everything the engine already knows — the mapper is built asynchronously and typically
    // arrives after the first inputs have landed.
    m.updateMapping(this.inputs.fixtures, this.inputs.surfaces);
    m.updateParams?.(this.inputs.fixtures);
    m.setBrightness(this.inputs.brightness);
  }

  /**
   * Lend the engine one surface's preview canvas. Passing null (the element unmounted, the surface
   * was deleted, an HMR swap) costs the operator that surface's picture and costs the show nothing.
   * A new element for a known id resets the cached ctx and geometry signature — same "re-fetch if
   * the element was replaced" idiom the old single-canvas blit used, so a remount can't go stale.
   */
  setSurfacePreviewCanvas(id: string, el: HTMLCanvasElement | null): void {
    if (!el) { this.surfacePreviews.delete(id); return; }
    const cur = this.surfacePreviews.get(id);
    if (cur?.canvas === el) return;
    this.surfacePreviews.set(id, { canvas: el, ctx: null, geomSig: '' });
  }

  /**
   * Push any subset of the inputs. The engine diffs and does the invalidation itself, so callers do
   * not have to know that (say) moving a fixture requires a GPU remap while changing its intensity
   * does not. Cheap to call with everything on every render — that is the intended usage.
   */
  setInputs(patch: Partial<FrameInputs>): void {
    const prev = this.inputs;
    const next = { ...prev, ...patch };
    this.inputs = next;

    // Loopback DMX-in listens on the universes our patched fixtures touch, so a back rig on sACN
    // universe 8+ is mirrored. The span comes from addressing.ts's fixtureFootprint (the one owner of
    // that formula, so a profiled fixture's mode footprint is honoured here too).
    if (next.fixtures !== prev.fixtures || next.fixtureProfiles !== prev.fixtureProfiles) {
      const touched = new Set<number>();
      for (const f of next.fixtures) {
        const startAbs = f.universe * 512 + (f.startAddress - 1);
        const endAbs = startAbs + Math.max(0, fixtureFootprint(f, next.fixtureProfiles) - 1);
        for (let u = Math.floor(startAbs / 512); u <= Math.floor(endAbs / 512); u++) touched.add(u);
      }
      contentSource.setDmxInputUniverses([...touched]);
    }

    // The media service owns element lifecycle for whatever the surfaces reference.
    if (next.surfaces !== prev.surfaces || next.videoPlaying !== prev.videoPlaying) {
      surfaceMedia.syncSurfaces(next.surfaces, next.videoPlaying);
    }

    if (next.controllers !== prev.controllers) {
      this.controllerMap = new Map(next.controllers.map(c => [c.id, c]));
    }

    if (next.gamma !== prev.gamma) this.gammaLut = buildGammaLut(next.gamma);

    // Mirror committed brightness into the imperative live channel, so scene recall / project load
    // stay in sync. Live drags write to livePreview directly and never come through here.
    if (next.brightness !== prev.brightness) livePreview.setBrightness(next.brightness);

    // Geometry vs params: a move rebuilds the per-LED GPU buffers, an intensity change only re-uploads
    // parameters. This is the change detection that used to be two JSON.stringify useMemos + effects.
    if (next.fixtures !== prev.fixtures || next.surfaces !== prev.surfaces) {
      const fSig = fixtureLayoutSignature(next.fixtures);
      const sSig = surfaceLayoutSignature(next.surfaces);
      if (fSig !== this.fixtureLayoutSig || sSig !== this.surfaceLayoutSig) {
        this.fixtureLayoutSig = fSig;
        this.surfaceLayoutSig = sSig;
        this.mapper?.updateMapping(next.fixtures, next.surfaces);
      }
    }
    if (next.fixtures !== prev.fixtures) {
      const pSig = fixtureParamSignature(next.fixtures);
      if (pSig !== this.fixtureParamSig) {
        this.fixtureParamSig = pSig;
        this.mapper?.updateParams?.(next.fixtures);
      }
    }
  }

  /** The live arrays. The view reads these while a drag is in flight. */
  getSurfaces(): Surface[] { return this.inputs.surfaces; }
  getFixtures(): Fixture[] { return this.inputs.fixtures; }

  // ── The frame ─────────────────────────────────────────────────────────────────────────────────

  /**
   * One frame: composite → sample → pack → publish. Driven by the engine's own rAF.
   *
   * NOTE WHAT IS NOT HERE. There is no check that a container exists, and none that a canvas exists.
   * Those two lines used to sit at the top of this loop, and between them they meant that Art-Net
   * stopped the moment a React component went away — even on the WebGPU path, where the sampling
   * never touched the visible canvas at all. The only gate left is "is there a mapper", which is
   * about the GPU, not the DOM.
   */
  tick(): void {
    // Record the inter-frame interval (unconditional; two performance.now() reads). endFrame() below
    // closes the work measurement once this frame's compute/pack/publish is done.
    perfMonitor.beginFrame();
    if (!this.mapper) return;
    const mapper = this.mapper;
    const { engineRunning, showPreview } = this.inputs;

    // Fit each surface's rect to its content's aspect ratio once the media is loaded (once per
    // source). Keeps width + top-left, derives height (the canvas is square, so a normalized w/h
    // ratio equals the displayed pixel ratio). User scale stays uniform.
    let fitted = false;
    {
      let fitUpdate: Surface[] | null = null;
      for (const s of this.inputs.surfaces) {
        // A surface whose SHAPE the operator chose (Transform ▸ Aspect) is never refitted: this runs
        // the moment media loads, so it would quietly put a 16:9 wall back to the shape of whatever
        // was dropped on it. The content fills the chosen shape instead. See services/surfaceAspect.
        if (isLocked(s)) continue;
        const aspect = surfaceMedia.getContentAspect(s);
        if (!aspect) continue;
        // The aspect is PART OF THE KEY, not just the url. A LAYER surface's identity string never
        // changes (it's the layer id — the clips under it come and go), so a url-only key would fit
        // once on the first clip and never again. Keying on the measured aspect re-fits exactly when
        // the shape of the content actually changes, and still leaves a manual resize alone while
        // the content is unchanged — which is the behaviour the one-shot fit was written for.
        const key = `${s.content.type}:${s.content.url ?? s.content.layerId ?? s.content.spoutName ?? s.content.syphonName ?? ''}:${aspect.toFixed(3)}`;
        if (this.fittedAspect.get(s.id) === key) continue;
        this.fittedAspect.set(s.id, key);
        if (Math.abs(s.width / s.height - aspect) > 0.01) {
          if (!fitUpdate) fitUpdate = [...this.inputs.surfaces];
          const i = fitUpdate.findIndex(x => x.id === s.id);
          fitUpdate[i] = { ...s, height: Math.max(0.01, s.width / aspect) };
        }
      }
      if (fitUpdate) {
        this.inputs = { ...this.inputs, surfaces: fitUpdate };
        this.host.onSurfacesAutoFitted?.(fitUpdate);
        fitted = true;
      }
    }

    // Render-free overrides, laid over the committed state each frame so they animate at display rate
    // without a React re-render (idle ⇒ pass-through). ORDER MATTERS:
    //   ① automation — a keyframe lane owns its path outright, so it is the BASE.
    //   ② the scene/cue fade — it runs ON TOP, and for an automated path it re-reads its destination
    //      from ① (transitions.toDynamic), so a recall glides onto the curve instead of snapping to a
    //      stale value. Get this order backwards and every automated param jumps the instant a scene
    //      is recalled. See the precedence note in transitions.ts.
    let effSurfaces = this.inputs.surfaces;
    let effFixtures = this.inputs.fixtures;
    let effBrightness = livePreview.brightness;
    // Read the dirty flags BEFORE the isActive() check, not inside it: releasing the last lane empties
    // the overlay, so isActive() is already false on the frame the authored value must be re-uploaded.
    // Guarding the read on it would leave the GPU holding the last automated value for good.
    // ⚠ AN AUTO-FIT IS A GEOMETRY CHANGE. The fit above replaces this.inputs.surfaces HERE, so when App
    // commits the same array back, setInputs sees `next.surfaces === prev.surfaces` and never rebuilds the
    // LED mapping — the LEDs kept sampling the surface's PRE-FIT rectangle (an area the operator no longer
    // sees) until something else moved. Found by the native engine's takeover test (E1f-1): the engine
    // sampled the fitted surface, the app's own LEDs the stale one, 389 of 512 channels apart.
    let geomDirty = automationOverlay.geometryAnimating() || fitted;
    const paramsDirty = automationOverlay.paramsAnimating();
    automationOverlay.consumeDirty();
    // E3d: the native engine evaluates some lanes itself (nativeLink.engineLane) and takes a light's channel lanes in
    // its tick — its document gets the surfaces and fixtures WITHOUT those values (nativeLink.notInDoc), so a running
    // curve does not re-send it every frame. The app's own packing keeps the fully effective ones, below.
    let lanesView: Surface[] | null = null;
    let docFixtures: Fixture[] | null = null;
    if (automationOverlay.isActive()) {
      if (nativeLink.isEnabled()) ({ surfaces: lanesView, fixtures: docFixtures } = automationOverlay.applyExcept({ surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness }, nativeLink.notInDoc));
      const v = automationOverlay.apply({ surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness });
      effSurfaces = v.surfaces; effFixtures = v.fixtures; effBrightness = v.globalBrightness;
    }
    const fade = transitions.sample(renderClock.now());
    // A scene fade lands ON the curve (it runs after it): while one runs the engine gets the fully resolved
    // surfaces and fixtures, as before E3d.
    if (fade) lanesView = null;
    if (fade) docFixtures = null;
    if (fade) {
      const v = fade.apply({ surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness });
      effSurfaces = v.surfaces; effFixtures = v.fixtures; effBrightness = v.globalBrightness;
      if (fade.geometryAnimating) geomDirty = true;
    }
    // WHAT IS ON STAGE — this frame's look with automation and any running fade laid over it, for a GO
    // (onStage, below) to fade FROM. Kept by reference: nothing here allocates.
    this.stage = { surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness, at: renderClock.now() };
    // Geometry moves change the LED↔surface UV mapping → rebuild the GPU LED buffers this frame.
    if (geomDirty) mapper.updateMapping?.(effFixtures, effSurfaces);
    // Non-geometry fixture params (intensity/speed) otherwise reach the GPU only through the input
    // diff above — which a render-free override never touches. Without this, an automated intensity
    // would animate everywhere EXCEPT the LEDs.
    else if (paramsDirty) mapper.updateParams?.(effFixtures);

    // Composite every surface's content into the 512² canvas (z-order) — WEBGL FALLBACK ONLY.
    // There the composite IS the sampling source, so it is not optional and must never be
    // throttled — throttling it would throttle the actual LED output. On the WebGPU path nothing
    // reads it (renderSurfaces uploads each surface's own drawable; rawBytes comes from the compute
    // readback; the operator's preview is the per-surface canvases below), so it is never built.
    const perSurface = !!(mapper.perSurface && mapper.renderSurfaces);
    // D2: asked once per frame, before the first work whose only reader is the sampled result.
    const idle = ledSamplerIdle({ ...nativeLink.wireState(), watched: dmxWatched() });
    if (!perSurface && !idle) {
      const ctx = this.compositeContext();
      if (ctx) {
        const cw = ctx.canvas.width;
        const ch = ctx.canvas.height;
        ctx.imageSmoothingEnabled = true;
        ctx.clearRect(0, 0, cw, ch);
        // Sort into a reused scratch array (no per-frame spread allocation).
        const ordered = this.orderedSurfaces;
        ordered.length = 0;
        for (let i = 0; i < effSurfaces.length; i++) ordered.push(effSurfaces[i]);
        ordered.sort(byZIndex);
        for (const s of ordered) {
          const d = surfaceMedia.getDrawable(s);
          if (!d) continue;
          ctx.globalAlpha = s.content.opacity ?? 1; // per-surface opacity (z-order alpha blend)
          const x = s.x * cw, y = s.y * ch, w = s.width * cw, h = s.height * ch;
          if (s.rotation) {
            ctx.save();
            ctx.translate(x + w / 2, y + h / 2);
            ctx.rotate((s.rotation * Math.PI) / 180);
            ctx.drawImage(d, -w / 2, -h / 2, w, h);
            ctx.restore();
          } else {
            ctx.drawImage(d, x, y, w, h);
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    // Paint the operator's per-surface previews (30 Hz; cosmetic; failure here cannot affect
    // output). Painted from effSurfaces — the render-free overrides (automation lanes, scene
    // fades) move geometry and opacity without touching React, and the preview must follow them
    // exactly as the old composite did. The gate lives INLINE, never at the top of tick(): a
    // view condition that could return out of the frame loop is the bug class the engine
    // extraction exists to prevent (guarded by verify:invariants).
    if (showPreview && this.surfacePreviews.size > 0) {
      const nowMs = renderClock.now();
      if (nowMs - this.lastPreviewPaint >= PREVIEW_MS) {
        this.lastPreviewPaint = nowMs;
        this.paintSurfacePreviews(effSurfaces);
      }
    }

    if (engineRunning) {
      // Pull brightness from the live channel each frame so slider drags affect output immediately
      // without committing React state (which would re-render the whole app).
      mapper.setBrightness(effBrightness);
      // The preview canvases dim through a CSS var that livePreview owns — and a render-free override
      // never goes through livePreview. Without this the LEDs would dim while the preview stayed
      // bright, so the preview would lie about what is actually leaving the machine. Purely a preview
      // concern, so it is skipped when there is no preview (broadcast, headless, view unmounted).
      if (this.surfacePreviews.size > 0 && effBrightness !== this.lastPreviewBrightness) {
        this.lastPreviewBrightness = effBrightness;
        document.documentElement.style.setProperty('--preview-brightness', String(effBrightness));
      }
      // WebGPU samples each fixture strictly from its linked surface; the WebGL fallback samples the
      // engine's own composite — which is why that composite is no longer the visible canvas.
      if (idle) {
        this.warmth.cool();
        this.ledFrames.skipped++;
        // ⚠ THE SOURCES ARE STILL ASKED. getDrawable is not only a read: it is what steps a codec surface's decoder
        // (contentSource → surfaceFrame), which the engine's tick and document are built from. Only the atlas, the
        // upload, the compute pass, the read-back and the packing of pixels stop.
        for (const s of effSurfaces) if (effFixtures.some((f) => f.surfaceId === s.id)) surfaceMedia.getDrawable(s);
      } else if (mapper.perSurface && mapper.renderSurfaces) {
        this.ledFrames.sampled++;
        mapper.renderSurfaces((id) => {
          const s = effSurfaces.find((x) => x.id === id);
          return s ? surfaceMedia.getDrawable(s) : null;
        }, (id) => effSurfaces.find((x) => x.id === id)?.content.opacity ?? 1);
      } else if (this.composite) {
        this.ledFrames.sampled++;
        mapper.updateSource(this.composite);
      }
      if (!idle && this.warmth.wantsFence) this.fenceSampler(mapper);
      // Offer the GPU's own measurement of the sampling pass. Cheap and unconditional: the mapper
      // returns its last value (or null), and perfMonitor de-duplicates, so this costs one call per
      // frame and records only when a new measurement has actually landed. Without it the CPU work
      // time below is the only number we have, and a busy CPU and a busy GPU look identical.
      perfMonitor.noteGpuUs(mapper.gpuSample ? mapper.gpuSample() : null);

      // Not while idle, nor until a read-back made since has landed: what read() holds then is an OLD picture.
      const pixels = !idle && this.warmth.fresh;
      const rawBytes = pixels ? mapper.read() : null;

      if (rawBytes) {
        this.packAndPublish(rawBytes, effFixtures);
      } else if (!pixels) {
        // THE LIGHTS DO NOT COME FROM THE GPU, and the engine depends on their bytes in every tick (as does the 3D
        // scene and the take recorder on their resolved state): the same stack, over the light fixtures alone.
        this.packAndPublish(NO_PIXELS, effFixtures.filter((f) => isLight(f)), false);
      }
      this.reportIdle(idle);
      // E1f: the native engine (when on) gets this frame's EFFECTIVE document and a tick — AFTER packing,
      // so the tick carries the light fixtures' channels THIS frame's precedence stack resolved (E1f-2).
      nativeLink.frame(this.inputs, effSurfaces, effFixtures, effBrightness, this.lightBytes, lanesView, this.lightLive, docFixtures);
    }

    perfMonitor.endFrame();
  }

  /** After a sampling submission that followed an idle spell: when may read() be believed again? (ledGate) */
  private fenceSampler(mapper: IPixelMapper): void {
    const device = (mapper as Partial<Pick<WebGPUMapper, 'getDevice'>>).getDevice?.();
    if (!device) { this.warmth.synchronous(); return; }   // WebGL: readPixels is this frame's
    this.warmth.fence(device.queue.onSubmittedWorkDone(), () => mapper.read());
  }

  /** Main's machine log says when the sampler stood down and came back (engineHost), once the state holds. */
  private reportIdle(idle: boolean): void {
    const now = performance.now();
    if (idle !== this.idle) { this.idle = idle; this.idleSince = now; }
    if (idle !== this.reportedIdle && now - this.idleSince >= REPORT_AFTER_MS) {
      this.reportedIdle = idle;
      window.artlux?.pluginSend?.('engine:led-pipeline', idle);
    }
  }

  /**
   * E6a — A BAKE FRAME'S TICK FOR THE NATIVE ENGINE (plugins/bake, when the engine draws the surface). The frame's
   * EFFECTIVE surfaces built exactly as tick() builds them — automation laid over the committed state, then a
   * running scene fade over that — and handed to nativeLink, which returns the tick instead of sending it. Nothing
   * else of tick() runs: no sampling, no packing, nothing on the wire (a bake renders a file, not the show). The
   * offline gate stops the loop, not this: the bake calls it once per stepped frame. Null when the engine is off.
   */
  bakeTick(at: nativeLink.BakeAt = {}): string | null {
    if (!nativeLink.isEnabled()) return null;
    let effSurfaces = this.inputs.surfaces;
    let effFixtures = this.inputs.fixtures;
    let effBrightness = livePreview.brightness;
    let lanesView: Surface[] | null = null;
    let docFixtures: Fixture[] | null = null;
    if (automationOverlay.isActive()) {
      ({ surfaces: lanesView, fixtures: docFixtures } = automationOverlay.applyExcept({ surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness }, nativeLink.notInDoc));
      const v = automationOverlay.apply({ surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness });
      effSurfaces = v.surfaces; effFixtures = v.fixtures; effBrightness = v.globalBrightness;
    }
    const fade = transitions.sample(renderClock.now());
    if (fade) {
      lanesView = null;
      docFixtures = null;
      const v = fade.apply({ surfaces: effSurfaces, fixtures: effFixtures, globalBrightness: effBrightness });
      effSurfaces = v.surfaces; effFixtures = v.fixtures; effBrightness = v.globalBrightness;
    }
    return nativeLink.bakeTick(this.inputs, effSurfaces, effFixtures, effBrightness, this.lightBytes, lanesView, this.lightLive, at, docFixtures);
  }

  /**
   * The engine's own 512² composite target, created on first use. 512 because the backing buffer maps
   * 1:1 to a normalized UV square — surfaces and LEDs are in 0–1 coords, so sampling is unaffected by
   * whatever size the operator's viewport happens to be.
   */
  private compositeContext(): CanvasRenderingContext2D | null {
    if (!this.compositeCtx) {
      if (typeof document === 'undefined') return null;
      this.composite = document.createElement('canvas');
      this.composite.width = 512;
      this.composite.height = 512;
      this.compositeCtx = this.composite.getContext('2d');
    }
    return this.compositeCtx;
  }

  /**
   * Paint (and position) every lent surface-preview canvas. Cosmetic; failure here cannot affect
   * output. Iterates effSurfaces — an entry whose surface is gone is simply never painted, and the
   * ref callback deletes it when React drops the element.
   *
   * The engine writes the element's position STYLES as well as its pixels. That is deliberate, and
   * it is the same doctrine as the `--preview-brightness` documentElement write above and
   * PersistentLayer's direct style writes: automation lanes and scene fades move surface geometry
   * render-free (effSurfaces), so a React-positioned element would sit still while its content
   * plays a move the LEDs are already following. Signature-cached, so a static layout writes no
   * styles at all.
   */
  private paintSurfacePreviews(effSurfaces: Surface[]): void {
    for (const s of effSurfaces) {
      const entry = this.surfacePreviews.get(s.id);
      if (!entry) continue;
      // Position/rotation/stacking, only when the geometry actually changed.
      const sig = `${s.x},${s.y},${s.width},${s.height},${s.rotation},${s.zIndex}`;
      if (entry.geomSig !== sig) {
        entry.geomSig = sig;
        const st = entry.canvas.style;
        st.left = `${s.x * 100}%`;
        st.top = `${s.y * 100}%`;
        st.width = `${s.width * 100}%`;
        st.height = `${s.height * 100}%`;
        st.transform = s.rotation ? `rotate(${s.rotation}deg)` : '';
        st.zIndex = String(s.zIndex);
      }
      // Backing store at document scale (512 = the old composite's raster, so resolution parity),
      // capped so an operator who scales a surface to 20× the document can't allocate unbounded
      // memory. A resize clears the canvas, which the repaint below covers.
      const bw = Math.min(2048, Math.max(1, Math.round(s.width * 512)));
      const bh = Math.min(2048, Math.max(1, Math.round(s.height * 512)));
      if (entry.canvas.width !== bw) entry.canvas.width = bw;
      if (entry.canvas.height !== bh) entry.canvas.height = bh;
      if (entry.ctx?.canvas !== entry.canvas) entry.ctx = entry.canvas.getContext('2d');
      const ctx = entry.ctx;
      if (!ctx) continue;
      ctx.clearRect(0, 0, bw, bh);
      const d = surfaceMedia.getDrawable(s);
      if (!d) continue; // no content → transparent, same as the composite skipped it
      // Opacity is baked into the pixels (not CSS opacity) so stacked sibling canvases reproduce
      // the composite's z-ordered source-over blend — and so an automated opacity stays live.
      ctx.globalAlpha = s.content.opacity ?? 1;
      ctx.drawImage(d, 0, 0, bw, bh);
      ctx.globalAlpha = 1;
    }
  }

  /**
   * Universe packing + publish. Split out of tick() only for readability — it is the same straight
   * line of work, and it allocates nothing per frame beyond the destination bookkeeping.
   */
  private packAndPublish(rawBytes: Uint8Array, currentFixtures: Fixture[], sampled = true): void {
    const pool = sampled ? this.universeBuffers : this.lightOnlyBuffers;

    // Zero all pooled arrays (prevents ghosting when config changes).
    for (const k in pool) pool[k].fill(0);

    // Resolved role values for every profiled fixture this frame (pan/tilt in degrees, colour,
    // intensity) — published after the loop for the 3D scene and the beams.
    const fixtureStates = new Map<string, fixtureSignal.FixtureState>();
    // E1f-2: each light's channel values as written this frame, for the native engine (nativeLink).
    const lightBytes: Record<string, number[]> = {};
    this.lightBytes = lightBytes;
    const lightLive: Record<string, Record<string, number>> = {};
    this.lightLive = lightLive;

    // THE PRECEDENCE STACK, ENFORCED IN ONE PLACE:
    //   profile default < authored dmx < LIGHTING CLIP < POSE CUE < automation lane < live override
    //
    // Automation has already been folded into `currentFixtures` by the caller (automationOverlay lays
    // it over the StateView), so a lane's value is sitting in `f.dmx` by now. Asking the overlay
    // whether it OWNS the path is therefore the whole rule: if a lane owns it, the authored value
    // already IS the lane's and neither the cue nor the clip must speak; if not, a FIRED POSE CUE
    // wins over a clip that happens to be running, and the clip wins over what the operator parked
    // there by hand.
    //
    // The cue sits BELOW the lane, not at the top, on purpose — see services/lightingCue. Putting it
    // above would break "a lane always wins", and the top layer is livePreview: a fader drag right
    // now, which a cue fired by the scheduler at 3 a.m. is not.
    lightingCue.tick(renderClock.now());
    const cueLive = lightingCue.isActive();

    // Is THIS fixture's mode subtractive? Asked per channel per fixture by the bridge below, so it
    // is memoised for the frame; fixtureSignal.colorModel caches on the mode object underneath, so
    // even a miss is a lookup rather than a rescan of the profile.
    const cmySubtractive = this.cmySubtractive;
    cmySubtractive.clear();
    const isSubtractive = (fixtureId: string): boolean => {
      const hit = cmySubtractive.get(fixtureId);
      if (hit !== undefined) return hit;
      const fx = currentFixtures.find((x) => x.id === fixtureId);
      // isLight, not a profileId truthiness test: fixtureKind.ts owns that question, and a fixture
      // whose profile does not RESOLVE is a light we cannot describe, never a pixel.
      const p = fx && isLight(fx) ? this.inputs.fixtureProfiles.get(fx.profileId!) : undefined;
      const m = p && fx ? profilePack.modeOf(p, fx.profileMode) : undefined;
      const v = !!(p && m) && fixtureSignal.colorModel(p, m).subtractive;
      cmySubtractive.set(fixtureId, v);
      return v;
    };

    // ONE AUTHORED COLOUR, REALISED PER FIXTURE — memoised for the frame, because this override is
    // asked once per CHANNEL and all four of an RGBW head's colour channels are the same question.
    // Without the memo a rig of forty heads would run the fit 160 times a frame for one colour.
    const colorLive = colorOverlay.isActive();
    const colorRoles = this.colorRoles;
    colorRoles.clear();
    const realisedFor = (fixtureId: string): Partial<Record<ChannelRole, number>> | undefined => {
      const hit = colorRoles.get(fixtureId);
      if (hit !== undefined) return hit ?? undefined;
      const value = colorOverlay.get(fixtureId);
      const fx = value ? currentFixtures.find((x) => x.id === fixtureId) : undefined;
      const p = fx && isLight(fx) ? this.inputs.fixtureProfiles.get(fx.profileId!) : undefined;
      const m = p && fx ? profilePack.modeOf(p, fx.profileMode) : undefined;
      const out = value && p && m ? colorEngine.realiseColor(p, m, value) : null;
      colorRoles.set(fixtureId, out);
      return out ?? undefined;
    };

    const roleOverride: profilePack.RoleOverride | undefined = (lightingOverlay.isActive() || cueLive || colorLive)
      ? (fixtureId, channel) => {
          if (automationOverlay.owns(`fixtures.${fixtureId}.dmx.${channel.key}`)) return undefined;
          // THE COLOUR LANE SITS HERE — above the clip and the cue, below a per-channel automation
          // lane (the `owns` check above). A lane beats a clip, and a lane aimed at THIS CHANNEL
          // beats one aimed at the fixture's colour, because it is the more specific instruction.
          // Sparse: a fixture that cannot express the colour contributes nothing and keeps doing
          // whatever it was doing, rather than snapping to black.
          if (colorLive) {
            const fromColor = realisedFor(fixtureId)?.[channel.role];
            if (fromColor !== undefined) return fromColor;
          }
          const cued = cueLive ? lightingCue.get(fixtureId, channel.role) : undefined;
          const direct = cued ?? lightingOverlay.get(fixtureId, channel.role);
          if (direct !== undefined) return direct;
          // COLOUR CROSSES THE MIXING MODEL. A take and a pose key store colour as red/green/blue
          // (fixtureSignal.ROLES_CAPTURED has no cyan/magenta/yellow, because the resolved signal is
          // an RGB reading whatever the head does internally). A discharge head has no channel with
          // role `red`, so without this every recorded colour move landed on a CMY rig as silence —
          // the clip looked right, the heads never changed. Cyan takes out red, and so on: the same
          // dichroic assignment fixtureSignal reads them back with, so the round trip closes.
          // ⚠ ONLY ON A GENUINELY SUBTRACTIVE HEAD. This used to fire on role alone, so a mode
          // emitting BOTH primaries and CMY — an RGB+CM LED wash, where cyan really is an emitter —
          // had a clip driving the red role ALSO drive the cyan CHANNEL to its complement,
          // overwriting the value the operator authored there.
          // fixtureSignal reads those modes back as additive, so the read path and the write
          // path disagreed about the same fixture. 17 modes in the shipped library are affected.
          const complement = CMY_FROM_RGB[channel.role];
          if (!complement || !isSubtractive(fixtureId)) return undefined;
          const rgb = (cueLive ? lightingCue.get(fixtureId, complement) : undefined)
            ?? lightingOverlay.get(fixtureId, complement);
          return rgb === undefined ? undefined : 1 - rgb;
        }
      : undefined;

    // THE LIVE LAYER — a fader under a hand right now, above everything else including a running
    // clip. Skipped entirely (no closure, no lookup) whenever nothing is being dragged, which is
    // every frame of a show. See services/livePreview for why this exists at all.
    const liveOverride: profilePack.ChannelOverride | undefined = livePreview.liveChannels > 0
      ? (fx, channel) => {
          const v = livePreview.readFixtureChannel(fx.id, channel.key, fx.dmx?.[channel.key]);
          // E3f: recorded as it is read — readFixtureChannel retires a settled entry, so it is asked once, here.
          if (v !== undefined) (lightLive[fx.id] ??= {})[channel.key] = v;
          return v;
        }
      : undefined;

    // THE PACKING ITSELF lives in engine/packUniverses.ts (E1b): a pure function the native engine's Rust
    // port is held to byte for byte. What stays HERE is the light fixtures' half — the precedence stack
    // above, evaluated per channel — handed in as packLight.
    const destinations = packUniverses(rawBytes, currentFixtures, {
      controllerMap: this.controllerMap,
      defaults: { protocol: this.inputs.protocol, ip: this.inputs.targetIp, broadcast: this.inputs.broadcast },
      gammaLut: this.gammaLut,
      pool,
      packLight: (f, writeChRaw) => {
        // E1f-2: every value written for a light is RECORDED too — the native engine places exactly these
        // bytes (pack.rs light_channels), so the precedence stack below stays the one and only evaluator.
        const rec: number[] = [];
        lightBytes[f.id] = rec;
        const writeCh = (v: number) => { rec.push(v); writeChRaw(v); };
        const profile = this.inputs.fixtureProfiles.get(f.profileId!);
        const mode = profile ? profilePack.modeOf(profile, f.profileMode) : undefined;
        // An UNRESOLVED profile writes nothing at all. That matches fixtureFootprint() returning 0 for
        // the same case, so the patch and the wire still agree — a fixture we cannot describe occupies
        // no channels and disturbs no neighbour.
        if (profile && mode) {
          profilePack.packProfiled(f, profile, mode, writeCh, roleOverride, liveOverride);
          // Publish what this fixture is DOING, in roles and degrees, for the 3D scene and the beams.
          // Resolved here rather than in the scene so there is exactly one interpretation of
          // "intensity"/"pan" in the app — see fixtureSignal.
          //
          // ⚠ THE LIVE LAYER MUST REACH HERE TOO, not just the wire. This is the signal the take
          // recorder samples, so a drag that moved the rig but not this map would still record a
          // step; and it is what the 3D scene draws, so the head would not follow your hand.
          fixtureStates.set(f.id, fixtureSignal.resolveFixture(f, profile, roleOverride, liveOverride));
        }
      },
    });

    // `sampled` false (the sampler stood down, D2): only the lights were packed, which is not a frame — publishing it
    // would blank every pixel monitor and send a rig with its pixels missing.
    if (!sampled) { fixtureSignal.publish(fixtureStates); return; }
    // Broadcast canonical pixels (monitor/3D) + routing destinations (output).
    dmxSignal.publish(rawBytes, destinations);
    // …and put them on the wire. This was a dmxSignal SUBSCRIBER living in App — which made sending
    // Art-Net something a React component opted into, and re-subscribed on every settings change. It
    // is not a side effect of the document; it is the last step of the frame. sendArtNetFrame gates on
    // its own ~44 Hz throttle before building any target list, so a throttled-away frame costs nothing.
    if (this.inputs.outputEnabled) sendArtNetFrame(destinations, this.inputs.artNetPort);
    // …and the profiled fixtures' resolved roles. Always published, even when empty, so a consumer
    // sees a fixture DISAPPEAR (profile cleared, fixture deleted) rather than holding its last pose
    // forever.
    fixtureSignal.publish(fixtureStates);
  }
}


/** Anything that changes a per-LED surface-local UV or the GPU buffer layout. */
function fixtureLayoutSignature(fixtures: Fixture[]): string {
  return JSON.stringify(fixtures.map(f => ({
    id: f.id, x: f.x, y: f.y, w: f.width, h: f.height, r: f.rotation, c: f.ledCount,
    rev: f.reverse, sh: f.shape, mw: f.matrixWidth, mh: f.matrixHeight, sp: f.serpentine,
    lm: f.ledMap ? f.ledMap.length : 0, surf: f.surfaceId ?? '',
    seg: f.segments ? f.segments.map(s => `${s.start}-${s.stop}`).join(',') : '',
  })));
}

/** Surface geometry/linkage affects per-LED surface-local UVs and pass order. */
function surfaceLayoutSignature(surfaces: Surface[]): string {
  return JSON.stringify(surfaces.map(s => ({ id: s.id, x: s.x, y: s.y, w: s.width, h: s.height, r: s.rotation, z: s.zIndex })));
}

/** Cheap per-fixture effect/palette params (sliders/dropdowns) — no reallocation on the GPU. */
function fixtureParamSignature(fixtures: Fixture[]): string {
  return JSON.stringify(fixtures.map(f => ({
    s: f.source, e: f.effectId, p: f.paletteId, sp: f.speed, it: f.intensity, rw: f.rgbwMode,
    // s.off drives the segment's GPU mode (-2 off / -1 media) — must be in the param signature so
    // toggling Off re-uploads segParams via the cheap updateParams path (no full remap).
    segp: f.segments ? f.segments.map(s => `${s.off ? 1 : 0},${s.source},${s.effectId},${s.paletteId},${s.speed},${s.intensity}`).join('|') : '',
  })));
}

// Constructing the singleton starts the loop, the way services/timeline.ts does. Importing this
// module IS starting the engine — there is no "a component mounted, therefore output exists" step any
// more, which was the whole problem. The loop idles cheaply until a mapper and `engineRunning` arrive.
export const frameEngine = new FrameEngine();
