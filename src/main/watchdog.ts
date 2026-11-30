// Unattended self-healing watchdog (Tier-1, in-process). For broadcast/show installs that run for
// days with nobody watching. It detects the ways a show goes dark — renderer crash, GPU-process
// crash, an unresponsive window, a frozen render loop (no heartbeat), an uncaught renderer error
// (the WHITE SCREEN), and sustained Art-Net output loss — and recovers with a FULL, leak-safe process
// relaunch into the current --broadcast --project=… (the same clean-process pattern the playlist
// scheduler uses; see docs/SHOW-CONTROL.md).
//
// The white screen is the subtle one and the reason for noteRendererFault + noteRendererUp below: a
// React render throw unmounts the whole tree but leaves the process ALIVE and RESPONSIVE, so four of
// the five detectors are structurally blind to it, and the fifth (render-stall) was gated on a
// heartbeat that a LOAD-PATH throw never produces. A poisoned project file used to mean an install
// that was dead, silent and invisible to every tier, forever. See services/faultReporter.ts.
//
// Why a relaunch and not a reload: applyProjectData has no teardown for what a session accumulates,
// so a fresh process each recovery avoids inheriting it — exactly the trade-off the show scheduler
// already makes.
//
// ⚠ THE HEADLINE REASON FOR THIS IS GONE, AND THE DECISION STILL STANDS. It used to be the media-cache
// blob URLs: unbounded, never revoked, a whole-file copy of everything the show had ever touched. Media
// now streams (artlux-media://) and that cache is deleted. What remains is smaller but real — codec
// decode pools (an mp4 decoder holds a track's encoded samples), GPU textures, undo history — and none
// of it has a teardown path either. So: do not read the disappearance of the blob cache as licence to
// switch to a reload. Measure what a recovered process actually inherits first.
//
// A crash-loop CIRCUIT BREAKER caps relaunches to maxRelaunchesPerHour: past that it writes a
// tripped marker in userData and STOPS relaunching (leaving the show down beats an infinite storm).
// The Tier-2 Scheduled Task (scripts/watchdog-check.ps1) honors the same marker so it stands down too.
//
// Everything here graceful-degrades: any failure logs and is swallowed — the watchdog must never be
// the thing that takes the app down. It is armed only when Prefs.unattended.enabled is set AND the
// process is in --broadcast (or unattended.always), so a developer pausing on a breakpoint in the
// editor never triggers an auto-relaunch. Config/marker/log all live in app.getPath('userData').

