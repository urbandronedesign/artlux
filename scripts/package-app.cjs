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
// The third app has a build and a config of its own; nothing below is about it.
if (app === 'interactive') { require('./package-interactive.cjs'); return; }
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
  console.error('usage: node scripts/package-app.cjs <show|calibrator|interactive> [--dir] [--ci] [--config-only] [--channel=stable|dev] [--no-engine]  (dev: show only)');
  process.exit(2);
}

const pkg = require(path.join(ROOT, 'package.json'));
const base = JSON.parse(JSON.stringify(pkg.build));

// What each product leaves out, by the `from` path of the extraResources entry.
const DROP = {
  show: ['native/calib/calib.node', 'native/calib/opencv_world4110.dll'],
  calibrator: [
    // The native render engine: the Calibrator makes calibrations and outputs no show — and engineHost would start
    // the engine in it on Windows if it shipped (it no longer does: decide() is Show only).
    'engine/target/release/artlux-engine.exe', 'engine/target/release/dxcompiler.dll', 'engine/target/release/dxil.dll',
    'build/dxc/LICENSE-MS.txt', 'build/dxc/LICENSE-LLVM.txt', 'build/dxc/LICENSE-MIT.txt',
    'native/audio-engine/artlux_audio.dll',
    'native/audio-engine/audio_engine.node', 'resources/fixture-library', 'scripts/lidar-emitter.cjs',
    'native/spout-receiver/spout-receiver.node', 'native/ndi/ndi.node', 'build/ndi/NDI-Runtime.exe',
    'native/ndi/macos/ndi.node', 'native/ndi/macos/libndi.dylib',
    'native/syphon-receiver/syphon-receiver.node', 'native/syphon-receiver/Syphon.framework',
    'scripts/install-watchdog-task.ps1', 'scripts/uninstall-watchdog-task.ps1', 'scripts/watchdog-check.ps1',
  ],
}[app];
// The Calibrator also drops EVERY resource bound for engine/, named above or not: the VP merge added ONNX Runtime +
// MODNet there and nobody added them to this list — invisible while CI had no ONNX files (electron-builder skips a
// missing `from`), and a refused v0.39.0-rc.6 Calibrator the day CI fetched them.
const keep = (list) => (list ?? []).filter((r) => {
  const from = typeof r === 'string' ? r : r.from;
  if (DROP.includes(from)) return false;
  return !(app === 'calibrator' && typeof r === 'object' && String(r.to ?? '').startsWith('engine/'));
});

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

