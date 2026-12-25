// The Rust side, typed once.
//
// Everything privileged — registry reads, the download, spawning the installer — lives behind these
// commands rather than behind a filesystem/shell capability granted to the web layer. The UI cannot
// name a path to execute; it can only pass back a path this Rust produced and verified.

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/** The apps of the suite. `show` is also the one ArtLux from before it. */
export type Product = 'show' | 'calibrator' | 'interactive';

export interface InstallInfo {
  product: Product;
  /** False for an ArtLux from before the suite — one app, calibration behind `--calibrate`. */
  split: boolean;
  dir: string;
  exe: string;
  version: string;
  per_user: boolean;
  quiet_uninstall: string;
  /** How it was located. A path guess is NOT a registry fact and is labelled as such in the UI. */
  found_by: string;
}

export interface InstallScan {
  installs: InstallInfo[];
  /** A per-user AND a per-machine install both present — Windows will not resolve this on its own. */
  duplicate: boolean;
}

export interface ReleaseInfo {
  version: string;
  tag: string;
  file: string;
  url: string;
  /** BASE64, not hex. */
  sha512_b64: string;
  size: number;
  notes_url: string;
}

export interface InstallOutcome {
  ok: boolean;
  message: string;
  scan: InstallScan;
}

export interface Progress {
  received: number;
  total: number;
  done: boolean;
}

export interface ProjectEntry {
  path: string;
  root: string | null;
  name: string;
  /** Whose project: Show and Calibrator open the same ones, Interactive has its own. */
  app: 'artlux' | 'interactive';
  kind: 'file' | 'folder';
  mtime_ms: number;
  size: number;
  version: string | null;
  saved_at: string | null;
  source: 'root' | 'recent';
}

export interface ScanProgress { scanned: number; found: number; current: string; done: boolean }

export interface ScanResult {
  entries: ProjectEntry[];
  roots: string[];
  /** null = the walk finished. Otherwise it did NOT, and the UI must say so. */
  stopped: string | null;
  scanned: number;
}

/**
 * Which ArtLux a project opens in. `normal` adds no flags at all, so an ordinary open is exactly
 * what it was before modes existed; `calibrate` adds `--calibrate`, which ArtLux reads once at
 * window load (it is a launch profile, not a runtime toggle — see src/main/runProfile.ts).
 */
export type LaunchMode = 'normal' | 'calibrate';

export interface LauncherConfig {
  library_roots?: string[] | null;
  workspace_dir?: string | null;
  launch_mode?: LaunchMode | null;
  test_builds?: boolean | null;
}

export interface OpenOutcome {
  ok: boolean;
  message: string;
  started_new: boolean;
  /** Did it open in the mode that was asked for? A THIRD outcome, not a shade of `ok` — a running
   *  ArtLux takes the project and keeps its own mode, which is neither failure nor success. */
  mode_applied: boolean;
}

export const getConfig = () => invoke<LauncherConfig>('get_config');
export const setConfig = (config: LauncherConfig) => invoke<void>('set_config', { config });
export const getEffectiveRoots = () => invoke<string[]>('get_effective_roots');
export const scanProjects = () => invoke<ScanResult>('scan_projects');
export const cancelScan = () => invoke<void>('cancel_scan');
export const recentProjects = () => invoke<ProjectEntry[]>('recent_projects');
/**
 * Open a project. `version` is the install's registry version, which the Rust needs to refuse
 * calibration on an ArtLux older than 0.25.1 — an older one drops the flag in silence and opens the
 * ordinary editor, which is indistinguishable from having worked.
 */
export const openProject = (exe: string, project: string, mode: LaunchMode, version: string) =>
  invoke<OpenOutcome>('open_project', { exe, project, mode, version });

/** Open a project folder of ArtLux Interactive in that app, which has no modes. */
export const openInteractive = (folder: string) => invoke<OpenOutcome>('open_interactive', { folder });

export const getLaunchMode = () => invoke<LaunchMode>('get_launch_mode');
export const setLaunchMode = (mode: LaunchMode) => invoke<LaunchMode>('set_launch_mode', { mode });

export interface NewProject { dir: string; project_file: string; renamed: boolean; message: string }
/** Makes the FOLDER and asks ArtLux to write the project into it. The launcher never writes one. */
export const createProject = (exe: string, name: string) => invoke<NewProject>('create_project', { exe, name });
export const onScanProgress = (cb: (p: ScanProgress) => void) =>
  listen<ScanProgress>('projects://progress', (e) => cb(e.payload));

