import './threadpool'; // MUST stay first — sizes the libuv pool before anything can initialise it
import './appPaths';   // MUST stay second — pins the suite's shared userData before anything reads it
import './handoffWait'; // MUST stay third — a suite hand-over waits for the previous app to be gone
import { app, BrowserWindow, session, systemPreferences, ipcMain, Tray, Menu, globalShortcut, nativeTheme, dialog } from 'electron';
import { join, basename } from 'node:path';
import { registerIpc } from './ipc';
import * as logger from './logger';
import * as machineInfo from './machineInfo';
import { openEnginePort, closeEnginePort } from './enginePort';
import { connectShowHost, stopShowHost } from './showHost';
import { startEngine, stopEngine } from './engineHost';
import { initLiveHub } from './liveHub';
import { registerPanelWindows } from './panelWindows';
import { buildAppMenu } from './menu';
import { setupUpdater } from './updater';
import { registerProjectorWindows, closeAllProjectors, rebridgeAllProjectors } from './projector';
import { APP_ICON } from './appIcon';
import { guardClose } from './closeGuard';
import { guardEditorRenderer } from './editorRecovery';
import { registerDocsWindow } from './docsWindow';
import * as splash from './splashWindow';
import { applyUiScale } from './uiScale';
import { ndiManager as ndi } from '@artlux/plugin-ndi/main'; // app lifecycle (recv cap / quit) — transitional host→plugin seam
import * as nvwarp from './nvwarpManager';
import * as metrics from './metrics';
import * as watchdog from './watchdog';
import * as output from './transport/outputManager';
import * as persistence from './persistence';
import { profileQuery, CALIBRATION_ENABLED, RECAL_JOB, rendererDevUrl, relaunchArgs, missingBuiltRenderer } from './runProfile';
import { registerMediaScheme, registerMediaProtocol } from './mediaProtocol';
import { deactivateMainPlugins } from './host/plugins';
import { noteQuitRequested } from './quitState';
import { IPC } from '../../shared/protocol';
import * as blendImport from './blendImport';
import * as suite from './suiteHandoff';
import { ARTLUX_APP } from '../../shared/appIdentity';

// ⚠ MODULE SCOPE, BEFORE app.whenReady() — NOT inside it. Chromium fixes its scheme registry during
// startup: registered late, `artlux-media://` either throws or comes up without the privileges
// (`standard`/`secure`/`stream`/`supportFetch`) that make it usable at all, and the symptom is every
// video in the show silently failing to load. Guarded by npm run verify:invariants.
registerMediaScheme();

// THE SHIPPED COPY, not the repo's — and now in ONE place (./appIcon), because the editor window was
// the only window that ever set it. It used to be a local const here pointing at `../../build/icon.png`,
// which resolves in dev and NEVER in a packaged build, and the one caller that can fail wraps itself in
// a try/catch: so packaged broadcast logged "[broadcast] tray failed" and ran on with no tray icon —
// in the one mode that has no window and no menu, leaving Ctrl+Shift+Q as the operator's only way out.
// The path and the reasoning behind it now live with the constant.

let mainWindow: BrowserWindow | null = null;
let broadcastTray: Tray | null = null;

// --headless [--project=<path>]: run only the Stage compute + output loop in an
// invisible, GPU-backed window (no UI/3D/monitor) to minimize compute.
// --broadcast [--project=<path>]: show mode — hidden editor, fullscreen projector outputs
// + Art-Net only, controlled from a tray icon / global hotkey.
const argv = process.argv.slice(1);
const HEADLESS = argv.includes('--headless');
const BROADCAST = argv.includes('--broadcast');
const projectArg = argv.find((a) => a.startsWith('--project='));
const PROJECT_PATH = projectArg ? projectArg.slice('--project='.length) : '';
// --new-project=<folder>: lay out that folder as a project and save a clean document into it. The
// folder is created if absent. Used by the launcher, which owns picking WHERE a project goes but
// must not own what a project IS -- that lives in the renderer's resetToNewProject().
const newProjectArg = argv.find((a) => a.startsWith('--new-project='));
const NEW_PROJECT_PATH = newProjectArg ? newProjectArg.slice('--new-project='.length) : '';
const RUN_MODE = HEADLESS ? 'headless' : BROADCAST ? 'broadcast' : 'editor';
const isMac = process.platform === 'darwin';

