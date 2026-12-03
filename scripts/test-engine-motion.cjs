#!/usr/bin/env node
// R3-1 — MOTION VECTORS (engine motion.rs, plans/engine-r-pathtracing-dlss.md): what DLSS reads. Rendered, the deferred
// frame; ARTLUX_VIEW3D_MV_PROBE reads the vector of one pixel back and logs it. The camera moves 0.4 m sideways between
// two frames: the vector at the probe (a floor pixel) must be where that floor point was in the previous frame minus
// where it is now, in pixels — computed here from the same camera model (toClient) — within 0.05 px; the next frame
// drawn with the camera still (the 250 ms redraw) must log a zero vector. Run with the jitter off and ON: the vectors
// exclude the jitter (Streamline's motionVectorsJittered false), so both runs give the same vector.
//
//   node scripts/test-engine-motion.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-motion.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9396';
const WORK = path.join(os.tmpdir(), 'artlux-engine-motion');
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
  const file = path.join(WORK, `motion-${Object.values(look).join('-') || 'base'}.artlux`);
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
  // `--packaged` may name Electron itself (node_modules/electron/dist/electron.exe): this tree's build (out/, the engine
  // from engine/target/release) — an installed ArtLux Dev is left alone.
  const asElectron = /electron\.exe$/i.test(EXE);
  const child = spawn(EXE, [...(asElectron ? ['.'] : []), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log], ...(asElectron ? { cwd: path.resolve(__dirname, '..') } : {}) });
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


