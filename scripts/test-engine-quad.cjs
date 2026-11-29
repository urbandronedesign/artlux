#!/usr/bin/env node
// D4d-1 — THE FOUR VIEWS in the engine's 3D window (plans/engine-d4-beams-views.md § D4d): the editor's layout
// (Top / Perspective / Front / Right, Ctrl+Alt+Q) followed by the engine window.
//
//   node scripts/test-engine-quad.cjs --packaged <ArtLux.exe> [--keep]
//
// Two small glowing cubes (magenta, cyan — no other ink in the frame is either; the grid is off) and no lights. The
// engine window opens at a known perspective camera and is captured as ONE view; the editor's header then flips to
// four views and the window must:
//   - say it framed its flat panes on the venue — the cubes' bounds' centre (MultiView: the models' bounding sphere);
//   - draw the 1 px dividers between the four panes;
//   - put each cube where each pane's camera puts it: Top / Front / Right orthographic about that centre at the logged
//     zoom (css px a metre × the window's device pixel ratio), Perspective the same camera in its quarter — ±3 px;
// and, the editor flipped back, draw the one view again exactly as before.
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
if (!EXE) { console.error('usage: node scripts/test-engine-quad.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9386';
const WORK = path.join(os.tmpdir(), 'artlux-engine-quad');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A glowing cube glTF, side `a`, centred on its origin: black, emissive `e`. */
function cubeGltf(file, a, e) {
  const h = a / 2, pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, v] of faces) {
    const b = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      // corner = n·h + u·su·h + v·sv·h; CCW seen from outside (u × v = n for these frames)
      for (let k = 0; k < 3; k++) pos.push(n[k] * h + u[k] * su * h + v[k] * sv * h);
      nrm.push(...n);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ doubleSided: true, emissiveFactor: e, pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: pos.length / 3, type: 'VEC3', min: [-h, -h, -h], max: [h, h, h] },
      { bufferView: 1, componentType: 5126, count: nrm.length / 3, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: idx.length, type: 'SCALAR' }],
  }));
}

const A = 0.3;
const CUBES = [{ id: 'mag', at: [2, 1, -1], e: [1, 0, 1], is: (r, g, b) => r > 150 && b > 150 && g < 90 },
  { id: 'cyan', at: [-1.5, 0.5, 1.5], e: [0, 1, 1], is: (r, g, b) => g > 150 && b > 150 && r < 90 }];
