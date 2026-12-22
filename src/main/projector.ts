import { app, BrowserWindow, ipcMain, screen, MessageChannelMain } from 'electron';
import type { Display } from 'electron';
import { join } from 'node:path';
import { IPC, WINDOWED_DISPLAY, type DisplayInfo } from '../../shared/protocol';
import { profileQuery, rendererDevUrl } from './runProfile';
import { quitRequested } from './quitState';
import { APP_ICON } from './appIcon';
import { postToPage } from './postToPage';
import { physicalBounds } from './displayRect';

// Per-Surface fullscreen projector outputs. Each enabled output gets its own frameless,
// fullscreen BrowserWindow positioned on a chosen physical display; the surface's content
// is rendered there (independently, at native resolution) and corner-pin warped onto the
// projection. Bridged to the main window with a MessageChannelMain (one port pair each),
// mirroring the 3D Scene window pattern in main/index.ts.

const APP_PRELOAD = join(__dirname, '../preload/index.js');

// surfaceId -> open window + the display it currently targets (for hot-plug close).
const windows = new Map<string, { win: BrowserWindow; displayId: number }>();
// Windows WE are closing (reconciler, display unplug, quit, windowed↔fullscreen recreate). The
// 'closed' event can't tell who closed it, and only a USER close should be reported back to the
// renderer — reporting our own closes would disable the very output the reconciler just decided to
// move, and the two would fight. Keyed by surfaceId, cleared once 'closed' has fired.
const closingByApp = new Set<string>();
// Called when the user closes the LAST remaining output window (broadcast wires this to quit — the
// projector windows are that mode's only visible surface, so closing them all means stop). Set by
// registerProjectorWindows; undefined in the editor, where closing an output must never quit.
let onAllClosedByUser: (() => void) | undefined;

function describe(d: Display, primaryId: number): DisplayInfo {
  const res = `${d.size.width}×${d.size.height}`;
  const base = d.label && d.label.trim() ? d.label : d.internal ? `Built-in (${res})` : `Display (${res})`;
  return {
    id: d.id,
    label: `${base}${d.id === primaryId ? ' — primary' : ''}`,
    bounds: { x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height },
    scaleFactor: d.scaleFactor,
    physical: physicalBounds(d),
    primary: d.id === primaryId,
    internal: d.internal,
  };
}

function listDisplays(): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d) => describe(d, primaryId));
}

const findDisplay = (id: number): Display | undefined => screen.getAllDisplays().find((d) => d.id === id);

// Position a window to fill a specific display, then go fullscreen. Order matters on
// Windows: if we fullscreen before moving, it fullscreens on whichever monitor it spawned
// on (usually the primary). showInactive() so the projector never steals editor focus.
function placeOnDisplay(win: BrowserWindow, display: Display): void {
  if (win.isFullScreen()) win.setFullScreen(false);
  const b = display.bounds;
  win.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height });
  if (!win.isVisible()) win.showInactive();
  win.setFullScreen(true);
}

// A WINDOW THAT MUST APPEAR NEVER DEPENDS ON ready-to-show ALONE.
//
// `ready-to-show` does not always fire in a packaged build. The editor window has known this since
// v0.19.2 and reveals on THREE paths (main/index.ts); the splash shipped the single-event version in
// v0.25.0 and was invisible on packaged Windows. A projector window had the same single-event reveal
// and it is the worst place for it: in broadcast these windows are the ONLY thing on screen, so a
// missing event gives a venue a running process and a black wall. The window is created, loads, wires
// its bridge on 'did-finish-load' — and is simply never shown. Nothing throws and nothing logs.
//
// So reveal on 'ready-to-show', again on 'did-finish-load' (which always fires — it is already the
// trigger for the bridge below), and a backstop timer for the configuration where neither does.
//
// `show` MUST be idempotent: all three paths normally fire. It is called only while the window is
// still hidden, which is also what keeps a late path from re-running placeOnDisplay's
// setFullScreen(false)→setFullScreen(true) cycle on an output that is already up on the wall.
const REVEAL_BACKSTOP_MS = 4000; // same budget the editor's backstop uses

