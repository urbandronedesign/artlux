#!/usr/bin/env node
// P3 — AN HDRI AS THE ENVIRONMENT (plans/engine-p-pbr-hdri.md; scene3D.environmentMap → the app prefilters it with
// three's PMREMGenerator (services/envAtlas.ts), main caches the atlas, the engine lights with it). A white box on
// Rendered's stage floor, no head lit — the environment alone — seen from a corner (its +X face, +Z face and top):
//   room / studio / studio-exr: the built-in studio room against a studio HDRI (.hdr; the same panorama as .exr) — the
//     HDRI lights the box far more, and the .exr matches the .hdr;
//   sun-x / sun-z: a sky with a hard sun (48° up). The panorama's brightest pixel gives the sun's direction in three's
//     equirect convention; turned by θ (three's environmentRotation, the engine's lights.ev) the sun is at azimuth
//     φ − θ. θ = φ puts it at +X (the +X face lit, the +Z face in the sky's shade), θ = φ − 90° at +Z (the reverse);
//     the top is lit in both (the sun is up: the panorama's y is not flipped);
//   boombox / boombox-room: BoomBox.glb from three's examples (base, metal-rough, normal, occlusion and emissive maps,
//     its textures WebP — EXT_texture_webp) in the studio HDRI and in the room: it loads, and the HDRI lights it.
//
//   node scripts/test-engine-hdri.cjs --packaged <ArtLux.exe> --assets <dir with the HDRIs and BoomBox.glb> [--only a,b]
//   (Poly Haven, CC0: studio_small_09_2k.hdr / .exr, kloofendal_48d_partly_cloudy_puresky_2k.hdr; three.js
//   examples/models/gltf/BoomBox.glb)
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
if (!EXE) { console.error('usage: node scripts/test-engine-hdri.cjs --packaged <ArtLux.exe> --assets <dir>'); process.exit(2); }
const CDP_PORT = '9412';
const WORK = path.join(os.tmpdir(), 'artlux-engine-hdri');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A box `sx × sy × sz` m centred on its origin, as an embedded glTF of one rough, non-metal colour. */
function boxGltf(file, [sx, sy, sz], color, [metal, rough] = [0, 1]) {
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
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: metal, roughnessFactor: rough } }],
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

const ai = process.argv.indexOf('--assets');
const ASSETS = ai > 0 ? path.resolve(process.argv[ai + 1]) : null;
if (!ASSETS) { console.error('--assets <dir> is required (see the header)'); process.exit(2); }
const A_STUDIO = path.join(ASSETS, 'studio_small_09_2k.hdr'), A_STUDIO_EXR = path.join(ASSETS, 'studio_small_09_2k.exr');
const A_SKY = path.join(ASSETS, 'kloofendal_48d_partly_cloudy_puresky_2k.hdr'), A_BOOM = path.join(ASSETS, 'BoomBox.glb');
for (const f of [A_STUDIO, A_STUDIO_EXR, A_SKY, A_BOOM]) if (!fs.existsSync(f)) { console.error(`missing ${f}`); process.exit(2); }

/** The sun: the panorama's brightest pixel, as a direction in three's equirect convention (u = atan2(z, x) / 2π + ½,
 *  v = asin(y) / π + ½, the file's first row the top). Azimuth φ (degrees, atan2(z, x)) and elevation. */
async function sunOf(file) {
  const THREE = await import('three');
  const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
  const b = fs.readFileSync(file);
  const l = new HDRLoader(); l.setDataType(THREE.FloatType);
  const r = l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  let best = -1, bi = 0;
  for (let i = 0; i < r.width * r.height; i++) { const L = 0.2126 * r.data[i * 4] + 0.7152 * r.data[i * 4 + 1] + 0.0722 * r.data[i * 4 + 2]; if (L > best) { best = L; bi = i; } }
  const row = Math.floor(bi / r.width), col = bi % r.width;
  return { az: ((col + 0.5) / r.width - 0.5) * 360, el: (0.5 - (row + 0.5) / r.height) * 180 };
}

const CORNER = { eye: [3, 2.5, 3], target: [0, 0.5, 0] };
const BOOM_CAM = { eye: [0, 1.2, 3.2], target: [0, 1, 0] };
let VARIANTS = null;
function variants(sun) {
  return {
    room: { env: null },
    studio: { env: { path: A_STUDIO, intensity: 1 } },
    'studio-exr': { env: { path: A_STUDIO_EXR, intensity: 1 } },
    'sun-x': { env: { path: A_SKY, intensity: 0.25, rotation: sun.az } },
    'sun-z': { env: { path: A_SKY, intensity: 0.25, rotation: sun.az - 90 } },
    boombox: { env: { path: A_STUDIO, intensity: 1 }, boom: true },
    'boombox-room': { env: null, boom: true },
  };
}

