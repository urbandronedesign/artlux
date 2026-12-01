#!/usr/bin/env node
// P1 — NORMAL + OCCLUSION MAPS, EMISSIVE STRENGTH, TEXTURE TRANSFORM (engine view3d.rs material(), env_light's g_occ;
// plans/engine-p-pbr-hdri.md). A 2 × 2 m tile on a grey slab, one wash 5 m up straight down, the camera from the side.
//   bump / flat: the tile's NORMAL MAP is eight stripe pairs, tilted 37° along X then flat — under the light the floor must
//     ripple along X (its high-pass energy) where the same tile without the map is smooth;
//   bump-x2: the same map through KHR_texture_transform scale [2, 1] (on the normal slot: the raw-JSON path) — twice the
//     stripes (the line's amplitude moves from 4 to 8 cycles a metre);
//   occ-env / occ-lit: an OCCLUSION map black on the tile's −X half — lit by the environment alone (no head, room fill 1)
//     that half is dark; lit by the head alone (room fill 0) both halves match (the map is the indirect light's only);
//   emis1 / emis5: an emissive tile (factor 0.2) with KHR_materials_emissive_strength 1, then 5 — brighter.
//
//   node scripts/test-engine-pbr.cjs --packaged <ArtLux.exe> [--keep]
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const pk = process.argv.indexOf('--packaged');
const EXE = pk > 0 ? path.resolve(process.argv[pk + 1]) : null;
if (!EXE) { console.error('usage: node scripts/test-engine-leaves.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9411';
const WORK = path.join(os.tmpdir(), 'artlux-engine-pbr');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A box `sx × sy × sz` m centred on its origin, as an embedded glTF of one rough, non-metal colour. */
function boxGltf(file, [sx, sy, sz], color) {
  const pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const s = [sx, sy, sz];
  for (const [n, u, w] of faces) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push((0.5 * n[k] + 0.5 * a * u[k] + 0.5 * b * w[k]) * s[k]); nrm.push(...n); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: s.map((x) => -x / 2), max: s.map((x) => x / 2) },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' }],
  }));
}

/** The engine window, captured from the screen (CLIENT area, physical pixels). */
function capture(out) {
  const ps = path.join(WORK, 'capture.ps1');
  fs.writeFileSync(ps, `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref P p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public struct R { public int L, T, Rt, B; } public struct P { public int X, Y; } }
"@
[W]::SetProcessDPIAware() | Out-Null
$h = [W]::FindWindow([NullString]::Value, "ArtLux $([char]0x2014) 3D view (engine)")
if ($h -eq [IntPtr]::Zero) { Write-Output "NOWINDOW"; exit 0 }
[W]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 300
$r = New-Object W+R; [W]::GetClientRect($h, [ref]$r) | Out-Null
$p = New-Object W+P; [W]::ClientToScreen($h, [ref]$p) | Out-Null
$bmp = New-Object System.Drawing.Bitmap $r.Rt, $r.B
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($p.X, $p.Y, 0, 0, $bmp.Size)
$bmp.Save("${out.split(String.fromCharCode(92)).join('/')}", [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "OK $($r.Rt) $($r.B)"
`);
  return execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}"`).toString().trim();
}

/** view3d.rs Cam: a world point → client pixels. */
function toClient(eye, target, fov, p, w, h) {
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = norm(sub(target, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), v = sub(p, eye);
  const z = dot(v, f), t = Math.tan((fov * Math.PI / 180) / 2);
  return [((dot(v, r) / z / t / (w / h)) + 1) / 2 * w, (1 - dot(v, u) / z / t) / 2 * h];
}

const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };
const read = (f) => PNG.sync.read(fs.readFileSync(f));
/** The mean colour (0–255 per channel) of a patch of `r` px about a world point. */
function patch(img, eye, target, fov, p, r = 12) {
  const [cx, cy] = toClient(eye, target, fov, p, img.width, img.height).map(Math.round);
  const s = [0, 0, 0]; let n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
    const k = (y * img.width + x) * 4;
    for (let c = 0; c < 3; c++) s[c] += img.data[k + c];
    n++;
  }
  return s.map((v) => v / Math.max(n, 1));
}
const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** SPECKS over a floor rectangle (world corners): pixels more than 8 brighter than their 5 × 5 mean — the isolated
 *  bright samples a denoiser leaves when a light is found by chance. */
function specks(img, eye, target, fov, lo, hi) {
  const a = toClient(eye, target, fov, lo, img.width, img.height), b = toClient(eye, target, fov, hi, img.width, img.height);
  const x0 = Math.max(3, Math.round(Math.min(a[0], b[0]))), x1 = Math.min(img.width - 3, Math.round(Math.max(a[0], b[0])));
  const y0 = Math.max(3, Math.round(Math.min(a[1], b[1]))), y1 = Math.min(img.height - 3, Math.round(Math.max(a[1], b[1])));
  const L = (x, y) => { const k = (y * img.width + x) * 4; return 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; };
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += L(x + dx, y + dy);
    if (L(x, y) - m / 25 > 8) n++;
  }
  return n;
}
/** Mean |Δ| per channel over the whole picture (0–255). */
function diff(a, b) { let s = 0; const n = Math.min(a.data.length, b.data.length); for (let k = 0; k < n; k++) if ((k & 3) !== 3) s += Math.abs(a.data[k] - b.data[k]); return s / (n * 0.75); }





