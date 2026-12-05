// show-control — main-process activation. Owns the embedded HTTP/SSE tablet server, the PIN/token
// auth store, the machine-global project-playlist scheduler (relaunch-per-project), and the metrics
// assembler. Talks to its renderer half over the generic plugin bridge:
//   renderer → main : configure (start/stop server), snapshot, status, engine metrics, set-lock, revoke
//   main → renderer : command (tablet/scheduler → show engine), set-schedule (tablet edited schedule)
//   handle          : lan-info, regen-pin, devices  (for the operator panel / settings)
// The playlist scheduler runs regardless of the tablet server (unattended broadcast must work even
// with the remote disabled). Everything graceful-degrades: a failed server bind logs and disables.

import { app } from 'electron';
import type { MainPlugin, MainPluginContext } from '@artlux/sdk/main';
import * as server from './server';
import * as scheduler from './scheduler';
import * as metricsSampler from './metricsSampler';
import * as auth from './auth';
import * as playlistStore from './playlist';
import * as projectScanner from './projectScanner';
import type { EngineMetrics, Playlist, RenderMetrics, ShowCommand, ShowSnapshot, ShowStatus, WatchdogEventLite } from './types';

let lastEngine: EngineMetrics | null = null;
let lastRender: RenderMetrics | null = null;
let lastWatchdog: WatchdogEventLite[] = [];
let metricsTimer: ReturnType<typeof setInterval> | null = null;