// Single instance: a watchdog / OS-supervisor respawn (or a stray double-launch) must never run two
// copies fighting over the same Art-Net universes and displays. The primary holds the lock; a second
// launch just focuses the existing window and exits. Every relaunch site releases the lock first (see
// releaseLockForRelaunch) so a fresh process reclaims it without racing this guard.
// The lock carries WHICH APP holds it. ArtLux Show and ArtLux Calibrator share one userData (appPaths.ts),
// so this lock is shared too: the second app to start loses it, exits, and its argv + identity land in
// the running one's 'second-instance' — which is how a Show that is running learns someone just started
// the Calibrator (or the reverse) and can offer to hand the machine over, naming both, instead of
// either app silently taking the other's displays.
const isPrimaryInstance = app.requestSingleInstanceLock({ app: ARTLUX_APP });
app.on('second-instance', (_e, incomingArgv, _cwd, additionalData) => {
    if (!mainWindow) return;
    // Mid-JOB, ArtLux Show being started means someone wants the show back: give it back now rather than
    // asking on a broadcast Calibrator's invisible window (suite plan Phase 4).
    if (RECAL_JOB && (additionalData as { app?: string } | null)?.app === 'show') { handBackToShow('ArtLux Show was started during the job'); return; }
    // The OTHER app of the suite tried to start: offer the hand-over instead (suiteHandoff.ts).
    if (suite.offerHandover(mainWindow, incomingArgv, additionalData)) return;
    // HONOUR A --project= CARRIED BY THE SECOND LAUNCH. The incoming argv used to be discarded
    // outright, and the second process then exited 0 — so `ArtLux.exe --project=<other>` against a
    // running copy brought the existing window forward STILL SHOWING THE OLD PROJECT and reported
    // success to whoever spawned it. There is no exit code, no log line, and no window state that
    // distinguishes that from having worked. Reuses the 'open-recent:<path>' menu action App already
    // routes to handleOpenRecent (load + apply), exactly as the detached Docs window does.
    const arg = incomingArgv.find((a) => a.startsWith('--project='));
    const path = arg ? arg.slice('--project='.length) : '';
    if (path) mainWindow.webContents.send(IPC.MENU_ACTION, 'open-recent:' + path);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
});
// ArtLux Calibrator, at the end of an unattended job (suite plan Phase 4): hand the machine back to
// ArtLux Show IN BROADCAST, on the same project — on success, on failure, on the timeout, or when Show is
// started meanwhile. Show missing is the one case with nothing to hand to: quit, and say why in the log.
let handingBack = false;
function handBackToShow(outcome: string, projectPath?: string): void {
    if (!RECAL_JOB || handingBack) return;
    handingBack = true;
    const path = projectPath || PROJECT_PATH || persistence.getPrefs().lastProjectPath || '';
    logger.log('info', 'suite', 'suite.recal.handback', { outcome, project: path });
    shutdownSubsystems('relaunch');
    releaseLockForRelaunch();
    if (!suite.launchOtherApp(path, undefined, ['--broadcast'])) {
        logger.log('error', 'suite', 'suite.recal.noshow', { why: 'ArtLux Show was not found — nothing to hand the machine back to' });
    }
    app.exit(0);
}

// Drop the single-instance lock immediately before an intentional relaunch so the incoming process can
// acquire it even if this one lingers a moment during teardown.
const releaseLockForRelaunch = () => { try { app.releaseSingleInstanceLock(); } catch { /* ignore */ } };

// Keep renderers full-speed even when unfocused/occluded — this is a live tool with two
// windows (main mapping + 3D Scene), so the compositing loop, video playback, and DMX
// output must not be throttled when the other window has focus.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// On Windows, Chromium's native window-occlusion calculation marks a covered window
// "hidden" and pauses its video frame production (the media clock keeps ticking, so the
// frame goes stale) even with the throttling switches above. The main window decodes the
// video that the Scene + projector windows mirror, so when the Scene window covers it the
// mirrors freeze. Disabling the feature keeps the covered window producing frames.
const disabledFeatures = ['CalculateNativeWinOcclusion'];
// Opt-in: revert Chromium's Windows camera backend from Media Foundation to the legacy
// DirectShow capture path. Needed for cameras exposed only as a DirectShow *source filter*
// (e.g. the PS3 Eye via the PS3EyeDirectShow driver) — Media Foundation ignores those, so
// getUserMedia/the calibration wizard can't see them otherwise. Off by default because it's
// a global backend switch; enable with ARTLUX_DSHOW_CAPTURE=1 when using such a camera.
if (process.env.ARTLUX_DSHOW_CAPTURE === '1') {
    disabledFeatures.push('MediaFoundationVideoCapture');
}
app.commandLine.appendSwitch('disable-features', disabledFeatures.join(','));
// ⚠ A SHOW MACHINE MUST BE ALLOWED TO GET ITS GPU BACK. Chromium's default is to block WebGL and
// WebGPU "until restart" for a page whose GPU process crashes too often — a browser protecting a tab.
// For us the page IS the show: measured 2026-10-24, after the SECOND GPU-process crash in a session
// `navigator.gpu.requestAdapter()` returned null and WebGL reported "not supported", so the in-process
// rebuild (frameEngine.recoverFromDeviceLoss) had nothing to rebuild on and the LEDs froze for good.
// Must run before 'ready'.
app.disableDomainBlockingFor3DAPIs();