function buildProject() {
  const models = CUBES.map((c) => {
    const f = path.join(WORK, `${c.id}.gltf`);
    cubeGltf(f, A, c.e);
    return { id: c.id, name: c.id, kind: 'mesh', path: f, position: { x: c.at[0], y: c.at[1], z: c.at[2] }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true };
  });
  const file = path.join(WORK, 'quad.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: [], controllers: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models, lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
      trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0 },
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

const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** view3d.rs Cam: a world point → pixels of a w × h view. */
function persp(eye, target, fov, p, w, h) {
  const f = norm(sub(target, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), v = sub(p, eye);
  const z = dot(v, f), t = Math.tan((fov * Math.PI / 180) / 2);
  return [((dot(v, r) / z / t / (w / h)) + 1) / 2 * w, (1 - dot(v, u) / z / t) / 2 * h];
}
/** view3d.rs pane_rect / QUAD_PANES and ORTHO_VIEWS' screen axes (right, up) for the flat panes. */
const paneRect = (c, r, w, h) => { const w0 = Math.floor(w / 2), h0 = Math.floor(h / 2); return [c ? w0 : 0, r ? h0 : 0, c ? w - w0 : w0, r ? h - h0 : h0]; };
const PANES = [{ id: 'top', c: 0, r: 0, right: [1, 0, 0], up: [0, 0, -1] }, { id: 'persp', c: 1, r: 0 },
  { id: 'front', c: 0, r: 1, right: [1, 0, 0], up: [0, 1, 0] }, { id: 'right', c: 1, r: 1, right: [0, 0, -1], up: [0, 1, 0] }];

/** The centroid of the pixels `is` accepts within `rad` px of (x, y). */
function find(img, x, y, rad, is) {
  let sx = 0, sy = 0, n = 0;
  for (let v = Math.max(0, Math.round(y - rad)); v < Math.min(img.height, Math.round(y + rad)); v++) {
    for (let u = Math.max(0, Math.round(x - rad)); u < Math.min(img.width, Math.round(x + rad)); u++) {
      const k = (v * img.width + u) * 4;
      if (is(img.data[k], img.data[k + 1], img.data[k + 2])) { sx += u; sy += v; n++; }
    }
  }
  return n ? [sx / n, sy / n, n] : null;
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const project = buildProject();
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED;
  const child = spawn(EXE, [`--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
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
    note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'opened the engine window');
    await sleep(4000);
    const EYE = [6, 5, 9], TARGET = [0.25, 0.75, 0.25], FOV = 50;
    await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
    await sleep(4000);
    const one = path.join(WORK, 'one-view.png');
    note(capture(one).startsWith('OK'), 'captured the one view');

    const flip = () => page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^(Four views|Back to one view)/.test(x.getAttribute('title') || '')); b?.click(); return b ? b.getAttribute('title') : null; });
    note(/^Four views/.test(await flip() || ''), 'the editor flipped to four views');
    let framed = null;
    for (let i = 0; i < 30 && !framed; i++) { await sleep(500); framed = /flat panes framed on the venue \(centre \[([-\d.]+), ([-\d.]+), ([-\d.]+)\], radius ([\d.]+) m, zoom ([\d.]+) px\/m\)/.exec(fs.readFileSync(logf, 'utf8')); }
    note(!!framed, 'the engine framed its flat panes on the venue', framed ? framed[0].replace(/^.*framed on the venue /, '') : 'no line');
    await sleep(1500);
    const four = path.join(WORK, 'four-views.png');
    const cap = capture(four);
    note(cap.startsWith('OK'), 'captured the four views', cap);
    if (framed && cap.startsWith('OK')) {
      const centre = [+framed[1], +framed[2], +framed[3]], zoom = +framed[5];
      // The cubes' bounds: each A wide about its position.
      const lo = [0, 1, 2].map((k) => Math.min(...CUBES.map((c) => c.at[k] - A / 2))), hi = [0, 1, 2].map((k) => Math.max(...CUBES.map((c) => c.at[k] + A / 2)));
      const want = lo.map((x, k) => (x + hi[k]) / 2);
      note(want.every((x, k) => Math.abs(x - centre[k]) < 0.02), 'centred on the cubes\' bounds', `[${centre}] vs [${want.map((x) => x.toFixed(2))}]`);
      const img = PNG.sync.read(fs.readFileSync(four));
      const { width: w, height: h } = img;
      // The dividers: the middle column and row are the divider ink (line-2 #383838) almost everywhere.
      const ink = (u, v) => img.data[(v * w + u) * 4 + 1];
      let col = 0, row = 0, nc = 0, nr = 0;
      for (let v = 40; v < h - 40; v += 3) { col += Math.abs(ink(Math.floor(w / 2), v) - 0x38) < 8 ? 1 : 0; nc++; }
      for (let u = 120; u < w - 40; u += 3) { if (Math.abs(u - w / 2) < 30) continue; row += Math.abs(ink(u, Math.floor(h / 2)) - 0x38) < 8 ? 1 : 0; nr++; }
      note(col / nc > 0.9 && row / nr > 0.9, 'the dividers are drawn between the panes', `${(100 * col / nc).toFixed(0)} % / ${(100 * row / nr).toFixed(0)} % of the middle column / row`);
      const dpr = await page.evaluate(() => window.devicePixelRatio || 1);
      for (const p of PANES) {
        const [x0, y0, pw, ph] = paneRect(p.c, p.r, w, h);
        for (const c of CUBES) {
          let at;
          if (p.right) {
            const d = sub(c.at, centre), k = zoom * dpr;
            at = [x0 + pw / 2 + dot(d, p.right) * k, y0 + ph / 2 - dot(d, p.up) * k];
          } else {
            const [u, v] = persp(EYE, TARGET, FOV, c.at, pw, ph);
            at = [x0 + u, y0 + v];
          }
          const got = find(img, at[0], at[1], 40, c.is);
          const err = got ? Math.hypot(got[0] - at[0], got[1] - at[1]) : Infinity;
          note(err <= 3, `${p.id}: the ${c.id} cube where the pane's camera puts it`, got ? `at ${got[0].toFixed(1)}, ${got[1].toFixed(1)} (${got[2]} px) — want ${at[0].toFixed(1)}, ${at[1].toFixed(1)}, off ${err.toFixed(1)} px` : `none within 40 px of ${at.map((x) => x.toFixed(0))}`);
        }
      }
      console.log(`   screenshot: ${four}`);
    }

    note(/^Back to one view/.test(await flip() || ''), 'the editor back to one view');
    await sleep(3000);
    const again = path.join(WORK, 'one-view-again.png');
    if (capture(again).startsWith('OK')) {
      const a = PNG.sync.read(fs.readFileSync(one)), b = PNG.sync.read(fs.readFileSync(again));
      let d = 0, big = 0;
      if (a.width === b.width && a.height === b.height) {
        for (let i = 0; i < a.data.length; i += 4) { const e = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); d += e; if (e > 24) big++; }
      }
      const mean = d / (a.width * a.height * 3);
      note(a.width === b.width && mean < 0.5 && big < 50, 'back to one view: drawn as before', `mean ${mean.toFixed(3)} levels, ${big} px differ by more than 8`);
    }
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine four views: ${failures.length} FAILED` : 'engine four views: all passed');
  process.exit(failures.length ? 1 : 0);
})();
