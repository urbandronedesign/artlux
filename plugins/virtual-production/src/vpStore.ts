// The render-free side of the plugin: the host's VP document, the engine's live poses, and whether tracking can run.
//
// One module, imported relatively by every file of the plugin (single identity — the barrel-only rule). The 3D
// overlay reads `pose()` inside useFrame at frame rate; React panels subscribe to `subscribe()` which fires at most
// ~4 Hz (the numbers an operator reads do not need 30 Hz, and a 30 Hz re-render of a panel full of <select>s would
// drop the operator's clicks — CLAUDE.md, the renderer repaints per frame).

import type { RendererHostServices, PluginIpc } from '@artlux/sdk/renderer';
import type { VpProjectData, Scene3D } from '../../../shared/protocol';
import { EMPTY_VP, normalizeVp, engineMessage, ltcMessage } from './vpModel';
import type { VpStage, SceneModel } from '../../../shared/protocol';
import { compileStage, ensureStages, editStage, deleteStage, adoptStage, driftOf, type StageDoc, type StagePlan, type StageSurface, type StageIssue } from './vpStage';

/** One camera as the engine reports it (its `vpPose` line). Positions in the 3D scene's units, Y-up. */
export interface VpLivePose {
  id: string;
  ok: boolean;
  ageMs: number;
  hz: number;
  bad: number;
  pos: [number, number, number];
  quat: [number, number, number, number];
  zoom?: number; focus?: number; user?: number;
  raw?: { pan: number; tilt: number; roll: number; x: number; y: number; z: number };
  /** VP4: the LTC timecode the newest FreeD sample was stamped with on arrival — only while LTC is locked. */
  tc?: string;
  /** UX1: the tracker's NOISE over the last 1 s of raw samples (engine trackin.rs `Cam::jitter`) — σ in mm and °. */
  jit?: { posMm: number; angDeg: number };
  /** Local receive time (performance.now), so a pose the engine stopped sending reads as stale. */
  at: number;
}

export interface VpEngineStatus { on: boolean; state: string; why: string }

let host: RendererHostServices | null = null;
let ipc: PluginIpc | null = null;
const poses = new Map<string, VpLivePose>();
let engine: VpEngineStatus = { on: false, state: 'unknown', why: '' };
let selected: string | null = null;

// Low-rate change fan-out (panels). `rev` changes whenever something a panel shows changed.
const subs = new Set<() => void>();
let rev = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
function bump(now = false): void {
  if (now) { if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; } rev++; subs.forEach((f) => f()); return; }
  if (flushTimer) return;
  flushTimer = setTimeout(() => { flushTimer = null; rev++; subs.forEach((f) => f()); }, 250);
}
export const subscribe = (cb: () => void): (() => void) => { subs.add(cb); return () => { subs.delete(cb); }; };
export const getRev = (): number => rev;

/** A pose older than this is STALE: the engine stopped hearing the tracker, or stopped telling us. */
export const STALE_MS = 500;

// ── The document ────────────────────────────────────────────────────────────────────────────────
let cachedRaw: unknown = undefined;
let cachedVp: VpProjectData = EMPTY_VP;
/** The project's tracked cameras (cached per host record, so React sees a stable reference). */
export function doc(): VpProjectData {
  const raw = host?.vp?.get();
  if (raw !== cachedRaw) { cachedRaw = raw; cachedVp = normalizeVp(raw); }
  return cachedVp;
}
export function setDoc(next: VpProjectData): void { host?.vp?.set(next); }
export const hasDocument = (): boolean => !!host?.vp;

export const selectedId = (): string | null => selected;
export function select(id: string | null): void { selected = id; if (id) selectedStage = null; bump(true); }

// ── Models projected from a camera (VP3-1) ─────────────────────────────────────────────────────
// `SceneModel.uvProjFrom = 'vp:<cameraId>'` — the tag is core's (src/renderer/services/vpSource.ts); repeated as a
// literal here because a plugin does not import core services. The inspector's "Projected onto" line reads this.
let followSig = '';
const followMap = new Map<string, string[]>();
function readFollowers(): boolean {
  const models = (host?.scene3D.get() as Scene3D | undefined)?.models ?? [];
  followMap.clear();
  for (const m of models) {
    if (m.uvMode !== 'projected' || !m.uvProjFrom?.startsWith('vp:')) continue;
    const id = m.uvProjFrom.slice(3);
    followMap.set(id, [...(followMap.get(id) ?? []), m.name || m.id]);
  }
  // VP3-3: a model whose OUTER source (uvProjUnder) is projected from a camera — listed as "<name> (outside)".
  for (const m of models) {
    const from = m.uvMode === 'projected' ? m.uvProjUnder?.from : undefined;
    if (!m.uvProjUnder?.surfaceId || !from?.startsWith('vp:')) continue;
    const id = from.slice(3);
    followMap.set(id, [...(followMap.get(id) ?? []), `${m.name || m.id} (outside)`]);
  }
  const sig = JSON.stringify([...followMap]);
  if (sig === followSig) return false;
  followSig = sig;
  return true;
}
/** Names of the venue models projected from this camera. */
export const followers = (cameraId: string): string[] => followMap.get(cameraId) ?? [];

// ── The virtual world and the surfaces that show it (VP3-2) ─────────────────────────────────────
// `SceneModel.vpWorld` marks a model as the VIRTUAL WORLD; a VP_CAMERA surface shows it from one camera. Both are read
// for the context's World list and the inspector's "Shown on" line — and re-signed, like the followers, so a gizmo drag
// or a surface's opacity does not re-render the panels.
let worldSig = '';
let worldList: { id: string; name: string }[] = [];
const viewerMap = new Map<string, string[]>();
function readWorld(): boolean {
  const models = (host?.scene3D.get() as Scene3D | undefined)?.models ?? [];
  worldList = models.filter((m) => m.vpWorld === true).map((m) => ({ id: m.id, name: m.name || m.id }));
  viewerMap.clear();
  for (const s of (host?.surfaces.list() ?? []) as { id: string; name?: string; content?: { type?: string; vpCameraId?: string } }[]) {
    if (s.content?.type !== 'VP_CAMERA' || !s.content.vpCameraId) continue;
    viewerMap.set(s.content.vpCameraId, [...(viewerMap.get(s.content.vpCameraId) ?? []), s.name || s.id]);
  }
  const sig = JSON.stringify([worldList, [...viewerMap]]);
  if (sig === worldSig) return false;
  worldSig = sig;
  return true;
}
/** The models marked as the virtual world. */
export const world = (): readonly { id: string; name: string }[] => worldList;
/** Names of the Virtual camera surfaces that show the world from this camera. */
export const viewers = (cameraId: string): string[] => viewerMap.get(cameraId) ?? [];

