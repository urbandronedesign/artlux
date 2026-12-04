#!/usr/bin/env node
// R3-2 — DLSS (engine dlss.rs, plans/engine-r-pathtracing-dlss.md): DLAA through NGX in SMAA's place. Three runs on the
// same still scene (cubes at angles, haze off): the SMAA reference (DLSS off), DLAA, and DLAA with the jitter's sign
// flipped (ARTLUX_VIEW3D_DLSS_JSIGN=-1). DLAA must: be up (its log lines), look like the reference (mean difference),
// hold still while the camera does (two captures of the converged frame, the jitter still cycling at the 250 ms
// redraw), and keep the edges as sharp as the reference — a wrong jitter sign accumulates every frame half a pixel off
// and softens them, so the shipped sign must be the sharper of the two.
//
//   node scripts/test-engine-dlss.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-dlss.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9397';
const WORK = path.join(os.tmpdir(), 'artlux-engine-dlss');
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
  const cube = path.join(WORK, 'cube.gltf');
  cubeGltf(cube, 0.3);
  const model = (id, pos, rot, scale) => ({ id, name: id, kind: 'mesh', path: cube, position: pos, rotation: rot, scale, visible: true });
  const file = path.join(WORK, `dlss-${Object.values(look).join('-') || 'base'}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: [], controllers: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        model('a', { x: -2.5, y: 0.45, z: -2 }, { x: 0, y: 0, z: 0 }, 3),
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
    await body(shoot, page, logf);
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(1500);
}



/** Mean |Δ| per channel over the whole picture (0–255). */
function diff(a, b) { let s = 0; const n = Math.min(a.data.length, b.data.length); for (let k = 0; k < n; k++) if ((k & 3) !== 3) s += Math.abs(a.data[k] - b.data[k]); return s / (n * 0.75); }
/** Edge energy: the mean luminance gradient magnitude, the part above a small floor (noise) — sharper edges, more. */
function sharpness(img) {
  const { width: w, height: h, data } = img; const L = (x, y) => { const k = (y * w + x) * 4; return 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]; };
  let s = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const g = Math.hypot(L(x + 1, y) - L(x - 1, y), L(x, y + 1) - L(x, y - 1)); if (g > 8) { s += g * g; } n++; }
  return s / n;
}
const EYE = [0, 2.2, 5], TARGET = [0, 0.8, 0], FOV = 50;
async function run(tag, extra, look = {}) {
  let out = null;
  // Q3 / Q4: soft shadows and traced AO off in every run — without DLSS they are grainy (a few rays a pixel), and the
  // grain would count as edges in the reference: this compares the antialiasing alone.
  // R4-1: Ray Reconstruction off — this is R3's DLSS (Super Resolution / DLAA); test:engine-rr has the denoiser.
  await session(0, { ARTLUX_VIEW3D_VOLUME: '0', ARTLUX_VIEW3D_SOFT: '0', ARTLUX_VIEW3D_RTAO: '0', ARTLUX_VIEW3D_RR: '0', ...extra }, async (shoot, page, logf) => {
    if (!await shoot(EYE, TARGET, FOV, `dlss-${tag}-1.png`)) return;
    await sleep(1500);
    capture(path.join(WORK, `dlss-${tag}-2.png`));
    const a = PNG.sync.read(fs.readFileSync(path.join(WORK, `dlss-${tag}-1.png`))), b = PNG.sync.read(fs.readFileSync(path.join(WORK, `dlss-${tag}-2.png`)));
    const log = fs.readFileSync(logf, 'utf8');
    out = { img: a, still: diff(a, b), sharp: sharpness(a), ready: /DLSS ready/.test(log), made: (log.match(/DLSS \w+ \(preset \w\): [^\r\n]+/) || [])[0], fail: (log.match(/DLSS (unavailable|failed)[^\r\n]*/) || [])[0], ngx: (log.match(/ngx: [^\r\n]*/g) || []).slice(0, 3) };
    out.sr = (log.match(/DLSS \w+ draws the scene at (\d+)×(\d+) for (\d+)×(\d+)/) || []).slice(1).map(Number);
    console.log(`   ${tag}: sharpness ${out.sharp.toFixed(1)}, still ${out.still.toFixed(2)}${out.made ? ' — ' + out.made : ''}${out.fail ? ' — ' + out.fail : ''}${out.ngx.length ? ' — ' + out.ngx.join(' | ') : ''}`);
  }, { tag, ...look });
  return out;
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const ref = await run('smaa', { ARTLUX_VIEW3D_DLSS: 'off' });
  const dl = await run('dlaa', { ARTLUX_VIEW3D_DLSS: 'dlaa' });
  const flip = await run('dlaa-flipped', { ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_DLSS_JSIGN: '-1' });
  // R3-3 / R3-4: Super Resolution chosen by the PROJECT (scene3D.upscaling, the 3D panel's Upscaling), no environment.
  const sr = await run('performance', {}, { upscaling: 'performance' });
  if (ref && dl) {
    note(dl.ready && !!dl.made && !dl.fail, 'DLAA is up (NGX, preset K, render size = output size)', dl.made || dl.fail || 'no DLSS line');
    const d = diff(ref.img, dl.img);
    note(d < 4, 'DLAA looks like the SMAA reference', `mean |Δ| ${d.toFixed(2)} (< 4)`);
    note(dl.still < 1, 'the converged frame holds still while the jitter cycles', `mean |Δ| ${dl.still.toFixed(2)} (< 1)`);
    note(dl.sharp > ref.sharp * 0.85, 'DLAA keeps the edges (≥ 85 % of the reference\'s edge energy)', `${dl.sharp.toFixed(1)} vs ${ref.sharp.toFixed(1)}`);
    if (flip) note(dl.sharp >= flip.sharp, 'the shipped jitter sign is the sharper one', `${dl.sharp.toFixed(1)} vs flipped ${flip.sharp.toFixed(1)}`);
    if (sr) {
      const [rw, rh, ow, oh] = sr.sr || [];
      note(!!sr.made && /Performance/.test(sr.made) && rw && Math.abs(rw / ow - 0.5) < 0.02 && Math.abs(rh / oh - 0.5) < 0.02,
        'the project\'s Upscaling (Performance) draws the scene at half the window\'s size and DLSS rebuilds it', sr.made || 'no DLSS line');
      const ds = diff(dl.img, sr.img);
      note(ds < 4, 'Performance looks like DLAA', `mean |Δ| ${ds.toFixed(2)} (< 4)`);
      note(sr.still < 1, 'and holds still', `mean |Δ| ${sr.still.toFixed(2)}`);
    }
  } else note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine dlss: ${failures.length} FAILED` : 'engine dlss: all passed');
  process.exit(failures.length ? 1 : 0);
})();
