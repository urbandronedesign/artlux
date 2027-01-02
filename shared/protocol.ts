// Shared IPC contract between the Electron main process and the renderer.
// Imported by both sides so channel names and payload shapes stay in sync.

/** The shared-texture relay channel the engine's film previews arrive on (main enginePreview.ts → plugins/hap). */
export const ENGINE_PREVIEW_CHANNEL = 'engine-preview';

export const IPC = {
  /** Renderer → main: set/refresh the UDP output target. */
  CONFIGURE: 'dmx:configure',
  /** Renderer → main: ship one frame of universe data to transmit. */
  FRAME: 'dmx:frame',
  /** Main → renderer: output connection/health status. */
  STATUS: 'dmx:status',
  /** Main → renderer: native engine throughput stats (~1 Hz). */
  STATS: 'dmx:stats',
  /** Renderer → main: renderer frame-time stats (~1 Hz) → Prometheus (broadcast has no HUD). */
  RENDER_STATS: 'render:stats',
  /**
   * Renderer → main: an uncaught renderer error (render throw, global error, unhandled rejection).
   * The white-screen channel: React 19 unmounts the whole root on a render throw and the PROCESS
   * STAYS ALIVE AND RESPONSIVE, so four of the watchdog's five detectors are blind to it. This is how
   * the renderer tells the only thing that can relaunch it. See docs/WATCHDOG.md → Renderer faults.
   */
  RENDERER_FAULT: 'renderer:fault',
  /** Renderer → main: start/stop Art-Net/sACN input capture. */
  INPUT_CONFIGURE: 'input:configure',
  /** Main → renderer: latest received input universes. */
  INPUT_FRAME: 'input:frame',
  /** Renderer → main (invoke): write a project; opens a Save dialog when no path. */
  PROJECT_SAVE: 'project:save',
  /** Renderer → main (invoke): Open dialog → { path, data }. */
  PROJECT_OPEN: 'project:open',
  /** Renderer → main (invoke): read a project from a known path (recents/headless). */
  PROJECT_LOAD_PATH: 'project:load-path',
  /** Renderer → main (invoke): read ANOTHER project READ-ONLY, for cross-project import.
      Deliberately NOT PROJECT_LOAD_PATH: that one rebuilds the media allowlist, retargets the
      thumbnail cache and pushes a recent — i.e. it makes the project it read "the" project.
      See persistence.peekProject. */
  PROJECT_PEEK: 'project:peek',
  /** Renderer → main (invoke): Open dialog → a read-only peek of the picked project. */
  PROJECT_PEEK_PICK: 'project:peek-pick',
  /** Renderer → main (invoke): export a rig (patch/wiring/routing only). */
  RIG_EXPORT: 'rig:export',
  /** Renderer → main (invoke): import a rig file. */
  RIG_IMPORT: 'rig:import',
  /** Renderer → main (invoke): write named workspaces (saved shell arrangements) to a `.artws` file. */
  WORKSPACE_EXPORT: 'workspace:export',
  /** Renderer → main (invoke): read a `.artws` file back. Main parses JSON and validates NOTHING —
      the model lives in the renderer (services/workspaceStore.ts) and so does every rule about it. */
  WORKSPACE_IMPORT: 'workspace:import',
  /** Renderer → main (invoke): read persisted preferences. */
  PREFS_GET: 'prefs:get',
  /** Renderer → main (invoke): merge + persist preferences. */
  PREFS_SET: 'prefs:set',
  /** Renderer → main (invoke): clamp + persist + apply the main-window UI scale (zoom factor). */
  UI_SCALE_SET: 'ui-scale:set',
  /** Renderer → main (invoke): compute a first-run default UI scale from the primary display. */
  UI_SCALE_DETECT: 'ui-scale:detect',
  /** Renderer → main (invoke): ArtPoll broadcast → discovered Art-Net nodes. */
  ARTNET_DISCOVER: 'artnet:discover',
  // Spout + NDI channels moved to their plugins (carried over the generic 'plugin:spout:*' /
  // 'plugin:ndi:*' bridge).
  /** Renderer → main: enable/disable the OSC UDP listener (external control + LiDAR tracking). */
  OSC_CONFIGURE: 'osc:configure',
  /** Main → renderer: a batch of received OSC messages (one UDP packet → 1+ messages). */
  OSC_MESSAGE: 'osc:message',
  /** Renderer → main: this window has started (true) / stopped (false) listening to OSC_MESSAGE. The
   *  editor always receives it; another window (a panel window's OSC monitor) only while it listens. */
  OSC_TAP: 'osc:tap',
  /** Renderer → main: send one OSC message to a target host:port (send scaffold). */
  OSC_SEND: 'osc:send',
  /** Renderer → main: one frame's OSC-track output — typed messages, each to 1+ host:port (OscOutPacket[]). */
  OSC_SEND_BATCH: 'osc:send-batch',
  /** Renderer → main (invoke): per-destination send health for the OSC tracks (OscSendStatus[]). */
  OSC_SEND_STATUS: 'osc:send-status',
  /** Renderer → main (invoke): list this machine's local IPv4 addresses (for NIC binding). */
  OSC_LOCAL_ADDRS: 'osc:local-addrs',
  // HAP video + CALIB_* channels moved to their plugins (carried over the generic 'plugin:hap:*' /
  // 'plugin:calib:*' bridge).
  /** Renderer → main (invoke): is the NVAPI scanout warp/blend addon available (Quadro/RTX-pro)? */
  NVWARP_AVAILABLE: 'nvwarp:available',
  /** Renderer → main (invoke): push a scanout warp mesh (XYUVRQ) to an Electron display. */
  NVWARP_SET_WARP: 'nvwarp:set-warp',
  /** Renderer → main (invoke): push a scanout intensity/blend map (RGB) to an Electron display. */
  NVWARP_SET_INTENSITY: 'nvwarp:set-intensity',
  /** Renderer → main: clear scanout warp + intensity from an Electron display. */
  NVWARP_CLEAR: 'nvwarp:clear',
  /** Renderer → main (invoke): export projector warp+blend regions as an .mpcdi file (save dialog). */
  MPCDI_EXPORT: 'mpcdi:export',
  /** Renderer → main (invoke): import an .mpcdi file (open dialog) → regions. */
  MPCDI_IMPORT: 'mpcdi:import',
  /** Renderer → main (invoke): the calibration file this machine plays (Prefs.calibrationFile) and its
   *  modification time — how ArtLux Calibrator tells it is older than the calibration it describes. */
  MPCDI_REMEMBERED: 'mpcdi:remembered',
  /** Main → renderer: a native-menu command (save/open/undo/about/…). */
  MENU_ACTION: 'menu:action',
  /** Renderer → main (invoke): app name + version (for About). */
  APP_INFO: 'app:get-info',
  /** Renderer → main: open a URL in the default browser. */
  OPEN_EXTERNAL: 'app:open-external',
  /** Renderer → main: relaunch the app in broadcast mode with the given project path. */
  APP_RELAUNCH_BROADCAST: 'app:relaunch-broadcast',
  /** Renderer → main: relaunch with the calibration profile on/off (`on`, `projectPath`). */
  APP_RELAUNCH_PROFILE: 'app:relaunch-profile',
  /** Renderer → main (invoke): the OTHER app of the suite — its name and, if found, its exe. */
  SUITE_OTHER_APP: 'suite:other-app',
  /** Renderer → main: hand the (saved) project to the other app of the suite and exit (`projectPath`, `exeHint?`). */
  SUITE_OPEN_IN_OTHER: 'suite:open-in-other',
  /** Show renderer → main (invoke): hand an unattended recalibration job to ArtLux Calibrator. */
  SUITE_RECALIBRATE: 'suite:recalibrate',
  /** Calibrator renderer → main: the job is done (or failed) — hand the machine back to ArtLux Show. */
  SUITE_HAND_BACK: 'suite:hand-back',
  /** Renderer → main (invoke): current watchdog status + recent self-heal events. */
  WATCHDOG_STATUS: 'watchdog:status',
  /** Renderer → main (invoke): install the Tier-2 OS supervisor (Windows Scheduled Task). */
  WATCHDOG_INSTALL_TASK: 'watchdog:install-task',
  /** Renderer → main (invoke): remove the Tier-2 OS supervisor task. */
  WATCHDOG_UNINSTALL_TASK: 'watchdog:uninstall-task',
  /** Main → renderer: a watchdog detection/recovery event (live push for the audit UI). */
  WATCHDOG_EVENT: 'watchdog:event',
  /** Renderer → main: a window/role command from the custom title bar (minimize, close, reload, …). */
  WINDOW_COMMAND: 'window:command',
  /** Renderer → main (invoke): is the main window currently maximized? */
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  /** Main → renderer: the main window's maximized state changed (toggle the restore/maximize icon). */
  WINDOW_MAXIMIZE_CHANGED: 'window:maximize-changed',
  /** Renderer → main: check GitHub for a newer release. */
  UPDATE_CHECK: 'update:check',
  /** Renderer → main: user accepted — download the available update. */
  UPDATE_DOWNLOAD: 'update:download',
  /** Renderer → main: user accepted — quit and install the downloaded update. */
  UPDATE_INSTALL: 'update:install',
  /** Main → renderer: auto-update lifecycle events. */
  UPDATE_EVENT: 'update:event',
  /** Renderer → main (invoke): pick a GLB/glTF venue model → absolute path. */
  SCENE_PICK_MODEL: 'scene:pick-model',
  // P3 (plans/engine-p-pbr-hdri.md): an HDRI environment — pick a .hdr / .exr; the prefiltered atlas cache (main).
  SCENE_PICK_ENV: 'scene:pick-env',
  SCENE_ENV_ATLAS_GET: 'scene:env-atlas-get',
  SCENE_ENV_ATLAS_PUT: 'scene:env-atlas-put',
  /** Renderer → main (invoke): read a model file's bytes by path. */
  SCENE_READ_MODEL: 'scene:read-model',
  /** G1-2 (plans/engine-g-gaussian-splats.md): whether a picked file is a Gaussian-splat capture (main/splatCache.ts). */
  SPLAT_IS: 'splat:is',
  /** G1-2: a splat capture's .alsplat cache — made by the engine now if missing or stale — and its count / bounds. */
  SPLAT_PREPARE: 'splat:prepare',
  /** G1-2: a cache's point preview (x y z f32 + RGBA8 each) for the editor's 3D view. */
  SPLAT_PREVIEW: 'splat:preview',
  SPLAT_EDITOR_CUT: 'splat:editor-cut',
  SPLAT_EDITOR_PLAN: 'splat:editor-plan',
  SPLAT_SAVE_STREAM: 'splat:save-stream',
  SPLAT_READY: 'splat:ready',
  /** Renderer → main (invoke): export a native .blend to .glb with Blender (main/blendImport.ts). */
  BLEND_CONVERT: 'blend:convert',
  /** Renderer → main: the full list of .blend sources in the scene, to watch for saves. */
  BLEND_WATCH: 'blend:watch',
  /** Renderer → main (invoke): the Blender executable this machine would use, or null. */
  BLEND_FIND: 'blend:find',
  /** Main → renderer: a watched .blend was saved and is being re-exported (its source path). */
  BLEND_UPDATING: 'blend:updating',
  /** Main → renderer: a re-export finished — `BlendConvertResult & { source }`. */
  BLEND_UPDATED: 'blend:updated',
  /** Renderer → main (invoke): read any file's bytes by path (e.g. timeline MP4s). */
  READ_FILE: 'app:read-file',
  /**
   * Renderer → main: the boot gate just armed — log the READ_FILE byte counter and reset it, so one
   * cold open's whole-file I/O is attributable to THAT open (metric D of the preload plan). Purely
   * diagnostic; a missed send only smears the next open's numbers, never behaviour.
   */
  PERF_OPEN_ARMED: 'perf:open-armed',
  /** Renderer → main (invoke): list the in-app docs tree (example sets + tutorials + user guide). */
  DOCS_LIST: 'docs:list',
  /** Renderer → main (invoke): every heading-sized slice of the shipped docs, for in-app search. */
  DOCS_SEARCH_INDEX: 'docs:search-index',
  /** Renderer → main (invoke): read one doc's markdown by tree id → { markdown, dir }. */
  DOCS_READ: 'docs:read',
  /** Renderer → main (invoke): read a sibling image referenced by a doc (validated) → { mime, data }. */
  DOCS_READ_ASSET: 'docs:read-asset',
  /** Renderer → main: open (or focus) the detached Docs window, optionally at a doc id. */
  DOCS_OPEN_WINDOW: 'docs:open-window',
  /** Renderer → main: open (or focus) a detachable panel in its own window (E5/W5, main/panelWindows.ts). */
  PANEL_WINDOW_OPEN: 'panel-window:open',
  /** Panel window → main (invoke): this window's anchor panel and its saved dock tree (W5b-2). */
  PANEL_WINDOW_STATE: 'panel-window:state',
  /** Panel window → main: its dock tree changed (persisted per anchor; tells main which panels it holds). */
  PANEL_WINDOW_TREE: 'panel-window:tree',
  /** Main → panel window: bring this panel's tab to the front (it was asked for while already here). */
  PANEL_WINDOW_REVEAL: 'panel-window:reveal',
  /** Main → editor: every panel now out in a panel window (sent on each change). Invoke = ask for it now. */
  PANEL_WINDOWS_OUT: 'panel-window:out',
  /** Window → main (invoke): a tab drag is OUTSIDE this window — 'move' / 'drop' / 'end' (E5/W5l). Main
   *  reads the cursor itself and routes to the window under it. 'drop' resolves to { ok }. */
  DOCK_DRAG: 'dock-drag:at',
  /** Main → window: a tab from another window is over you at (x, y) client px; null = it left. */
  DOCK_DRAG_HOVER: 'dock-drag:hover',
  /** Main → window: take this panel at (x, y) — answer with DOCK_DRAG_DONE { req, ok }. */
  DOCK_DRAG_DROP: 'dock-drag:drop',
  /** Window → main: the answer to a DOCK_DRAG_DROP. */
  DOCK_DRAG_DONE: 'dock-drag:done',
  /** Renderer (docs window) → main: load an example project into the MAIN editor window. */
  DOCS_OPEN_EXAMPLE: 'docs:open-example',
  /**
   * Renderer → main (invoke): the DMX fixture-library CATALOGUE — one small row per profile, enough
   * to search and to render a picker. Loaded once at startup.
   */
  FIXTURE_LIBRARY_INDEX: 'fixtureLibrary:index',
  /**
   * Renderer → main (invoke): the FULL profiles for one manufacturer key, fetched lazily when the
   * operator actually patches one. The whole library is ~4 MB of JSON and deliberately does NOT go
   * into the renderer bundle.
   */
  FIXTURE_LIBRARY_GET: 'fixtureLibrary:get',
  /**
   * Renderer → main (invoke): USB serial devices that could be a DMX interface, for the Outputs
   * picker. Re-queried on demand (Rescan), because a widget is routinely plugged in after launch.
   */
  SERIAL_DEVICES: 'dmx:serial-devices',
  /**
   * Renderer → main (invoke): pick a .gdtf and import it as a user fixture profile (channels, modes
   * AND the real geometry). Returns the profile id plus any notes, or null if cancelled.
   */
  FIXTURE_IMPORT_GDTF: 'fixtureLibrary:import-gdtf',
  /**
   * Renderer → main (invoke): build a user fixture profile from a name and a list of channel names
   * (custom hardware) and save it into userData/fixture-profiles. Returns its id, or an `error`.
   */
  FIXTURE_SAVE_CUSTOM: 'fixtureLibrary:save-custom',
  /** Renderer → main (invoke): write a recorded LiDAR-blob take to a sidecar file → absolute path. */
  SAVE_TRACKING_TAKE: 'tracking:save-take',
  /** Renderer → main (invoke): pick + copy media into the project's assets/<cat>/ → AssetEntry[]. */
  IMPORT_ASSETS: 'asset:import',
  /** Renderer → main (invoke): copy one already-known file into assets/<cat>/ → AssetEntry (e.g. a recorded take). */
  IMPORT_ASSET_FILE: 'asset:import-file',
  /** Renderer → main (invoke): copy a LIST of known files into assets/ and report where each landed.
      Cross-project import — de-duplication has to be decided across the whole set, not per file. */
  IMPORT_ASSET_PATHS: 'asset:import-paths',
  /** Renderer → main (invoke): walk the project's assets/ for media the library doesn't have → AssetEntry[]. */
  SCAN_ASSETS: 'asset:scan',
  SCAN_TAKES: 'asset:scan-takes',
  /** Renderer → main: reveal a file in the OS file manager. */
  SHOW_ITEM_IN_FOLDER: 'asset:show-in-folder',
  /** Renderer → main (invoke): which of these paths exist on disk → boolean[]. */
  ASSET_EXISTS: 'asset:exists',
  /**
   * Renderer → main: admit ONE dropped file to `artlux-media://` (mediaAccess.allowPath).
   *
   * For the no-project-folder case ONLY. With a project open, a dropped file is COPIED IN
   * (IMPORT_ASSET_FILE) and admitted by that handler; with no folder there is nowhere to collect it, so
   * the document references it where it lies and main never otherwise learns the path exists.
   *
   * ⚠ THE PATH IS RENDERER-ASSERTED, and that is worth being honest about rather than dressing up. It
   * grants strictly LESS than this renderer already has: `readFile` (used by the audio conform's
   * whole-file fallback) reads any absolute path outright. So this widens no boundary — it just keeps
   * the media scheme's view of the session in step with the document's.
   */
  MEDIA_ADMIT_DROPPED: 'media:admit-dropped',
  /** Renderer → main (invoke): a persisted thumbnail for (path, quantized time), or null. */
  THUMB_GET: 'thumb:get',
  /** Renderer → main: store an encoded thumbnail. Fire-and-forget — a failure costs a re-decode. */
  THUMB_PUT: 'thumb:put',
  /** Renderer → main (invoke): pick a video file → absolute path. */
  PICK_VIDEO: 'app:pick-video',
  /** Renderer → main (invoke): pick/create a project folder → { root, projectFile }. */
  PROJECT_NEW_FOLDER: 'project:new-folder',
  /** Renderer -> main: lay out an ALREADY-CHOSEN folder as a project (assets/ tree). No dialog. */
  PROJECT_PREPARE_FOLDER: 'project:prepare-folder',
  /** Renderer → main (invoke): pick a project folder → { path, data } (paths resolved absolute). */
  PROJECT_OPEN_FOLDER: 'project:open-folder',
  /** Renderer → main (invoke): copy external assets into the project's assets/ → CollectResult. */
  PROJECT_COLLECT_ASSETS: 'project:collect-assets',
  /** Renderer → main (invoke): pick a fresh folder and collect a self-contained copy there (non-destructive). */
  PROJECT_COLLECT_TO: 'project:collect-to',
  /** Renderer → main (invoke): enumerate connected displays → DisplayInfo[]. */
  PROJECTOR_LIST_DISPLAYS: 'projector:list-displays',
  /** Renderer → main: open (or move) a surface's fullscreen output on a display. */
  PROJECTOR_OPEN: 'projector:open',
  /** Renderer → main: close a surface's projector output window. */
  PROJECTOR_CLOSE: 'projector:close',
  /** Renderer → main: move an open output to a different display. */
  PROJECTOR_SET_DISPLAY: 'projector:set-display',
  /** Main → renderer: hand off a MessagePort bridging main ↔ a projector window. */
  PROJECTOR_PORT: 'projector:port',
  /**
   * Main → renderer: hand off a MessagePort for OUTPUT FRAMES.
   *
   * The renderer relays this port straight into the frame-engine worker, so packed universes travel
   * worker → main without waking the main thread at all. `IPC.FRAME` remains for the main-thread
   * engine and is byte-identical (both carry shared/frameCodec's encodeFrame output) — the port is a
   * second road to the same door, not a second protocol.
   */
  ENGINE_PORT: 'engine:port',
  /**
   * E1f — the NATIVE engine's live link (plans/native-engine.md). Renderer → main: is the native engine on
   * (`--native-engine`; invoke, once)? Then the effective document as JSON whenever it changes, and one small
   * tick per frame; main relays both to the engine (src/main/engineHost.ts). Nothing is sent when it is off.
   */
  NATIVE_ENGINE_ENABLED: 'native-engine:enabled',
  NATIVE_ENGINE_DLSS: 'native-engine:dlss',
  /** E2 — every display's size in CSS pixels, by Electron id (a raster for a projector is drawn at it). */
  NATIVE_ENGINE_DISPLAYS: 'native-engine:displays',
  NATIVE_ENGINE_DOC: 'native-engine:doc',
  NATIVE_ENGINE_TICK: 'native-engine:tick',
  /** E6a — a bake drawn and encoded by the native engine: renderer → main → engine, one invoke per message
   *  (bakeBegin / bakeFrame / bakeEnd / bakeCancel), answered by the engine once it is done (engineHost.engineBake). */
  NATIVE_ENGINE_BAKE: 'native-engine:bake',
  /** Renderer → main: an output's calibration map for the native engine, once per map (main writes it to a
   *  file the engine reads; the document names it by key). Item 3, engine/nativeLink.ts. */
  NATIVE_ENGINE_BAKED_MAP: 'native-engine:baked-map',
  /** E2 — a `raster` surface's pixels (text first): renderer → main, on each new generation (engineHost.noteRaster). */
  NATIVE_ENGINE_RASTER: 'native-engine:raster',
  /**
   * E4a — THE ENGINE'S 3D VIEW WINDOW (engine/artlux-engine/src/view3d.rs). Renderer → main: the scene the
   * view draws (models with their world matrices, LED positions, lights — from the editor's own three.js
   * scene) whenever it changes, and open / close (with the editor camera to open at). Main → renderer:
   * the operator closed the window from its title bar.
   */
  NATIVE_ENGINE_SCENE3D: 'native-engine:scene3d',
  NATIVE_ENGINE_VIEW3D: 'native-engine:view3d',
  NATIVE_ENGINE_VIEW3D_CLOSED: 'native-engine:view3d-closed',
  /** E4b — main → renderer: a click in the engine's 3D view picked this fixture (null: empty space), `add` when
   *  Shift / Ctrl was held. The editor applies it to its own selection. */
  NATIVE_ENGINE_VIEW3D_PICK: 'native-engine:view3d-pick',
  /** G1-3d: an editor-owned drag handle (a crop box face) dragged in the engine's 3D window: start / move / end + the ray. */
  NATIVE_ENGINE_VIEW3D_HANDLE: 'native-engine:view3d-handle',
  /** D4d-2: Ctrl+Alt+Q pressed in the engine's 3D view window — the editor flips its 3D layout (one view ↔ four). */
  NATIVE_ENGINE_VIEW3D_LAYOUT: 'native-engine:view3d-layout',
  /** E6i — main → renderer (push) and renderer → main (invoke): the projector outputs whose app windows are COVERED
   *  (the engine shows them, or holds its last picture there across a restart). The editor's frame pump streams them
   *  nothing — they draw nothing (measured: 25 bitmaps a second per window, made and thrown away). */
  NATIVE_ENGINE_PROJECTORS_COVERED: 'native-engine:projectors-covered',
  /** E4b — main → renderer: a drag on the engine window's gizmo: phase start / move / end and the gesture so far
   *  (an offset in world metres, a world rotation about the anchor, a scale per handle axis). The editor applies
   *  it as its own gizmo's. */
  NATIVE_ENGINE_VIEW3D_GIZMO: 'native-engine:view3d-gizmo',
  /** R2-2 — main → renderer: photo mode's progress in the engine's 3D window (refining, samples so far / of; done; idle). */
  NATIVE_ENGINE_VIEW3D_PHOTO: 'native-engine:view3d-photo',
  /** R2-2 — renderer → main (invoke): save the engine's 3D window as a PNG (main asks where; the engine writes it). */
  NATIVE_ENGINE_VIEW3D_SAVE: 'native-engine:view3d-save',
  /**
   * Main → renderer: this window's end of a MessagePort to the Show Host (src/showhost, E5/W3), the
   * process that holds the authoritative project document. Sent on every load; the preload relays it
   * into the page (state/hostLink.ts) exactly as it relays ENGINE_PORT.
   */
  SHOW_HOST_PORT: 'showhost:port',
  /**
   * Renderer → main: "pair me with the engine owner" (E5/W4, src/main/liveHub.ts). The argument is a
   * label for logs. Answered by LIVE_PORT on both sides.
   */
  LIVE_CONNECT: 'live:connect',
  /**
   * Main → renderer: one end of a live channel (shared/liveProtocol.ts). Payload `{ role, clientId }`:
   * 'client' = this window asked; 'owner' = the editor's end for that client; 'drop' (no port) = that
   * client is gone, release what it held. Relayed into the page by the preload, like SHOW_HOST_PORT.
   */
  LIVE_PORT: 'live:port',
  /** Main → renderer: the set of connected displays changed (add/remove). */
  PROJECTOR_DISPLAYS_CHANGED: 'projector:displays-changed',
  /**
   * Main → renderer: a projector window was closed BY THE USER (its X button), not by the app.
   * Without this the renderer never learns the window is gone: the output stays `enabled`, its entry
   * stays in openProjectorsRef, and the reconciler — which only acts when the desired display
   * CHANGES — sees "already open" and never reopens it. The output became permanently dead until
   * someone toggled it off and on again, while the frame pump kept posting to the dead port.
   */
  PROJECTOR_CLOSED: 'projector:closed',
  /** Main → a projector window: covered (true) by the native engine's own output window — stop drawing — or
   *  uncovered (false) — draw again. E1f-3, src/main/projector.ts setProjectorsCovered. */
  PROJECTOR_COVERED: 'projector:covered',
  /** E6h: main → a projector window — the engine's last picture of this output (RGBA, top row first) to show across an
   *  engine death, or null to drop it (the engine owns the output again). */
  PROJECTOR_HELD: 'projector:held',
  /** Main → splash window: the whole boot report, re-sent on every change (see BootReport). */
  SPLASH_REPORT: 'splash:report',
  /** Splash window → main: mounted and listening — send the report now (it may already be complete). */
  SPLASH_READY: 'splash:ready',
  /** Splash window → main: close me (the user clicked or pressed Esc). */
  SPLASH_DISMISS: 'splash:dismiss',
  /** Main → splash window: run your exit fade — you are about to be destroyed. */
  SPLASH_FADE_OUT: 'splash:fade-out',
  /** Editor renderer → main: this window's plugin activation results, for the splash's console. */
  SPLASH_RENDERER_REPORT: 'splash:renderer-report',
  /**
   * Renderer → main: a BATCH of log records (see LogRecord).
   *
   * Batched, never one send per record: a batch makes the IPC cost bounded by the CLOCK (one send
   * per ~250 ms) instead of by how fast the thing being logged happens. Fire-and-forget for the same
   * reason RENDERER_FAULT is — the logging path must never make a caller wait, and must never be the
   * thing that takes a renderer down. Main is the single writer; N processes appending to one file
   * interleaves and corrupts it, and ArtLux routinely runs main + editor + N projector windows.
   */
  LOG_EVENT: 'log:event',
} as const;

