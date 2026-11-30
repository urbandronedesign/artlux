import { app, ipcMain, shell, type BrowserWindow } from 'electron';
import electronUpdater from 'electron-updater';
import { IPC, type UpdateEvent } from '../../shared/protocol';
import { ARTLUX_CHANNEL } from '../../shared/appIdentity';

// User-gated auto-update via electron-updater (GitHub Releases provider). Nothing
// downloads or installs without an explicit renderer request: autoDownload is off,
// the renderer prompts on `available`, the user accepts → downloadUpdate(), then on
// `downloaded` the user accepts again → quitAndInstall().
//
// Platforms: Windows (NSIS) and Linux (AppImage) update in place. macOS needs a
// Developer ID signature for Squirrel.Mac (we only ad-hoc sign), so there we emit a
// `manual` event and point the user at the Releases page instead.

const RELEASES_URL = 'https://github.com/urbandronedesign/artlux/releases/latest';

export function setupUpdater(getWindow: () => BrowserWindow | null): void {
  // Resolve autoUpdater HERE, not at module scope: electron-updater's `autoUpdater` is a lazy
  // getter that instantiates the platform updater (calling app.getVersion()) the instant it's
  // touched. Doing that at import time crashes a freshly re-exec'd process — which is exactly
  // how broadcast/headless launch (app.relaunch). Those modes never call setupUpdater, so
  // keeping the access in here means they never trigger electron-updater at all.
  const { autoUpdater } = electronUpdater;
  const send = (e: UpdateEvent) => getWindow()?.webContents.send(IPC.UPDATE_EVENT, e);
  // QUIET while the launch-time background check runs: nobody asked for it, so an error from it (offline,
  // a rate-limited GitHub API) surfaced as a red toast on every launch — the 'error' listener sends
  // whoever started the check, and the toast hides only checking/not-available.
  let quiet = false;
  const fail = (err: unknown) => { if (!quiet) send({ status: 'error', message: String((err as Error)?.message ?? err) }); };

  // ArtLux Dev (docs/BRANCHES.md) is built locally and has no update feed (package-app.cjs publishes
  // nothing for it): never check, and say so when asked instead of failing on a missing app-update.yml.
  if (ARTLUX_CHANNEL === 'dev') {
    ipcMain.on(IPC.UPDATE_CHECK, () => send({ status: 'error', message: 'ArtLux Dev is built locally and has no updates — rebuild it from the dev branch.' }));
    return;
  }

  // In-place updates only apply to packaged, non-macOS builds.
  const supported = app.isPackaged && process.platform !== 'darwin';

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => send({ status: 'checking' }));
  autoUpdater.on('update-available', (info) => send({ status: 'available', version: info.version }));
  autoUpdater.on('update-not-available', () => send({ status: 'not-available' }));
  autoUpdater.on('download-progress', (p) => send({ status: 'progress', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => send({ status: 'downloaded', version: info.version }));
  autoUpdater.on('error', (err) => fail(err));

  ipcMain.on(IPC.UPDATE_CHECK, () => {
    if (!app.isPackaged) { send({ status: 'not-available' }); return; } // dev: no metadata
    if (!supported) { send({ status: 'manual', url: RELEASES_URL }); return; }
    quiet = false;
    autoUpdater.checkForUpdates().catch(fail);
  });

  ipcMain.on(IPC.UPDATE_DOWNLOAD, () => {
    if (!supported) { shell.openExternal(RELEASES_URL); return; }
    quiet = false;
    autoUpdater.downloadUpdate().catch(fail);
  });

  ipcMain.on(IPC.UPDATE_INSTALL, () => {
    if (!supported) { shell.openExternal(RELEASES_URL); return; }
    autoUpdater.quitAndInstall();
  });

  // Quietly check shortly after launch; the renderer only surfaces a prompt if an
  // update is actually available.
  if (supported) {
    setTimeout(() => {
      quiet = true;
      autoUpdater.checkForUpdates().catch(() => { /* offline — ignore */ }).finally(() => { quiet = false; });
    }, 4000);
  }
}