function revealOnEveryPath(win: BrowserWindow, show: () => void): void {
  const attempt = (): void => {
    if (win.isDestroyed() || win.isVisible()) return;
    show();
  };
  win.once('ready-to-show', attempt);
  win.webContents.once('did-finish-load', attempt);
  setTimeout(attempt, REVEAL_BACKSTOP_MS);
}

// --- Windowed-output layout ---------------------------------------------------------------------
// EVERY windowed output used to be created at the same spot (primary + 80,80 at 1280×720), so with
// more than one they landed on top of each other — the OS nudges the second one a little, but at
// ~80% overlap you see one window and reasonably conclude the other never opened, or that whichever
// output is showing black is broken. Both were wrong: they were simply stacked.
//
// So lay them out to be visible AT ONCE. Only windowed outputs are touched — a fullscreen output
// owns its whole display and is placed by placeOnDisplay.
const TILE_MAX = 4;       // up to a 2×2 grid; beyond that tiles get too small to judge, so cascade
const GAP = 8;            // gutter between tiles / around the grid
const CASCADE_STEP = 48;  // classic title-bar-visible offset, so each window stays grabbable

// Largest 16:9 rect centred inside a cell — a projector preview is worth judging at the right shape
// rather than stretched to whatever the grid cell happens to be.
function fit169(x: number, y: number, w: number, h: number): { x: number; y: number; width: number; height: number } {
  const width = Math.max(320, Math.min(w, Math.floor((h * 16) / 9)));
  const height = Math.floor((width * 9) / 16);
  return { x: Math.round(x + (w - width) / 2), y: Math.round(y + (h - height) / 2), width, height };
}

// Re-lay every open windowed output. Called when one is ADDED (not when one closes, and never on a
// drag) so the layout is predictable: it settles once and then leaves your manual positioning alone
// until the set of outputs actually changes again.
function layoutWindowedOutputs(): void {
  const wins = [...windows].filter(([, e]) => e.displayId === WINDOWED_DISPLAY && !e.win.isDestroyed()).map(([surfaceId, e]) => ({ ...e, surfaceId }));
  const n = wins.length;
  if (n === 0) return;
  layoutBounds(wins);
  for (const e of wins) enginePlace.delete(e.surfaceId);   // main placed them: its rect, not the engine's last
  windowedPlaced?.();   // E6f: the engine's windows of these outputs go where main just put the app's
}
function layoutBounds(wins: { win: BrowserWindow; surfaceId: string }[]): void {
  const n = wins.length;
  const wa = screen.getPrimaryDisplay().workArea;

  // A single output keeps the familiar free-floating 1280×720 — tiling one window to fill the
  // screen would just bury the editor behind it.
  if (n === 1) {
    const width = Math.min(1280, wa.width - 2 * CASCADE_STEP);
    const height = Math.floor((width * 9) / 16);
    wins[0].win.setBounds({ x: wa.x + CASCADE_STEP, y: wa.y + CASCADE_STEP, width, height });
    return;
  }

  if (n <= TILE_MAX) {
    const cols = 2;
    const rows = Math.ceil(n / cols);
    const cellW = Math.floor((wa.width - GAP * (cols + 1)) / cols);
    const cellH = Math.floor((wa.height - GAP * (rows + 1)) / rows);
    wins.forEach((e, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      e.win.setBounds(fit169(wa.x + GAP + c * (cellW + GAP), wa.y + GAP + r * (cellH + GAP), cellW, cellH));
    });
    return;
  }

  // More outputs than tiles are worth: cascade, wrapping before we march off the work area.
  const width = Math.min(960, wa.width - 2 * CASCADE_STEP);
  const height = Math.floor((width * 9) / 16);
  const perWrap = Math.max(1, Math.floor((wa.height - height - CASCADE_STEP) / CASCADE_STEP));
  wins.forEach((e, i) => {
    const k = i % perWrap;
    e.win.setBounds({ x: wa.x + CASCADE_STEP + k * CASCADE_STEP, y: wa.y + CASCADE_STEP + k * CASCADE_STEP, width, height });
  });
}