export interface UpdateEvent {
  status: 'checking' | 'available' | 'not-available' | 'progress' | 'downloaded' | 'error' | 'manual';
  version?: string;
  percent?: number;   // download-progress %
  message?: string;   // error detail
  url?: string;       // 'manual': where to download (unsupported platforms)
}

export interface AppInfo {
  name: string;
  version: string;
}

// ─── The boot report (what the startup splash's console shows) ───────────────────────────────
// One row per thing that had to load: the host's own native addons, then each plugin half. The
// states mirror @artlux/sdk's PluginState — duplicated here rather than imported because the
// preload and the splash window must not depend on the SDK, and this is the IPC contract.
//
// This exists because every native-backed feature graceful-degrades: a missing .node disables the
// feature, logs one line, and the app boots looking perfectly healthy. On a load-in nobody is
// reading a terminal, so "why is there no NDI" cost real time to answer. Now it is on screen at
// startup, and it is the truth — each row is written when that thing's load actually returned.
export type BootState = 'ok' | 'degraded' | 'off' | 'error';

export interface BootEntry {
  /** Which layer this loaded in. 'native' = host-owned addon; the rest are plugin halves. */
  group: 'native' | 'main' | 'renderer';
  id: string;         // 'ndi', 'output-engine', … (a plugin's two halves share one id)
  name?: string;      // human label; falls back to id
  detail?: string;    // one short phrase: 'native addon unavailable', 'video codec registered'
  state: BootState;
  ms?: number;        // how long it took to load/activate; absent when it never ran
}

export interface BootReport {
  entries: BootEntry[];
  /** Host natives + main-process plugins have all reported. */
  mainDone: boolean;
  /** The editor renderer has reported its plugin halves (the second and last wave). */
  rendererDone: boolean;
}

// Spout (SpoutConfig) → @artlux/plugin-spout; NDI (NdiConfig/NdiFrame/NdiSendConfig) →
// @artlux/plugin-ndi; HAP video (HapInfo/HapFrame) → @artlux/plugin-hap.

// ---- Projector calibration (native OpenCV addon: structured light + solvePnP) ----
// All point/matrix fields are flat plain-number arrays so the IPC payloads stay structured-cloneable
// and the same shapes serialize into ProjectorCalibration. The native addon (native/calib/calib.node,
// built off-host against OpenCV+LLVM like the NDI prebuilt) does the heavy CV; when it's absent the
// calibManager returns null and the UI shows "calibration addon unavailable".

// findChessboardCornersSB + cornerSubPix on one camera frame.
export interface BoardDetectResult {
  found: boolean;
  corners: number[]; // flat camera-space [x0,y0, x1,y1, …] (length cols*rows*2 when found)
}

// ArUco fiducial detection result: parallel arrays — ids[i] ↔ corners[i*8 .. i*8+8] (4 sub-pixel
// camera-pixel corners x,y in detector order). For one-click recalibration (see calib/markerlessController).
export interface ArucoDetection {
  ids: number[];
  corners: number[]; // 8 per id: [x0,y0, x1,y1, x2,y2, x3,y3] camera px
}

// One board pose's detected camera corners mapped to projector pixels via a decoded Gray-code
// sequence (local homography around each corner). `valid[i]` is 1 when the decode succeeded there.
export interface CornerProjMap {
  projCorners: number[]; // flat projector-space [u,v, …], aligned with the input camera corners
  valid: number[];       // 1/0 per corner
}

// calibrateCamera result for the projector (intrinsics + distortion).
export interface ProjectorIntrinsicsResult {
  k: number[];     // 9, row-major 3×3
  dist: number[];  // 5: k1,k2,p1,p2,k3
  rms: number;     // reprojection RMS (px)
}

// solvePnP result (pose in venue frame), intrinsics held fixed.
export interface PnpResult {
  rotation: number[];    // 9, row-major 3×3 (world→cam)
  translation: number[]; // 3
  rms: number;           // reprojection RMS (px)
}

// Dense camera-pixel → projector-pixel correspondences (markerless pipeline). camX/camY are camera
// pixels, projX/projY the decoded projector pixels — all aligned and subsampled by the requested stride.
// The renderer raycasts each (camX,camY) onto the venue mesh → a 3D point paired with (projX,projY)
// to resection the projector against the venue model (no board).
export interface DenseMap {
  camX: number[];
  camY: number[];
  projX: number[];
  projY: number[];
}

// Board-free camera (and bonus projector) intrinsics recovered from the structured-light scan by
// treating camera↔projector as an uncalibrated stereo pair (fundamental matrix → Bougnoux focal).
// `ok` is false when it fails the sanity gates (inliers/RMS/focal plausibility) — keep the nominal then.
export interface CameraSelfCal {
  camK: number[];   // 9 (empty when !ok)
  projK: number[];  // 9 (empty when !ok)
  ok: boolean;
  rms: number;      // Sampson epipolar RMS over inliers (px)
  inliers: number;
}

// One MPCDI region = one projector's warp + blend for interchange. `geo` is the per-projector-pixel 3D
// surface map (world XYZ) on a w×h grid (the geometry warp / PFM); `alpha` is the optional blend map
// (0..255 / PNG). MPCDI is the open standard for exchanging projector calibration with other media
// servers + projectors (see src/main/mpcdi.ts).
/** One output's choice of calibration-file region (Prefs.calibrationAssign). */
export type CalibAssign = { file: string; region: string } | { none: true };

export interface MpcdiRegion {
  id: string;
  projW: number; projH: number;
  /**
   * Per-projector-pixel map, row-major, top-left origin, three floats each (a PFM carries 1 or 3
   * channels, never 2). `kind` says what the triplet MEANS, because the two profiles are not
   * interchangeable and a consumer that guesses will map content to the wrong place:
   *   'uv'    — (u, v, 0), the source coordinate to sample. MPCDI's 2D profile. What ArtLux writes.
   *   'world' — (x, y, z) in venue space. MPCDI's 3D profile. Readable, but only replayable by a
   *             consumer that also holds the venue geometry and its content projection.
   * Absent = 'world', so a file written before this distinction existed still parses as what it was.
   */
  geo: { w: number; h: number; xyz: Float32Array; kind?: 'uv' | 'world' };
  alpha?: { w: number; h: number; data: Uint8Array };
}

// One grayscale frame grabbed natively via OpenCV's DirectShow camera backend (CAP_DSHOW). Used for
// cameras Chromium's getUserMedia can't drive (e.g. the PS3 Eye's DirectShow source filter). `data`
// is a single-channel w*h luminance buffer, ready for detectBoard / mapCorners.
export interface CameraFrame {
  w: number;
  h: number;
  data: ArrayBuffer; // grayscale, w*h bytes
}

// One capture mode a camera REALLY advertises, read from DirectShow's IAMStreamConfig by the calib
// addon (`cameraListModes`). OpenCV's videoio can only be *told* a resolution — a mode the device
// refuses is applied silently, so a picker built from a hardcoded list lets you choose 1920×1080 on a
// camera whose only mode is 640×480 and shows no sign that nothing changed.
export interface CameraMode {
  width: number;
  height: number;
  fps: number;        // the mode's default rate
  minFps: number;     // drivers advertise a RANGE per resolution, not a single rate
  maxFps: number;
  fourcc: string;     // 'MJPG' | 'YUY2' | 'RGB ' | …
}

// ---- OSC (external control + LiDAR blob tracking) ----------------------------
// OscConfig / OscMessage now live in the (unstable, internal) plugin SDK because both the host
// and first-party plugins (the LiDAR tracking transport) speak this vocabulary. Imported for
// local use in this file's types and re-exported so existing `shared/protocol` import sites
// keep working unchanged.
import type { OscConfig, OscMessage } from '@artlux/sdk';
export type { OscConfig, OscMessage };

// ---- OSC SEND (timeline OSC tracks) -------------------------------------------------------------
// An argument with its OSC TYPE TAG made explicit. The receive-side `(number | string)[]` cannot say
// this, and the send scaffold's encoder guessed from the JS number (`Number.isInteger` ⇒ 'i'), which
// is wrong for a float track sitting on a whole number: 1.0 would go out as the int 1 and a receiver
// that asks `msg.isFloat(0)` (the CNMAT Arduino library does) sees no float at all. So the track says.
//   'i' int32 · 'f' float32 · 'T'/'F' boolean (no payload — the tag IS the value) · 's' string
export type OscTypedArg =
  | { t: 'i'; v: number }
  | { t: 'f'; v: number }
  | { t: 'T' }
  | { t: 'F' }
  | { t: 's'; v: string };
/** One OSC message fanned out to every destination listed — one track's value, one frame. */
export interface OscOutPacket {
  targets: { host: string; port: number }[];
  address: string;
  args: OscTypedArg[];
}
/** Main's view of one destination: is the OS accepting what we hand it? (UDP has no delivery receipt.) */
export interface OscSendStatus {
  host: string;
  port: number;
  sent: number;          // datagrams handed to the OS since launch
  errors: number;        // sends the OS refused (EHOSTUNREACH, ENETUNREACH, a bad hostname…)
  lastError?: string;    // the most recent refusal's code, e.g. 'EHOSTUNREACH'
  lastSentMs?: number;   // Date.now() of the most recent accepted send
}

// One Art-Net node found via ArtPoll/ArtPollReply discovery.
export interface ArtNetDevice {
  ip: string;
  shortName: string;
  longName: string;
  mac?: string;
  oem?: number;
}

export interface InputConfig {
  enabled: boolean;
  protocol: 'artnet' | 'sacn' | 'both';
  universes: number[]; // sACN multicast groups to join
}

export interface InputFrame {
  protocol: 'artnet' | 'sacn';
  universe: number;
  data: number[];
}

export interface OutputConfig {
  ip: string;
  port: number;
  broadcast: boolean;
  fps?: number;       // native pacer rate
  keepAlive?: boolean; // re-send last frame on pacer timeout
  sync?: boolean;     // emit ArtSync (OpSync 0x5200) after each frame
}

export interface OutputStats {
  pps: number;        // packets/sec
  fps: number;        // frames/sec (incl. keep-alive)
  universes: number;  // universes in the last frame
  // USB DMX (ENTTEC) writer health. `universes` counts a serial destination whether or not the
  // widget is plugged in, so it cannot by itself tell a lit rig from an unplugged interface — the
  // Art-Net half keeps running perfectly, which is exactly what makes that failure easy to miss.
  // Optional so an older native engine (no such counters) still satisfies the type.
  serialOk?: number;    // USB DMX ports with a live writer
  serialDown?: number;  // USB DMX ports waiting on a re-open (widget absent or failing)
}

// Renderer-side per-frame timing over a rolling window (services/perfMonitor). Distinct from
// OutputStats (the native Art-Net *pacer* rate): this measures how healthily the renderer's frame
// loop lands frames — the signal that actually tells apart smooth 60 fps from a periodic hitch, and
// how much work-time headroom is left for future features (e.g. a spatial-audio graph). Reported to
// main ~1 Hz so it can surface in Prometheus, since broadcast (show) mode has no on-screen HUD.
export interface RenderStats {
  fps: number;         // 1000 / median frame interval
  frameP50: number;    // ms — typical interval between frames
  frameP99: number;    // ms — worst-case interval (the jank tail)
  frameMax: number;    // ms — single worst interval in the window
  workP50: number;     // ms — typical work time spent inside a frame
  workP99: number;     // ms — worst-case in-frame work time
  longFrames: number;  // intervals in the window that overran the drop threshold (1.5× median)
  samples: number;     // frames observed in the window
  // ---- UI cost (services/uiPerfMonitor) — why a frame was late, not just that it was ----
  // The fields above say a frame landed late; these say whether the MAIN THREAD was blocked while it
  // did. All optional and additive: an older renderer simply omits them and every consumer (metrics,
  // watchdog, the SDK's onRenderStats) is unchanged. Long tasks are always measured; the commit
  // figures only report while the opt-in React profiler is on (`?uiperf=1`).
  longTasks?: number;      // main-thread tasks >50 ms in the last second
  longTaskMs?: number;     // ms — total time they blocked the thread
  longTaskMaxMs?: number;  // ms — the worst single one
  commits?: number;        // React commits in the last second (0 unless profiling)
  commitMs?: number;       // ms — their summed actualDuration
  // ---- GPU cost (WebGPUMapper timestamp queries) ----
  // The fields above are all CPU-side, which left "the GPU is behind" and "nothing submitted work to
  // it" indistinguishable. These are measured on the GPU's own clock across the LED sampling pass.
  //
  // ⚠ ABSENT MEANS NOT MEASURED, NEVER ZERO. They are omitted whole when the device has no
  // `timestamp-query` or nothing has resolved yet, precisely so a consumer cannot paint 0 µs — a
  // GPU that was never timed and an idle GPU must not read the same.
  gpuComputeP50Us?: number;  // µs — typical GPU time for the sampling compute pass
  gpuComputeP99Us?: number;  // µs — worst case over the window
  gpuSamples?: number;       // measurements in the window (~10 Hz), 0/absent = none
  // ---- GPU device health (frameEngine.recoverFromDeviceLoss) ----
  // True while the LED sampler's GPUDevice is lost and not yet rebuilt — the output is then repeating
  // a frozen frame, which every rate above would report as healthy. Absent on an older renderer.
  gpuDeviceLost?: boolean;
  gpuDeviceLosses?: number;  // cumulative device losses since the renderer started
}

// 'enttec' is a USB-serial DMX interface rather than a network protocol: it carries a COM PORT in
// the `ip` field (the wire format needed no new slot) and drives exactly one universe.
export type OutputProtocol = 'artnet' | 'sacn' | 'enttec';

// One routing destination: a controller and the universes destined for it.
export interface UniverseTarget {
  ip: string;
  port: number;
  protocol: OutputProtocol;
  broadcast: boolean; // Art-Net: UDP broadcast; sACN: multicast
  sparse: boolean;    // skip universes unchanged since last send
  priority?: number;  // sACN priority (default 100)
  universes: Record<number, number[]>;
}

export interface ArtNetFramePayload {
  targets: UniverseTarget[];
}

// ---- Projector outputs (per-Surface fullscreen → physical display) -----------

// A connected display, as reported by Electron's `screen` module (DIP coords).
export interface DisplayInfo {
  id: number;
  label: string;        // human-readable (built-in / resolution / index)
  bounds: { x: number; y: number; width: number; height: number };
  scaleFactor: number;  // DPI scale (size the projector buffer by this for native res)
  physical: { x: number; y: number; width: number; height: number }; // in desktop PIXELS; not bounds × scaleFactor when displays are scaled differently
  primary: boolean;
  internal: boolean;
}

// Sentinel displayId for a WINDOWED output: a normal movable/resizable window on the primary screen
// instead of fullscreen on a physical display — for working/testing/calibrating on a single monitor.
export const WINDOWED_DISPLAY = -1;

// 4-corner homography (corner-pin). Each corner is a normalized [x, y] in the
// projector's display space (0..1, origin top-left). Identity = full-screen quad.
export interface CornerPin {
  tl: [number, number];
  tr: [number, number];
  br: [number, number];
  bl: [number, number];
}

export const defaultCornerPin = (): CornerPin => ({
  tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1],
});

// A tessellated render mesh: a (cols+1)×(rows+1) lattice of normalized display-space points
// (row-major). Produced on the fly from a BezierWarp; not persisted. ProjectorGL draws it as
// a triangle mesh sampling the content on a regular UV grid.
export interface WarpGrid {
  cols: number;
  rows: number;
  points: [number, number][];
}

