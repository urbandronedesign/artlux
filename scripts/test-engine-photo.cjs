#!/usr/bin/env node
// R2-1/R2-2 — PHOTO MODE (engine view3d.rs fs_path; plans/engine-r-pathtracing-dlss.md): with the project's Refine when still
// (scene3D.refineStill — the 3D panel's switch) a view still
// for 0.3 s is refined by a path tracer — the G-buffer's hit, then paths of up to 3 bounces through the pools and
// records, a sample a frame averaged — and anything that moves ends it at once. The bounce test's scene (a white slab
// lit by one wash, a white wall the cone misses), beams off. Two runs: the real-time look (Ray Reconstruction) and photo
// mode. Photo mode must start; converge (the grain on the floor between the pool and the wall falls, the picture then
// holds); keep the directly lit pool at the real-time look's brightness (±10 %); give the wall at least the real-time
// single bounce; and, the camera moved, end at once (its log) with the picture the real-time look again. R2-2: the panel
// hears its progress, and Save still (the panel's call; ARTLUX_VIEW3D_SAVE_TO for the dialog) writes the window's picture.
//
//   node scripts/test-engine-photo.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-photo.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9406';
const WORK = path.join(os.tmpdir(), 'artlux-engine-photo');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A box `sx × sy × sz` m centred on its origin, as an embedded glTF of one rough, non-metal colour. */
function boxGltf(file, [sx, sy, sz], color) {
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
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: 1 } }],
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


