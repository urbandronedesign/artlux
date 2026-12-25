#!/usr/bin/env node
/*
 * ArtLux Interactive, the third app of the suite: `node scripts/package-app.cjs interactive --dir`.
 * A file of its own, because it shares nothing with the config of Show but the signing rules: another build
 * (electron.vite.interactive.config.ts → dist/interactive), no plugin, no audio, no example, no installer yet.
 * What it takes from outside of its bundle: the native engine with DXC, and the licences.
 *
 * ARTLUX_IX_OUT, ARTLUX_IX_RELEASE: other folders, so that a trial never touches the build and the package in use.
 * --no-build: package what stands there.
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');

const ROOT = path.join(__dirname, '..'), at = (...p) => path.join(ROOT, ...p), flags = process.argv.slice(3);
const pkg = require(at('package.json')), base = JSON.parse(JSON.stringify(pkg.build));
const OUT = process.env.ARTLUX_IX_OUT ?? 'dist/interactive', RELEASE = path.resolve(ROOT, process.env.ARTLUX_IX_RELEASE ?? 'release/interactive');
if (!flags.includes('--dir') && !flags.includes('--config-only')) { console.error('[package] interactive: only --dir for now (no installer yet)'); process.exit(2); }

// Everything that is inside the bundle and is not ours. A new dependency that is missing here stops the package (below).
const NOTICES = { react: 'react', 'react-dom': 'react-dom', scheduler: 'scheduler', three: 'three', '@fontsource/ibm-plex-sans': '@fontsource/ibm-plex-sans', '@fontsource/ibm-plex-mono': '@fontsource/ibm-plex-mono' };
const licence = dir => { const f = fs.readdirSync(dir).find(n => /^licen[cs]e/i.test(n)); if (!f) throw new Error(`no licence in ${dir}`); return fs.readFileSync(path.join(dir, f), 'utf8').trim(); };
function notices() {
  const used = new Set();
  const look = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') look(f); } else if (/\.(tsx?|css|js)$/.test(e.name)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?['"]((?:@[\w-]+\/)?[\w-]+)[^'"]*['"]/g)) used.add(m[1]); } };
  look(at('src/interactive')); for (const p of fs.readdirSync(at('packages')).filter(n => n.startsWith('ix-'))) look(at('packages', p, 'src'));
  const own = new Set([...require('node:module').builtinModules, 'node', 'electron']), missing = [...used].filter(n => !own.has(n) && !n.startsWith('@artlux/') && !Object.hasOwn(NOTICES, n) && fs.existsSync(at('node_modules', n)));
  if (missing.length) throw new Error(`no notice for ${missing.join(', ')}: add it to NOTICES in scripts/package-interactive.cjs`);
  const parts = Object.entries(NOTICES).map(([name, dir]) => [`${name} ${require(at('node_modules', dir, 'package.json')).version}`, licence(at('node_modules', dir))]);
  parts.push(['Puck-table-POC (recognising the pucks)', fs.readFileSync(at('packages/ix-table/LICENSE-puck-table-poc.txt'), 'utf8').trim()]);
  return `ArtLux Interactive contains the following works of others.\n\n${parts.map(([n, t]) => `${'='.repeat(80)}\n${n}\n${'='.repeat(80)}\n\n${t}\n`).join('\n')}`;
}

const staged = path.join(RELEASE, 'staged'), engine = f => ({ from: `engine/target/release/${f}`, to: `engine/${f}` }), dxc = f => ({ from: `build/dxc/${f}`, to: `engine/${f}` });
const config = {
  appId: 'com.urbandronedesign.artlux.interactive',
  // Also the name of its folder in %APPDATA%, as in development (src/interactive/main/identity.ts).
  productName: 'ArtLux Interactive',
  artifactName: 'ArtLux-Interactive-${version}-${arch}.${ext}',
  electronFuses: base.electronFuses,
  // No feed yet: it must never be offered the installer of Show.
  publish: null,
  extraMetadata: { name: 'artlux-interactive', productName: 'ArtLux Interactive', description: 'ArtLux Interactive', main: 'dist/interactive/main/index.js' },
  // All code is in the bundle; without this, electron-builder adds the dependencies of Show.
  files: ['package.json', '!node_modules/**', { from: OUT, to: 'dist/interactive', filter: ['**/*'] }],
  npmRebuild: false,
  extraResources: [{ from: path.join(staged, 'THIRD-PARTY.txt'), to: 'THIRD-PARTY.txt' }],
  win: { icon: 'src/interactive/main/icon.ico', target: ['nsis'], extraResources: ['artlux-engine.exe', 'dxcompiler.dll', 'dxil.dll'].map(engine).concat(['LICENSE-MS.txt', 'LICENSE-LLVM.txt', 'LICENSE-MIT.txt'].map(dxc)) },
  directories: { ...base.directories, output: RELEASE },
};
if (flags.includes('--config-only')) { process.stdout.write(JSON.stringify(config, null, 2)); process.exit(0); }

const run = (cmd, env = {}) => execSync(cmd, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
if (!flags.includes('--no-build')) run('node node_modules/electron-vite/bin/electron-vite.js build -c electron.vite.interactive.config.ts -l warn', { ARTLUX_IX_OUT: OUT });
// electron-builder leaves out a file that is not there, and says it only in a line nobody reads.
if (process.platform === 'win32') for (const { from } of config.win.extraResources) if (!fs.existsSync(at(from))) { console.error(`[package] interactive: ${from} is not there (npm run fetch:dxc, npm run build:engine)`); process.exit(1); }
fs.mkdirSync(staged, { recursive: true });
fs.writeFileSync(path.join(staged, 'THIRD-PARTY.txt'), notices());
const file = path.join(staged, 'builder.json');
fs.writeFileSync(file, JSON.stringify(config, null, 2));
run(`npx electron-builder --config "${file}" --dir --publish never`);
console.log(`[package] interactive: done → ${RELEASE}`);