// DLSS IS THE DEV CHANNEL'S ONLY (owner 2026-12-04, docs/BRANCHES.md). NVIDIA's DLSS runtime may not be distributed
// publicly until NVIDIA has agreed, and the stable products ARE public releases — so package.json `build` (stable's
// config) names no nvngx DLL, stable's engine is built WITHOUT the `dlss` feature (below: the NGX static library linked
// into the exe is the SDK too), and a check after packaging proves both. Only ArtLux Dev adds the runtime, and CI's dev
// build check leaves it out (ARTLUX_NO_DLSS=1: CI has no NGX SDK) — the same rule scripts/verify-package-resources.cjs
// applies, so electron-builder never skips a missing glob silently.
//
// RC BUILDS CARRY IT TOO (owner 2026-12-21): `ARTLUX_RELEASE_DLSS=1` (CI sets it on a pre-release tag, vX.Y.Z-rc.N)
// adds DLSS to the stable Show package — NVIDIA's public DLSS SDK, pinned (scripts/fetch-dlss.cjs), its licence text
// beside the DLLs and the credit on the splash + About (shared/credits.ts LICENSE_DLSS). Refused for a version that is
// not a pre-release: a FINAL release still ships without DLSS until the owner decides otherwise, and the Calibrator
// carries no engine at all.
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const RELEASE_DLSS = process.env.ARTLUX_RELEASE_DLSS === '1';
if (RELEASE_DLSS && (CHANNEL !== 'stable' || app !== 'show' || !/-rc\.\d+$/.test(VERSION))) {
  console.error(`[package] REFUSED — ARTLUX_RELEASE_DLSS is for a stable Show rc build only (this is ${app}, ${CHANNEL}, version ${VERSION}): a final release ships without DLSS`);
  process.exit(2);
}
// The CONFIG adds it to `win` whatever OS reads it (verify-invariants reads the config on any OS); what THIS package
// carries — and so credits — is Windows only: the engine (and DLSS with it) ships nowhere else.
const WITH_DLSS = (CHANNEL === 'dev' && process.env.ARTLUX_NO_DLSS !== '1') || RELEASE_DLSS;
const SHIPS_DLSS = process.platform === 'win32' && WITH_DLSS;
const DLSS_RESOURCES = [
  { from: 'engine/target/release/nvngx_dlss.dll', to: 'engine/nvngx_dlss.dll' },
  { from: 'engine/target/release/nvngx_dlssd.dll', to: 'engine/nvngx_dlssd.dll' },
  { from: 'engine/target/release/NVIDIA-DLSS-LICENSE.txt', to: 'engine/NVIDIA-DLSS-LICENSE.txt' },
];
if (WITH_DLSS) config.win = { ...config.win, extraResources: [...config.win.extraResources, ...DLSS_RESOURCES] };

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
// The Calibrator ships no engine, so it builds none. Stable builds it WITHOUT DLSS whatever this shell has (one
// engine/target serves both channels: the next dev package rebuilds the feature back in — cargo, a minute or two).
if (process.platform === 'win32' && !CI && !flags.includes('--no-engine') && app === 'show') {
  // The build's optional features follow THIS shell (NDI_SDK_DIR, NGX_SDK_DIR): a shell without them rebuilds the
  // engine WITHOUT NDI / DLSS — say so before it happens, not after a show is lit with SMAA.
  if (CHANNEL === 'dev' && !process.env.NGX_SDK_DIR) console.warn('[package] NGX_SDK_DIR is not set — the engine is rebuilt WITHOUT DLSS (set it, or --no-engine to keep the built one)');
  if (!process.env.NDI_SDK_DIR && process.env.ARTLUX_ENGINE_NDI !== '1') console.warn('[package] NDI_SDK_DIR is not set — the engine is rebuilt WITHOUT NDI');
  if (RELEASE_DLSS) run('node scripts/fetch-dlss.cjs');   // the rc's DLSS from NVIDIA's public SDK (pinned)
  run('node scripts/fetch-dxc.cjs');   // the engine's DXC from Microsoft's redistributable release (pinned) — before the build copies it
  run('node scripts/build-engine.cjs', WITH_DLSS ? {} : { ARTLUX_ENGINE_DLSS: '0' });
}
// ARTLUX_DLSS: the splash + About credit NVIDIA DLSS exactly when this package carries it (shared/credits.ts).
run('npx electron-vite build', { ARTLUX_APP: app, ARTLUX_CHANNEL: CHANNEL, ARTLUX_DLSS: SHIPS_DLSS ? '1' : '0' });
if (!DIR_ONLY) run('npm run verify:resources', { ARTLUX_CHANNEL: CHANNEL, ARTLUX_WITH_DLSS: SHIPS_DLSS ? '1' : '0' });
run('node scripts/verify-plugins.cjs', { ARTLUX_APP: app });

// Through the CLI with a CONFIG FILE, not the programmatic API with an object: handed an object,
// electron-builder still merges package.json `build` underneath it, concatenating the extraResources
// arrays — every resource was copied twice, concurrently, to the same path (EBUSY), and the Show build
// would have carried the OpenCV DLL it is meant to drop. With --config, package.json `build` is ignored.
fs.mkdirSync(path.dirname(cfgFile), { recursive: true });
fs.writeFileSync(cfgFile, JSON.stringify(config, null, 2));
run(`npx electron-builder --config "${cfgFile}" ${DIR_ONLY ? '--dir' : ''} --publish never`);

