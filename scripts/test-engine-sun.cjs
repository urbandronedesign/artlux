#!/usr/bin/env node
// P5 — THE HDRI'S SUN CASTS TRACED SHADOWS (plans/engine-p-pbr-hdri.md; envAtlas.ts liftSuns lifts the panorama's bright
// patches out as lights, the engine lights with the rest and casts their shadows with rays). A white box on Rendered's
// stage floor under the sky HDRI (kloofendal: a hard sun 48° up), turned so the sun is at +X; seen from above:
//   sun:    the floor past the box on −X (in its shadow) dark, on +X lit — a shadow cast away from the sun;
//   nosun:  ARTLUX_VIEW3D_ENV_SUNS=0 (the whole panorama image-based, as P3) — no such shadow (the two sides alike);
//           and the open floor (+X, ±Z) the SAME as with the sun lifted: the image and the lights add up to the panorama;
//   photo:  photo mode (the path tracer, Refine when still) — the shadow too, the open floor as in real time;
//   studio: the studio HDRI — its softboxes lifted as lights (the log says so).
// GLASS (sun / nosun): two panes of glTF BLEND glass on the floor — drawn forward over the deferred frame, with the same
// rest atlas — one in the open, one in a second box's shadow. Lifted, the open pane as bright as image-based (it once
// lost the sun altogether: the rest atlas without env_suns), the shaded one dark; image-based, the two alike.
//
//   node scripts/test-engine-sun.cjs --packaged <ArtLux.exe> --assets <dir> [--only a,b]
//   (the P3 assets: Poly Haven CC0 kloofendal_48d_partly_cloudy_puresky_2k.hdr, studio_small_09_2k.hdr)

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const pk = process.argv.indexOf('--packaged');
const EXE = pk > 0 ? path.resolve(process.argv[pk + 1]) : null;
if (!EXE) { console.error('usage: node scripts/test-engine-sun.cjs --packaged <ArtLux.exe> --assets <dir>'); process.exit(2); }
const CDP_PORT = '9415';
const WORK = path.join(os.tmpdir(), 'artlux-engine-sun');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A box `sx × sy × sz` m centred on its origin, as an embedded glTF of one rough, non-metal colour. */
function boxGltf(file, [sx, sy, sz], color, [metal, rough] = [0, 1], alpha = 1) {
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
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [...color, alpha], metallicFactor: metal, roughnessFactor: rough }, ...(alpha < 1 ? { alphaMode: 'BLEND' } : {}) }],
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


const CAM = { eye: [0.3, 7.5, 2.5], target: [0, 0, 0] };
// Floor points: past the box on −X (the sun at +X, 48° up: the 1 m box's shadow reaches ~0.9 m beyond its −X face, to
// x ≈ −1.4), on +X (lit), and on ±Z (open floor, lit).
const SHADOW = [-0.95, 0, 0], LIT = [0.95, 0, 0], OPEN = [[0, 0, 1.2], [0, 0, -1.2], [1.2, 0, 0]];
// The glass panes (0.5 × 0.04 × 0.5 m, their tops 6 cm up): one in a second box's shadow (the box at x 0.7…1.7, its
// shadow reaching x ≈ −0.2), one in the open on the same row.
const BOX2 = [1.2, 0.5, -2.2], PANE_SHADE = [0.25, 0.06, -2.2], PANE_OPEN = [-1.8, 0.06, -2.2];
let VARIANTS = null;
function variants(sun) {
  return {
    sun: { env: { path: A_SKY, intensity: 0.25, rotation: sun.az }, glass: true },
    nosun: { env: { path: A_SKY, intensity: 0.25, rotation: sun.az }, extra: { ARTLUX_VIEW3D_ENV_SUNS: '0' }, glass: true },
    photo: { env: { path: A_SKY, intensity: 0.25, rotation: sun.az }, photo: true },
    studio: { env: { path: A_STUDIO, intensity: 1 } },
  };
}