function bridge(getMain: () => BrowserWindow | null, projWin: BrowserWindow, surfaceId: string): void {
  const main = getMain();
  if (!main || main.isDestroyed() || projWin.isDestroyed()) return;
  const { port1, port2 } = new MessageChannelMain();
  // ⚠ isDestroyed() is not enough. A window mid-reload or mid-close still exists while its render
  // frame is already disposed, and postMessage then THROWS ("Render frame was disposed before
  // WebFrameMain could be accessed") — uncaught in main, that is Electron's modal error box. Seen
  // 2026-10-26 opening a project in the Calibrator, which closes and reopens the outputs while a
  // did-finish-load is in flight. Dropping the pair is safe: whichever end went away bridges again
  // on its next load (the projector's did-finish-load below; the editor's rebridgeAllProjectors).
  try {
    // Both ends or neither: a port whose other end never arrived is a bridge to nothing (postToPage).
    if (main.webContents.isCrashed() || projWin.webContents.isCrashed()) { try { port1.close(); port2.close(); } catch { /* */ } }
    else {
      postToPage(main.webContents, IPC.PROJECTOR_PORT, { surfaceId }, [port1]);
      postToPage(projWin.webContents, IPC.PROJECTOR_PORT, { surfaceId }, [port2]);
    }
  } catch (err) {
    port1.close(); port2.close();
    console.warn(`[projector] bridge for ${surfaceId} skipped — a window frame was gone:`, (err as Error).message);
  }
}

// Create the projector BrowserWindow: a normal movable/resizable window (windowed mode, for working
// on one screen) or a frameless fullscreen output. Wires the bridge + loads the projector renderer.
function createProjectorWindow(getMain: () => BrowserWindow | null, surfaceId: string, windowed: boolean, notifyClosed: (id: string) => void): BrowserWindow {
  const primary = screen.getPrimaryDisplay();
  const geom = windowed
    ? { x: primary.bounds.x + 80, y: primary.bounds.y + 80, width: 1280, height: 720, frame: true, skipTaskbar: false }
    : { x: primary.bounds.x, y: primary.bounds.y, width: primary.bounds.width, height: primary.bounds.height, frame: false, skipTaskbar: true };
  const win = new BrowserWindow({
    ...geom,
    backgroundColor: '#000000',
    show: false,
    // Title and icon are both placeholders here, in different senses: the RENDERER renames the
    // window the moment its first config lands (to the output's label — see ProjectorApp), while the
    // icon is final. Without it a windowed output showed Electron's default mark in its own title
    // bar and in the taskbar, next to the editor window wearing the real one.
    title: 'ARTLux — Output',
    icon: APP_ICON,
    webPreferences: {
      preload: APP_PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Never throttle: this is a live projection output.
      backgroundThrottling: false,
    },
  });
  if (windowed) win.setMenuBarVisibility(false);
  win.on('closed', () => {
    if (windows.get(surfaceId)?.win === win) windows.delete(surfaceId);
    // Only a USER close is reported — see closingByApp. A windowed output has an X button; a
    // fullscreen one is frameless, so in a venue this path is effectively unreachable.
    const byApp = closingByApp.delete(surfaceId);
    if (byApp) return;
    // A quit closes every window on its way out. That is the app closing outputs, not an operator
    // closing one, and reporting it as the latter would fire notifyClosed() at a renderer that is
    // being torn down — and, in broadcast, re-enter app.quit() from inside the quit. Now that the
    // teardown above runs on `will-quit` (after the windows are gone) rather than `before-quit`,
    // closingByApp no longer covers this and the intent flag has to.
    if (quitRequested()) return;
    notifyClosed(surfaceId);
    // Closing the LAST output by hand is the operator saying "stop". `windows` was pruned just
    // above, so an empty map here means nothing is left on screen. Only app-initiated closes are
    // excluded, so a display unplug or an app quit can never reach this.
    if (windows.size === 0) onAllClosedByUser?.();
  });
  // Bridge once the projector renderer is loaded (the port is buffered by its preload
  // until the renderer signals readiness, so racing the handshake is safe).
  //
  // ⚠ EVERY load, not once. A projector page that reloads gets a fresh document with no port, and a
  // `once` here left it on "Waiting for the main window…" for good. Projectors reload themselves after
  // a GPU crash (ProjectorApp: webglcontextlost → location.reload — measured 2026-10-24: without it
  // every output went black for the rest of the show), and the renderer-fault ladder reloads them too.
  // The editor accepts a replacement port for an output it already knows (see rebridgeAllProjectors).
  win.webContents.on('did-finish-load', () => {
    bridge(getMain, win, surfaceId);
    // A window that (re)loads while the native engine shows the outputs starts COVERED (E1f-3).
    if (covered.has(surfaceId)) win.webContents.send(IPC.PROJECTOR_COVERED, true);
  });

  const devUrl = rendererDevUrl();
  // THE PROFILE MUST MATCH THE WINDOW THAT SPAWNED THIS ONE. A projector activates the same renderer
  // plugins as the editor, so an editor that dropped calibration must not spawn outputs that load it
  // — that would put the expensive render-from-projector panel back on the very windows the profile
  // exists to keep cheap. Both read it from the URL, both from the same argv. See main/runProfile.ts.
  // E6h TEST HOOK: ARTLUX_NO_APP_PROJECTOR=1 — the window draws nothing of its own (as with no browser engine, E6i),
  // only what main holds there across an engine death (HeldOnly). scripts/test-native-projectors.cjs --hold.
  const query = { surfaceId, ...profileQuery(), ...(process.env.ARTLUX_NO_APP_PROJECTOR === '1' ? { noDraw: '1' } : {}) };
  if (devUrl) win.loadURL(`${devUrl}/projector.html?${new URLSearchParams(query).toString()}`);
  else win.loadFile(join(__dirname, '../renderer/projector.html'), { query });
  return win;
}

