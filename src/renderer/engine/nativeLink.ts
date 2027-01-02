import type { Fixture, FixtureProfile, Surface, Controller, OutputProtocol, SurfaceContent } from '../types';
import { SourceType } from '../types';
import { docStore } from '../state/docStore';
import { WINDOWED_DISPLAY, defaultCornerPin, defaultSoftEdge, type ProjectorOutput, type Scene3D } from '../../../shared/protocol';
import { PROGRAM_LAYER_ID } from '../services/programLayer';
import { needsBlendPass, hasDistortion, distortionValues, blendValues } from '@artlux/plugin-calibration/playback';
import { hasResidualWarp } from '../projector/warp';
import * as venueLink from './venueLink';
import { badgeBitmap } from '../components/brand/badge';
import { ndiCap } from '../projector/ndiCap';
// The app's own broadcast flag (App.tsx BROADCAST): a broadcast machine sends NDI at up to 1080p.
const BROADCAST = typeof location !== 'undefined' && new URLSearchParams(location.search).get('broadcast') === '1';
import * as surfaceMedia from '../services/surfaceMedia';
import { isLight } from '../services/fixtureKind';
import * as contentSource from '../services/contentSource';
import { timeline } from '../services/timeline';
import * as automationOverlay from '../services/automationOverlay';
import * as lightingPlayback from '../services/lightingPlayback';
import * as colorPlayback from '../services/colorPlayback';
import * as lightingOverlay from '../services/lightingOverlay';
import * as colorOverlay from '../services/colorOverlay';
import * as lightingCue from '../services/lightingCue';

/**
 * E3e — THE LIGHT SHOW AS THE ENGINE EVALUATES IT (engine light.rs): the active timeline's lighting clips with
 * the takes and sequences they name, the named poses, the groups (their fixtures in the group's order), the rig's
 * fixture ids, the colour lanes and the palette — exactly what lightingPlayback and colorPlayback read.
 */
function lightingDoc(): unknown {
  const L = lightingPlayback.nativeState(), C = colorPlayback.nativeState();
  const clips = (L.data?.clips ?? []).filter((c) => c.kind === 'lighting' && c.lighting);
  const takeIds = new Set(clips.map((c) => c.lighting!.takeId).filter(Boolean));
  const seqIds = new Set(clips.map((c) => c.lighting!.sequenceId).filter(Boolean));
  const groupsOf = (gs: { id: string; fixtureIds: string[] }[]) => Object.fromEntries(gs.map((g) => [g.id, g.fixtureIds]));
  return {
    on: L.started && C.started,
    clips: clips.map((c) => ({ id: c.id, start: c.start, duration: c.duration, inPoint: c.inPoint, lighting: c.lighting })),
    takes: (L.data?.lightingTakes ?? []).filter((t) => takeIds.has(t.id)),
    sequences: (L.data?.lightingSequences ?? []).filter((s) => seqIds.has(s.id)),
    poses: L.poses, groups: groupsOf(L.groups), fixtures: L.fixtures.map((f) => f.id),
    colorLanes: C.data?.colorLanes ?? [], colorGroups: groupsOf(C.groups), colorFixtures: C.fixtures.map((f) => f.id), palette: C.palette,
  };
}
function lightingRefs(): unknown[] {
  const L = lightingPlayback.nativeState(), C = colorPlayback.nativeState();
  return [L.data, L.fixtures, L.groups, L.poses, L.started, C.data, C.fixtures, C.groups, C.palette, C.started];
}

// E1f — THE NATIVE ENGINE'S LIVE LINK, renderer half (plans/native-engine.md; main half src/main/engineHost.ts,
// engine half engine/artlux-engine/src/runtime.rs).
//
// "THE HOST EVALUATES, THE ENGINE DRAWS." The frame engine has already turned the show (scenes, the timeline,
// the state machine, automation, fades) into this frame's EFFECTIVE surfaces and fixtures. This module sends
// exactly those to the native engine — never the authored document, which would make the engine re-implement
// all of that and drift from it:
//   - the DOCUMENT, whenever any part of it changes (references, or what a surface's source resolves to —
//     a codec claiming a file, a bake going live), with a new `rev`;
//   - a TICK every frame: the show time (effects), the brightness, for each HAP surface the frame INDEX this
//     app is showing right now — so the engine draws the same frame, not one from a clock of its own — and
//     (E1f-2) each LIGHT fixture's channel values exactly as this frame's precedence stack wrote them. The
//     engine places those bytes; it never evaluates a light (profiles, lighting clips, poses, overrides).
//     Which fixtures ARE lights is services/fixtureKind's call, sent with the document.
// Per surface the SOURCE is decided by surfaceMedia.nativeSource, beside getDrawable, from the same branches.
//
// OFF unless main says the engine is on (`--native-engine`): then nothing here serialises anything. Main decides
// which sender reaches the wire; while the engine's does and nothing reads the app's own LED result, the frame
// engine stops producing it (D2, ledGate.ts) — ticks, documents and the lights' bytes go on as before.

export interface LinkInputs {
  controllers: Controller[];
  protocol: OutputProtocol;
  targetIp: string;
  broadcast: boolean;
  gamma: number;
  artNetPort: number;
  outputEnabled: boolean;
  fixtureProfiles: ReadonlyMap<string, FixtureProfile>;
}

/**
 * E3f — THE LIGHTS' PROFILES, for the engine's byte solve (lightpack.rs): each light's profile with its channels
 * and the modes its fixtures can resolve to — the ones they name and the first (modeOf's fallback), in the
 * profile's order, so a repeated mode key still resolves to the first of them.
 */
function lightProfiles(fixtures: Fixture[], profiles: ReadonlyMap<string, FixtureProfile>): Record<string, unknown> {
  const named = new Map<string, Set<string>>();
  for (const f of fixtures.filter((x) => isLight(x))) {
    const pid = `${f.profileId}`;   // a light always names one (fixtureKind); an unresolved one finds no profile below
    let s = named.get(pid);
    if (!s) named.set(pid, (s = new Set()));
    if (f.profileMode) s.add(f.profileMode);
  }
  const out: Record<string, unknown> = {};
  for (const [id, keys] of named) {
    const p = profiles.get(id);
    if (p) out[id] = { channels: p.channels, modes: p.modes.filter((m, i) => i === 0 || keys.has(m.key)) };
  }
  return out;
}

let enabled = false;
export const isEnabled = (): boolean => enabled;

// D2 (engine/ledGate): which of OUR documents the engine owns the wire for, as main last said (engineHost setOwns);
// null until it says, and again the moment ownership is lost. Over the plugin bridge's channels: the host has no
// preload method of its own for it.
let ownedRev: number | null = null;
const noteWire = (v: unknown): void => { ownedRev = typeof v === 'number' ? v : null; };
export const wireState = (): { engineOn: boolean; ownedRev: number | null; docRev: number } => ({ engineOn: enabled, ownedRev, docRev: rev });