function buildProject(tag) {
  const v = VARIANTS[tag];
  const box = path.join(WORK, 'box.gltf');
  boxGltf(box, [1, 1, 1], [0.8, 0.8, 0.8]);
  const pane = path.join(WORK, 'pane.gltf');
  boxGltf(pane, [0.5, 0.04, 0.5], [0.8, 0.8, 0.8], [0, 0.5], 0.85);
  const at = ([x, y, z]) => ({ x, y, z });
  const glass = v.glass ? [
    { id: 'box2', name: 'Box 2', kind: 'mesh', path: box, position: at(BOX2), rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
    { id: 'pane1', name: 'Pane shaded', kind: 'mesh', path: pane, position: at([PANE_SHADE[0], 0.04, PANE_SHADE[2]]), rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
    { id: 'pane2', name: 'Pane open', kind: 'mesh', path: pane, position: at([PANE_OPEN[0], 0.04, PANE_OPEN[2]]), rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
  ] : [];
  const file = path.join(WORK, `sun-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: [], controllers: [],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [{ id: 'box', name: 'Box', kind: 'mesh', path: box, position: { x: 0, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }, ...glass],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0,
      refineStill: !!v.photo, environmentMap: v.env },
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
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' }, v.extra ?? {});
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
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
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), CAM.eye, CAM.target, FOV);
    await cam();
    for (let i = 0; i < 60 && !/3D view loaded .*box\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    if (v.glass) for (let i = 0; i < 60 && !/3D view loaded .*pane\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    // The whole atlas first, then (P5) the lifted one — wait for the engine to take it (or, with it off, the atlas only).
    const want = v.extra?.ARTLUX_VIEW3D_ENV_SUNS === '0' ? /3D view: the environment is/ : /bright part is lit as lights/;
    let ok = false;
    for (let i = 0; i < 160 && !ok; i++) { ok = want.test(fs.readFileSync(logf, 'utf8')); if (!ok) await sleep(500); }
    note(ok, `${tag}: the engine took ${v.extra?.ARTLUX_VIEW3D_ENV_SUNS === '0' ? 'the HDRI atlas' : 'the HDRI’s bright part as lights'}`);
    await sleep(1000); await cam();
    await sleep(v.photo ? 16000 : 6000);
    const f = path.join(WORK, `sun-${tag}.png`);
    let img = null;
    for (let i = 0; i < 10; i++) {
      const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture: ${c}`);
      const now = read(f);
      if (img && diff(img, now) < (v.photo ? 0.5 : 1.0)) { img = now; break; }
      img = now;
      await sleep(2000);
    }
    const lum = (p, r = 10) => lumOf(patch(img, CAM.eye, CAM.target, FOV, p, r));
    out = { shadow: lum(SHADOW), lit: lum(LIT), open: OPEN.reduce((s, p) => s + lum(p), 0) / OPEN.length, log: fs.readFileSync(logf, 'utf8') };
    console.log(`   ${tag}: floor in the shadow ${out.shadow.toFixed(1)}, lit ${out.lit.toFixed(1)}, open ${out.open.toFixed(1)}`);
    if (v.glass) {
      out.paneShade = lum(PANE_SHADE, 6); out.paneOpen = lum(PANE_OPEN, 6);
      console.log(`   ${tag}: glass pane in the shadow ${out.paneShade.toFixed(1)}, in the open ${out.paneOpen.toFixed(1)}`);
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
  console.log(`   the sky's sun: azimuth ${sun.az.toFixed(1)}°, elevation ${sun.el.toFixed(1)}°`);
  VARIANTS = variants(sun);
  const oi = process.argv.indexOf('--only');
  const only = oi > 0 ? process.argv[oi + 1].split(',') : null;
  const r = {};
  for (const tag of Object.keys(VARIANTS)) if (!only || only.includes(tag)) r[tag] = await run(tag);
  const have = (...t) => t.every((k) => r[k]);
  if (have('sun')) {
    // A ratio, not a difference: the stage floor is dark (#1c1c1c) and the sky at a quarter of its intensity.
    note(r.sun.lit - r.sun.shadow > 10 && r.sun.shadow < r.sun.lit * 0.5, 'the sun casts the box’s shadow away from itself (traced)', `floor in the shadow ${r.sun.shadow.toFixed(1)} against lit ${r.sun.lit.toFixed(1)}`);
  }
  if (have('sun', 'nosun') && r.sun.paneOpen != null && r.nosun.paneOpen != null) {
    note(Math.abs(r.sun.paneOpen - r.nosun.paneOpen) < r.nosun.paneOpen * 0.25, 'glass is lit by the HDRI’s sun (the open pane as bright as image-based)', `open pane ${r.sun.paneOpen.toFixed(1)} with the lights against ${r.nosun.paneOpen.toFixed(1)} image-based`);
    // The glass is mostly the sky's reflection, so the sun is a share of it: the shaded pane loses that share, by a margin.
    note(r.sun.paneOpen - r.sun.paneShade > Math.max(10, r.sun.paneOpen * 0.15) && Math.abs(r.nosun.paneOpen - r.nosun.paneShade) < 5, 'glass in a shadow is shaded from the sun (traced), and only then', `lights: shaded ${r.sun.paneShade.toFixed(1)} / open ${r.sun.paneOpen.toFixed(1)}; image-based: ${r.nosun.paneShade.toFixed(1)} / ${r.nosun.paneOpen.toFixed(1)}`);
  }
  if (have('sun', 'nosun')) {
    note(Math.abs(r.nosun.lit - r.nosun.shadow) < Math.max(10, (r.sun.lit - r.sun.shadow) * 0.3), 'image-based alone (ARTLUX_VIEW3D_ENV_SUNS=0) there is no such shadow', `shadow side ${r.nosun.shadow.toFixed(1)} against ${r.nosun.lit.toFixed(1)}`);
    note(Math.abs(r.sun.open - r.nosun.open) < Math.max(8, r.nosun.open * 0.12), 'the open floor is as bright either way: the lifted lights and the rest add up to the panorama', `open floor ${r.sun.open.toFixed(1)} with the lights against ${r.nosun.open.toFixed(1)} image-based`);
  }
  if (have('photo', 'sun')) {
    note(r.photo.lit - r.photo.shadow > 10 && r.photo.shadow < r.photo.lit * 0.5, 'photo mode casts the shadow too', `floor in the shadow ${r.photo.shadow.toFixed(1)} against lit ${r.photo.lit.toFixed(1)}`);
    note(Math.abs(r.photo.open - r.sun.open) < Math.max(10, r.sun.open * 0.15), '… and lights the open floor as the real-time look does', `open floor ${r.photo.open.toFixed(1)} against ${r.sun.open.toFixed(1)}`);
  }
  if (have('studio')) {
    const m = /bright part is lit as lights/.test(r.studio.log);
    note(m, 'the studio HDRI’s softboxes are lit as lights too');
  }
  if (!Object.keys(r).length || !Object.values(r).every(Boolean)) note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine sun: ${failures.length} FAILED` : 'engine sun: all passed');
  process.exit(failures.length ? 1 : 0);
})();
