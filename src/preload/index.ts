import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
    IPC, type OutputConfig, type OutputStats, type InputConfig, type InputFrame, type ArtluxApi,
    type ProjectData, type RigData, type Prefs, type UpdateEvent, type BlendWatchEntry, type BlendConvertResult,
    type DisplayInfo, type OscConfig, type OscMessage, type OscOutPacket,
    type WindowCommand, type RenderStats, type WatchdogEvent, type RendererFault,
    type BootEntry, type BootReport, type LogRecord, type EngineGizmoGesture,
} from '../../shared/protocol';

const api: ArtluxApi = {
    configureOutput: (cfg: OutputConfig) => ipcRenderer.send(IPC.CONFIGURE, cfg),
    sendArtNet: (frame: ArrayBuffer) => ipcRenderer.send(IPC.FRAME, frame),
    onStatus: (cb: (connected: boolean) => void) => {
        const listener = (_e: unknown, connected: boolean) => cb(connected);
        ipcRenderer.on(IPC.STATUS, listener);
        return () => { ipcRenderer.removeListener(IPC.STATUS, listener); };
    },
    onDmxStats: (cb: (stats: OutputStats) => void) => {
        const listener = (_e: unknown, stats: OutputStats) => cb(stats);
        ipcRenderer.on(IPC.STATS, listener);
        return () => { ipcRenderer.removeListener(IPC.STATS, listener); };
    },
    reportRenderStats: (stats: RenderStats) => ipcRenderer.send(IPC.RENDER_STATS, stats),
    onProjectorHeld: (cb: (held: { w: number; h: number; data: Uint8Array } | null) => void) => {
        const listener = (_e: unknown, held: { w: number; h: number; data: Uint8Array } | null) => cb(held);
        ipcRenderer.on(IPC.PROJECTOR_HELD, listener);
        return () => { ipcRenderer.removeListener(IPC.PROJECTOR_HELD, listener); };
    },
    onProjectorCovered: (cb: (covered: boolean) => void) => {
        const listener = (_e: unknown, c: boolean) => cb(!!c);
        ipcRenderer.on(IPC.PROJECTOR_COVERED, listener);
        return () => { ipcRenderer.removeListener(IPC.PROJECTOR_COVERED, listener); };
    },
    nativeEngineEnabled: () => ipcRenderer.invoke(IPC.NATIVE_ENGINE_ENABLED) as Promise<boolean>,
    nativeEngineDlss: () => ipcRenderer.invoke(IPC.NATIVE_ENGINE_DLSS) as Promise<boolean>,
    nativeEngineDisplays: () => ipcRenderer.invoke(IPC.NATIVE_ENGINE_DISPLAYS) as Promise<Record<string, [number, number]>>,
    nativeEngineDoc: (json: string, rev: number) => ipcRenderer.send(IPC.NATIVE_ENGINE_DOC, json, rev),
    nativeEngineTick: (json: string) => ipcRenderer.send(IPC.NATIVE_ENGINE_TICK, json),
    nativeEngineBake: (op: string, body: string) => ipcRenderer.invoke(IPC.NATIVE_ENGINE_BAKE, op, body),
    nativeEngineBakedMap: (key: string, w: number, h: number, uv: Float32Array, alpha: { w: number; h: number; data: Uint8Array } | null) =>
        ipcRenderer.send(IPC.NATIVE_ENGINE_BAKED_MAP, key, w, h, uv, alpha),
    nativeEngineScene3d: (json: string) => ipcRenderer.send(IPC.NATIVE_ENGINE_SCENE3D, json),
    nativeEngineRaster: (surfaceId: string, gen: number, w: number, h: number, rgba: Uint8Array) => ipcRenderer.send(IPC.NATIVE_ENGINE_RASTER, surfaceId, gen, w, h, rgba),
    nativeEngineView3d: (open: boolean, camera: { position: number[]; target: number[]; fov: number } | null) => ipcRenderer.send(IPC.NATIVE_ENGINE_VIEW3D, !!open, camera),
    onNativeEngineView3dClosed: (cb: () => void) => {
        const listener = () => cb();
        ipcRenderer.on(IPC.NATIVE_ENGINE_VIEW3D_CLOSED, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_VIEW3D_CLOSED, listener); };
    },
    onNativeEngineView3dPhoto: (cb: (p: { state: 'refining' | 'done' | 'idle'; samples: number; of: number }) => void) => {
        const listener = (_e: unknown, p: { state: 'refining' | 'done' | 'idle'; samples: number; of: number }) => cb(p);
        ipcRenderer.on(IPC.NATIVE_ENGINE_VIEW3D_PHOTO, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_VIEW3D_PHOTO, listener); };
    },
    nativeEngineView3dSave: () => ipcRenderer.invoke(IPC.NATIVE_ENGINE_VIEW3D_SAVE) as Promise<{ ok: boolean; path?: string; error?: string } | null>,
    onNativeEngineView3dGizmo: (cb: (phase: 'start' | 'move' | 'end', gesture: EngineGizmoGesture) => void) => {
        const listener = (_e: unknown, phase: 'start' | 'move' | 'end', gesture: EngineGizmoGesture) => cb(phase, gesture);
        ipcRenderer.on(IPC.NATIVE_ENGINE_VIEW3D_GIZMO, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_VIEW3D_GIZMO, listener); };
    },
    nativeEngineProjectorsCovered: () => ipcRenderer.invoke(IPC.NATIVE_ENGINE_PROJECTORS_COVERED) as Promise<string[]>,
    onNativeEngineProjectorsCovered: (cb: (ids: string[]) => void) => {
        const listener = (_e: unknown, ids: string[]) => cb(Array.isArray(ids) ? ids : []);
        ipcRenderer.on(IPC.NATIVE_ENGINE_PROJECTORS_COVERED, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_PROJECTORS_COVERED, listener); };
    },
    onNativeEngineView3dLayout: (cb: () => void) => {
        const listener = () => cb();
        ipcRenderer.on(IPC.NATIVE_ENGINE_VIEW3D_LAYOUT, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_VIEW3D_LAYOUT, listener); };
    },
    onNativeEngineView3dHandle: (cb: (phase: 'start' | 'move' | 'end', id: string, o?: [number, number, number], d?: [number, number, number]) => void) => {
        const listener = (_e: unknown, phase: 'start' | 'move' | 'end', id: string, o?: [number, number, number], d?: [number, number, number]) => cb(phase, id, o, d);
        ipcRenderer.on(IPC.NATIVE_ENGINE_VIEW3D_HANDLE, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_VIEW3D_HANDLE, listener); };
    },
    onNativeEngineView3dPick: (cb: (id: string | null, add: boolean, model: string | null, point?: { model: string; world: [number, number, number]; scan: boolean } | null) => void) => {
        // G1-3c: `point` — where the click landed (main checked its shape).
        const listener = (_e: unknown, id: string | null, add: boolean, model: string | null, point?: { model: string; world: [number, number, number]; scan: boolean } | null) => cb(id, !!add, model ?? null, point ?? null);
        ipcRenderer.on(IPC.NATIVE_ENGINE_VIEW3D_PICK, listener);
        return () => { ipcRenderer.removeListener(IPC.NATIVE_ENGINE_VIEW3D_PICK, listener); };
    },
    // The white-screen channel. Deliberately `send` and not `invoke`: the reporter is called from a
    // React error boundary and from window.onerror, i.e. from a tree that is already failing — an
    // awaited round-trip there is one more thing that can throw.
    reportRendererFault: (fault: RendererFault) => ipcRenderer.send(IPC.RENDERER_FAULT, fault),
    logRecords: (records: LogRecord[]) => ipcRenderer.send(IPC.LOG_EVENT, records),
    configureInput: (cfg: InputConfig) => ipcRenderer.send(IPC.INPUT_CONFIGURE, cfg),
    onDmxInput: (cb: (frames: InputFrame[]) => void) => {
        const listener = (_e: unknown, frames: InputFrame[]) => cb(frames);
        ipcRenderer.on(IPC.INPUT_FRAME, listener);
        return () => { ipcRenderer.removeListener(IPC.INPUT_FRAME, listener); };
    },
    // Persistence
    saveProject: (data: ProjectData, path?: string) => ipcRenderer.invoke(IPC.PROJECT_SAVE, data, path),
    openProject: () => ipcRenderer.invoke(IPC.PROJECT_OPEN),
    loadProjectPath: (path: string) => ipcRenderer.invoke(IPC.PROJECT_LOAD_PATH, path),
    peekProject: (path: string) => ipcRenderer.invoke(IPC.PROJECT_PEEK, path),
    peekProjectPick: () => ipcRenderer.invoke(IPC.PROJECT_PEEK_PICK),
    newProjectFolder: () => ipcRenderer.invoke(IPC.PROJECT_NEW_FOLDER),
    prepareProjectFolder: (root: string) => ipcRenderer.invoke(IPC.PROJECT_PREPARE_FOLDER, root),
    openProjectFolder: () => ipcRenderer.invoke(IPC.PROJECT_OPEN_FOLDER),
    collectAssets: (projectFile: string, data: ProjectData) => ipcRenderer.invoke(IPC.PROJECT_COLLECT_ASSETS, projectFile, data),
    collectAssetsTo: (data: ProjectData) => ipcRenderer.invoke(IPC.PROJECT_COLLECT_TO, data),
    exportRig: (rig: RigData) => ipcRenderer.invoke(IPC.RIG_EXPORT, rig),
    importRig: () => ipcRenderer.invoke(IPC.RIG_IMPORT),
    exportWorkspaces: (file: unknown) => ipcRenderer.invoke(IPC.WORKSPACE_EXPORT, file),
    importWorkspaces: () => ipcRenderer.invoke(IPC.WORKSPACE_IMPORT),
    getPrefs: () => ipcRenderer.invoke(IPC.PREFS_GET),
    setPrefs: (patch: Partial<Prefs>) => ipcRenderer.invoke(IPC.PREFS_SET, patch),
    setUiScale: (scale: number) => ipcRenderer.invoke(IPC.UI_SCALE_SET, scale),
    detectUiScale: () => ipcRenderer.invoke(IPC.UI_SCALE_DETECT),
    discoverDevices: () => ipcRenderer.invoke(IPC.ARTNET_DISCOVER),
    // Spout + NDI moved to their plugins (@artlux/plugin-spout / -ndi) — they use the generic
    // pluginInvoke/Send/On bridge below.
    // OSC (external control + LiDAR tracking)
    configureOsc: (cfg: OscConfig) => ipcRenderer.send(IPC.OSC_CONFIGURE, cfg),
    // Each listener TAPS the stream in main (IPC.OSC_TAP), so main sends OSC to a window other than the
    // editor — a monitor in a panel window — only while something there listens (main/ipc.ts).
    onOscMessage: (cb: (msgs: OscMessage[]) => void) => {
        const listener = (_e: unknown, msgs: OscMessage[]) => cb(msgs);
        ipcRenderer.on(IPC.OSC_MESSAGE, listener);
        ipcRenderer.send(IPC.OSC_TAP, true);
        let on = true;
        return () => {
            if (!on) return;
            on = false;
            ipcRenderer.removeListener(IPC.OSC_MESSAGE, listener);
            ipcRenderer.send(IPC.OSC_TAP, false);
        };
    },
    sendOsc: (host: string, port: number, address: string, args: (number | string)[]) =>
        ipcRenderer.send(IPC.OSC_SEND, host, port, address, args),
    sendOscBatch: (packets: OscOutPacket[]) => ipcRenderer.send(IPC.OSC_SEND_BATCH, packets),
    oscSendStatus: () => ipcRenderer.invoke(IPC.OSC_SEND_STATUS),
    listLocalAddrs: () => ipcRenderer.invoke(IPC.OSC_LOCAL_ADDRS),
    // HAP video + projector calibration moved to their plugins (generic pluginInvoke/Send bridge).
    // NVAPI scanout warp/blend
    nvwarpAvailable: () => ipcRenderer.invoke(IPC.NVWARP_AVAILABLE),
    nvwarpSetWarp: (electronDisplayId: number, verts: number[], src: number[]) =>
        ipcRenderer.invoke(IPC.NVWARP_SET_WARP, electronDisplayId, verts, src),
    nvwarpSetIntensity: (electronDisplayId: number, w: number, h: number, rgb: Float32Array) =>
        ipcRenderer.invoke(IPC.NVWARP_SET_INTENSITY, electronDisplayId, w, h, rgb),
    nvwarpClear: (electronDisplayId: number) => ipcRenderer.send(IPC.NVWARP_CLEAR, electronDisplayId),
    // MPCDI interchange
    exportMpcdi: (regions: unknown[], opts?: { replaceRemembered?: boolean }) => ipcRenderer.invoke(IPC.MPCDI_EXPORT, regions, opts),
    rememberedCalibrationFile: () => ipcRenderer.invoke(IPC.MPCDI_REMEMBERED),
    importMpcdi: (path?: string) => ipcRenderer.invoke(IPC.MPCDI_IMPORT, path),
    // App chrome
    onMenuAction: (cb: (action: string) => void) => {
        const listener = (_e: unknown, action: string) => cb(action);
        ipcRenderer.on(IPC.MENU_ACTION, listener);
        return () => { ipcRenderer.removeListener(IPC.MENU_ACTION, listener); };
    },
    getAppInfo: () => ipcRenderer.invoke(IPC.APP_INFO),
    openExternal: (url: string) => ipcRenderer.send(IPC.OPEN_EXTERNAL, url),
    // Startup splash. The splash window loads THIS preload (like the docs window), so its three
    // methods live here rather than in a second bridge.
    reportBootStatus: (entries: BootEntry[]) => ipcRenderer.send(IPC.SPLASH_RENDERER_REPORT, entries),
    splashReady: () => ipcRenderer.send(IPC.SPLASH_READY),
    onBootReport: (cb: (r: BootReport) => void) => {
        const listener = (_e: unknown, report: BootReport) => cb(report);
        ipcRenderer.on(IPC.SPLASH_REPORT, listener);
        return () => { ipcRenderer.removeListener(IPC.SPLASH_REPORT, listener); };
    },
    splashDismiss: () => ipcRenderer.send(IPC.SPLASH_DISMISS),
    onSplashFadeOut: (cb: () => void) => {
        const listener = () => cb();
        ipcRenderer.on(IPC.SPLASH_FADE_OUT, listener);
        return () => { ipcRenderer.removeListener(IPC.SPLASH_FADE_OUT, listener); };
    },
    relaunchBroadcast: (projectPath: string) => ipcRenderer.send(IPC.APP_RELAUNCH_BROADCAST, projectPath),
    relaunchWithCalibration: (on: boolean, projectPath: string) => ipcRenderer.send(IPC.APP_RELAUNCH_PROFILE, on, projectPath),
    suiteOtherApp: () => ipcRenderer.invoke(IPC.SUITE_OTHER_APP),
    liveConnect: (label: string) => ipcRenderer.send(IPC.LIVE_CONNECT, label),
    openPanelWindow: (panelId: string) => ipcRenderer.send(IPC.PANEL_WINDOW_OPEN, panelId),
    panelWindowState: () => ipcRenderer.invoke(IPC.PANEL_WINDOW_STATE),
    panelWindowTree: (tree: unknown) => ipcRenderer.send(IPC.PANEL_WINDOW_TREE, tree),
    onPanelWindowReveal: (cb: (panelId: string) => void) => {
        const listener = (_e: unknown, id: string) => cb(id);
        ipcRenderer.on(IPC.PANEL_WINDOW_REVEAL, listener);
        return () => { ipcRenderer.removeListener(IPC.PANEL_WINDOW_REVEAL, listener); };
    },
    panelWindowsOut: () => ipcRenderer.invoke(IPC.PANEL_WINDOWS_OUT),
    onPanelWindowsOut: (cb: (ids: string[]) => void) => {
        const listener = (_e: unknown, ids: string[]) => cb(Array.isArray(ids) ? ids : []);
        ipcRenderer.on(IPC.PANEL_WINDOWS_OUT, listener);
        return () => { ipcRenderer.removeListener(IPC.PANEL_WINDOWS_OUT, listener); };
    },
    // A TAB DRAGGED BETWEEN WINDOWS (E5/W5l, main/panelWindows.ts): the source reports, main routes.
    dockDrag: (phase: 'move' | 'drop' | 'end', panelId: string) => ipcRenderer.invoke(IPC.DOCK_DRAG, phase, panelId),
    onDockDragHover: (cb: (h: { panelId: string; x: number; y: number } | null) => void) => {
        const listener = (_e: unknown, h: { panelId: string; x: number; y: number } | null) => cb(h);
        ipcRenderer.on(IPC.DOCK_DRAG_HOVER, listener);
        return () => { ipcRenderer.removeListener(IPC.DOCK_DRAG_HOVER, listener); };
    },
    onDockDragDrop: (cb: (d: { req: number; panelId: string; x: number; y: number }) => void) => {
        const listener = (_e: unknown, d: { req: number; panelId: string; x: number; y: number }) => cb(d);
        ipcRenderer.on(IPC.DOCK_DRAG_DROP, listener);
        return () => { ipcRenderer.removeListener(IPC.DOCK_DRAG_DROP, listener); };
    },
    dockDragDone: (req: number, ok: boolean) => ipcRenderer.send(IPC.DOCK_DRAG_DONE, req, ok),
    openInOtherApp: (projectPath: string, exeHint?: string) => ipcRenderer.send(IPC.SUITE_OPEN_IN_OTHER, projectPath, exeHint),
    suiteRecalibrate: (job: { mode: 'check' | 'full' | 'revert'; surfaceId?: string }, projectPath: string) => ipcRenderer.invoke(IPC.SUITE_RECALIBRATE, job, projectPath),
    suiteHandBack: (projectPath: string, outcome: string) => ipcRenderer.send(IPC.SUITE_HAND_BACK, projectPath, outcome),
    // Unattended watchdog (self-healing for broadcast/show installs)
    getWatchdogStatus: () => ipcRenderer.invoke(IPC.WATCHDOG_STATUS),
    installWatchdogTask: () => ipcRenderer.invoke(IPC.WATCHDOG_INSTALL_TASK),
    uninstallWatchdogTask: () => ipcRenderer.invoke(IPC.WATCHDOG_UNINSTALL_TASK),
    onWatchdogEvent: (cb: (e: WatchdogEvent) => void) => {
        const listener = (_e: unknown, evt: WatchdogEvent) => cb(evt);
        ipcRenderer.on(IPC.WATCHDOG_EVENT, listener);
        return () => { ipcRenderer.removeListener(IPC.WATCHDOG_EVENT, listener); };
    },
    // Custom title bar (frameless window)
    windowCommand: (cmd: WindowCommand) => ipcRenderer.send(IPC.WINDOW_COMMAND, cmd),
    isWindowMaximized: () => ipcRenderer.invoke(IPC.WINDOW_IS_MAXIMIZED),
    onWindowMaximizeChanged: (cb: (maximized: boolean) => void) => {
        const listener = (_e: unknown, maximized: boolean) => cb(maximized);
        ipcRenderer.on(IPC.WINDOW_MAXIMIZE_CHANGED, listener);
        return () => { ipcRenderer.removeListener(IPC.WINDOW_MAXIMIZE_CHANGED, listener); };
    },
    // Auto-update
    checkForUpdates: () => ipcRenderer.send(IPC.UPDATE_CHECK),
    downloadUpdate: () => ipcRenderer.send(IPC.UPDATE_DOWNLOAD),
    installUpdate: () => ipcRenderer.send(IPC.UPDATE_INSTALL),
    onUpdate: (cb: (e: UpdateEvent) => void) => {
        const listener = (_e: unknown, evt: UpdateEvent) => cb(evt);
        ipcRenderer.on(IPC.UPDATE_EVENT, listener);
        return () => { ipcRenderer.removeListener(IPC.UPDATE_EVENT, listener); };
    },
    // 3D model import (used by the embedded 3D scene panel)
    pickModel: () => ipcRenderer.invoke(IPC.SCENE_PICK_MODEL),
    pickEnvironment: () => ipcRenderer.invoke(IPC.SCENE_PICK_ENV),
    envAtlasGet: (path: string, rev: string) => ipcRenderer.invoke(IPC.SCENE_ENV_ATLAS_GET, path, rev),
    envAtlasPut: (key: string, w: number, h: number, data: Uint8Array, meta?: string) => ipcRenderer.invoke(IPC.SCENE_ENV_ATLAS_PUT, key, w, h, data, meta),
    readModel: (path: string) => ipcRenderer.invoke(IPC.SCENE_READ_MODEL, path),
    // G1-2: Gaussian-splat captures — main/splatCache.ts.
    isSplatFile: (path: string) => ipcRenderer.invoke(IPC.SPLAT_IS, path),
    prepareSplat: (path: string) => ipcRenderer.invoke(IPC.SPLAT_PREPARE, path),
    splatPreview: (cache: string) => ipcRenderer.invoke(IPC.SPLAT_PREVIEW, cache),
    splatEditorCut: (cache: string, budget: number) => ipcRenderer.invoke(IPC.SPLAT_EDITOR_CUT, cache, budget),
    splatEditorPlan: (cache: string, budget: number) => ipcRenderer.invoke(IPC.SPLAT_EDITOR_PLAN, cache, budget),
    saveSplatForStreaming: (path: string, name: string) => ipcRenderer.invoke(IPC.SPLAT_SAVE_STREAM, path, name),
    onSplatReady: (cb: (path: string) => void) => {
        const listener = (_e: unknown, path: string) => cb(path);
        ipcRenderer.on(IPC.SPLAT_READY, listener);
        return () => { ipcRenderer.removeListener(IPC.SPLAT_READY, listener); };
    },
    // Native .blend import — main runs Blender headless (main/blendImport.ts).
    convertBlend: (blendPath: string, glbPath?: string) => ipcRenderer.invoke(IPC.BLEND_CONVERT, blendPath, glbPath),
    watchBlends: (list: BlendWatchEntry[]) => ipcRenderer.send(IPC.BLEND_WATCH, list),
    findBlender: () => ipcRenderer.invoke(IPC.BLEND_FIND),
    onBlendUpdating: (cb: (source: string) => void) => {
        const listener = (_e: unknown, source: string) => cb(source);
        ipcRenderer.on(IPC.BLEND_UPDATING, listener);
        return () => { ipcRenderer.removeListener(IPC.BLEND_UPDATING, listener); };
    },
    onBlendUpdated: (cb: (r: BlendConvertResult & { source: string }) => void) => {
        const listener = (_e: unknown, r: BlendConvertResult & { source: string }) => cb(r);
        ipcRenderer.on(IPC.BLEND_UPDATED, listener);
        return () => { ipcRenderer.removeListener(IPC.BLEND_UPDATED, listener); };
    },
    readFile: (path: string) => ipcRenderer.invoke(IPC.READ_FILE, path),
    perfOpenArmed: () => ipcRenderer.send(IPC.PERF_OPEN_ARMED),
    thumbGet: (path: string, qt: number) => ipcRenderer.invoke(IPC.THUMB_GET, path, qt),
    thumbPut: (path: string, qt: number, bytes: Uint8Array) => ipcRenderer.send(IPC.THUMB_PUT, path, qt, bytes),
    // In-app Docs Browser (examples/tutorials + user guide)
    fixtureLibraryIndex: () => ipcRenderer.invoke(IPC.FIXTURE_LIBRARY_INDEX),
    fixtureLibraryGet: (manufacturerKey: string) => ipcRenderer.invoke(IPC.FIXTURE_LIBRARY_GET, manufacturerKey),
    listSerialDevices: () => ipcRenderer.invoke(IPC.SERIAL_DEVICES),
    importGdtf: () => ipcRenderer.invoke(IPC.FIXTURE_IMPORT_GDTF),
    saveCustomFixture: (name: string, channels: string[]) => ipcRenderer.invoke(IPC.FIXTURE_SAVE_CUSTOM, name, channels),
    docsList: () => ipcRenderer.invoke(IPC.DOCS_LIST),
    docsSearchIndex: () => ipcRenderer.invoke(IPC.DOCS_SEARCH_INDEX),
    docsRead: (id: string) => ipcRenderer.invoke(IPC.DOCS_READ, id),
    docsReadAsset: (absPath: string) => ipcRenderer.invoke(IPC.DOCS_READ_ASSET, absPath),
    openDocsWindow: (id?: string) => ipcRenderer.send(IPC.DOCS_OPEN_WINDOW, id),
    docsOpenExample: (absPath: string) => ipcRenderer.send(IPC.DOCS_OPEN_EXAMPLE, absPath),
    pickVideo: () => ipcRenderer.invoke(IPC.PICK_VIDEO),
    saveTrackingTake: (id: string, json: string) => ipcRenderer.invoke(IPC.SAVE_TRACKING_TAKE, id, json),
    // Asset library
    importAssets: (projectFile: string, type) => ipcRenderer.invoke(IPC.IMPORT_ASSETS, projectFile, type),
    importAssetFile: (projectFile: string, srcPath: string, type, name?: string) => ipcRenderer.invoke(IPC.IMPORT_ASSET_FILE, projectFile, srcPath, type, name),
    importAssetPaths: (projectFile: string, paths: string[]) => ipcRenderer.invoke(IPC.IMPORT_ASSET_PATHS, projectFile, paths),
    scanAssets: (projectFile: string, knownPaths: string[]) => ipcRenderer.invoke(IPC.SCAN_ASSETS, projectFile, knownPaths),
    scanTakes: (projectFile: string, knownPaths: string[]) => ipcRenderer.invoke(IPC.SCAN_TAKES, projectFile, knownPaths),
    showItemInFolder: (path: string) => ipcRenderer.send(IPC.SHOW_ITEM_IN_FOLDER, path),
    assetExists: (paths: string[]) => ipcRenderer.invoke(IPC.ASSET_EXISTS, paths),
    getPathForFile: (file: File) => webUtils.getPathForFile(file),
    // Admit a dropped file to the media scheme when there is no project folder to copy it into. See
    // IPC.MEDIA_ADMIT_DROPPED for why this exists and what it does (and does not) widen.
    admitDroppedMedia: (path: string) => ipcRenderer.send(IPC.MEDIA_ADMIT_DROPPED, path),
    // Projector outputs
    listDisplays: () => ipcRenderer.invoke(IPC.PROJECTOR_LIST_DISPLAYS),
    openProjector: (surfaceId: string, displayId: number) => ipcRenderer.send(IPC.PROJECTOR_OPEN, surfaceId, displayId),
    closeProjector: (surfaceId: string) => ipcRenderer.send(IPC.PROJECTOR_CLOSE, surfaceId),
    setProjectorDisplay: (surfaceId: string, displayId: number) => ipcRenderer.send(IPC.PROJECTOR_SET_DISPLAY, surfaceId, displayId),
    onDisplaysChanged: (cb: (displays: DisplayInfo[]) => void) => {
        const listener = (_e: unknown, displays: DisplayInfo[]) => cb(displays);
        ipcRenderer.on(IPC.PROJECTOR_DISPLAYS_CHANGED, listener);
        return () => { ipcRenderer.removeListener(IPC.PROJECTOR_DISPLAYS_CHANGED, listener); };
    },
    onProjectorClosed: (cb: (surfaceId: string) => void) => {
        const listener = (_e: unknown, surfaceId: string) => cb(surfaceId);
        ipcRenderer.on(IPC.PROJECTOR_CLOSED, listener);
        return () => { ipcRenderer.removeListener(IPC.PROJECTOR_CLOSED, listener); };
    },
    // Generic plugin IPC bridge. contextIsolation keeps plugin code out of preload and `artlux` is
    // built once, so first-party plugins can't add their own named methods. Instead they funnel all
    // main↔renderer traffic through these three forwarders, namespaced under 'plugin:<channel>'.
    // `pluginOn` adds an independent listener per call (multiple subscribers coexist, like onOscMessage),
    // and delivery preserves the caller's argument shape (a plugin batches its own firehose into one arg).
    pluginInvoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke('plugin:' + channel, ...args),
    pluginSend: (channel: string, ...args: unknown[]) => ipcRenderer.send('plugin:' + channel, ...args),
    pluginOn: (channel: string, cb: (...args: unknown[]) => void) => {
        const listener = (_e: unknown, ...args: unknown[]) => cb(...args);
        ipcRenderer.on('plugin:' + channel, listener);
        return () => { ipcRenderer.removeListener('plugin:' + channel, listener); };
    },
};