// Bézier warp: a bicubic patch defined by a 4×4 control net of normalized display-space
// points (row-major, row 0 = top). The four patch corners (indices 0,3,12,15) are the
// projection corners; the 12 edge/interior points bend the surface smoothly for curved
// screens. When set it supersedes the corner-pin. Default net = the corner-pin quad (flat).
export interface BezierWarp {
  points: [number, number][]; // length 16
}

// A normalized sub-rectangle of a source image ([0,1], top-left origin). Used to crop one
// surface's content into a SLICE surface — see OutputSpan and renderer/types SurfaceContent.
export interface SrcRect { x: number; y: number; w: number; h: number }

export const FULL_RECT: SrcRect = { x: 0, y: 0, w: 1, h: 1 };

// Per-output soft-edge blend (for overlapping projectors). Each value is the feather width
// as a fraction of the output (0 = hard edge).
//
// ⚠ `gamma` IS THE PROJECTOR'S GAMMA, and the ramp is `alpha^(1/gamma)` — not `alpha^gamma`.
// The screen emits `signal^gamma`, so only the inverse exponent makes the emitted LIGHT ramp
// linearly, which is the whole point: two projectors feathering into each other must sum to
// exactly 1 at every point of the overlap. It was `pow(a, gamma)` until 2026-07-21, which put
// 2·0.5^2.2 ≈ 0.07 of full light in the middle of every seam — a black band precisely where the
// blend was supposed to be invisible. Fixed in ProjectorGL's FRAG; the field name and its 2.2
// default are unchanged, so no project migrates, but a show that already used soft edge looks
// different (correct) now. Measure the real value with Outputs → Auto-measure (camera).
export interface SoftEdge {
  left: number;
  right: number;
  top: number;
  bottom: number;
  gamma: number;
}

export const defaultSoftEdge = (): SoftEdge => ({ left: 0, right: 0, top: 0, bottom: 0, gamma: 2.2 });

// Recovered physical-projector calibration (the projector is an inverse camera). Intrinsics +
// distortion come from structured light (Moreno-Taubin: camera watches Gray-code on a checkerboard);
// pose comes from solvePnP over operator-aimed crosshair ↔ venue-model-pick correspondences. Once
// solved, the matching virtual projector renders the 3D scene from the real projector's viewpoint
// (true projection mapping). All vectors are flat row-major arrays so the file stays plain-JSON.
export interface ProjectorCalibration {
  intrinsics: number[];   // K, row-major 3×3 [fx,0,cx, 0,fy,cy, 0,0,1] (structured light)
  distortion: number[];   // [k1,k2,p1,p2,k3] radial+tangential (structured light)
  rotation: number[];     // R world→cam, row-major 3×3 (solvePnP)
  translation: number[];  // t world→cam, length 3 (solvePnP)
  imageSize: [number, number]; // projector raster the pixels were captured in
  intrinsicsRms?: number;      // structured-light reprojection RMS (px)
  poseRms?: number;            // solvePnP reprojection RMS (px)
  // A STARTING pose, not a solve: `rotation`/`translation` were taken from a projector the modeller
  // placed in the venue file (a camera named `projector…` — Simulator3D/modelScreens.ts), and holds
  // that camera's name. Picking uses it to predict where each new point lands, exactly as it uses a
  // solve; nothing else may — `poseRms` stays absent, so render-from-projector, blending and every
  // "is this output calibrated?" test keep answering no until the points have actually solved. The
  // first solve clears it.
  poseSeeded?: string;
  // The starting pose itself, KEPT after a solve replaces it, so that clearing the points (or deleting
  // below the 4 a solve needs) returns to where the venue file put the projector — not to no pose at
  // all, which threw away the head start the moment an operator restarted their points.
  poseSeed?: { from: string; rotation: number[]; translation: number[] };
  // Editable pose correspondences (projector pixel ↔ venue-model world point), kept so a moved
  // projector can re-solve pose without redoing structured light.
  posePicks?: Array<{ world: [number, number, number]; pixel: [number, number] }>;
  calibratedAt?: string;       // ISO timestamp
  // Manual-lens flow (no board, no camera): K is built analytically from the projector's spec-sheet
  // optics instead of structured light. The raw operator entries are kept — not just the K they
  // produce — so the lens form re-opens populated and a later refine has its seed to revert to.
  throwRatio?: number;              // throw distance ÷ image width (spec-sheet number) → fx = TR·raster width
  lensShift?: [number, number];     // [h, v] principal-point offset as a fraction of raster w/h; 0 = centered,
                                    // v = +0.5 puts the optical axis on the BOTTOM edge (a fully "up-shifted"
                                    // projector, the common fixed-lens case)
  intrinsicsSource?: 'board' | 'manual' | 'refined'; // how K was obtained ('refined' = manual seed +
                                                     // single-view calibrateCamera over the pose picks)
}

// A solved world-space blend map for one projector in a multi-projector rig — the SAVED result of
// plugins/calibration's computeBlendMaps, which turns each projector's dense per-pixel 3D map into an
// alpha grid whose values sum to 1 at every surface point lit by more than one projector (a partition
// of unity: no seam, no brightness step). Persisted rather than recomputed because the input — the
// dense scan — is session data that is thrown away, and an operator must be able to reopen a project
// a year later and still have their blend without re-scanning the venue.
//
// Deliberately a low-res grid of plain numbers: ~80×45 = 3600 values ≈ 20 KB per projector, which
// keeps the .artlux diffable and hand-inspectable. (The dense map it came from is 10^4–10^5 points and
// lives in a sidecar under the project folder — see the calibration plugin's artifact store.)
export interface ProjectorBlend {
  w: number;
  h: number;
  alpha: number[];   // w*h, row-major, 0..1 — this projector's share of the light
  black?: number[];  // w*h, row-major, 0..1 — spatial black-lift weight; absent when nothing overlaps
  solvedAt: string;  // ISO timestamp
  // The outputs solved TOGETHER. A blend is only meaningful for the exact rig it was computed for, so
  // this is what makes "stale" detectable: recalibrate one projector, or add a third, and every map
  // whose rigIds no longer match the calibrated set is out of date and says so.
  rigIds: string[];
}

// ─── PLACED PROJECTORS (plans/projector-library.md) ───
// Real machines standing in the venue: what they are (a model with its lenses) and where they hang. Planning data and
// the calibration's starting point; NEVER a calibration. What the numbers mean, and every conversion: packages/projection.

/** One lens ON one body (makers publish these numbers per pair). `wide`/`tele`: [a, b] of distance = a · width + b, metres. */
export interface ProjectorLensSpec {
  id: string;
  name: string;
  wide: [number, number];
  tele: [number, number];          // the same as `wide` for a fixed lens
  shiftV: [number, number];        // share of the FULL picture height, + = picture up
  shiftH: [number, number];        // share of the FULL picture width, + = picture to the right as the projector looks
  out?: number;                    // how far it sticks out of the body, metres (drawn, not computed with)
  fNumber?: [number, number];      // at the shortest and the longest throw; absent: the maker does not print it
  focal?: [number, number];        // focal length, mm, as printed; without it the chip's size gives it
  ratioOnly?: boolean;             // no distance table behind it: the throw may be a few percent off
}

export interface ProjectorModelSpec {
  id: string;
  maker: string;
  name: string;
  chip: [number, number];          // the imaging chip's pixels, not the signal's
  chipInch?: number;               // the chip's diagonal, inches: how sharp the picture is off its focus hangs on it
  lumens?: number;
  size?: [number, number, number]; // body width, height, depth, metres
  lensAt?: [number, number];       // lens axis on the front, metres: right of the middle (as it looks), above the underside
  weightKg?: number;
  source?: string;                 // where the numbers come from
  custom?: boolean;                // typed by the operator
  lenses: ProjectorLensSpec[];
}

/** Where a projector stood, and how its lens was set, when its picture was worked out. */
export interface ProjectorAim {
  modelId: string; lensId: string;
  position: { x: number; y: number; z: number }; rotation: { x: number; y: number; z: number };
  zoom: number; shift: [number, number]; mount: 'table' | 'ceiling'; throwDist: number;
}
/** PLANNED, never a calibration: this projector shows what the model `modelId` would wear of the surface `surfaceId`, as seen from `from`. */
export interface ProjectorWrap { modelId: string; surfaceId: string; from: ProjectorAim }

export interface PlacedProjector {
  id: string;
  name: string;
  modelId: string;
  lensId: string;
  outputId?: string;               // the ProjectorOutput.surfaceId it plays, once known
  position: { x: number; y: number; z: number };   // the front of the body, on the lens axis
  rotation: { x: number; y: number; z: number };   // degrees, Euler XYZ; 0 looks along −Z
  zoom: number;                    // 0 = widest … 1 = longest throw
  shift: [number, number];         // [h, v], same units and signs as the lens limits
  mount: 'table' | 'ceiling';      // ceiling: the body hangs upside down and flips its own picture
  throwDist: number;               // metres from the front to the screen; measured on the venue when the picture hits it
  focus?: number;                  // metres from the front where the picture is sharp; absent: at throwDist
  visible: boolean;
  wrap?: ProjectorWrap;            // its picture follows a model instead of lying flat; for the simulation
}

/** Someone standing in the light: `position` is where their feet are. They shadow the picture and light nothing else. */
export interface RigPerson { id: string; name: string; position: { x: number; y: number; z: number }; height: number }

/** ProjectData.projectorRig. `models` embeds every model in use, so the rig opens the same on any machine. */
export interface ProjectorRig {
  projectors: PlacedProjector[];
  models: ProjectorModelSpec[];
  /** What the light view counts with: the share of light the surfaces send back (0..1), and the lux of the room's own light. */
  light?: { reflectance: number; ambient: number };
  people?: RigPerson[];
}

// One Surface routed to a physical projector as its own fullscreen output.
export interface ProjectorOutput {
  surfaceId: string;
  // What the OPERATOR calls this projector — "Stage Left", "House Right", "Ceiling 3". Absent ⇒ the
  // surface's name, which is what every list showed before and what a project keeps reading as.
  //
  // It exists because the surface name is the wrong name for a physical machine. A surface is called
  // "Wall A" because of the picture on it; the projector throwing that picture is identified by where
  // it hangs, and on a wall of six the two vocabularies stop matching the first time an output is
  // re-pointed. The label is also what `identify` puts ON the projection, so the name an operator
  // types here is the name they read off the wall from the floor.
  name?: string;
  enabled: boolean;
  displayId: number | null;   // Electron display.id (session-stable)
  displayLabel?: string;      // fallback re-match across replug/reboot
  cornerPin: CornerPin;       // 4-corner homography warp onto the projection
  warp?: BezierWarp | null;   // optional bicubic Bézier warp (supersedes cornerPin when set)
  softEdge?: SoftEdge;        // edge blending for projector overlap
  gamma?: number;             // per-output output gamma (1 = off)
  ndiSend?: boolean;          // also publish this output as an NDI source
  calibration?: ProjectorCalibration | null; // recovered intrinsics+distortion+pose (render-from-projector)
  // The calibration this one replaced. The rollback slot: show mode has no undo history and there is
  // no crash-recovery file, so when an unattended recalibration writes a new solve at 4am this is the
  // only way back — a human can revert from the tablet without driving to the venue.
  calibrationPrev?: ProjectorCalibration | null;
  blend?: ProjectorBlend | null; // solved world-space share of the light in a multi-projector rig
  useCalibration?: boolean;   // when calibrated, render the 3D venue scene from the matched projector
  hwWarp?: boolean;           // apply warp+blend at the GPU scanout via NVAPI (Quadro/RTX-pro) instead
                              // of the GLSL path; ignored unless nvwarpAvailable() and a real display
  projMask?: ProjMask;        // exclusion polygons (normalized content space) — constrain projection
  colorGain?: [number, number, number]; // per-channel white-point/brightness match across projectors (1,1,1 = off)
  blackLift?: [number, number, number]; // per-channel additive black floor to match overlap black (0 = off)
}

// Projector exclusion mask: polygons in normalized content space ([0,1], top-left origin). Pixels
// inside any polygon are blacked out (limit projection to the screen, kill spill onto floor/ceiling).
export interface ProjMask { polys: [number, number][][] }

export const defaultProjectorOutput = (surfaceId: string): ProjectorOutput => ({
  surfaceId, enabled: false, displayId: null, cornerPin: defaultCornerPin(),
  warp: null, softEdge: defaultSoftEdge(), gamma: 1,
});

// ── Spanning one source across several projectors ────────────────────────────────────────────────
// A span is AUTHORING METADATA over a set of ordinary surfaces, not a runtime object. It records how
// a grid of SLICE surfaces was cut out of one source surface so the operator can re-tune the overlap
// later instead of re-typing sixteen numbers. The truth always lives on the members themselves
// (SurfaceContent.sliceRect + the outputs' SoftEdge) — regenerating just overwrites them, so a span
// whose members were hand-tuned, renamed or deleted still degrades to something sane.
//
// It is deliberately project-level, not per-scene: a scene recall swaps surfaces + projectorOutputs,
// and a span pointing at ids from another scene must not fight that. Dangling ids are ignored.
export interface OutputSpan {
  id: string;
  name: string;
  sourceSurfaceId: string;    // the surface being split (video / PROGRAM / effect / …)
  cols: number;
  rows: number;
  overlapX: number;           // fraction of ONE tile's width shared with its horizontal neighbour (0..0.5)
  overlapY: number;           // same, vertically
  sliceIds: string[];         // member Surface ids, row-major (length cols*rows)
  linked: boolean;            // true = editing cols/rows/overlap regenerates the members' rect + soft edge
}

export const defaultOutputSpan = (id: string, sourceSurfaceId: string, name: string): OutputSpan => ({
  id, name, sourceSurfaceId, cols: 2, rows: 1, overlapX: 0.12, overlapY: 0.12, sliceIds: [], linked: true,
});

// ---- Persistence (project / rig / preferences) -------------------------------

// An object placed in the 3D scene; transformed independently. Either a GLB mesh
// (kind 'mesh', from `path`) or a flat plane primitive (kind 'plane') that can display
// a timeline video layer (`layerId`) as a screen/projection.
/** A venue MESH (a GLB / glTF / .blend export) — what picking, projector depth, calibration and the UV tools need. */
export const isMeshModel = (m: Pick<SceneModel, 'kind'>): boolean => (m.kind ?? 'mesh') === 'mesh';
/** A Gaussian-splat capture (G1-2). */
export const isSplatModel = (m: Pick<SceneModel, 'kind'>): boolean => m.kind === 'splat';
/** G1-2: what main reports about a splat capture's cache. */
export type SplatPrepared =
  | { ok: true; cache: string; count: number; shDegree: number; bbox: [number[], number[]]; preview: number; format: string; built: boolean }
  | { ok: false; error: string };

/** G4-1: a scan's look when its fields are absent — relit, at the captured light (house 1), the albedo as estimated. */
/** G7: splats the editor's own 3D view draws of one scan at most (plan §4.6: "~1M budget") — the engine's window draws
 *  the full cut. 64 bytes a splat on the GPU (splatDraw.ts): 64 MB, under WebGPU's 128 MB default binding. */
export const EDITOR_SPLAT_BUDGET = 1_000_000;
/** G7: the editor's cut — `gpu` the engine's 48-byte form a splat; `sh` (G7-2) bands 1..`shDegree` as the cache keeps
 *  them, `shBytes` a splat (u8: (x · 128) + 128, [coefficient][rgb]), or null for a scan without. */
export interface SplatEditorCut { gpu: Uint8Array; sh: Uint8Array | null; shDegree: number; shBytes: number; /** G7-2b: the capture's albedo scale (splat.rs albedo_k). */ albedoK: number }
export const SPLAT_LOOK_DEFAULTS = { look: 'relit' as 'captured' | 'relit', house: 1, exposure: 1, shine: 0.15 } as const;
export interface SceneModel {
  id: string;
  name: string;
  // 'splat' (G1-2, plans/engine-g-gaussian-splats.md): a Gaussian-splat CAPTURE — `path` names it as picked (.ply,
  // .spz, .sog, a KHR splat .glb, an XGRIDS meta.lcc / .lcc2 …); the 3D view draws its cache (main/splatCache.ts).
  // Ask isMeshModel() / isSplatModel(), never `kind !== 'plane'`: that once meant "a mesh" and a splat is not one.
  kind?: 'mesh' | 'plane' | 'splat';  // default 'mesh' (back-compat)
  // G1-3: a splat capture's own settings. `crop`: a box in the capture's OWN coordinates (before the model transform) —
  // splats outside are not drawn (a scan's floaters and sky); `on` false keeps the box without applying it.
  // G4-1: its LOOK (the engine's Rendered look): 'captured' — the photo as scanned, unlit; 'relit' — the scan lit by the
  // rig too: captured × `house` (the venue's own light, 0 = blackout … 1 = as captured) + albedo × our lights, the
  // albedo estimated from the capture × `exposure`; `shine` (G4-2) how glossy its surfaces are to the rig (0 matte … 1
  // polished). Absent = SPLAT_LOOK_DEFAULTS.
  splat?: { crop?: { on: boolean; min: [number, number, number]; max: [number, number, number] }; look?: 'captured' | 'relit'; house?: number; exposure?: number; shine?: number };
  path: string;                       // GLB/glTF file path (mesh), the capture (splat); '' for planes
  layerId?: string;                   // plane: which timeline track to show
  // Texture this model with a SURFACE's live picture instead of a timeline layer — whatever that
  // surface is playing (video, image, camera, NDI, Spout, effect, a timeline layer, the program
  // composite) lands on the mesh through its UVs. This is what makes "the projector paints the
  // object" work end to end: bind the venue mesh to the surface routed to the calibrated output and
  // render-from-projector shows the show on the real geometry. Mutually exclusive with layerId
  // (the panel clears one when setting the other); layerId wins if both are somehow set.
  surfaceId?: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number }; // degrees
  scale: number;                      // uniform (1 = GLB units are meters); legacy fallback
  scaleXYZ?: [number, number, number]; // per-axis scale; when set it supersedes `scale`
  visible: boolean;
  // Mesh UV source for the layer texture. Absent/'authored' = the GLB's own TEXCOORD_0 (may not
  // exist — a CAD export without UVs then samples one texel, a flat color). 'projected' = UVs baked
  // by projecting each vertex through the viewer camera captured in `uvProjView` — the frame looks
  // exactly like a fullscreen image from that viewpoint. Toggling back to 'authored' KEEPS the baked
  // matrix, so present-vs-projected can be A/B compared without re-baking.
  uvMode?: 'authored' | 'projected';
  uvProjView?: number[];              // 16 floats, THREE.Matrix4.toArray() of proj * viewInverse at bake
  // LIVE projection source: the surfaceId of a calibrated ProjectorOutput. When set, `uvProjView` and
  // `uvProjEye` are DERIVED from that output's solved pose + intrinsics every time the scene is
  // published, so re-solving the projector or moving the mesh re-projects — the disguise/VIOSO
  // behaviour. Absent = the frozen bake captured from the viewer camera, which stays glued to the mesh.
  // Resolution happens on the way OUT (see projectedMapping.resolveProjectedScene); the derived values
  // are never written back into the document, because the projector's pose is the source of truth.
  // VP3-1: `'vp:<cameraId>'` (the prefix is the type tag — an output's surfaceId never starts with it) projects from a
  // TRACKED CAMERA (ProjectData.vp) instead: the editor resolves it from the camera's last known pose, and the native
  // engine follows the tracker itself every frame (`proj.follow`). See src/renderer/services/vpProjection.ts. Any
  // code that treats this field as a surface id must check the prefix first (verify:invariants).
  uvProjFrom?: string;
  uvProjEye?: [number, number, number]; // projector position in world space — for the back-face test
  uvProjSoft?: number;                // edge falloff of the projected footprint, in NDC (0 = hard)
  uvProjCull?: boolean;               // reject faces turned away from the projector
  // OCCLUSION — do not light geometry the projector cannot see, because something else is in the way
  // (renderer/components/Simulator3D/projectorDepth.ts renders the depth map that answers this).
  //
  // NAMED FOR THE **OFF** POLARITY, deliberately, exactly as `layout.dockingOff` is. Occlusion is
  // what a real projector does, so it is the right default — and a field called `uvProjOcclude` would
  // be absent in every project saved before the depth pass existed, silently opting all of them out
  // of the behaviour their operator already expects. Absence means ON.
  uvProjOccludeOff?: boolean;
  uvProjBias?: number;                // self-shadow bias in METRES (absent = DEFAULT_BIAS_M, 0.02)
  // NAMED SCREENS INSIDE THE FILE. An object the modeller named `screen…` (Blender, any DCC — the
  // rule is case-insensitive, see Simulator3D/modelScreens.ts) is a screen of its own and takes its
  // own content, mapped through the UVs authored in the file. Keyed by the NAME AS THREE LOADS IT
  // (spaces → `_`, `.` `:` `/` `[` `]` dropped — so Blender's `Screen.001` is `Screen001`), not by
  // a node index: re-exporting the venue after an edit must keep every screen's binding, and a name
  // is the only thing an operator controls that survives a re-export. Same precedence as the model's
  // own pair (layerId wins). A screen with no entry shows whatever the WHOLE model shows. Screens are
  // locked to the model — Blender places them; there is no per-screen transform on purpose.
  screens?: Record<string, ScreenBinding>;
  // A NATIVE .blend this model was exported from (main/blendImport.ts). `path` is then the .glb Blender
  // wrote; this is what the operator edits. Watched while the project is open: saving it in Blender
  // re-exports to `path`, and main tells EVERY window (BLEND_UPDATED) so each model loader drops its
  // cached copy of that file and reloads it. Deliberately not a field here: a reload counter in the
  // document would light "Unsaved changes" on every save in Blender and diverge every scene snapshot.
  source?: string;
  // WHERE THE MODEL'S ORIGIN IS. Absent = 'centre': the file is recentred on its bounding box, so the
  // gizmo sits in the middle of an arbitrary GLB (the long-standing behaviour — existing projects keep
  // it). 'file' = the file's own origin, untouched: what a .blend import sets, because a venue built in
  // Blender has meaningful coordinates (screens and projectors placed in metres) and, with live update,
  // recentring would MOVE everything each time geometry was added — knocking a calibrated projector off.
  origin?: 'centre' | 'file';
  // VP3-2 (plans/virtual-production.md §6.1b): this model is part of the VIRTUAL WORLD, not the physical venue. It is
  // shown in the editor's 3D view (that is where the world is laid out) and drawn ONLY by a Virtual camera (VP_CAMERA)
  // surface — the world seen from a tracked camera. A projector never draws it, never occludes with it and never
  // projects onto it (venueLink.venueModels; verify:invariants). Absent = the venue, as every model was before.
  vpWorld?: boolean;
  // KC2 (plans/keyed-cutout.md): a SCREEN (plane) that is CUT OUT — it uses its picture's transparency (a Key set to
  // Over ▸ Transparent): see-through where the picture is, a soft edge where it is partly, solid elsewhere. Absent = the
  // screen is opaque, as every screen was before.
  cutout?: boolean;
  // KC4: a cut-out screen is a TALENT CARD — it stands on its FEET (the model's position is the bottom centre), its
  // height is the model's scale (m), its width follows its picture's aspect (after the crop), and it turns to face the
  // camera about the vertical (each view its own camera) unless `cardFixed`. `cardCrop` = [left, right, top, bottom],
  // the fractions of the picture cut away (absent = none) — crop the plate to the person and the scale is their height.
  cardFixed?: boolean;
  cardCrop?: [number, number, number, number];
  // VP3-3 (plans/virtual-production.md §6.1 step 1, the OUTER FRUSTUM): what a PROJECTED model shows where its
  // projector/camera does NOT reach. The renderers blend `mix(under, inner, w)` with w the inner projection's own
  // edge ramp (uvProjSoft) × facing × visibility — so with a feather the inner frustum fades into the outer instead
  // of ending at a black edge. `surfaceId` is a Surface id; `from` = `'vp:<cameraId>'` projects it from a tracked
  // or FIXED camera (the "stage eye"), absent = the mesh's authored UVs. Only read while uvMode is 'projected'.
  // `view`/`eye` are DERIVED on the way out (vpProjection.resolveVpProjectedScene), never written back.
  uvProjUnder?: { surfaceId: string; from?: string; view?: number[]; eye?: [number, number, number] };
}