// Open (or move) a surface's projector window. displayId === WINDOWED_DISPLAY → a movable window on
// the primary screen; otherwise a fullscreen output on that physical display.
function openProjector(getMain: () => BrowserWindow | null, surfaceId: string, displayId: number, notifyClosed: (id: string) => void): void {
  const windowed = displayId === WINDOWED_DISPLAY;

  const existing = windows.get(surfaceId);
  if (existing && !existing.win.isDestroyed()) {
    const wasWindowed = existing.displayId === WINDOWED_DISPLAY;
    if (wasWindowed !== windowed) enginePlace.delete(surfaceId);
    if (wasWindowed === windowed) { // same kind → just reposition (fullscreen) / leave (windowed)
      existing.displayId = displayId;
      if (!windowed) placeOnDisplay(existing.win, findDisplay(displayId) ?? screen.getPrimaryDisplay());
      return;
    }
    closingByApp.add(surfaceId); // our own recreate, not the user closing the output
    existing.win.destroy(); // switching between windowed ↔ fullscreen → recreate
    windows.delete(surfaceId);
  }

  const win = createProjectorWindow(getMain, surfaceId, windowed, notifyClosed);
  windows.set(surfaceId, { win, displayId });
  if (windowed) {
    // Re-lay ALL windowed outputs now this one has joined, so they never open stacked on each other.
    // After the reveal rather than immediately: showInactive() on Windows can nudge a window's
    // position, so the layout has to be the last thing applied or it gets partly undone.
    // E6f: COVERED (the engine shows this output in its own window), it is laid out but stays hidden.
    revealOnEveryPath(win, () => { if (!covered.has(surfaceId)) win.showInactive(); layoutWindowedOutputs(); });
  } else {
    const display = findDisplay(displayId) ?? screen.getPrimaryDisplay();
    // Re-resolve the display at reveal time: a backstop firing seconds later must target the monitor
    // that is present THEN, not the one enumerated when the window was created.
    revealOnEveryPath(win, () => placeOnDisplay(win, findDisplay(displayId) ?? display));
  }
}

function closeProjector(surfaceId: string): void {
  const entry = windows.get(surfaceId);
  if (entry && !entry.win.isDestroyed()) {
    closingByApp.add(surfaceId); // app-initiated — don't report this back as a user close
    entry.win.close();
  }
  windows.delete(surfaceId);
  enginePlace.delete(surfaceId);
}

