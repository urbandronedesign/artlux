// Shared types for the show-control plugin. Platform-neutral (no node:* / no react) so both the
// main and renderer halves import them. The wire protocol between the served tablet PWA and the app
// is JSON over HTTP+SSE (see server.ts); these are the payload shapes.

import type { Recurring } from './recurrence';
import type { TabletSectionView } from './tabletExt';
export type { TabletSectionView, TabletControl, TabletLevel } from './tabletExt';
export type { Recurring, RepeatMode } from './recurrence';

// ─── Commands the tablet / scheduler send into the show engine ────────────────────────────────
// Each maps 1:1 onto an existing renderer service call in dispatch.ts (parity with oscController).
export type ShowCommand =
  | { kind: 'recallScene'; ref: string }                 // cueBus.requestRecall (scene id or name)
  | { kind: 'fireCue'; ref: string }                     // cueBus.requestFireCue (cue id or name)
  | { kind: 'fireColumn'; bank: string; col: number }    // cueBus.requestFireColumn (0-based col)
  | { kind: 'transport'; action: 'play' | 'pause' | 'stop' | 'seek' | 'loop'; sec?: number; loopOn?: boolean }
  | { kind: 'triggerTransition'; id: string }            // timeline.triggerSmTransition (manual FSM edge)
  | { kind: 'enterState'; id: string }                   // timeline.enterSmState (jump to a state)
  | { kind: 'setFsmEnabled'; on: boolean }               // App state: StateMachine.enabled
  // ── Maintenance, handled by another plugin (see commandExt.ts) ──
  // Not a show action, but it belongs in this union so it inherits the scheduler AND the tablet for
  // free: ScheduleEntry.action is any ShowCommand and POST /command forwards any kind. A nightly
  // { time: '04:00', action: { kind: 'recalibrate', mode: 'check' } } needs no new plumbing at all.
  | { kind: 'recalibrate'; surfaceId?: string; mode: 'check' | 'full' }
  | { kind: 'calibRevert'; surfaceId: string }           // roll back the last applied calibration
  // A press on a plugin's own tablet tab (tabletExt.ts) — the section owns what `control` / `value` mean.
  | { kind: 'ext'; section: string; control: string; value?: string | number | boolean };

// ─── Snapshot: the show model the tablet renders its buttons from ─────────────────────────────
export interface SnapScene { id: string; name: string; accent?: string }
export interface SnapCue { id: string; name: string; row: number; col: number; color?: string }
export interface SnapBank {
  id: string; name: string; rows: number; cols: number;
  cues: SnapCue[]; sceneCells: { col: number; sceneId: string }[];
}
export interface SnapState { id: string; name: string; sceneId?: string }
export interface SnapTransition { id: string; from: string; to: string; manual: boolean }
export interface SnapFsm {
  enabled: boolean;
  initialStateId: string | null;
  states: SnapState[];
  transitions: SnapTransition[];
}
export interface ShowSnapshot {
  scenes: SnapScene[];
  banks: SnapBank[];
  fsm: SnapFsm;
  schedule: ScheduleEntry[];
  projectName: string;
  /** Plugins' own tablet tabs (tabletExt.ts) — absent when none has anything to show. */
  ext?: TabletSectionView[];
}

// ─── Live status pushed at a throttled rate ───────────────────────────────────────────────────
export interface ShowStatus {
  playing: boolean;
  playhead: number;
  duration: number;
  currentStateId: string | null;
  stateElapsedSec: number;
  activeSceneId: string | null;
  lastFiredTransitionId: string | null; // pulses; the client flashes the edge
  // THE SHOW IS LOADING, NOT STOPPED. On a cold project open (launch, a watchdog relaunch, the
  // playlist's next show) the host holds the state machine until the opening content is decoded. That
  // reads as `playing:false` + `currentStateId:null` — identical to a show an operator stopped — so
  // without this the tablet would say STOPPED through a preload and an operator would press GO over a
  // gate that was about to open by itself. `bootPending` = items still outstanding.
  booting?: boolean;
  bootPending?: number;
  // THE STATE FINISHED AND THE SHOW IS STILL RUNNING. The current state's timeline is holding its last
  // frame (Timeline.holdAtEnd) waiting for a trigger, so the transport reports `playing: true` with a
  // FROZEN playhead — which, on a tablet at the back of a room, is exactly what a hung show looks
  // like. It is the opposite problem to `booting` above and needs the same answer: say which it is.
  held?: boolean;
  ts: number;
}

// ─── In-project schedule (persisted in ProjectData.schedule) ──────────────────────────────────
// Fires a ShowCommand at a wall-clock time on a repeating scheme, within the loaded project. Ticked
// renderer-side (this app disables renderer timer throttling), so it runs in broadcast too.
// The scheme (`repeat` / `date`, plus the legacy `days`) lives in recurrence.ts and is SHARED with
// the playlist below — one meaning of "every Monday", evaluated by one function, in both layers.
export interface ScheduleEntry extends Recurring {
  id: string;
  enabled: boolean;
  time: string;       // "HH:MM" 24h local
  days: number[];     // 0=Sun … 6=Sat; empty = every day (weekly scheme)
  action: ShowCommand;
  name?: string;
}