/** One .blend to watch, and the .glb its export goes to. */
export interface BlendWatchEntry { source: string; path: string }
export interface BlendConvertResult {
  ok: boolean;
  glbPath: string;
  /** The Blender executable that ran (absent when none was found). */
  blender?: string;
  ms?: number;
  /** Operator-readable, with Blender's last lines of output when it failed. */
  error?: string;
}

// What a named screen inside a GLB is showing — the content half of SceneModel, nothing else.
export interface ScreenBinding {
  layerId?: string;
  surfaceId?: string;
}

// EVERY content binding a model carries: its own, then one per named screen, each already resolved
// to the ONE id that wins (layer over surface). The frame pump, the program retain and project import
// all have to see screens too, and each used to read `m.layerId`/`m.surfaceId` directly — a screen
// bound to a surface no projector window was streamed would simply stay dark on the wall while
// looking right in the editor. One list, so a new consumer cannot forget the screens.
export const modelBindings = (m: SceneModel): ScreenBinding[] => {
  const out: ScreenBinding[] = [];
  const add = (b: ScreenBinding) => {
    if (b.layerId) out.push({ layerId: b.layerId });
    else if (b.surfaceId) out.push({ surfaceId: b.surfaceId });
  };
  add(m);
  for (const b of Object.values(m.screens ?? {})) add(b);
  // VP3-3: a projected model's OUTER source (uvProjUnder) is shown too — every pump must stream it.
  if (m.uvMode === 'projected' && m.uvProjUnder?.surfaceId) out.push({ surfaceId: m.uvProjUnder.surfaceId });
  return out;
};

// Effective per-axis scale for a model: the per-axis vector when set, else the uniform `scale`.
export const modelScaleXYZ = (m: { scale: number; scaleXYZ?: [number, number, number] }): [number, number, number] => {
  if (m.scaleXYZ) return [m.scaleXYZ[0] || 0.0001, m.scaleXYZ[1] || 0.0001, m.scaleXYZ[2] || 0.0001];
  const s = m.scale > 0 ? m.scale : 1;
  return [s, s, s];
};

// 3D Scene config (venue meshes + lighting), persisted per project.
// Camera exclusion mask for markerless calibration: polygons (camera-pixel coords) over reflective
// hotspots / obstructions whose pixels are dropped from the Gray-code decode. See renderer/calib/camMask.ts.
export interface CamMask {
  w: number;                      // camera width the polygons were drawn against
  h: number;                      // camera height
  polys: [number, number][][];    // exclusion polygons; each ≥3 [x,y] camera pixels
}

// A fiducial (ArUco) marker placed in the venue at a known 3D point, registered once. Used for
// one-click recalibration: the camera detects the marker → its id → this 3D point → camera pose.
export interface FiducialMarker {
  id: number;
  world: [number, number, number];
  // The marker's four physical corners in world space, in ArUco detection order (TL, TR, BR, BL).
  //
  // WHY THIS EXISTS, and why centre-only is not good enough for an unattended run: a detection gives
  // four sub-pixel image corners, and with only `world` all four get paired with the SAME 3D point —
  // four rays through one point, which is rank-deficient. That satisfies solvePnP's "≥4 points" while
  // conditioning it terribly. Fine for a wizard with a human watching the result; not fine as the
  // sole absolute reference at 4am when the answer is allowed to overwrite a working calibration.
  // Optional, so every existing marker map keeps working (see camPicksFromAruco's fallback).
  worldCorners?: [
    [number, number, number], [number, number, number],
    [number, number, number], [number, number, number],
  ];
}
export interface MarkerMap {
  dict: number;                  // ArUco predefined-dictionary id (e.g. 0 = DICT_4X4_50)
  markers: FiducialMarker[];
}

// ── Unattended recalibration (a permanent installation, running all year) ───────────────────────
//
// The calibration camera, remembered. Nothing about it is persisted today: device, resolution and
// exposure all live in wizard component state, so every session starts from defaults. An unattended
// run cannot re-pick a camera from a dialog — it has to reopen the exact same instrument, with
// auto-exposure/white-balance/focus OFF, or the measurement it makes is not comparable to the one
// the reference was captured with.
export interface CalibCameraProfile {
  source: 'browser' | 'native';       // getUserMedia, or the OpenCV/DirectShow path (PS3 Eye et al.)
  index?: number;                     // native: OpenCV device index (DShow has no stable names)
  deviceId?: string;                  // browser: MediaDeviceInfo.deviceId
  width: number; height: number; fps: number;
  fourcc?: string;
  props?: Record<string, number>;     // exposure/gain/… re-applied verbatim each run
  cameraK: number[];                  // trusted intrinsics, row-major 3×3
  cameraDist: number[];               // [k1,k2,p1,p2,k3]
  hfovDeg?: number;                   // fallback seed when cameraK is empty
}

// What a projector's calibration is measured AGAINST later. Deliberately expressed in projector and
// world coordinates, never camera pixels: the camera is mounted but may be bumped, so nothing about
// where it happened to be on the day may leak into the reference. Its pose is re-solved from the
// marker map at the start of every run, before any judgement about a projector is made.
export interface CalibReference {
  surfaceId: string;
  capturedAt: string;
  // A sparse, well-spread subset of the dense scan: flat projector-pixel pairs + aligned world XYZ.
  // Projected back as dots and re-measured; ~100–200 points is a 5-second check instead of a
  // 42-frame Gray-code scan.
  probes: { proj: number[]; world: number[] };
  // The drift score of this calibration on the day it was accepted — day zero, so later runs are
  // compared against how good it actually was, not against an ideal it never reached.
  baseline: { rmsPx: number; rmsMm: number };
  /** `calibMark` of the solve these probes came from (plugins/calibration checkHistory.ts). Absent in files from before 2027. */
  calibration?: string;
}

// Thresholds for the "auto-apply only if it validates better" policy. Every default here is
// deliberately conservative: in an unattended venue a bad automatic solve is far worse than known
// drift, because nobody is present to see it happen or to undo it.
export interface AutoRecalConfig {
  enabled: boolean;
  /** Solve and report, but never write. Ships FALSE — see docs; flip only after a tuned commissioning run. */
  autoApply: boolean;
  /** Hard guard, not merely a schedule: a run refuses outside this wall-clock window. */
  window?: { start: string; end: string };  // "HH:MM"
  driftWarnMm: number;      // above this, escalate to a full re-solve
  driftFailMm: number;      // above this, something is GROSSLY wrong — alert, and do not auto-solve
  maxPoseJumpM: number;     // projectors are bolted; a big jump means the camera anchor is wrong
  maxPoseJumpDeg: number;
  maxFocalChangePct: number;
  minDecoded: number;       // the wizard's ≥50 floor is far too low to trust unattended
  minHits: number;
  /** A candidate must be at least this much better to replace the incumbent (hysteresis). */
  improveFactor: number;
  checkLevel: number;       // grey level for the marker-lighting field, 0..255 (courtesy at 4am)
}

export const defaultAutoRecalConfig = (): AutoRecalConfig => ({
  enabled: false, autoApply: false,
  window: { start: '03:30', end: '05:30' },
  driftWarnMm: 5, driftFailMm: 25,
  maxPoseJumpM: 0.15, maxPoseJumpDeg: 3,
  maxFocalChangePct: 10,
  minDecoded: 1000, minHits: 500,
  improveFactor: 0.8,
  checkLevel: 90,
});

/** Everything the rig needs to recalibrate itself, persisted with the project. */
export interface CalibRig {
  camera?: CalibCameraProfile;
  references?: CalibReference[];
  autoRecal?: AutoRecalConfig;
  /** The SIGNED sign-off (ArtLux Calibrator ▸ Test & sign-off): who checked the rig on the wall, when,
   *  which checks they ticked, and the calibration each projector had at that moment — so a projector
   *  recalibrated afterwards makes the sign-off read as stale rather than silently still valid. */
  signOff?: CalibSignOff;
  /** A test source is on the rig: each surface's SHOW content, kept here while the test source plays
   *  so "back to the show" and the hand-off to ArtLux Show can always restore it — persisted, because
   *  a test card saved into the project must never cost the show its content. Absent = no test on. */
  testBackup?: Record<string, unknown>;
  /** The audience seat: a saved 3D viewpoint to judge the wall from where people will stand. */
  audienceSeat?: { position: [number, number, number]; target: [number, number, number] };
}

export interface CalibSignOff {
  by: string;
  at: string;
  checks: string[];
  rig: { surfaceId: string; calibratedAt?: string; blendSolvedAt?: string }[];
}

// Floor calibration for camera pose tracking (@artlux/plugin-mediapipe): a 4-point homography relating
// the webcam image to a real floor rectangle. `imageQuad` are the four floor-rectangle corners marked in
// the live feed — normalized [u,v] in [0..1], origin BOTTOM-LEFT (matching the pose landmark space) — in
// {tl,tr,br,bl} logical order. width/depth are the rectangle's real size (metres). The plugin composes
// the image→floor homography from these; a plane needs only 4 points, so no camera intrinsics are stored.
export interface MediapipeFloor {
  imageQuad: [[number, number], [number, number], [number, number], [number, number]]; // tl, tr, br, bl
  width: number;                 // floor rectangle width (x), metres
  depth: number;                 // floor rectangle depth (z), metres
}

// The camera INTERACTION AREA (@artlux/plugin-mediapipe): the part of the webcam image that trigger
// zones are drawn on. Four corners marked in the live feed — normalized [u,v], BOTTOM-LEFT origin, in
// tl,tr,br,bl order — on ANY plane: a wall people touch, a screen, a floor, or simply a box of air in
// front of the camera. Body points are mapped through the image→area homography into the area's own
// 0..1 space, so a zone stays put when the camera is nudged and the area re-marked.
//
// VENUE, NOT LOOK (App SCENE3D_NOT_A_LOOK): where the camera points is the room. `camera` records what
// it was calibrated ON so a swapped webcam can be flagged instead of silently mis-mapping.
export interface MediapipeArea {
  imageQuad: [[number, number], [number, number], [number, number], [number, number]]; // tl, tr, br, bl
  aspect: number;                // width / height of the area in the real world (drawing proportions only)
  mirror?: boolean;              // flip u — the area reads as a mirror of the camera image (selfie view)
  camera?: { label: string; w: number; h: number };
}

// A TRIGGER ZONE on a tracking surface — an area of the real venue that the show can react to.
// (@artlux/plugin-lidar-tracking owns the behaviour; only the persisted shape is core, exactly like
// `SourceType.TRACKING` and the trackingSmoothing/trackingMergeRadius settings below.)
//
// NORMALIZED, NOT METRES, and that is the load-bearing decision: blobs arrive as `u`/`v` in [0..1] on
// a named surface, so a normalized rect is what the test actually compares against — no unit
// conversion in the hot path, and no re-authoring when the venue re-measures itself. The tracker
// publishes its scale live (`specs/Scalex|Scaley`), so metres are a DISPLAY concern, derivable at any
// time; the reverse is not true, because a stored metre value silently means something else the day
// the zone is rescaled.
//
// ⚠ ORIGIN IS BOTTOM-LEFT, Y UP — the blob protocol's own convention (trackingStore), NOT screen
// space. `v0` is the LOW edge. Anything drawing this in a top-left DOM box must flip (screenUV).
export interface TrackingZone {
  id: string;
  name: string;                  // readable — it is what the trigger UI lists and what an operator debugs by
  surface: string;               // SOL | MUR | SOL_MUR (LiDAR) or a plugin tracking surface key, e.g. POSE
  u0: number; v0: number;        // rect corners, normalized [0..1]; stored min→max (u0<u1, v0<v1)
  u1: number; v1: number;
  color?: string;
  // OCCUPANCY, with hysteresis — the difference between a trigger and a tripwire that fires forever.
  minBlobs?: number;             // people needed before the zone counts as occupied (default 1, AFTER people-merge)
  enterSec?: number;             // must stay occupied this long before it latches (debounce, default 0.2)
  exitSec?: number;              // must stay empty this long before it un-latches (hysteresis, default 0.5)
  // WHICH BODY PARTS COUNT, on a surface that tags them (the camera area: handL, handR, footL, footR,
  // head, body). Absent/empty = any part. Still counts PEOPLE: a visitor with both hands in is one.
  parts?: string[];
}

/**
 * A saved viewpoint of the 3D scene (Scene3D.views). `kind` is the view it was taken in — 'persp', or a
 * flat one ('top' | 'front' | …, services/view3d) — with the orbit `target`, the camera `position`, and
 * for a flat view its `zoom` (pixels per metre). Positions are world metres.
 */
export interface NamedView3D {
  id: string;
  name: string;
  kind: 'persp' | 'top' | 'bottom' | 'front' | 'back' | 'right' | 'left';
  position: [number, number, number];
  target: [number, number, number];
  zoom?: number;
}

export interface Scene3D {
  models: SceneModel[];
  lightIntensity: number;             // per-fixture venue light gain
  environment: boolean;               // ambient/HDR base lighting
  // REMOVED: `exposure`. The 3D viewport renders with NO tone mapping (the Canvas's `flat` prop), and
  // NoToneMapping ignores `toneMappingExposure` — so the control had never done anything, in any
  // build. Nothing in this view wants a tone curve: LEDs, beams and content-bearing meshes are unlit
  // materials showing the colour they were authored in, and a filmic roll-off would misreport what
  // the wall is about to look like. Old projects keep the key in their JSON; it is simply ignored,
  // and dropped on the next save. Do not reinstate it without reinstating a tone curve to drive.
  gridVisible: boolean;
  // NUMBER THE GRID LINES — metre values along the bottom and left of the viewport (absent ⇒ ON).
  //
  // Absence means on, like `beamCones`, and for the same reason: it is the behaviour every project
  // saved before this field existed should get, and a `gridLabelsOff` spelling would be the only way
  // to say that if the default were the other way round. Deliberately NOT in defaultScene3D() — a
  // default written there would make the absent case unreachable and the doctrine dead on arrival.
  //
  // Separate from `gridVisible` because they answer different questions. The grid is "where is the
  // floor"; this is "how big is it" — and the numbers are the half you turn off for a client
  // screenshot while still wanting the floor to read. Both are in SCENE3D_NOT_A_LOOK (App.tsx): what
  // an operator is measuring with is not part of what a scene looks like, so a GO must not put the
  // ruler back on screen mid-show.
  gridLabels?: boolean;
  // ATMOSPHERE — how much haze the room has, 0..1 (absent ⇒ a modest default).
  //
  // A beam is only visible because of what is in the air; with no haze a real venue shows a pool of
  // light and no beam at all. This scales the volumetric cones' opacity, so the 3D view can be made
  // to match what the room will actually look like on the night rather than always showing the
  // hazed-up version.
  hazeDensity?: number;
  // THE BEAM CONE AS A DIAGRAM — apex, beam angle, optical axis, illumination boundary — drawn as
  // lines over the volumetric cone (absent ⇒ ON).
  //
  // It is a separate control from haze because it answers a different question. Haze is how the room
  // will LOOK; this is where a head is AIMED, which you need most when the room has no haze in it and
  // the volumetric cone is therefore invisible by design. Lines, so it costs nothing to leave on: the
  // shell is fill-rate bound and capped, the outline is neither.
  beamCones?: boolean;
  // IGNORED since 2026-10-22 — the reflective floor was removed (it blacked out the WebGPU viewport; see
  // Simulator3D). Kept so every saved project and example still type-checks and loads unchanged.
  reflectiveFloor?: boolean;
  // IGNORED since 2026-10-22 — Glow (bloom) was removed. It was a WebGL-only post-process, skipped on
  // the WebGPU viewport anyway. Kept so saved projects still type-check and load unchanged.
  glow?: boolean;
  // THE GLOW AROUND BRIGHT LIGHTS in the Rendered look — a multiplier on the bloom's strength (three's BloomNode,
  // 0.8 × this), the editor's viewport and the engine's 3D window alike. Absent ⇒ 1; 0 = no glow. A new key: the
  // old boolean `glow` above meant something else and stays ignored.
  glowStrength?: number;
  // HOW BRIGHT A PROJECTOR'S BEAM IS IN THE HAZE (engine 3D window, Rendered — D5d): a multiplier on the light a
  // projector scatters in the air. Absent ⇒ 1; 0 = no projector beams (the light on surfaces is unchanged).
  projectorBeams?: number;
  // HOW MUCH THE LED FIXTURES LIGHT THE ROOM (engine 3D window, Rendered — D6a): each pixel fixture cut into ~0.5 m
  // segments, each a light in its pixels' colour on the floor, the set and the haze. A multiplier; absent ⇒ 1, 0 = none.
  ledLights?: number;
  // HOW THE ENGINE'S 3D WINDOW ANTIALIASES AND SCALES (Rendered, an RTX GPU with DLSS — R3): 'dlaa' draws at the
  // window's size and cleans it with DLSS; 'quality' / 'balanced' / 'performance' / 'ultra' draw SMALLER and let DLSS
  // rebuild the window's size (faster, for 4K and big rigs); 'off' is SMAA. Absent ⇒ 'dlaa'. Without DLSS: SMAA.
  upscaling?: 'off' | 'auto' | 'dlaa' | 'quality' | 'balanced' | 'performance' | 'ultra';
  // THE RENDERING ENGINE'S SETTINGS (the 3D inspector's Rendering section — owner 2026-11-30): haze, bloom and exposure,
  // lighting, photo mode. Each field absent keeps the value the engine was tuned to (RENDER_DEFAULTS); saved with the
  // show, so the look is the same on every machine. Engine window, Rendered.
  render?: Scene3DRender;
  // AN HDRI AS THE ENVIRONMENT (P3, plans/engine-p-pbr-hdri.md — owner 2026-12-01 "full pbr and hdri"): the light
  // round the stage comes from a photographed panorama (.hdr / .exr) instead of the built-in studio room — the editor's
  // Rendered look and the engine window alike. Absent ⇒ the studio room, exactly as before. A look (scenes recall it);
  // its path is an asset (relativised, resolved and collected with the project — projectFolder mapScene3D).
  environmentMap?: Scene3DEnvironmentMap;
  // REFINE WHEN STILL (R2 photo mode): in the engine's 3D window, Rendered, on a card that traces rays — once nothing has
  // moved for a moment, a path tracer refines the picture (more bounces, true soft light); anything moving returns the
  // real-time look at once. Absent ⇒ off.
  refineStill?: boolean;
  // LOOK THROUGH A CALIBRATED PROJECTOR. The surfaceId of a projector output whose pose has solved,
  // or absent/'' for the free editor camera. The 3D viewport then renders from that projector's
  // exact recovered camera (pose + intrinsic projection, letterboxed to the pane), so an operator
  // can see what the projector covers — and what the content on the mesh looks like from it —
  // without a physical projector switched on. Persisted with the scene because it is a saved
  // VIEWPOINT of this venue, not a transient UI mode; it survives reopening the project.
  viewFrom?: string;
  // NAMED VIEWS (plans/3d-workbench.md Phase 1, item 5) — Rhino's NamedView, Blender's camera bookmarks.
  // Saved viewpoints of THIS VENUE ("FOH", "Truss from stage left"), so they travel with the show and
  // are the room, not the look: listed in App's SCENE3D_NOT_A_LOOK, a scene recall never replaces them.
  views?: NamedView3D[];
  trackingViz?: boolean;              // overlay the LiDAR SOL/MUR zones + live blob markers
  trackingSmoothing?: number;         // 0 = raw, 1 = heavy (One-Euro min-cutoff)
  trackingPredictMs?: number;         // blob prediction horizon, ms (0 = off)
  trackingLabels?: boolean;           // show each blob's tracking id
  trackingMergePeople?: boolean;      // merge nearby blobs into one "person" (venue emits 2 blobs/person)
  trackingMergeRadius?: number;       // merge radius in metres (blobs within this distance = same person)
  // ⚠ WHAT A BLOB MEANS IS A PROPERTY OF THE SURFACE, NOT OF THE PROJECT — and the two can disagree
  // inside one venue. On the FLOOR the LiDAR paints ~2 blobs per visitor (legs), so a person is a
  // merged pair. On the WALL each blob is a HAND, and a visitor is expected to raise ONE — so a blob
  // there is already a whole interaction and merging it is wrong: two people touching near each other
  // would collapse into one trigger and the wall would under-count.
  //
  // One flag could not say that, so turning merging on for the floor silently merged the wall as well.
  // A surface listed here with `false` is never merged; it is still TRACKED (flicker rejection and
  // coasting through dropouts), because a hand the sensor loses for a frame must not drop the trigger.
  // Absent for a surface ⇒ follow `trackingMergePeople`, which is what every existing project gets.
  trackingSurfaceMerge?: Record<string, boolean>;
  // VENUE-WIDE ZONE DWELL — the on-site tuning knob for every trigger zone at once. A zone's occupancy
  // latches once presence has lasted `enter` seconds and clears once absence has lasted `exit` seconds;
  // the right values depend on how hard the real tracker flickers, which is a property of the ROOM, not
  // of any one zone — so they live here, in the tracking parameters, next to the merge radius, rather
  // than being retyped into every zone. A zone MAY still override them (TrackingZone.enterSec/exitSec);
  // absent there ⇒ it follows these. Absent here ⇒ 0.2 / 0.5 (the shipped defaults, tuned to the
  // recording — see docs/TRACKING_SYNC.md).
  trackingZoneEnterSec?: number;
  trackingZoneExitSec?: number;
  // THE ROOM. Project scope — deliberately STRIPPED from a scene's look snapshot (App.buildSceneSnapshot),
  // because a zone is a rectangle on a real floor and does not change shape when the lighting does.
  trackingZones?: TrackingZone[];     // named trigger areas the show machine can react to (see TrackingZone)
  // …AND THE LOOK'S SUBSCRIPTION TO IT. Which of the room's zones this scene actually listens to. Unlike
  // `trackingZones` above, this one DOES travel in the snapshot: "the welcome state watches the entrance;
  // the performance state watches the stage" is part of what a look IS.
  //
  // ABSENT ⇒ EVERY ZONE IS LIVE, and that default is load-bearing: every project and every scene captured
  // before this field existed must keep behaving exactly as it did. An empty ARRAY is different and means
  // what it says — this look listens to nothing.
  activeZoneIds?: string[];
  mediapipeViz?: boolean;             // overlay the camera-pose (MediaPipe) tracked-people markers in 3D
  mediapipeFloor?: MediapipeFloor;    // camera→floor homography for real-world pose position preview
  mediapipeArea?: MediapipeArea;      // camera interaction area — trigger zones on surface 'POSE' sit in it
  augmentaViz?: boolean;              // overlay the Augmenta field + tracked-object markers in 3D (@artlux/plugin-augmenta)
  camMask?: CamMask;                  // markerless calibration camera exclusion mask (reflective hotspots)
  markerMap?: MarkerMap;              // registered fiducial markers for one-click recalibration
  // Unattended recalibration state. Venue-scoped like camMask and markerMap, and for the same reason:
  // the camera profile, the per-projector reference observations and the thresholds all describe THIS
  // room. Moving the show to another venue must not carry them along.
  calibRig?: CalibRig;
  // Legacy single-model fields (pre-multi-model); migrated into `models` on load.
  modelPath?: string;
  modelScale?: number;
  modelPosition?: { x: number; y: number; z: number };
  modelRotation?: { x: number; y: number; z: number };
}