/**
 * THE ENGINE RATE WHEN THE OPERATOR SET NONE (AppSettings.engineFps unset): 60 with the native engine, 30 without.
 *
 * With the engine on, each app tick is ONE ENGINE TICK, and the engine picks a film's frame only on a tick — so at 30
 * a 29.97 fps film showed a frame twice every ~33 s, a 25 fps one every sixth frame and a 24 fps one every fourth (a
 * constant judder), and a 60 fps film lost every other frame (found 2026-12-20 on the owner's truck scan). Measured
 * there, the editor in the 3D workbench with a 1M-splat scan and an 8K HDRI: at 60 it held 60 fps exactly as at 30
 * with a 5.7K HEVC film, and was no worse with a 5.7K HAP Q one (46 fps against 45); the engine's own tick got
 * cheaper (p99 5 ms against 8 ms). Without the engine the 30 stands: it is the app's own compositing and sampling, and
 * the measurement behind it (AppSettings.engineFps) was the app's.
 */
export const defaultEngineFps = (): number => (enabled ? 60 : 30);

/**
 * E3d — THE AUTOMATION LANES THE ENGINE EVALUATES ITSELF: a surface's opacity, and an effect's speed and
 * intensity — the leaves the engine reads straight off the surface (compose.rs, effects.rs). The others stay
 * the app's: text leaves shape a raster the app draws, fixture and global leaves reach the engine already
 * resolved (light bytes, brightness), and geometry is not automatable.
 */
export const engineLane = (path: string): boolean => /^surfaces\.[^.]+\.content\.(opacity|speed|intensity)$/.test(path);
/**
 * THE CHANNEL LANES TRAVEL IN THE TICK. A lane on a light's channel (`fixtures.<id>.dmx.<key>`) used to reach the engine
 * inside the document: the overlay makes a new fixtures array every frame, so the WHOLE document was re-sent and re-parsed
 * at the frame rate for as long as the lane ran (measured 2027-01-02: 60 revisions/s; 200 strips in the rig, 65 KB each,
 * the engine at 21 % of a core). The document now carries the fixtures WITHOUT these values (frameEngine) and each tick
 * carries the values (`ldmx`), which the engine lays over the document's (lightpack.rs lay_lanes).
 */
const LIGHT_LANE = /^fixtures\.[^.]+\.dmx\.[^.]+$/;
/** What the document is built WITHOUT: the lanes the engine samples itself, and the ones the tick carries. */
export const notInDoc = (path: string): boolean => engineLane(path) || LIGHT_LANE.test(path);
let lanePaths: string[] = [];
let lastLanes = '';

try {
  void window.artlux?.nativeEngineEnabled?.().then((v) => {
    enabled = !!v;
    // Listen first, then ask (a reloaded editor: the engine already owns, and main only speaks on a change).
    if (enabled) {
      window.artlux?.pluginOn?.('engine:wire', noteWire);
      void window.artlux?.pluginInvoke?.('engine:wire').then(noteWire, () => { /* unknown: keep sampling */ });
    }
    // A calibration map handed over BEFORE this answer came back would otherwise never reach main.
    if (enabled) for (const { map, key } of baked.values()) window.artlux?.nativeEngineBakedMap?.(key, map.w, map.h, map.uv, map.alpha ?? null);
    refreshDisplays();
  }, () => { /* an older main: off */ });
} catch { /* no bridge (a test page): off */ }

let rev = 0;
let lastRefs: unknown[] = [];
let lastSources = '';

// ── E1f-3: PROJECTOR OUTPUTS ────────────────────────────────────────────────────────────────────────
// App hands these in (they are not frame-engine inputs): the outputs, the projector master brightness
// (committed and live drags) and the cold-start hold. The engine draws an output only when it can draw
// it EXACTLY as ProjectorApp draws it (projector.rs, identical to ProjectorGL — E1e-1; calib3d.rs, identical to
// ProjectorScene), so an output with anything else on it is listed WITH THE REASON and the app keeps every output
// (all or nothing, runtime.rs). A mask, a blend map, a windowed output, an NDI send, an NVIDIA hardware warp and
// the live RENDER-FROM-PROJECTOR (the parts it draws — see calibFor) are the engine's (E6f — see projectorEntry).
// `hwOwned`: the outputs whose geometry + blend the NVIDIA SCANOUT applies (App's hwOwnsGeometry — not re-derived
// here: it needs the NVAPI answer and the displays' `internal`, and two predicates would drift).
let projOutputs: ProjectorOutput[] = [];
let projBrightness = 1;
let projBooting = false;
let projHw = new Set<string>();
let projHwKey = '';
export function setProjectors(outputs: ProjectorOutput[], brightness: number, hwOwned: string[] = []): void {
  projOutputs = outputs; projBrightness = brightness; projHw = new Set(hwOwned); projHwKey = [...projHw].sort().join(',');
  refreshDisplays();
}
// E6f: RENDER-FROM-PROJECTOR. App hands in the scene it sends the projector windows (resolveProjectedScene
// applied), the outputs it tells to draw the venue (its rendersVenue — one predicate), and the output a
// calibration session owns (its wizard drives that window's mode — authoring, the app's). A venue GLB that
// finishes loading changes the document through venueLink.venueGen, which is in its change key.
let venueScene: Scene3D | null = null;
let venueRender = new Set<string>();
let venueCalibrating: string | null = null;
let venueKey = '';
export function setVenue(scene: Scene3D | null, render: string[], calibrating: string | null): void {
  venueScene = scene; venueRender = new Set(render); venueCalibrating = calibrating;
  venueKey = `${[...venueRender].sort().join(',')}|${calibrating ?? ''}`;
}

// THE OPERATOR'S TOOLS ON AN OUTPUT — Align's handles, the alignment patterns, Identify, Mute — are drawn (and dragged) in
// the APP's projector window, and the engine knows none of them. Its window lies over the app's, so with the engine showing
// an output every one of them did nothing at all on the wall. While one is up, that output is the app's; the engine takes it
// back when the tool is put away. App says which outputs, and why in words (the log's "the app keeps …" line).
let projTools: ReadonlyMap<string, string> = new Map();
let projToolsKey = '';
export function setProjectorTools(tools: ReadonlyMap<string, string>): void {
  projTools = tools;
  projToolsKey = [...tools].map(([id, why]) => `${id}=${why}`).sort().join('|');
}