// Dev-only: enable the Chromium remote-debugging (CDP) endpoint so the documentation
// screenshot harness (scripts/capture-docs.cjs) can attach and drive the UI. Off unless
// ARTLUX_CDP_PORT is set — no effect on normal runs or packaged builds.
if (process.env.ARTLUX_CDP_PORT) {
    app.commandLine.appendSwitch('remote-debugging-port', process.env.ARTLUX_CDP_PORT);
    app.commandLine.appendSwitch('remote-allow-origins', '*');
}

// What the editor's renderer is told to do on boot. Empty -> the untitled document, exactly as
// before, so a plain launch is byte-identical.
function editorQuery(): Record<string, string> | null {
    // `--calibrate` brings the calibration workbench into an editor launch; without it the editor
    // drops the plugin entirely and its outputs stay on the cheap warp path. See main/runProfile.ts.
    const p = profileQuery();
    if (NEW_PROJECT_PATH) return { newProject: NEW_PROJECT_PATH, ...p };
    if (PROJECT_PATH) return { project: PROJECT_PATH, ...p };
    return Object.keys(p).length ? p : null;
}

/**
 * Dev-only gate in front of an operator-initiated relaunch. True = refused, caller must return.
 *
 * A relaunch out of `npm run dev` lands on the BUILT renderer (see runProfile → --built-renderer),
 * so if nobody has run `npm run build` there is nothing for the successor to load. Refusing here
 * keeps the editor the developer is standing in alive and says why; the alternative is exiting into
 * an invisible process that can never draw, which is the failure this whole path exists to end.
 * Unpackaged only — a venue never sees it, and the unattended relaunch sites never call it.
 */
function refuseRelaunchWithoutBuild(what: string): boolean {
    const missing = missingBuiltRenderer();
    if (!missing) return false;
    const msg = `Relaunching into ${what} loads the BUILT renderer, not the dev server — `
        + `electron-vite shuts the dev server down when this process exits, so the new one could `
        + `never reach it.\n\nRun "npm run build" once, then try again.\n\nMissing: ${missing}`;
    console.error(`[main] relaunch into ${what} refused — ${missing} is missing (run npm run build)`);
    dialog.showErrorBox('Build the renderer first', msg);
    return true;
}

