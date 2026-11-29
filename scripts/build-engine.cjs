#!/usr/bin/env node
// npm run build:engine — the native engine (engine/), release.
//
// NDI (item 2b) is a cargo FEATURE because it links the NDI 6 SDK at build time: it is turned on here when
// the SDK is installed (NDI_SDK_DIR, which the SDK's installer sets) and left off otherwise — a CI runner or
// a machine without the SDK builds an engine with no NDI, which then refuses an NDI show so the app keeps it.
// Forced either way with ARTLUX_ENGINE_NDI=1 / 0.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const forced = process.env.ARTLUX_ENGINE_NDI;
const sdk = process.env.NDI_SDK_DIR && fs.existsSync(process.env.NDI_SDK_DIR);
const ndi = forced === '1' || (forced !== '0' && sdk);
const args = ['build', '--release', '--manifest-path', path.join(ROOT, 'engine', 'Cargo.toml'), '-p', 'artlux-engine', ...(ndi ? ['--features', 'ndi'] : [])];
console.log(`[build-engine] NDI ${ndi ? 'ON' : 'off'}${ndi ? '' : sdk === false && !forced ? ' (no NDI_SDK_DIR — the engine will leave NDI shows to the app)' : ''}`);
const r = spawnSync('cargo', args, { stdio: 'inherit', cwd: ROOT, shell: process.platform === 'win32' });
if (r.status !== 0) process.exit(r.status ?? 1);

// R1-1 (plans/engine-r-pathtracing-dlss.md): DXC beside the engine — its DX12 shaders compiled by DXC, what hardware ray
// queries need (FXC offers none). From the newest Windows SDK on this machine (a CI runner's Visual Studio has one);
// none found → the engine compiles with FXC and draws without rays, as before. ARTLUX_ENGINE_DXC_DIR overrides.
if (process.platform === 'win32') {
  const out = path.join(ROOT, 'engine', 'target', 'release');
  let dir = process.env.ARTLUX_ENGINE_DXC_DIR || null;
  if (!dir) {
    const kits = 'C:/Program Files (x86)/Windows Kits/10/bin';
    const vers = fs.existsSync(kits) ? fs.readdirSync(kits).filter((v) => /^10\./.test(v) && fs.existsSync(path.join(kits, v, 'x64', 'dxcompiler.dll'))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : [];
    if (vers.length) dir = path.join(kits, vers[vers.length - 1], 'x64');
  }
  if (dir) {
    for (const f of ['dxcompiler.dll', 'dxil.dll']) if (fs.existsSync(path.join(dir, f))) fs.copyFileSync(path.join(dir, f), path.join(out, f));
    console.log(`[build-engine] DXC from ${dir} — the engine traces rays where the GPU can`);
  } else {
    console.log('[build-engine] no DXC found (Windows SDK) — the engine compiles with FXC and draws without rays');
  }
}
process.exit(0);