export const defaultScene3D = (): Scene3D => ({
  models: [],
  lightIntensity: 1,
  environment: true,
  gridVisible: true,
  trackingViz: false,
  augmentaViz: false,
  trackingSmoothing: 0.6,
  trackingPredictMs: 50,
  trackingLabels: true,
  trackingMergePeople: false,
  trackingMergeRadius: 0.8,
  trackingZoneEnterSec: 0.2,
  trackingZoneExitSec: 0.5,
  trackingZones: [],
});

// ---- Asset library -----------------------------------------------------------
// A managed media library entry. Files are copied into the project's assets/<cat>/ on import
// (path is relative on disk, resolved absolute on load like every other asset path). Recorded
// LiDAR takes are entries of type 'take' (path = the .lblob sidecar). Unused entries persist.
export type AssetType = 'video' | 'image' | 'model' | 'take' | 'audio' | 'font';
export interface AssetEntry {
  id: string;
  name: string;
  type: AssetType;
  path: string;            // assets/<cat>/<file> (absolute in memory, relative on disk)
  size?: number;           // bytes
  durationSec?: number;    // video / take
  fps?: number;            // take
  width?: number;          // video / image
  height?: number;
  channels?: number;       // audio channel count
  addedAt?: string;        // ISO timestamp
}

// ── DMX fixture profiles (a "personality") ──────────────────────────────────────────────────────
//
// A renderer `Fixture` describes a PIXEL fixture: `ledCount` cells of RGB/W, occupying
// `ledCount × channelsPerPixel` channels. That is LED tape and panels, and it cannot express a
// moving head — named Pan/Tilt/Gobo/Shutter channels, 16-bit pairs, discrete gobo slots, and
// several MODES of the same physical light.
//
// These types live in shared/ (re-exported from renderer/types.ts) because all three of the
// renderer, MAIN (which reads the bundled library off disk) and the project file need them.
//
// A profile is that missing description. It is NOT a `FixtureTemplate` (which is a saved pixel
// LAYOUT): a template says "16 LEDs, GRB, serpentine", a profile says "channel 9 is Pan, 0..540°,
// 16-bit with its fine byte at channel 10".
//
// WHY OUR OWN FORMAT and not the source's. The generated library is converted from the Open
// Fixture Library, whose own docs state its JSON is "not intended to be used directly by other
// software" and may break between releases. We convert ONCE, at build time (scripts/build-fixture-
// library.mjs), into the shape the packer actually wants — see `ProfileMode.slots`.
export type ChannelRole =
  // Intensity + colour mixing. The emitter list is exactly the one the source library actually
  // uses, measured rather than guessed — and `warmWhite`/`coldWhite` are their OWN roles, not
  // aliases of `white`: a CCT-mixing fixture has separate warm and cold emitters, and folding both
  // onto one role would drive them together and make the fixture unable to reach either extreme.
  | 'dimmer' | 'red' | 'green' | 'blue' | 'white' | 'warmWhite' | 'coldWhite'
  | 'amber' | 'uv' | 'lime' | 'indigo' | 'cyan' | 'magenta' | 'yellow' | 'colorTemp'
  // movement + optics
  | 'pan' | 'tilt' | 'panTiltSpeed' | 'zoom' | 'focus' | 'iris' | 'frost'
  // beam shaping + effects
  | 'shutter' | 'strobe' | 'colorWheel' | 'goboWheel' | 'goboRotation'
  | 'prism' | 'prismRotation' | 'speed' | 'maintenance' | 'macro'
  // Atmospherics. A hazer is not a light, but it is patched on the same wire and the 3D scene's
  // beam density is only believable when it tracks the haze that is actually in the room.
  | 'fog'
  // A channel we could not map semantically. STILL ADDRESSABLE AND CONTROLLABLE — it just gets no
  // role-aware treatment (no colour mixing, no 3D aim, not matched when a take is retargeted).
  // Unknown must never mean "dropped": an unmapped channel still occupies a DMX slot, and a
  // fixture whose footprint shrank because we didn't recognise channel 12 is mis-patched.
  | 'unknown';

// ── WHICH ATTRIBUTE A ROLE BELONGS TO ────────────────────────────────────────────────────────
//
// The grouping a lighting operator reads a fixture in — Intensity, Position, Colour, Beam, Gobo —
// and the one the timeline's fixture track uses to fold twelve channels into five collapsible
// sections.
//
// ⚠ IT LIVES HERE, TOUCHING THE UNION, ON PURPOSE. The union above is already grouped, but by
// COMMENT headings, and a table keyed off comments in another file drifts from them within a
// release — which is exactly how `roleValue` and its captured-role list came to disagree and
// silently drop `white`. Adjacent, a role added above with no entry here is visible in the same
// glance. Anything unmapped falls to 'Other', which is correct rather than lossy: `unknown` must
// never mean "dropped", and an unmapped channel is still addressable and still occupies a slot.
export type ChannelAttribute = 'Intensity' | 'Position' | 'Colour' | 'Beam' | 'Gobo' | 'Other';

/** Reading order, coarse to fine — what you set first is what you look for first. */
export const ATTRIBUTE_ORDER: readonly ChannelAttribute[] =
  ['Intensity', 'Position', 'Colour', 'Beam', 'Gobo', 'Other'];

export const CHANNEL_ATTRIBUTE: Partial<Record<ChannelRole, ChannelAttribute>> = {
  dimmer: 'Intensity',
  red: 'Colour', green: 'Colour', blue: 'Colour', white: 'Colour', warmWhite: 'Colour',
  coldWhite: 'Colour', amber: 'Colour', uv: 'Colour', lime: 'Colour', indigo: 'Colour',
  cyan: 'Colour', magenta: 'Colour', yellow: 'Colour', colorTemp: 'Colour', colorWheel: 'Colour',
  pan: 'Position', tilt: 'Position', panTiltSpeed: 'Position',
  zoom: 'Beam', focus: 'Beam', iris: 'Beam', frost: 'Beam', shutter: 'Beam', strobe: 'Beam',
  goboWheel: 'Gobo', goboRotation: 'Gobo', prism: 'Gobo', prismRotation: 'Gobo',
  // speed / maintenance / macro / fog / unknown fall through to 'Other'.
};

/** The attribute a channel is filed under. Never throws, never drops: unmapped ⇒ 'Other'. */
export const attributeOf = (role: ChannelRole): ChannelAttribute => CHANNEL_ATTRIBUTE[role] ?? 'Other';

// One discrete band within a channel — a gobo, a colour-wheel slot, a strobe mode.
export interface ProfileRange {
  from: number;        // inclusive DMX byte 0..255
  to: number;          // inclusive
  label: string;
  color?: string;      // colour-wheel slot, hex — drives the 3D beam tint
  goboKey?: string;    // gobo image key → resources/fixture-library/gobos/<key>.png
  // D5a — the beam's optics as numbers (build-fixture-library.mjs `opticsOf`), at the range's `from` and `to`, linear
  // between: an iris's open fraction, a focus 0 near … 1 far, a frost 0…1, a rotation's speed in turns a second (`q`)
  // or its angle in degrees (`a`); a prism's facets.
  q?: [number, number];
  a?: [number, number];
  facets?: number;
}

export interface ProfileChannel {
  key: string;              // stable slot key WITHIN this profile — 'pan', 'gobo1'
  label: string;            // 'Pan', 'Gobo Wheel'
  role: ChannelRole;
  resolution: 1 | 2 | 3;    // bytes; a source format's "fine" channels are folded in here
  default: number;          // 0..1 normalised — what the fixture holds before anything drives it
  highlight?: number;       // 0..1 value for a "highlight this fixture" command
  invert?: boolean;
  // PHYSICAL range, in `unit`. Pan/tilt are stored in DEGREES on purpose: it is what lets a
  // recorded movement replay correctly on a head with a different total sweep (a 540° take on a
  // 630° head), and it is what the 3D scene needs to aim a beam at a point in the room. Consoles
  // call the same idea "head morphing"; it only works because the value is not a raw DMX byte.
  min?: number; max?: number; unit?: string;
  ranges?: ProfileRange[];  // present ⇒ this is a discrete channel (author picks a slot, not a %)
  geometry?: string;        // GDTF geometry node this channel drives (pan → yoke, tilt → head)
  // GDTF only, pan/tilt: the part of the channel (0..1) that AIMS, when another function on it spins the head endlessly.
  // `min`/`max` still span the whole channel. ArtLux Interactive keeps a head inside it.
  aim?: [number, number];
}

// A GDTF-imported mesh + its articulation. Absent ⇒ the renderer draws a procedural archetype
// sized from `physical.dimsMm`. Absent is the NORMAL case: the bundled library carries no meshes,
// and a GDTF is imported only for the handful of fixture types actually in the rig.
//
// ⚠ A GDTF DOES NOT SHIP ONE MESH. Each geometry node references its OWN model file (Body.glb,
// Yoke.glb, …) and the tree says how they hinge — which is the whole point: a single baked mesh
// could not articulate. The renderer composes them.
export interface ProfileGeometry {
  /** Directory the extracted meshes were cached into. */
  modelPath: string;
  nodes: ProfileGeoNode[];
}
export interface ProfileGeoNode {
  name: string;
  parent?: string;                   // absent ⇒ root
  kind: 'normal' | 'axis' | 'beam';
  // GDTF declares an <Axis> geometry for each moving part but does NOT say which is pan and which
  // is tilt — that is determined by which DMX channel targets the geometry. Resolved at import.
  axis?: 'pan' | 'tilt';
  /** Offset from the PARENT node, in metres, already converted from GDTF's Z-up to Y-up. */
  offset?: { x: number; y: number; z: number };
  /** The GDTF Model this node uses (a name, not a file). */
  model?: string;
  /** Absolute path to this node's extracted .glb, when it had one. */
  modelPath?: string;
}

// One MODE (a "personality") of a fixture: the same light, a different channel count and order.
export interface ProfileMode {
  key: string;
  name: string;              // '16-Bit Extended'
  footprint: number;         // DMX channels this mode consumes
  // THE PACKER'S VIEW, and the reason this is an array and not a map: index = offset from the
  // fixture's startAddress, so emitting a frame is a straight loop with no lookup and no ordering
  // decision at runtime. `null` is a channel the manufacturer reserves but does not use — it still
  // OCCUPIES its slot (that is why footprint counts it) and is written as 0.
  //
  // INVARIANT: slots.length === footprint. The build script enforces it and drops any profile that
  // violates it, because a mode whose slot array is shorter than its footprint mis-addresses every
  // fixture patched after it.
  slots: Array<{ channelKey: string; byte: 0 | 1 | 2 } | null>;
}

export interface FixtureProfile {
  id: string;                 // '<manufacturerKey>/<fixtureKey>', e.g. 'martin/mac-250-krypton'
  manufacturer: string;
  model: string;
  // Alternate spellings the "add fixture by reference" search matches on — short codes ('MAC250'),
  // the source's own short name, and a punctuation-stripped normal form. Without these, typing a
  // real-world part code finds nothing and the library reads as if it lacked the fixture.
  aliases?: string[];
  categories?: string[];      // 'Moving Head' | 'Color Changer' | … — picks the 3D archetype
  channels: ProfileChannel[];
  modes: ProfileMode[];
  physical?: {
    weightKg?: number;
    dimsMm?: [number, number, number];
    powerW?: number;
    lensDegMin?: number; lensDegMax?: number;   // the BEAM angle (full, degrees: 50 % of the centre's intensity), its zoom range
    // Q1 (plans/engine-q-quality.md) — the optics the 3D view draws a beam from, when the source says (GDTF's <Beam>):
    // the FIELD angle (full, degrees: where the light falls to 10 %), the lens's radius (mm), and its kind
    // ('Spot' | 'Wash' | 'Beam' | 'PC' | 'Fresnel' | 'None' | 'Glow' …, GDTF's BeamType).
    fieldDeg?: number; beamRadiusMm?: number; beamType?: string;
  };
  geometry?: ProfileGeometry;
  source: {
    origin: 'ofl' | 'gdtf' | 'pdf' | 'manual';
    ref?: string;             // upstream fixture key / file / URL
    rev?: string;             // upstream revision or commit
    importedAt: string;       // ISO date
  };
  // FALSE = a DRAFT whose channel table nobody has checked against the manufacturer's manual
  // (PDF-extracted, or hand-authored in a hurry). A draft is deliberately still USABLE — you may
  // need one at 2am in a venue — but it must never be silently trusted, so every surface that
  // shows a profile shows this too. Only a human review sets it true.
  verified: boolean;
}

// One row of the library CATALOGUE — what the picker and the "add by reference" search read. Small
// enough that all ~500 rows load at startup; the full channel tables are fetched per manufacturer
// only when a fixture is actually patched.
export interface FixtureProfileSummary {
  id: string;
  manufacturer: string;
  model: string;
  aliases?: string[];
  categories?: string[];
  modes: Array<{ key: string; name: string; footprint: number }>;
  /** Absent on bundled rows (all verified); false on a user draft awaiting review. */
  verified?: boolean;
  /** Where this row came from, so the UI can badge a user draft distinctly from the shipped set. */
  origin?: FixtureProfile['source']['origin'];
}

// ─── Virtual production: persisted types only (plans/virtual-production.md §3.1) ───────────────────────────────
// Everything the project file holds about tracked cameras; no behaviour. The engine (engine/…/trackin.rs) binds
// the FreeD sockets and turns raw packets into a Y-up pose in the 3D scene's own units; plugins/virtual-production
// edits these records and sends them to it as the `vp` message.

/** Which axis convention the tracker speaks (one table in the engine, plan §2.1). */
export type VpAxes = 'mars' | 'freed-zup' | 'unreal' | 'custom';

/** One tracked cinema camera (a VIVE Mars Rover, any FreeD/OpenTrackIO source). */
export interface TrackedCamera {
  id: string;
  name: string;
  source: { kind: 'freed'; port: number; cameraId?: number }
        | { kind: 'opentrackio'; multicast?: string; port: number; sourceNumber?: number }
        // VP3-3: NO tracker — a "stage eye" placed by its stage offset alone (the outer frustum's viewpoint). The engine
        // gets `fixed: true` and no port; the camera is always "ok".
        | { kind: 'fixed' };
  /** VP3-3: the inner frustum is drawn this much WIDER than the lens sees (fraction: 0.15 = 15 %), on both tangents,
   *  so a fast pan does not reveal the outer frustum before the render catches up (plan §5.2). Absent = 0. */
  overscan?: number;
  axes: VpAxes;
  /** `axes: 'custom'` only: which raw axis feeds X/Y/Z (e.g. ["x","z","-y"]) and a sign per rotation axis. */
  custom?: { pos: [string, string, string]; rot: [number, number, number] };
  /** Tracking→video alignment: the pose is read this long in the past (plan §5.4). */
  delayMs: number;
  /** UX1 (plans/vp-ux.md §4): when the delay was last MEASURED and applied (Measure delay ▸ Apply), and the value then.
   *  Absent = never measured — the VP status chip says so. Epoch ms. */
  delayMeasured?: { at: number; ms: number };
  /** Extrapolation to hide render lag (plan §5.4). */
  predictMs: number;
  filter: { kind: 'none' | 'one-euro'; minCutoff: number; beta: number };
  /** Tracker → entrance pupil. */
  nodal: { t: [number, number, number]; r: [number, number, number, number] };
  /** Stage origin → project world. */
  stage: { t: [number, number, number]; r: [number, number, number, number]; scale: number };
  lensProfileId: string | null;
  sensor: { widthMm: number; heightMm: number; resolution: [number, number] };
  /** VP1 FIXED-LENS FALLBACK: the horizontal field of view used while no lens profile drives it (no encoders yet). */
  fovDeg: number;
  /** UI only. Neutral by default (colour is selection or status, DESIGN-SYSTEM.md). */
  colour?: string;
}

/**
 * THE VIRTUAL CAMERA'S PICTURE ASPECT — the RECORDING format's (`sensor.resolution`), not the sensor's millimetres
 * (owner, 2026-12-20: "crop to 16:9"). A camera records its format as a crop of the sensor's full width (a 4:3 Pocket
 * 4K sensor shooting 1920×1080 records the middle 16:9 band), and `fovDeg` is that full width's field of view — so the
 * recording aspect with the same horizontal FOV IS that crop. Every Virtual camera was drawn at the sensor's 4:3
 * before, so its 1920×1080 NDI was a stretched picture, and the inner frustum and the keyer's plate disagreed with the
 * shot. The ONE place this is decided: the engine's lens (vpModel.engineMessage), the editor's projection
 * (vpProjection.vpAspect) and the frustum drawn in 3D (vpModel.verticalFovDeg) all read it. A recording size that is
 * not set falls back to the sensor's millimetres, then 16:9.
 */