// ── VP4 §5.4: what the delay measurement needs (vpDelay.tsx) ──────────────────────────────────────
/** UX1: the menu action that reveals the Health dock tab (host dispatchMenu → openDockPanel: goes to the VP context,
 *  writes the dock tree — ensureTree + setActive, re-adding a closed tab). The chip and View ▸ VP Health share it. */
export const HEALTH_ACTION = 'vp-health';
export function openHealth(): void { host?.ui?.menuAction?.(HEALTH_ACTION); }
/** The plugin's IPC (null before start / after stop). */
export const pluginIpc = (): PluginIpc | null => ipc;
/** Every surface as the host keeps it, content included (the AI assist reads which Keys ask for it). */
export function surfaceListFull(): unknown[] { return host?.surfaces.list() ?? []; }
/** Every surface, for the camera-feed picker: id, name and content type (read on render — a picker, not a hot path). */
export function surfaceList(): { id: string; name: string; type: string }[] {
  return ((host?.surfaces.list() ?? []) as { id: string; name?: string; content?: { type?: string } }[])
    .map((s) => ({ id: s.id, name: s.name || s.id, type: String(s.content?.type ?? '') }));
}

// ── Live poses ──────────────────────────────────────────────────────────────────────────────────
export function pose(id: string): VpLivePose | undefined { return poses.get(id); }
export function isStale(p: VpLivePose | undefined): boolean {
  return !p || !p.ok || performance.now() - p.at > STALE_MS;
}

function ingestPose(msg: unknown): void {
  const cams = (msg as { cams?: unknown })?.cams;
  if (!Array.isArray(cams)) return;
  const at = performance.now();
  for (const c of cams as Partial<VpLivePose>[]) {
    if (!c || typeof c.id !== 'string' || !Array.isArray(c.pos) || !Array.isArray(c.quat)) continue;
    poses.set(c.id, {
      id: c.id, ok: !!c.ok, ageMs: Number(c.ageMs) || 0, hz: Number(c.hz) || 0, bad: Number(c.bad) || 0,
      pos: [Number(c.pos[0]) || 0, Number(c.pos[1]) || 0, Number(c.pos[2]) || 0],
      quat: [Number(c.quat[0]) || 0, Number(c.quat[1]) || 0, Number(c.quat[2]) || 0, Number(c.quat[3] ?? 1)],
      zoom: c.zoom, focus: c.focus, user: c.user, raw: c.raw, tc: typeof c.tc === 'string' ? c.tc : undefined, at,
      jit: c.jit && typeof c.jit === 'object' ? { posMm: Number(c.jit.posMm) || 0, angDeg: Number(c.jit.angDeg) || 0 } : undefined,
    });
  }
  ingestTc((msg as { tc?: unknown }).tc);
  ingestTake((msg as { take?: unknown }).take);
  ingestPlates((msg as { plates?: unknown }).plates);
  { const o = (msg as { sdiOuts?: unknown }).sdiOuts; const at = performance.now(); sdiLive = Array.isArray(o) ? (o as Partial<VpSdiOutLive>[]).filter((x) => x && typeof x.id === 'string').map((x) => ({ ...x, at }) as VpSdiOutLive) : []; }
  ingestLearn((msg as { learn?: unknown }).learn);
  ingestAssist((msg as { assist?: unknown }).assist);
  recordHistory(at);
  recordGhost(at);
  bump();
}

// ── UX1: HEALTH HISTORY (the Health tab's 10 s graphs) ──────────────────────────────────────────
// One ring per camera, appended on every vpPose (the engine reports ≤30 Hz). Plain typed arrays, written in place: the
// Health panel's canvas loop READS them at ≤20 Hz and nothing here ever touches React (plans/vp-ux.md §2.6).
export const HISTORY_S = 10;
const HIST_N = 512;   // > 10 s × 30 Hz, with headroom for a faster report
export interface VpHistory {
  /** performance.now() of each sample, and the series. `n` = how many are valid; `head` = the next write slot. */
  t: Float64Array; hz: Float32Array; posMm: Float32Array; angDeg: Float32Array; ageMs: Float32Array;
  /** LTC per sample: 1 locked · 0 configured but not locked · -1 off. */
  tc: Int8Array;
  n: number; head: number;
}
const history = new Map<string, VpHistory>();
function recordHistory(at: number): void {
  const l = ltcLive;
  const tc = !l ? -1 : l.locked ? 1 : 0;
  for (const p of poses.values()) {
    if (p.at !== at) continue;   // only the cameras this report carried
    let h = history.get(p.id);
    if (!h) {
      h = { t: new Float64Array(HIST_N), hz: new Float32Array(HIST_N), posMm: new Float32Array(HIST_N), angDeg: new Float32Array(HIST_N), ageMs: new Float32Array(HIST_N), tc: new Int8Array(HIST_N), n: 0, head: 0 };
      history.set(p.id, h);
    }
    const i = h.head;
    h.t[i] = at; h.hz[i] = p.ok ? p.hz : 0; h.posMm[i] = p.jit?.posMm ?? NaN; h.angDeg[i] = p.jit?.angDeg ?? NaN;
    h.ageMs[i] = p.ok ? p.ageMs : NaN; h.tc[i] = tc;
    h.head = (i + 1) % HIST_N; h.n = Math.min(HIST_N, h.n + 1);
  }
}
/** The camera's health ring (read-only to callers; undefined before its first report). */
export const historyOf = (id: string): VpHistory | undefined => history.get(id);

