#!/usr/bin/env node
// Q1 — THE BEAM'S SHAPE (plans/engine-q-quality.md): a head's light is half at its BEAM angle and gone at its FIELD
// angle, and leaves a lens of real width. Measured where tone mapping cannot bend it — the pool's EDGE on the floor: a
// 40° wash (American DJ Flat Par QA12, no field angle in the library → 1.25 × the beam: 25° half) hung at H m, aimed
// down; the floor brightness read along a line out from the pool's centre, the edge where it meets the dark floor.
// Expected (H + the cone's apex behind the lens) × tan 25° = H·tan 25° + the lens's radius; three's cone (the editor's
// penumbra 0.4) ended at the beam angle — H·tan 20°, a fifth smaller.
//
//   node scripts/test-engine-beam-shape.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-beam-shape.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9398';
const WORK = path.join(os.tmpdir(), 'artlux-engine-beam-shape');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));
const PROBE = [640, 600];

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
  const file = path.join(WORK, `shape-${Object.values(look).join('-') || 'base'}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    // American DJ Flat Par QA12: a 40° lens (OFL), no field angle or lens size in the library — the defaults: a field
    // 1.25 × the beam, a lens 0.24 × the body's 280 mm width.
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 1, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 0, y: H, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [], lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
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
    await body(shoot, page, logf);
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(1500);
}



const H = 5;
const FLOOR_Y = -0.003;
const EYE = [0, 13, 0.6], TARGET = [0, 0, 0], FOV = 50;
(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  // The default path: the haze a volume (Rendered keeps at least 0.35), the beams traced per pixel (Q2) — they end
  // at the same field edge. (ARTLUX_VIEW3D_VOLUME=0 would draw the old additive shafts, at the beam angle.)
  await session(0, {}, async (shoot) => {
    const at = await shoot(EYE, TARGET, FOV, 'shape.png');
    if (!at) return;
    const L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    // Along +x and −x and +z (the lens sits a few cm off the axis — the mean of the edges).
    const base = L(at([4.6, FLOOR_Y, 0]));
    const centre = L(at([0, FLOOR_Y, 0]));
    const edges = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => {
      let last = 0;
      for (let r = 0.5; r < 4.4; r += 0.01) { if (L(at([dx * r, FLOOR_Y, dz * r])) > base + 6) last = r; }
      return last;
    });
    const edge = edges.reduce((a, b) => a + b, 0) / edges.length;
    const lensR = 0.28 * 0.24;
    const want = (H - FLOOR_Y) * Math.tan(25 * Math.PI / 180) + lensR, old = H * Math.tan(20 * Math.PI / 180);
    console.log(`   floor: centre ${centre.toFixed(0)}, dark ${base.toFixed(0)}; the pool's edge ${edges.map((e) => e.toFixed(2)).join(' / ')} m (mean ${edge.toFixed(2)}); the field edge ${want.toFixed(2)} m, three's cone ${old.toFixed(2)} m`);
    note(centre > base + 40, 'the pool is lit', `${centre.toFixed(0)} vs ${base.toFixed(0)}`);
    note(edge > want * 0.9 && edge < want * 1.04, 'the pool ends at the FIELD angle (+ the lens\'s radius)', `${edge.toFixed(2)} m vs ${want.toFixed(2)} m (90–104 %)`);
    note(edge > old * 1.12, 'wider than three\'s cone, which ended at the beam angle', `${edge.toFixed(2)} vs ${old.toFixed(2)} m`);
  });
  console.log(failures.length ? `engine beam shape: ${failures.length} FAILED` : 'engine beam shape: all passed');
  process.exit(failures.length ? 1 : 0);
})();