// E1f-3: COVERED by the native engine's own output windows (topmost, on the same displays). A covered
// window stays open and keeps its last frame but stops DRAWING — two windows rendering one projector would
// double the GPU work for a picture nobody sees. Uncovered (the engine gave the outputs back, or died) it
// draws on its next frame: the fallback is a window that is already on the display.
// E6i step 2: PER OUTPUT — the outputs the engine shows; the others the app's windows draw as ever.
let covered: ReadonlySet<string> = new Set();
/** E6h: hand a projector window the engine's last picture of its output (null: drop it). */
export function showHeld(surfaceId: string, held: { w: number; h: number; data: Uint8Array } | null): boolean {
  const e = windows.get(surfaceId);
  if (!e || e.win.isDestroyed()) return false;
  e.win.webContents.send(IPC.PROJECTOR_HELD, held);
  return true;
}
/** E6h: drop the held pictures of these outputs (the engine shows them again). */
export function clearHeld(ids: Iterable<string>): void {
  for (const id of ids) { const e = windows.get(id); if (e && !e.win.isDestroyed()) e.win.webContents.send(IPC.PROJECTOR_HELD, null); }
}

/** E1f-3 / E6i step 2: the outputs the native engine's windows show — those app windows stop drawing (and a windowed
 *  one hides); every other one draws. */
/** `held` (E6i step 3): covered outputs whose engine window is GONE (a death) and which show its held picture — a
 *  windowed one of those is SHOWN, not hidden: nothing else is on the screen there. */
export function setProjectorsCovered(ids: ReadonlySet<string>, held: ReadonlySet<string> = new Set()): void {
  const was = covered;
  covered = new Set(ids);
  for (const [surfaceId, { win, displayId }] of windows) {
    if (win.isDestroyed()) continue;
    const c = covered.has(surfaceId);
    // E6f: a WINDOWED output is not under a topmost engine window — the engine's is an ordinary window the operator
    // moves, so the app's is HIDDEN while covered (two windows of one output, one of them dead, would be a trap) and
    // shown again, where the engine's last was (placeWindowed), when the engine gives the output back or dies.
    // E6i step 3: hidden only under a LIVE engine window — across a death it is shown, carrying the held picture.
    const hide = c && !held.has(surfaceId);
    if (displayId === WINDOWED_DISPLAY && win.isVisible() === hide) { if (hide) win.hide(); else win.showInactive(); }
    if (c !== was.has(surfaceId)) win.webContents.send(IPC.PROJECTOR_COVERED, c);
  }
}

// ── E6f: WINDOWED OUTPUTS SHOWN BY THE ENGINE ───────────────────────────────────────────────────────────────
let windowedPlaced: (() => void) | null = null;
// Where the ENGINE last reported each windowed output (physical content rect). The document carries THIS rather than
// the hidden app window's bounds read back: a hidden window's bounds after setContentBounds are not reliably what
// was set (measured: a move of (90, 50) came back as (58, 18) and the engine was put there).
const enginePlace = new Map<string, { x: number; y: number; width: number; height: number }>();
/** engineHost: told when main opened or laid out a windowed output's window (the document carries its rect). */
export function onWindowedPlaced(cb: () => void): void { windowedPlaced = cb; }
/** A windowed output's app window: its CONTENT rect in physical pixels and its CSS size — or null, not open. */
export function windowedContent(surfaceId: string): { physical: { x: number; y: number; width: number; height: number }; css: [number, number]; title: string } | null {
  const e = windows.get(surfaceId);
  if (!e || e.displayId !== WINDOWED_DISPLAY || e.win.isDestroyed()) return null;
  const placed = enginePlace.get(surfaceId);
  if (placed) {
    const d = process.platform === 'win32' ? screen.screenToDipRect(null, placed) : placed;
    return { physical: placed, css: [d.width, d.height], title: e.win.getTitle() };
  }
  const b = e.win.getContentBounds();
  const physical = process.platform === 'win32' ? screen.dipToScreenRect(e.win, b) : b;
  return { physical, css: [b.width, b.height], title: e.win.getTitle() };
}
/** The engine's window of this output moved / resized (physical content rect): the hidden app window follows. */
export function placeWindowed(surfaceId: string, physical: { x: number; y: number; width: number; height: number }): void {
  const e = windows.get(surfaceId);
  if (!e || e.displayId !== WINDOWED_DISPLAY || e.win.isDestroyed()) return;
  enginePlace.set(surfaceId, physical);
  e.win.setContentBounds(process.platform === 'win32' ? screen.screenToDipRect(null, physical) : physical);
}
/** The engine's window of this output was closed from its title bar: close the app's as the operator would have. */
export function closeWindowedByOperator(surfaceId: string): void {
  const e = windows.get(surfaceId);
  if (e && e.displayId === WINDOWED_DISPLAY && !e.win.isDestroyed()) e.win.close();
}