// ── UX6: SHOOT MODE (plans/vp-ux.md §5.3) — live state, never saved ───────────────────────────────
// What the operator does DURING a take. None of it is in the document: reopening a project never comes back frozen,
// hidden or in Shoot mode. The world switch and the exposure are NOT here — they are Stage edits (vpStage.ts), saved
// with the show like any look.
//   • FREEZE: the camera's pose at the moment of freezing is held — the engine is sent that camera as a FIXED camera
//     at that pose (vpModel.engineMessage), so the wall, the Camera View and the 3D view all hold it, with no engine
//     change. Refused on a stale pose (live truth: a frozen picture of a lost tracker is the wrong picture).
//   • HIDE INNER: the camera's screens show their outside view alone (vpProjection.vpHideInner, applied by the host at
//     every consumer of the resolved scene). Its own small change signal (`subscribeLive`), so App — which applies it
//     to the engine's venue — re-renders on a toggle, never on the 4 Hz pose bump.
let shoot = false;
const frozen = new Map<string, { pos: [number, number, number]; quat: [number, number, number, number] }>();
const hiddenInner = new Set<string>();
const liveSubs = new Set<() => void>();
let liveRev = 0;
let pushEngine: (() => void) | null = null;   // start() sets it: a freeze changes the engine's camera set
function bumpLive(): void { liveRev++; pushEngine?.(); liveSubs.forEach((f) => f()); bump(true); }
export const subscribeLive = (cb: () => void): (() => void) => { liveSubs.add(cb); return () => { liveSubs.delete(cb); }; };
export const getLiveRev = (): number => liveRev;
export const isShoot = (): boolean => shoot;

// UX6 — RECORD TAKE: what this window started (name, file, …) and what the engine says it holds so far (its vpPose
// `take`: samples, secs). Live state, never saved — the finished take is (VpProjectData.takes, by vpShootActions).
// A take the engine stopped holding while we think it records (the engine restarted mid-take) is said, not hidden:
// `takeLost` names it on the status chip until the next take starts. Whatever was written before that stays on disk.
export interface VpTakeRun { name: string; file: string; started: number; stage: string | null; cams: string[]; key?: Record<string, unknown> }
let takeRun: VpTakeRun | null = null;
let takeBusy = false;
let takeLive: { samples: number; secs: number } | null = null;
let takeLost: string | null = null;
export const takeRunning = (): VpTakeRun | null => takeRun;
export const takeProgress = (): { samples: number; secs: number } | null => takeLive;
export const takeLostName = (): string | null => takeLost;
export const isTakeBusy = (): boolean => takeBusy;
export function setTakeBusy(b: boolean): void { takeBusy = b; bump(true); }
export function setTakeRun(r: VpTakeRun | null): void { takeRun = r; takeLive = null; if (r) takeLost = null; bumpLive(); }
function ingestTake(t: unknown): void {
  const o = t && typeof t === 'object' ? t as { samples?: unknown; secs?: unknown } : null;
  takeLive = o ? { samples: Number(o.samples) || 0, secs: Number(o.secs) || 0 } : null;
  if (takeRun && !o && !takeBusy && Date.now() - takeRun.started > 3000) { takeLost = takeRun.name; takeRun = null; bumpLive(); }
}
/** The open project's file (takes go beside it), or null when it was never saved. */
export const projectPath = (): string | null => host?.project.path() ?? null;
let shootStage: string | null = null;
/** The Stage Shoot mode drives (vpShoot.shootStage falls back to the first). */
export const shootStageId = (): string | null => shootStage;
export function setShootStage(id: string | null): void { shootStage = id; bump(true); }
export function setShoot(on: boolean): void { if (shoot === on) return; shoot = on; if (on) { selected = null; selectedStage = null; } bumpLive(); }
export const isFrozen = (id: string): boolean => frozen.has(id);
/** Freeze / unfreeze camera `id`. Returns false (and changes nothing) when freezing a camera with no fresh pose. */
export function setFrozen(id: string, on: boolean): boolean {
  if (!on) { if (frozen.delete(id)) bumpLive(); return true; }
  const p = poses.get(id);
  if (!p || isStale(p)) return false;
  frozen.set(id, { pos: [...p.pos], quat: [...p.quat] });
  bumpLive();
  return true;
}
export const isInnerHidden = (id: string): boolean => hiddenInner.has(id);
export function setInnerHidden(id: string, on: boolean): void { if (on === hiddenInner.has(id)) return; if (on) hiddenInner.add(id); else hiddenInner.delete(id); bumpLive(); }
/** The cameras whose inner is hidden — what the host hands vpProjection.vpHideInner. */
export const hiddenInnerSet = (): ReadonlySet<string> => hiddenInner;

// ── UX4: the 3D overlays (plans/vp-ux.md §6) — view state, per machine, never in the document ──────
// What the operator chose to see in the 3D view. A VIEW preference like the grid's, so it is not saved with the show
// (two operators on one project see what each wants) and an absent / unreadable store means "all on".
export interface VpOverlayPrefs { border: boolean; eyes: boolean; ghost: boolean }
const OVERLAY_KEY = 'artlux.vp.overlays';
let overlayPrefs: VpOverlayPrefs = (() => {
  const d: VpOverlayPrefs = { border: true, eyes: true, ghost: true };
  try { const v = JSON.parse(localStorage.getItem(OVERLAY_KEY) ?? 'null'); return v && typeof v === 'object' ? { ...d, ...v } : d; } catch { return d; }
})();
export const overlays = (): VpOverlayPrefs => overlayPrefs;
export function setOverlays(p: Partial<VpOverlayPrefs>): void {
  overlayPrefs = { ...overlayPrefs, ...p };
  try { localStorage.setItem(OVERLAY_KEY, JSON.stringify(overlayPrefs)); } catch { /* private window: this session only */ }
  bump(true);
}
// "Is the operator looking?" — counted by MOUNT, the way the panels themselves exist: the latency ghost shows while the
// Health tab is open (§6: latency made visible while it is being judged), and the placement handle only while the VP
// workspace is (a camera selected in VP must not grow handles in the Stage or Projection workspace).
let healthOpen = 0, vpOpen = 0;
const mountCounter = (inc: (d: number) => void) => (): (() => void) => { inc(1); bump(true); return () => { inc(-1); bump(true); }; };
export const healthMounted = mountCounter((d) => { healthOpen += d; });
export const workspaceMounted = mountCounter((d) => { vpOpen += d; });
export const isHealthOpen = (): boolean => healthOpen > 0;
export const isWorkspaceOpen = (): boolean => vpOpen > 0;
/** The 3D placement handle on the selected camera (its stage origin; a stage eye's own pose). Ephemeral. */
export type VpGizmo = 'off' | 'move' | 'rotate';
let gizmo: VpGizmo = 'move';
export const gizmoMode = (): VpGizmo => gizmo;
export function setGizmoMode(m: VpGizmo): void { gizmo = m; bump(true); }