// VP3-2 — THE VIRTUAL WORLD a Virtual camera (VP_CAMERA) surface shows (venueLink.vpWorldDoc). App hands in its scene3D
// on every change; only the WORLD models are kept, and kept BY IDENTITY while none of them changed — so moving a venue
// model, or the tracker moving the camera (it never touches the document), does not re-send the engine's document.
// A world GLB that finishes loading re-sends it through venueLink.venueGen, already in the change key.
let vpWorld: Scene3D | null = null;
/** VP-K K3: the project's file (App hands it in on change) — where a Key's learned screen is kept, beside it. */
let projectPathNow: string | null = null;
export function setProjectPath(p: string | null): void { projectPathNow = p; }
/** VP-K K3: the whole scene, for a Key's green-screen meshes (any model, not only the world's). */
let vpScene: Scene3D | null = null;
/** The engine's own 3D window is open (Simulator3D): its timeline-layer screens need their hidden surfaces composited. */
let engineViewOpen = false;
export function setEngineViewOpen(open: boolean): void { engineViewOpen = open; }
export function setVpWorld(scene: Scene3D | null): void {
  vpScene = scene;
  // VP3-4: the scene's look (all but its models), kept by identity while no top-level setting changed.
  if (!scene) vpLook = null;
  else if (!vpLook || Object.keys({ ...scene, ...vpLook }).some((k) => k !== 'models' && (scene as never)[k] !== (vpLook as never)[k])) vpLook = scene;
  // UX6: hidden world models too (a world preset's parked ones) — the Simple-look document loads them without drawing
  // them; the Full look's world3d narrows to the visible ones itself (venueLink.vpWorld3d → worldModels).
  const next = scene ? venueLink.worldModelsAll(scene) : [];
  const prev = vpWorld?.models ?? [];
  if (next.length === prev.length && next.every((m, i) => m === prev[i])) return;
  vpWorld = next.length ? { ...(scene as Scene3D), models: next } : null;
}
/** VP3-2: the world models the last document left out of the Virtual camera render, and why (the VP inspector shows them). */
let vpSkipped: { id: string; name: string; why: string }[] = [];
const vpSkipLogged = new Set<string>();
export function vpWorldSkipped(): readonly { id: string; name: string; why: string }[] { return vpSkipped; }
// VP3-4 — the FULL look's world (`content.world3d`): the 3D view's own scene3d message narrowed to the world models,
// built FROM THE DOCUMENT by venueLink.vpWorld3d (no canvas, no component: a headless show has it too). setVpWorld keeps
// the scene's LOOK (everything but its models) by identity while no top-level setting changed, so the key below moves
// only with the world models (vpWorld), the look, the fixtures and profiles, the vp slice (projections from a tracked
// camera) and a file / scan cache / HDRI atlas landing (venueGen) — never with the tracker, which touches none of them.
let vpLook: Scene3D | null = null;
let vp3dKey: unknown[] = [];
let vp3d: unknown = null;
/** The world3d object for this document, rebuilt only when its key moved. */
function vpWorld3dFor(fixtures: Fixture[], profiles: ReadonlyMap<string, FixtureProfile>): unknown {
  const key = [vpWorld, vpLook, fixtures, profiles, venueLink.venueGen(), docStore.getSlice('vp')];
  if (key.length === vp3dKey.length && key.every((k, i) => k === vp3dKey[i])) return vp3d;
  vp3dKey = key;
  const r = venueLink.vpWorld3d({ ...(vpLook ?? {}), models: vpWorld?.models ?? [] } as Scene3D, fixtures, profiles);
  vp3d = JSON.parse(r.json);
  console.info(`[vp] world3d: ${(vp3d as { models: unknown[] }).models.length} world model(s)${r.pending.length ? `, ${r.pending.length} still loading` : ''}`);
  return vp3d;
}
/** VP-K K3: each Key that learns its screen gets the screen models' meshes (`key.screens`, venueLink.screensDoc) and
 *  the file its learned screen is kept in (`key.learnFile`: `<project>/assets/vp-screens/<surface id>.vpscreen` —
 *  it travels with the project; none for a project never saved, then it is learned for this run only). */
function withKeyScreens(surfaces: Surface[], projectPath: string | null): Surface[] {
  if (!surfaces.some((s) => s.content.type === 'VP_KEY' && s.content.key?.camera && s.content.key?.screenIds?.length)) return surfaces;
  // The project FILE's folder — on Windows a backslash path ('E:\shows\a.artlux'), so both separators end the folder.
  const dir = projectPath ? projectPath.replace(/[\\/][^\\/]*$/, '') : null;
  return surfaces.map((s) => {
    const k = s.content.key;
    if (s.content.type !== 'VP_KEY' || !k?.camera || !k.screenIds?.length) return s;
    const sd = venueLink.screensDoc(vpScene ?? ({ models: [] } as unknown as Scene3D), k.screenIds);
    const learnFile = dir ? `${dir}/assets/vp-screens/${s.id.replace(/[^A-Za-z0-9_-]/g, '_')}.vpscreen` : '';
    return { ...s, content: { ...s.content, key: { ...k, screens: sd.world, learnFile } } } as unknown as Surface;
  });
}

/** The document's surfaces with each VP_CAMERA surface's `world` filled in (the engine's contract: content.world), and
 *  for a Full-look one `world3d` too (VP3-4) — `world` stays, so the engine can fall back to Simple. */
function withVpWorld(surfaces: Surface[], fixtures: Fixture[], profiles: ReadonlyMap<string, FixtureProfile>): Surface[] {
  if (!surfaces.some((s) => s.content.type === 'VP_CAMERA')) { vpSkipped = []; return surfaces; }
  const wd = venueLink.vpWorldDoc(vpWorld ?? ({ models: [] } as unknown as Scene3D));
  shipVenueMaps();   // a world mesh's non-PNG map is the app's decode, as on the venue (before the document naming it)
  vpSkipped = wd.skipped;
  for (const k of wd.skipped) {
    const key = `${k.id}|${k.why}`;
    if (vpSkipLogged.has(key)) continue;
    vpSkipLogged.add(key);
    console.warn(`[vp] the virtual world leaves out '${k.name}': ${k.why}`);
  }
  // The render's pixel size is the tracked camera's (`sensor.resolution`, default 1920×1080): VP3-1 projects this
  // surface through the same frustum, so the picture must have the camera's aspect. The engine cannot know it otherwise.
  const cams = docStore.getSlice('vp')?.cameras ?? [];
  return surfaces.map((s) => {
    if (s.content.type !== 'VP_CAMERA') return s;
    const res = cams.find((c) => c.id === s.content.vpCameraId)?.sensor?.resolution;
    const w = res && res[0] > 0 ? Math.round(res[0]) : 1920, h = res && res[1] > 0 ? Math.round(res[1]) : 1080;
    const full = s.content.look === 'full' ? { world3d: vpWorld3dFor(fixtures, profiles) } : {};
    return { ...s, content: { ...s.content, type: 'VP_CAMERA', vpCameraId: s.content.vpCameraId ?? '', world: wd.world, w, h, ...full } } as unknown as Surface;
  });
}