/** ms epoch -> a date a human reads. Empty for 0, which is "we could not read it". */
export function when(ms: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export interface ExampleSet {
  id: string;
  title: string;
  blurb: string;
  projects: string[];
  project_names: string[];
  size: number;
  has_tutorial: boolean;
}

export interface CopyResult { dir: string; project: string; renamed: boolean; message: string }

export const listExamples = (installDir: string) => invoke<ExampleSet[]>('list_examples', { installDir });
export const getWorkspace = () => invoke<string>('get_workspace');
export const copyExample = (installDir: string, setId: string, project: string) =>
  invoke<CopyResult>('copy_example', { installDir, setId, project });

export interface PreflightItem { group: string; id: string; name: string; status: 'PASS'|'WARN'|'FAIL'|'SKIP'; detail: string; remedy: string }
export interface PreflightReport {
  generated_at: string;
  host: string;
  mode: string;
  summary: { pass: number; warn: number; fail: number; skip: number };
  results: PreflightItem[];
  /** 'run' | 'cache' — a stale report must never look like a fresh one. */
  from: string;
}

export const healthState = (installDir: string) =>
  invoke<{ available: boolean; winget: boolean; script: string }>('health_state', { installDir });
export const healthCached = () => invoke<PreflightReport | null>('health_cached');
export const healthRun = (installDir: string) => invoke<PreflightReport>('health_run', { installDir });
export const healthRepair = (installDir: string) => invoke<void>('health_repair', { installDir });

export const launcherVersion = () => invoke<string>('launcher_version');
export const launcherLatest = () => invoke<ReleaseInfo>('launcher_latest');
/** Downloads, verifies, runs the launcher's own installer, and quits. Resolves just before exit. */
export const updateLauncher = () => invoke<void>('update_launcher');

export const uninstallInstall = (quietUninstall: string) =>
  invoke<InstallOutcome>('uninstall_install', { quietUninstall });
export const pickFolder = (title: string) => invoke<string | null>('pick_folder', { title });
export const addLibraryRoot = (path: string) => invoke<string[]>('add_library_root', { path });
export const removeLibraryRoot = (path: string) => invoke<string[]>('remove_library_root', { path });
export const resetLibraryRoots = () => invoke<string[]>('reset_library_roots');
export const setWorkspace = (path: string) => invoke<string>('set_workspace', { path });

export const scanInstalls = () => invoke<InstallScan>('scan_installs');
export const appRunning = (product: Product) => invoke<boolean>('app_running', { product });
/** An app's newest release. Rejects with a sentence for its card when the release does not carry that app. */
export const resolveLatest = (product: Product) => invoke<ReleaseInfo>('resolve_latest', { product });

/** Offer release candidates too. Off unless somebody at this machine turned it on. */
export const getTestBuilds = () => invoke<boolean>('get_test_builds');
export const setTestBuilds = (on: boolean) => invoke<void>('set_test_builds', { on });

/** Start an app on its own, with no project. Names the PRODUCT: Rust finds the exe itself. */
export const openApp = (product: Product) => invoke<void>('open_app', { product });

/** The name an operator knows an install by. */
export const productName = (i: InstallInfo): string =>
  i.product === 'calibrator' ? 'ArtLux Calibrator' : i.product === 'interactive' ? 'ArtLux Interactive' : i.split ? 'ArtLux Show' : 'ArtLux (before the split)';

/**
 * WHICH APP OPENS A PROJECT, and with which flag (plans/artlux-suite-show-calibrator.md, Phase 5).
 *
 * The operator's choice stays the same two words — open normally, or to calibrate — but what it MEANS
 * depends on what is installed:
 *   - ArtLux Show + Calibrator (split): calibrating is the OTHER APP. The project opens in ArtLux
 *     Calibrator, with no flag; ArtLux Show ignores `--calibrate` anyway (it carries no calibration).
 *   - the one ArtLux from before the suite: calibrating is `--calibrate`, exactly as before.
 * One place decides, so Projects and Examples cannot disagree about it.
 */
export function openTarget(show: InstallInfo | null, calibrator: InstallInfo | null, mode: LaunchMode):
  { ok: true; exe: string; version: string; mode: LaunchMode } | { ok: false; message: string } {
  if (mode === 'calibrate' && show?.split !== false) {
    if (calibrator) return { ok: true, exe: calibrator.exe, version: calibrator.version, mode: 'normal' };
    if (show) return { ok: false, message: 'ArtLux Calibrator is not installed — install it from the Install tab, or choose Normal.' };
  }
  if (!show) return { ok: false, message: 'ArtLux is not installed yet — install it from the Install tab first.' };
  return { ok: true, exe: show.exe, version: show.version, mode };
}
export const isNewer = (latest: string, installed: string) => invoke<boolean>('is_newer', { latest, installed });
export const cancelDownload = () => invoke<void>('cancel_download');
export const runInstaller = (path: string) => invoke<InstallOutcome>('run_installer', { path });

export const downloadInstaller = (r: ReleaseInfo) =>
  invoke<string>('download_installer', { url: r.url, file: r.file, sha512B64: r.sha512_b64, size: r.size });

export const onProgress = (cb: (p: Progress) => void) => listen<Progress>('download://progress', (e) => cb(e.payload));

/** Bytes → a size a human reads at a glance. KB below a megabyte: a 41 KB example set rendered as
 *  "0.0 MB" reads as empty, which is the one thing it is not. */
export function mb(n: number): string {
  if (n <= 0) return '—';
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