// Bridge MessagePort: a MessagePort can't survive being passed through a contextBridge
// callback (contextIsolation strips its methods), so forward it into the main world with
// window.postMessage — which preserves the transferred port. Buffer ports until the renderer
// signals readiness (it posts 'artlux:projector-ready' after attaching its listener), because
// transferring to a not-yet-listening window would drop the port. Projector outputs have one
// port each, tagged by surfaceId, so they queue.
const pendingProjectorPorts: { surfaceId: string; port: MessagePort }[] = [];
let rendererReady = false;
const flushPorts = () => {
    if (!rendererReady) return;
    while (pendingProjectorPorts.length) {
        const { surfaceId, port } = pendingProjectorPorts.shift()!;
        window.postMessage({ kind: 'artlux:projector-port', surfaceId }, '*', [port]);
    }
};
ipcRenderer.on(IPC.PROJECTOR_PORT, (e, payload: { surfaceId: string }) => {
    const port = e.ports[0];
    if (port) pendingProjectorPorts.push({ surfaceId: payload?.surfaceId, port });
    flushPorts();
});

// The OUTPUT port, forwarded the same way and for the same reason (a MessagePort cannot survive the
// contextBridge). The renderer relays it into the frame-engine worker, so packed universes reach main
// without the main thread being involved at all.
//
// Buffered on its own queue rather than reusing the projector one: this port arrives on did-finish-load
// in EVERY mode, including headless, where nothing ever posts 'artlux:projector-ready' — sharing the
// queue would leave it parked forever in exactly the run that needs it most. Its own readiness signal
// is 'artlux:engine-ready', posted by the renderer once it is listening.
let pendingEnginePort: MessagePort | null = null;
let engineReady = false;
const flushEnginePort = () => {
    if (!engineReady || !pendingEnginePort) return;
    const port = pendingEnginePort;
    pendingEnginePort = null;
    window.postMessage({ kind: 'artlux:engine-port' }, '*', [port]);
};
ipcRenderer.on(IPC.ENGINE_PORT, (e) => {
    const port = e.ports[0];
    if (port) pendingEnginePort = port;
    flushEnginePort();
});
// ── THE SHOW HOST PORT (E5/W3) ───────────────────────────────────────────────────────────────────
// The same relay as the engine port above, for the same reason (contextIsolation strips a
// MessagePort's methods, so it travels by window.postMessage), with the same buffering: the port is
// held until the page says 'artlux:showhost-ready', so a port that arrives before state/hostLink.ts has
// loaded is not lost. A later port (a host restart) replaces an unflushed one.
let pendingHostPort: MessagePort | null = null;
let hostReady = false;
const flushHostPort = () => {
    if (!hostReady || !pendingHostPort) return;
    const port = pendingHostPort;
    pendingHostPort = null;
    window.postMessage({ kind: 'artlux:showhost-port' }, '*', [port]);
};
// ── THE LIVE CHANNEL PORTS (E5/W4) ───────────────────────────────────────────────────────────────
// Same relay again, but a QUEUE, not a slot: the editor (the engine owner) receives one port per client,
// and a 'drop' notice carries no port at all — both must reach the page in order. Held until the page
// says 'artlux:live-ready' (renderer/live/*.ts posts it once it listens).
const pendingLive: Array<{ payload: unknown; port?: MessagePort }> = [];
let liveReady = false;
const flushLive = () => {
    if (!liveReady) return;
    while (pendingLive.length) {
        const { payload, port } = pendingLive.shift()!;
        window.postMessage({ kind: 'artlux:live-port', payload }, '*', port ? [port] : []);
    }
};
ipcRenderer.on(IPC.LIVE_PORT, (e, payload: unknown) => {
    pendingLive.push({ payload, port: e.ports[0] });
    flushLive();
});
ipcRenderer.on(IPC.SHOW_HOST_PORT, (e) => {
    const port = e.ports[0];
    if (port) pendingHostPort = port;
    flushHostPort();
});
// ── SHARED GPU TEXTURES ──────────────────────────────────────────────────────────────────────────
// A GPU texture handed to the renderer WITHOUT the pixels ever reaching system memory. Main imports a
// native shared texture (Electron's `sharedTexture`) and sends it here; we turn it into a `VideoFrame`
// and forward that into the main world.
//
// WHY THIS IS IN THE PRELOAD AND NOT ON THE PLUGIN BRIDGE. `pluginSend/On` forward their arguments
// over ipcRenderer, which serialises with the structured clone algorithm — and an imported shared
// texture is not clonable. Nor could a plugin register the receiver itself: `sharedTexture` lives in
// the preload's isolated world, which plugin code never runs in. So this is a first-party seam, the
// deliberate exception to "plugins talk over the generic bridge". It is GENERIC rather than
// Spout-shaped — the sender names a channel — because NDI receive and any future GPU source want the
// identical road, and a second copy of this would be a second thing to keep correct.
//
// ⚠ The relay is `window.postMessage`, NOT the contextBridge, for the same reason the MessagePorts
// above are: contextIsolation strips these objects' methods. A VideoFrame posted this way is CLONED —
// the clone shares the underlying GPU image but owns its own reference, which is why we can close
// ours immediately and why the MAIN WORLD MUST CLOSE ITS OWN. A missed close leaks a 1080p GPU
// allocation per frame; at 30 Hz that is VRAM exhaustion in seconds, not minutes.
//
// `sharedTexture` is one of the few APIs available in a SANDBOXED preload (verified: alongside
// contextBridge/ipcRenderer/webFrame), so none of this needs the sandbox relaxed.
try {
    const st = (require('electron') as typeof import('electron')).sharedTexture;
    // Declared async because Electron types the receiver as returning a promise — it awaits the
    // callback before considering the hand-off done. Everything inside is synchronous: the frame is
    // taken, forwarded and released before we return, so nothing is in flight past that await.
    st?.setSharedTextureReceiver(async (data: Electron.ReceivedSharedTextureData, ...args: unknown[]) => {
        const channel = typeof args[0] === 'string' ? args[0] : '';
        const meta = args[1];
        const imported = data?.importedSharedTexture;
        if (!imported) return;
        try {
            const frame = imported.getVideoFrame();
            window.postMessage({ kind: 'artlux:shared-texture', channel, meta, frame }, '*');
            // Our references, not the main world's. The posted clone stays valid.
            frame.close();
        } catch {
            /* a frame we cannot convert is a dropped frame, never a thrown one — the producer is
               free-running and there is no one here to report to */
        } finally {
            imported.release();
        }
    });
    api.sharedTextureSupported = true;
} catch {
    // No sharedTexture in this Electron, or the receiver would not register. The feature is simply
    // unavailable; every consumer keeps its CPU path.
    api.sharedTextureSupported = false;
}

window.addEventListener('message', (e) => {
    if (e.data === 'artlux:projector-ready') {
        rendererReady = true;
        flushPorts();
    } else if (e.data === 'artlux:engine-ready') {
        engineReady = true;
        flushEnginePort();
    } else if (e.data === 'artlux:showhost-ready') {
        hostReady = true;
        flushHostPort();
    } else if (e.data === 'artlux:live-ready') {
        liveReady = true;
        flushLive();
    }
});

contextBridge.exposeInMainWorld('artlux', api);