// ── E2: RASTER SOURCES (text first) ─────────────────────────────────────────────────────────────────
// A picture this app draws and the engine shows (plans/native-engine.md §2: "the app rasterises, the engine
// receives an image on change"). Shipped when its BITMAP changes — by identity, not the plugin's generation
// number, which restarts at 1 when a surface is released and drawn again — and BEFORE the document naming the
// source (one IPC channel order: main forwards the raster first). A surface on an enabled projector output
// gets a second raster at that display's CSS size (`<id>@proj`), as the app's projector window draws it.
let displayCss: Record<string, [number, number]> = {};
function refreshDisplays(): void {
  if (!enabled) return;
  void window.artlux?.nativeEngineDisplays?.().then((d) => { displayCss = d ?? {}; }, () => { /* keep the last */ });
}
const rasterSent = new Map<string, ImageBitmap>();
let rasterSeq = 0;
function shipRaster(key: string, r: { bitmap: ImageBitmap; gen: number } | null): void {
  if (!r || rasterSent.get(key) === r.bitmap) return;
  const { width: w, height: h } = r.bitmap;
  if (!w || !h || typeof OffscreenCanvas === 'undefined') return;
  const g = new OffscreenCanvas(w, h).getContext('2d');
  if (!g) return;
  g.drawImage(r.bitmap, 0, 0);
  const px = g.getImageData(0, 0, w, h).data;   // straight alpha, row 0 at the top
  rasterSent.set(key, r.bitmap);
  window.artlux?.nativeEngineRaster?.(key, ++rasterSeq, w, h, new Uint8Array(px.buffer, px.byteOffset, px.byteLength));
}
/** E6i step 4: the venue maps the engine takes from the app (venueLink.venueMapImages) — once each (rasterSent). */
function shipVenueMaps(): void {
  for (const [key, img] of venueLink.venueMapImages()) shipRaster(key, { bitmap: img as ImageBitmap, gen: 1 });
}
function shipRasters(surfaces: Surface[], sources: Record<string, contentSource.NativeSource>): void {
  for (const s of surfaces) {
    if (sources[s.id]?.kind !== 'raster') { rasterSent.delete(s.id); rasterSent.delete(`${s.id}@proj`); continue; }
    shipRaster(s.id, contentSource.nativeRaster(s.id, s.content));
    let best: [number, number] | null = null;
    for (const o of projOutputs) {
      const c = o.enabled && o.surfaceId === s.id && o.displayId != null ? displayCss[String(o.displayId)] : undefined;
      if (c && (!best || c[0] * c[1] > best[0] * best[1])) best = c;
    }
    if (best) shipRaster(`${s.id}@proj`, contentSource.nativeRaster(s.id, s.content, best[0] * best[1]));
  }
}
/**
 * E6i — A SURFACE THE ENGINE CANNOT DRAW ITSELF IS DRAWN BY THE APP AND SHOWN BY THE ENGINE. Every per-surface
 * refusal (a video no codec plugin plays, an HDR / 10-bit / full-range MP4, an MJPEG camera, tracking over a timeline
 * layer or showing its grid / labels / skeleton, two Spout senders…) used to leave the WHOLE wire and every projector
 * with the app — all or nothing. Instead the surface becomes a `raster` source, and the app ships the very picture it
 * would have drawn — surfaceMedia.getDrawable, what its own output samples — exactly as a text surface's raster goes
 * (E2): when its generation changes, or at most ~30 times a second for a source with none (a video, a live overlay),
 * one in flight. The engine then shows it as any picture, so the rest of the show stays the engine's. Not for a bake
 * frame: that must be the picture at the frame's exact time, and a shipped raster lags; a bake keeps its own rule
 * (sourceKind reports the refusal).
 */
const fallbackGen = new Map<string, number>();
const fallbackAt = new Map<string, number>();
const fallbackBusy = new Set<string>();
const FALLBACK_MIN_MS = 33;
function shipFallbacks(surfaces: Surface[], fallback: Set<string>): void {
  for (const id of [...fallbackGen.keys()]) if (!fallback.has(id)) { fallbackGen.delete(id); fallbackAt.delete(id); }
  for (const s of surfaces) {
    if (!fallback.has(s.id) || fallbackBusy.has(s.id)) continue;
    const gen = surfaceMedia.getDrawableGeneration(s);
    const now = performance.now();
    if (gen !== undefined ? fallbackGen.get(s.id) === gen : now - (fallbackAt.get(s.id) ?? -1e9) < FALLBACK_MIN_MS) continue;
    const d = surfaceMedia.getDrawable(s);
    if (!d) continue;
    fallbackBusy.add(s.id);
    fallbackAt.set(s.id, now);
    createImageBitmap(d as ImageBitmapSource)
      .then((bitmap) => {
        fallbackBusy.delete(s.id);
        if (gen !== undefined) fallbackGen.set(s.id, gen);
        shipRaster(s.id, { bitmap, gen: gen ?? 0 });
        bitmap.close();
      })
      .catch(() => { fallbackBusy.delete(s.id); });
  }
}

export function setProjectorBrightness(brightness: number): void { projBrightness = brightness; }

// E6j — DECODER PRE-ROLL (engine preroll.rs). The films of the scenes the show is about to enter, and — for a timed edge
// — the MP4 surface clock the cut is predicted at, carried in the document. The engine opens and positions them off its
// render thread before the cut (a 4K film entering mid-file cost the render thread 115–307 ms at the cut, every output
// and the whole wire frozen with it). A cut that comes later than predicted still finds them in place (the engine keeps
// them at the live clock); an untimed edge (an operator, a sensor) gets the decoder opened only.
const MP4_CODEC = 'mp4-webcodecs';
let preroll: { path: string; at: number | null }[] = [];
let prerollKey = '';
export function setPreroll(films: { path: string; inSec: number | null }[]): void {
  const now = contentSource.codecClocksUs()[MP4_CODEC];
  const seen = new Set<string>();
  preroll = films.filter((f) => contentSource.codecIdFor(f.path) === MP4_CODEC && !seen.has(f.path) && !!seen.add(f.path))
    .map((f) => ({ path: f.path, at: now !== undefined && f.inSec !== null ? Math.round(now + f.inSec * 1e6) : null }));
  prerollKey = JSON.stringify(preroll);
}
export function setBooting(booting: boolean): void { projBooting = booting; }