// THE GHOST'S RING: every reported pose of the last 2 s per camera, so the 3D view can draw where the camera was
// `delayMs` ago. Typed arrays written in place (same rule as the Health ring) — the overlay reads them per frame.
const GHOST_N = 128;   // > 2 s × 30 Hz, with headroom; a delay is ≤ 500 ms
interface GhostRing { t: Float64Array; pq: Float32Array; n: number; head: number }
const ghostRings = new Map<string, GhostRing>();
function recordGhost(at: number): void {
  for (const p of poses.values()) {
    if (p.at !== at || !p.ok) continue;
    let g = ghostRings.get(p.id);
    if (!g) { g = { t: new Float64Array(GHOST_N), pq: new Float32Array(GHOST_N * 7), n: 0, head: 0 }; ghostRings.set(p.id, g); }
    g.t[g.head] = at; g.pq.set([...p.pos, ...p.quat], g.head * 7);
    g.head = (g.head + 1) % GHOST_N; g.n = Math.min(GHOST_N, g.n + 1);
  }
}
/**
 * The pose camera `id` reported `ms` before its NEWEST report (the newest sample at or before that instant), or
 * undefined when the ring does not reach that far back. Written into `out` (pos[3] + quat[4]) — no allocation per frame.
 */
export function poseAgo(id: string, ms: number, out: Float32Array): boolean {
  const g = ghostRings.get(id);
  if (!g || !g.n) return false;
  const newest = (g.head - 1 + GHOST_N) % GHOST_N;
  const want = g.t[newest] - ms;
  for (let k = 0; k < g.n; k++) {
    const i = (newest - k + GHOST_N) % GHOST_N;
    if (g.t[i] <= want) { out.set(g.pq.subarray(i * 7, i * 7 + 7)); return true; }
  }
  return false;
}

// ── UX1: THE LIVE VP STATUS (status-bar chip + tracking-loss toasts) ────────────────────────────
// LIVE-SHOW SAFETY (DESIGN-SYSTEM §6, plans/vp-ux.md §2.3): "tracking" means packets ARRIVING — this reads the engine's
// live poses (`pose()` / `isStale()`), never just the configured camera list. Evaluated on a 250 ms clock (not per
// packet, and not only when a packet arrives: a pulled cable is exactly the moment packets STOP arriving), and its
// subscribers fire only when the SUMMARY CHANGES — never per tick — so the chip re-renders a handful of times per event.
export type VpLevel = 'ok' | 'warn' | 'bad' | 'off';
export type VpTrack = 'receiving' | 'stale' | 'none';
export interface VpStatus {
  /** Nothing to report: the project has no tracked camera and no LTC input — the chip hides. */
  idle: boolean;
  level: VpLevel;
  /** The words the chip shows (already the worst-first summary). */
  text: string;
  /** The tooltip: one line per thing checked. */
  detail: string;
}
/** A delay older than this (or never measured) is amber: a lens or cable change since may have moved it. */
export const DELAY_STALE_MS = 24 * 3600 * 1000;
export interface VpTrackEvent { kind: 'lost' | 'back'; cameraId: string; name: string }

let status: VpStatus = { idle: true, level: 'off', text: '', detail: '' };
const statusSubs = new Set<() => void>();
const eventSubs = new Set<(e: VpTrackEvent) => void>();
const camTrack = new Map<string, VpTrack>();
export const subscribeStatus = (cb: () => void): (() => void) => { statusSubs.add(cb); return () => { statusSubs.delete(cb); }; };
/** ⚠ Cached: the same object until something the chip shows changes (useSyncExternalStore compares with Object.is). */
export const getStatus = (): VpStatus => status;
/** Tracking lost / back, once per EVENT (a transition), never per tick — the toast's feed. */
export const onTrackEvent = (cb: (e: VpTrackEvent) => void): (() => void) => { eventSubs.add(cb); return () => { eventSubs.delete(cb); }; };

/** One tracked camera's live state, from the engine's poses. */
export function trackOf(id: string): VpTrack {
  const p = poses.get(id);
  if (!p) return 'none';
  return isStale(p) ? (p.ageMs > 0 || camTrack.get(id) === 'receiving' || camTrack.get(id) === 'stale' ? 'stale' : 'none') : 'receiving';
}

