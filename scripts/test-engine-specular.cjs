#!/usr/bin/env node
// D2b-2 — THE EDITOR'S SHINY SURFACES in the engine's Rendered look (plans/engine-d2-many-lights.md): three r184's
// MeshStandardMaterial direct light (GGX + Smith-correlated + Schlick + the multiscatter term) for the heads.
//
//   node scripts/test-engine-specular.cjs --packaged <ArtLux.exe> [--forward] [--shaded] [--keep]
//
// Two 6 × 6 m planes (glTF), both white-ish: on the left POLISHED METAL (metallicFactor 1, roughnessFactor 0.15), on
// the right MATTE (metallicFactor 0, roughnessFactor 1). One wash head 4 m over the centre of each, straight down.
// The engine camera looks down at each plane in turn from (x, 6, 3), so the head's MIRROR IMAGE falls inside its pool
// (at z ≈ 1.2) and another point of the pool (z = −0.9) is far from the mirror direction. ARTLUX_VIEW3D_BEAMS=0: no
// haze volume over the planes.
//
//   default    Rendered, deferred: the metal is far BRIGHTER than the matte plane at the mirror point (a highlight)
//              and DARKER away from it (a metal has no diffuse) — light that depends on where the eye is;
//   --forward  the same on the forward fallback (ARTLUX_VIEW3D_DEFERRED=0) — one lighting text for both paths;
//   --shaded   the editor left in Shaded: the engine keeps its plain Lambert there, so both planes read the same.
//
// Packaged app, SCRATCH profile, own processes only.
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
if (!EXE) { console.error('usage: node scripts/test-engine-specular.cjs --packaged <ArtLux.exe> [--forward] [--shaded]'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const FORWARD = process.argv.includes('--forward');
const SHADED = process.argv.includes('--shaded');
const CDP_PORT = '9382';
const WORK = path.join(os.tmpdir(), `artlux-engine-specular${FORWARD ? '-fwd' : ''}${SHADED ? '-shaded' : ''}`);
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

const X = 5, HEIGHT = 4;
const PLANES = [{ id: 'metal', x: -X, metal: 1, rough: 0.15 }, { id: 'matte', x: X, metal: 0, rough: 1 }];

/** A 6 × 6 m plane at y = 0, facing up, as an embedded glTF with one MeshStandard material. */
function planeGltf(file, metal, rough) {
  const pos = [-3, 0, -3, 3, 0, -3, 3, 0, 3, -3, 0, 3], nrm = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], idx = [0, 2, 1, 0, 3, 2];
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'plane' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1], metallicFactor: metal, roughnessFactor: rough } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-3, 0, -3], max: [3, 0, 3] },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  }));
}

function buildProject() {
  const models = PLANES.map((p) => {
    const f = path.join(WORK, `${p.id}.gltf`);
    planeGltf(f, p.metal, p.rough);
    return { id: p.id, name: p.id, kind: 'mesh', path: f, position: { x: p.x, y: 0.01, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true };
  });
  const file = path.join(WORK, 'specular.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: PLANES.map((p, i) => ({ id: `fx_${i}`, name: `Wash ${p.id}`, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0,
      universe: 0, startAddress: 1 + i * 5, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 0.12, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: p.x, y: HEIGHT, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' })),
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models, lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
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
  const log = fs.openSync(path.join(WORK, 'app.log'), 'w');
  // Bloom off: the surfaces' light alone. Q1's cone (half at the beam angle, not at 0.8 × it) made the highlight at the
  // mirror point (16.7° off the axis) brighter and wider, and its bloom lifted the metal 'away' reading by a quarter.
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0' };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED;
  if (FORWARD) env.ARTLUX_VIEW3D_DEFERRED = '0';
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
    if (!SHADED) {
      note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'the editor in Rendered');
      await sleep(1500);
    }
    note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'opened the engine window');
    await sleep(5000);
    const FOV = 50, MIRROR = 1.2, AWAY = -0.9;
    const read = {};
    for (const p of PLANES) {
      const EYE = [p.x, 6, 3], TARGET = [p.x, 0, 0];
      await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
      await sleep(3000);
      const shot = path.join(WORK, `engine-specular-${p.id}.png`);
      const cap = capture(shot);
      note(cap.startsWith('OK'), `captured the ${p.id} plane`, cap);
      if (!cap.startsWith('OK')) continue;
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      const luma = (z, rad) => {
        let s = 0, n = 0;
        for (let dx = -rad; dx <= rad; dx += 0.02) for (let dz = -rad; dz <= rad; dz += 0.02) {
          const [u, v] = toClient(EYE, TARGET, FOV, [p.x + dx, 0.01, z + dz], w, h).map(Math.round);
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const k = (v * w + u) * 4;
          s += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; n++;
        }
        return n ? s / n : NaN;
      };
      read[p.id] = { mirror: luma(MIRROR, 0.08), away: luma(AWAY, 0.08) };
      console.log(`   ${p.id}: at the mirror point ${read[p.id].mirror.toFixed(1)}, away from it ${read[p.id].away.toFixed(1)}   (${shot})`);
    }
    if (read.metal && read.matte) {
      const { metal, matte } = read;
      if (SHADED) {
        note(Math.abs(metal.mirror - matte.mirror) < 6 && Math.abs(metal.away - matte.away) < 6,
          'Shaded keeps its Lambert: metal and matte read the same', `${metal.mirror.toFixed(1)} / ${matte.mirror.toFixed(1)}, ${metal.away.toFixed(1)} / ${matte.away.toFixed(1)}`);
      } else {
        note(metal.mirror > matte.mirror * 1.5 && metal.mirror > matte.mirror + 20, 'the polished metal shows the head\'s HIGHLIGHT at the mirror point',
          `${metal.mirror.toFixed(1)} vs matte ${matte.mirror.toFixed(1)}`);
        note(metal.away < matte.away * 0.6, 'and is darker than the matte plane away from it (a metal has no diffuse)',
          `${metal.away.toFixed(1)} vs matte ${matte.away.toFixed(1)}`);
        note(matte.away > 15, 'the matte plane is lit across its pool', `${matte.away.toFixed(1)}`);
      }
    }
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500);
    if (!KEEP && !failures.length) try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch { /* busy */ }
  }
  console.log('');
  console.log(failures.length ? `engine specular: ${failures.length} FAILED` : 'engine specular OK');
  process.exit(failures.length ? 1 : 0);
})();
