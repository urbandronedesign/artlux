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
    });
  }
  ingestTc((msg as { tc?: unknown }).tc);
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
}
export function stop(): void { unsubs.forEach((u) => u()); unsubs = []; ltcLive = null; ltcDevs = null; lastLtcSent = ''; host = null; ipc = null; followMap.clear(); followSig = ''; viewerMap.clear(); worldList = []; worldSig = ''; }
