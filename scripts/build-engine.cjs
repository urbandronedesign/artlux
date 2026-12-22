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
// R3-2 (plans/engine-r-pathtracing-dlss.md): DLSS is the cargo feature `dlss` — it links NVIDIA's NGX library from the
// NGX SDK (NGX_SDK_DIR: the folder holding include/ and lib/Windows_x86_64/, e.g. Streamline's external/ngx-sdk) and
// ships nvngx_dlss.dll beside the engine (ARTLUX_DLSS_DLL_DIR, else found next to the SDK). No SDK → no DLSS, the 3D
// view keeps SMAA. Forced off with ARTLUX_ENGINE_DLSS=0.
// Without NGX_SDK_DIR: build/ngx-sdk when `npm run fetch:dlss` staged it (NVIDIA's public DLSS SDK, pinned — what CI's rc
// builds use, owner 2026-12-21).
const ngxRoot = (d) => d && fs.existsSync(path.join(d, 'lib', 'Windows_x86_64', 'nvsdk_ngx_d.lib')) ? d : null;
const ngx = ngxRoot(process.env.NGX_SDK_DIR) ?? ngxRoot(path.join(ROOT, 'build', 'ngx-sdk'));
const dlss = process.platform === 'win32' && process.env.ARTLUX_ENGINE_DLSS !== '0' && !!ngx;
const features = [...(ndi ? ['ndi'] : []), ...(dlss ? ['dlss'] : [])];
const args = ['build', '--release', '--manifest-path', path.join(ROOT, 'engine', 'Cargo.toml'), '-p', 'artlux-engine', ...(features.length ? ['--features', features.join(',')] : [])];
console.log(`[build-engine] NDI ${ndi ? 'ON' : 'off'}${ndi ? '' : sdk === false && !forced ? ' (no NDI_SDK_DIR — the engine will leave NDI shows to the app)' : ''}`);
console.log(`[build-engine] DLSS ${dlss ? `ON (NGX SDK ${ngx})` : 'off'}${dlss ? '' : ' (no NGX_SDK_DIR, no build/ngx-sdk — the 3D view keeps SMAA)'}`);
// build.rs links the NGX library from NGX_SDK_DIR — the root resolved above (the fetched build/ngx-sdk when unset).
const r = spawnSync('cargo', args, { stdio: 'inherit', cwd: ROOT, shell: process.platform === 'win32', env: { ...process.env, ...(dlss ? { NGX_SDK_DIR: ngx } : {}) } });
if (r.status !== 0) process.exit(r.status ?? 1);

// R1-1 (plans/engine-r-pathtracing-dlss.md): DXC beside the engine — its DX12 shaders compiled by DXC, what hardware ray
// queries need (FXC offers none). From the newest Windows SDK on this machine (a CI runner's Visual Studio has one);
// none found → the engine compiles with FXC and draws without rays, as before. ARTLUX_ENGINE_DXC_DIR overrides.
if (process.platform === 'win32') {
  const out = path.join(ROOT, 'engine', 'target', 'release');
  // Microsoft's REDISTRIBUTABLE release first (`npm run fetch:dxc` → build/dxc, pinned + hash-checked — what CI and every
  // stable package use; package-app refuses a stable package without it). The SDK copy is a dev-machine fallback only.
  let dir = process.env.ARTLUX_ENGINE_DXC_DIR || null;
  const official = require('./fetch-dxc.cjs');
  if (!dir && official.isPinned(official.DST)) dir = official.DST;
  if (!dir) {
    console.warn(`[build-engine] build/dxc has no official DXC ${official.VERSION} (npm run fetch:dxc) — falling back to the Windows SDK's copy; a STABLE package refuses it`);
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
// VP-K K4-2: ONNX Runtime (DirectML) + MODNet beside the engine — the in-engine AI assist (assist.rs loads them at run
// time; without them the engine keys without its own AI and the app's segmenter is used). From build/onnxruntime
// (`npm run fetch:onnxruntime`, pinned + hash-checked).
if (process.platform === 'win32') {
  const out = path.join(ROOT, 'engine', 'target', 'release');
  const ort = require('./fetch-onnxruntime.cjs');
  if (ort.ready()) {
    for (const f of ['onnxruntime.dll', 'DirectML.dll']) fs.copyFileSync(path.join(ort.DST, f), path.join(out, f));
    fs.mkdirSync(path.join(out, 'models'), { recursive: true });
    fs.copyFileSync(path.join(ort.DST, 'models', 'modnet.onnx'), path.join(out, 'models', 'modnet.onnx'));
    console.log(`[build-engine] ONNX Runtime ${ort.ORT_VERSION} (DirectML ${ort.DML_VERSION}) + MODNet from ${ort.DST} — the in-engine AI assist`);
  } else {
    console.log('[build-engine] no ONNX Runtime staged (npm run fetch:onnxruntime) — the engine keys without its own AI (the app’s segmenter is the fallback)');
  }
}
// The DLSS runtime beside the engine: NGX loads nvngx_dlss.dll from the exe's folder (the driver supplies the rest).
if (dlss) {
  const out = path.join(ROOT, 'engine', 'target', 'release');
  const cands = [process.env.ARTLUX_DLSS_DLL_DIR, path.join(ngx, '..', '..', 'bin', 'x64'), path.join(ngx, 'lib', 'Windows_x86_64', 'rel')].filter(Boolean);
  const dir = cands.find((d) => fs.existsSync(path.join(d, 'nvngx_dlss.dll')));
  if (dir) { fs.copyFileSync(path.join(dir, 'nvngx_dlss.dll'), path.join(out, 'nvngx_dlss.dll')); console.log(`[build-engine] nvngx_dlss.dll from ${dir}`); }
  else console.log('[build-engine] DLSS built but no nvngx_dlss.dll found (ARTLUX_DLSS_DLL_DIR) — the engine will log DLSS unavailable and keep SMAA');
  // R4-1: Ray Reconstruction's model — beside it, from the same folder (without it: DLSS without the denoiser, logged).
  if (dir && fs.existsSync(path.join(dir, 'nvngx_dlssd.dll'))) { fs.copyFileSync(path.join(dir, 'nvngx_dlssd.dll'), path.join(out, 'nvngx_dlssd.dll')); console.log(`[build-engine] nvngx_dlssd.dll from ${dir}`); }
  else if (dir) console.log('[build-engine] no nvngx_dlssd.dll beside nvngx_dlss.dll — DLSS without Ray Reconstruction');
  // NVIDIA's licence travels with its DLLs (the RTX SDKs licence §2c) — NVIDIA-DLSS-LICENSE.txt in resources/engine/.
  const lic = [path.join(ngx, 'license.txt'), dir && path.join(dir, 'nvngx_dlss.license.txt')].filter(Boolean).find((f) => fs.existsSync(f));
  if (lic) { fs.copyFileSync(lic, path.join(out, 'NVIDIA-DLSS-LICENSE.txt')); console.log(`[build-engine] NVIDIA-DLSS-LICENSE.txt from ${lic}`); }
  else console.log('[build-engine] no NVIDIA licence text found beside the NGX SDK — a package carrying DLSS will be refused');
}
process.exit(0);