// Item 3: each output's imported CALIBRATION MAP (an .mpcdi region, as the calibration plugin hands it to
// the window — App.sendToProjector records it here). Sent to main ONCE per map (it writes the file the
// engine reads; ~10 MB is not a per-document payload); the document then names it by key.
type BakedMap = { w: number; h: number; uv: Float32Array; alpha?: { w: number; h: number; data: Uint8Array } };
const baked = new Map<string, { map: BakedMap; key: string }>();
let bakedSeq = 0;
export function setProjectorBaked(surfaceId: string, map: BakedMap | null): void {
  if (!map) { baked.delete(surfaceId); bakedSeq++; return; }
  const key = `${surfaceId}-${++bakedSeq}`;
  baked.set(surfaceId, { map, key });
  if (enabled) window.artlux?.nativeEngineBakedMap?.(key, map.w, map.h, map.uv, map.alpha ?? null);
}

/** The output's settings as the app's window gets them (App pushProjectorState): FLAT when the NVIDIA scanout owns it. */
function effectiveOutput(o: ProjectorOutput) {
  return projHw.has(o.surfaceId)
    ? { cornerPin: defaultCornerPin(), warp: null, softEdge: defaultSoftEdge(), gamma: o.gamma, colorGain: [1, 1, 1] as [number, number, number], blackLift: [0, 0, 0] as [number, number, number], blend: null, scanout: true }
    : { cornerPin: o.cornerPin, warp: o.warp ?? null, softEdge: o.softEdge, gamma: o.gamma, colorGain: o.colorGain, blackLift: o.blackLift, blend: o.blend ?? null };
}

/**
 * E6f: a calibrated output in RENDER mode — the venue as the engine draws it (venueLink.calibDoc), or why not.
 * The scene's own reasons are venueLink's; these are the OUTPUT's, each a pass ProjectorScene / ProjectorApp
 * applies that calib3d.rs does not: an NDI send WITHOUT a residual warp (the app's window then returns before its
 * capture and sends nothing). Null: not in render mode.
 *
 * A RESIDUAL WARP is the engine's (E6f step 3): ProjectorApp's path B — the scene's canvas becomes the warp stage's
 * source — decided by ProjectorApp's own test (hasResidualWarp) and handed over as `warped`. Its NDI send is then
 * the app's too (path B captures after warping), and the engine's.
 *
 * The POST PASS is the engine's (E6f step 2): ProjectorScene's EffectComposer — the lens distortion, then the blend
 * (soft edge, colour gain, black lift, the solved rig blend). It runs exactly when ProjectorScene mounts it
 * (hasDistortion || needsBlendPass, ProjectorScene's own tests), with the values its effects are built from
 * (renderLook's distortionValues / blendValues — one definition), and the blend look is the one the window's
 * `config` carries (effectiveOutput: flat under an NVIDIA hardware warp, as App pushes it).
 */
function calibFor(o: ProjectorOutput, sources: Record<string, contentSource.NativeSource>): { doc: unknown } | { why: string } | null {
  if (!venueRender.has(o.surfaceId) || baked.has(o.surfaceId) || !venueScene || !o.calibration) return null;
  const eff = effectiveOutput(o);
  const warped = hasResidualWarp(eff.cornerPin, eff.warp);
  if (o.ndiSend && !warped) return { why: 'calibrated and sent as NDI (the app sends nothing there without a residual warp)' };
  const r = venueLink.calibDoc(o.calibration, venueScene);
  if ('why' in r) return r;
  shipVenueMaps();
  const look = { softEdge: eff.softEdge, colorGain: eff.colorGain, blackLift: eff.blackLift, blend: eff.blend };
  const distorted = hasDistortion(o.calibration), blended = needsBlendPass(look);
  const bv = blended ? blendValues(look) : null;
  const post = distorted || blended ? {
    dist: distorted ? distortionValues(o.calibration) : null,
    blend: bv ? { ...bv, map: bv.map ? { w: bv.map.w, h: bv.map.h, alpha: Array.from(bv.map.alpha), black: Array.from(bv.map.black) } : null } : null,
  } : null;
  for (const sid of r.surfaces) {
    const x = sources[sid];
    if (!x) return { why: `the venue shows surface ${sid}, which is gone` };
    if (x.kind === 'unsupported') return { why: `the venue shows '${sid}': ${'why' in x ? x.why : 'a source the engine does not draw'}` };
  }
  return { doc: { ...(r.doc as object), post, warped } };
}

function projectorEntry(o: ProjectorOutput, surfaces: Surface[], sources: Record<string, contentSource.NativeSource>) {
  const s = surfaces.find((x) => x.id === o.surfaceId);
  const calib = calibFor(o, sources);
  // In render mode the window shows the VENUE, not its own surface — whose source then does not decide.
  const inRender = !!calib && 'doc' in calib;
  const src = sources[o.surfaceId];
  const why =
    !s ? 'its surface is gone'
    : o.displayId === null ? 'no display chosen'
    // E6f: a WINDOWED output (WINDOWED_DISPLAY) is the engine's too — main gives it the app window's rect, the engine
    // opens an ordinary window there and the app's is hidden while it shows (main/projector.ts, outputs.rs).
    // E6f: a calibration SESSION drives its output's window itself (patterns, crosshair, the verify looks) — authoring.
    : o.surfaceId === venueCalibrating ? 'a calibration session is open on it'
    : projTools.has(o.surfaceId) ? projTools.get(o.surfaceId)!
    // A calibration MAP is played (item 3) — it supersedes the venue render inside the window too. Calibration
    // WITHOUT a map, in render mode, is the live RENDER-FROM-PROJECTOR (calibFor below); a calibration NOT in
    // render mode (no pose, opted out, no visible venue) is the plain warp in the app's window too.
    : calib && 'why' in calib ? calib.why
    // E6f: an NVIDIA HARDWARE WARP is the engine's too. NVAPI warps + blends the DISPLAY at scanout — whatever window is
    // on it, the engine's topmost one included — and the app's window then draws the output FLAT (App
    // pushProjectorState: identity corner-pin, no warp, no soft edge, unit gain, no lift; gamma stays), so the
    // engine is handed the same flat output below. `hwWarp` on an output NVAPI does NOT own (a non-pro GPU, the
    // built-in panel, a window) is ignored by the app, which draws the GLSL warp — and so is it here.
    // E6f: NOT refused — a projection MASK (`projMask`) and a BLEND MAP (`blend`). The app's projector window applies
    // neither: the mask is the NVIDIA scanout path's (nvwarpApply), the blend map render-from-projector's
    // (ProjectorScene) — both refused above. Without them the app draws the plain warp, which the engine draws the
    // same (test:native-projectors, with both set). verify:invariants fails this if the app ever applies them.
    // E6f: an NDI SEND is the engine's too — it captures its own window as the app's does and sends under the SAME
    // name (`ndi` below); the app's sender stands down while it does (plugins/ndi). An engine without NDI refuses.
    : inRender ? undefined
    : !src || src.kind === 'unsupported' ? (src && 'why' in src ? src.why : 'a source the engine does not draw')
    : undefined;
  // E6f: a WINDOWED output carries the app's badge (components/brand/badge.ts) — the SAME bitmap the app's window
  // draws, shipped as a raster `badge:<surface>` and composited by the engine where the app draws it.
  const windowed = o.displayId === WINDOWED_DISPLAY;
  if (windowed) {
    const key = `badge:${o.surfaceId}`;
    void badgeBitmap(o.name || s?.name || '', window.devicePixelRatio || 1).then((b) => shipRaster(key, b && { bitmap: b, gen: 0 }));
  }
  return {
    id: o.surfaceId, surfaceId: o.surfaceId, name: o.name ?? s?.name ?? o.surfaceId, displayId: o.displayId,
    ...(windowed ? { badge: `badge:${o.surfaceId}` } : {}),
    // The app's sender name and capture cap (App's NDI reconcile, ProjectorApp captureNdi — ndiFullRes = broadcast).
    ...(o.ndiSend && s ? { ndi: { name: `ArtLux — ${s.name}`, maxW: ndiCap(BROADCAST)[0], maxH: ndiCap(BROADCAST)[1] } } : {}),
    output: (({ blend: _b, ...x }) => x)(effectiveOutput(o)),
    ...(inRender ? { calib: (calib as { doc: unknown }).doc } : {}),
    ...(baked.has(o.surfaceId) ? { baked: { key: baked.get(o.surfaceId)!.key } } : {}),
    ...(why ? { why } : {}),
  };
}