function buildProject(tag) {
  const v = VARIANTS[tag];
  const box = path.join(WORK, 'box.gltf');
  boxGltf(box, [1, 1, 1], [0.8, 0.8, 0.8]);
  const models = v.boom
    ? [{ id: 'boom', name: 'BoomBox', kind: 'mesh', path: A_BOOM, position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 100, visible: true }]
    : [{ id: 'box', name: 'Box', kind: 'mesh', path: box, position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }];
  const file = path.join(WORK, `hdri-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: [], controllers: [],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models, lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0,
      ...(v.env ? { environmentMap: v.env } : {}) },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

const FOV = 50;
async function run(tag) {
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const v = VARIANTS[tag];
  const project = buildProject(tag);
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' });
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
  let browser = null, out = null;
  const C = v.boom ? BOOM_CAM : CORNER;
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
    // The editor's own Rendered view (three — the same panorama through three's PMREM), kept for the eye: its camera
    // is the editor's, not the engine's, so it is not measured.
    if (v.boom) { await sleep(6000); await page.screenshot({ path: path.join(WORK, `editor-${tag}.png`) }); }
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, `${tag}: opened the engine window`);
    await sleep(4000);
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), C.eye, C.target, FOV);
    await cam();
    const model = v.boom ? /3D view loaded .*BoomBox/ : /3D view loaded .*box\.gltf/;
    for (let i = 0; i < 60 && !model.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    // The HDRI's atlas: made by the app the first time (three's prefilter), then read by the engine.
    let envLine = null;
    if (v.env) {
      for (let i = 0; i < 120 && !envLine; i++) { envLine = /3D view: the environment is (.*)/.exec(fs.readFileSync(logf, 'utf8'))?.[1] ?? null; if (!envLine) await sleep(500); }
      note(!!envLine, `${tag}: the engine took the HDRI atlas`, envLine ?? 'no "the environment is" line in the log');
    }
    const text = fs.readFileSync(logf, 'utf8');
    if (/HDRI atlas did not load/.test(text)) note(false, `${tag}: the atlas loaded`, /HDRI atlas did not load.*/.exec(text)[0]);
    await sleep(1000); await cam();
    await sleep(5000);
    const f = path.join(WORK, `hdri-${tag}.png`);
    let img = null;
    for (let i = 0; i < 10; i++) {
      const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture: ${c}`);
      const now = read(f);
      if (img && diff(img, now) < 1.0) { img = now; break; }
      img = now;
      await sleep(2000);
    }
    const lum = (p, r = 10) => lumOf(patch(img, C.eye, C.target, FOV, p, r));
    if (v.boom) {
      // The middle of the frame (the model): its mean and its detail (std) — a textured, lit model is neither flat nor dark.
      const x0 = Math.round(img.width / 3), x1 = Math.round(img.width * 2 / 3), y0 = Math.round(img.height / 4), y1 = Math.round(img.height * 3 / 4);
      const L = [];
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const k = (y * img.width + x) * 4; L.push(0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]); }
      const mean = L.reduce((s, x) => s + x, 0) / L.length;
      const std = Math.sqrt(L.reduce((s, x) => s + (x - mean) ** 2, 0) / L.length);
      out = { mean, std, loaded: /3D view loaded .*BoomBox/.test(text), failed: /3D view: .*BoomBox.*/.exec(text)?.[0] ?? null };
      console.log(`   ${tag}: model mean ${mean.toFixed(1)}, detail (std) ${std.toFixed(1)}${out.loaded ? '' : ' — NOT LOADED'}`);
    } else {
      out = { px: lum([0.5, 0.5, 0.15]), pz: lum([0.15, 0.5, 0.5]), top: lum([0.1, 1.0, 0.1]) };
      console.log(`   ${tag}: +X face ${out.px.toFixed(1)}, +Z face ${out.pz.toFixed(1)}, top ${out.top.toFixed(1)}`);
    }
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
  const sun = await sunOf(A_SKY);
  console.log(`   the sky's sun: azimuth ${sun.az.toFixed(1)}°, elevation ${sun.el.toFixed(1)}° (three's equirect convention)`);
  VARIANTS = variants(sun);
  const oi = process.argv.indexOf('--only');
  const only = oi > 0 ? process.argv[oi + 1].split(',') : null;
  const r = {};
  for (const tag of Object.keys(VARIANTS)) if (!only || only.includes(tag)) r[tag] = await run(tag);
  const have = (...t) => t.every((k) => r[k]);
  const m3 = (o) => (o.px + o.pz + o.top) / 3;
  if (have('room', 'studio', 'studio-exr')) {
    note(m3(r.studio) > m3(r.room) * 1.5 && m3(r.studio) > m3(r.room) + 20, 'the studio HDRI lights the box (the room trace does not)', `box mean ${m3(r.studio).toFixed(1)} against the room ${m3(r.room).toFixed(1)}`);
    const d = Math.max(...['px', 'pz', 'top'].map((k) => Math.abs(r['studio-exr'][k] - r.studio[k])));
    note(d < 8, 'the same panorama as .exr lights it as the .hdr does', `largest face difference ${d.toFixed(1)}`);
  }
  if (have('sun-x', 'sun-z')) {
    const a = r['sun-x'], b = r['sun-z'];
    note(a.px > a.pz + 10, 'the sun turned to +X lights the +X face (three rotation)', `+X ${a.px.toFixed(1)} against +Z ${a.pz.toFixed(1)}`);
    note(b.pz > b.px + 10, '… turned to +Z, the +Z face', `+Z ${b.pz.toFixed(1)} against +X ${b.px.toFixed(1)}`);
    note(a.top > a.pz + 10 && b.top > b.px + 10, '… and the top is lit in both: the sun is up (the panorama is not upside down)', `top ${a.top.toFixed(1)} / ${b.top.toFixed(1)}`);
  }
  if (have('boombox', 'boombox-room')) {
    note(r.boombox.loaded, 'BoomBox.glb from three examples loads in the engine (its WebP textures)', r.boombox.failed ?? '');
    note(r.boombox.std > 8, '… textured and shaded (not flat)', `detail ${r.boombox.std.toFixed(1)}`);
    note(r.boombox.mean > r['boombox-room'].mean + 10, '… and the studio HDRI lights it', `mean ${r.boombox.mean.toFixed(1)} against the room ${r['boombox-room'].mean.toFixed(1)}`);
  }
  if (!Object.keys(r).length || !Object.values(r).every(Boolean)) note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine hdri: ${failures.length} FAILED` : 'engine hdri: all passed');
  process.exit(failures.length ? 1 : 0);
})();