function buildProject(tag, refine) {
  const slab = path.join(WORK, 'slab.gltf'), wall = path.join(WORK, 'wall.gltf');
  boxGltf(slab, [6, 0.1, 6], [0.8, 0.8, 0.8]);
  boxGltf(wall, [0.1, 3, 6], [0.8, 0.8, 0.8]);
  const file = path.join(WORK, `photo-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 0.5, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 1.2, y: 4, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        { id: 'slab', name: 'Slab', kind: 'mesh', path: slab, position: { x: 0, y: 0.05, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
        { id: 'wall', name: 'Wall', kind: 'mesh', path: wall, position: { x: -3.05, y: 1.6, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0, refineStill: !!refine },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

/** GRAIN over a floor rectangle (world corners): the mean second difference of the luminance (a smooth gradient ~0). */
function grain(img, eye, target, fov, lo, hi) {
  const a = toClient(eye, target, fov, lo, img.width, img.height), b = toClient(eye, target, fov, hi, img.width, img.height);
  const x0 = Math.max(3, Math.round(Math.min(a[0], b[0]))), x1 = Math.min(img.width - 3, Math.round(Math.max(a[0], b[0])));
  const y0 = Math.max(3, Math.round(Math.min(a[1], b[1]))), y1 = Math.min(img.height - 3, Math.round(Math.max(a[1], b[1])));
  const L = (x, y) => { const k = (y * img.width + x) * 4; return 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; };
  let g = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    g += (Math.abs(L(x, y) - (L(x - 1, y) + L(x + 1, y)) / 2) + Math.abs(L(x, y) - (L(x, y - 1) + L(x, y + 1)) / 2)) / 2; n++;
  }
  return n ? g / n : NaN;
}

const FOV = 50;
const A = { eye: [5.5, 2.4, 0], target: [-3, 1.2, 0] };
const B = { eye: [5.0, 2.8, 1.5], target: [-3, 1.0, -0.4] };
const WALL = [[-2.99, 0.7, 0.9], [-2.99, 0.7, -0.9], [-2.99, 1.2, 0]];
const POOL = [[1.2, 0.1, 0.7], [1.2, 0.1, -0.7]];
// The floor between the pool and the wall (lit by bounces and the room — where a path's noise shows).
const BAND = [[-2.4, 0.1, 1.6], [-0.4, 0.1, -1.6]];

async function run(tag, extra, photo) {
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const project = buildProject(tag, photo);
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1', ARTLUX_VIEW3D_SAVE_TO: path.join(WORK, `saved-${tag}.png`) }, extra);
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
    // R2-2: photo mode's progress, as the 3D panel hears it.
    await page.evaluate(() => { window.__photo = []; window.artlux.onNativeEngineView3dPhoto?.((p) => window.__photo.push(p)); });
    await cam(A);
    for (let i = 0; i < 30 && !/3D view loaded .*wall\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(1000); await cam(A);
    const shot = (name) => { const f = path.join(WORK, `photo-${tag}-${name}.png`); const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture ${name}: ${c}`); return read(f); };
    const measure = (img, v) => {
      const avg = (pts) => { const c = pts.map((p) => patch(img, v.eye, v.target, FOV, p)); return [0, 1, 2].map((i) => c.reduce((s, x) => s + x[i], 0) / c.length); };
      return { wall: lumOf(avg(WALL)), pool: lumOf(avg(POOL)), grain: grain(img, v.eye, v.target, FOV, ...BAND) };
    };
    out = {};
    if (photo) {
      await sleep(900);                       // still 0.3 s → refining; ~0.6 s of samples
      const early = shot('early');
      await sleep(12000);
      const late = shot('late');
      await sleep(1500);
      const late2 = shot('late2');
      out.early = measure(early, A); out.late = measure(late, A); out.settle = diff(late, late2); out.lateImg = late;
      // R2-2: Save still, as the panel's button does it (ARTLUX_VIEW3D_SAVE_TO stands in for the dialog).
      out.save = await page.evaluate(() => window.artlux.nativeEngineView3dSave?.());
      const f = path.join(WORK, `saved-${tag}.png`);
      out.savedImg = fs.existsSync(f) ? read(f) : null;
      out.progress = await page.evaluate(() => window.__photo);
      // Moving ends it: B, captured 150 ms after.
      await cam(B);
      await sleep(150);
      const moved = shot('moved');
      out.moved = moved;
      await sleep(500);
    } else {
      await sleep(7000);
      const a = shot('a');
      out.rt = measure(a, A); out.rtImg = a;
      await cam(B);
      await sleep(4000);
      out.rtB = shot('b');
    }
    const lg = fs.readFileSync(logf, 'utf8');
    out.started = /3D view photo: refining/.test(lg);
    // The LAST end: the test sets the camera again once the venue loads (an earlier, short refinement ends there).
    const ends = [...lg.matchAll(/3D view photo: ended after (\d+) samples \(([^)]*)\)/g)];
    out.ended = ends.length ? ends[ends.length - 1][1] : undefined;
    out.secs = +((lg.match(/3D view photo: \d+ samples in ([\d.]+) s/) || [])[1]);
    out.why = ends.length ? ends[ends.length - 1][2] : '';
    const f = (m) => m ? `wall ${m.wall.toFixed(1)}, pool ${m.pool.toFixed(1)}, grain ${m.grain.toFixed(2)}` : '-';
    if (photo) console.log(`   ${tag}: early ${f(out.early)}; late ${f(out.late)}; settled |Δ| ${out.settle.toFixed(2)}; refining ${out.started}, ended after ${out.ended} samples`);
    else console.log(`   ${tag}: ${f(out.rt)}`);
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
  const rt = await run('real-time', {}, false);
  const ph = await run('photo', {}, true);
  if (rt && ph && rt.rt && ph.late) {
    note(ph.started, 'the project’s Refine when still starts refining a still view (photo mode)');
    const pr = ph.progress || [];
    const most = Math.max(0, ...pr.filter((x) => x.state === 'refining' || x.state === 'done').map((x) => x.samples));
    note(pr.some((x) => x.state === 'refining') && most >= 64, 'the 3D panel hears the progress (refining, samples so far)', `${pr.length} messages, up to ${most} samples`);
    note(!!ph.save?.ok && !!ph.savedImg && ph.savedImg.width === ph.lateImg.width && ph.savedImg.height === ph.lateImg.height,
      'Save still writes the window’s picture as a PNG at its size', ph.save?.ok ? `${ph.save.path} ${ph.savedImg?.width}×${ph.savedImg?.height}` : `${ph.save?.error ?? 'no answer'}`);
    if (ph.savedImg) { const ds = diff(ph.savedImg, ph.lateImg); note(ds < 3, '… and it is the refined picture', `mean |Δ| ${ds.toFixed(2)} from the window`); }
    // (One sample a frame, unaveraged, measured 13.8 — R2-1's mutant; R2-3 refines so fast the 0.9 s capture is settled.)
    // T4 (plans/engine-t-transmission.md): the path's bounces past the first had re-found the FIRST bounce's surface (one
    // ray query re-initialised round the loop kept its first answer in the HLSL naga writes) — every later vertex was lit
    // at a point off the surfaces, smooth and wrong. Each trace has its own query now: the same means (pool 228.1 vs 228.0,
    // wall 116.2 vs 117.3) and real interreflections — a noisier sample, settling at ~1.4 after 1024 (was 0.45–0.52).
    // Converged: far below one sample's grain, and settled (the next check).
    note(ph.late.grain < 2.0, 'it converges: the floor\'s grain is the settled picture\'s', `grain ${ph.early.grain.toFixed(2)} at 0.9 s, ${ph.late.grain.toFixed(2)} later (one sample alone: ~13.8)`);
    note(Number.isFinite(ph.secs) && ph.secs < 4, 'R2-3: 1024 samples in a few seconds (several paths a pixel a frame)', `${ph.secs} s`);
    note(ph.settle < 0.5, 'and settles (the refined picture holds)', `mean |Δ| ${ph.settle.toFixed(2)}`);
    note(Math.abs(ph.late.pool / rt.rt.pool - 1) < 0.1, 'the pool lit directly is the real-time look\'s (the same lights, the same materials)', `${ph.late.pool.toFixed(1)} vs ${rt.rt.pool.toFixed(1)}`);
    note(ph.late.wall >= rt.rt.wall * 0.97, 'the wall gets at least the real-time single bounce (paths bounce more)', `${ph.late.wall.toFixed(1)} vs ${rt.rt.wall.toFixed(1)}`);
    note(!!ph.ended && +ph.ended > 50 && /the camera/.test(ph.why), 'moving the camera ends it at once (the log names the camera)', `ended after ${ph.ended} samples (${ph.why})`);
    const dm = diff(ph.moved, rt.rtB);
    note(dm < 6, '… and the picture is the real-time look again', `mean |Δ| ${dm.toFixed(2)} from the real-time frame at the new view`);
  } else note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine photo: ${failures.length} FAILED` : 'engine photo: all passed');
  process.exit(failures.length ? 1 : 0);
})();