function createWindow(): void {
    mainWindow = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 1024,
        minHeight: 640,
        backgroundColor: '#000000',
        show: false,
        icon: APP_ICON,
        // Frameless: the editor draws its own title bar (logo + menus + window controls) in the
        // renderer (components/MenuBar.tsx). The native application menu is still registered (see
        // buildAppMenu) so all keyboard accelerators keep working even with no native menu bar shown.
        frame: false,
        autoHideMenuBar: HEADLESS || BROADCAST, // GUI shows the native menu bar; headless/broadcast hide it
        webPreferences: {
            preload: join(__dirname, '../preload/index.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            // Never throttle: the engine + timeline must run when the Scene window has focus.
            backgroundThrottling: false,
        },
    });

    // GUI mode: reveal the editor window once its content is ready. We DON'T rely on ready-to-show
    // alone — on some packaged builds/GPU configs that event never fires, which left the app running
    // with no window at all (process alive, nothing on screen). So reveal on ready-to-show, again on
    // did-finish-load (which always fires — see below), and a backstop timer. show()+focus is
    // idempotent, guarded by isVisible so we only bring it up once.
    const revealEditor = () => {
        if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) { mainWindow.show(); mainWindow.focus(); }
        // The splash is only allowed to sit above windows until the editor is genuinely on screen; from
        // here it drops always-on-top and closes as soon as the boot report is complete. Called from
        // every reveal path (all three are idempotent), so a config where ready-to-show never fires
        // still hands the screen over.
        splash.noteEditorVisible();
    };
    if (!HEADLESS && !BROADCAST) {
        mainWindow.on('ready-to-show', revealEditor);
        setTimeout(revealEditor, 4000); // backstop: never leave the editor with no visible window
    }
    // Broadcast: the editor window stays invisible to the operator but must keep running at
    // full speed — it decodes the video and pushes frames to the fullscreen projector outputs.
    // A never-shown window throttles its rAF/WebGL (starving the projector → laggy output), so
    // we SHOW it but at opacity 0 + click-through + off the taskbar: the compositor keeps it
    // full-speed while nothing is visible. (Headless does pure compute and stays fully hidden.)
    //
    // THREE PATHS, for the same reason the editor above has three: ready-to-show does not always
    // fire. This one hung off that event alone, so on a build where it went missing the broadcast
    // window was never shown at all — and an unshown window is exactly the throttled state this
    // block exists to avoid, which starves the projectors it is supposed to be feeding.
    const revealBroadcast = () => {
        if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isVisible()) return;
        mainWindow.setOpacity(0);
        mainWindow.setIgnoreMouseEvents(true);
        mainWindow.setSkipTaskbar(true);
        mainWindow.showInactive();
    };
    if (BROADCAST) {
        mainWindow.on('ready-to-show', revealBroadcast);
        setTimeout(revealBroadcast, 4000); // backstop: never leave broadcast with an unshown window
    }
    // Ask the renderer before closing, so an hour of unsaved scene work is not discarded by the X.
    // Editor only: a show mode has no operator to answer and must never refuse to close.
    guardClose(mainWindow, !HEADLESS && !BROADCAST);
    mainWindow.on('closed', () => { closeAllProjectors(); closeEnginePort(); mainWindow = null; });
    // Unattended self-heal: wire the crash/hang detectors to this window. No-op unless the watchdog
    // armed itself in whenReady (unattended.enabled + broadcast/always).
    watchdog.attach(mainWindow);
    // …and the case the watchdog leaves alone: an EDITOR whose renderer died stays dead, outputs and
    // all, unless something loads it again. Logs every death in every mode; recovers only where the
    // watchdog does not. See editorRecovery.ts.
    guardEditorRenderer(mainWindow, {
        othersOwnIt: () => HEADLESS || BROADCAST || watchdog.isArmed(),
        lastProject: () => persistence.getPrefs().lastProjectPath || PROJECT_PATH || '',
        load: (q) => {
            if (!mainWindow || mainWindow.isDestroyed()) return;
            const query = { ...profileQuery(), ...q };
            const devUrl = rendererDevUrl();
            if (devUrl) void mainWindow.loadURL(`${devUrl}/?${new URLSearchParams(query)}`);
            else void mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query });
        },
    });
    // Custom title bar: tell the renderer when maximized state flips so it swaps the maximize/restore icon.
    const emitMaximized = () => mainWindow?.webContents.send(IPC.WINDOW_MAXIMIZE_CHANGED, !!mainWindow?.isMaximized());
    mainWindow.on('maximize', emitMaximized);
    mainWindow.on('unmaximize', emitMaximized);
    // Apply the persisted (or auto-detected) UI scale. setZoomFactor doesn't survive a reload, so
    // re-run on every load. Headless/broadcast have no visible chrome, so scale is a no-op there.
    if (!HEADLESS && !BROADCAST) mainWindow.webContents.on('did-finish-load', () => { applyUiScale(mainWindow); revealEditor(); });
    // The broadcast half of the same rule. UI scale is deliberately not applied (no visible chrome),
    // but the reveal is: did-finish-load ALWAYS fires, which is what makes it the reliable path.
    if (BROADCAST) mainWindow.webContents.on('did-finish-load', revealBroadcast);

    // Hand the renderer its end of the output MessagePort on EVERY load, in every mode. On every load
    // because a reload kills the old port with the old page; in every mode because headless and
    // broadcast are precisely the runs where output matters most. The renderer relays it into the
    // frame-engine worker — see main/enginePort.ts.
    mainWindow.webContents.on('did-finish-load', () => { if (mainWindow) openEnginePort(mainWindow); });
    // The Show Host (E5/W3): the process holding the authoritative document. Same reasons as the engine
    // port — every load (a reload drops the old port), every mode (the editor replica works without it,
    // but a broadcast run is still a document a later panel window may want to read). See main/showHost.ts.
    mainWindow.webContents.on('did-finish-load', () => { if (mainWindow) connectShowHost(mainWindow); });
    // The live channel (E5/W4): this window is the ENGINE OWNER that other windows' live panels pair with.
    initLiveHub(mainWindow);
    // Panel windows (E5/W5): any detachable panel on any screen. The editor only — a show mode has none.
    if (!HEADLESS && !BROADCAST) registerPanelWindows(mainWindow, () => mainWindow);
    // The projector outputs' ports die with the page too — re-bridge every open output on every load,
    // or a reload leaves them all on "Waiting for the main window…" for good (see projector.ts).
    // On the first load there are no outputs yet; each one bridges itself when it opens.
    mainWindow.webContents.on('did-finish-load', () => {
      if (HEADLESS) return;
      const n = rebridgeAllProjectors(() => mainWindow);
      if (n) console.info(`[projector] editor reloaded — re-bridged ${n} output(s)`);
    });

    // Start the watchdog's clock on the renderer's FIRST heartbeat. UNGATED by mode, unlike the
    // reveal/scale handler above — broadcast is precisely the mode this exists for. Until this call,
    // 'render-stall' was armed only by a heartbeat, so a renderer that threw during its first render
    // never armed it and the install sat dead, silent and undetected. No-op unless the watchdog is
    // armed. See src/main/watchdog.ts → noteRendererUp and docs/WATCHDOG.md.
    mainWindow.webContents.on('did-finish-load', () => watchdog.noteRendererUp());

    // A LOAD THAT FAILS MUST SAY SO — every reveal path above hangs off ready-to-show or
    // did-finish-load, and NEITHER fires when the load itself fails. So a renderer that never
    // arrives leaves the process alive with no window, no output and not one log line: exactly the
    // "process alive, nothing on screen" state the reveal comments legislate against, reached from
    // the other side. The watchdog cannot cover it either — it arms on did-finish-load (see
    // noteRendererUp below), so a load that never finished never arms it.
    mainWindow.webContents.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
        if (!isMainFrame) return;  // a subframe failing is not the app failing to boot
        if (code === -3) return;   // ERR_ABORTED: a superseded or cancelled navigation, not a failure
        console.error(`[main] RENDERER FAILED TO LOAD (${code} ${desc}) — ${url}`);
        // In a show mode the window is invisible by design, so this is otherwise completely silent:
        // the process would linger holding the metrics port, the Art-Net socket and the audio device
        // while putting nothing on any wall. Exit non-zero and let the supervisor decide. The editor
        // is left alone — its window is visible, Chromium renders its own error page, and a developer
        // can just fix the dev server rather than have the app vanish from under them.
        if (HEADLESS || BROADCAST) {
            console.error('[main] no renderer means no output — exiting rather than lingering invisibly.');
            // Same reasoning as the relaunch paths: app.exit() runs neither quit event, and exiting
            // through a live JUCE engine's static destructor turns a clean failure into a segfault.
            shutdownSubsystems('quit', { reason: 'renderer-load-failed' });
            app.exit(1);
        }
    });

    // Where the renderer comes from. NOT process.env — a relaunched process inherits a dev-server URL
    // whose server its own exit killed. runProfile.rendererDevUrl() is the single arbiter; see there.
    const devUrl = rendererDevUrl();
    if (HEADLESS) {
        // Headless boots the FULL App entry (index.html) with ?headless=1, exactly like
        // broadcast — so the plugin host + show engine + schedule tick + media playback all run.
        // App gates on HEADLESS to suppress projector/NDI output, keeping headless = hidden
        // compute + Art-Net only.
        // Calibration is implied by every show mode — a show's outputs ARE the calibrated ones.
        const query = { headless: '1', project: PROJECT_PATH, ...profileQuery() };
        if (devUrl) {
            const qs = new URLSearchParams(query).toString();
            mainWindow.loadURL(`${devUrl}/?${qs}`);
        } else {
            mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query });
        }
        console.log(`[main] headless mode — project: ${PROJECT_PATH || '(last opened)'}`);
    } else if (BROADCAST) {
        // Full App in a hidden window; it renders only the Stage and opens the saved outputs.
        const query = { broadcast: '1', project: PROJECT_PATH, ...profileQuery() };
        if (devUrl) {
            const qs = new URLSearchParams(query).toString();
            mainWindow.loadURL(`${devUrl}/?${qs}`);
        } else {
            mainWindow.loadFile(join(__dirname, '../renderer/index.html'), { query });
        }
        console.log(`[main] broadcast mode — project: ${PROJECT_PATH || '(last opened)'}`);
    } else if (devUrl) {
        // EDITOR MODE ALSO FORWARDS --project=. It did not until now: the path was parsed here, used
        // for the tray label and the watchdog's recovery target, and then silently dropped on the way
        // to the renderer — so `ArtLux.exe --project=<file>` opened an empty editor and nothing said
        // why. That matters beyond the CLI: it is the only contract an EXTERNAL program (the launcher)
        // has for "open this project", since there is no file association and no protocol handler.
        // Empty path → no query at all, so a plain launch is byte-identical to before.
        const q = editorQuery();
        mainWindow.loadURL(q ? `${devUrl}/?${new URLSearchParams(q)}` : devUrl);
    } else {
        const file = join(__dirname, '../renderer/index.html');
        const q = editorQuery();
        if (q) mainWindow.loadFile(file, { query: q });
        else mainWindow.loadFile(file);
    }
}