// ─── Machine-global project playlist (userData sidecar; survives relaunch) ────────────────────
// Time-of-day switching of the WHOLE loaded project via relaunch-per-project (robust: clean process
// each switch). Resolved + armed in main; see playlist.ts / scheduler.ts.
export interface PlaylistEntry extends Recurring {
  id: string;
  enabled: boolean;
  projectPath: string; // absolute .artlux file (portable folders resolve to <folder>/project.artlux)
  time: string;        // "HH:MM"
  days: number[];      // 0..6; empty = every day (weekly scheme)
  name?: string;
}
export interface Playlist {
  enabled: boolean;
  folder?: string;     // last-scanned folder (convenience for the tablet UI)
  entries: PlaylistEntry[];
}
export interface PlaylistStatus {
  currentPath: string | null;  // the project loaded now (from --project=)
  nextPath: string | null;     // the next scheduled project
  // WHEN, said the way a human reads it ("today 18:00", "Mon 09:00", "2026-09-20 10:00"). It used to
  // be a bare "HH:MM", which on a list mixing daily / weekly / one-off entries cannot be read at all.
  nextAt: string | null;
  nextAtMs: number | null;     // the same instant, for a client that wants to count down
}

// A project discovered by scanning a folder (recursively — `rel` is the sub-path it was found under,
// '' at the scan root, and is what disambiguates the four projects all named "Main" in a venue tree).
export interface ProjectInfo { path: string; name: string; isFolder: boolean; rel: string }

// The outcome of one scan. `truncated` is not cosmetic: a silently-capped scan of a big drive looks
// exactly like "that project isn't there", which is the worst thing a project picker can say.
export interface ScanResult { root: string; projects: ProjectInfo[]; truncated: boolean }

// ─── Metrics (the Grafana series, delivered natively) ─────────────────────────────────────────
export interface EngineMetrics { fps: number; pps: number; universes: number; up: boolean }
export interface RenderMetrics { fps: number; frameP99: number; workP99: number; longFrames: number }
export interface SystemMetrics {
  cpuPct: number;
  rssMB: number;
  heapMB: number;
  eventLoopLagP50Ms: number;
  eventLoopLagP99Ms: number;
}
// A trimmed watchdog self-heal record (core main owns the full WatchdogEvent; we carry only what the
// tablet audit strip shows). Most-recent-first.
export interface WatchdogEventLite { ts: number; trigger: string; action: string; detail: string; outcome: string }
export interface MetricsSnapshot {
  engine: EngineMetrics | null;
  render: RenderMetrics | null; // renderer frame-time (from perfMonitor via the main window)
  system: SystemMetrics;
  watchdog?: WatchdogEventLite[]; // recent unattended self-heal events (audit surface)
  mode: string;     // editor | broadcast | headless
  version: string;
  ts: number;
}

// ─── Devices + config ─────────────────────────────────────────────────────────────────────────
export interface DeviceInfo { id: string; name: string; pairedAt: number; connected: boolean }
// Plugin-private settings persisted under AppSettings.plugins['show-control'].
export interface ShowControlSettings { enabled?: boolean; port?: number }

// LAN info the settings/panel show so an operator can point a tablet at the app.
//
// ONE ENTRY PER ADAPTER, NAMED. This was a bare `urls: string[]` and the panel built its QR from
// urls[0], so on a machine with Wi-Fi + Ethernet (or a VPN, or a Hyper-V switch) the one code on
// screen pointed at whichever adapter Windows happened to enumerate first. On the owner's machine
// that was "VPN Ecole", which no tablet in the room could reach, and nothing on screen said so.
// `kind` lets the panel put real adapters first; link-local (169.254/16) is dropped server-side
// because no tablet can ever reach it.
export interface LanAdapter {
  name: string;                     // the OS interface name ("Wi-Fi", "Ethernet 2", "VPN Ecole")
  address: string;                  // IPv4
  url: string;                      // http://address:port, no PIN
  kind: 'physical' | 'virtual';     // virtual = VPN / VM switch / tunnel, by interface name
}
export interface LanInfo {
  adapters: LanAdapter[];           // physical first, then virtual; stable order (by name) inside each
  urls: string[];                   // = adapters.map(a => a.url), kept for any reader of the old shape
  port: number;
  pin: string;
  enabled: boolean;
}

// ─── SSE server → client events ───────────────────────────────────────────────────────────────
export type ServerEvent =
  | { t: 'hello'; locked: boolean; mode: string }
  | { t: 'snapshot'; snapshot: ShowSnapshot }
  | { t: 'status'; status: ShowStatus }
  | { t: 'metrics'; metrics: MetricsSnapshot }
  | { t: 'playlist'; playlist: Playlist; status: PlaylistStatus }
  // The projects this machine can load. Streamed (not fetched on demand) because the tablet's project
  // list used to live only in a local variable: leaving the tab, or any reconnect, emptied it, and the
  // operator had to retype a folder path on a touch keyboard to get it back.
  | { t: 'projects'; scan: ScanResult }
  | { t: 'devices'; devices: DeviceInfo[] }
  | { t: 'locked'; locked: boolean }
  // A tablet press the app refused, and why (a plugin section's action — tabletExt). Shown once, then gone.
  | { t: 'notice'; text: string };

// Default UDP-free control port for the PWA (distinct from OSC 10000 / metrics 9464).
export const DEFAULT_PORT = 8788;
