#!/usr/bin/env node
// D5c — THE HAZE IS A VOLUME (plans/engine-d5-volumetrics-gobos.md; D5's exit: "a gobo'd beam in haze occluded by a
// truss"). Rendered, haze 0.6, two Varytec Hero Spot 230s 5 m up aimed straight down, the engine window looking at them
// from the side (+Z):
//   - head A (open) has a box 2.5 m up covering the RIGHT half of its beam: the haze below the box is in its shadow —
//     dark on the right, lit on the left; above the box both halves are lit;
//   - head B's rotatable wheel selects "1-vertical-bar": its beam in the air is a SHEET along Z — seen from +Z, edge on,
//     narrow across X where the open beam is wide.
// Before D5c the beams were additive cones: a box never cut one, and a gobo never shaped one.
//
//   node scripts/test-engine-haze.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-haze.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9390';
const WORK = path.join(os.tmpdir(), 'artlux-engine-haze');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

const A = -2.2, B = 2.2;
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


function buildProject() {
  const f = path.join(WORK, 'cube.gltf');
  cubeGltf(f, 0.3);
  const heads = [{ id: 'fx_open', x: A, gobo: 0 }, { id: 'fx_bar', x: B, gobo: 52 / 255 }];
  const fixtures = heads.map((h, i) => ({ id: h.id, name: h.id, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1 + i * 18, ledCount: 1,
    reverse: false, colorData: [], profileId: 'varytec/hero-spot-230', profileMode: '18ch', controllerId: 'ctl',
    dmx: { pan: 0.5, tilt: 0.5, dimmer: 1, 'shutter-strobe': 1, 'gobo-wheel': 0, 'rotatable-gobo-wheel': h.gobo, focus: 0.5 },
    position3D: { x: h.x, y: 5, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 } }));
  const file = path.join(WORK, 'haze.artlux');
  // The box: 0.3 × 4 = 1.2 m, its left side on head A's axis, 2.5 m up — the right half of A's beam.
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures,
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    // 1.2 m (its left side on the beam's axis): Q1's beam — out to the field angle, from the lens's width — is wider
    // than the 0.81 m box was, and the haze past it along the line of sight lit the 'shadowed' half.
    scene3D: { models: [{ id: 'truss', name: 'truss', kind: 'mesh', path: f, position: { x: A + 0.6, y: 2.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 4, visible: true }],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
      trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0.6 },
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
  const log = fs.openSync(path.join(WORK, 'app.log'), 'w');
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BLOOM: '0' };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED; delete env.ARTLUX_VIEW3D_BEAMS;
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
    const EYE = [0, 2.5, 9], TARGET = [0, 2.5, 0], FOV = 50;
    await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
    for (let i = 0; i < 30 && !/3D view loaded .*cube\.gltf/.test(fs.readFileSync(path.join(WORK, 'app.log'), 'utf8')); i++) await sleep(500);
    await sleep(4000);
    const shot = path.join(WORK, 'engine-haze.png');
    const cap = capture(shot);
    note(cap.startsWith('OK'), 'captured the engine window', cap);
    if (cap.startsWith('OK')) {
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      const lum = (p) => { let s = 0, n = 0; const [u0, v0] = toClient(EYE, TARGET, FOV, p, w, h).map(Math.round);
        for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++) { const u = u0 + du, v = v0 + dv; if (u < 0 || v < 0 || u >= w || v >= h) continue; const k = (v * w + u) * 4; s += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; n++; }
        return n ? s / n : 0; };
      // The beam's AXIS as drawn — the brightness centroid across it above the box — not the fixture's x: the lens sits a
      // few cm off it, and since Q1/Q3 the shadow's edge is the lens's penumbra (~7 cm), so a sample 12 cm from the
      // fixture's x landed on it.
      const rowAt = (y) => { let sw = 0, sx = 0; for (let x = A - 0.4; x <= A + 0.4; x += 0.005) { const l = lum([x, y, 0]); sw += l; sx += l * x; } return sx / Math.max(sw, 1e-6); };
      const ax = rowAt(3.6);
      // The haze in the air (z = 0, the beams' plane), 15 cm either side of the axis — below the box and above it.
      const [bl, br, al, ar] = [lum([ax - 0.15, 1.2, 0]), lum([ax + 0.15, 1.2, 0]), lum([ax - 0.05, 3.6, 0]), lum([ax + 0.05, 3.6, 0])];
      console.log(`   head A's beam axis at x ${ax.toFixed(3)} (the fixture at ${A})`);
      const bg = lum([0, 1.2, 0]);
      console.log(`   head A's haze: below the box left ${bl.toFixed(1)} · right ${br.toFixed(1)}; above it left ${al.toFixed(1)} · right ${ar.toFixed(1)}; between the heads ${bg.toFixed(1)}`);
      note(bl > bg + 8 && (br - bg) < 0.5 * (bl - bg), 'the box SHADOWS the haze below it — its half of the beam is dark', `left ${bl.toFixed(1)}, right ${br.toFixed(1)} (background ${bg.toFixed(1)})`);
      note(al > bg + 8 && (ar - bg) > 0.6 * (al - bg), 'above the box both halves of the beam are lit', `left ${al.toFixed(1)}, right ${ar.toFixed(1)}`);
      // The beams' lit WIDTH across X, 1.5 m up: where the haze stays above half its peak over the background.
      const width = (x0) => { let peak = 0; for (let s = -0.6; s <= 0.6; s += 0.01) peak = Math.max(peak, lum([x0 + s, 1.5, 0]) - bg);
        let n = 0; for (let s = -0.6; s <= 0.6; s += 0.01) if (lum([x0 + s, 1.5, 0]) - bg > 0.5 * peak) n++; return { peak, m: n / 100 }; };
      const wa = width(A), wb = width(B);
      console.log(`   lit width 1.5 m up: open beam ${wa.m.toFixed(2)} m (peak ${wa.peak.toFixed(1)}), bar gobo's beam ${wb.m.toFixed(2)} m (peak ${wb.peak.toFixed(1)})`);
      note(wb.peak > 6 && wb.m < 0.6 * wa.m, 'the bar gobo shapes its beam in the air — a sheet, edge on: narrow', `${wb.m.toFixed(2)} vs ${wa.m.toFixed(2)} m`);
      console.log(`   screenshot: ${shot}`);
    }
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine haze: ${failures.length} FAILED` : 'engine haze: all passed');
  process.exit(failures.length ? 1 : 0);
})();