export const plugin: MainPlugin = {
  manifest: { id: 'show-control', name: 'Show Control', version: '0.0.0' },

  activate(ctx: MainPluginContext): void {
    const { ipc } = ctx;
    metricsSampler.start();

    // The command path the tablet + scheduler feed; forwarded to the renderer which dispatches into
    // cueBus / timeline (marker string 'showctl:command' — verify:plugins single-identity check).
    const handlers: server.ServerHandlers = {
      onCommand: (cmd: ShowCommand) => ipc.send('showctl:command', cmd),
      onPlaylistChanged: () => server.pushPlaylistStatus(scheduler.status()),
      onSchedule: (entries: unknown[]) => ipc.send('showctl:set-schedule', entries),
      // A device opened its SSE stream. Whatever snapshot we cached was replayed to it already; this
      // asks the renderer for the live one, so a cache that is empty (server up before the project
      // loaded) or stale (a window reload we never saw) cannot survive the connection.
      onNeedSnapshot: () => ipc.send('showctl:request-snapshot'),
      // DEFERRED BY A TICK, deliberately. Both of these end the process, and `send()` has only
      // written to the socket — quitting synchronously would tear the server down before the
      // response reached the tablet, so the remote would show a network error for an action that
      // in fact succeeded. 250 ms is far more than a LAN response needs and is invisible to an
      // operator. The quit itself goes through the app's normal path, so main's `will-quit`
      // teardown runs and marks the exit deliberate — without that, the OS watchdog task would
      // start the show again about a minute later (see src/main/watchdog.ts).
      onShutdown: () => { setTimeout(() => { console.log('[show-control] shutdown requested by a remote'); app.quit(); }, 250); },
      onRestart: () => { setTimeout(() => { console.log('[show-control] restart requested by a remote'); scheduler.relaunchSameMode(); }, 250); },
    };

    // Playlist scheduler: pushes current/next status to any connected tablet, and (in broadcast) does
    // the relaunch-per-project switching. Independent of the server toggle.
    scheduler.start((status) => server.pushPlaylistStatus(status));

    // Renderer starts/stops the server with the persisted { enabled, port }.
    ipc.on('showctl:configure', (cfg) => {
      const c = (cfg ?? {}) as { enabled?: boolean; port?: number };
      server.configure({ enabled: !!c.enabled, port: c.port || 8788 }, handlers);
    });

    // Live show data + status pushed up from the renderer → streamed to tablets.
    ipc.on('showctl:snapshot', (snap) => server.pushSnapshot(snap as ShowSnapshot));
    ipc.on('showctl:status', (st) => server.pushStatus(st as ShowStatus));
    ipc.on('showctl:notice', (t) => server.pushNotice(String(t ?? '')));
    ipc.on('showctl:engine-metrics', (e) => { lastEngine = (e ?? null) as EngineMetrics | null; });
    ipc.on('showctl:render-metrics', (r) => { lastRender = (r ?? null) as RenderMetrics | null; });
    ipc.on('showctl:watchdog', (w) => { lastWatchdog = (w ?? []) as WatchdogEventLite[]; });

    // Operator controls (from the app-side panel).
    ipc.on('showctl:set-lock', (v) => server.setLocked(!!v));
    ipc.on('showctl:revoke', (tok) => { auth.revoke(typeof tok === 'string' ? tok : undefined); server.disconnectRevoked(); server.pushDevices(); });

    // ── Desktop operator surface ──────────────────────────────────────────────────────────────
    // The playlist and the metrics assembler live HERE (main), and until now they were reachable only
    // through the tablet's HTTP/SSE stream — so an operator sitting at the machine had no way to see
    // or edit the unattended broadcast schedule. These handles give the renderer's Show context the
    // same data the tablet gets. The in-project SCHEDULE needs nothing here: it is renderer state
    // (ProjectData.schedule) and the panel reaches it through host.show.
    ipc.handle('showctl:playlist-get', () => ({ playlist: playlistStore.getPlaylist(), status: scheduler.status() }));
    ipc.on('showctl:playlist-set', (p) => {
      playlistStore.setPlaylist(p as Playlist);
      server.invalidateScan((p as Playlist)?.folder);
      // Same follow-up the tablet's own save does (server.ServerHandlers.onPlaylistChanged): the
      // scheduler re-reads the store on its next tick, so all that is owed is a status push to any
      // tablet currently watching, so both surfaces agree on "what's next".
      server.pushPlaylistStatus(scheduler.status());
    });
    // Recursive by default (the scanner's own depth/count caps bound it). Returns a ScanResult, so
    // the desktop panel can say "500 found, there are more" instead of silently showing a capped list.
    ipc.handle('showctl:scan', (folder) => {
      const r = projectScanner.scanProjects(String(folder ?? ''));
      server.pushProjects(r);           // this becomes the cached list every connected tablet sees
      return r;
    });
    // Pulled ~1 Hz by the desktop Metrics panel while it is mounted (the tablet gets the same payload
    // pushed over SSE — one assembler, two consumers).
    ipc.handle('showctl:metrics-get', () => ({
      engine: lastEngine, render: lastRender, system: metricsSampler.sample(),
      watchdog: lastWatchdog, mode: metricsSampler.appMode(), version: metricsSampler.appVersion(), ts: Date.now(),
    }));

    // Load a project NOW from the desktop panel (the tablet's POST /playlist/load equivalent). Same
    // relaunch-into-broadcast the scheduler performs, so there is one way to switch project, not two.
    ipc.on('showctl:playlist-load', (path) => { const p = String(path ?? ''); if (p) scheduler.relaunchBroadcast(p); });

    ipc.handle('showctl:lan-info', () => server.lanInfo());
    ipc.handle('showctl:regen-pin', () => { auth.regeneratePin(); return server.lanInfo(); });
    ipc.handle('showctl:devices', () => auth.listDevices());
    ipc.handle('showctl:is-locked', () => server.isLocked());

    // Assemble + stream the metrics snapshot ~1 Hz, but only while a tablet is watching (no cost when
    // unused — the sampler is only read on demand). engine = forwarded from renderer; system = main.
    metricsTimer = setInterval(() => {
      if (!server.hasClients()) return;
      server.pushMetrics({
        engine: lastEngine,
        render: lastRender,
        system: metricsSampler.sample(),
        watchdog: lastWatchdog,
        mode: metricsSampler.appMode(),
        version: metricsSampler.appVersion(),
        ts: Date.now(),
      });
    }, 1000);
  },

  deactivate(): void {
    if (metricsTimer) { clearInterval(metricsTimer); metricsTimer = null; }
    server.close();
    scheduler.stop();
    metricsSampler.stop();
  },

  // Reported on the startup splash. Deliberately says only what is true AT ACTIVATION: the scheduler
  // is running, but the HTTP server binds later, when the renderer pushes { enabled, port } from the
  // project's settings. Claiming "server up" here would be a guess — a failed bind logs its own line.
  status: () => ({ state: 'ok', detail: 'scheduler armed — tablet server binds on config' }),
};