/**
 * E6f: the hidden surfaces of the timeline layers a calibrated output's venue shows (venueLink.venueLayerSurface) —
 * a LAYER surface per track, a PROGRAM surface for the program sentinel — appended to the frame's surfaces, so the
 * engine composites them (and the tick carries their tracks' alpha and time) as it does any timeline surface. The
 * same array is returned while neither the frame's surfaces nor the layer set changed: the document is re-sent on
 * a change of identity, and a fresh array per frame would re-send it every frame.
 */
let venueLayerMemo: { base: Surface[]; key: string; out: Surface[] } | null = null;
function withVenueLayers(base: Surface[]): Surface[] {
  const ids = [...new Set([
    ...(venueRender.size && venueScene ? venueLink.venueLayers(venueScene) : []),
    // VP3-2: a timeline layer the virtual world shows is composited the same way, for a Virtual camera surface.
    ...(vpWorld && base.some((s) => s.content.type === 'VP_CAMERA') ? venueLink.venueLayers(vpWorld) : []),
    // And every layer a screen of the scene shows while the ENGINE 3D WINDOW is open (engineView.buildScene names them).
    ...(engineViewOpen && vpScene ? venueLink.venueLayers(vpScene) : []),
  ])].sort();
  if (!ids.length) return base;
  const key = ids.join('\n');
  if (venueLayerMemo && venueLayerMemo.base === base && venueLayerMemo.key === key) return venueLayerMemo.out;
  const extra: Surface[] = ids.map((id) => ({
    id: venueLink.venueLayerSurface(id), name: `venue layer ${id}`, x: 0, y: 0, width: 0, height: 0, rotation: 0, zIndex: -1,
    content: id === PROGRAM_LAYER_ID ? { type: SourceType.PROGRAM, opacity: 1 } : { type: SourceType.LAYER, layerId: id, opacity: 1 },
  } as Surface));
  venueLayerMemo = { base, key, out: [...base, ...extra] };
  return venueLayerMemo.out;
}

/** One frame. Cheap when nothing changed: a reference compare, one small string, one IPC send. */
export function frame(inputs: LinkInputs, surfaces: Surface[], fixtures: Fixture[], brightness: number, lightBytes: Record<string, number[]> = {}, lanesView: Surface[] | null = null, lightLive: Record<string, Record<string, number>> = {}, docFixtures: Fixture[] | null = null): void {
  const tick = link(inputs, surfaces, fixtures, brightness, lightBytes, lanesView, lightLive, {}, docFixtures);
  if (tick) window.artlux?.nativeEngineTick?.(tick);
}

/**
 * E6a — THE TICK OF A BAKE FRAME. The same document (sent when it changed, as for a live frame) and the same tick,
 * RETURNED rather than sent: plugins/bake hands it to the engine as a `bakeFrame` request, which is answered once
 * the frame is drawn and encoded (a live tick is coalesced; a bake frame must never be). frameEngine.bakeTick
 * builds the frame's effective surfaces exactly as its own tick does. Null when the engine is off.
 */
export function bakeTick(inputs: LinkInputs, surfaces: Surface[], fixtures: Fixture[], brightness: number, lightBytes: Record<string, number[]> = {}, lanesView: Surface[] | null = null, lightLive: Record<string, Record<string, number>> = {}, at: BakeAt = {}, docFixtures: Fixture[] | null = null): string | null {
  return link(inputs, surfaces, fixtures, brightness, lightBytes, lanesView, lightLive, at, docFixtures);
}

/** E6a: the bake frame's EXACT time on the clock it steps (`t` the show's, `ph` the playhead's). The timeline's own
 *  reading of a stepped clock is a float sum a hair off it (0.23999… for 0.24), and an effect that steps on a frame
 *  boundary then draws the previous step — measured, one frame in a hundred. The app's render uses the exact time. */
export interface BakeAt { t?: number; ph?: number }

/** E6a: what the engine was last told a surface's content is (`kind`, and `why` when it cannot draw it). */
let lastKinds: Record<string, { kind: string; why?: string }> = {};
export function sourceKind(surfaceId: string): { kind: string; why?: string } | undefined { return lastKinds[surfaceId]; }