export function closeAllProjectors(): void {
  for (const id of [...windows.keys()]) closeProjector(id);
}

// ⚠ A RELOAD OF THE EDITOR KILLS EVERY OUTPUT'S PORT — SO EVERY EDITOR LOAD RE-BRIDGES THEM.
//
// bridge() ran only on the PROJECTOR's did-finish-load: one port pair per output, for the output's
// life. The editor's end of that pair dies with the editor's page, so after an editor reload every
// open output kept a port to nothing and sat on "Waiting for the main window…" for good — the editor
// came back with an empty pump and no idea the windows existed. Measured 2026-10-23 on a production
// build, two outputs: both dead within 10 s of a reload, still dead at 60 s. Reachable in a show:
// View ▸ Reload / Ctrl+R, and the renderer-fault ladder's second rung (faultReporter.reloadWindow),
// which in broadcast would have turned a recovered fault into a dark wall. The engine port was already
// re-handed on every load for exactly this reason (index.ts → openEnginePort).
//
// Both renderer ends already accept a replacement: the projector swaps `portRef` and answers 'ready',
// the editor stores the new port and pushes that output's whole state. A window still LOADING is
// skipped — its own did-finish-load bridges it, and two pairs in flight would only make each end
// replace a port it had just been given.
export function rebridgeAllProjectors(getMain: () => BrowserWindow | null): number {
  let n = 0;
  for (const [surfaceId, { win }] of windows) {
    if (win.isDestroyed() || win.webContents.isLoading()) continue;
    bridge(getMain, win, surfaceId);
    n++;
  }
  return n;
}

// Wire IPC + display hot-plug watchers. Call once after app is ready.
export function registerProjectorWindows(getMainWindow: () => BrowserWindow | null, onLastOutputClosedByUser?: () => void): void {
  onAllClosedByUser = onLastOutputClosedByUser;
  // Tell the renderer a user closed an output, so it can drop its bookkeeping and mark the output
  // disabled instead of believing a dead window is still live.
  const notifyClosed = (surfaceId: string): void => {
    const main = getMainWindow();
    if (main && !main.isDestroyed()) main.webContents.send(IPC.PROJECTOR_CLOSED, surfaceId);
  };
  ipcMain.handle(IPC.PROJECTOR_LIST_DISPLAYS, () => listDisplays());
  ipcMain.on(IPC.PROJECTOR_OPEN, (_e, surfaceId: string, displayId: number) => openProjector(getMainWindow, surfaceId, displayId, notifyClosed));
  ipcMain.on(IPC.PROJECTOR_SET_DISPLAY, (_e, surfaceId: string, displayId: number) => openProjector(getMainWindow, surfaceId, displayId, notifyClosed));
  ipcMain.on(IPC.PROJECTOR_CLOSE, (_e, surfaceId: string) => closeProjector(surfaceId));

  const notify = () => {
    const main = getMainWindow();
    if (main && !main.isDestroyed()) main.webContents.send(IPC.PROJECTOR_DISPLAYS_CHANGED, listDisplays());
  };

  screen.on('display-added', notify);
  screen.on('display-metrics-changed', notify);
  screen.on('display-removed', (_e, removed: Display) => {
    // A projector on a now-gone display can't be shown — close it. The renderer reconciler
    // (keyed on the refreshed display list) clears the stale displayId in app state.
    for (const [surfaceId, entry] of windows) {
      if (entry.displayId === removed.id) closeProjector(surfaceId);
    }
    notify();
  });

  // OUTPUTS COME DOWN WHEN THE APP IS ACTUALLY GOING, NOT WHEN SOMEONE ASKS.
  //
  // This hung off `before-quit`, which fires before the editor's close guard has asked the operator
  // anything — so answering "Keep editing" to the save prompt left you back in the editor with every
  // projector output already dead, and no way to tell that had happened except by looking at the wall.
  // `will-quit` is emitted only once the quit is unopposed. See quitState.ts.
  app.on('will-quit', () => closeAllProjectors());
}
