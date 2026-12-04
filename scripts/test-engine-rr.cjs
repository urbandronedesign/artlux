#!/usr/bin/env node
// R4-1 — DLSS RAY RECONSTRUCTION (engine dlss.rs, plans/engine-r-pathtracing-dlss.md): on a ray-tracing GPU the 3D
// view's DLSS also DENOISES — the soft shadows and the traced AO drop to one ray a pixel and RR cleans them, the haze
// goes to its transparency layer. One scene, three runs: DLAA without RR (ARTLUX_VIEW3D_RR=0, R3's: two rays a pixel),
// RR (the default), and RR with the haze laid over the frame instead of as its layer (ARTLUX_VIEW3D_RR_LAYER=0).
//
// The scene: one wide wash (40°) 5 m up pointing down, a 0.5 m box hanging under it at 3 m (its soft shadow on the
// floor) and one resting on the floor beside the pool's centre (the traced AO) — seen at an angle from 6 m, with the
// beams off (the surfaces: Rendered's haze is never under 0.35, and in front of the floor the beam would hide what is
// measured there) and at haze 0.6 (the beam).
// RR must: be up (its log line); be no GRAINIER than DLAA with twice the rays where the noise is — the soft shadow's
// edge and the AO along the floor box (the pixel-to-pixel noise left after a 5 × 5 mean); keep the pool's brightness
// and the shadow's contrast (within 15 % of DLAA's); keep the BEAM in the haze (the air in the cone, as bright as
// DLAA's ± 20 %); and not LAG: 0.4 s after the camera moves, the frame must already be what it converges to (no
// worse than DLAA's own settling).
//
//   node scripts/test-engine-rr.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-rr.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9401';
const WORK = path.join(os.tmpdir(), 'artlux-engine-rr');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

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