function link(inputs: LinkInputs, surfaces: Surface[], fixtures: Fixture[], brightness: number, lightBytes: Record<string, number[]>, lanesView: Surface[] | null, lightLive: Record<string, Record<string, number>>, at: BakeAt = {}, docFixtures: Fixture[] | null = null): string | null {
  if (!enabled) return null;
  // E3d: `lanesView` — the surfaces WITHOUT the values of the lanes the engine evaluates (frameEngine; null
  // while a scene fade runs over them, or nothing is automated). The document carries the authored values and
  // the lanes; the engine samples them per tick, so a curve no longer re-sends the document every frame.
  if (lanesView) surfaces = lanesView;
  // The same for a light's channel lanes: `docFixtures` are the fixtures without their values (null while a scene fade
  // runs over them, or nothing is automated — then the document carries the effective ones and the tick no `ldmx`).
  if (docFixtures) fixtures = docFixtures;
  surfaces = withVenueLayers(surfaces);
  const lanesKey = lanesView ? `on ${timeline.nativeLanes(engineLane).gen}` : 'off';
  const sources: Record<string, contentSource.NativeSource> = {};
  for (const s of surfaces) sources[s.id] = surfaceMedia.nativeSource(s);
  // ⚠ THE APP HAS ONE SPOUT RECEIVER for every Spout surface, and the most recently attached sender wins
  // (plugins/spout spoutContentSource): two surfaces naming DIFFERENT senders both show the same one today.
  // The engine would show each its own — a different picture — so that case stays the app's.
  const spoutSenders = new Set(Object.values(sources).flatMap((x) => (x.kind === 'spout' ? [x.name] : [])));
  if (spoutSenders.size > 1) {
    for (const id in sources) if (sources[id].kind === 'spout') sources[id] = { kind: 'unsupported', why: 'two Spout senders at once (the app shows one of them on every Spout surface)' };
  }
  // The same for NDI: one receiver in the app, the latest source wins on every NDI surface (plugins/ndi).
  const ndiSources = new Set(Object.values(sources).flatMap((x) => (x.kind === 'ndi' ? [x.name] : [])));
  if (ndiSources.size > 1) {
    for (const id in sources) if (sources[id].kind === 'ndi') sources[id] = { kind: 'unsupported', why: 'two NDI sources at once (the app shows one of them on every NDI surface)' };
  }
  // E3a: a composite's tracks become hidden sources `layer:<id>` beside the surfaces (an effect clip carries
  // its content: it is no surface's). Their clip content is kept for the rasters and the per-frame ticks.
  const layerContent = new Map<string, SurfaceContent>();
  for (const s of surfaces) {
    const c = sources[s.id];
    if (c.kind !== 'comp') continue;
    for (const [key, { src, content }] of Object.entries(c.sources)) {
      sources[key] = src.kind === 'effect' ? ({ ...src, content } as contentSource.NativeSource) : src;
      layerContent.set(key, content as SurfaceContent);
    }
    sources[s.id] = { ...c, sources: {} };
  }
  lastKinds = Object.fromEntries(surfaces.map((s) => { const x = sources[s.id] as { kind: string; why?: string }; return [s.id, { kind: x.kind, ...(x.why ? { why: x.why } : {}) }]; }));
  // E6i: what the engine refuses, the app draws and the engine shows (shipFallbacks) — live frames only (see there).
  const fallback = new Set<string>();
  if (at.t === undefined && at.ph === undefined) {
    for (const s of surfaces) if (sources[s.id].kind === 'unsupported') { fallback.add(s.id); sources[s.id] = { kind: 'raster' }; }
  }
  shipRasters(surfaces, sources);   // E2: before the document that names them
  shipFallbacks(surfaces, fallback);
  for (const [key, content] of layerContent) if (sources[key]?.kind === 'raster') shipRaster(key, contentSource.nativeRaster(key, content));
  const sourcesKey = JSON.stringify(sources);
  const refs = [prerollKey, surfaces, fixtures, inputs.fixtureProfiles, inputs.controllers, inputs.protocol, inputs.targetIp, inputs.broadcast, inputs.gamma, inputs.artNetPort, inputs.outputEnabled, projOutputs, projHwKey, venueScene, venueKey, venueLink.venueGen(), bakedSeq, projToolsKey, vpWorld, vpLook, docStore.getSlice('vp'), ...lightingRefs()];
  if (sourcesKey !== lastSources || lanesKey !== lastLanes || refs.length !== lastRefs.length || refs.some((r, i) => r !== lastRefs[i])) {
    lastRefs = refs; lastSources = sourcesKey; lastLanes = lanesKey; rev++;
    const ln = lanesView ? timeline.nativeLanes(engineLane) : { gen: 0, lanes: [] };
    lanePaths = ln.lanes.map((l) => l.path);
    const doc = {
      rev, fixtures, surfaces: withKeyScreens(withVpWorld(surfaces, fixtures, inputs.fixtureProfiles), projectPathNow), controllers: inputs.controllers,
      defaults: { protocol: inputs.protocol, ip: inputs.targetIp, broadcast: inputs.broadcast },
      gamma: inputs.gamma, port: inputs.artNetPort, outputEnabled: inputs.outputEnabled, sources, lanes: ln, lighting: lightingDoc(), preroll,
      lights: fixtures.filter((f) => isLight(f)).map((f) => f.id),
      profiles: lightProfiles(fixtures, inputs.fixtureProfiles),
      // E1f-3: main adds each output's display as PHYSICAL bounds (engineHost.ts) — it owns the screen.
      projectors: projOutputs.filter((o) => o.enabled).map((o) => projectorEntry(o, surfaces, sources)),
    };
    window.artlux?.nativeEngineDoc?.(JSON.stringify(doc), rev);
  }
  const hap: Record<string, number> = {};
  // H4K: each HAP surface's playback CLOCK (µs, unrounded — the engine applies the app's round(clock × fps) to it):
  // the engine reads the file itself and follows this, not the frame the app managed to decode (measured: 4K HAP Q
  // held to 9–12 new pictures a second by the app's decode). The index stays for a codec without a clock.
  const hapc: Record<string, number> = {};
  for (const s of surfaces) {
    if (sources[s.id].kind !== 'hap') continue;
    const g = contentSource.getDrawableGeneration(s.id, s.content);
    if (g !== undefined) hap[s.id] = g;
    const c = contentSource.getSurfaceClockUs(s.id, s.content);
    if (c !== undefined) hapc[s.id] = c;
  }
  // Item 2c-4: each MP4 surface's frame ON SCREEN — the VideoFrame.timestamp the app is drawing (the codec's
  // generation: absolute, a looping surface adds the file's duration per loop; the engine folds it back).
  const mp4: Record<string, number> = {};
  for (const s of surfaces) {
    if (sources[s.id].kind !== 'mp4') continue;
    const g = surfaceMedia.nativeGeneration(s);   // E6f: a live bake's frame, when one plays here
    if (g !== undefined) mp4[s.id] = g;
  }
  // Item 2b: each NDI surface's canvas size in the APP — the engine scales its frame to exactly that.
  const ndi: Record<string, [number, number]> = {};
  for (const s of surfaces) {
    if (sources[s.id].kind !== 'ndi') continue;
    // The size WITHOUT painting (SDK getSize): getDrawable drew the whole frame into the app's canvas every tick only
    // for these two numbers — at full HD that kept the app's NDI copy running at the full rate under the engine.
    const z = contentSource.getSize(s.id, s.content);
    if (z) { ndi[s.id] = z; continue; }
    const c = surfaceMedia.getDrawable(s) as { width?: number; height?: number } | null;
    if (c && c.width && c.height) ndi[s.id] = [c.width, c.height];
  }
  // Item 2d step 5: each TWIN camera surface's picture fingerprint (two cameras of one model: the engine needs
  // the picture to know which is this one — cam.rs resolve). Sent only while there is one; tiny (144 numbers).
  const camfp: Record<string, number[]> = {};
  for (const s of surfaces) {
    const src = sources[s.id];
    if (src.kind !== 'camera' || !src.twins) continue;
    const fp = contentSource.cameraFingerprintFor(s.content);
    if (fp) camfp[s.id] = fp;
  }
  // E2: each SHADER surface's uniforms this frame (the plugin's nativeTick — the same taps the app's own draw
  // reads), at the show time the app draws it at.
  const shader: Record<string, unknown> = {};
  const showT = at.t ?? timeline.getShowTime();   // E6a: a bake frame's exact show time
  for (const s of surfaces) {
    if (sources[s.id].kind !== 'shader') continue;
    const u = contentSource.nativeTick(s.id, s.content, showT);
    if (u) shader[s.id] = u;
  }
  // E3a: each composite's per-frame values — every track's clip alpha, and its clip-local time (the time a
  // track's shader / effect is drawn at); a track's shader uniforms are its clip's, at that time.
  const comp: Record<string, Record<string, number>> = {};
  const times: Record<string, number> = {};
  for (const s of surfaces) {
    const c = sources[s.id];
    if (c.kind !== 'comp') continue;
    const program = s.content.type === 'PROGRAM';
    const ids = program ? null : surfaceMedia.stackIdsOf(s);
    const a: Record<string, number> = {};
    for (const e of timeline.nativeLayers(program ? null : ids ?? (s.content.layerId ? [s.content.layerId] : []), !program && !ids)) {
      const key = `layer:${e.layerId}`;
      a[key] = e.alpha; times[key] = e.time;
      // E3b: a video track's frame — HAP its index, MP4 its VideoFrame timestamp — as for a surface (hap / mp4).
      if (e.codec && e.codec.gen !== undefined && sources[key]?.kind === 'hap') hap[key] = e.codec.gen;
      if (e.codec && e.codec.gen !== undefined && sources[key]?.kind === 'mp4') mp4[key] = e.codec.gen;
      const content = layerContent.get(key);
      if (content && sources[key]?.kind === 'shader') { const u = contentSource.nativeTick(key, content, e.time); if (u) shader[key] = u; }
    }
    comp[s.id] = a;
  }
  // E2: each TRACKING / AUGMENTA surface's blobs and trail ribbons, as the app drew them this frame.
  const blobs: Record<string, unknown> = {};
  for (const s of surfaces) {
    if (sources[s.id].kind !== 'blobs') continue;
    const u = contentSource.nativeTick(s.id, s.content, showT);
    if (u) blobs[s.id] = u;
  }
  // A light's values as the wire will carry them: the frame codec stores each into a Uint8Array, i.e.
  // JavaScript's ToUint8 (truncate, then modulo 256; NaN → 0). Done HERE so the engine gets bytes.
  const lights: Record<string, number[]> = {};
  for (const id in lightBytes) lights[id] = lightBytes[id].map((v) => { const t = Math.trunc(Number(v)); return Number.isFinite(t) ? ((t % 256) + 256) % 256 : 0; });
  // E3c: `ph` — the PLAYHEAD the tracks above were evaluated at; the engine evaluates their clips from it.
  // E3d: `auto` — the value each engine-evaluated lane holds in the app this frame, for the engine to CHECK.
  const auto: Record<string, number> = {};
  for (const p of lanePaths) { const v = automationOverlay.value(p); if (v !== undefined) auto[p] = v; }
  // E3e: the role values and colours the app's players published this frame, for the engine to CHECK.
  const lroles = lightingOverlay.isActive() ? lightingOverlay.snapshot() : {};
  const lcolors = colorOverlay.isActive() ? colorOverlay.snapshot() : {};
  // E3f: the layers that are EVENTS, not time — the engine cannot evaluate them from the playhead, so the app
  // sends them for the byte solve: the fired pose cue, the faders under a hand, the lane-owned light channels.
  const lcue = lightingCue.isActive() ? lightingCue.snapshot() : {};
  const lown: Record<string, string[]> = {};
  if (automationOverlay.isActive()) for (const id in lightBytes) { const k = automationOverlay.ownedUnder(`fixtures.${id}.dmx.`); if (k.length) lown[id] = k; }
  // The values `docFixtures` leaves out, on EVERY tick while their lanes hold them: a lane that stops just stops being
  // sent, and the engine is back on the document's value, as the app is.
  const ldmx: Record<string, Record<string, number>> = {};
  if (docFixtures && automationOverlay.isActive()) {
    for (const f of fixtures) {
      if (!isLight(f)) continue;
      const prefix = `fixtures.${f.id}.dmx.`;
      for (const k of automationOverlay.ownedUnder(prefix)) (ldmx[f.id] ??= {})[k] = automationOverlay.value(prefix + k)!;
    }
  }
  // E3: `fm` — the renderClock time this frame's playhead and show time were computed for; `tp` — the
  // transport anchor (timeline.ts TransportAnchor) the engine runs its OWN clock from and checks at `fm`. ON
  // EVERY TICK, though it changes only on events: main DROPS a tick the engine is too busy to take (engineHost
  // ticks-dropped), and an anchor carried only by the tick that changed it was lost with it — the engine then ran
  // on the previous one (measured: 0.3 s off for two seconds at a show's start). The engine re-anchors only when
  // the revision changes, so a repeat costs it a comparison. ~300 bytes on a tick that already carries kilobytes.
  const tp = timeline.transportAnchor() ?? undefined;
  const clocks = contentSource.codecClocksUs();
  const clk = clocks[MP4_CODEC] !== undefined ? { mp4: clocks[MP4_CODEC] } : {};   // E6j: the pre-roll follows it
  return JSON.stringify({ rev, clk, t: at.t ?? timeline.getShowTime(), ph: at.ph ?? timeline.getPlayhead(), fm: timeline.getFrameTimeMs(), tp, auto, lroles, lcolors, lcue, llive: lightLive, lown, ldmx, brightness, hap, hapc, mp4, ndi, camfp, shader, blobs, comp, times, lights, proj: { brightness: projBrightness, booting: projBooting } });
}