/** Rendered's floor: 3 mm under the grid (view3d.rs FLOOR_M). */
const FLOOR_Y = -0.003;
/** The floor point the camera sees at client pixel `px` (a pixel's CENTRE is i + 0.5): Newton on toClient. */
/** motion.rs `jitter(n)`: frame n's offset in pixels — Halton (2, 3), a cycle of 32, each axis in [−0.5, 0.5). */
function jitterOf(n) {
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const i = (n % 32) + 1;
  return [halton(i, 2) - 0.5, halton(i, 3) - 0.5];
}
function floorAt(eye, target, fov, px, w, h) {
  let p = [0, FLOOR_Y, 0];
  for (let it = 0; it < 50; it++) {
    const f = toClient(eye, target, fov, p, w, h);
    const e = [f[0] - px[0], f[1] - px[1]];
    if (Math.hypot(...e) < 1e-6) break;
    const d = 1e-4;
    const fx = toClient(eye, target, fov, [p[0] + d, FLOOR_Y, p[2]], w, h), fz = toClient(eye, target, fov, [p[0], FLOOR_Y, p[2] + d], w, h);
    const J = [[(fx[0] - f[0]) / d, (fz[0] - f[0]) / d], [(fx[1] - f[1]) / d, (fz[1] - f[1]) / d]];
    const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
    p = [p[0] - (J[1][1] * e[0] - J[0][1] * e[1]) / det, FLOOR_Y, p[2] - (-J[1][0] * e[0] + J[0][0] * e[1]) / det];
  }
  return p;
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const A = { eye: [0, 3, 8], target: [0, 0.5, 0], fov: 50 };
  const B = { eye: [0.4, 3, 8], target: [0.4, 0.5, 0], fov: 50 };
  const got = {};
  for (const jit of ['0', '1']) {
    // DLSS off: it turns the jitter on, and this run sets the jitter itself (a jittered pixel's floor point moves by a
    // slightly different amount — the 'off' run would not be).
    await session(0.35, { ARTLUX_VIEW3D_MV_PROBE: PROBE.join(','), ARTLUX_VIEW3D_JITTER: jit, ARTLUX_VIEW3D_VOLUME: '0', ARTLUX_VIEW3D_DLSS: 'off' }, async (shoot, page, logf) => {
      const at = await shoot(A.eye, A.target, A.fov, `motion-a-${jit}.png`);
      if (!at) return;
      const img = PNG.sync.read(fs.readFileSync(path.join(WORK, `motion-a-${jit}.png`)));
      const [w, h] = [img.width, img.height];
      const mark = fs.readFileSync(logf, 'utf8').length;
      await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), B.eye, B.target, B.fov);
      await sleep(2500);
      const lines = fs.readFileSync(logf, 'utf8').slice(mark).split(/\r?\n/).map((l) => l.match(/mv probe \(\d+, \d+\): (-?[\d.]+) (-?[\d.]+) \(frame (\d+)\)/)).filter(Boolean).map((m) => [+m[1], +m[2], +m[3]]);
      const centre = [PROBE[0] + 0.5, PROBE[1] + 0.5];
      const moved = lines.find((l) => Math.hypot(l[0], l[1]) > 1);
      // The floor point the pixel SHOWS: with the jitter on, the one at the pixel's centre + that frame's offset (motion.rs
      // jitter(n): Halton 2, 3 over 32 — the engine's convention, measured: R4-4, 2026-11-30). The vector is that point's
      // move. Expected at the centre instead, the right answer drifted by up to 0.07 px with the phase the move landed on
      // — R4-4's longer shader compile drew one frame fewer before it (frame 37, not 38) and failed a 0.05 px check.
      // The probe's frame label is the readback's and can sit one frame from the vector it reports (seen: the suite's run
      // read frame 37's phase labelled 36): the expected move is taken at the labelled frame's jitter OR a neighbour's —
      // still 0.05 px, so a vector that kept the jitter (up to 0.5 px off) fails as before.
      const wantAt = (fr) => {
        const j = jit === '1' ? jitterOf(fr) : [0, 0];
        const P = floorAt(B.eye, B.target, B.fov, [centre[0] + j[0], centre[1] + j[1]], w, h);
        const pa = toClient(A.eye, A.target, A.fov, P, w, h), pb = toClient(B.eye, B.target, B.fov, P, w, h);
        return [pa[0] - pb[0], pa[1] - pb[1]];
      };
      const cands = moved ? (jit === '1' ? [moved[2], moved[2] - 1, moved[2] + 1] : [moved[2]]).map(wantAt) : [wantAt(0)];
      const want = moved ? cands.reduce((best, c) => (Math.hypot(moved[0] - c[0], moved[1] - c[1]) < Math.hypot(moved[0] - best[0], moved[1] - best[1]) ? c : best)) : cands[0];
      const still = lines.find((l) => moved && l[2] > moved[2] && Math.hypot(l[0], l[1]) < 0.01);
      console.log(`   jitter ${jit === '1' ? 'ON ' : 'off'}: window ${w}×${h}; the floor at the probe moved ${want.map((x) => x.toFixed(3)).join(', ')} px (expected); the engine's vector ${moved ? moved.slice(0, 2).map((x) => x.toFixed(3)).join(', ') : 'none'} (frame ${moved?.[2]}); then ${still ? 'zero (frame ' + still[2] + ')' : 'no zero line'}`);
      note(!!moved && Math.hypot(moved[0] - want[0], moved[1] - want[1]) < 0.05, `the vector is the floor point's move between frames (jitter ${jit === '1' ? 'on' : 'off'})`, moved ? `${moved[0].toFixed(3)}, ${moved[1].toFixed(3)} vs ${want[0].toFixed(3)}, ${want[1].toFixed(3)}` : 'no probe line');
      note(!!still, `the camera still: a zero vector (jitter ${jit === '1' ? 'on' : 'off'})`);
      got[jit] = moved;
    }, { jitter: jit });
  }
  if (got['0'] && got['1']) // A jittered pixel shows a floor point a fraction of a pixel away, whose move differs by up to
  // ~0.07 px with the jitter's phase (measured over the 32 phases), plus an RG16F step (0.03125) — 0.035 was phase luck
  // (the leaves change drew a frame fewer before the move: 60.438 against 60.375). A vector that KEPT the jitter is up
  // to 0.5 px off: 0.1 still catches it.
  note(Math.hypot(got['0'][0] - got['1'][0], got['0'][1] - got['1'][1]) < 0.1, 'the vectors exclude the jitter — the same with it on', `${got['1'][0].toFixed(3)}, ${got['1'][1].toFixed(3)} (off: ${got['0'][0].toFixed(3)})`);
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine motion: ${failures.length} FAILED` : 'engine motion: all passed');
  process.exit(failures.length ? 1 : 0);
})();