// node_modules IN THE PACKAGE is exactly what the built code loads at run time, no more and no less. electron-builder
// packs everything package.json lists under `dependencies`, whether or not the bundle already holds a copy (about
// 200 MB of app.asar once), and a package moved to `devDependencies` that main still requires is an app that dies at
// start. The set is read from the packaged files themselves: what out/main and out/preload require or import, then
// each package's own dependencies, resolved as Node resolves them (nested node_modules included).
// (The renderer is a bundle of its own and loads nothing from node_modules.)
function checkNodeModules(archive) {
  const asar = require('@electron/asar');
  const esbuild = require('esbuild');
  const { builtinModules } = require('node:module');
  const files = new Set(), dirs = new Set();
  for (const entry of asar.listPackage(archive)) {
    const p = entry.replace(/\\/g, '/').replace(/^\//, '');
    const stat = asar.statFile(archive, path.normalize(p));
    (stat.files ? dirs : files).add(p);
  }
  const read = (p) => asar.extractFile(archive, path.normalize(p)).toString('utf8');

  // Every literal require() / import() / import-from of the built code, by a real parser (a string that only LOOKS
  // like a require is not one). A computed path is invisible here: main uses those for .node addons only.
  const wanted = new Set();
  const built = [...files].filter((f) => /^out\/(main|preload)\/.*\.[cm]?js$/.test(f));
  if (!built.length) return ['no built main or preload code in it'];
  for (const f of built) {
    const { metafile } = esbuild.buildSync({ stdin: { contents: read(f), loader: 'js', sourcefile: f }, bundle: true, write: false, metafile: true, platform: 'node', external: ['*'], logLevel: 'error' });
    for (const input of Object.values(metafile.inputs)) {
      for (const { path: spec } of input.imports) {
        if (/^[./]/.test(spec) || spec.startsWith('node:') || spec === 'electron' || spec.startsWith('electron/') || builtinModules.includes(spec.split('/')[0])) continue;
        wanted.add(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/'));
      }
    }
  }

  const problems = [], reached = new Set(), queue = [];
  const resolve = (from, name) => {
    for (let dir = from; ; dir = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '') {
      const at = `${dir ? `${dir}/` : ''}node_modules/${name}`;
      if (files.has(`${at}/package.json`)) return at;
      if (!dir) return null;
    }
  };
  const need = (from, name, by, optional) => {
    const at = resolve(from, name);
    if (!at) { if (!optional) problems.push(`${name} is missing (required by ${by})`); return; }
    if (!reached.has(at)) { reached.add(at); queue.push(at); }
  };
  for (const name of wanted) need('', name, 'the built code', false);
  while (queue.length) {
    const at = queue.shift();
    const p = JSON.parse(read(`${at}/package.json`));
    const optional = p.optionalDependencies ?? {};
    for (const name of Object.keys({ ...p.dependencies, ...optional })) need(at, name, at, name in optional);
    for (const name of Object.keys(p.peerDependencies ?? {})) need(at, name, at, !!p.peerDependenciesMeta?.[name]?.optional);
  }

  // Anything else under a node_modules is dead weight (nearly always a bundled package still under `dependencies`).
  const extra = new Set();
  for (const f of files) {
    const root = f.match(/^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+(?=\/)/)?.[0];
    if (root && !reached.has(root)) extra.add(root);
  }
  if (extra.size) problems.push(`${extra.size} package(s) that nothing loads: ${[...extra].slice(0, 12).join(', ')}${extra.size > 12 ? ', …' : ''} (a bundled package belongs in devDependencies)`);
  if (!problems.length) console.log(`[package] ${app}: node_modules holds only what main and preload load (${reached.size} packages) ✓`);
  return problems;
}
{
  // release/<out>/<os>-unpacked/resources/app.asar, or on macOS release/<out>/mac*/<name>.app/Contents/Resources/app.asar.
  const archives = [];
  const find = (dir, depth) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isFile() && e.name === 'app.asar') archives.push(path.join(dir, e.name));
      else if (e.isDirectory() && depth < 4) find(path.join(dir, e.name), depth + 1);
    }
  };
  find(path.join(ROOT, 'release', OUT), 0);
  const problems = archives.length
    ? archives.flatMap((a) => checkNodeModules(a).map((p) => `${path.relative(ROOT, a)}: ${p}`))
    : [`no app.asar under release/${OUT}`];
  if (problems.length) { console.error(`[package] REFUSED — ${problems.join('; ')}`); process.exit(1); }
}

