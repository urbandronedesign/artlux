#!/usr/bin/env node
/*
 * ArtLux Interactive, the third app of the suite: `node scripts/package-app.cjs interactive [--dir] [--ci]`.
 * A file of its own, because of the config of Show it shares only the kinds of installer (exe, dmg, AppImage) and the signing rules: another build
 * (electron.vite.interactive.config.ts → dist/interactive), no plugin, no audio, no example.
 * What it takes from outside of its bundle, and the licences of all of it:
 *   Windows        the native engine with DXC, and the two addons that receive live pictures for the previews
 *   macOS, Linux   no native engine, as in Show: the addons for the lamps and for HAP films; on macOS also the one for NDI, with its library
 *
 * --dir: only the unpacked folder. --ci: the steps of interactive.yml have built and fetched the native parts; without it an installer for Windows does that itself, as for Show (--no-engine: keep the engine that is there).
 * ARTLUX_IX_OUT, ARTLUX_IX_RELEASE: other folders, so that a trial never touches the build and the package in use.
 * --no-build: package what stands there.
 */
const { execSync } = require('node:child_process'), crypto = require('node:crypto');
const fs = require('node:fs'), path = require('node:path');

const ROOT = path.join(__dirname, '..'), at = (...p) => path.join(ROOT, ...p), flags = process.argv.slice(3);
// Its own number, beside that of Show (plans/artlux-interactive/own-release.md): in the app, in the names of the installers and in interactive.yml.
const { version } = require(at('src/interactive/version.json'));
const pkg = require(at('package.json')), base = JSON.parse(JSON.stringify(pkg.build));
const OUT = process.env.ARTLUX_IX_OUT ?? 'dist/interactive', RELEASE = path.resolve(ROOT, process.env.ARTLUX_IX_RELEASE ?? 'release/interactive');
const DIR = flags.includes('--dir'), CI = flags.includes('--ci'), WINDOWS = process.platform === 'win32', MAC = process.platform === 'darwin';
// NVIDIA DLSS (owner 2026-12-27), by the rules of Show (package-app.cjs, docs/BRANCHES.md): only an rc on Windows, the pinned files of NVIDIA's
// public SDK, with its licence beside them and its credit in the app. A finished version ships without it.
const DLSS = process.env.ARTLUX_RELEASE_DLSS === '1', DLSS_FILES = ['nvngx_dlss.dll', 'nvngx_dlssd.dll', 'NVIDIA-DLSS-LICENSE.txt'];
if (DLSS && !(WINDOWS && /-rc\.\d+$/.test(version))) { console.error(`[package] interactive: REFUSED: ARTLUX_RELEASE_DLSS is only for an rc on Windows, this is ${version} on ${process.platform}`); process.exit(1); }

