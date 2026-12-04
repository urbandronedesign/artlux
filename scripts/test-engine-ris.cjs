#!/usr/bin/env node
// R4-2 — ReSTIR DI's RIS: EVERY LIGHT'S SHADOW FROM THE PICKS, NOT A RAY A LIGHT (engine view3d.rs ris_spots,
// plans/engine-r-pathtracing-dlss.md). The deferred pass sums every light's unshadowed light exactly and traces the shadow
// of lights.q.y lights drawn ∝ their contribution (one under Ray Reconstruction) — unbiased, the rays a pixel no longer
// the number of lights that overlap.
//
// The scene: 48 washes in four rings (r 0.6…1.8 m) 5 m up, all straight down — their pools one pool — and a 1.2 m box
// hanging at 2.5 m under the rings' centre: 48 overlapping shadows — a CORE under the box in all of them, a penumbra
// round it where some heads see past it. Beams off (the
// floor alone: Rendered's haze is never under 0.35), the default DLSS (Ray Reconstruction on an RTX card). Two runs:
// RIS (the default) and ARTLUX_VIEW3D_RIS=0 (every light its own ray, R4-1's). RIS must give THE SAME PICTURE (whole
// frame mean |Δ|, the lit floor and the shadows patch by patch), be no grainier than a ray a light once RR has
// cleaned it, hold still, and make the lighting pass CHEAPER (gpu.light, ARTLUX_ENGINE_STATS=1).
//
//   node scripts/test-engine-ris.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-ris.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9402';
const WORK = path.join(os.tmpdir(), 'artlux-engine-ris');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

// Four rings of twelve (r 0.6…1.8): a ray a light is 48 rays a pixel.
const RINGS = [0.6, 1.0, 1.4, 1.8], PER = 12, HEADS = RINGS.length * PER, HEIGHT = 5;

/** A unit cube glTF, grey, rough. */
function cubeGltf(file) {
  const pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, w] of faces) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push(0.5 * n[k] + 0.5 * a * u[k] + 0.5 * b * w[k]); nrm.push(...n); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.6, 0.6, 0.6, 1], metallicFactor: 0, roughnessFactor: 0.8 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' }],
  }));
}

function buildProject() {
  const box = path.join(WORK, 'box.gltf');
  cubeGltf(box);
  const file = path.join(WORK, 'ris.artlux');
  // Dimmed so twelve pools summed are not clipped white (the lit floor is what is compared).
  const fixtures = Array.from({ length: HEADS }, (_, i) => {
    const a = ((i % PER) + (Math.floor(i / PER) % 2) * 0.5) / PER * 2 * Math.PI, RING = RINGS[Math.floor(i / PER)];
    return { id: `fx_${i}`, name: `Wash ${i + 1}`, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1 + i * 5, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 0.035, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: RING * Math.cos(a), y: HEIGHT, z: RING * Math.sin(a) }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' };
  });
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures,
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [{ id: 'box', name: 'Box', kind: 'mesh', path: box, position: { x: 0, y: 2.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1.2, visible: true }],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0 },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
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
const lum = (img, x, y) => { const k = (y * img.width + x) * 4; return 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; };
/** The mean luminance of a patch of `r` px about a world point. */
function patch(img, eye, target, fov, p, r = 8) {
  const [cx, cy] = toClient(eye, target, fov, p, img.width, img.height).map(Math.round);
  let s = 0, n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
    s += lum(img, x, y); n++;
  }
  return n ? s / n : 0;
}
/** GRAIN over a floor band (world corners): the mean second difference of the luminance over mid-tone pixels. */
function bandGrain(img, eye, target, fov, lo, hi) {
  const a = toClient(eye, target, fov, lo, img.width, img.height), b = toClient(eye, target, fov, hi, img.width, img.height);
  const x0 = Math.max(3, Math.round(Math.min(a[0], b[0]))), x1 = Math.min(img.width - 3, Math.round(Math.max(a[0], b[0])));
  const y0 = Math.max(3, Math.round(Math.min(a[1], b[1]))), y1 = Math.min(img.height - 3, Math.round(Math.max(a[1], b[1])));
  let g = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += lum(img, x + dx, y + dy);
    m /= 25; if (m < 20 || m > 200) continue;
    const l = lum(img, x, y);
    g += (Math.abs(l - (lum(img, x - 1, y) + lum(img, x + 1, y)) / 2) + Math.abs(l - (lum(img, x, y - 1) + lum(img, x, y + 1)) / 2)) / 2; n++;
  }
  return n > 500 ? g / n : NaN;
}
/** Mean |Δ| per channel over the whole picture (0–255). */
function diff(a, b) { let s = 0; const n = Math.min(a.data.length, b.data.length); for (let k = 0; k < n; k++) if ((k & 3) !== 3) s += Math.abs(a.data[k] - b.data[k]); return s / (n * 0.75); }
/** The median over the run's 5 s reports of a GPU stage's p50 (prof.rs: `<stage> <n>× p50 <ms> …`). */
function gpuP50(lg, stage) {
  const v = [...lg.matchAll(new RegExp(`${stage.replace('.', '\\.')} \\d+× p50 ([\\d.]+)`, 'g'))].map((m) => +m[1]).sort((a, b) => a - b);
  return v.length ? v[v.length >> 1] : NaN;
}