export function vpPictureAspect(c: Pick<TrackedCamera, 'sensor'>): number {
  const [rw, rh] = c.sensor?.resolution ?? [0, 0];
  if (rw > 0 && rh > 0) return rw / rh;
  return c.sensor && c.sensor.widthMm > 0 && c.sensor.heightMm > 0 ? c.sensor.widthMm / c.sensor.heightMm : 16 / 9;
}

/** OpenTrackIO's lens model, sampled on a zoom × focus grid (plan §4). Stored now; used from VP2. */
export interface LensProfile {
  id: string;
  name: string;
  encoders: { zoom: [number, number]; focus: [number, number] };
  samples: Array<{
    zoom: number; focus: number;
    focalMm: number; cx: number; cy: number;
    k: [number, number, number]; p: [number, number];
    entrancePupilMm: number;
    focusDistanceM: number;
  }>;
}

/** ProjectData.vp — optional, additive. */
/**
 * UX6 — A RECORDED TAKE (Shoot mode's Record take): every tracking sample of the recorded cameras with its timecode, in
 * `file` (`.vptake.jsonl`, engine vptake.rs has the format) and `csv` (for post, made at stop). Paths are relative to the
 * project's folder when the take is inside it (`assets/takes/…` — it travels with a portable project), else absolute.
 */
export interface VpTake {
  id: string;
  name: string;
  file: string;
  csv?: string | null;
  /** The OpenTrackIO file (SMPTE RIS-OSVP JSON Lines, Z up) written beside it; absent on a take recorded before it. */
  otio?: string | null;
  /** The Stage it was recorded for (its name at the time), and the cameras it holds. */
  stage?: string;
  cams: string[];
  /** Unix ms at the start; length in seconds; samples over all cameras; first / last timecode (null without LTC). */
  started: number;
  secs: number;
  samples: number;
  tcIn?: string | null;
  tcOut?: string | null;
  /** VP-K K7: a green-screen Stage's KEY at the start of the take (its settings — view, strength, AI assist, off the
   *  screen, finishing; not the meshes) — what the composite was, written beside the tracking. */
  key?: Record<string, unknown>;
  /** VP-K K7-2: the key's PLATE + MATTE recorded with the take (H.264 references beside the take file, stored relative
   *  like `file`), the frame index (`index`: one line per frame — its time and timecodes), how many frames are in them
   *  and how many the recorder dropped; or `why` it could not record them. Absent on a take that did not ask. */
  media?: { plate?: string; matte?: string; index?: string; frames?: number; dropped?: number; why?: string };
}

export interface VpProjectData {
  cameras: TrackedCamera[];
  lenses: LensProfile[];
  /** UX6: the takes recorded in this project (newest last). Absent when none — an untouched project saves as before. */
  takes?: VpTake[];
  /**
   * VP4 §5.3 — the LTC TIMECODE INPUT: a sound-card input (its Windows name, as the engine lists it) and the channel
   * (0-based) the LTC is wired to. Absent / empty device = no timecode. The engine reads it (ltc.rs); every tracking
   * sample is then stamped with the timecode at its arrival.
   */
  ltc?: { device: string; channel: number };
  /**
   * UX3 (plans/vp-ux.md §3) — VP STAGES: the operator's INTENT ("Camera A looks at Wall 1, which shows World X"), which
   * the VP plugin COMPILES into the primitives above and in the rest of the document (a Virtual camera surface, the
   * screen models' projection fields, the vpWorld flags, a fixed stage eye). The primitives stay the truth: the engine
   * never reads a Stage. Project scope, beside the cameras, so a scene recall never carries or reverts one. Absent on
   * every project that never made a Stage.
   */
  stages?: VpStage[];
}

/** UX3: one shooting setup. The compiler (plugins/virtual-production/src/vpStage.ts) is the ONLY writer of what it implies. */
export interface VpStage {
  id: string;
  name: string;
  /** VP-K K7 — WHAT KIND of stage: `wall` (absent — LED / projection: the screens SHOW the world, projected from the
   *  camera) or `greenscreen` (the screens are the physical GREEN: never projected; the Stage makes a Camera feed and a
   *  Key — the feed keyed over the world from the camera, the screens as its green screen). */
  kind?: 'wall' | 'greenscreen';
  /** The tracked camera (TrackedCamera id) whose view the screens show — the inner frustum. '' = not chosen yet. */
  camera: string;
  /** The PHYSICAL screens (scene3D model ids — venue meshes): each is projected from the camera. */
  screens: string[];
  /** What the camera sees: these models are the virtual world (vpWorld), drawn in this Look. */
  world: { models: string[]; look: 'simple' | 'full' };
  /** VP-K K7-2: a green-screen Stage's takes record its key's plate + matte too (absent = yes; false = tracking only). */
  recordMedia?: boolean;
  /** VP-K K7-3 — SDI PROGRAM OUT (absent = none): the Stage's picture played out on a DeckLink — a green screen's KEY
   *  (its composite, or with `keyFill` its foreground + matte on two SDIs for a vision mixer), a wall's camera view.
   *  `device` = a DeckLink persistent ID or name ('' / absent = the first that can play out); `mode` = a display mode
   *  ('1080p50', …; absent = 'auto': the plate's own format). */
  programOut?: { device?: string; mode?: string; keyFill?: boolean };
  /** UX6 — WORLD PRESETS (Shoot mode's world switcher): named sets of world models. Switching makes a preset's models
   *  `world.models`; every model of a preset is kept marked as the virtual world, and those of the other presets are
   *  hidden (`visible: false`), so a parked world never shows up in the physical venue. Absent = no presets. */
  worlds?: { id: string; name: string; models: string[] }[];
  /** The inner frustum: overscan (fraction, written to the camera) and the screens' edge feather (uvProjSoft, NDC).
   *  UX6: `exposure` (stops, absent = 0) — written to the inner surface's content as `vpExposure`. */
  inner: { overscan: number; feather: number; exposure?: number };
  /** Outside the camera's view: the world from a fixed stage eye, an existing surface through the mesh UVs, or black.
   *  UX6: `exposure` (stops) — only a stage eye's picture has one (the outer surface the Stage made). */
  outer: { mode: 'stageEye' | 'surface' | 'none'; surfaceId?: string; exposure?: number };
  /** What the Stage CREATED, so it can recreate a missing piece and offer to remove them with it. Nothing else is ever
   *  created or deleted by a Stage. `eye` is the fixed camera it made for `outer.mode: 'stageEye'`. */
  managed: { innerSurface?: string; outerSurface?: string; eye?: string; feedSurface?: string; keySurface?: string };
}

// Full project file (kept loose here so shared/ stays decoupled from renderer types).
// Asset paths inside surfaces/scene3D/timeline are stored relative to the project
// folder when collected (see main/projectFolder.ts), and resolved to absolute on load.
export interface ProjectData {
  version: string;
  timestamp?: string;
  fixtures: unknown[];
  surfaces?: unknown[];     // Surface[] (renderer type) — carries VIDEO/IMAGE asset urls
  controllers?: unknown[];
  // `settings` REMOVED (P6): AppSettings is the machine, not the show — it lives in Prefs.appSettings.
  // Legacy files still carry the key; it is ignored on load. See App.tsx applyProjectData.
  globalBrightness: number;
  groups: unknown[];
  // THE PROJECT-LEVEL POSE LIBRARY. NamedPose[] (renderer type), kept loose here like scenes and
  // cueBanks so shared/ stays decoupled from renderer types.
  //
  // ⚠ This field was WRITTEN and READ for months without being declared here: buildProjectData has
  // always put it in the file and applyProjectData has always read it back, so the authoritative
  // on-disk field list was the function, not this interface. Anything written against the TYPE —
  // a merge, a migration, a doc generator — would have silently dropped the operator's whole pose
  // library. Declared 2026-09-11 while building cross-project import, which is exactly such a thing.
  lightingPoses?: unknown[];
  // The project's NAMED COLOURS. NamedColor[] (renderer type), kept loose here for the same reason
  // as the pose library above — and DECLARED from the start, which is the lesson that field learned
  // the hard way: anything written against this interface would otherwise drop the whole palette.
  colorPalette?: unknown[];
  scenes: unknown[];
  cueBanks?: unknown[]; // CueBank[] (renderer type) — granular cue grid; row 0 references scenes
  scene3D?: Scene3D;
  timeline?: unknown; // Timeline (renderer type) — video-layer NLE
  stateMachine?: unknown; // StateMachine (renderer type) — project-level show graph over scenes
  schedule?: unknown[]; // ScheduleEntry[] (@artlux/plugin-show-control) — in-project wall-clock triggers
  audio?: unknown; // AudioMix (renderer type) — global audio bed (Wave 3); normalizeAudioMix() on read
  assets?: AssetEntry[]; // managed media library (video/image/model/take/audio)
  // PRE-RENDERED SURFACES. Project scope, exactly like `assets` above and for the same reason: a
  // scene captures `surfaces` wholesale and the FSM recalls one on entering every state, so anything
  // stored ON a surface is reverted within seconds of opening the project, silently. See
  // src/renderer/services/bakeStore.ts for the full argument. Absent on every project that has never
  // rendered, so there is nothing to migrate.
  bakes?: BakeEntry[];
  // VIRTUAL PRODUCTION (plans/virtual-production.md §3.1): the tracked cinema cameras and their lens profiles.
  // Additive and optional — absent on every project that never added a tracked camera, so there is nothing to
  // migrate, and an older build opens such a file and ignores it. Behaviour lives in plugins/virtual-production;
  // the FreeD sockets live in the native engine (Rule 1: the pose never crosses IPC on the show path).
  vp?: VpProjectData;
  projectorRig?: ProjectorRig; // real projectors placed in the venue; absent until the first one
  projectorOutputs?: ProjectorOutput[]; // per-surface fullscreen projector mappings
  outputSpans?: OutputSpan[]; // authoring metadata: how a source surface was cut into SLICE surfaces
  projectorFpsCap?: number; // performance mode: cap projector output fps (0 = uncapped/vsync)
  projectorBrightness?: number; // master brightness of projected content (1 = full)
  reserveLockedRanges?: boolean; // patch policy: pack auto fixtures AROUND locked ranges (was AppSettings)
  // THE DMX FIXTURE PROFILES THIS SHOW USES, embedded on save.
  //
  // A profile is normally resolved out of the app's bundled library, so embedding looks redundant —
  // it is not. A project is portable (docs/ASSETS.md): the operator copies the folder to the venue
  // PC. If that machine's library is older, or the fixture came from a hand-authored/PDF-derived
  // profile in THAT operator's userData, the profile is simply absent, and a fixture with an
  // unresolved profile has NO KNOWN FOOTPRINT — so the patch silently shifts for every fixture after
  // it on the same controller. Carrying the profiles with the show removes the failure entirely.
  //
  // Only the profiles actually referenced by a fixture are written, so this stays small.
  // Resolution order on load: THIS → userData/fixture-profiles → bundled library.
  fixtureProfiles?: FixtureProfile[];
}

/**
 * One pre-rendered surface: a file, the range it covers, and a description of what was rendered.
 *
 * `contentSig` is the whole trick. It is a stable description of the surface's AUTHORED content (see
 * bakeStore.signatureOf), so this one project-scope list behaves per-scene without being stored per
 * scene: a surface that is a shader in one scene and a video in another matches only where the
 * signature does. It is also the staleness test — edit the shader and the bake steps aside rather
 * than showing yesterday's picture.
 */
export interface BakeEntry {
  id: string;
  surfaceId: string;
  /** See bakeStore.signatureOf. Never compare this by hand; ask that function. */
  contentSig: string;
  /**
   * WHICH clock the range is measured on. A generative surface rides the SHOW clock; a timeline-fed
   * one rides the bound document's PLAYHEAD. Same two-value choice automation already makes per lane
   * (services/timeline: `rt.clock === 'show' ? showTimeSec : playheadSec`).
   */
  clock: 'show' | 'playhead';
  startSec: number;
  endSec: number;
  fps: number;
  width: number;
  height: number;
  /** Absolute on disk while loaded; relativized into the project folder on save, like every asset. */
  path: string;
  /**
   * The MATTE beside it, carrying this render's alpha as luma — present only for a transparent bake.
   *
   * Two files because one is not available: Chromium's VideoEncoder refuses `alpha: 'keep'` for every
   * codec ("Alpha encoding is not currently supported"), measured on this build, while the same codecs
   * encode fine without it. Alpha therefore travels as a second video's brightness, and the pair is
   * recombined on the GPU at playback (gpu/matteGL).
   */
  mattePath?: string;
  /** The operator's bypass. False plays the live content again without discarding the render. */
  enabled: boolean;
  createdAt: string;
}

// Result of a "Collect Assets" run.
export interface CollectResult {
  /** The project AS SENT, remapped (paths now point into assets/, still absolute). For a copy saved to another folder
      only: collecting in place must not load it, the document may have been edited while the files were copied. */
  data: ProjectData;
  copied: number;        // files copied into assets/
  skipped: number;       // references already collected / not collectable
  missing: string[];     // source paths that no longer exist on disk
  /** Source path (as the document named it) → where it is now. Identity for anything left in place. */
  remap: Record<string, string>;
  /** Library rows the run made, for collected files the library did not have. */
  added: AssetEntry[];
}

export interface AssetImportResult {
  /** Source path (as given) → where it now lives. Identity for anything left in place. */
  remap: Record<string, string>;
  /** Library rows to add to ProjectData.assets. Excludes takes — see CATEGORY_TYPE. */
  entries: AssetEntry[];
  /** Sources that are not on disk. They are REPORTED, never silently skipped. */
  missing: string[];
  /** Sources whose extension this app does not manage; left pointing where they were. */
  external: string[];
  copied: number;
  bytes: number;
}

// Result of creating a new project folder.
export interface NewProjectFolder {
  root: string;          // the project folder
  projectFile: string;   // <root>/project.artlux
}

// A reusable rig: fixtures with patch/wiring/routing only (no scenes/media/effects).
export interface RigData {
  version: string;
  kind: 'rig';
  fixtures: unknown[];
}

// Persisted across launches in userData.
/** Where a panel window was, per machine (main/panelWindows.ts). */
export interface SavedPanelWindow {
  panelId: string;
  bounds: { x: number; y: number; width: number; height: number };
  /** The screen it was on: matched by id, then by label + size (ids change across reboots). */
  displayId?: number;
  displayLabel?: string;
  displaySize?: { width: number; height: number };
}

/** E4b: where the engine's 3D view window was — the ENGINE's physical pixels (outer position, inner size), and
 *  maximised. Opaque to the app: written as the engine reports it, handed back on open, checked by the engine. */
export interface EngineView3dPlace { x: number; y: number; w: number; h: number; max: boolean }
/** E4b: a drag on the engine window's gizmo so far — an offset (world metres), a world rotation about the anchor
 *  (x y z w) and a scale per handle axis. */
export interface EngineGizmoGesture { delta: [number, number, number]; rot: [number, number, number, number]; scale: [number, number, number] }

export interface Prefs {
  appSettings?: unknown;
  /** E4b: the engine's 3D view window's last place on this machine. */
  engineView3dPlace?: EngineView3dPlace;
  /** Panel windows' last positions, by panel (E5/W5). */
  panelWindows?: SavedPanelWindow[];
  /** The panel windows that were open when the editor last closed — reopened with it. */
  openPanelWindows?: string[];
  /** Each panel window's own dock tree (tabs and splits), by anchor panel (W5b-2). */
  panelWindowTrees?: Record<string, unknown>;
  globalBrightness?: number;
  recentFiles: string[];
  lastProjectPath?: string;
  /** Blender executable for native .blend import; absent = auto-detect (main/blendImport.ts). */
  blenderPath?: string;
  fixtureTemplates?: unknown[]; // saved fixture library (S4)
  projectorModels?: unknown[]; // projectors typed on this machine (services/myProjectors checks them)
  /** Per-modal drag offset (px translate from centered), keyed by a stable modal id.
      Workspace ergonomics — persisted in prefs (not the project) so it survives restarts. */
  modalPositions?: Record<string, { x: number; y: number }>;
  /** Main-window UI zoom factor (0.8–2.0). Applied via webContents.setZoomFactor; scales the whole
      editor chrome. First-run default is auto-detected from the primary display; the user overrides it. */
  uiScale?: number;
  /** Serialized editor layout (panel sizes/visibility/tabs + active preset). Renderer-owned blob —
      typed as WorkspaceLayout in the renderer; kept `unknown` here like appSettings. */
  layoutState?: unknown;
  /** ArtLux Calibrator's own layout (suite plan Phase 3). The two apps share one userData — prefs,
      recents and the remembered calibration file are facts about the machine — but not a layout: their
      context sets differ, and one app restoring the other's active context would land on a workbench it
      does not have. Same shape as layoutState. */
  layoutStateCalibrator?: unknown;
  /** NAMED WORKSPACES — saved shell arrangements the operator can switch between and share between
      machines, plus which one is live. Renderer-owned blob (`{ v, activeId?, items }`, typed in
      services/workspaceStore.ts) for the same reason as layoutState.
   *
   *  NOT a replacement for layoutState, which stays the LIVE layout: an install that never saves a
   *  workspace is unchanged, and a workspaces blob that cannot be read costs the operator nothing but
   *  the list. The per-MACHINE keys below (uiScale, the scene3d group, calibrationFile) deliberately
   *  do NOT travel inside one — a workspace describes the job, those describe this machine. */
  workspaces?: unknown;
  /** Unattended self-healing watchdog config (broadcast/show installs). Absent = defaults, disabled. */
  unattended?: UnattendedPrefs;
  /** Machine logging config. Per-MACHINE (it describes this install's disk and verbosity, not the show). */
  logging?: LoggingPrefs;
  /** Show the startup splash (credits + licence + the plugin/native boot console). Default: true.
      Editor mode only — headless/broadcast never open it regardless (see main/splashWindow.ts). */
  showSplash?: boolean;
  /** UX1 (plans/vp-ux.md): open the editor on the Virtual Production workbench (Preferences ▸ Appearance). Per-MACHINE
   *  (it is how this computer is used, not what the show is); absent = off. Applied once at boot via goToContext. */
  startInVp?: boolean;
  /** E6e: the native output engine OFF on this machine (Preferences ▸ Engine ▸ Native output engine). Named for the
   *  polarity so ABSENCE means on — the default on Windows (main/engineHost.ts decide()); read at launch only. */
  nativeEngineOff?: boolean;
  /** Device-pixel ratio for the 3D Scene canvas (0.5–2.0). Per-MACHINE, not per-project: it describes
      what this GPU can afford, so it must not travel to the venue inside a show file. Absent = 1.
      Halving it quarters the fragment work in that viewport — the largest fill-rate lever there is. */
  scene3dRenderScale?: number;
  /** Path to the baked projector calibration (.mpcdi) this MACHINE plays, reloaded on boot.
   *
   *  Per-machine and not per-project on purpose: a calibration describes the ROOM. One file serves
   *  every project run in that venue, and re-aligning must not mean re-saving twelve `.artlux` files.
   *  The pixels themselves are never persisted anywhere — ~10 MB per projector, loaded from this path
   *  into memory at startup.
   *
   *  ⚠ It is the ONLY way a show machine can be calibrated by a baked map. `--broadcast` renders the
   *  Stage and its outputs and no editor chrome at all, so there is no panel to import from and no
   *  operator to click it; without a remembered path the map was an editor-only feature, unreachable
   *  in the mode it exists for. Absent = no baked calibration, outputs use their own warp. */
  calibrationFile?: string;
  /** Further calibration files loaded on this machine only to pick regions from (Projection Outputs ▸
   *  Calibration File ▸ Add a file…) — a file from another project or another media server, whose
   *  region ids match none of this project's outputs. Re-read at startup like calibrationFile. */
  calibrationExtraFiles?: string[];
  /** Which calibration-file region each output plays, per output (keyed by surface id). Absent = AUTO:
   *  the region of calibrationFile exported for that surface. `{ none: true }` = no file for this output
   *  (live calibration or its own warp). Per machine, like the files it points into. */
  calibrationAssign?: Record<string, CalibAssign>;
  /** Ceiling on how often the 3D Scene viewport redraws, in Hz. 0 / absent = the display's own rate,
      which is what it has always done. Per-MACHINE for the same reason as scene3dRenderScale.
      This does NOT touch the frame engine: compositing, GPU sampling and Art-Net stay at the engine
      FPS regardless, so capping the preview GIVES the show GPU time rather than costing it any. */
  scene3dMaxFps?: number;
  /** Do the fixtures follow the 3D transform gizmo WHILE it is dragged? Absent = true (they do).
      Per-MACHINE like the two above: it is a drawing cost this GPU either can or cannot afford, and it
      changes nothing about the show. Turning it off restores the older behaviour where the rig jumps to
      its new pose on release — see components/Simulator3D/fixturePreview.ts for what is previewed and
      what is not (the document is written once on release either way). */
  scene3dLivePreview?: boolean;
  /** Transform-gizmo handle orientation in the 3D Scene: 'world' (the room's axes) or 'local' (the
      selected fixture's own). Absent = 'world', which is what the viewport has always drawn. A tool
      preference, so per-MACHINE and never inside a project — the pivot is unaffected either way. */
  scene3dGizmoSpace?: 'world' | 'local';
  /** The grid a 3D transform drag (and an arrow-key nudge) lands on: whether it is on at all, and the
      step for each kind of gesture — metres, DEGREES, and a scale factor. Absent = off, at 50 mm /
      15° / 0.1. Per-MACHINE, like the rest of this group. */
  scene3dSnap?: { on?: boolean; move?: number; rotate?: number; scale?: number };
  /** User keyboard-shortcut overrides, keyed by stable shortcut id → its bound chords (e.g. ["Ctrl+Z"]).
      Renderer-owned blob (the full registry of default bindings lives in the renderer, this stores only
      the deltas the user changed). Absent / missing keys = the registry default. */
  shortcuts?: Record<string, string[]>;
}