/** A 2 × 2 m tile in the XZ plane at y = 0.11 (both faces), UVs 0…1 along +X / +Z, its material `mat` (images given). */
function tileGltf(file, mat, images) {
  const pos = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], nrm = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], uv = [0, 0, 1, 0, 1, 1, 0, 1], idx = [0, 2, 1, 0, 3, 2];
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ub = Buffer.from(new Float32Array(uv).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ub, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, extensionsUsed: ['KHR_texture_transform', 'KHR_materials_emissive_strength'],
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'tile' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ doubleSided: true, ...mat }],
    ...(images.length ? { textures: images.map((_, i) => ({ source: i })), images: images.map((im) => ({ uri: 'data:image/png;base64,' + im.toString('base64') })) } : {}),
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length },
      { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ub.length }, { buffer: 0, byteOffset: pb.length + nb.length + ub.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-1, 0, -1], max: [1, 0, 1] },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' }],
  }));
}
function pngOf(n, px) { const p = new PNG({ width: n, height: n }); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = px(x / n, y / n), k = (y * n + x) * 4; p.data[k] = c[0]; p.data[k + 1] = c[1]; p.data[k + 2] = c[2]; p.data[k + 3] = 255; } return PNG.sync.write(p); }
// Eight stripe pairs along U: the normal tilted 37° in tangent X, then flat — under the overhead light the tilted
// stripes are darker (N·L 0.8), a square wave of 4 cycles a metre over the 2 m tile.
const BUMP = () => pngOf(256, (u) => { const nx = Math.sin(u * 8 * 2 * Math.PI) > 0 ? 0.6 : 0, nz = Math.sqrt(1 - nx * nx); return [Math.round((nx * 0.5 + 0.5) * 255), 128, Math.round((nz * 0.5 + 0.5) * 255)]; });
const OCC = () => pngOf(64, (u) => (u < 0.5 ? [0, 0, 0] : [255, 255, 255]));
const PBR = { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0, roughnessFactor: 0.6 };
const VARIANTS = {
  bump: { mat: { pbrMetallicRoughness: PBR, normalTexture: { index: 0 } }, images: [BUMP], dimmer: 0.1, env: 0.08 },
  flat: { mat: { pbrMetallicRoughness: PBR }, images: [], dimmer: 0.1, env: 0.08 },
  'bump-x2': { mat: { pbrMetallicRoughness: PBR, normalTexture: { index: 0, extensions: { KHR_texture_transform: { scale: [2, 1] } } } }, images: [BUMP], dimmer: 0.1, env: 0.08 },
  'occ-env': { mat: { pbrMetallicRoughness: PBR, occlusionTexture: { index: 0 } }, images: [OCC], dimmer: 0, env: 1 },
  'occ-lit': { mat: { pbrMetallicRoughness: PBR, occlusionTexture: { index: 0 } }, images: [OCC], dimmer: 0.1, env: 0 },
  emis1: { mat: { pbrMetallicRoughness: { ...PBR, baseColorFactor: [0, 0, 0, 1] }, emissiveFactor: [0.2, 0.2, 0.2] }, images: [], dimmer: 0, env: 0 },
  emis5: { mat: { pbrMetallicRoughness: { ...PBR, baseColorFactor: [0, 0, 0, 1] }, emissiveFactor: [0.2, 0.2, 0.2], extensions: { KHR_materials_emissive_strength: { emissiveStrength: 5 } } }, images: [], dimmer: 0, env: 0 },
};