import { app, type BrowserWindow } from 'electron';
import { appendFileSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import type { OutputStats, RendererFault, UnattendedPrefs, WatchdogEvent, WatchdogStatus } from '../../shared/protocol';
import { relaunchArgs } from './runProfile';
import { deactivateMainPlugins } from './host/plugins';
import * as logger from './logger';
import { ARTLUX_CHANNEL } from '../../shared/appIdentity';

export const WATCHDOG_DEFAULTS: UnattendedPrefs = {
  enabled: false,
  crashRecovery: true,
  outputDownSec: 15,
  renderStallSec: 10,
  minRelaunchGapSec: 30,
  maxRelaunchesPerHour: 6,
};

// ArtLux Dev (docs/BRANCHES.md) has its own task, so arming the watchdog in Dev never replaces stable's.
const TASK_NAME = ARTLUX_CHANNEL === 'dev' ? 'ArtLux Dev Watchdog' : 'ArtLux Watchdog';
const HOUR_MS = 3_600_000;
// How long a freshly-loaded document may take to produce its FIRST heartbeat before we call it dead.
// Deliberately not renderStallSec: that pref answers "the frame loop froze mid-show", where 10 s is
// generous. First paint in broadcast is a different question — plugin activation, a project read off
// a cold network share, a first-run shader compile — and re-using the same 10 s would relaunch a
// merely-slow venue into a loop that trips the breaker. A floor, not a replacement: an operator who
// raises renderStallSec raises this with it.
const BOOT_GRACE_FLOOR_SEC = 30;
// How long a reported GPU device loss may stay unrecovered before we relaunch. The engine rebuilds in
// well under a second when the GPU process comes back; 15 s is several backoff rounds of it failing.
const GPU_LOST_RELAUNCH_SEC = 15;
const RING_CAP = 500; // events kept in memory / on disk before trimming
const LOG_TRIM_AT = 2000; // rewrite the on-disk log once it exceeds this many lines

let cfg: UnattendedPrefs = { ...WATCHDOG_DEFAULTS };
let mode = 'editor';
let project = '';
let armed = false; // enabled && (broadcast || always) — set once at start()
let relaunching = false; // in-process guard: once we decide to relaunch, ignore further triggers
let deferTimer: ReturnType<typeof setTimeout> | null = null; // pending paced relaunch (minRelaunchGapSec)
let trippedNoted = false; // breaker refusal logged once this process (a persistent fault re-fires at 1 Hz)
let healthTimer: ReturnType<typeof setInterval> | null = null;
let lastRenderAt = 0; // epoch ms of the last renderer heartbeat, or of the document load that owes us the first one
let gpuLostSince: number | null = null; // epoch ms the renderer first reported its GPU device lost (frameEngine)
let awaitingFirstBeat = false; // true between did-finish-load and the first heartbeat (→ the longer boot grace)
let everUp = false; // output was live at least once (so "down" means it died, not never-configured)
let outputDownSince: number | null = null;
let ring: WatchdogEvent[] = []; // chronological; tail of the persistent log
let onEvent: ((e: WatchdogEvent) => void) | null = null;

const userData = () => app.getPath('userData');
const logFile = () => join(userData(), 'artlux-watchdog.log');
const stateFile = () => join(userData(), 'artlux-watchdog-state.json');
const trippedFlag = () => join(userData(), 'artlux-watchdog-tripped.flag');
// SOMEONE MEANT TO STOP THE SHOW. Tier-2 relaunches the app every minute whenever the process is
// gone, and it has no way to tell "the venue crashed" from "the operator shut it down" — so before
// this marker existed, quitting a broadcast install (from the tray, the hotkey, or now the tablet)
// was silently undone about a minute later. The marker is the difference between the two, and it is
// written on the way out of a DELIBERATE quit only: a crash never reaches `will-quit`, so a crash
// still gets its automatic recovery. See noteDeliberateShutdown() below and scripts/watchdog-check.ps1.
const stoppedFlag = () => join(userData(), 'artlux-stopped.flag');

// ─── Public lifecycle ───────────────────────────────────────────────────────────────────────────

export function start(opts: { mode: string; project: string; cfg?: Partial<UnattendedPrefs> }): void {
  try {
    mode = opts.mode || 'editor';
    project = opts.project || '';
    cfg = { ...WATCHDOG_DEFAULTS, ...(opts.cfg ?? {}) };
    armed = !!cfg.enabled && (mode === 'broadcast' || !!cfg.always);
    loadRing();

    // Storm subsided (no relaunches in the last hour) → clear a stale breaker so a stable restart
    // gets a clean slate. A persistent fault that restarts within the hour stays tripped.
    if (pruneRelaunchTimes().length === 0 && existsSync(trippedFlag())) {
      try { unlinkSync(trippedFlag()); } catch { /* ignore */ }
    }

    // The shutdown marker dies here, UNCONDITIONALLY, because the only thing it says is "do not
    // resurrect me" — and we are running, so nobody is being resurrected. It must be cleared by a
    // start rather than by a timer: the supervisor checks the marker BEFORE launching, so it can
    // never be the thing that clears it, which makes "cleared on start" mean exactly "cleared when
    // a person starts the app again". Leaving it behind would suppress a genuine crash recovery
    // weeks later, which is the one failure this whole file exists to prevent.
    if (existsSync(stoppedFlag())) {
      try { unlinkSync(stoppedFlag()); } catch { /* ignore */ }
    }

    if (!armed) return;
    logEvent('startup', `mode=${mode}`, 'none', 'watching');

    // GPU-process crash is an app-level event (not per-webContents). WebGPU device loss is the classic
    // silent show-killer — and it used to be answered with an IMMEDIATE relaunch, because nothing in the
    // renderer could come back from it.
    //
    // ⚠ RECOVER IN PLACE FIRST; RELAUNCH ONLY IF THAT FAILS. Every GPU user now rebuilds itself after a
    // crash, measured one by one on 2026-10-24 (Browser.crashGpuProcess, twice in a row, broadcast):
    // the LED sampler in ~0.5 s, projector outputs (reload), MP4, HAP-Q/Alpha, shaders, text, the three
    // tracking overlays, Spout, NDI and the 3D view. A relaunch costs a cold start — every decoder,
    // every projector window, the boot gate — where in-place recovery holds the last frame for half a
    // second. So the crash is LOGGED here, and the relaunch is left to the detectors that see a recovery
    // that did not happen: 'gpu-device-lost' (the LED sampler still lost after 15 s), render-stall and
    // output-down. See plans/battle-test-v0.33.8.md, Phase 7.
    if (cfg.crashRecovery) {
      app.on('child-process-gone', (_e, details) => {
        if (details?.type === 'GPU' && details?.reason !== 'clean-exit') {
          logEvent('gpu-gone', `reason=${details?.reason ?? 'unknown'}`, 'none', 'recovering in place — relaunch only if the LED sampler is still lost after 15s');
        }
      });
    }

    healthTimer = setInterval(healthTick, 1000);
  } catch (e) {
    console.error('[watchdog] start failed', e);
  }
}

// Attach the per-window crash/hang detectors. Called from createWindow with the main window.
export function attach(win: BrowserWindow): void {
  if (!armed || !cfg.crashRecovery) return;
  try {
    win.webContents.on('render-process-gone', (_e, details) => {
      const reason = details?.reason ?? 'unknown';
      if (reason === 'clean-exit') return; // an intentional teardown, not a crash
      maybeRelaunch('render-process-gone', `reason=${reason}`);
    });
    // 'unresponsive' can flap (a long GC pause), so give it a grace window before acting; 'responsive'
    // cancels it. This catches main-thread hangs the render-stall heartbeat may be slower to notice.
    let hangTimer: ReturnType<typeof setTimeout> | null = null;
    win.on('unresponsive', () => {
      if (hangTimer) return;
      hangTimer = setTimeout(() => maybeRelaunch('unresponsive', `unresponsive ${cfg.renderStallSec}s`), cfg.renderStallSec * 1000);
    });
    win.on('responsive', () => { if (hangTimer) { clearTimeout(hangTimer); hangTimer = null; } });
  } catch (e) {
    console.error('[watchdog] attach failed', e);
  }
}

export function stop(): void {
  if (healthTimer) { clearInterval(healthTimer); healthTimer = null; }
  if (deferTimer) { clearTimeout(deferTimer); deferTimer = null; } // never fire a paced relaunch after a clean quit
}

// ─── Health feeds (called from the existing 1 Hz stat plumbing in ipc.ts) ─────────────────────────

export function noteEngineStats(stats: OutputStats | null): void {
  const fps = stats?.fps ?? 0;
  // THE LOG'S EDGE DETECTION RUNS IN EVERY MODE — deliberately ahead of the `armed` guard below.
  //
  // The watchdog only arms in broadcast with the unattended pref on, so everything past this point is
  // invisible in the editor. But "Art-Net stopped" is the most show-critical event there is and an
  // operator wants it recorded wherever it happens, not only on an unattended machine. Nothing in the
  // app logged it at all before: the watchdog tracked outputDownSince privately and never said so.
  noteOutputEdge(fps, stats?.universes ?? 0);
  if (!armed) return;
  if (fps > 0) { everUp = true; outputDownSince = null; }
  else if (everUp && outputDownSince === null) outputDownSince = Date.now();
}

// ─── Output up/down, for the machine log ──────────────────────────────────────────────────────
// EDGES, NOT SAMPLES: the stats arrive at 1 Hz and logging each one would write 86,400 lines a day
// that say nothing. Only a transition is recorded.
//
// Down is debounced, up is not. A single missed tick is a hiccup, not an outage — publishing it would
// make the log flap and teach the reader to ignore the very event it exists for — so a stop must hold
// for DOWN_TICKS before it is called one. Recovery is the opposite: it is unambiguous the instant it
// happens, and its record carries how long the gap actually was (measured from the FIRST zero tick,
// not from when we decided to believe it).
const DOWN_TICKS = 3;
let logEverUp = false;      // output has been live at least once — "down" means it died, not that it was never configured
let zeroTicks = 0;
let firstZeroAt = 0;
let loggedDown = false;

function noteOutputEdge(fps: number, universes: number): void {
  if (fps > 0) {
    if (loggedDown) {
      logger.log('warn', 'output', 'output.up', {
        downSec: Math.round((Date.now() - firstZeroAt) / 1000),
        fps: Math.round(fps),
        universes,
      });
    } else if (!logEverUp) {
      logger.log('info', 'output', 'output.up', { first: true, fps: Math.round(fps), universes });
    }
    logEverUp = true;
    loggedDown = false;
    zeroTicks = 0;
    return;
  }
  if (!logEverUp || loggedDown) return; // never started, or already reported
  if (zeroTicks === 0) firstZeroAt = Date.now();
  if (++zeroTicks < DOWN_TICKS) return;
  loggedDown = true;
  logger.log('error', 'output', 'output.down', { afterSec: Math.round((Date.now() - firstZeroAt) / 1000) });
}

// The payload is unused — its mere arrival is the heartbeat that the renderer frame loop is alive.
export function noteRenderStats(stats?: { gpuDeviceLost?: boolean }): void {
  if (!armed) return;
  lastRenderAt = Date.now();
  // The heartbeat keeps beating through a lost GPU device — that is exactly why it went unnoticed —
  // so the renderer reports the loss on it, and the health tick decides how long to wait for the
  // in-process rebuild (frameEngine.recoverFromDeviceLoss) before relaunching.
  if (stats?.gpuDeviceLost) { if (gpuLostSince === null) gpuLostSince = Date.now(); } else gpuLostSince = null;
  awaitingFirstBeat = false; // the renderer painted: from here the tighter render-stall window applies
}

/**
 * The document finished loading — start the clock on its FIRST heartbeat.
 *
 * This is the fix for the blind spot. `render-stall` is gated on `lastRenderAt > 0`, and that value
 * only ever came from a heartbeat, which only ever comes from a mounted App. So a renderer that threw
 * on its very first render — a poisoned project file, i.e. the exact class of bug that ships — never
 * armed the one detector that could have seen it, and the install sat dead and silent forever.
 * Seeding the clock at 'did-finish-load' (which ALWAYS fires; main/index.ts already leans on that for
 * the reveal backstop) means a renderer that never paints stalls like one that stopped painting.
 *
 * This is belt to the fault reporter's braces, and it is the half that still works when the boundary,
 * the reporter or the preload bridge is itself what broke.
 */
export function noteRendererUp(): void {
  if (!armed) return;
  lastRenderAt = Date.now();
  awaitingFirstBeat = true;
}

/**
 * An uncaught renderer error, forwarded from ipc.ts. `from` is the SENDER's identity, not the
 * fault's self-description: a projector or docs window shares this channel and must never be able to
 * relaunch the show.
 */
export function noteRendererFault(f: RendererFault, from: 'main' | 'aux'): void {
  try {
    const who = `${from}/${f?.window ?? '?'}:${f?.scope ?? '?'}${f?.pluginId ? '/' + f.pluginId : ''}`;
    const when = f?.beforeFirstPaint ? ' (before first paint)' : '';
    // ALWAYS audit, even unarmed. With the watchdog off — the default, and every editor install —
    // this JSONL log in userData is the only durable record that the app white-screened at all.
    logEvent('renderer-fault', `${who}${when} ${f?.message ?? ''}`.trim(), 'none', 'reported');
    if (!armed || !cfg.crashRecovery) return;
    if (from !== 'main') return;        // a projector/docs fault is auditable, not a show failure
    // A CONTAINED region is not a dead show: the shell's panel boundaries keep Stage and the wire
    // running, and relaunching an operator's editor because one panel card appeared is its own kind
    // of unattended failure. Only a fault that took the root (or Stage, the frame source) is one.
    if (f?.scope !== 'root' && f?.scope !== 'stage') return;
    maybeRelaunch('renderer-fault', `${f.scope}: ${f.message ?? 'uncaught renderer error'}`);
  } catch (e) {
    console.error('[watchdog] noteRendererFault failed', e);
  }
}

// ─── Detection ────────────────────────────────────────────────────────────────────────────────

function healthTick(): void {
  if (!armed || relaunching) return;
  try {
    const now = Date.now();
    // Frozen render loop: the tick stopped pushing heartbeats. Catches WebGPU/JS stalls inside the
    // compositor that never fire 'unresponsive' (e.g. a device-lost spin) — AND, since noteRendererUp
    // seeds the clock at did-finish-load, a renderer that threw on its first render and so never
    // produced a beat at all. Those two deserve different patience, hence the boot grace.
    const stallMs = (awaitingFirstBeat ? Math.max(cfg.renderStallSec, BOOT_GRACE_FLOOR_SEC) : cfg.renderStallSec) * 1000;
    if (cfg.crashRecovery && lastRenderAt > 0 && now - lastRenderAt > stallMs) {
      const secs = Math.round((now - lastRenderAt) / 1000);
      maybeRelaunch('render-stall', awaitingFirstBeat
        ? `no first render heartbeat ${secs}s after load (boot grace ${Math.round(stallMs / 1000)}s)`
        : `no render heartbeat ${secs}s`);
      return;
    }
    // A lost GPU device the renderer could not rebuild. The engine retries on its own (250 ms → 5 s
    // backoff) and normally recovers in well under a second; still lost after GPU_LOST_RELAUNCH_SEC
    // means it will not, and a frozen picture is all the venue gets until something restarts us.
    if (cfg.crashRecovery && gpuLostSince !== null && now - gpuLostSince > GPU_LOST_RELAUNCH_SEC * 1000) {
      maybeRelaunch('gpu-device-lost', `LED sampler GPU device lost ${Math.round((now - gpuLostSince) / 1000)}s, not rebuilt`);
      return;
    }
    // Sustained output loss after the wire was live. Keep-alive means the native pacer holds fps > 0
    // through a mere renderer stall, so this fires only on genuine engine/socket death.
    if (outputDownSince !== null && now - outputDownSince > cfg.outputDownSec * 1000) {
      maybeRelaunch('output-down', `output down ${Math.round((now - outputDownSince) / 1000)}s`);
    }
  } catch (e) {
    console.error('[watchdog] healthTick failed', e);
  }
}

// ─── Recovery + circuit breaker ─────────────────────────────────────────────────────────────────

function maybeRelaunch(trigger: string, detail: string): void {
  if (relaunching) return;
  try {
    // Refuse ONCE per process, not once per detection. healthTick re-fires render-stall EVERY SECOND
    // for as long as the fault persists, and a tripped breaker is by definition a fault that persists
    // — so logging each refusal appended a JSONL line per second, forever, and pushed a WATCHDOG_EVENT
    // to Preferences and the tablet metrics stream at the same rate. Found by running the real thing:
    // a poisoned renderer in broadcast tripped the breaker and then wrote 1 Hz of `skipped-tripped`
    // into a log that is only ever trimmed at BOOT — and a tripped install does not boot again. This
    // is the same trap the pacing branch below already guards with `if (deferTimer) return`.
    if (existsSync(trippedFlag())) {
      if (!trippedNoted) { trippedNoted = true; logEvent(trigger, detail, 'skipped-tripped', 'breaker engaged'); }
      return;
    }
    const recent = pruneRelaunchTimes();
    if (recent.length >= cfg.maxRelaunchesPerHour) {
      try { writeFileSync(trippedFlag(), new Date().toISOString(), 'utf-8'); } catch { /* ignore */ }
      // The trip itself is the record; the refusals that follow it in THIS process add nothing.
      trippedNoted = true;
      logEvent(trigger, `${detail}; ${recent.length} relaunches/h`, 'tripped', 'circuit breaker — giving up');
      return;
    }
    // Pace back-to-back relaunches by minRelaunchGapSec. The FIRST relaunch after a stable run has no
    // recent timestamp → gap check passes → instant recovery. Only a 2nd+ relaunch inside the gap is
    // paced, and we DEFER (not drop) so a one-shot crash trigger still recovers once the gap elapses.
    // Persisted relaunch times mean the gap is honored across processes (the crash-loop case), and the
    // `if (deferTimer) return` guard logs the pacing decision exactly ONCE per window (healthTick re-fires
    // render-stall every second — logging on each would flood the audit log + tablet view).
    const gapMs = Math.max(0, (cfg.minRelaunchGapSec ?? 0) * 1000);
    if (gapMs > 0 && recent.length > 0) {
      const last = Math.max(...recent);
      const wait = last + gapMs - Date.now();
      if (wait > 0) {
        if (deferTimer) return; // already pacing — do not stack a timer or re-log
        logEvent(trigger, detail, 'skipped-debounce', `pacing ${Math.round(wait / 1000)}s (gap ${cfg.minRelaunchGapSec}s)`);
        deferTimer = setTimeout(() => { deferTimer = null; maybeRelaunch(trigger, `${detail} (deferred)`); }, wait + 50);
        return;
      }
    }
    relaunching = true;
    recent.push(Date.now());
    saveRelaunchTimes(recent);
    logEvent(trigger, detail, 'relaunch', 'ok');

    // ONE relaunch argv builder for the whole app (runProfile.relaunchArgs): re-passes the app path
    // when unpacked, and carries --built-renderer so the successor does not inherit a dev-server URL
    // whose server this exit is about to kill. Carry the current project forward on top of it.
    const args = relaunchArgs();
    args.push('--broadcast');
    if (project) args.push(`--project=${project}`);
    console.log('[watchdog] relaunch →', trigger, detail);
    try { app.releaseSingleInstanceLock(); } catch { /* ignore */ } // let the fresh process reclaim the lock
    // The self-heal path exits without before-quit, and it is the one an unattended machine takes
    // most often — so this is precisely where a missing end marker would hurt.
    logger.shutdown('relaunch', { trigger });
    // …and where a segfault on the way out would hurt most, too. app.exit() runs neither quit event,
    // so the main plugins get their teardown here or not at all — and the audio plugin's is the one
    // that keeps the JUCE engine from being destroyed by a static destructor at process exit. A
    // self-heal that crashes instead of exiting is a relaunch the supervisor has to guess about.
    deactivateMainPlugins();
    app.relaunch({ args });
    app.exit(0);
  } catch (e) {
    console.error('[watchdog] relaunch failed', e);
    relaunching = false;
  }
}

// ─── Persistent event log (JSONL, tail-on-boot so the previous run's "why" survives the relaunch) ──

function logEvent(trigger: string, detail: string, action: string, outcome: string): WatchdogEvent {
  const e: WatchdogEvent = { ts: Date.now(), mode, project, trigger, detail, action, outcome };
  ring.push(e);
  if (ring.length > RING_CAP) ring = ring.slice(-RING_CAP);
  try { appendFileSync(logFile(), JSON.stringify(e) + '\n', 'utf-8'); } catch { /* ignore */ }
  try { onEvent?.(e); } catch { /* ignore */ }
  return e;
}

function loadRing(): void {
  try {
    const lines = readFileSync(logFile(), 'utf-8').split('\n').filter(Boolean);
    const tail = lines.slice(-RING_CAP);
    ring = tail
      .map((l) => { try { return JSON.parse(l) as WatchdogEvent; } catch { return null; } })
      .filter((x): x is WatchdogEvent => !!x);
    if (lines.length > LOG_TRIM_AT) { try { writeFileSync(logFile(), tail.join('\n') + '\n', 'utf-8'); } catch { /* ignore */ } }
  } catch { ring = []; }
}

// Relaunch timestamps persist across processes so the breaker survives a crash loop.
function loadRelaunchTimes(): number[] {
  try {
    const s = JSON.parse(readFileSync(stateFile(), 'utf-8')) as { relaunches?: number[] };
    return Array.isArray(s.relaunches) ? s.relaunches : [];
  } catch { return []; }
}
function saveRelaunchTimes(times: number[]): void {
  try { writeFileSync(stateFile(), JSON.stringify({ relaunches: times }), 'utf-8'); } catch { /* ignore */ }
}
function pruneRelaunchTimes(): number[] {
  const cutoff = Date.now() - HOUR_MS;
  return loadRelaunchTimes().filter((t) => t > cutoff);
}

// ─── Status + audit surface ─────────────────────────────────────────────────────────────────────

/** Armed this process (cheap — status() also shells out to schtasks). editorRecovery stands down for it. */
export function isArmed(): boolean { return armed; }

export function status(): WatchdogStatus {
  return {
    enabled: armed,
    tripped: existsSync(trippedFlag()),
    relaunchesLastHour: pruneRelaunchTimes().length,
    taskInstalled: isTaskInstalled(),
    recent: [...ring].reverse().slice(0, 50),
  };
}

// The app is being quit ON PURPOSE — stand Tier-2 down and write it into the audit log, so a venue
// that comes in to a dark install reads "the operator stopped it at 19:04" instead of a silence that
// looks exactly like a machine that died.
//
// Called from the ONE teardown path in main/index.ts (`will-quit` → shutdownSubsystems('quit')), so
// every deliberate exit is covered — tray, hotkey, window close, and the show-control remote — while
// the relaunch paths, which go through `app.exit()` and skip both quit events, are not. That split
// is the whole design: a relaunch WANTS to come back.
export function noteDeliberateShutdown(detail: string): void {
  try { writeFileSync(stoppedFlag(), new Date().toISOString(), 'utf-8'); } catch { /* ignore */ }
  // Logged even when the watchdog is disarmed: on any install this line is the durable record of why
  // the app is not running, and it costs nothing.
  try { logEvent('shutdown', detail, 'stopped', 'deliberate — the OS supervisor will stand down'); }
  catch { /* ignore */ }
}

export function recentEvents(n = 20): WatchdogEvent[] {
  return [...ring].reverse().slice(0, n);
}

export function setEventListener(cb: ((e: WatchdogEvent) => void) | null): void {
  onEvent = cb;
}

// ─── Tier-2 OS supervisor (Windows Scheduled Task) ────────────────────────────────────────────────

function scriptsDir(): string {
  const packaged = join(process.resourcesPath || '', 'scripts');
  if (app.isPackaged && existsSync(packaged)) return packaged;
  return join(app.getAppPath(), 'scripts');
}

function isTaskInstalled(): boolean {
  if (process.platform !== 'win32') return false;
  try { execFileSync('schtasks', ['/query', '/tn', TASK_NAME], { stdio: 'ignore' }); return true; }
  catch { return false; }
}

// The .ps1 self-elevates (re-launches itself via RunAs) — registering a logon+repeat task needs admin.
// We just spawn it detached and return; the UAC prompt is the user's to approve.
function runTaskScript(name: string, extraArgs: string[]): { ok: boolean; message: string } {
  if (process.platform !== 'win32') return { ok: false, message: 'The OS watchdog task is Windows-only.' };
  try {
    const script = join(scriptsDir(), name);
    if (!existsSync(script)) return { ok: false, message: `Script not found: ${script}` };
    spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...extraArgs],
      { detached: true, stdio: 'ignore' }).unref();
    return { ok: true, message: 'Approve the elevation prompt to update the ArtLux Watchdog task.' };
  } catch (e) {
    return { ok: false, message: String((e as Error)?.message ?? e) };
  }
}

export function installTask(): { ok: boolean; message: string } {
  return runTaskScript('install-watchdog-task.ps1', ['-Exe', process.execPath, '-Project', project || '', '-TaskName', TASK_NAME]);
}

export function uninstallTask(): { ok: boolean; message: string } {
  // Uninstalling is also the operator's "clean up + reset" — clear a tripped breaker so a future
  // re-enable starts fresh.
  try { if (existsSync(trippedFlag())) unlinkSync(trippedFlag()); } catch { /* ignore */ }
  return runTaskScript('uninstall-watchdog-task.ps1', ['-TaskName', TASK_NAME]);
}