// ─── Unattended watchdog (self-healing for broadcast/show installs) ────────────────────────────
// Tier-1 (in-app) detects renderer/GPU crash, hang, render-loop stall, and sustained output-down and
// does a full leak-safe process relaunch into the current --broadcast --project=…. A circuit breaker
// caps relaunches so a crash-on-launch can't storm. Tier-2 (a Windows Scheduled Task) relaunches the
// whole app if the process dies entirely. See docs/WATCHDOG.md.
// ---- Machine logging (plans/machine-logging.md) ----
// A per-install, per-machine record of what this copy of ArtLux did: the machine's configuration, how
// long a project took to load, which video cost that time, and everything that failed. It exists
// because a venue install runs unattended for days and the app already MEASURES most of this — it just
// sends it to console.log, where it is visible to a developer with DevTools open and to nobody else.
//
// One JSON object per line (JSONL). That is still a .txt: it opens in Notepad and `type`s in a
// terminal, while staying answerable by script — "every video over 1 s on machine 3 last week" is not
// a question aligned prose can answer.

export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'trace';

export interface LogRecord {
  /** Wall clock, ISO-8601 with ms. What a human correlates against a cue sheet. */
  t: string;
  /**
   * Milliseconds since this process started — monotonic.
   *
   * Both clocks are carried on purpose. A venue machine's clock can simply be wrong, and NTP can STEP
   * it mid-show: `t` then jumps (possibly backwards) while `up` never does. Ordering and durations are
   * read off `up`; `t` is for correlating with the outside world.
   */
  up: number;
  lv: LogLevel;
  /** 'app' | 'config' | 'boot' | 'open' | 'media' | 'editor' | 'output' | 'watchdog' | 'health' | 'plugin:<id>' | … */
  cat: string;
  /** `<object>.<verb>` — the stable grep key. Renaming one breaks every saved query. */
  ev: string;
  /** 'main' | 'editor' | 'projector:<n>' | 'headless' — which process emitted it. */
  proc: string;
  /** Correlation id minted per project open, so one show run groups. Absent before the first open. */
  run?: string;
  /**
   * Per-process monotonic counter. A GAP PROVES A DROPPED RECORD — without it, back-pressure loss is
   * invisible and the log quietly lies about what happened.
   */
  seq: number;
  /** Payload. Small BY CONSTRUCTION (ids, counts, durations) — never a raw document. Capped at 1 KB. */
  d?: Record<string, unknown>;
  err?: { message: string; stack?: string };
}

/** Per-MACHINE logging configuration. Absent = enabled at 'info' with the documented defaults. */
export interface LoggingPrefs {
  /** Absent = on. Off writes nothing at all (the queue is never even filled). */
  enabled?: boolean;
  /** Floor for every category. Absent = 'info'. Operator actions live at 'debug', so they are off here. */
  level?: LogLevel;
  /** Per-category overrides — "turn media up on this machine only" without raising the whole log. */
  categories?: Record<string, LogLevel>;
  /**
   * Absent = on. Mirror this session into `<project>/logs/` so a show folder carries its own history.
   *
   * ⚠ A project folder is the PORTABLE thing: copying one to another machine carries these logs with
   * it, hostname and LAN addresses included. That is a known, accepted consequence — see
   * plans/machine-logging.md §11. This pref is how you turn it off.
   */
  projectSink?: boolean;
  /** Ceiling on ONE session's file. Reaching it truncates that session rather than splitting it
   *  across two files, because one file = one session is the property the log is built on. */
  maxFileMB?: number;   // absent = 32
  maxFiles?: number;    // absent = 50  — session files kept locally…
  maxAgeDays?: number;  // absent = 30  — …none older than this…
  maxTotalMB?: number;  // absent = 256 — …and never more than this on disk in total
  sessionKeep?: number; // absent = 50  — session files retained in a project's logs/
}

export interface UnattendedPrefs {
  enabled: boolean;              // master watchdog on/off
  crashRecovery: boolean;        // Tier-1 crash/hang/GPU recovery (webContents listeners)
  outputDownSec: number;         // relaunch if Art-Net output has been down this long (fps==0)
  renderStallSec: number;        // relaunch if no renderer heartbeat for this long (frozen tick)
  minRelaunchGapSec: number;     // never relaunch more often than this (debounce)
  maxRelaunchesPerHour: number;  // circuit breaker: after N in a rolling hour, give up + mark tripped
  always?: boolean;              // arm the watchdog even outside --broadcast (default: broadcast only)
}

// An uncaught renderer error, reported to main so the watchdog can SEE it. A render throw leaves a
// live, responsive process with a dead tree — invisible to render-process-gone, unresponsive,
// child-process-gone and (thanks to the native pacer's keep-alive) output-down alike. Every renderer
// window reports on the same channel; `window` + the sender's identity decide whether a fault is a
// show failure (the main window) or merely auditable (a projector/docs window).
export interface RendererFault {
  window: 'main' | 'projector' | 'docs' | 'splash' | 'panel';
  /** Which containment region caught it: 'root' | 'stage' | a panel id | 'global-error' | … */
  scope: string;
  /** Set when the throw came from a plugin's render, so the audit log names the culprit. */
  pluginId?: string;
  message: string;
  stack?: string;
  /** The document loaded when it threw — the difference between "the app is broken" and "this file is". */
  projectPath?: string;
  /** True when the renderer had not yet produced a frame: a LOAD-PATH throw, the worst kind. */
  beforeFirstPaint?: boolean;
}

// A single watchdog detection/recovery record; appended to the userData event log and shown on the
// tablet Metrics tab so an unattended run can be audited after the fact.
export interface WatchdogEvent {
  ts: number;      // epoch ms
  mode: string;    // editor | broadcast | headless (process launch mode)
  project: string; // loaded project path at the time (or '')
  trigger: string; // startup | render-process-gone | gpu-gone | unresponsive | render-stall | output-down | renderer-fault | tripped
  detail: string;  // human-readable specifics (crash reason, seconds down, …)
  action: string;  // relaunch | skipped-debounce | tripped | none
  outcome: string; // ok | an error string
}

export interface WatchdogStatus {
  enabled: boolean;           // watchdog armed this session (pref on AND mode gate satisfied)
  tripped: boolean;           // circuit breaker engaged — no more auto-relaunches until reset
  relaunchesLastHour: number; // rolling count feeding the breaker
  taskInstalled: boolean;     // Tier-2 Scheduled Task present (Windows; false elsewhere)
  recent: WatchdogEvent[];    // most-recent-first, tail of the persistent log
}

export interface OpenProjectResult {
  path: string;
  data: ProjectData;
}

// ── Workspace contexts, as the two menus see them ───────────────────────────────────────────────
// The rail is built from the renderer's `contextRegistry`, but a MENU cannot be: the native menu lives
// in the main process and has no access to a renderer registry. Both menus therefore read this ONE
// list, so the app-styled menu bar and the native menu can never drift (they mirror each other by
// design — see the note atop components/MenuBar.tsx).
//
// Ctrl+1..9 are shown here but NOT registered as accelerators: the rail's own keydown handler owns
// them, so it can ignore them while the operator is typing in a numeric field. Menu entries pass
// through, exactly like the existing `passthrough` items.
//
// A context registered by a PLUGIN appears on the rail and in the command palette but not here —
// menus in this app are static by construction. Core's nine are the ones worth a menu entry.
//
// The accelerator labels are POSITIONAL (the rail derives Ctrl+N from its own index), so this array's
// order must match the rail's cluster/order sort or the labels lie. `verify:invariants` checks that
// every id here still resolves to a registered context, because a dead entry is otherwise silent: the
// menu item renders and `goToContext` no-ops.
export interface ContextMenuEntry { id: string; label: string; accel?: string; sepBefore?: boolean }
export const CONTEXT_MENU_ITEMS: ContextMenuEntry[] = [
  { id: 'mapping',  label: 'Mapping',            accel: 'Ctrl+1' },
  { id: '3d',       label: 'Venue & Rig',        accel: 'Ctrl+2' },
  { id: 'project',  label: 'Projection Outputs', accel: 'Ctrl+3', sepBefore: true },
  { id: 'calib',    label: 'Calibration',        accel: 'Ctrl+4' },
  { id: 'scenes',   label: 'Scenes & Cues',      accel: 'Ctrl+5', sepBefore: true },
  { id: 'machine',  label: 'Show Machine',       accel: 'Ctrl+6' },
  { id: 'audio',    label: 'Audio',              accel: 'Ctrl+7' },
  { id: 'show',     label: 'Show / Perform',     accel: 'Ctrl+8' },
  // App-level, hence the rule above it — same split the rail draws. Also reachable as Ctrl+, from the
  // File menu; both land on the same context, so there is one place Preferences lives, not two.
  { id: 'settings', label: 'Preferences',        accel: 'Ctrl+9', sepBefore: true },
];
/** The menu action a context entry fires; App routes it through goToContext. */
export const contextAction = (id: string): string => `context:${id}`;

/** Window/menu-role commands the custom title bar can fire at the main window. */
export type WindowCommand =
  | 'minimize' | 'maximize-toggle' | 'close' | 'quit'
  // The renderer's answer to a `close-request` (main/closeGuard.ts): proceed, or stay open. Closing
  // the editor used to discard every unsaved change with no prompt at all, because main has no idea
  // whether the document differs from the file — only the renderer knows that, so the close has to
  // make a round trip.
  | 'force-close' | 'cancel-close'
  // …and "I am asking the operator": the renderer is alive and a dialog is up, so main's backstop must
  // stand down. Without it the 4 s backstop closed the window UNDER the "Save before closing?" dialog.
  | 'close-asking'
  | 'reload' | 'devtools' | 'fullscreen'
  | 'zoom-in' | 'zoom-out' | 'zoom-reset'
  | 'cut' | 'copy' | 'paste' | 'select-all';

/** API surface exposed on `window.artlux` by the preload via contextBridge. */
/** In-app Docs Browser tree. One section per example set (+ the user guide); each entry is one page. */
export interface DocEntry { id: string; title: string; }
export interface DocSection { id: string; title: string; entries: DocEntry[]; }
/** One doc's rendered source + its absolute directory (for resolving sibling images / .artlux links). */
export interface DocContent { markdown: string; dir: string; }
/** Raw bytes + MIME of a doc-referenced image, read from disk in main (renderer wraps it in a Blob). */
export interface DocAsset { mime: string; data: Uint8Array; }
/**
 * One searchable slice of documentation: the prose under a single heading.
 *
 * The unit is a HEADING, not a file — a 700-line chapter is not a search result anyone can use, and
 * "which page mentions this" is the question the tree already answered badly. Built in main from the
 * same entries `listDocs()` returns, so search and navigation cannot disagree about what exists, and
 * so `code`-audience pages are excluded by construction rather than by a second filter.
 */
export interface DocChunk {
  /** `"<docId>#<heading>"` — unique, and carries everything needed to navigate to it. */
  id: string;
  /** The owning page's tree id, i.e. what `docsRead` / `openDocsWindow` take. */
  docId: string;
  /** The page's H1 ("Timeline (NLE) — architecture & usage"). */
  doc: string;
  /** The heading this slice sits under. Empty for the preamble above the first heading. */
  heading: string;
  /** Section label for grouping in the UI ("User guide", "Reference", "Tutorial — Audio"). */
  section: string;
  /** The prose under the heading, flattened and truncated — enough to match and to preview. */
  text: string;
  /**
   * Who this slice is for, from the `<!-- audience:… -->` toggles in the markdown.
   *
   * ~22 of the reference pages are "architecture **and** usage" in one file. Rather than copying their
   * operator half into second files that would drift (this repo commits ~2.6×/day), the seam is marked
   * IN PLACE and read here. Contributor slices stay findable — they are still true, and an integrator
   * may want them — but they rank below operator prose, so searching "gray code" stops answering with
   * "Building the native addon".
   */
  audience: 'operator' | 'contributor';
}

/** The other app of the suite (suite plan Phase 3) — see ArtluxApi.suiteOtherApp. */
export interface SuiteOtherApp {
  app: 'show' | 'calibrator';
  name: string;
  /** The exe that would be started, or null: not installed (or not found). */
  exe: string | null;
  /** Where to get it when it is not installed. */
  downloadUrl: string;
}