// Live-input surfaces (Camera / mic) call getUserMedia in the renderer. Electron denies
// 'media' permission unless the main process grants it, so wire both handlers.
//
// 'local-fonts' rides the same grant, for TEXT content's font picker. Enumerating fonts in MAIN was
// the obvious alternative and is the wrong one: a directory or registry scan yields FILE names, or
// names parsed out of the font binary, and neither is guaranteed to be what Chromium's font matcher
// will accept. The thing that actually renders the type is `ctx.font` inside the renderer, so the
// list has to be Chromium's own view of the machine — which is exactly what queryLocalFonts() returns.
// Granting it here (rather than leaving a prompt to appear) keeps an unattended venue machine from
// stopping on a permission dialog nobody is there to answer.
function grantMediaPermissions(): void {
    const MEDIA = new Set(['media', 'camera', 'microphone', 'audioCapture', 'videoCapture', 'local-fonts']);
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_wc, permission, callback) => {
        callback(MEDIA.has(permission));
    });
    ses.setPermissionCheckHandler((_wc, permission) => MEDIA.has(permission));
    // macOS additionally gates camera/mic at the OS level.
    if (process.platform === 'darwin') {
        systemPreferences.askForMediaAccess('camera').catch(() => {});
    }
}

// Broadcast mode has no editor window — give the operator a tray icon + global hotkey to quit.
function setupBroadcastControls(): void {
    const label = PROJECT_PATH ? basename(PROJECT_PATH) : '(last project)';
    try {
        broadcastTray = new Tray(APP_ICON);
        broadcastTray.setToolTip(`ARTLux Broadcast — ${label}`);
        broadcastTray.setContextMenu(Menu.buildFromTemplate([
            { label: `ARTLux Broadcast — ${label}`, enabled: false },
            { type: 'separator' },
            { label: 'Quit Broadcast', click: () => app.quit() },
        ]));
    } catch (e) {
        console.error('[broadcast] tray failed:', e);
    }
    console.log('[broadcast] tray ready — Quit from the tray or Ctrl/Cmd+Shift+Q');
}