function buildProject(tag) {
  const v = VARIANTS[tag];
  const slab = path.join(WORK, 'slab.gltf'), tile = path.join(WORK, `tile-${tag}.gltf`);
  boxGltf(slab, [6, 0.1, 6], [0.3, 0.3, 0.3]);
  tileGltf(tile, v.mat, v.images.map((f) => f()));
  const file = path.join(WORK, `pbr-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: v.dimmer, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 0, y: 5, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        { id: 'slab', name: 'Slab', kind: 'mesh', path: slab, position: { x: 0, y: 0.05, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
        { id: 'tile', name: 'Tile', kind: 'mesh', path: tile, position: { x: 0, y: 0.11, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0,
      render: { envIntensity: v.env } },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

const FOV = 50;
const A = { eye: [0, 2.2, 2.6], target: [0, 0.11, 0] };
// The tile's centre line along X (z = 0.3: clear of the wash's hot spot straight under it), every centimetre.
const LINE = Array.from({ length: 161 }, (_, i) => [-0.8 + i * 0.01, 0.11, 0.3]);
const HALF = { neg: [[-0.6, 0.11, 0.3], [-0.4, 0.11, -0.3], [-0.5, 0.11, 0.0]], pos: [[0.6, 0.11, 0.3], [0.4, 0.11, -0.3], [0.5, 0.11, 0.0]] };

async function run(tag) {
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const project = buildProject(tag);
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' });
  const child = spawn(EXE, [`--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
  let browser = null, out = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button'))) break; await sleep(1000); }
    await sleep(4000);
    await page.evaluate(() => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === '3D')?.click(); });
    await sleep(5000);
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, `${tag}: the editor in Rendered`);
    await sleep(1500);
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, `${tag}: opened the engine window`);
    await sleep(4000);
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), A.eye, A.target, FOV);
    await cam();
    for (let i = 0; i < 30 && !/3D view loaded .*tile-/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(1000); await cam();
    await sleep(5000);
    const f = path.join(WORK, `pbr-${tag}.png`);
    let img = null;
    for (let i = 0; i < 10; i++) {
      const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture: ${c}`);
      const now = read(f);
      if (img && diff(img, now) < 1.0) { img = now; break; }
      img = now;
      await sleep(2000);
    }
    const lum = (p, r = 1) => lumOf(patch(img, A.eye, A.target, FOV, p, r));
    const L = LINE.map((p) => lum(p));
    // High-pass along the line: each sample against the mean of its neighbours a quarter-stripe (6 cm) off — a smooth
    // gradient cancels, a stripe does not. Sign changes of that signal count the stripes' edges.
    const hp = L.map((x, i) => (i < 6 || i >= L.length - 6) ? null : x - (L[i - 6] + L[i + 6]) / 2).filter((x) => x !== null);
    const energy = hp.reduce((s, x) => s + Math.abs(x), 0) / hp.length;
    const m = (a) => a.reduce((s, x) => s + x, 0) / a.length;
    // The stripes' frequency: the line's amplitude at 4 cycles a metre (the map's eight stripe pairs over 2 m) and at 8
    // (the transform's sixteen). A square wave has no even harmonic, so the plain map shows little at 8.
    const mu = m(L);
    const amp = (k) => { let re = 0, im = 0; LINE.forEach((p, i) => { const a = 2 * Math.PI * k * p[0]; re += (L[i] - mu) * Math.cos(a); im += (L[i] - mu) * Math.sin(a); }); return Math.hypot(re, im) / L.length; };
    const f4 = amp(4), f8 = amp(8);
    out = { energy, f4, f8, neg: m(HALF.neg.map((p) => lum(p, 6))), pos: m(HALF.pos.map((p) => lum(p, 6))), mean: m(L) };
    console.log(`   ${tag}: ripple ${energy.toFixed(2)} (4/m ${f4.toFixed(2)}, 8/m ${f8.toFixed(2)}), −X half ${out.neg.toFixed(1)}, +X half ${out.pos.toFixed(1)}, line mean ${out.mean.toFixed(1)}`);
  } catch (e) {
    note(false, `${tag}: the run`, e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(1500);
  return out;
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const r = {};
  for (const tag of Object.keys(VARIANTS)) r[tag] = await run(tag);
  if (Object.values(r).every(Boolean)) {
    note(r.bump.energy > r.flat.energy * 3 && r.bump.energy > 2, 'the NORMAL MAP ripples the lit tile', `${r.bump.energy.toFixed(2)} against ${r.flat.energy.toFixed(2)} without the map`);
    note(r.bump.f4 > r.bump.f8 * 2 && r['bump-x2'].f8 > r['bump-x2'].f4 * 2, '… and its KHR_texture_transform (scale 2) doubles the stripes',
      `at 4 / 8 cycles a metre: the map ${r.bump.f4.toFixed(2)} / ${r.bump.f8.toFixed(2)}, through the transform ${r['bump-x2'].f4.toFixed(2)} / ${r['bump-x2'].f8.toFixed(2)}`);
    note(r['occ-env'].neg < r['occ-env'].pos * 0.5, 'the OCCLUSION map darkens the environment’s light', `−X half ${r['occ-env'].neg.toFixed(1)} against ${r['occ-env'].pos.toFixed(1)}`);
    note(Math.abs(r['occ-lit'].neg / r['occ-lit'].pos - 1) < 0.1, '… and not the head’s (direct light keeps its own shadows)', `−X half ${r['occ-lit'].neg.toFixed(1)} against ${r['occ-lit'].pos.toFixed(1)}`);
    note(r.emis5.mean > r.emis1.mean + 30, 'KHR_materials_emissive_strength brightens the emission', `${r.emis5.mean.toFixed(1)} at strength 5 against ${r.emis1.mean.toFixed(1)} at 1`);
  } else note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine pbr: ${failures.length} FAILED` : 'engine pbr: all passed');
  process.exit(failures.length ? 1 : 0);
})();
