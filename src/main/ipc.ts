import { app, ipcMain, shell, dialog, BrowserWindow, screen } from 'electron';
import { copyFile, readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { IPC, type OutputConfig, type InputConfig, type ProjectData, type RigData, type Prefs, type OscConfig, type OscOutPacket, type AssetType, type WindowCommand, type RendererFault, type LogRecord, type BlendWatchEntry } from '../../shared/protocol';
import * as output from './transport/outputManager';
import { noteOutputConfig, noteDoc, noteTick, engineBake, noteScene3d, noteView3d, saveView3d, engineEnabled, engineHasDlss, noteBakedMap, noteRaster, engineWireStats, projectorsCovered } from './engineHost';
import * as input from './transport/input';
import * as discovery from './transport/discovery';
import * as osc from './transport/oscManager';
import * as nvwarp from './nvwarpManager';
import { buildMpcdi, parseMpcdi, type MpcdiRegion } from './mpcdi';
import * as persistence from './persistence';
import * as blendImport from './blendImport';
import * as envAtlas from './envAtlas';
import * as splatCache from './splatCache';
import * as uiScale from './uiScale';
import * as projectFolder from './projectFolder';
import * as mediaAccess from './mediaAccess';
import * as thumbCache from './thumbCache';
import * as docs from './docs';
import * as fixtureLibrary from './fixtureLibrary';
import { importGdtf } from './gdtf';
import * as metrics from './metrics';
import * as watchdog from './watchdog';
import * as logger from './logger';
import { rebuildAppMenu } from './menu';
import { allowClose, cancelClose, closeAsking } from './closeGuard';
import { activateMainPlugins } from './host/plugins';

// READ_FILE accounting for the cold-open bench (metric D — bytes read vs. bytes actually shown).
// Module-level, not per-registerIpc: the counter must survive for the process's life and there is
// exactly one main process. Reset by PERF_OPEN_ARMED (the renderer's boot gate arming).
const readStats = { calls: 0, bytes: 0, ms: 0, maxBytes: 0, maxPath: '' };

// Wire renderer IPC to the native Art-Net transport and report status back.
export function registerIpc(getWindow: () => BrowserWindow | null): void {
    const sendStatus = (connected: boolean) => {
        getWindow()?.webContents.send(IPC.STATUS, connected);
    };

    ipcMain.on(IPC.CONFIGURE, (_e, cfg: OutputConfig) => {
        try {
            output.configure(cfg);
            noteOutputConfig(cfg);   // E1f: the native engine sends with the same settings
            sendStatus(true);
        } catch (err) {
            console.error('[ipc] configure failed', err);
            sendStatus(false);
        }
    });

    // E1f: the native engine's live link — relayed as-is (engineHost.ts); a no-op when the engine is off.
    ipcMain.handle(IPC.NATIVE_ENGINE_ENABLED, () => engineEnabled());
    ipcMain.handle(IPC.NATIVE_ENGINE_DLSS, () => engineHasDlss());
    ipcMain.handle(IPC.NATIVE_ENGINE_PROJECTORS_COVERED, () => projectorsCovered());
    ipcMain.handle(IPC.NATIVE_ENGINE_DISPLAYS, () => Object.fromEntries(screen.getAllDisplays().map((d) => [String(d.id), [d.bounds.width, d.bounds.height]])));
    ipcMain.on(IPC.NATIVE_ENGINE_DOC, (_e, json: string, rev: number) => { if (typeof json === 'string') noteDoc(json, Number(rev)); });
    ipcMain.on(IPC.NATIVE_ENGINE_TICK, (_e, json: string) => { if (typeof json === 'string') noteTick(json); });
    ipcMain.handle(IPC.NATIVE_ENGINE_BAKE, (_e, op: string, body: string) => engineBake(String(op), typeof body === 'string' ? body : '{}'));
    ipcMain.on(IPC.NATIVE_ENGINE_SCENE3D, (_e, json: string) => { if (typeof json === 'string' && json.startsWith('{')) noteScene3d(json); });
    ipcMain.on(IPC.NATIVE_ENGINE_VIEW3D, (_e, open: boolean, camera: unknown) => noteView3d(!!open, camera));
    // R2-2: Save still — the PATH is chosen here (a dialog), never sent by the renderer; the engine writes the PNG.
    // ARTLUX_VIEW3D_SAVE_TO stands in for the dialog (the tests: no operator to answer it).
    ipcMain.handle(IPC.NATIVE_ENGINE_VIEW3D_SAVE, async (e) => {
        let path = process.env.ARTLUX_VIEW3D_SAVE_TO || '';
        if (!path) {
            const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined;
            const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
            const opts = { title: 'Save the 3D view', defaultPath: `artlux-3d-${stamp}.png`, filters: [{ name: 'PNG image', extensions: ['png'] }] };
            const res = parent ? await dialog.showSaveDialog(parent, opts) : await dialog.showSaveDialog(opts);
            if (res.canceled || !res.filePath) return null;
            path = res.filePath;
        }
        return saveView3d(path);
    });
    ipcMain.on(IPC.NATIVE_ENGINE_RASTER, (_e, surfaceId: string, gen: number, w: number, h: number, rgba: Uint8Array) => {
        if (typeof surfaceId === 'string' && rgba instanceof Uint8Array && rgba.length === Number(w) * Number(h) * 4) noteRaster(surfaceId, Number(gen), Number(w), Number(h), rgba);
    });
    ipcMain.on(IPC.NATIVE_ENGINE_BAKED_MAP, (_e, key: string, w: number, h: number, uv: Float32Array, alpha: { w: number; h: number; data: Uint8Array } | null) => {
        if (typeof key === 'string' && uv instanceof Float32Array) noteBakedMap(key, Number(w), Number(h), uv, alpha);
    });

    ipcMain.on(IPC.FRAME, (_e, frame: ArrayBuffer | Uint8Array) => {
        if (!output.isReady()) return;
        output.sendFrame(frame);
    });

    // Renderer frame-time stats (~1 Hz) → Prometheus gauges. Fire-and-forget; broadcast/headless have
    // no HUD, so this is their only frame-health signal. Cheap: four gauge writes.
    ipcMain.on(IPC.RENDER_STATS, (_e, stats: metrics.RenderTimingStats) => {
        metrics.updateRenderStats(stats);
        watchdog.noteRenderStats(stats); // heartbeat: renderer frame loop alive (render-stall detector)
    });

    // An uncaught renderer error — the white screen. See services/faultReporter.ts for why nothing
    // else in the watchdog can see this.
    //
    // SENDER IDENTITY IS LOAD-BEARING. A projector or docs window shares this preload and this
    // channel; a throw in one of those must be AUDITED but must never relaunch the show, and must
    // never be logged as the main window's. (cf. the WINDOW_COMMAND handler below, which resolved
    // getWindow() regardless of sender until this wave — that is how the docs window's close button
    // came to close the editor.)
    ipcMain.on(IPC.RENDERER_FAULT, (e, fault: RendererFault) => {
        const from = BrowserWindow.fromWebContents(e.sender) === getWindow() ? 'main' : 'aux';
        watchdog.noteRendererFault(fault, from);
    });

    // ---- The machine log (plans/machine-logging.md) ----
    // Main is the SINGLE WRITER; every other process ships batches here. Records arrive already
    // level-gated and already stamped with their own process, clocks and sequence — `ingest` preserves
    // all three, because renumbering would destroy the one property that makes a `seq` gap mean
    // "records were dropped" rather than "nothing happened".
    ipcMain.on(IPC.LOG_EVENT, (_e, records: LogRecord[]) => logger.ingest(records));

    // ---- Unattended watchdog (self-healing; Tier-1 lives in ./watchdog, armed in index.ts) ----
    ipcMain.handle(IPC.WATCHDOG_STATUS, () => watchdog.status());
    ipcMain.handle(IPC.WATCHDOG_INSTALL_TASK, () => watchdog.installTask());
    ipcMain.handle(IPC.WATCHDOG_UNINSTALL_TASK, () => watchdog.uninstallTask());

    ipcMain.on(IPC.INPUT_CONFIGURE, (_e, cfg: InputConfig) => {
        input.configureInput(cfg, (frames) => {
            getWindow()?.webContents.send(IPC.INPUT_FRAME, frames);
        });
    });

    // ---- Persistence (request/response via handle/invoke) ----
    // Recents change on save/open/load → rebuild the menu's Open-Recent submenu.
    ipcMain.handle(IPC.PROJECT_SAVE, async (_e, data: ProjectData, path?: string) => {
        const r = await persistence.saveProject(getWindow(), data, path);
        rebuildAppMenu();
        return r;
    });
    ipcMain.handle(IPC.PROJECT_OPEN, async () => {
        const r = await persistence.openProject(getWindow());
        rebuildAppMenu();
        return r;
    });
    ipcMain.handle(IPC.PROJECT_LOAD_PATH, (_e, path: string) => {
        const r = persistence.loadProjectPath(path);
        rebuildAppMenu();
        return r;
    });
    // Portable projects: create/open a project folder + collect assets into it.
    ipcMain.handle(IPC.PROJECT_NEW_FOLDER, () => projectFolder.newProjectFolder(getWindow()));
    ipcMain.handle(IPC.PROJECT_PREPARE_FOLDER, (_e, root: string) => projectFolder.prepareNewProjectFolder(root));
    ipcMain.handle(IPC.PROJECT_OPEN_FOLDER, async () => {
        const projectFile = await projectFolder.pickProjectFolder(getWindow());
        if (!projectFile) return null;
        const data = persistence.loadProjectPath(projectFile); // resolves relative paths + records recent
        rebuildAppMenu();
        return data ? { path: projectFile, data } : null;
    });
    ipcMain.handle(IPC.PROJECT_COLLECT_ASSETS, (_e, projectFile: string, data: ProjectData) =>
        projectFolder.collectAssets(projectFile, data));
    ipcMain.handle(IPC.PROJECT_COLLECT_TO, (_e, data: ProjectData) =>
        projectFolder.collectAssetsToFolder(getWindow(), data));
    ipcMain.handle(IPC.RIG_EXPORT, (_e, rig: RigData) => persistence.exportRig(getWindow(), rig));
    ipcMain.handle(IPC.RIG_IMPORT, () => persistence.importRig(getWindow()));
    // Cross-project import: read-only, and NO rebuildAppMenu() — peeking another project must not
    // touch the recents the File menu is built from. See persistence.peekProject.
    ipcMain.handle(IPC.PROJECT_PEEK, (_e, path: string) => persistence.peekProject(path));
    ipcMain.handle(IPC.PROJECT_PEEK_PICK, () => persistence.peekProjectPick(getWindow()));
    ipcMain.handle(IPC.WORKSPACE_EXPORT, (_e, file: unknown) => persistence.exportWorkspaces(getWindow(), file));
    ipcMain.handle(IPC.WORKSPACE_IMPORT, () => persistence.importWorkspaces(getWindow()));
    ipcMain.handle(IPC.PREFS_GET, () => persistence.getPrefs());
    // Returns whether it reached DISK. The renderer needs this: a settings write that fails silently
    // is how a commissioned speaker patch disappears overnight (see persistence.setPrefs).
    ipcMain.handle(IPC.PREFS_SET, (_e, patch: Partial<Prefs>) => persistence.setPrefs(patch));
    ipcMain.handle(IPC.UI_SCALE_SET, (_e, scale: number) => { uiScale.setUiScale(getWindow(), scale); });
    ipcMain.handle(IPC.UI_SCALE_DETECT, () => uiScale.detectDefaultUiScale());
    ipcMain.handle(IPC.ARTNET_DISCOVER, () => discovery.discover());

    // 3D Scene venue model: pick a GLB/glTF, and read its bytes (renderer wraps them in
    // a Blob URL for drei useGLTF — avoids file:// in the sandboxed renderer).
    ipcMain.handle(IPC.SCENE_PICK_MODEL, async () => {
        const parent = BrowserWindow.getFocusedWindow() ?? getWindow();
        const opts = {
            title: 'Import venue model',
            properties: ['openFile' as const],
            // .blend is converted by Blender on the way in — see blendImport.ts. G1-2: a Gaussian-splat capture too
            // (a scanned venue — splatCache.ts); a SOG unzipped is picked by its meta.json, XGRIDS by meta.lcc / .lcc2.
            filters: [
                { name: '3D model or scanned venue', extensions: ['glb', 'gltf', 'blend', ...splatCache.SPLAT_EXTS, 'json'] },
                { name: '3D Model', extensions: ['glb', 'gltf', 'blend'] },
                { name: 'Gaussian splats (scanned venue)', extensions: [...splatCache.SPLAT_EXTS, 'json', 'glb'] },
            ],
        };
        const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
        return res.canceled || !res.filePaths[0] ? null : res.filePaths[0];
    });
    ipcMain.handle(IPC.BLEND_CONVERT, (_e, blendPath: string, glbPath?: string) => blendImport.convertBlend(blendPath, glbPath));
    ipcMain.handle(IPC.BLEND_FIND, () => blendImport.findBlender());
    ipcMain.on(IPC.BLEND_WATCH, (_e, list: BlendWatchEntry[]) => blendImport.setWatched(Array.isArray(list) ? list : [], getWindow));
    // P3 — AN HDRI ENVIRONMENT: pick the panorama; its prefiltered atlas (made by three in the renderer — envAtlas.ts)
    // cached under userData/env-atlas by the file's path, size, date and three's revision, for the engine to read.
    ipcMain.handle(IPC.SCENE_PICK_ENV, async () => {
        const parent = BrowserWindow.getFocusedWindow() ?? getWindow();
        const opts = { title: 'Choose an HDRI environment', properties: ['openFile' as const],
            filters: [{ name: 'HDRI panorama', extensions: ['hdr', 'exr'] }] };
        const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
        return res.canceled || !res.filePaths[0] ? null : res.filePaths[0];
    });
    ipcMain.handle(IPC.SCENE_ENV_ATLAS_GET, (_e, path: string, rev: string) => envAtlas.get(path, rev));
    ipcMain.handle(IPC.SCENE_ENV_ATLAS_PUT, (_e, key: string, w: number, h: number, data: Uint8Array, meta?: string) => envAtlas.put(key, w, h, data, meta));
    ipcMain.handle(IPC.SPLAT_IS, (_e, path: string) => splatCache.isSplatFile(path));
    ipcMain.handle(IPC.SPLAT_PREPARE, (_e, path: string) => splatCache.prepare(path));
    ipcMain.handle(IPC.SPLAT_PREVIEW, (_e, cache: string) => splatCache.preview(cache));
    ipcMain.handle(IPC.SPLAT_EDITOR_CUT, (_e, cache: string, budget: number) => splatCache.editorCut(cache, budget));
    ipcMain.handle(IPC.SPLAT_EDITOR_PLAN, (_e, cache: string, budget: number) => splatCache.editorPlan(cache, budget));
    // G9-2: a scan's better cache (a hosted Streamed SOG's finest level) is ready — every window prepares it again.
    splatCache.setSplatReady((path) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(IPC.SPLAT_READY, path); });
    // G9-1: "Save for streaming" — the scan's prepared cache (made on this machine) copied where the operator chooses, to
    // put on a web server; the project then names its URL (Add a scan from a URL).
    ipcMain.handle(IPC.SPLAT_SAVE_STREAM, async (e, path: string, name: string) => {
        const r = await splatCache.prepare(path);
        if (!r.ok || /^https?:\/\//i.test(r.cache)) return null;
        const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined;
        const safe = String(name || 'scan').replace(/[\\/:*?"<>|]+/g, '_');
        const opts = { title: 'Save the scan for streaming', defaultPath: `${safe}.alsplat`, filters: [{ name: 'ArtLux scan', extensions: ['alsplat'] }] };
        const res = parent ? await dialog.showSaveDialog(parent, opts) : await dialog.showSaveDialog(opts);
        if (res.canceled || !res.filePath) return null;
        try { await copyFile(r.cache, res.filePath); return res.filePath; }
        catch (err) { console.warn('[splats] save for streaming failed:', (err as Error)?.message ?? err); return null; }
    });
    ipcMain.handle(IPC.SCENE_READ_MODEL, async (_e, path: string) => {
        try {
            return new Uint8Array(await readFile(path));
        } catch (err) { console.error('[scene] read model failed', err); return null; }
    });
    ipcMain.handle(IPC.READ_FILE, async (_e, path: string) => {
        const t0 = performance.now();
        try {
            const bytes = new Uint8Array(await readFile(path));
            // Metric D of plans/preload-optimization.md: every byte crossing this channel is a whole file loaded
            // into renderer RAM (mediaCache → Blob). The counter is what turns "the open felt slow"
            // into "we read 226 MB nobody looked at" — logged + reset when the boot gate arms below.
            readStats.calls++;
            readStats.bytes += bytes.byteLength;
            readStats.ms += performance.now() - t0;
            if (bytes.byteLength > readStats.maxBytes) { readStats.maxBytes = bytes.byteLength; readStats.maxPath = path; }
            return bytes;
        }
        catch (err) { console.error('[ipc] read file failed', err); return null; }
    });
    ipcMain.on(IPC.PERF_OPEN_ARMED, () => {
        const mb = (n: number) => (n / 1048576).toFixed(1);
        // One line, parseable — scripts/bench-open.cjs reads it from main's stdout, and a venue log
        // reads it the morning after. maxPath names the file worth converting/relocating first.
        console.log(
            `[ipc] read-file totals since last open: ${readStats.calls} call(s), ${mb(readStats.bytes)} MB, ` +
            `${readStats.ms.toFixed(0)} ms, largest ${mb(readStats.maxBytes)} MB (${readStats.maxPath || 'n/a'}) — reset`,
        );
        readStats.calls = 0; readStats.bytes = 0; readStats.ms = 0; readStats.maxBytes = 0; readStats.maxPath = '';
    });

    // In-app Docs Browser: enumerate the example/tutorial + user-guide tree, and read one doc by id.
    // DMX fixture library. The index is small and cached; a manufacturer's full profiles are pulled
    // only when a fixture is actually patched, so the renderer never carries the ~4 MB library.
    ipcMain.handle(IPC.FIXTURE_LIBRARY_INDEX, () => fixtureLibrary.getIndex());
    ipcMain.handle(IPC.FIXTURE_LIBRARY_GET, (_e, key: string) => fixtureLibrary.getManufacturer(String(key ?? '')));
    ipcMain.handle(IPC.SERIAL_DEVICES, () => output.listSerialDevices());
    ipcMain.handle(IPC.FIXTURE_IMPORT_GDTF, async () => {
        const parent = BrowserWindow.getFocusedWindow() ?? getWindow();
        const opts = {
            title: 'Import a GDTF fixture',
            properties: ['openFile' as const],
            filters: [{ name: 'GDTF fixture', extensions: ['gdtf'] }],
        };
        const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
        if (res.canceled || !res.filePaths[0]) return null;
        try {
            const { profile, notes } = await importGdtf(res.filePaths[0]);
            return { id: profile.id, model: `${profile.manufacturer} ${profile.model}`, notes };
        } catch (e) {
            // A bad file must not be a crash — it is a thing the operator can fix by picking another.
            console.error('[gdtf] import failed', e);
            return { id: '', model: '', notes: [`Import failed: ${(e as Error).message}`] };
        }
    });
    ipcMain.handle(IPC.FIXTURE_SAVE_CUSTOM, (_e, name: string, channels: string[]) =>
        fixtureLibrary.saveCustomProfile(String(name ?? ''), Array.isArray(channels) ? channels.map(String) : []));
    ipcMain.handle(IPC.DOCS_LIST, () => docs.listDocs());
    ipcMain.handle(IPC.DOCS_SEARCH_INDEX, () => docs.searchIndex());
    ipcMain.handle(IPC.DOCS_READ, (_e, id: string) => docs.readDoc(id));
    ipcMain.handle(IPC.DOCS_READ_ASSET, (_e, absPath: string) => docs.readDocAsset(absPath));
    ipcMain.handle(IPC.SAVE_TRACKING_TAKE, (_e, id: string, json: string) => persistence.saveTrackingTake(id, json));

    // ---- Asset library: import (copy-in), reveal, existence checks ----
    //
    // ⚠ EVERY ONE OF THESE ADMITS WHAT IT RETURNS TO THE MEDIA SCHEME (mediaAccess.allowAssets), AND THAT
    // IS NOT OPTIONAL. `mediaAccess.setProject` runs only inside openProjectTimed, so without this an
    // asset acquired during the session is invisible to `artlux-media://` until the app RE-OPENS the
    // project — and the renderer cannot tell that 403 apart from an undecodable file. See the long note
    // on allowAssets for what that looked like from the outside (an audio clip stuck at its default
    // length with a dead right-trim handle).
    ipcMain.handle(IPC.IMPORT_ASSETS, async (_e, projectFile: string, type: AssetType) => {
        const added = await projectFolder.importAssets(getWindow(), projectFile, type);
        mediaAccess.allowAssets(added);
        return added;
    });
    ipcMain.handle(IPC.IMPORT_ASSET_FILE, async (_e, projectFile: string, srcPath: string, type: AssetType, name?: string) => {
        const entry = await projectFolder.importAssetFile(projectFile, srcPath, type, name);
        mediaAccess.allowAssets(entry ? [entry] : []);
        return entry;
    });
    // Cross-project import's bulk copy. Every file that lands inside the project folder is already
    // covered by the folder root, but the result is passed through allowAssets anyway: a source with
    // an unmanaged extension is left OUTSIDE the project (see importAssetPaths), and without this it
    // would 403 — which downstream is indistinguishable from a file that will not decode.
    ipcMain.handle(IPC.IMPORT_ASSET_PATHS, async (_e, projectFile: string, paths: string[]) => {
        const r = await projectFolder.importAssetPaths(projectFile, paths ?? []);
        mediaAccess.allowAssets(r.entries);
        return r;
    });
    ipcMain.handle(IPC.SCAN_ASSETS, async (_e, projectFile: string, knownPaths: string[]) => {
        const found = await projectFolder.scanAssets(projectFile, knownPaths ?? []);
        mediaAccess.allowAssets(found);
        return found;
    });
    // Orphaned .lblob takes. Paths only — see projectFolder.scanTakes for why this must not parse them,
    // and why adopting them is the operator's call rather than something that happens at startup.
    //
    // ⚠ THE ALLOWLIST IS PART OF THE ANSWER, not an afterthought: adoption reads each file through
    // IPC.READ_FILE, which only serves paths mediaAccess knows about. Reporting a take without
    // admitting it would surface a list whose every Adopt then failed.
    ipcMain.handle(IPC.SCAN_TAKES, async (_e, projectFile: string, knownPaths: string[]) => {
        const found = projectFolder.scanTakes(projectFile, knownPaths ?? []);
        for (const p of found) mediaAccess.allowPath(p);
        return found;
    });
    ipcMain.on(IPC.SHOW_ITEM_IN_FOLDER, (_e, path: string) => { if (path) shell.showItemInFolder(path); });
    // A file dropped into a project that has no folder to copy it into. See IPC.MEDIA_ADMIT_DROPPED.
    ipcMain.on(IPC.MEDIA_ADMIT_DROPPED, (_e, path: string) => { if (path) mediaAccess.allowPath(path); });
    // ASYNC, and the concurrency is the point. This is called with the WHOLE library — every path, on
    // every change to the asset list — and `existsSync` per entry blocks main's event loop for the sum
    // of them. On a network volume a single stat can take tens of milliseconds, so a 300-asset library
    // was a visible stall in a process that is also pacing Art-Net.
    // Persisted thumbnails — decode a frame once, not once per session. See src/main/thumbCache.
    ipcMain.handle(IPC.THUMB_GET, (_e, path: string, qt: number) => thumbCache.get(path, qt));
    ipcMain.on(IPC.THUMB_PUT, (_e, path: string, qt: number, bytes: Uint8Array) => { void thumbCache.put(path, qt, bytes); });
    ipcMain.handle(IPC.ASSET_EXISTS, async (_e, paths: string[]) => Promise.all(
        (paths ?? []).map((p) => (p ? stat(p).then(() => true, () => false) : Promise.resolve(false))),
    ));
    ipcMain.handle(IPC.PICK_VIDEO, async () => {
        const parent = BrowserWindow.getFocusedWindow() ?? getWindow();
        const opts = { title: 'Import video', properties: ['openFile' as const], filters: [{ name: 'Video', extensions: ['mp4', 'webm', 'mov', 'mkv'] }] };
        const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
        if (res.canceled || !res.filePaths[0]) return null;
        // The dialog IS the consent (mediaAccess' header says so) — and this picker does not copy the
        // file anywhere, so nothing else will ever admit it. Without this the operator picks a video and
        // the surface shows black.
        mediaAccess.allowPath(res.filePaths[0]);
        return res.filePaths[0];
    });
    ipcMain.handle(IPC.APP_INFO, () => ({ name: app.getName(), version: app.getVersion() }));
    ipcMain.on(IPC.OPEN_EXTERNAL, (_e, url: string) => {
        if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    });

    // ---- Custom title bar: window controls + menu roles (frameless window) ----
    ipcMain.on(IPC.WINDOW_COMMAND, (e, cmd: WindowCommand) => {
        // Act on the window that ASKED, not on the main window. This handler used to resolve
        // getWindow() unconditionally, so the detached Docs window's close button (docs.tsx) closed
        // the EDITOR — and the crash-recovery ladder now rides this same channel, which is not a
        // place to keep a sender-blind handler. Fall back to the main window for a sender we cannot
        // resolve, which is the old behaviour for the only caller that ever relied on it.
        const win = BrowserWindow.fromWebContents(e.sender) ?? getWindow();
        if (!win) return;
        const wc = win.webContents;
        switch (cmd) {
            case 'minimize': win.minimize(); break;
            case 'maximize-toggle': win.isMaximized() ? win.unmaximize() : win.maximize(); break;
            case 'close': win.close(); break;
            // The renderer's answer to a close-request. `close` above still runs the guard (that is
            // the point — the title bar's own X must be asked about too); these two are the replies.
            case 'force-close': allowClose(win); break;
            case 'cancel-close': cancelClose(win); break;
            case 'close-asking': closeAsking(win); break;
            case 'quit': app.quit(); break;
            case 'reload': wc.reload(); break;
            case 'devtools': wc.toggleDevTools(); break;
            case 'fullscreen': win.setFullScreen(!win.isFullScreen()); break;
            // Keyboard zoom is one source of truth with the Preferences UI-scale slider: step + persist.
            case 'zoom-in': uiScale.stepUiScale(win, 0.1); break;
            case 'zoom-out': uiScale.stepUiScale(win, -0.1); break;
            case 'zoom-reset': uiScale.resetUiScale(win); break;
            case 'cut': wc.cut(); break;
            case 'copy': wc.copy(); break;
            case 'paste': wc.paste(); break;
            case 'select-all': wc.selectAll(); break;
        }
    });
    ipcMain.handle(IPC.WINDOW_IS_MAXIMIZED, () => !!getWindow()?.isMaximized());
    // Spout receive moved to @artlux/plugin-spout (spout:list / spout:configure / spout:incompatible
    // over the generic plugin bridge; activated via activateMainPlugins below). Its FRAMES do not
    // travel here at all — they are GPU textures, handed over by the preload's shared-texture relay.

    // First-party main plugins register their own IPC through the generic plugin bridge. NDI lives in
    // @artlux/plugin-ndi now (channels: ndi:available / ndi:list / ndi:configure / ndi:frame / ndi:send-*).
    activateMainPlugins(getWindow);

    // ---- OSC (external control + LiDAR blob tracking): receive onto the renderer ----
    // TO THE EDITOR, ALWAYS — its router, the tracking stores and the zones run there — AND TO ANY OTHER
    // WINDOW WHILE IT TAPS (E5/W5): an OSC or Augmenta monitor in a panel window shows the wire itself,
    // not a copy relayed by the editor. Counted per window (each preload listener taps once) and dropped
    // with the window, so a closed monitor costs nothing and a crashed one is never sent to.
    const oscTaps = new Map<number, { wc: Electron.WebContents; n: number }>();
    ipcMain.on(IPC.OSC_TAP, (e, on: boolean) => {
        const wc = e.sender;
        if (wc === getWindow()?.webContents) return;        // the editor is sent everything anyway
        const t = oscTaps.get(wc.id) ?? { wc, n: 0 };
        if (!oscTaps.has(wc.id)) { oscTaps.set(wc.id, t); wc.once('destroyed', () => oscTaps.delete(wc.id)); }
        t.n = Math.max(0, t.n + (on ? 1 : -1));
        if (!t.n) oscTaps.delete(wc.id);
    });
    const sendOsc = (msgs: unknown): void => {
        getWindow()?.webContents.send(IPC.OSC_MESSAGE, msgs);
        for (const { wc } of oscTaps.values()) if (!wc.isDestroyed()) wc.send(IPC.OSC_MESSAGE, msgs);
    };
    ipcMain.on(IPC.OSC_CONFIGURE, (_e, cfg: OscConfig) => {
        if (cfg.enabled) {
            osc.start(cfg.listenPort, sendOsc, cfg.listenAddress || undefined);
        } else {
            osc.stop();
        }
    });
    ipcMain.on(IPC.OSC_SEND, (_e, host: string, port: number, address: string, args: (number | string)[]) => {
        osc.send(host, port, address, args);
    });
    // Timeline OSC tracks: one IPC hop per frame carries every track that moved (see services/oscOut.ts).
    ipcMain.on(IPC.OSC_SEND_BATCH, (_e, packets: OscOutPacket[]) => osc.sendBatch(packets));
    ipcMain.handle(IPC.OSC_SEND_STATUS, () => osc.sendStatus());
    ipcMain.handle(IPC.OSC_LOCAL_ADDRS, () => osc.localAddresses());
    // HAP video decode moved to @artlux/plugin-hap (hap:open / hap:decode / hap:close over the generic
    // plugin bridge; activated via activateMainPlugins).

    // Projector calibration (native OpenCV addon) now lives in @artlux/plugin-calibration — its main
    // entry registers the solve/camera IPC (channels 'calib:*') via activateMainPlugins above.

    // ---- NVIDIA NVAPI scanout warp/blend (Quadro/RTX-pro; GLSL fallback otherwise) ----
    ipcMain.handle(IPC.NVWARP_AVAILABLE, () => nvwarp.isAvailable());
    ipcMain.handle(IPC.NVWARP_SET_WARP, (_e, electronDisplayId: number, verts: number[], src: number[]) =>
        nvwarp.setWarp(electronDisplayId, verts, src));
    ipcMain.handle(IPC.NVWARP_SET_INTENSITY, (_e, electronDisplayId: number, w: number, h: number, rgb: Float32Array) =>
        nvwarp.setIntensity(electronDisplayId, w, h, rgb));
    ipcMain.on(IPC.NVWARP_CLEAR, (_e, electronDisplayId: number) => nvwarp.clearDisplay(electronDisplayId));

    // ---- MPCDI interchange (export/import projector warp+blend) ----
    ipcMain.handle(IPC.MPCDI_EXPORT, async (e, regions: MpcdiRegion[], how?: { replaceRemembered?: boolean }) => {
        // REPLACE THE FILE THIS MACHINE PLAYS (ArtLux Calibrator's hand-off, when that file is older than
        // the calibration). The path comes from prefs, never from the renderer, so this door writes one
        // file and one file only.
        if (how?.replaceRemembered) {
            const target = persistence.getPrefs().calibrationFile;
            if (!target || !target.toLowerCase().endsWith('.mpcdi')) return null;
            try { writeFileSync(target, buildMpcdi(regions)); return target; }
            catch (err) { console.warn('[mpcdi] replace failed:', (err as Error)?.message ?? err); return null; }
        }
        const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined;
        const opts = { title: 'Export MPCDI', defaultPath: 'artlux.mpcdi', filters: [{ name: 'MPCDI', extensions: ['mpcdi'] }] };
        const res = parent ? await dialog.showSaveDialog(parent, opts) : await dialog.showSaveDialog(opts);
        if (res.canceled || !res.filePath) return null;
        try { writeFileSync(res.filePath, buildMpcdi(regions)); return res.filePath; }
        catch (err) { console.warn('[mpcdi] export failed:', (err as Error)?.message ?? err); return null; }
    });
    ipcMain.handle(IPC.MPCDI_REMEMBERED, () => {
        const path = persistence.getPrefs().calibrationFile;
        if (!path) return null;
        try { return { path, mtimeMs: statSync(path).mtimeMs }; } catch { return { path, mtimeMs: null }; }
    });
    // With a path, read it; without, ask. The path form serves BOOT-TIME RESTORE, which is the only
    // way a `--broadcast` machine is ever calibrated by a baked map: it renders no editor chrome, so
    // there is no import panel and no operator to answer a dialog. It is also what makes the whole
    // path testable without driving a native file picker.
    ipcMain.handle(IPC.MPCDI_IMPORT, async (e, path?: string) => {
        let file = path;
        if (!file) {
            const parent = BrowserWindow.fromWebContents(e.sender) ?? undefined;
            const opts = { title: 'Import MPCDI', filters: [{ name: 'MPCDI', extensions: ['mpcdi'] }], properties: ['openFile' as const] };
            const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
            if (res.canceled || !res.filePaths[0]) return null;
            file = res.filePaths[0];
        }
        // A remembered path can go stale — the venue file moved, the drive is not mounted, someone
        // tidied up. Say so once and return null; the caller treats it exactly like a cancelled
        // dialog, so a show still boots and simply runs uncalibrated rather than failing to start.
        try { return { path: file, regions: parseMpcdi(readFileSync(file)) }; }
        catch (err) { console.warn(`[mpcdi] import failed (${file}):`, (err as Error)?.message ?? err); return null; }
    });

    // Poll native engine throughput stats ~1 Hz and push to the renderer.
    // The same numbers feed the Prometheus gauges (see ./metrics) — no extra polling.
    setInterval(() => {
        const base = output.getStats();
        // While the native engine owns the wire the app's sender is muted and reports no packets, so the
        // engine's own numbers stand in (engineHost.engineWireStats) — for the status bar's LIVE, the
        // Prometheus gauges and the watchdog's output-down detector alike. Back to the app's the moment the
        // engine stops sending (engineOwnsWire's freshness), so a dead engine still reads as a dead wire.
        const eng = engineWireStats();
        const stats = base && eng ? { ...base, ...eng } : base;
        if (stats) getWindow()?.webContents.send(IPC.STATS, stats);
        metrics.updateEngineStats(stats);
        watchdog.noteEngineStats(stats); // output-down detector (only acts after the wire was live)
    }, 1000);
}
