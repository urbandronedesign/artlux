#!/usr/bin/env node
// R1-2 — THE SCENE FOR RAYS (engine rt.rs, plans/engine-r-pathtracing-dlss.md). The engine's acceleration structures must
// hold the scene where the raster draws it. Rendered, ARTLUX_VIEW3D_GB=rt: every lit pixel traces a ray from the eye and
// is drawn GREEN if its first hit is the surface the raster drew there, RED if nearer or further, BLUE if it hits
// nothing. Three cubes — one turned 35° and 20°, one stretched — on Rendered's stage floor (a 400 m quad in the TLAS too).
// Checked: the window is mostly green, and red + blue stay under 1 % of the lit pixels (edges round to either).
// On an engine without rays (no DXC, ARTLUX_VIEW3D_RT=0) the debug view draws magenta: the test fails.
//
//   node scripts/test-engine-rt.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-rt.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9395';
const WORK = path.join(os.tmpdir(), 'artlux-engine-rt');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A grey cube glTF, side `a`, centred on its origin. */
function cubeGltf(file, a) {
  const h = a / 2, pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, v] of faces) {
    const b = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push(n[k] * h + u[k] * su * h + v[k] * sv * h); nrm.push(...n); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: [-h, -h, -h], max: [h, h, h] },
      { bufferView: 1, componentType: 5126, count: nrm.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' }],
  }));
}




function buildProject(haze, look = {}) {
  const cube = path.join(WORK, 'cube.gltf');
  cubeGltf(cube, 0.3);
  const model = (id, pos, rot, scale) => ({ id, name: id, kind: 'mesh', path: cube, position: pos, rotation: rot, scale, visible: true });
  const file = path.join(WORK, 'rt.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: [], controllers: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        model('a', { x: -1.2, y: 0.45, z: 0 }, { x: 0, y: 0, z: 0 }, 3),
        model('b', { x: 0.6, y: 0.6, z: -0.6 }, { x: 35, y: 20, z: 0 }, 4),
        model('c', { x: 1.6, y: 1.2, z: 0.8 }, { x: 0, y: 45, z: 0 }, 2),
      ],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
      trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: haze, ...look },
    timeline: { layers: [], clips: [], duration: 3600, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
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

const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };
const f1 = (c) => c.map((x) => x.toFixed(0)).join(' ');

/** One app run on the project at `haze` (+ `look`: scene3D fields; `extra` in the environment), the engine window open in Rendered; `body(shoot)` measures. */
async function session(haze, extra, body, look) {
  const project = buildProject(haze, look);
  const logf = path.join(WORK, `app-${haze}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BLOOM: '0', ...extra };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED; delete env.ARTLUX_VIEW3D_BEAMS;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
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
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, 'the editor in Rendered');
    await sleep(1500);
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, 'opened the engine window');
    await sleep(4000);
    let first = true;
    // One view, captured: a sampler of the window's colour (5 × 5 px) at a world point.
    const shoot = async (EYE, TARGET, FOV, name) => {
      await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
      if (first) for (let i = 0; i < 30 && !/3D view loaded .*cube\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
      // Again once the scene has loaded: a camera sent while the window is still opening can be lost to the editor's own.
      if (first) { await sleep(1000); await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV); }
      first = false;
      await sleep(4000);
      const shot = path.join(WORK, name);
      const cap = capture(shot);
      if (!cap.startsWith('OK')) { note(false, `captured the engine window (${name})`, cap); return null; }
      console.log(`   screenshot: ${shot}`);
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      return (p) => { const s = [0, 0, 0]; let n = 0; const [u0, v0] = toClient(EYE, TARGET, FOV, p, w, h).map(Math.round);
        for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++) { const u = u0 + du, v = v0 + dv; if (u < 0 || v < 0 || u >= w || v >= h) continue; const k = (v * w + u) * 4; s[0] += img.data[k]; s[1] += img.data[k + 1]; s[2] += img.data[k + 2]; n++; }
        return n ? s.map((x) => x / n) : s; };
    };
    await body(shoot);
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(1500);
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  await session(0.35, { ARTLUX_VIEW3D_GB: 'rt', ARTLUX_VIEW3D_VOLUME: '0' }, async (shoot) => {
    const at = await shoot([4, 3, 5], [0, 0.5, 0], 50, 'engine-rt.png');
    if (!at) return;
    const img = PNG.sync.read(fs.readFileSync(path.join(WORK, 'engine-rt.png')));
    let g = 0, r = 0, b = 0, m = 0;
    for (let k = 0; k < img.data.length; k += 4) {
      const [R, G, B] = [img.data[k], img.data[k + 1], img.data[k + 2]];
      if (G > R + 40 && G > B + 40) g++;
      else if (R > G + 40 && B > G + 40) m++;
      else if (R > G + 40 && R > B + 40) r++;
      else if (B > R + 40 && B > G + 40) b++;
    }
    const n = img.data.length / 4, lit = g + r + b;
    console.log(`   green ${g} · red ${r} · blue ${b} · magenta ${m} of ${n} pixels`);
    note(m === 0, 'the engine traces rays (no magenta: the debug view without rays)', `${m} px`);
    note(g > 0.3 * n, 'most of the window: the ray hits the surface the raster drew', `${(100 * g / n).toFixed(1)} %`);
    note(lit > 0 && (r + b) < 0.01 * lit, 'the scene for rays is where the raster draws it — red + blue under 1 %', `${(100 * (r + b) / Math.max(lit, 1)).toFixed(2)} %`);
  });
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine rt: ${failures.length} FAILED` : 'engine rt: all passed');
  process.exit(failures.length ? 1 : 0);
})();
