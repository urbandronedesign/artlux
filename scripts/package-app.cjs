#!/usr/bin/env node
/*
 * Build and package ONE app of the suite: `node scripts/package-app.cjs <show|calibrator> [--dir]`.
 * Wired as `npm run package:show[:dir]` / `npm run package:calibrator[:dir]` (suite plan Phase 3,
 * plans/artlux-suite-show-calibrator.md §8a).
 *
 * One tree, two products. Both are DERIVED from the single electron-builder config in package.json
 * `build` — so a resource, a fuse or a signing rule added there reaches both, and only what makes the two
 * apps different lives here:
 *
 *   ArtLux Show        productName stays `ArtLux` ON PURPOSE: it is what electron-builder names the exe
 *                      (ArtLux.exe), the install folder (C:\Program Files\ArtLux), the userData folder
 *                      (%APPDATA%\ArtLux) and the artifact (ArtLux-<v>-x64.exe → latest.yml). Every one
 *                      of those is a contract — the Launcher, preflight, the watchdog task, the fixed-name
 *                      download — so an installed "ArtLux" updates into Show IN PLACE. The operator-facing
 *                      name, "ArtLux Show", is the Start-menu shortcut and the uninstall entry.
 *                      Drops calib.node and the OpenCV DLL: Show plays calibrations, it makes none.
 *   ArtLux Calibrator  its own appId, folder (C:\Program Files\ArtLux Calibrator), artifact and update
 *                      channel (calibrator.yml beside latest.yml). Shares Show's userData (main/appPaths.ts).
 *                      Drops the show side: the audio engine, the fixture library, NDI, Spout, the LiDAR
 *                      emitter, the watchdog task scripts.
 *
 * `--dir` builds the unpacked folder only (level 2 of §8a): no installer, no redistributables needed.
 * Output: release/<app>/ — the two never overwrite each other.
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const [app, ...flags] = process.argv.slice(2);
const DIR_ONLY = flags.includes('--dir');
// --ci: the release workflow stages the redistributables, the OpenCV DLL and the audio engine itself
// (.github/workflows/build.yml), per OS, and runs the licence gate — so here only build, check, package.
const CI = flags.includes('--ci');
// --config-only: write release/builder-<app>[-dev].json and stop — no build, no package. It is how a stable
// config is proven unchanged by an edit here (diff the file), and how CI can inspect the dev identity.
const CONFIG_ONLY = flags.includes('--config-only');
// --channel=dev: the DEVELOPMENT line (docs/BRANCHES.md) — a separate installed app, "ArtLux Dev", that
// lives beside the stable one instead of replacing it. Show only: the dev line builds no Calibrator.
const CHANNEL = (flags.find((f) => f.startsWith('--channel=')) ?? '--channel=stable').slice('--channel='.length);
if (!['show', 'calibrator'].includes(app) || !['stable', 'dev'].includes(CHANNEL) || (CHANNEL === 'dev' && app !== 'show')) {
  console.error('usage: node scripts/package-app.cjs <show|calibrator> [--dir] [--ci] [--config-only] [--channel=stable|dev] [--no-engine]  (dev: show only)');
  process.exit(2);
}

const pkg = require(path.join(ROOT, 'package.json'));
const base = JSON.parse(JSON.stringify(pkg.build));

// What each product leaves out, by the `from` path of the extraResources entry.
const DROP = {
  show: ['native/calib/calib.node', 'native/calib/opencv_world4110.dll'],
  calibrator: [
    'native/audio-engine/audio_engine.node', 'resources/fixture-library', 'scripts/lidar-emitter.cjs',
    'native/spout-receiver/spout-receiver.node', 'native/ndi/ndi.node', 'build/ndi/NDI-Runtime.exe',
    'native/ndi/macos/ndi.node', 'native/ndi/macos/libndi.dylib',
    'native/syphon-receiver/syphon-receiver.node', 'native/syphon-receiver/Syphon.framework',
    'scripts/install-watchdog-task.ps1', 'scripts/uninstall-watchdog-task.ps1', 'scripts/watchdog-check.ps1',
  ],
}[app];
const keep = (list) => (list ?? []).filter((r) => !DROP.includes(typeof r === 'string' ? r : r.from));

const config = {
  ...base,
  extraResources: keep(base.extraResources),
  win: { ...base.win, extraResources: keep(base.win?.extraResources) },
  // macOS has its own per-platform list too (NDI: ndi.node + libndi.dylib) — filtered the same way, or
  // the Calibrator would ship the NDI it leaves out on Windows.
  mac: { ...base.mac, extraResources: keep(base.mac?.extraResources), extraFiles: keep(base.mac?.extraFiles) },
  directories: { ...base.directories, output: `release/${app}` },
};

if (app === 'show') {
  config.nsis = { ...base.nsis, shortcutName: 'ArtLux Show', uninstallDisplayName: 'ArtLux Show ${version}' };
} else {
  config.appId = 'com.urbandronedesign.artlux.calibrator';
  config.productName = 'ArtLux Calibrator';
  config.artifactName = 'ArtLux-Calibrator-${version}-${arch}.${ext}';
  config.nsis = { ...base.nsis, shortcutName: 'ArtLux Calibrator', uninstallDisplayName: 'ArtLux Calibrator ${version}' };
  // Its own update metadata (calibrator.yml), so electron-updater in one app never offers the other.
  config.publish = { ...base.publish, channel: 'calibrator' };
  // …and its own updater CACHE. electron-updater keeps downloaded installers in
  // %LOCALAPPDATA%\<name>-updater, named from package.json `name` — shared with Show it was one folder
  // for two products' pending updates (harmless, each checks the sha512, but never right). The name
  // does not reach userData: that comes from the product name and is pinned (main/appPaths.ts).
  config.extraMetadata = { ...(base.extraMetadata ?? {}), name: 'artlux-calibrator' };
  // The icon is the Calibrator's own once build/icon-calibrator.* exists (Phase 3, icons); until then the
  // shared mark, so a build never fails for want of artwork.
  if (fs.existsSync(path.join(ROOT, 'build/icon-calibrator.ico'))) config.win.icon = 'build/icon-calibrator.ico';
  if (fs.existsSync(path.join(ROOT, 'build/icon-calibrator.png'))) {
    config.mac = { ...config.mac, icon: 'build/icon-calibrator.png' }; // config.mac, not base: keep the filtered list
    config.linux = { ...base.linux, icon: 'build/icon-calibrator.png' };
  }
}

// ArtLux Dev — every name that decides "which installed app is this" differs from stable's, so the two
// never share an install folder, an uninstall entry, a userData folder (prefs, logs, the single-instance
// lock — Electron derives it from productName) or an updater cache.
//   publish: NONE. Dev builds are made locally and not distributed (docs/BRANCHES.md), so there is no feed
//   to update from; src/main/updater.ts says so instead of checking. Without `publish: null` it would
//   inherit stable's github feed and offer a dev install the stable release.
if (CHANNEL === 'dev') {
  config.appId = 'com.urbandronedesign.artlux.dev';
  config.productName = 'ArtLux Dev';
  config.artifactName = 'ArtLux-Dev-${version}-${arch}.${ext}';
  config.nsis = { ...base.nsis, shortcutName: 'ArtLux Dev', uninstallDisplayName: 'ArtLux Dev ${version}' };
  config.publish = null;
  // productName INTO the packaged package.json, not only the builder config: Electron names userData after
  // it (falling back to `name`). Measured 2026-11-30 — without it the profile landed in %APPDATA%\artlux-dev,
  // while the installer's preflight path, scripts/watchdog-check.ps1 (it derives the folder from the exe
  // name) and `npm run dev:isolated` all use %APPDATA%\ArtLux Dev.
  config.extraMetadata = { ...(base.extraMetadata ?? {}), name: 'artlux-dev', productName: 'ArtLux Dev' };
  config.directories = { ...config.directories, output: 'release/dev' };
}

// ARTLUX_NO_DLSS=1 (CI's dev build check): leave NVIDIA's DLSS runtime out rather than let electron-builder
// skip a missing glob silently — the same rule scripts/verify-package-resources.cjs applies.
if (process.env.ARTLUX_NO_DLSS === '1') {
  const noDlss = (list) => (list ?? []).filter((r) => !/(^|\/)nvngx_dlssd?\.dll$/i.test(typeof r === 'string' ? r : r.from));
  config.win = { ...config.win, extraResources: noDlss(config.win.extraResources) };
}

const OUT = CHANNEL === 'dev' ? 'dev' : app;
const cfgFile = path.join(ROOT, 'release', `builder-${OUT}.json`);
if (CONFIG_ONLY && flags.includes('--stdout')) { process.stdout.write(JSON.stringify(config)); process.exit(0); } // verify-invariants reads it
if (CONFIG_ONLY) {
  fs.mkdirSync(path.dirname(cfgFile), { recursive: true });
  fs.writeFileSync(cfgFile, JSON.stringify(config, null, 2));
  console.log(`[package] ${app}: config only → ${path.relative(ROOT, cfgFile)}`);
  process.exit(0);
}

const run = (cmd, env = {}) => execSync(cmd, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });

console.log(`[package] ${app}${CHANNEL === 'dev' ? ' (dev channel)' : ''}${DIR_ONLY ? ' (unpacked)' : ''} → release/${OUT}`);
// The guards first, as `npm run package` does — a build that breaks an invariant must not be packaged.
run('node scripts/verify-invariants.cjs');
if (!DIR_ONLY && !CI) {
  // An INSTALLER needs what `npm run package` stages: the redistributables, the OpenCV DLL, the audio
  // engine, and the resource check that fails a build electron-builder would otherwise ship incomplete.
  run('npm run prepack:assets');
  run('node scripts/build-audio.cjs');
  run('npm run verify:asio');
}
// THE NATIVE ENGINE, built before it is packaged. electron-builder copies engine/target/release/artlux-engine.exe
// (package.json build.win.extraResources) as it FINDS it — so a package made without this shipped whatever engine the
// last `npm run build:engine` left there: the 2026-12-01 ArtLux Dev carried the app's new HDRI backdrop and an engine
// from before it, and the engine window showed none (the owner saw it; no check could — both halves were valid).
// Cargo is incremental: an unchanged engine costs seconds. CI builds it in its own step (build.yml), so --ci skips
// this; --no-engine skips it on purpose (an app-only repackage, the engine known current). Windows only — the engine
// is not packaged elsewhere (macOS / Linux keep the browser engine).
if (process.platform === 'win32' && !CI && !flags.includes('--no-engine')) {
  // The build's optional features follow THIS shell (NDI_SDK_DIR, NGX_SDK_DIR): a shell without them rebuilds the
  // engine WITHOUT NDI / DLSS — say so before it happens, not after a show is lit with SMAA.
  if (!process.env.NGX_SDK_DIR) console.warn('[package] NGX_SDK_DIR is not set — the engine is rebuilt WITHOUT DLSS (set it, or --no-engine to keep the built one)');
  if (!process.env.NDI_SDK_DIR && process.env.ARTLUX_ENGINE_NDI !== '1') console.warn('[package] NDI_SDK_DIR is not set — the engine is rebuilt WITHOUT NDI');
  run('node scripts/build-engine.cjs');
}
run('npx electron-vite build', { ARTLUX_APP: app, ARTLUX_CHANNEL: CHANNEL });
if (!DIR_ONLY) run('npm run verify:resources');
run('node scripts/verify-plugins.cjs', { ARTLUX_APP: app });

// Through the CLI with a CONFIG FILE, not the programmatic API with an object: handed an object,
// electron-builder still merges package.json `build` underneath it, concatenating the extraResources
// arrays — every resource was copied twice, concurrently, to the same path (EBUSY), and the Show build
// would have carried the OpenCV DLL it is meant to drop. With --config, package.json `build` is ignored.
fs.mkdirSync(path.dirname(cfgFile), { recursive: true });
fs.writeFileSync(cfgFile, JSON.stringify(config, null, 2));
run(`npx electron-builder --config "${cfgFile}" ${DIR_ONLY ? '--dir' : ''} --publish never`);
console.log(`[package] ${app}: done → release/${OUT}`);