function buildProject(haze) {
  const box = path.join(WORK, 'box.gltf');
  cubeGltf(box);
  const file = path.join(WORK, `rr-${haze}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 1, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 0, y: 5, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        { id: 'box', name: 'Box', kind: 'mesh', path: box, position: { x: 0, y: 3, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 0.5, visible: true },
        { id: 'base', name: 'Base', kind: 'mesh', path: box, position: { x: -1.0, y: 0.25, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 0.5, visible: true }],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: haze },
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
/** A patch of `r` px about a world point: its mean luminance and its GRAIN (mean |L − its 5 × 5 mean|). */
function patch(img, eye, target, fov, p, r = 14) {
  const [cx, cy] = toClient(eye, target, fov, p, img.width, img.height).map(Math.round);
  let s = 0, g = 0, n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (x < 2 || y < 2 || x >= img.width - 2 || y >= img.height - 2) continue;
    let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += lum(img, x + dx, y + dy);
    const l = lum(img, x, y); s += l; g += Math.abs(l - m / 25); n++;
  }
  return n ? { mean: s / n, grain: g / n } : { mean: 0, grain: 0 };
}
/** GRAIN over the floor band from world corner `lo` to `hi` (the soft shadow's edges, the AO along the resting box):
 *  the mean second difference of the luminance (a smooth gradient gives ~0, pixel noise does not), over the mid-tone
 *  pixels only (a 5 × 5 mean in 20…200 — not the black core of the shadow, not the clipped lens glow). */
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

const FOV = 50;
const A = { eye: [0, 3.5, 6], target: [0, 1.5, 0] };   // the view everything is judged in
const B = { eye: [3.5, 3.0, 5], target: [0, 1.2, 0] };  // where the camera goes for the lag
const POOL = [1.25, 0, 0.35];       // lit floor, outside the shadow, inside the pool
const POOL2 = [0.6, 0, 1.25];
const SHADOW = [0.12, 0, 0.1];      // under the hanging box
// The grain band: the floor from the resting box to past the hanging box's shadow (its soft edges, the box's AO).
const BAND = [[-1.45, 0, 0.75], [1.0, 0, -0.75]];
const AIR = [1.3, 2.0, 0.3];        // haze in the cone near its edge (not clipped white, as the core is at 0.6)

/** One app run, the engine window open in Rendered, `extra` in the environment. */
async function run(tag, extra, haze) {
  const project = buildProject(haze);
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED; delete env.ARTLUX_VIEW3D_BEAMS;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa' }, extra);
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
    const cam = (v) => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), v.eye, v.target, FOV);
    await cam(A);
    for (let i = 0; i < 30 && !/3D view loaded .*box\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(1000); await cam(A);
    await sleep(5000);
    const shot = (name) => { const f = path.join(WORK, `rr-${tag}-${name}.png`); const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture ${name}: ${c}`); return read(f); };
    const a1 = shot('a');
    await sleep(1200);
    const a2 = shot('a2');
    // The lag: to B, captured 0.4 s after and again once it has settled.
    await cam(B);
    await sleep(400);
    const b0 = shot('b-early');
    await sleep(4000);
    const b1 = shot('b-late');
    const lg = fs.readFileSync(logf, 'utf8');
    const P = (img, p) => patch(img, A.eye, A.target, FOV, p);
    const pool = P(a1, POOL), pool2 = P(a1, POOL2), sh = P(a1, SHADOW), air = P(a1, AIR, 6);
    out = { rr: (lg.match(/DLSS Ray Reconstruction [^\r\n]+/) || [])[0], fail: (lg.match(/DLSS (unavailable|failed)[^\r\n]*/) || [])[0],
      grain: bandGrain(a1, A.eye, A.target, FOV, ...BAND), pool: (pool.mean + pool2.mean) / 2, shadow: sh.mean, air: air.mean,
      still: diff(a1, a2), lag: diff(b0, b1) };
    out.contrast = out.pool / Math.max(out.shadow, 1);
    console.log(`   ${tag}: grain ${out.grain.toFixed(2)}, pool ${out.pool.toFixed(1)}, shadow ${out.shadow.toFixed(1)} (×${out.contrast.toFixed(2)}), air ${out.air.toFixed(1)}, still ${out.still.toFixed(2)}, lag ${out.lag.toFixed(2)}${out.rr ? ' — ' + out.rr : ''}${out.fail ? ' — ' + out.fail : ''}`);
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
  // The surfaces: Rendered keeps a haze of at least 0.35 — its beams off (ARTLUX_VIEW3D_BEAMS=0), the floor seen alone.
  const dl = await run('dlaa', { ARTLUX_VIEW3D_RR: '0', ARTLUX_VIEW3D_BEAMS: '0' }, 0);
  const rr = await run('rr', { ARTLUX_VIEW3D_BEAMS: '0' }, 0);
  const dlh = await run('dlaa-haze', { ARTLUX_VIEW3D_RR: '0' }, 0.6);
  const rrh = await run('rr-haze', {}, 0.6);
  const nl = await run('rr-haze-overlaid', { ARTLUX_VIEW3D_RR_LAYER: '0' }, 0.6);
  if (dl && rr && dlh && rrh) {
    note(!!rr.rr && !rr.fail && !dl.rr, 'Ray Reconstruction is up (and off with ARTLUX_VIEW3D_RR=0)', rr.rr || rr.fail || 'no RR line');
    // (DLAA with ONE ray — RR's input without RR — measured 1.55 against DLAA-with-two's 1.12 and RR's 0.57.)
    note(rr.grain <= dl.grain * 0.75, 'the soft shadows and AO are clearly CLEANER with one ray a pixel than DLAA with two', `grain ${rr.grain.toFixed(2)} vs ${dl.grain.toFixed(2)} (≤ 75 %)`);
    note(Math.abs(rr.pool / dl.pool - 1) < 0.15, 'the pool is as bright', `${rr.pool.toFixed(1)} vs ${dl.pool.toFixed(1)}`);
    note(Math.abs(rr.contrast / dl.contrast - 1) < 0.15, 'the shadow is as deep', `×${rr.contrast.toFixed(2)} vs ×${dl.contrast.toFixed(2)}`);
    note(Math.abs(rrh.air / dlh.air - 1) < 0.2, 'the beam in the haze is kept (the haze as RR\'s layer)', `${rrh.air.toFixed(1)} vs ${dlh.air.toFixed(1)}`);
    note(rrh.still < 1, 'and holds still', `mean |Δ| ${rrh.still.toFixed(2)}`);
    if (nl) console.log(`   (the haze laid over the frame instead: air ${nl.air.toFixed(1)}, still ${nl.still.toFixed(2)}, lag ${nl.lag.toFixed(2)})`);
    note(rr.still < 1, 'the converged frame holds still', `mean |Δ| ${rr.still.toFixed(2)}`);
    note(rr.lag <= Math.max(dl.lag * 1.5, 1.0), '0.4 s after a camera move the frame has caught up (no ghost)', `mean |Δ| ${rr.lag.toFixed(2)} vs DLAA ${dl.lag.toFixed(2)}`);
  } else note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine RR: ${failures.length} FAILED` : 'engine RR: all passed');
  process.exit(failures.length ? 1 : 0);
})();