const fmtAge = (ms: number): string => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min` : ms < 48 * 3600e3 ? `${Math.round(ms / 3600e3)} h` : `${Math.round(ms / 86400e3)} d`);

function evaluate(): void {
  const vp = doc();
  const tracked = vp.cameras.filter((c) => c.source.kind !== 'fixed');
  const ltcOn = !!vp.ltc?.device;
  let next: VpStatus;
  if (!vp.cameras.length && !ltcOn) {
    next = { idle: true, level: 'off', text: '', detail: '' };
  } else if (engine.state !== 'unknown' && !engine.on) {
    next = { idle: false, level: 'off', text: 'VP: engine off', detail: `Tracking and timecode need the native engine — it is off for this run${engine.why ? ` (${engine.why})` : ''}.` };
  } else {
    const lines: string[] = [];
    let level: VpLevel = 'ok';
    const worse = (l: VpLevel): void => { if (l === 'bad' || (l === 'warn' && level === 'ok')) level = l; };
    let head = '';
    // Tracking — the worst camera wins the chip's words.
    const lost: string[] = [], none: string[] = [];
    let hz = 0;
    for (const c of tracked) {
      const tr = trackOf(c.id);
      const prev = camTrack.get(c.id);
      if (prev === 'receiving' && tr === 'stale') eventSubs.forEach((f) => f({ kind: 'lost', cameraId: c.id, name: c.name }));
      if (prev === 'stale' && tr === 'receiving') eventSubs.forEach((f) => f({ kind: 'back', cameraId: c.id, name: c.name }));
      camTrack.set(c.id, tr);
      const p = poses.get(c.id);
      if (tr === 'stale') lost.push(c.name);
      else if (tr === 'none') none.push(c.name);
      else hz = Math.max(hz, p?.hz ?? 0);
      lines.push(`${c.name}: ${tr === 'receiving' ? `receiving ${Math.round(p?.hz ?? 0)} Hz` : tr === 'stale' ? 'tracking LOST — no fresh pose' : 'no tracking received yet'}`);
    }
    for (const c of vp.cameras) if (c.source.kind === 'fixed') lines.push(`${c.name}: fixed — no tracker`);
    // The chip's words, worst first: a LOST camera is the whole headline; otherwise one part per thing checked.
    if (lost.length) { worse('bad'); head = `VP: tracking lost · ${lost.join(', ')}`; }
    const parts: string[] = [];
    if (none.length) { worse('warn'); parts.push(`no tracking · ${none.join(', ')}`); }
    else parts.push(tracked.length ? `tracking ${Math.round(hz)} Hz` : 'fixed cameras');
    // Timecode.
    const l = ltc();
    let tcWord = '';
    if (ltcOn) {
      if (l?.locked) { tcWord = 'TC locked'; lines.push(`Timecode: locked${l.tc ? ` ${l.tc}` : ''}`); }
      else { worse('warn'); tcWord = 'TC no signal'; lines.push('Timecode: no signal on the LTC input'); }
    } else lines.push('Timecode: off');
    // Delay age, per tracked camera.
    const now = Date.now();
    let delayWord = '', delayWarn = '';
    for (const c of tracked) {
      const m = c.delayMeasured;
      if (!m) { worse('warn'); lines.push(`${c.name}: delay ${Math.round(c.delayMs)} ms — never measured`); if (!delayWarn) delayWarn = 'delay never measured'; continue; }
      const age = now - m.at;
      if (age > DELAY_STALE_MS) { worse('warn'); if (!delayWarn) delayWarn = `delay measured ${fmtAge(age)} ago`; }
      lines.push(`${c.name}: delay ${Math.round(c.delayMs)} ms — measured ${fmtAge(age)} ago (${Math.round(m.ms)} ms)`);
      if (!delayWord) delayWord = `${Math.round(c.delayMs)} ms`;
    }
    // UX6: a take recording is said first of all (REC), a lost one as an error.
    if (takeRun) parts.unshift(`● REC ${takeRun.name}`);
    if (takeLost) { worse('bad'); parts.unshift(`TAKE LOST · ${takeLost}`); lines.push(`The take ${takeLost} stopped recording on its own (the engine restarted?) — what was written before that is on disk`); }
    // UX6: a frozen camera is said first — the wall is deliberately not following it.
    const fz = tracked.filter((c) => frozen.has(c.id)).map((c) => c.name);
    if (fz.length) { worse('warn'); parts.unshift(`FROZEN · ${fz.join(', ')}`); lines.push(`Frozen (Shoot mode): ${fz.join(', ')} — the wall holds the pose taken when frozen`); }
    const hi = tracked.filter((c) => hiddenInner.has(c.id)).map((c) => c.name);
    if (hi.length) { worse('warn'); parts.unshift(`INNER HIDDEN · ${hi.join(', ')}`); lines.push(`Inner hidden (Shoot mode): ${hi.join(', ')} — the screens show the outside view only`); }
    if (!head) head = `VP: ${[...parts, tcWord, delayWarn || delayWord].filter(Boolean).join(' · ')}`;
    next = { idle: false, level, text: head, detail: lines.join('\n') };
  }
  // Forget cameras that left the document (a re-added id starts from 'none', not from a stale memory).
  for (const id of [...camTrack.keys()]) if (!tracked.some((c) => c.id === id)) camTrack.delete(id);
  if (next.idle !== status.idle || next.level !== status.level || next.text !== status.text || next.detail !== status.detail) {
    status = next;
    statusSubs.forEach((f) => f());
  }
}

// ── VP-K K1: CAMERA INPUTS (engine plate.rs: a DeckLink, a recorded plate, the test pattern) ───────────────────
/** One open input as the engine reports it (inside vpPose, `plates`). `id` = "<surface id>|<input key>". */
export interface VpPlateLive {
  id: string; surface: string; input: string; state: 'starting' | 'ok' | 'nosignal' | 'error' | 'ended';
  w?: number; h?: number; fps?: number; format?: string; tc?: string | null; frames?: number; dropped?: number; err?: string;
  device?: string; model?: string; mode?: string; signal?: boolean | null; reference?: boolean | null; noSignalFrames?: number; decoder?: string; at: number;
}
export interface VpDeckLink { name: string; model: string; id: string | null; detect: boolean; reference: boolean }
export interface VpPlateDevices { decklink: VpDeckLink[]; decklinkWhy?: string; ffmpeg: boolean; /** K7-3: the cards that can play out. */ decklinkOut?: { name: string; model: string; id: string | null; keying: boolean }[] }
/** VP-K K7-3: an SDI program out as the engine reports it (vpPose `sdiOuts`). */
export interface VpSdiOutLive { id: string; surface: string; state: 'opening' | 'ok' | 'error'; why?: string | null; device?: string; mode?: string; keyFill?: boolean; frames?: number; dropped?: number; reference?: boolean | null; at: number }
let sdiLive: VpSdiOutLive[] = [];
/** The live status of a Stage's SDI program out (fresh within STALE_MS). */
export const sdiOutOf = (stageId: string): VpSdiOutLive | undefined => sdiLive.find((x) => x.id === `sdi-${stageId}` && performance.now() - x.at <= STALE_MS);
let platesLive: VpPlateLive[] = [];
let plateDevs: VpPlateDevices | null = null;
function ingestPlates(p: unknown): void {
  const at = performance.now();
  platesLive = Array.isArray(p) ? (p as Partial<VpPlateLive>[]).filter((x) => x && typeof x.id === 'string').map((x) => ({ ...x, at }) as VpPlateLive) : [];
}
/** The key an input is reported under — the engine's Spec::key, spelled the same (plate.rs). */
export function plateKey(sdi: { input?: string; path?: string; device?: string } | undefined): string {
  const i = sdi?.input ?? 'pattern';
  return i === 'file' ? `file:${sdi?.path ?? ''}` : i === 'decklink' ? `decklink:${sdi?.device ?? ''}` : 'pattern';
}
/** The live status of an input (by its key, or by surface id), when the engine has reported it within STALE_MS. */
export function plateLive(key: string, surface?: string): VpPlateLive | undefined {
  return platesLive.find((p) => performance.now() - p.at <= STALE_MS && (surface ? p.id === `${surface}|${key}` : p.id.endsWith(`|${key}`)));
}
export const plateDevices = (): VpPlateDevices | null => plateDevs;

// ── VP-K K3: LEARNED SCREENS (engine learn.rs), one line per Key that learns — echoed with the Key's `uid` ──────────
export interface VpLearnLive { surface: string; uid?: string; state: 'loading' | 'empty' | 'ok' | 'error'; learning?: boolean; frames?: number; coverage?: number; msg?: string; err?: string; at: number }
let learnLive: VpLearnLive[] = [];
function ingestLearn(p: unknown): void {
  const at = performance.now();
  learnLive = Array.isArray(p) ? (p as Partial<VpLearnLive>[]).filter((x) => x && typeof x.surface === 'string').map((x) => ({ ...x, at }) as VpLearnLive) : [];
}
// K4: the engine's AI-assist line per Key (`assist` in vpPose): the last mask's age and how many arrived.
export interface VpAssistLive { surface: string; ageMs: number | null; masks: number; at: number;
  /** K4-2: who makes the mask — the engine (ONNX Runtime + DirectML) or the app (MediaPipe) — its time, and why the
   *  engine's is not running when it is the app's. */
  source?: 'engine' | 'app'; inferMs?: number; err?: string; engineWhy?: string | null; state?: string; lagMs?: number }
let assistLive: VpAssistLive[] = [];
function ingestAssist(p: unknown): void {
  const at = performance.now();
  assistLive = Array.isArray(p) ? (p as Partial<VpAssistLive>[]).filter((x) => x && typeof x.surface === 'string').map((x) => ({ ...x, surface: x.surface!, ageMs: typeof x.ageMs === 'number' ? x.ageMs : null, masks: Number(x.masks) || 0, at })) : [];
}
/** The engine's assist line for every Key (the editor finds its own by the Key whose plate it shows). */
export const assistLines = (): VpAssistLive[] => assistLive.filter((a) => performance.now() - a.at <= STALE_MS);
/** A Key's learn status by its uid (fresh within STALE_MS). */
export function learnOf(uid: string | undefined): VpLearnLive | undefined {
  return uid ? learnLive.find((l) => l.uid === uid && performance.now() - l.at <= STALE_MS) : undefined;
}
/** Ask the engine which DeckLinks it sees and whether ffmpeg is there (the editor's list; its refresh button). */
export async function refreshPlateDevices(): Promise<void> {
  const i = ipc;
  if (!i) return;
  try { plateDevs = await i.invoke('vp:plateDevices') as VpPlateDevices; } catch { plateDevs = { decklink: [], ffmpeg: false, decklinkWhy: 'the engine did not answer' }; }
  bump();
}

// ── LTC timecode (VP4 §5.3) ─────────────────────────────────────────────────────────────────────
/** The engine's LTC input as its vpPose reports it; null = no input configured (or no report yet). */
export interface VpLtcLive { locked: boolean; tc: string | null; fps: number | null; df: boolean; err?: string; at: number }
export interface VpLtcDevice { name: string; channels: number }
let ltcLive: VpLtcLive | null = null;
let ltcDevs: VpLtcDevice[] | null = null;
function ingestTc(t: unknown): void {
  if (!t || typeof t !== 'object') { ltcLive = null; return; }
  const o = t as Partial<VpLtcLive>;
  ltcLive = { locked: !!o.locked, tc: typeof o.tc === 'string' ? o.tc : null, fps: typeof o.fps === 'number' ? o.fps : null,
    df: !!o.df, err: typeof o.err === 'string' ? o.err : undefined, at: performance.now() };
}
/** The live timecode — null when off, or when the engine has stopped reporting (stale for > STALE_MS). */
export function ltc(): VpLtcLive | null { return ltcLive && performance.now() - ltcLive.at <= STALE_MS ? ltcLive : null; }
/** The sound-card inputs the engine can read (null until fetched). */
export const ltcDevices = (): VpLtcDevice[] | null => ltcDevs;
/** Ask the engine for its inputs again (the picker's refresh; also once at start). */
export async function refreshLtcDevices(): Promise<void> {
  try {
    const l = (await ipc?.invoke('vp:ltcDevices')) as unknown;
    ltcDevs = Array.isArray(l) ? (l as Partial<VpLtcDevice>[]).filter((d) => typeof d?.name === 'string').map((d) => ({ name: d.name as string, channels: Math.max(1, Number(d.channels) || 1) })) : [];
  } catch { ltcDevs = []; }
  bump(true);
}

// ── Engine status ───────────────────────────────────────────────────────────────────────────────
export const engineStatus = (): VpEngineStatus => engine;
async function pollStatus(): Promise<void> {
  try {
    const s = (await ipc?.invoke('vp:status')) as VpEngineStatus | undefined;
    if (s && (s.on !== engine.on || s.state !== engine.state || s.why !== engine.why)) { engine = { on: !!s.on, state: String(s.state), why: String(s.why ?? '') }; bump(true); }
  } catch { /* main half missing (a calibrator build): leave 'unknown' */ }
}

// ── VP Stages (UX3, plans/vp-ux.md §3) ────────────────────────────────────────────────────────────
// vpStage.ts compiles; this is the ONE place its plans reach the host (verify:invariants: the plugin's surface writes —
// host.surfaces.upsert/remove — live here and nowhere else). Three callers: an edit from the Stage inspector, Re-apply /
// Keep / Delete, and the plugin's own pass, which only recreates MISSING managed pieces (rule 3 of vpStage.ts).
let selectedStage: string | null = null;
export const selectedStageId = (): string | null => selectedStage;
/** Select a Stage (the inspector shows it). Selecting a camera clears it, and the other way round. */
export function selectStage(id: string | null): void { selectedStage = id; if (id) selected = null; bump(true); }
/** The id a Stage asks for (`<stage>-inner` …) when nothing in the document has it yet, else that with a random tail. */
function newId(wanted: string): string {
  const used = new Set<string>([...((host?.surfaces.list() ?? []) as { id: string }[]).map((s) => s.id), ...doc().cameras.map((c) => c.id)]);
  return used.has(wanted) ? `${wanted}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}` : wanted;
}

/** The document as the compiler reads it — straight from the host (always current). */
export function stageDoc(): StageDoc {
  return {
    vp: doc(),
    surfaces: (host?.surfaces.list() ?? []) as StageSurface[],
    models: ((host?.scene3D.get() as Scene3D | undefined)?.models ?? []) as SceneModel[],
  };
}
/** The host can create surfaces (an older host without SurfacesService.upsert leaves Stages read-only, and says so). */
export const canApplyStages = (): boolean => !!host?.surfaces.upsert && !!host?.surfaces.remove && !!host?.vp;

/** Apply a plan: the VP record, then the surfaces, then the models — all queued in one tick. */
function applyPlan(plan: StagePlan): void {
  if (!host || !canApplyStages()) return;
  if (plan.vp) host.vp!.set(plan.vp);
  for (const s of plan.upsertSurfaces) host.surfaces.upsert!(s);
  if (plan.removeSurfaces.length) host.surfaces.remove!(plan.removeSurfaces);
  const ids = Object.keys(plan.models);
  if (ids.length) {
    const models = ((host.scene3D.get() as Scene3D | undefined)?.models ?? []).map((m) => {
      const p = plan.models[m.id];
      if (!p) return m;
      const out = { ...m } as Record<string, unknown>;
      // A key set to undefined CLEARS the field (the plan's contract) — deleted, so the saved file does not grow keys.
      for (const [k, v] of Object.entries(p)) { if (v === undefined) delete out[k]; else out[k] = v; }
      return out as unknown as SceneModel;
    });
    host.scene3D.patch({ models } as Partial<Scene3D>);
  }
}

/** The Stages, as stored. */
export const stages = (): readonly VpStage[] => doc().stages ?? [];

/** VP-K K7: merge `patch` into a green-screen Stage's KEY (`content.key` — Shoot mode's key controls), through the
 *  Stage applier like every surface a Stage writes: only a surface some Stage MANAGES as its key, never another. False
 *  when it is not one, or the host cannot write surfaces. A key set to undefined is removed (absent = the default). */
export function patchKey(surfaceId: string, patch: Record<string, unknown>): boolean {
  if (!stages().some((st) => st.managed.keySurface === surfaceId)) return false;
  const s = (host?.surfaces.list() ?? []).find((x) => (x as { id: string }).id === surfaceId) as (StageSurface & { content: { key?: Record<string, unknown> } }) | undefined;
  if (!s || s.content?.type !== 'VP_KEY' || !canApplyStages()) return false;
  const key: Record<string, unknown> = { ...(s.content.key ?? {}) };
  for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete key[k]; else key[k] = v; }
  applyPlan({ vp: null, upsertSurfaces: [{ ...s, content: { ...s.content, key } }], removeSurfaces: [], models: {}, issues: [] });
  return true;
}
/** The content.key of a surface (a VP_KEY), or undefined. */
export function keyOf(surfaceId: string | undefined): Record<string, unknown> | undefined {
  if (!surfaceId) return undefined;
  const s = (host?.surfaces.list() ?? []).find((x) => (x as { id: string }).id === surfaceId) as { content?: { type?: string; key?: Record<string, unknown> } } | undefined;
  return s?.content?.type === 'VP_KEY' ? (s.content.key ?? {}) : undefined;
}
/** Edit a Stage (or add one: `prev` absent from the document). Compiles and applies everything it implies. */
export function saveStage(next: VpStage): void {
  const d = stageDoc();
  const prev = (d.vp.stages ?? []).find((s) => s.id === next.id) ?? null;
  applyPlan(editStage(prev, next, d, newId));
}
/** Re-apply: make the document match the Stage again (the banner's first answer). */
export function reapplyStage(id: string): void {
  const d = stageDoc();
  const st = (d.vp.stages ?? []).find((s) => s.id === id);
  if (st) applyPlan(compileStage(st, d, { apply: 'all', newId }));
}
/** Keep: the Stage takes the document's side (the banner's second answer). */
export function keepStage(id: string): void {
  const d = stageDoc();
  const st = (d.vp.stages ?? []).find((s) => s.id === id);
  if (!st) return;
  const kept = adoptStage(st, d);
  host?.vp?.set({ ...d.vp, stages: (d.vp.stages ?? []).map((s) => (s.id === id ? kept : s)) });
}
/** Delete a Stage; `removeManaged` removes the surfaces and the eye it created and releases its screens. */
export function removeStage(id: string, removeManaged: boolean): void {
  const d = stageDoc();
  const st = (d.vp.stages ?? []).find((s) => s.id === id);
  if (!st) return;
  applyPlan(deleteStage(st, d, removeManaged));
  if (selectedStage === id) selectStage(null);
}
/** What differs between a Stage and the document (the "Modified outside the Stage" banner), cached per pass. */
const stageDrift = new Map<string, StageIssue[]>();
export const driftFor = (id: string): readonly StageIssue[] => stageDrift.get(id) ?? [];
let driftSig = '';
function readDrift(): boolean {
  const d = stageDoc();
  stageDrift.clear();
  for (const st of d.vp.stages ?? []) stageDrift.set(st.id, driftOf(compileStage(st, d, { apply: 'all', newId: () => '?' })));
  const sig = JSON.stringify([...stageDrift]);
  if (sig === driftSig) return false;
  driftSig = sig;
  return true;
}

// K7: the Stages' KEYS as Shoot mode and the tablet show them — a key edited anywhere (the Key editor, OSC, the tablet)
// is a SURFACE change, which re-renders the VP panels only when this signature moves (not on every surface edit).
let keySig = '';
function readKeys(): boolean {
  const sig = JSON.stringify((doc().stages ?? []).filter((s) => s.managed.keySurface).map((s) => { const k = keyOf(s.managed.keySurface) ?? {}; return [k.view, k.assist, k.garbage]; }));
  if (sig === keySig) return false;
  keySig = sig;
  return true;
}

// The plugin's own pass: recreate MISSING managed pieces (and give a never-applied Stage its first compile), debounced
// so a project load — whose slices land one after another — is seen whole. A pass that would repeat the same writes is
// a host that did not take them: stop after 3, rather than loop.
let ensureTimer: ReturnType<typeof setTimeout> | null = null;
let ensureLast = '';
let ensureRepeats = 0;
function scheduleEnsure(): void {
  if (ensureTimer) clearTimeout(ensureTimer);
  ensureTimer = setTimeout(() => {
    ensureTimer = null;
    if (!canApplyStages() || !(doc().stages ?? []).length) return;
    const plan = ensureStages(stageDoc(), newId);
    if (!plan) { ensureLast = ''; ensureRepeats = 0; return; }
    const sig = JSON.stringify([plan.upsertSurfaces.map((s) => s.id), Object.keys(plan.models)]);
    ensureRepeats = sig === ensureLast ? ensureRepeats + 1 : 0;
    ensureLast = sig;
    if (ensureRepeats >= 3) { console.warn('[vp] Stage: the host did not take the recreated pieces — stopped retrying', sig); return; }
    console.info(`[vp] Stage: recreated ${plan.upsertSurfaces.length} surface(s)${Object.keys(plan.models).length ? `, compiled ${Object.keys(plan.models).length} model(s)` : ''}`);
    applyPlan(plan);
  }, 300);
}

// ── Lifecycle (main window only) ────────────────────────────────────────────────────────────────
let unsubs: (() => void)[] = [];
let lastSent = '';
let lastLtcSent = '';
export function start(h: RendererHostServices, i: PluginIpc): void {
  host = h; ipc = i;
  // The engine gets the WHOLE set whenever it changes (it diffs sockets itself); main keeps the last one and re-sends
  // it to a restarted engine, so the renderer never has to know the engine restarted.
  const push = (): void => {
    const m = engineMessage(doc(), frozen);
    if (m === lastSent) return;
    lastSent = m;
    ipc?.send('vp:configure', m);
  };
  // VP4: the LTC input the same way (main keeps it and re-sends it to a restarted engine).
  const pushLtc = (): void => {
    const m = ltcMessage(doc());
    if (m === lastLtcSent) return;
    lastLtcSent = m;
    ipc?.send('vp:ltc', m);
  };
  push();
  pushEngine = push;
  pushLtc();
  if (h.vp) unsubs.push(h.vp.subscribe(() => { push(); pushLtc(); readDrift(); scheduleEnsure(); bump(true); }));
  // Panels re-render only when the SET of following models changes, not on every scene edit (a gizmo drag) — or when a
  // Stage's drift changes (readDrift re-signs it the same way).
  readFollowers();
  unsubs.push(h.scene3D.subscribe(() => { const f = readFollowers(), w = readWorld(), r = readDrift(); scheduleEnsure(); if (f || w || r) bump(true); }));
  readWorld();
  readDrift();
  scheduleEnsure();
  // UX3 test hook (scripts/test-vp-stage-e2e.cjs), like the Camera View's window.__vpCameraView: the document as the host
  // holds it, and the host's own save (host.project.save — no dialog, refuses with no path). Ctrl+S is a NATIVE menu
  // accelerator, which a CDP key press never reaches.
  if (typeof window !== 'undefined') (window as unknown as { __vpStages?: unknown }).__vpStages = { doc: () => stageDoc(), save: () => h.project.save(),
    // K3 (test-vp-learn-e2e): a Key's learn status, and a surface edit through the host (as the content editor makes one).
    learn: (uid: string) => learnOf(uid), upsertSurface: (s: unknown) => h.surfaces.upsert?.(s as never),
    // K4 (test-vp-assist-e2e): the engine's assist lines.
    assist: () => assistLines(),
    // K7 (test-vp-shoot-e2e): a Stage edit, as the inspector makes one.
    saveStage: (s: VpStage) => saveStage(s),
    // K7-3: open a Stage in the inspector (its Program out section).
    selectStage: (id: string) => selectStage(id) };
  unsubs.push(h.surfaces.subscribe(() => { const w = readWorld(), r = readDrift(), k = readKeys(); scheduleEnsure(); if (w || r || k) bump(true); }));
  unsubs.push(i.on('vp:pose', (msg) => ingestPose(msg)));
  void pollStatus();
  const t = setInterval(() => { void pollStatus(); bump(); }, 2000);   // also re-reads staleness for the dots
  unsubs.push(() => clearInterval(t));
  // UX1: the live status clock (chip + toasts). 250 ms (≤ 4 Hz text, plans/vp-ux.md §2.6) — a pulled cable shows within
  // STALE_MS + 0.25 s < 1 s.
  evaluate();
  const ev = setInterval(evaluate, 250);
  unsubs.push(() => clearInterval(ev));
}
export function stop(): void { pushEngine = null; shoot = false; takeRun = null; takeLive = null; takeLost = null; takeBusy = false; frozen.clear(); hiddenInner.clear(); if (ensureTimer) { clearTimeout(ensureTimer); ensureTimer = null; } stageDrift.clear(); driftSig = ''; keySig = ''; selectedStage = null; unsubs.forEach((u) => u()); unsubs = []; history.clear(); ghostRings.clear(); camTrack.clear(); status = { idle: true, level: 'off', text: '', detail: '' }; ltcLive = null; ltcDevs = null; platesLive = []; plateDevs = null; learnLive = []; assistLive = []; lastLtcSent = ''; host = null; ipc = null; followMap.clear(); followSig = ''; viewerMap.clear(); worldList = []; worldSig = ''; }