// Everything that is inside the bundle and is not ours. A new dependency that is missing here stops the package (below).
const NOTICES = { react: 'react', 'react-dom': 'react-dom', scheduler: 'scheduler', three: 'three', ws: 'ws', uqr: 'uqr', '@fontsource/ibm-plex-sans': '@fontsource/ibm-plex-sans', '@fontsource/ibm-plex-mono': '@fontsource/ibm-plex-mono' };
// The editor of the code page, and what it brings along: the check below sees only what our own files name.
for (const n of ['autocomplete', 'commands', 'lang-cpp', 'lang-javascript', 'language', 'lint', 'search', 'state', 'view'].map(n => `@codemirror/${n}`).concat(['common', 'cpp', 'highlight', 'javascript', 'lr'].map(n => `@lezer/${n}`), 'style-mod', 'w3c-keyname', 'crelt', '@marijn/find-cluster-break')) NOTICES[n] = n;
const licence = dir => { const f = fs.readdirSync(dir).find(n => /^licen[cs]e/i.test(n)); if (!f) throw new Error(`no licence in ${dir}`); return fs.readFileSync(path.join(dir, f), 'utf8').trim(); };
function notices() {
  const used = new Set();
  const look = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') look(f); } else if (/\.(tsx?|css|js)$/.test(e.name)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?['"]((?:@[\w-]+\/)?[\w-]+)[^'"]*['"]/g)) used.add(m[1]); } };
  look(at('src/interactive')); for (const p of fs.readdirSync(at('packages')).filter(n => n.startsWith('ix-'))) look(at('packages', p, 'src'));
  const own = new Set([...require('node:module').builtinModules, 'node', 'electron']), missing = [...used].filter(n => !own.has(n) && !n.startsWith('@artlux/') && !Object.hasOwn(NOTICES, n) && fs.existsSync(at('node_modules', n)));
  if (missing.length) throw new Error(`no notice for ${missing.join(', ')}: add it to NOTICES in scripts/package-interactive.cjs`);
  const parts = Object.entries(NOTICES).map(([name, dir]) => [`${name} ${require(at('node_modules', dir, 'package.json')).version}`, licence(at('node_modules', dir))]);
  parts.push(['Puck-table-POC (recognising the pucks)', fs.readFileSync(at('packages/ix-table/LICENSE-puck-table-poc.txt'), 'utf8').trim()]);
  parts.push(['Open Fixture Library (the library of lamps)', fs.readFileSync(at('resources/fixture-library/LICENSE-OFL.txt'), 'utf8').trim()]);
  parts.push(['AMD FidelityFX Super Resolution 1 (enlarging 3D pictures)', fs.readFileSync(at('packages/ix-draw/LICENSE-fsr1.txt'), 'utf8').trim()]);
  parts.push(['nalu.js (the small waves of the Sea)', fs.readFileSync(at('packages/ix-draw/LICENSE-nalu.txt'), 'utf8').trim()]);
  parts.push(['Inigo Quilez (formulas of the SDF shapes and of the land)', fs.readFileSync(at('packages/ix-draw/LICENSE-quilez.txt'), 'utf8').trim()]);
  // Its text speaks of both; on macOS only NDI is there, on Linux neither.
  if (WINDOWS || MAC) parts.push(['Live pictures: Spout and NDI', fs.readFileSync(at('native/spout-preview/LICENSES.txt'), 'utf8').trim()]);
  const native = WINDOWS ? [{ manifest: at('engine/artlux-engine/Cargo.toml'), features: ['ndi'] }, { manifest: at('native/ndi/Cargo.toml'), features: ['ndi'] }, { manifest: at('native/spout-preview/Cargo.toml') }, { manifest: at('native/hap/Cargo.toml') }]
    : [{ manifest: at('native/output-engine/Cargo.toml') }, { manifest: at('native/hap/Cargo.toml') }, ...(MAC ? [{ manifest: at('native/ndi/Cargo.toml'), features: ['ndi'] }] : [])];
  try { const c = require('./crate-licences.cjs').crateLicences(native); parts.push(...c.parts); console.log(`[package] interactive: licences of ${c.count} Rust crates`); } catch (e) {
    // The folder is a trial on this PC. What is given to others must name everything.
    if (!DIR) throw e;
    console.warn(`[package] interactive: the licences of the Rust crates are missing, an installer would be refused: ${e.message}`);
  }
  return `ArtLux Interactive contains the following works of others.\n\n${parts.map(([n, t]) => `${'='.repeat(80)}\n${n}\n${'='.repeat(80)}\n\n${t}\n`).join('\n')}`;
}

