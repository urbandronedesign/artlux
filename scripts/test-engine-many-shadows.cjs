#!/usr/bin/env node
// D3a-3 — EVERY HEAD CASTS ITS SHADOW in the engine's Rendered look (plans/engine-d3-shadows.md; owner 2026-11-28:
// 64 shadowed heads in a 4096² atlas). Built on test-engine-many-lights' grid.
//
//   node scripts/test-engine-many-shadows.cjs --packaged <ArtLux.exe> [--keep]
//
// The many-lights rig — 24 washes 5 m up, 4 m apart, straight down — with a 0.5 m box floating 2.5 m under every head.
// Each box throws a square shadow reaching ~0.45–0.55 m from its pool's centre, read from straight above beside the box's
// image (pushed outward by perspective) and the pool's edge: each pool is judged SHADOWED when the floor 0.3 m from its
// centre toward the view's centre is under half as bright as the lit pool 1.1 m that way. Before D3a-3
// only the 8 brightest heads had a map — 8 pools shadowed, 16 full discs; now all 24.
//
// ARTLUX_VIEW3D_BEAMS=0 (no haze volume over a pool); no cluster may report an overflow. Packaged app, SCRATCH profile,
// own processes only.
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
if (!EXE) { console.error('usage: node scripts/test-engine-many-shadows.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9384';
const WORK = path.join(os.tmpdir(), 'artlux-engine-many-shadows');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

// `--grid CxR` (R1-3): a bigger rig — 10x10 = 100 heads is past the shadow atlas's 64 tiles: every pool shadowed only with rays.
const GRID = (process.argv[process.argv.indexOf('--grid') + 1] || '').match(/^(\d+)x(\d+)$/);
const COLS = GRID && process.argv.includes('--grid') ? +GRID[1] : 6, ROWS = GRID && process.argv.includes('--grid') ? +GRID[2] : 4, STEP = 4, HEIGHT = 5;
const heads = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) heads.push([(c - (COLS - 1) / 2) * STEP, (r - (ROWS - 1) / 2) * STEP]);

/** A unit cube as an embedded glTF: 24 vertices (positions + normals), 36 indices, a near-black lit material. */
function cubeGltf(file) {
  const pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, w] of faces) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) pos.push(0.5 * n[k] + 0.5 * a * u[k] + 0.5 * b * w[k]);
      nrm.push(...n);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    // Near-black: a lit grey top blooms over the shadow beside it (measured: the inner pools read brighter there).
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.02, 0.02, 0.02, 1], metallicFactor: 0, roughnessFactor: 0.8 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' },
    ],
  }));
}

function buildProject() {
  const box = path.join(WORK, 'box.gltf');
  cubeGltf(box);
  const file = path.join(WORK, 'many-shadows.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: heads.map(([x, z], i) => ({ id: `fx_${i}`, name: `Wash ${i + 1}`, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0,
      universe: 0, startAddress: 1 + i * 5, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 1, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x, y: HEIGHT, z }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' })),
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: heads.map(([x, z], i) => ({ id: `box_${i}`, name: `Box ${i + 1}`, kind: 'mesh', path: box, position: { x, y: 2.5, z }, rotation: { x: 0, y: 0, z: 0 }, scale: 0.5, visible: true })), lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
      trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0 },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

/** The engine window, captured from the screen (CLIENT area). */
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
Start-Sleep -Milliseconds 700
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

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const project = buildProject();
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  // ARTLUX_VIEW3D_BEAMS=0: no haze volumes (Rendered forces haze ≥ 0.35 and from above each pool sits under its cone).
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BEAMS: '0' };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
  const failures = [];
  const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };
  let browser = null;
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
    note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'the editor in Rendered');
    await sleep(1500);
    note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'opened the engine window');
    await sleep(4000);
    // Straight down (a hair off vertical, so the camera's up is defined), the whole grid in view.
    // Higher for a bigger grid: the whole rig in view (a 10 x 10 grid spans 36 m).
    const EYE = [0, Math.max(30, (Math.max(COLS, ROWS) - 1) * STEP * 1.25), 0.01], TARGET = [0, 0, 0], FOV = 50;
    await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
    await sleep(4000);
    const shot = path.join(WORK, 'engine-many-shadows.png');
    const cap = capture(shot);
    note(cap.startsWith('OK'), 'captured the engine window', cap);
    if (cap.startsWith('OK')) {
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      const luma = (x, z, rad) => {
        let s = 0, n = 0;
        for (let dx = -rad; dx <= rad; dx += 0.05) for (let dz = -rad; dz <= rad; dz += 0.05) {
          const [u, v] = toClient(EYE, TARGET, FOV, [x + dx, 0, z + dz], w, h).map(Math.round);
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const k = (v * w + u) * 4;
          s += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; n++;
        }
        return n ? s / n : NaN;
      };
      // Per pool, on the side TOWARD the view's centre: from 30 m up the box (2.75 m nearer the eye than the floor) is
      // drawn ~10 % of its distance further out than the shadow it throws (perspective) — so the shadow is read
      // 0.3 m in from the pool's centre (inside the ~0.45–0.55 m shadow, clear of the box's image) and the lit pool
      // 1.1 m in (inside the ~1.8 m pool).
      const toward = (x, z, d) => { const l = Math.hypot(x, z); return [x - x / l * d, z - z / l * d]; };
      const rows = heads.map(([x, z]) => ({ shade: luma(...toward(x, z, 0.3), 0.08), lit: luma(...toward(x, z, 1.1), 0.1) }));
      const shadowed = rows.filter((r) => r.lit > 20 && r.shade < r.lit * 0.5).length;
      console.log(`   per pool, shadow band / lit pool: ${rows.map((r) => `${r.shade.toFixed(0)}/${r.lit.toFixed(0)}`).join(' ')}`);
      note(rows.every((r) => r.lit > 20), 'every pool is lit', `${rows.filter((r) => r.lit > 20).length} of ${heads.length}`);
      note(shadowed === heads.length, `every head casts its box's shadow (${heads.length})`, `${shadowed} shadowed of ${heads.length}`);
      console.log(`   screenshot: ${shot}`);
    }
    const over = fs.readFileSync(logf, 'utf8').match(/3D view lights: \d+ cluster.*/g) || [];
    note(over.length === 0, 'no cluster overflow reported', over.length ? over[over.length - 1] : '');
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500);
    if (!KEEP && !failures.length) try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch { /* busy */ }
  }
  console.log('');
  console.log(failures.length ? `engine many shadows: ${failures.length} FAILED` : 'engine many shadows OK');
  process.exit(failures.length ? 1 : 0);
})();