const FOV = 50;
const A = { eye: [0, 5.5, 4.5], target: [0, 0, 0] };
// The shadows (the core, and rings at r 0.5 / 0.9 through the penumbra of 48 overlapping shadows) and the lit floor
// round them (r 1.6, inside every pool).
const ring = (r, n) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [r * Math.cos(a), 0, r * Math.sin(a)]; });
const STAR = [[0, 0, 0], ...ring(0.5, 8), ...ring(0.9, 16)];
const LIT = ring(1.6, 8);
const BAND = [[-1.6, 0, 1.6], [1.6, 0, -0.4]];

async function run(tag, extra) {
  const project = buildProject();
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED; delete env.ARTLUX_VIEW3D_RIS; delete env.ARTLUX_VIEW3D_RR;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_ENGINE_STATS: '1', ARTLUX_NVWARP_PRETEND: '1' }, extra);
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
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), A.eye, A.target, FOV);
    await cam();
    for (let i = 0; i < 30 && !/3D view loaded .*box\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(1000); await cam();
    // Long enough for three 5 s stats reports of the settled frame.
    await sleep(16000);
    const shot = (name) => { const f = path.join(WORK, `ris-${tag}-${name}.png`); const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture ${name}: ${c}`); return read(f); };
    const a1 = shot('a');
    await sleep(1200);
    const a2 = shot('a2');
    const lg = fs.readFileSync(logf, 'utf8');
    const P = (p) => patch(a1, A.eye, A.target, FOV, p);
    out = { img: a1, rr: /DLSS Ray Reconstruction/.test(lg), star: STAR.map(P), lit: LIT.map(P), grain: bandGrain(a1, A.eye, A.target, FOV, ...BAND),
      still: diff(a1, a2), light: gpuP50(lg, 'gpu.light') };
    out.litMean = out.lit.reduce((s, x) => s + x, 0) / out.lit.length;
    out.starMean = out.star.reduce((s, x) => s + x, 0) / out.star.length;
    console.log(`   ${tag}: lit ${out.litMean.toFixed(1)}, star ${out.starMean.toFixed(1)} (${Math.min(...out.star).toFixed(0)}…${Math.max(...out.star).toFixed(0)}), grain ${out.grain.toFixed(2)}, still ${out.still.toFixed(2)}, gpu.light p50 ${out.light.toFixed(3)} ms${out.rr ? ' — RR' : ''}`);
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
  const all = await run('ray-a-light', { ARTLUX_VIEW3D_RIS: '0' });
  const ris = await run('ris', {});
  if (all && ris) {
    note(ris.rr && all.rr, 'both runs under Ray Reconstruction (one pick / one ray a light)');
    note(Math.abs(ris.litMean / all.litMean - 1) < 0.05, 'the lit floor is as bright (unbiased)', `${ris.litMean.toFixed(1)} vs ${all.litMean.toFixed(1)}`);
    const dev = Math.max(...ris.star.map((x, i) => Math.abs(x - all.star[i]) / Math.max(all.litMean, 1)));
    note(dev < 0.06 && Math.abs(ris.starMean / all.starMean - 1) < 0.06, 'the 48 overlapping shadows are the same, patch by patch',
      `mean ${ris.starMean.toFixed(1)} vs ${all.starMean.toFixed(1)}, worst patch ${(dev * 100).toFixed(1)} % of the lit floor`);
    note(all.star[0] < all.litMean * 0.6, '(the shadows are there to compare: the core under the box darker than the lit floor)', `${all.star[0].toFixed(1)} vs ${all.litMean.toFixed(1)}`);
    const d = diff(ris.img, all.img);
    note(d < 1.5, 'the whole picture is the same', `mean |Δ| ${d.toFixed(2)}`);
    note(ris.grain <= all.grain * 1.35, 'RR leaves it no grainier than a ray a light', `grain ${ris.grain.toFixed(2)} vs ${all.grain.toFixed(2)} (≤ 135 %)`);
    note(ris.still < 1, 'and it holds still', `mean |Δ| ${ris.still.toFixed(2)}`);
    // (A ray that meets one box is nearly free: here the 48 unshadowed lights RIS still sums are most of the pass —
    // measured 0.38 against 0.53 ms. Over a real venue the rays are the cost; the 4K bench is in the plan.)
    note(Number.isFinite(ris.light) && ris.light < all.light * 0.85, 'the lighting pass is cheaper: one ray, not 48', `gpu.light p50 ${ris.light.toFixed(3)} vs ${all.light.toFixed(3)} ms (≤ 85 %)`);
  } else note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine RIS: ${failures.length} FAILED` : 'engine RIS: all passed');
  process.exit(failures.length ? 1 : 0);
})();