// THE PACKAGE ITSELF, checked — not the config that should have produced it (a `--no-engine` repackage, or a CI
// runner that somehow had the SDK, would ship whatever engine/target held). A stable product must carry no NVIDIA
// DLSS: no nvngx DLL in its engine folder, and no NGX library linked into the engine exe (its NVSDK_NGX_* imports are
// the marker — absent from an engine built without the `dlss` feature). The Calibrator carries no engine at all.
// An rc package carrying DLSS (ARTLUX_RELEASE_DLSS) is checked the other way: NVIDIA's DLLs AS PINNED, their licence
// beside them, an engine that links NGX — and the rest (DXC) as for any stable package.
if (CHANNEL === 'stable') {
  const unpacked = fs.readdirSync(path.join(ROOT, 'release', OUT)).filter((d) => /-unpacked$/.test(d)).map((d) => path.join(ROOT, 'release', OUT, d, 'resources', 'engine'));
  const problems = [];
  for (const dir of unpacked.filter((d) => fs.existsSync(d))) {
    if (app === 'calibrator') { problems.push(`${path.relative(ROOT, dir)} exists — the Calibrator ships no engine`); continue; }
    const exe = path.join(dir, 'artlux-engine.exe');
    if (!RELEASE_DLSS) {
      for (const f of fs.readdirSync(dir)) if (/^nvngx/i.test(f)) problems.push(`${path.relative(ROOT, dir)}\\${f} — NVIDIA's DLSS runtime in a stable package`);
      if (fs.existsSync(exe) && fs.readFileSync(exe).includes('NVSDK_NGX')) problems.push(`${path.relative(ROOT, exe)} links NVIDIA's NGX (built with the dlss feature)`);
    } else {
      const { FILES } = require('./fetch-dlss.cjs');
      const crypto = require('node:crypto');
      for (const [, to, h] of FILES.filter(([, to]) => to.endsWith('.dll'))) {
        const p = path.join(dir, path.basename(to));
        if (!fs.existsSync(p)) problems.push(`${path.relative(ROOT, p)} missing — an rc package carries DLSS`);
        else if (crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') !== h) problems.push(`${path.relative(ROOT, p)} is not NVIDIA's public DLSS SDK release (npm run fetch:dlss)`);
      }
      if (!fs.existsSync(path.join(dir, 'NVIDIA-DLSS-LICENSE.txt'))) problems.push('NVIDIA-DLSS-LICENSE.txt missing beside the DLSS DLLs (the RTX SDKs licence ships with them)');
      if (!fs.existsSync(exe) || !fs.readFileSync(exe).includes('NVSDK_NGX')) problems.push(`${path.relative(ROOT, exe)} does not link NGX — built without the dlss feature`);
    }
    // DXC must be Microsoft's redistributable release, byte for byte (scripts/fetch-dxc.cjs), not a build machine's SDK copy.
    const { DLL_SHA256 } = require('./fetch-dxc.cjs');
    const crypto = require('node:crypto');
    for (const [f, h] of Object.entries(DLL_SHA256)) {
      const p = path.join(dir, f);
      if (!fs.existsSync(p)) problems.push(`${path.relative(ROOT, p)} missing`);
      else if (crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') !== h) problems.push(`${path.relative(ROOT, p)} is not DXC's official redistributable release (npm run fetch:dxc, then rebuild the engine)`);
    }
  }
  if (problems.length) { console.error(`[package] REFUSED — ${problems.join('; ')}`); process.exit(1); }
  console.log(`[package] ${app}: ${RELEASE_DLSS ? 'DLSS as pinned, with its licence, in the rc package' : 'no DLSS in the stable package'}${app === 'calibrator' ? ', and no engine' : ''} ✓`);
}
console.log(`[package] ${app}: done → release/${OUT}`);