const staged = path.join(RELEASE, 'staged'), engine = f => ({ from: `engine/target/release/${f}`, to: `engine/${f}` }), dxc = f => ({ from: `build/dxc/${f}`, to: `engine/${f}` });
const addon = (dir, f) => ({ from: `native/${dir}/${f}`, to: `addons/${f}` }), feed = (dir, f) => ({ from: `native/${dir}/${f}`, to: `feeds/${f}` }), LAMPS_AND_HAP = [addon('output-engine', 'output-engine.node'), addon('hap', 'hap.node')], icon = 'build/icon-interactive.png';
const config = {
  appId: 'com.urbandronedesign.artlux.interactive',
  // Also the name of its folder in %APPDATA%, as in development (src/interactive/main/identity.ts).
  productName: 'ArtLux Interactive',
  artifactName: 'ArtLux-Interactive-${version}-${arch}.${ext}',
  electronFuses: base.electronFuses,
  // No feed yet: it must never be offered the installer of Show.
  publish: null,
  extraMetadata: { name: 'artlux-interactive', version, productName: 'ArtLux Interactive', description: 'ArtLux Interactive', main: 'dist/interactive/main/index.js' },
  // All code is in the bundle; without this, electron-builder adds the dependencies of Show.
  files: ['package.json', '!node_modules/**', { from: OUT, to: 'dist/interactive', filter: ['**/*'] }],
  npmRebuild: false,
  // The library of lamps, without its pictures of gobos: those are drawn by ArtLux Show only.
  extraResources: [{ from: path.join(staged, 'THIRD-PARTY.txt'), to: 'THIRD-PARTY.txt' }, { from: 'resources/fixture-library', to: 'fixture-library', filter: ['**/*', '!gobos/**'] }],
  win: { icon: 'src/interactive/main/icon.ico', target: ['nsis'], extraResources: [...['artlux-engine.exe', 'dxcompiler.dll', 'dxil.dll', ...(DLSS ? DLSS_FILES : [])].map(engine), ...['LICENSE-MS.txt', 'LICENSE-LLVM.txt', 'LICENSE-MIT.txt'].map(dxc), feed('ndi', 'ndi.node'), feed('spout-preview', 'spout-preview.node'), /* For what goes to other programs: a page of ours draws it, also here. */ addon('hap', 'hap.node'),
    // For the installer alone (build/installer-interactive.nsh).
    ...(DIR ? [] : [{ from: 'build/vcredist/vc_redist.x64.exe', to: 'vc_redist.x64.exe' }, { from: 'build/ndi/NDI-Runtime.exe', to: 'NDI-Runtime.exe' }])] },
  // For the whole PC, as Show: the two runtimes need an administrator anyway.
  nsis: { perMachine: true, include: 'build/installer-interactive.nsh' },
  // The signature is that of Show: ad-hoc, no hardened runtime, so no entitlements either. With a hardened one, the camera and the microphone would need theirs.
  mac: { icon, target: base.mac.target, category: 'public.app-category.graphics-design', identity: base.mac.identity, hardenedRuntime: base.mac.hardenedRuntime,
    // electron-builder takes the licences of Electron and Chromium out of a Mac app; on the other systems they lie beside the program.
    extraResources: [...LAMPS_AND_HAP, ...['ndi.node', 'libndi.dylib'].map(f => feed('ndi/macos', f)), { from: 'node_modules/electron/dist/LICENSE', to: 'LICENSE.electron.txt' }, { from: 'node_modules/electron/dist/LICENSES.chromium.html', to: 'LICENSES.chromium.html' }],
    extendInfo: { NSLocalNetworkUsageDescription: 'ArtLux Interactive sends light to the lamps in your network, and finds NDI pictures there.', 
      // Without these two texts macOS closes the app at the moment it asks. It shows them when a project uses such a node for the first time.
      NSCameraUsageDescription: 'A project of yours shows the picture of a camera. Nothing is recorded or sent.', NSMicrophoneUsageDescription: 'A project of yours listens how loud it is. Nothing is recorded or sent.', NSBonjourServices: base.mac.extendInfo.NSBonjourServices } },
  linux: { icon, target: base.linux.target, category: base.linux.category, extraResources: LAMPS_AND_HAP },
  directories: { ...base.directories, output: RELEASE },
};
if (flags.includes('--config-only')) { process.stdout.write(JSON.stringify(config, null, 2)); process.exit(0); }

