// The render-free side of the plugin: the host's VP document, the engine's live poses, and whether tracking can run.
//
// One module, imported relatively by every file of the plugin (single identity — the barrel-only rule). The 3D
// overlay reads `pose()` inside useFrame at frame rate; React panels subscribe to `subscribe()` which fires at most
// ~4 Hz (the numbers an operator reads do not need 30 Hz, and a 30 Hz re-render of a panel full of <select>s would
// drop the operator's clicks — CLAUDE.md, the renderer repaints per frame).

import type { RendererHostServices, PluginIpc } from '@artlux/sdk/renderer';
import type { VpProjectData, Scene3D } from '../../../shared/protocol';
import { EMPTY_VP, normalizeVp, engineMessage, ltcMessage } from './vpModel';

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
export function select(id: string | null): void { selected = id; bump(true); }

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
  recordHistory(at);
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

// ── Lifecycle (main window only) ────────────────────────────────────────────────────────────────
let unsubs: (() => void)[] = [];
let lastSent = '';
let lastLtcSent = '';
export function start(h: RendererHostServices, i: PluginIpc): void {
  host = h; ipc = i;
  // The engine gets the WHOLE set whenever it changes (it diffs sockets itself); main keeps the last one and re-sends
  // it to a restarted engine, so the renderer never has to know the engine restarted.
  const push = (): void => {
    const m = engineMessage(doc());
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
  pushLtc();
  if (h.vp) unsubs.push(h.vp.subscribe(() => { push(); pushLtc(); bump(true); }));
  // Panels re-render only when the SET of following models changes, not on every scene edit (a gizmo drag).
  readFollowers();
  unsubs.push(h.scene3D.subscribe(() => { const f = readFollowers(), w = readWorld(); if (f || w) bump(true); }));
  readWorld();
  unsubs.push(h.surfaces.subscribe(() => { if (readWorld()) bump(true); }));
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
export function stop(): void { unsubs.forEach((u) => u()); unsubs = []; history.clear(); camTrack.clear(); status = { idle: true, level: 'off', text: '', detail: '' }; ltcLive = null; ltcDevs = null; lastLtcSent = ''; host = null; ipc = null; followMap.clear(); followSig = ''; viewerMap.clear(); worldList = []; worldSig = ''; }