export interface ArtluxApi {
  configureOutput(cfg: OutputConfig): void;
  /** One frame, encoded by shared/frameCodec.encodeFrame (binary handoff). */
  sendArtNet(frame: ArrayBuffer): void;
  onStatus(cb: (connected: boolean) => void): () => void;
  onDmxStats(cb: (stats: OutputStats) => void): () => void;
  /** Renderer → main: push ~1 Hz renderer frame-time stats for the Prometheus endpoint. */
  reportRenderStats(stats: RenderStats): void;
  /** E1f-3 (projector windows): covered by the native engine's own output window (stop drawing), or not. */
  onProjectorCovered?(cb: (covered: boolean) => void): () => void;
  /** E6h: the engine's last picture of this output across an engine death (null: drop it). */
  onProjectorHeld?(cb: (held: { w: number; h: number; data: Uint8Array } | null) => void): () => void;
  /** E1f: is the native engine running behind `--native-engine`? (Resolves false when it is off.) */
  nativeEngineEnabled?(): Promise<boolean>;
  /** True when the running engine was built WITH DLSS (its nvngx_dlss.dll beside it) — false in every stable build. */
  nativeEngineDlss?(): Promise<boolean>;
  /** E2: every display's CSS size by Electron id — what an app projector window on it would measure. */
  nativeEngineDisplays?(): Promise<Record<string, [number, number]>>;
  /** E1f: the effective document for the native engine — its JSON (which carries `rev`) and that rev. */
  nativeEngineDoc?(json: string, rev: number): void;
  /** E1f: one frame for the native engine — `{"rev":…,"t":…,"brightness":…,"hap":{…}}` as JSON. */
  nativeEngineTick?(json: string): void;
  /** E6a: one bake message for the native engine — `op` and its body as JSON (`{…}`); the engine's answer. */
  nativeEngineBake?(op: string, body: string): Promise<{ ok: boolean; value?: unknown; error?: string }>;
  /** Item 3: an output's calibration map for the native engine (once per map). */
  nativeEngineBakedMap?(key: string, w: number, h: number, uv: Float32Array, alpha: { w: number; h: number; data: Uint8Array } | null): void;
  /** E4a: the scene the engine's 3D view draws, as JSON (Simulator3D/engineView.ts). */
  nativeEngineScene3d?(json: string): void;
  /** E2: a raster surface's RGBA pixels (straight alpha, row 0 at the top) for its generation `gen`. */
  nativeEngineRaster?(surfaceId: string, gen: number, w: number, h: number, rgba: Uint8Array): void;
  /** E4a: open the engine's 3D view window at this camera (`{position,target,fov}`), or close it. */
  nativeEngineView3d?(open: boolean, camera: { position: number[]; target: number[]; fov: number } | null): void;
  /** E4a: the operator closed the engine's 3D view window from its title bar. */
  onNativeEngineView3dClosed?(cb: () => void): () => void;
  /** R2-2: photo mode's progress in the engine's 3D window. */
  onNativeEngineView3dPhoto?(cb: (p: { state: 'refining' | 'done' | 'idle'; samples: number; of: number }) => void): () => void;
  /** R2-2: save the engine's 3D window as a PNG — main asks where; null when the operator cancelled. */
  nativeEngineView3dSave?(): Promise<{ ok: boolean; path?: string; error?: string } | null>;
  /** E4b: a click in the engine's 3D view window picked a fixture, or (`model`) a venue model / screen; both null:
   *  empty space. `add` = Shift / Ctrl. */
  /** E4b: a click in the engine's 3D view. G1-3c: `point` — where it landed (the model, the world point, whether a scan). */
  onNativeEngineView3dPick?(cb: (id: string | null, add: boolean, model: string | null, point?: { model: string; world: [number, number, number]; scan: boolean } | null) => void): () => void;
  /** G1-3d: a drag handle the editor gave the engine's window, held there: its phase, id and (start / move) the pointer's ray. */
  onNativeEngineView3dHandle?(cb: (phase: 'start' | 'move' | 'end', id: string, o?: [number, number, number], d?: [number, number, number]) => void): () => void;
  /** D4d-2: Ctrl+Alt+Q in the engine's 3D view window — flip the editor's 3D layout (the window follows it). */
  onNativeEngineView3dLayout?(cb: () => void): () => void;
  /** E6i: the projector outputs (surface ids) whose app windows are covered — now, and on every change. */
  nativeEngineProjectorsCovered?(): Promise<string[]>;
  onNativeEngineProjectorsCovered?(cb: (ids: string[]) => void): () => void;
  /** E4b: a drag on the engine window's gizmo — the gesture so far. */
  onNativeEngineView3dGizmo?(cb: (phase: 'start' | 'move' | 'end', gesture: EngineGizmoGesture) => void): () => void;
  /**
   * Renderer → main: an uncaught renderer error. ALWAYS audited (even with the watchdog disabled);
   * in an armed broadcast install a root/stage fault also triggers the relaunch ladder. Fire-and-
   * forget by design — the reporting path must never be able to take the renderer down.
   */
  reportRendererFault(fault: RendererFault): void;
  /** Renderer → main: ship a batch of log records to the single writer. Fire-and-forget. */
  logRecords(records: LogRecord[]): void;
  configureInput(cfg: InputConfig): void;
  onDmxInput(cb: (frames: InputFrame[]) => void): () => void;
  // Persistence
  saveProject(data: ProjectData, path?: string): Promise<string | null>;
  openProject(): Promise<OpenProjectResult | null>;
  loadProjectPath(path: string): Promise<ProjectData | null>;
  /** Read another project WITHOUT opening it — cross-project import (docs/PROJECT-IMPORT.md).
      Asset paths come back absolute, as on any load; nothing else about the session changes. */
  peekProject(path: string): Promise<OpenProjectResult | null>;
  /** Pick a project file and peek it. Null when cancelled or unreadable. */
  peekProjectPick(): Promise<OpenProjectResult | null>;
  // Portable projects (folder + asset collection)
  newProjectFolder(): Promise<NewProjectFolder | null>;
  /** Prepare a folder the caller already picked (the launcher's --new-project= path). */
  prepareProjectFolder(root: string): Promise<NewProjectFolder>;
  openProjectFolder(): Promise<OpenProjectResult | null>;
  collectAssets(projectFile: string, data: ProjectData): Promise<CollectResult | null>;
  /** Pick a fresh folder and collect a self-contained copy there (leaves the current project untouched). */
  collectAssetsTo(data: ProjectData): Promise<(CollectResult & { projectFile: string }) | null>;
  exportRig(rig: RigData): Promise<string | null>;
  importRig(): Promise<RigData | null>;
  /** Write named workspaces to a `.artws` file the operator picks. Resolves the path, or null if
      cancelled. The payload is typed in the renderer (WorkspaceFile) and opaque here. */
  exportWorkspaces(file: unknown): Promise<string | null>;
  /** Read a `.artws` file back, unvalidated. The renderer decides whether to accept it. */
  importWorkspaces(): Promise<unknown | null>;
  getPrefs(): Promise<Prefs>;
  /** Resolves TRUE if the settings reached disk. False means they are in memory only and will be lost. */
  setPrefs(patch: Partial<Prefs>): Promise<boolean>;
  /** Clamp to [0.8, 2.0], persist to Prefs.uiScale, and apply to the main window immediately. */
  setUiScale(scale: number): Promise<void>;
  /** First-run default UI scale computed from the primary display (physical px vs OS scale). */
  detectUiScale(): Promise<number>;
  discoverDevices(): Promise<ArtNetDevice[]>;
  // Spout + NDI (video receive) moved to their plugins (generic pluginInvoke/Send/On bridge).
  // OSC (external control + LiDAR tracking) — receive-first; send is a scaffold.
  configureOsc(cfg: OscConfig): void;
  onOscMessage(cb: (msgs: OscMessage[]) => void): () => void;
  sendOsc(host: string, port: number, address: string, args: (number | string)[]): void;
  /** Timeline OSC tracks: send one frame's typed messages (fire-and-forget, batched to one IPC hop). */
  sendOscBatch(packets: OscOutPacket[]): void;
  /** Timeline OSC tracks: per-destination counters + the last OS-level send error. */
  oscSendStatus(): Promise<OscSendStatus[]>;
  listLocalAddrs(): Promise<string[]>;
  // HAP video + projector calibration moved to their plugins (generic pluginInvoke/Send bridge).
  /** Is the NVAPI scanout warp/blend addon available (Quadro/RTX-pro)? Else use the GLSL fallback. */
  nvwarpAvailable(): Promise<boolean>;
  /** Push a scanout warp mesh (verts = numVerts*6 XYUVRQ; src = [x,y,w,h]) to an Electron display. */
  nvwarpSetWarp(electronDisplayId: number, verts: number[], src: number[]): Promise<boolean>;
  /** Push a scanout intensity/blend map (w*h*3 RGB, 0..1) to an Electron display. */
  nvwarpSetIntensity(electronDisplayId: number, w: number, h: number, rgb: Float32Array): Promise<boolean>;
  /** Clear scanout warp + intensity from an Electron display. */
  nvwarpClear(electronDisplayId: number): void;
  /** Export projector warp+blend regions as an .mpcdi file (save dialog) → path, or null if cancelled.
   *  `replaceRemembered` writes over the file this machine plays (Prefs.calibrationFile) with no dialog —
   *  the ONLY path a renderer can name, so this cannot write anywhere else. */
  exportMpcdi(regions: MpcdiRegion[], opts?: { replaceRemembered?: boolean }): Promise<string | null>;
  /** The calibration file this machine plays, and its mtime (null when the file is missing). Null when
   *  none is set — the show plays live calibration. */
  rememberedCalibrationFile?(): Promise<{ path: string; mtimeMs: number | null } | null>;
  /** Import an .mpcdi file (open dialog) → regions, or null if cancelled/failed. */
  /**
   * Open an .mpcdi and return its regions WITH the path they came from. The path is not decoration:
   * a calibration describes an install and goes stale invisibly when the venue moves, so the one
   * thing an operator must be able to see is which file is loaded. Null when cancelled or unreadable.
   */
  /** Read a baked calibration. With `path`, reads it directly; without, asks the operator for one.
   *  The path form is what boot-time restore uses — a show machine has nobody to answer a dialog. */
  importMpcdi(path?: string): Promise<{ path: string; regions: MpcdiRegion[] } | null>;
  // App chrome
  onMenuAction(cb: (action: string) => void): () => void;
  getAppInfo(): Promise<AppInfo>;
  openExternal(url: string): void;
  // Startup splash (its own window; see main/splashWindow.ts). The editor renderer uses only
  // reportBootStatus — the other three are the splash window's own side of the conversation.
  /** Editor renderer → main: this window's plugin activation results (the splash's second wave). */
  reportBootStatus(entries: BootEntry[]): void;
  /** Splash → main: mounted; send the report. */
  splashReady(): void;
  /** Main → splash: the full report, re-sent on every change (idempotent — render it as-is). */
  onBootReport(cb: (r: BootReport) => void): () => void;
  /** Splash → main: close the splash window now. */
  splashDismiss(): void;
  /** Main → splash: run the exit fade; the window is destroyed a beat later regardless. */
  onSplashFadeOut(cb: () => void): () => void;
  /** Save-then-relaunch into broadcast mode (no editor UI; outputs + Art-Net only). */
  relaunchBroadcast(projectPath: string): void;
  /**
   * Save-then-relaunch with projector calibration on or off. A plain editor drops the calibration
   * plugin entirely, which is what keeps an open output cheap (60 fps against 17.6 with a calibrated
   * one); entering the workbench is therefore a relaunch, not a toggle — plugin activation happens
   * once per window, and the editor's projector windows must carry the same profile.
   */
  relaunchWithCalibration(on: boolean, projectPath: string): void;
  /**
   * The suite's other app (ArtLux Show ↔ ArtLux Calibrator): its display name, and the exe that would be
   * started, or null when it is not installed (the menu then says so instead of failing). Null overall
   * in the combined app, which has no other half.
   */
  suiteOtherApp(): Promise<SuiteOtherApp | null>;
  /** Open a detachable panel in its own window, or focus it if it is open (E5/W5). */
  openPanelWindow(panelId: string): void;
  /** In a panel window: its anchor panel and its saved dock tree, or null outside one. */
  panelWindowState(): Promise<{ anchor: string; tree: unknown } | null>;
  /** In a panel window: report its dock tree (persisted; tells main which panels it holds). */
  panelWindowTree(tree: unknown): void;
  /** In a panel window: main asks to show one of its panels. Returns the unsubscribe. */
  onPanelWindowReveal(cb: (panelId: string) => void): () => void;
  /** In the editor: the panels out in panel windows now (the detached timeline hides the drawer's copy). */
  panelWindowsOut(): Promise<string[]>;
  /** In the editor: called with that list whenever it changes. Returns the unsubscribe. */
  onPanelWindowsOut(cb: (ids: string[]) => void): () => void;
  /** A tab dragged out of this window (E5/W5l): main routes it to the window under the cursor. */
  dockDrag(phase: 'move' | 'drop' | 'end', panelId: string): Promise<{ ok: boolean }>;
  /** A tab from another window is over this one (client px), or left it (null). */
  onDockDragHover(cb: (h: { panelId: string; x: number; y: number } | null) => void): () => void;
  /** Take a tab from another window at (x, y); answer with dockDragDone(req, ok). */
  onDockDragDrop(cb: (d: { req: number; panelId: string; x: number; y: number }) => void): () => void;
  dockDragDone(req: number, ok: boolean): void;
  /** Ask main to pair this window with the engine owner (E5/W4). The port arrives as 'artlux:live-port'. */
  liveConnect(label: string): void;
  /** Hand the saved project to the other app: start it on `projectPath`, free the outputs, exit. */
  openInOtherApp(projectPath: string, exeHint?: string): void;
  /**
   * ArtLux Show: hand a scheduled recalibration to ArtLux Calibrator — save first; main frees the
   * outputs and exits on success. Resolves `{ ok: false, why }` (and the show keeps running) when it
   * cannot, e.g. the Calibrator is not installed.
   */
  suiteRecalibrate(job: { mode: 'check' | 'full' | 'revert'; surfaceId?: string }, projectPath: string): Promise<{ ok: boolean; why?: string }>;
  /** ArtLux Calibrator, at the end of a job: hand the machine back to ArtLux Show, in broadcast. */
  suiteHandBack(projectPath: string, outcome: string): void;
  // Unattended watchdog (self-healing for broadcast/show installs — see docs/WATCHDOG.md)
  /** Current watchdog arming state + circuit-breaker status + tail of the self-heal event log. */
  getWatchdogStatus(): Promise<WatchdogStatus>;
  /** Install the Tier-2 OS supervisor (Windows Scheduled Task). Needs elevation; returns a result. */
  installWatchdogTask(): Promise<{ ok: boolean; message: string }>;
  /** Remove the Tier-2 OS supervisor task. */
  uninstallWatchdogTask(): Promise<{ ok: boolean; message: string }>;
  /** Live push of each watchdog detection/recovery event (for the audit UI). */
  onWatchdogEvent(cb: (e: WatchdogEvent) => void): () => void;
  // Custom title bar (frameless window): window controls + menu roles.
  windowCommand(cmd: WindowCommand): void;
  isWindowMaximized(): Promise<boolean>;
  onWindowMaximizeChanged(cb: (maximized: boolean) => void): () => void;
  // Auto-update (user-gated: nothing downloads or installs without an explicit call)
  checkForUpdates(): void;
  downloadUpdate(): void;
  installUpdate(): void;
  onUpdate(cb: (e: UpdateEvent) => void): () => void;
  // 3D model import (used by the embedded 3D scene panel).
  pickModel(): Promise<string | null>;
  /** P3: pick an HDRI (.hdr / .exr) for the 3D scene's environment. */
  pickEnvironment?(): Promise<string | null>;
  /** P3: the prefiltered environment atlas of an HDRI, from main's cache — its key (path, size, date, three's
   *  revision) and the file when it is already made (null: the renderer makes it and stores it with envAtlasPut). */
  envAtlasGet?(path: string, rev: string): Promise<{ key: string; file: string | null; meta?: string | null } | null>;
  /** P3: store an atlas (RGBA half floats, w × h) under its key — returns the file the engine reads. P5: `meta`, a small
   *  JSON string kept beside it (the HDRI's bright patches, lifted out as lights), handed back by envAtlasGet. */
  envAtlasPut?(key: string, w: number, h: number, data: Uint8Array, meta?: string): Promise<string | null>;
  readModel(path: string): Promise<Uint8Array | null>;
  /** G1-2: whether a picked file is a Gaussian-splat capture (a .glb only when it carries KHR_gaussian_splatting). */
  isSplatFile?(path: string): Promise<boolean>;
  /** G1-2: the capture's cache (made by the engine when missing or stale). */
  prepareSplat?(path: string): Promise<SplatPrepared>;
  /** G1-2: the cache's point preview — x y z (f32) + RGBA8 a point. */
  splatPreview?(cache: string): Promise<Uint8Array | null>;
  /** G7: the editor's splats — a fixed cut of at most `budget` splats, in the engine's 48-byte GPU form, with their SH. */
  splatEditorCut?(cache: string, budget: number): Promise<SplatEditorCut | null>;
  /** 2026-12-21: the same cut as byte RANGES of a local cache file — read by the editor's splat worker itself (null: use splatEditorCut). */
  splatEditorPlan?(cache: string, budget: number): Promise<{ file: string; gpuAt: number; shAt: number | null; shd: number; shDegree: number; ranges: Array<[number, number]>; n: number; albedoK: number } | null>;
  /** G9-1: the scan's prepared cache saved where the operator chooses (to host for streaming) — the path, or null. */
  saveSplatForStreaming?(path: string, name: string): Promise<string | null>;
  /** G9-2: a scan's better cache is ready (a hosted Streamed SOG's finest level, after its coarse first look) — prepare it again. */
  onSplatReady?(cb: (path: string) => void): () => void;
  /** Export a .blend to .glb with Blender. `glbPath` defaults to a per-source file in userData. */
  convertBlend(blendPath: string, glbPath?: string): Promise<BlendConvertResult>;
  /** Replace the set of .blend files watched for saves. */
  watchBlends(list: BlendWatchEntry[]): void;
  /** The Blender executable this machine would use (Preferences, ARTLUX_BLENDER, or auto-detected). */
  findBlender(): Promise<string | null>;
  onBlendUpdating(cb: (source: string) => void): () => void;
  onBlendUpdated(cb: (r: BlendConvertResult & { source: string }) => void): () => void;
  // Generic file access (timeline video clips)
  readFile(path: string): Promise<Uint8Array | null>;
  /** Boot gate armed — main logs + resets its READ_FILE byte counter (cold-open diagnostics). */
  perfOpenArmed(): void;
  /** A previously-encoded thumbnail for (path, quantized time) — see src/main/thumbCache. */
  thumbGet(path: string, qt: number): Promise<Uint8Array | null>;
  /** Persist an encoded thumbnail so reopening a project does not re-decode it. Fire-and-forget. */
  thumbPut(path: string, qt: number, bytes: Uint8Array): void;
  // In-app Docs Browser (examples/tutorials + user guide)
  // DMX fixture library (bundled generated set + the operator's own profiles in userData).
  /** The whole catalogue, bundled + user, user rows winning on id. Cached in main. */
  fixtureLibraryIndex(): Promise<FixtureProfileSummary[]>;
  /**
   * Full profiles for one manufacturer key (the `<manufacturer>` half of a profile id), plus any
   * user profiles for that manufacturer. Returns [] for an unknown key rather than throwing.
   */
  fixtureLibraryGet(manufacturerKey: string): Promise<FixtureProfile[]>;
  /** USB serial devices that could be a DMX interface (ENTTEC DMX USB Pro and compatibles). */
  listSerialDevices(): Promise<Array<{ path: string; label: string }>>;
  /** Pick and import a .gdtf → a user profile carrying the manufacturer's own channels and meshes. */
  importGdtf(): Promise<{ id: string; model: string; notes: string[] } | null>;
  /** Save a custom fixture: one mode, one plain 8-bit channel per name, in the order given. */
  saveCustomFixture(name: string, channels: string[]): Promise<{ id: string; model: string; error?: string }>;
  docsList(): Promise<DocSection[]>;
  /** Every heading-sized slice of the shipped docs, for in-app search. Built once and cached in main. */
  docsSearchIndex(): Promise<DocChunk[]>;
  docsRead(id: string): Promise<DocContent | null>;
  /** Read a sibling image referenced by a doc (absolute path, validated under the docs roots). */
  docsReadAsset(absPath: string): Promise<DocAsset | null>;
  /** Open (or focus) the detached Docs & Tutorials window, optionally at a doc id. */
  openDocsWindow(id?: string): void;
  /** From the detached Docs window: load an example project into the main editor window. */
  docsOpenExample(absPath: string): void;
  pickVideo(): Promise<string | null>;
  /** Write a recorded LiDAR-blob take (JSON) to a sidecar `.lblob` file → absolute path. */
  saveTrackingTake(id: string, json: string): Promise<string | null>;
  // Asset library
  /** Pick media files of a category and copy them into the project's assets/ → AssetEntry[]. */
  importAssets(projectFile: string, type: AssetType): Promise<AssetEntry[]>;
  /** Copy a known file into the project's assets/ as an asset of `type` → AssetEntry (or null). */
  importAssetFile(projectFile: string, srcPath: string, type: AssetType, name?: string): Promise<AssetEntry | null>;
  /** Copy many known files into assets/ at once → where each landed, plus the library rows to add.
      Used by cross-project import; every copied file is admitted to the media scheme by the handler. */
  importAssetPaths(projectFile: string, paths: string[]): Promise<AssetImportResult>;
  /**
   * Walk the project's assets/ tree and return entries for media files the library doesn't have yet
   * (files copied in by hand, outside Import). `knownPaths` is every path the library holds today.
   * Copies nothing and modifies nothing on disk — the caller appends what it gets back.
   */
  scanAssets(projectFile: string, knownPaths: string[]): Promise<AssetEntry[]>;
  // Orphaned .lblob takes under assets/tracking/ — paths only, so an open costs a readdir rather than
  // a multi-megabyte parse per take. The renderer parses the ones an operator adopts.
  scanTakes(projectFile: string, knownPaths: string[]): Promise<string[]>;
  /** Reveal a file in the OS file manager. */
  showItemInFolder(path: string): void;
  /** Which of these paths exist on disk. */
  assetExists(paths: string[]): Promise<boolean[]>;
  /** Resolve a dropped File to its absolute path (Electron webUtils). */
  getPathForFile(file: File): string;
  /**
   * Admit a dropped file to `artlux-media://` when there is no project folder to copy it into.
   *
   * Call it ONLY on the no-project branch of a drop: with a folder open, `importAssetFile` copies the
   * file in and admits the copy, and admitting the original as well would keep a path readable that the
   * document does not reference. See IPC.MEDIA_ADMIT_DROPPED.
   */
  admitDroppedMedia(path: string): void;
  // Projector outputs (per-surface fullscreen on a physical display). The bridge
  // MessagePort arrives via a window 'artlux:projector-port' message (preload), not here.
  listDisplays(): Promise<DisplayInfo[]>;
  openProjector(surfaceId: string, displayId: number): void;
  closeProjector(surfaceId: string): void;
  setProjectorDisplay(surfaceId: string, displayId: number): void;
  onDisplaysChanged(cb: (displays: DisplayInfo[]) => void): () => void;
  /** A projector window was closed by the user (window X), so the renderer can drop its state. */
  onProjectorClosed(cb: (surfaceId: string) => void): () => void;
  // Generic plugin IPC bridge (channels namespaced under 'plugin:<channel>' by preload). First-party
  // plugins use these to talk to their own main-process entry without bespoke preload methods.
  pluginInvoke(channel: string, ...args: unknown[]): Promise<unknown>;
  pluginSend(channel: string, ...args: unknown[]): void;
  pluginOn(channel: string, cb: (...args: unknown[]) => void): () => void;
  // Can main hand this window GPU textures directly (Electron's `sharedTexture`)? False on an
  // Electron without it. A consumer that says yes still needs its CPU path: the GPU road also fails
  // per-frame for reasons this flag cannot see — a sender on another adapter, a driver that refuses
  // the share. See the preload's shared-texture relay, and `onSharedTexture` for the receiving end.
  sharedTextureSupported?: boolean;
}

// A GPU texture delivered to the main world by the preload's relay, as a `VideoFrame` — which is a
// `CanvasImageSource`, so it drops straight into anything that already draws a canvas or a video.
//
// ⚠ THE RECEIVER OWNS THE FRAME AND MUST `close()` IT. It is a clone sharing one GPU image; the
// preload has already released its own reference. Dropping one on the floor leaks a full-resolution
// GPU allocation, and these arrive at the sender's frame rate.
export interface SharedTextureMessage {
  kind: 'artlux:shared-texture';
  /** Names the producer, e.g. 'spout' — one relay serves every GPU source. */
  channel: string;
  /** Producer-defined description (size, format, sender name…), structured-cloned. */
  meta?: unknown;
  frame: VideoFrame;
}

declare global {
  interface Window {
    artlux?: ArtluxApi;
  }
}

/** P3: an HDRI environment (Scene3D.environmentMap) — every field but the path optional (ENV_MAP_DEFAULTS). */
export interface Scene3DEnvironmentMap {
  /** The panorama: an equirectangular .hdr or .exr. */
  path: string;
  /** How bright its light is (1 = as photographed). */
  intensity?: number;
  /** Turned about the vertical, in degrees. */
  rotation?: number;
  /** P4 — the panorama SEEN, Unreal's HDRI Backdrop (owner, 2026-12-01): 'off' (the dark stage), 'sky' (at infinity
   *  behind everything, the stage floor kept) or 'grounded' (a dome of radius `groundSize` m cut flat by the floor, the
   *  panorama projected from `groundHeight` m above it — the photo's ground replaces the stage floor and catches the
   *  rig's light and shadows); `blur` 0 sharp … 1. Rendered look only, both renderers.
   *  Unreal's Projection Center is (`groundX`, `groundHeight`, `groundZ`) — moved with a gizmo in the 3D view — and its
   *  Lighting Distance Factor `lightingDistance`: the share of `groundSize` round that centre where the ground catches
   *  the rig's light and shadows (beyond it, the bare photograph). */
  backdrop?: Scene3DBackdrop;
  blur?: number;
  groundHeight?: number;
  groundSize?: number;
  groundX?: number;
  groundZ?: number;
  lightingDistance?: number;
}
export type Scene3DBackdrop = 'off' | 'sky' | 'grounded';
export const ENV_MAP_DEFAULTS = { intensity: 1, rotation: 0, backdrop: 'off' as Scene3DBackdrop, blur: 0, groundHeight: 1.7, groundSize: 100,
  groundX: 0, groundZ: 0, lightingDistance: 0.5 } as const;

/** The engine's render settings (scene3D.render) — every field optional; RENDER_DEFAULTS holds what an absent one means
 *  (the engine's own defaults, view3d.rs `Render` — verify:invariants holds the two tables together). */
export interface Scene3DRender {
  /** Haze: in-scattering a metre (× Haze) — how bright a beam is in it. */
  hazeScatter?: number;
  /** Haze: extinction a metre (× Haze) — how fast light fades through it. */
  hazeAbsorb?: number;
  /** Haze: how far from the camera it is computed (m). */
  hazeRange?: number;
  /** Beams: how much they are smoothed over frames while things move (0 none … 0.98). */
  beamSmoothing?: number;
  /** Beams: points sampled along each crossing (0 = automatic: 3 with DLSS, 8 without). */
  beamSamples?: number;
  /** Bloom: strength, radius (0…1), threshold (how bright before it glows). */
  bloomStrength?: number;
  bloomRadius?: number;
  bloomThreshold?: number;
  /** The tone map's exposure. */
  exposure?: number;
  /** The room's fill light (the environment's intensity). */
  envIntensity?: number;
  /** The traced contact shadows' reach (m). */
  aoRadius?: number;
  /** Traced reflections on surfaces smoother than this roughness. */
  reflectCutoff?: number;
  shadows?: boolean;
  softShadows?: boolean;
  tracedAO?: boolean;
  bounce?: boolean;
  screenLight?: boolean;
  reflections?: boolean;
  projectorLight?: boolean;
  /** The beams in the haze seen in glossy reflections. */
  reflectHaze?: boolean;
  /** Photo mode: the samples it refines to, a path's bounces, the stillness before it starts (s). */
  photoSamples?: number;
  photoBounces?: number;
  photoDelay?: number;
  /** G3-4 — scans: the most splats one view draws, all scans together (MILLIONS; the level-of-detail budget), and the GPU
   *  memory (MB) their streamed pages may take. */
  splatBudget?: number;
  splatMemory?: number;
}
export const RENDER_DEFAULTS: Required<Scene3DRender> = {
  hazeScatter: 0.9, hazeAbsorb: 0.025, hazeRange: 60, beamSmoothing: 0.85, beamSamples: 0,
  bloomStrength: 0.2, bloomRadius: 0.4, bloomThreshold: 2.0, exposure: 1.1,
  envIntensity: 0.08, aoRadius: 0.6, reflectCutoff: 0.75,
  shadows: true, softShadows: true, tracedAO: true, bounce: true, screenLight: true, reflections: true, projectorLight: true, reflectHaze: true,
  photoSamples: 1024, photoBounces: 3, photoDelay: 0.3,
  splatBudget: 4, splatMemory: 2048,
};
