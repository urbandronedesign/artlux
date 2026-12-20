import { app, Menu, shell, type BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import { IPC, CONTEXT_MENU_ITEMS, contextAction } from '../../shared/protocol';
import * as persistence from './persistence';
import { CALIBRATION_ENABLED } from './runProfile';

// Native application menu. Renderer-bound commands (save/open/undo/about/…) are
// sent over IPC.MENU_ACTION to the focused window, where App.tsx dispatches them
// to the existing handlers. Built-in editing/view items use Electron roles.

const REPO = 'https://github.com/urbandronedesign/artlux';
const DOCS = `${REPO}/blob/main/docs/FEATURES.md`;

const isMac = process.platform === 'darwin';

let getWindowRef: (() => BrowserWindow | null) | null = null;

function send(action: string): void {
  getWindowRef?.()?.webContents.send(IPC.MENU_ACTION, action);
}

// Accelerator shown but not registered by the menu, so the renderer's own keydown
// handler owns the shortcut (avoids double-firing project undo/redo).
const passthrough = (label: string, accelerator: string, action: string): MenuItemConstructorOptions => ({
  label, accelerator, registerAccelerator: false, click: () => send(action),
});

function template(): MenuItemConstructorOptions[] {
  const recents = persistence.getPrefs().recentFiles ?? [];
  const recentItems: MenuItemConstructorOptions[] = recents.length
    ? recents.slice(0, 10).map((p) => ({ label: p, click: () => send(`open-recent:${p}`) }))
    : [{ label: 'No recent files', enabled: false }];

  return [
    // THE macOS APPLICATION MENU — and ⌘Q lives here, nowhere else.
    //
    // macOS hands the FIRST submenu of any template to the application menu and titles it with the app
    // name, whatever label you gave it. So this template's 'File' was being swallowed: there was no
    // File menu on a Mac at all, its contents appeared under "ARTLux", and every standard item the app
    // menu is supposed to carry — Quit above all — was simply missing. ⌘Q did nothing, and the only
    // way out was ⌘⇧Q, which is the system's Log Out shortcut.
    //
    // ⚠ QUIT MUST BE A MENU ROLE, NOT A globalShortcut. `globalShortcut.register` takes an OS-WIDE
    // hotkey: registering ⌘Q there would steal Quit from every other application on the machine for as
    // long as ARTLux runs. A menu accelerator is scoped to this app and still fires for ANY of our
    // windows — frameless fullscreen projector outputs included, since on macOS the menu bar belongs
    // to the application and not to the window. That is precisely the case the global hotkey existed
    // to cover on Windows, and it is covered here for free. See index.ts.
    ...(isMac ? [{
      label: app.getName(),
      submenu: [
        { label: `About ${app.getName()}`, click: () => send('about') },
        { type: 'separator' },
        { label: 'Preferences…', accelerator: 'CmdOrCtrl+,', registerAccelerator: false, click: () => send('preferences') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }, // ⌘Q, and it is registered — this is the one accelerator that really quits
      ],
    } as MenuItemConstructorOptions] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Project…', accelerator: 'CmdOrCtrl+N', click: () => send('new') },
        { label: 'New VP Project…', click: () => send('new-vp-project') },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
        { label: 'Open Project Folder…', accelerator: 'CmdOrCtrl+Shift+O', click: () => send('open-project-folder') },
        { label: 'Open Recent', submenu: recentItems },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => send('save') },
        // Save All = store the bound scene's pending look, then write the file. Alt+S rather than a
        // Ctrl combination because Ctrl+Shift+S is Save As and Ctrl+S is Save — the two neighbours
        // this sits between — and taking either would silently retrain a reflex that already exists.
        { label: 'Save All', accelerator: 'CmdOrCtrl+Alt+S', click: () => send('save-all') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => send('save-as') },
        { label: 'Collect Assets…', click: () => send('collect-assets') },
        { label: 'Collect a Copy to Folder…', click: () => send('collect-copy') },
        { type: 'separator' },
        { label: 'Export Rig…', click: () => send('export-rig') },
        { label: 'Import Rig…', click: () => send('import-rig') },
        { label: 'Import from Project…', click: () => send('import-project') },
        { type: 'separator' },
        { label: 'Routing…', click: () => send('routing') },
        { label: 'Preferences…', accelerator: 'CmdOrCtrl+,', click: () => send('preferences') },
        { type: 'separator' },
        // Calibration is a launch profile, not a workbench you switch to — see main/runProfile.ts.
        // The label says which way the switch goes, because the menu is the only place that knows.
        // Only the combined app has a profile to switch (shared/appIdentity.ts); the Calibrator does not
        // broadcast. Mirrors the renderer's MenuBar.
        ...(__ARTLUX_APP__ === 'suite' ? [{ label: CALIBRATION_ENABLED ? 'Leave Calibration Workbench' : 'Open Calibration Workbench…', click: () => send('calibration-profile') }] : []),
        ...(__ARTLUX_APP__ === 'show' ? [{ label: 'Open in ArtLux Calibrator…', click: () => send('open-in-other-app') }] : []),
        ...(__ARTLUX_APP__ === 'calibrator' ? [{ label: 'Open in ArtLux Show…', click: () => send('open-in-other-app') }] : []),
        ...(__ARTLUX_APP__ !== 'calibrator' ? [{ label: 'Launch in Broadcast Mode', click: () => send('broadcast') }] : []),
        // Windows/Linux only: they have no application menu, so File is where Quit belongs. The
        // accelerator is shown for discoverability and NOT registered here — the real handler is the
        // global shortcut in main, which also reaches a focused fullscreen projector window. On macOS
        // both the item and its shortcut live in the application menu above, as ⌘Q.
        ...(isMac ? [] : [
          { type: 'separator' },
          { role: 'quit', accelerator: 'CmdOrCtrl+Shift+Q', registerAccelerator: false },
        ] as MenuItemConstructorOptions[]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        // Document-wide undo: the history stack now snapshots the whole authored document (fixtures,
        // surfaces, groups, scenes + their timelines, the global timeline, cue banks, the state machine,
        // audio bed, 3D scene, brightness) — one linear stack, cleared on New/Open. Controllers,
        // projector outputs and the asset library are deliberately excluded. See plans/timeline-undo.md.
        passthrough('Undo', 'CmdOrCtrl+Z', 'undo'),
        passthrough('Redo', 'CmdOrCtrl+Shift+Z', 'redo'),
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      // Workspace contexts — same list the renderer's menu bar renders (shared/protocol.ts).
      // Accelerators are SHOWN but not registered: the rail's keydown handler owns Ctrl+1..9 so it can
      // ignore them while the operator types in a numeric field.
      label: 'Context',
      submenu: CONTEXT_MENU_ITEMS.flatMap((c): MenuItemConstructorOptions[] => [
        ...(c.sepBefore ? [{ type: 'separator' } as MenuItemConstructorOptions] : []),
        c.accel
          ? passthrough(c.label, c.accel, contextAction(c.id))
          : { label: c.label, click: () => send(contextAction(c.id)) },
      ]),
    },
    {
      label: 'View',
      submenu: [
        // Direct calls on the tracked window — the built-in 'reload'/'toggleDevTools' roles
        // route through Electron's getFocusedWebContents(), which throws in this build
        // ("getAllWebContents is not a function") and crashes the main process.
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => getWindowRef?.()?.webContents.reload() },
        { label: 'Toggle Developer Tools', accelerator: process.platform === 'darwin' ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: () => getWindowRef?.()?.webContents.toggleDevTools() },
        { type: 'separator' },
        // The timeline has no context of its own — it is a drawer under whichever workbench you are in.
        // Shown, not registered: the renderer's global keydown owns Ctrl+T so a rebind takes effect.
        { label: 'Timeline', accelerator: 'CmdOrCtrl+T', registerAccelerator: false, click: () => send('toggle-timeline') },
        { type: 'separator' },
        { label: 'OSC Monitor…', accelerator: 'CmdOrCtrl+Shift+M', registerAccelerator: false, click: () => send('osc-monitor') },
        { label: 'DMX Monitor', click: () => send('dmx-monitor') },
        { label: 'Trigger Zones', click: () => send('zone-editor') },
        // These five existed ONLY in the renderer's menu bar until now, so they were unreachable from
        // the native menu that owns real accelerators — and on macOS the native menu is the only menu.
        { label: 'Pose Monitor…', click: () => send('pose-monitor') },
        { label: 'Pose Calibration…', click: () => send('pose-calibrate') },
        { label: 'Augmenta Monitor…', click: () => send('augmenta-monitor') },
        { label: 'Show Control…', click: () => send('show-control') },
        { label: 'Audio Bed…', click: () => send('audio-bed') },
        { label: 'VP Health', click: () => send('vp-health') },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] },
    {
      label: 'Help',
      submenu: [
        // NO accelerator: F1 must toggle, and a toggle needs one owner. HelpBrowser's own keydown
        // is that owner (the Ctrl+K pattern) — a native accelerator here would either swallow F1
        // before the renderer sees it (close silently dead) or double-fire alongside it.
        { label: 'Help…', click: () => send('help') },
        { label: 'Keyboard Shortcuts…', click: () => send('shortcuts') },
        { label: 'Docs & Tutorials', click: () => send('docs-browser') },
        { type: 'separator' },
        { label: 'Check for Updates…', click: () => send('check-updates') },
        { type: 'separator' },
        { label: 'Documentation', click: () => shell.openExternal(DOCS) },
        { label: 'GitHub Repository', click: () => shell.openExternal(REPO) },
        { type: 'separator' },
        { label: 'About ARTLux', click: () => send('about') },
      ],
    },
  ];
}

export function buildAppMenu(getWindow: () => BrowserWindow | null): void {
  getWindowRef = getWindow;
  rebuildAppMenu();
}

// Rebuild (e.g. after a save/open changes the recent-files list).
export function rebuildAppMenu(): void {
  if (!getWindowRef) return;
  Menu.setApplicationMenu(Menu.buildFromTemplate(template()));
}