const run = (cmd, env = {}) => execSync(cmd, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
if (WINDOWS && !DIR && !CI) {
  run('node scripts/fetch-redist.cjs'); run('node scripts/fetch-dxc.cjs');
  if (DLSS) run('node scripts/fetch-dlss.cjs');
  if (!flags.includes('--no-engine')) run('node scripts/build-engine.cjs', DLSS ? { ARTLUX_ENGINE_DLSS: '1', NGX_SDK_DIR: at('build/ngx-sdk') } : { ARTLUX_ENGINE_DLSS: '0' });
  run('node scripts/build-feeds.cjs');
  run('cargo build --release --manifest-path native/hap/Cargo.toml'); fs.copyFileSync(at('native/hap/target/release/artlux_hap.dll'), at('native/hap/hap.node'));
}
if (!flags.includes('--no-build')) run('node node_modules/electron-vite/bin/electron-vite.js build -c electron.vite.interactive.config.ts -l warn', { ARTLUX_IX_OUT: OUT, ARTLUX_DLSS: DLSS ? '1' : '0' });
// npm fetches only the installer of Electron; its licences come with the program.
if (MAC && !fs.existsSync(at('node_modules/electron/dist/LICENSES.chromium.html'))) run('node node_modules/electron/install.js');
fs.mkdirSync(staged, { recursive: true });
fs.writeFileSync(path.join(staged, 'THIRD-PARTY.txt'), notices());
const file = path.join(staged, 'builder.json');
fs.writeFileSync(file, JSON.stringify(config, null, 2));
// electron-builder leaves out a file that is not there, and says it only in a line nobody reads.
run(`node scripts/verify-package-resources.cjs --config "${file}"`);
run(`npx electron-builder --config "${file}" ${DIR ? '--dir ' : ''}--publish never`);

// The package itself, and only one that can be given to others: the rules of Show (package-app.cjs): the official DXC, and DLSS whole or not at all.
if (WINDOWS && !DIR) {
  const dir = path.join(RELEASE, 'win-unpacked/resources/engine'), { DLL_SHA256 } = require('./fetch-dxc.cjs'), bad = Object.entries(DLL_SHA256).filter(([f, h]) => crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex') !== h).map(([f]) => `${f} is not the one of Microsoft's release (npm run fetch:dxc, then the engine again)`);
  const linked = fs.readFileSync(path.join(dir, 'artlux-engine.exe')).includes('NVSDK_NGX');
  if (!DLSS) { if (linked || fs.readdirSync(dir).some(f => /^nvngx/i.test(f))) bad.push('it carries NVIDIA DLSS (build the engine with ARTLUX_ENGINE_DLSS=0)'); }
  else {
    if (!linked) bad.push('its engine was built without DLSS');
    if (!fs.existsSync(path.join(dir, 'NVIDIA-DLSS-LICENSE.txt'))) bad.push('the licence of NVIDIA DLSS is missing');
    for (const [, f, h] of require('./fetch-dlss.cjs').FILES.filter(([, f]) => /\.dll$/i.test(f))) { const p = path.join(dir, path.basename(f)); if (!fs.existsSync(p) || crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') !== h) bad.push(`${path.basename(f)} is missing, or not that of NVIDIA's public SDK`); }
  }
  if (bad.length) { console.error(`[package] interactive: REFUSED: ${bad.join('; ')}`); process.exit(1); }
  // For the Launcher, which finds and checks an installer by such a file, in the form of electron-builder. The app has no updater, and the name is never latest.yml: that one is Show's.
  const name = `ArtLux-Interactive-${version}-x64.exe`, data = fs.readFileSync(path.join(RELEASE, name)), sha512 = crypto.createHash('sha512').update(data).digest('base64');
  fs.writeFileSync(path.join(RELEASE, 'interactive.yml'), `version: ${version}\nfiles:\n  - url: ${name}\n    sha512: ${sha512}\n    size: ${data.length}\npath: ${name}\nsha512: ${sha512}\nreleaseDate: '${new Date().toISOString()}'\n`);
}
console.log(`[package] interactive: done → ${RELEASE}`);