app.whenReady().then(() => {
    // Lost the single-instance race → a copy is already running. Focus it (via 'second-instance') and bail.
    //
    // SAY SO, LOUDLY, WHEN A SHOW WAS SUPPOSED TO START. For the editor this is the designed outcome:
    // you double-clicked the app, the running copy comes forward, nothing is wrong. For broadcast or
    // headless it is a FAILURE TO START A SHOW, and it used to exit here in total silence — no window,
    // no log line, nothing to distinguish it from a broken project or a bad display config. The usual
    // cause is a stale process still holding the lock (an interrupted `npm run dev` kills the npm
    // wrapper but leaves its Electron children alive), which is invisible unless you go looking in the
    // task list. In an unattended venue that is a show that simply never comes up with nothing in the
    // log explaining why.
    if (!isPrimaryInstance) {
        if (RUN_MODE === 'editor') console.info('[artlux] another instance is already running — focusing it and exiting.');
        else console.error(`[${RUN_MODE}] ANOTHER ARTLUX INSTANCE ALREADY HOLDS THE SINGLE-INSTANCE LOCK — this ${RUN_MODE} launch is exiting WITHOUT starting the show. Kill the running artlux/electron process and relaunch.`);
        app.quit();
        return;
    }
    // THE MACHINE LOG. Started before anything else that could have something to say, so main-plugin
    // activation, the boot report and any early failure all land in it — and so a machine that cannot
    // open a project still leaves a record of what it IS. See main/logger.ts.
    logger.start(persistence.getPrefs().logging, {
        version: app.getVersion(),
        // Which app of the suite wrote this session — both share one profile, and a project folder's
        // logs/ gets sessions from both (shared/appIdentity.ts).
        app: ARTLUX_APP,
        mode: RUN_MODE,
        install: machineInfo.installId(),
        argv: process.argv.slice(1),
        project: PROJECT_PATH || persistence.getPrefs().lastProjectPath || null,
    });
    // Force dark UI so the native Windows menu bar (File/Edit/View/…) and other OS-drawn
    // chrome render dark instead of following the system light theme.
    nativeTheme.themeSource = 'dark';
    grantMediaPermissions();
    // NDI is received at up to FULL HD in every mode (2026-12-20, the owner: a minimum of 1920x1080 — the editor
    // used to keep 720p for a lighter preview, so every NDI source was mapped at 720p outside broadcast). Set here
    // and not only as the addon's default, so an older prebuilt addon (macOS) gets it too.
    //
    // Spout has no cap to lift. It delivers the sender's texture on the GPU at whatever size the
    // sender publishes — nothing is resampled, so there is no resolution knob and no mode in which
    // the picture is preview-grade.
    ndi.setRecvCap(1920, 1080);
    // The startup splash. Registered in every mode (it opens nothing by itself) but OPENED only in the
    // editor: in broadcast — the watchdog's relaunch mode — an always-on-top window would flash over
    // live fullscreen projector output, unattended, on every self-heal. Opened BEFORE registerIpc so it
    // is already loading while the main plugins activate, and so it catches their report as it fills.
    splash.registerSplash();
    if (!HEADLESS && !BROADCAST && persistence.getPrefs().showSplash !== false) splash.open();
    // The handler half of `artlux-media://` (the scheme itself was registered at module scope above).
    // Before the first window loads, so a renderer can never race it with a media request.
    registerMediaProtocol();
    registerIpc(() => mainWindow);
    // The native engine (plans/native-engine.md E1a): only with --native-engine / ARTLUX_NATIVE_ENGINE=1;
    // otherwise this does nothing. It carries no output yet — it is the process, its restart and its log.
    startEngine();
    // The machine snapshot + the diff against the last boot. AFTER registerIpc so the main-process
    // plugin halves have already reported into bootReport, and deliberately NOT awaited — a sick GPU
    // driver can make the probe slow, and that is exactly the machine that must still open a window.
    void machineInfo.emitBoot();
    metrics.start(); // Prometheus /metrics endpoint (loopback by default; ARTLUX_METRICS=0 to disable)
    if (!HEADLESS && !BROADCAST) { buildAppMenu(() => mainWindow); setupUpdater(() => mainWindow); }
    // SWITCH LAUNCH PROFILE. Calibration is not a runtime toggle (plugin activation happens once per
    // window, in the editor AND in every projector window it spawns — see runProfile.ts), so entering
    // or leaving the calibration workbench is a relaunch. Same proven mechanism as broadcast below;
    // `on` rather than `into` so one handler serves both directions.
    ipcMain.on(IPC.APP_RELAUNCH_PROFILE, (_e, on: boolean, projectPath: string) => {
        if (refuseRelaunchWithoutBuild('the calibration workbench')) return;
        const args = relaunchArgs();
        if (on) args.push('--calibrate');
        if (projectPath) args.push(`--project=${projectPath}`);
        shutdownSubsystems('relaunch'); // app.exit() skips before-quit AND will-quit — tear down here or nothing does
        releaseLockForRelaunch();
        app.relaunch({ args });
        app.exit(0);
    });
    // THE SUITE HAND-OFF (suiteHandoff.ts). Found BEFORE anything is torn down: an app that is not
    // installed must leave this one running, with the reason on screen.
    ipcMain.handle(IPC.SUITE_OTHER_APP, () => suite.describeOtherApp());
    ipcMain.on(IPC.SUITE_OPEN_IN_OTHER, (_e, projectPath: string, exeHint?: string) => {
        const other = suite.otherAppName();
        if (!other) return;
        if (!suite.findOtherAppExe(exeHint)) {
            void dialog.showMessageBox(mainWindow!, { type: 'warning', title: `${other} is not installed`,
                message: `${other} is not installed on this machine.`, detail: 'Install it from the Launcher or the release page, then try again.' });
            return;
        }
        shutdownSubsystems('relaunch'); // app.exit() skips before-quit AND will-quit — tear down here or nothing does
        releaseLockForRelaunch();
        suite.launchOtherApp(projectPath, exeHint);
        app.exit(0);
    });
    // ── UNATTENDED RECALIBRATION THROUGH A HAND-OFF (suite plan Phase 4) ─────────────────────────────
    // ArtLux Show: a scheduled `recalibrate` hands the machine to ArtLux Calibrator, which runs the job in
    // broadcast and hands it back. The renderer has SAVED before asking. Not installed is a normal
    // answer: logged, refused, and the show keeps running.
    ipcMain.handle(IPC.SUITE_RECALIBRATE, (_e, job: { mode: 'check' | 'full' | 'revert'; surfaceId?: string }, projectPath: string) => {
        if (ARTLUX_APP !== 'show') return { ok: false, why: 'only ArtLux Show hands a recalibration over' };
        if (!suite.findOtherAppExe()) {
            logger.log('warn', 'suite', 'suite.recal.skipped', { job, why: 'ArtLux Calibrator is not installed' });
            return { ok: false, why: 'ArtLux Calibrator is not installed — the recalibration was skipped, the show keeps running' };
        }
        logger.log('info', 'suite', 'suite.recal.handoff', { job, project: projectPath });
        shutdownSubsystems('relaunch'); // app.exit() skips before-quit AND will-quit — tear down here or nothing does
        releaseLockForRelaunch();
        suite.launchOtherApp(projectPath, undefined,
            ['--broadcast', `--recalibrate=${job.mode}`, ...(job.surfaceId ? [`--recal-surface=${job.surfaceId}`] : [])]);
        app.exit(0);
        return { ok: true };
    });
    // ArtLux Calibrator: the job's end, whatever the outcome — the show takes the machine back.
    ipcMain.on(IPC.SUITE_HAND_BACK, (_e, projectPath: string, outcome: string) => handBackToShow(outcome, projectPath));
    // A job must never hold the machine: whatever happens inside it, the show is back within this.
    if (RECAL_JOB) {
        logger.log('info', 'suite', 'suite.recal.job', { job: RECAL_JOB, project: PROJECT_PATH });
        setTimeout(() => handBackToShow('the job did not finish within 15 minutes'), 15 * 60_000).unref?.();
    }
    ipcMain.on(IPC.APP_RELAUNCH_BROADCAST, (_e, projectPath: string) => {
        if (refuseRelaunchWithoutBuild('broadcast mode')) return;
        const args = relaunchArgs();
        args.push('--broadcast');
        if (projectPath) args.push(`--project=${projectPath}`);
        shutdownSubsystems('relaunch'); // app.exit() skips before-quit AND will-quit — tear down here or nothing does
        releaseLockForRelaunch();
        app.relaunch({ args });
        app.exit(0);
    });
    // Unattended self-healing watchdog. Armed only when the pref is on AND we're in broadcast (or
    // unattended.always), so it never surprises a developer in the editor. Feeds off the existing 1 Hz
    // stat plumbing (see ipc.ts). Project it recovers into: the launched project, else the last opened.
    const prefs = persistence.getPrefs();
    watchdog.start({
        mode: RUN_MODE,
        project: PROJECT_PATH || prefs.lastProjectPath || '',
        cfg: prefs.unattended,
    });
    watchdog.setEventListener((e) => mainWindow?.webContents.send(IPC.WATCHDOG_EVENT, e));
    // Broadcast only: the projector outputs are this mode's ONLY visible windows (the editor window
    // is deliberately kept at opacity 0 so its rAF stays full-speed), so closing the last one by hand
    // is the operator saying "stop" — otherwise the app lingers invisibly, still playing audio and
    // still sending Art-Net, reachable only via the tray. The editor passes no callback: closing an
    // output there must never quit. Only USER closes reach this (a display unplug or an app-initiated
    // close is excluded in projector.ts), and fullscreen outputs are frameless with no close button,
    // so a live venue output cannot trigger it.
    if (!HEADLESS) registerProjectorWindows(() => mainWindow, BROADCAST ? () => {
        console.info('[broadcast] last projector output closed by the operator — quitting.');
        app.quit();
    } : undefined);
    if (!HEADLESS) registerDocsWindow(() => mainWindow);
    // A quit that is reachable even when a frameless fullscreen projector window is focused and there
    // is no menu to pull down. `globalShortcut` is an OS-WIDE grab, so it is used as narrowly as it can
    // be:
    //   • macOS editor — NOT registered. The application menu owns ⌘Q (see menu.ts), and on macOS a
    //     menu accelerator already fires for every window this app owns, projector outputs included.
    //     Grabbing anything globally here would take the shortcut away from every OTHER app too, and
    //     ⌘⇧Q in particular is the system's Log Out.
    //   • macOS broadcast — registered, because broadcast builds no menu at all; the tray and this
    //     hotkey are the operator's only way out, and on a venue machine that is worth the grab.
    //   • Windows/Linux — registered as before, in both modes. Their menus are per-window, so a
    //     focused frameless output genuinely has no other route.
    if (!HEADLESS && (!isMac || BROADCAST)) globalShortcut.register('CommandOrControl+Shift+Q', () => app.quit());
    if (BROADCAST) setupBroadcastControls();
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

// EVERY WAY OUT OF THIS PROCESS ENDS HERE, AND IT RUNS EXACTLY ONCE.
//
// It used to be the body of `before-quit`, which is wrong twice over. `before-quit` fires BEFORE the
// windows are asked to close, and the editor's close guard answers that question by calling
// preventDefault() — which does not defer the quit, it CANCELS it. So a Cmd+Q that the operator then
// answered normally had already stopped the watchdog, closed the session log, dropped the global
// shortcuts and torn down NDI, and the app went on running in that gutted state. The second Cmd+Q ran
// the whole teardown a SECOND time over already-freed natives, and that is the crash.
//
// `will-quit` is the event that is emitted only when the quit is genuinely going through (all windows
// closed, nobody vetoed), so it is the only correct home for teardown. The `cleanedUp` latch is belt
// and braces: the relaunch paths call this directly before `app.exit()`, which skips both events.
let cleanedUp = false;
function shutdownSubsystems(reason: 'quit' | 'relaunch', extra?: Record<string, unknown>): void {
    if (cleanedUp) return;
    cleanedUp = true;
    blendImport.stopAll(); // directory watchers on the scene's .blend files
    stopShowHost(); // the document authority (E5/W3) — no restart once we are going down
    stopEngine(); // the native engine (E1a), likewise for good
    logger.shutdown(reason, extra);
    // A QUIT IS NOT A CRASH, and the Tier-2 Scheduled Task cannot tell the difference by itself —
    // it only sees "ArtLux.exe is not running" and starts it again within the minute. Mark the exit
    // as deliberate BEFORE tearing the watchdog down. Only on 'quit': the relaunch paths call this
    // directly on their way to app.exit() and are supposed to come back.
    if (reason === 'quit') watchdog.noteDeliberateShutdown(`mode=${RUN_MODE}`);
    // PUT THE RIG OUT, for the same reason and on the same path. Stopping the stream does not turn
    // anything off — nodes hold their last level — so quitting left a venue lit at whatever was on
    // screen, with no app running to fix it. NOT on 'relaunch': a playlist switch or a watchdog
    // self-heal is back in a second or two, and holding the previous look across that gap is better
    // than blinking the whole rig to black and up again.
    if (reason === 'quit' && output.blackout()) {
      // One pacer tick at 44 Hz is ~23 ms. The teardown below usually takes far longer, but "usually"
      // is not a guarantee on the one path where getting it wrong leaves a room lit all night.
      output.drain(250);
    }
    watchdog.stop();
    metrics.stop();
    globalShortcut.unregisterAll();
    broadcastTray?.destroy();
    broadcastTray = null;
    // The main plugins' own teardown — NDI's senders and receiver among them, which is why the two
    // hand-written ndi.stop* calls that used to stand here are gone: they were the transitional
    // host-side copy of plugin-ndi's `deactivate`, and one of the two had to go. The one that matters
    // most is the audio plugin's: without it the JUCE engine is destroyed by a static destructor at
    // process exit and segfaults. See host/plugins.ts.
    deactivateMainPlugins();
    nvwarp.clearAll();
}

// Record the intent ONLY. See quitState.ts — everything that actually tears down moved to `will-quit`.
app.on('before-quit', () => noteQuitRequested());
app.on('will-quit', () => shutdownSubsystems('quit'));

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
