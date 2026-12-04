#!/usr/bin/env node
// D5d — THE PROJECTORS AS LIGHTS (plans/engine-d5-volumetrics-gobos.md). Rendered, no heads, no environment, haze 0.6:
// a projector at (0, 1.5, 4) looking down −Z (fov 40, 16:9) throws a picture — its LEFT half red, its RIGHT half green —
// onto a wall 3 m behind the origin (a cube wearing the surface, projected). In its frame, in front of the wall:
//   - a grey box (its own material, no content) on the picture's left: its face towards the projector RED, as lit;
//   - a second box behind it, in its SHADOW (the projector's depth map): dark — and a third beside that, on the
//     picture's right, in the open: green;
//   - the stage floor between the boxes and the wall: red on the left, green on the right;
//   - (a second run, haze 0.6) the beam in the air: lit in its frame, nothing above it.
// Its two strengths (scene3D): Projector beams 0 hides the beam in the air; Glow 0 against 3 — the bloom round the
// picture's bright edge on the wall, in the editor's look and the engine's alike.
// The surfaces are measured with the haze volume off: every view of a lit surface looks through the beam's own bright air.
// Before D5d a projector lit nothing but its target: the box, the floor and the air stayed dark.
//
//   node scripts/test-engine-projector-light.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-projector-light.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9391';
const WORK = path.join(os.tmpdir(), 'artlux-engine-projlight');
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



/** Column-major 4×4 product (three's layout). */
const mul4 = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const PEYE = [0, 1.5, 4];
/** The projector: three's PerspectiveCamera (fov 40, 16:9, 0.1…100) at PEYE looking down −Z — proj × viewInverse. */
function projView() {
  const f = 1 / Math.tan((40 * Math.PI / 180) / 2), a = 16 / 9, n = 0.1, fa = 100;
  const P = [f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
  const V = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -PEYE[0], -PEYE[1], -PEYE[2], 1];
  return mul4(P, V);
}

function buildProject(haze, look = {}) {
  const cube = path.join(WORK, 'cube.gltf');
  cubeGltf(cube, 0.3);
  const pic = new PNG({ width: 320, height: 180 });
  for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) { const k = (y * 320 + x) * 4; const left = x < 160;
    pic.data[k] = left ? 255 : 0; pic.data[k + 1] = left ? 0 : 255; pic.data[k + 2] = 0; pic.data[k + 3] = 255; }
  const picture = path.join(WORK, 'picture.png');
  fs.writeFileSync(picture, PNG.sync.write(pic));
  const file = path.join(WORK, `projlight-${haze}-${Object.values(look).join('-')}.artlux`);
  const model = (id, pos, scale, extra) => ({ id, name: id, kind: 'mesh', path: cube, position: pos, rotation: { x: 0, y: 0, z: 0 }, scale, visible: true, ...extra });
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [{ id: 'sP', name: 'Projected', x: 0.1, y: 0.1, width: 0.5, height: 0.28125, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: picture, opacity: 1 } }],
    fixtures: [], controllers: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        // The wall: a 12 m cube (wider than the projector's frame there — a frame wider than its target throws a
        // sliver of light past the edges for 60 m), its front face at z = −3.
        model('wall', { x: 0, y: 1.5, z: -9 }, 40, { surfaceId: 'sP', uvMode: 'projected', uvProjView: projView(), uvProjEye: PEYE }),
        // The boxes: 0.6 m, 1 m up — one 3.7 m from the projector on the picture's left, one behind it in its shadow,
        // one beside that on the right.
        model('box', { x: -0.6, y: 1.0, z: 0 }, 2, {}),
        model('shadowed', { x: -0.6, y: 1.0, z: -1.8 }, 2, {}),
        model('open', { x: 0.6, y: 1.0, z: -1.8 }, 2, {}),
      ],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
      trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: haze, ...look },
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
  // The surfaces, the haze volume off (Rendered keeps a haze of at least 0.35; no heads, so no cones): from behind and
  // above the projector, looking along its beam.
  await session(0.6, { ARTLUX_VIEW3D_VOLUME: '0' }, async (shoot) => {
    const at = await shoot([0, 3.2, 7], [0, 0.8, -1], 50, 'engine-projlight-surfaces.png');
    if (!at) return;
    const box = at([-0.6, 1.0, 0.301]);                                 // the front box's face towards the projector
    const sh = at([-0.6, 1.0, -1.499]), op = at([0.6, 1.0, -1.499]);    // the box in its shadow; the one in the open
    const fl = at([-1.0, 0.0, -1.0]), fr = at([1.0, 0.0, -1.0]);        // the floor in front of the wall
    console.log(`   front box ${f1(box)} · box in its shadow ${f1(sh)} · box in the open ${f1(op)} · floor left ${f1(fl)} · floor right ${f1(fr)}`);
    note(box[0] > 100 && box[0] > box[1] + 40, 'the box is LIT by the picture — red, the picture\'s left half', f1(box));
    note(op[1] > 100 && op[1] > op[0] + 40, 'the box on the right is lit green', f1(op));
    // The picture's light is its COLOUR over the room's neutral ambient (Rendered's environment lights every face grey):
    // the shadowed box's face takes a fraction of the red the front box's does.
    note(sh[0] - sh[1] < 0.25 * (box[0] - box[1]), 'the box behind the first is in its SHADOW — the projector\'s depth map', `red over green ${(sh[0] - sh[1]).toFixed(0)} vs the front box's ${(box[0] - box[1]).toFixed(0)}`);
    note(fl[0] > 15 && fl[0] > fl[1] + 6 && fr[1] > 15 && fr[1] > fr[0] + 6, 'the floor carries the picture — red on the left, green on the right', `${f1(fl)} · ${f1(fr)}`);
  });
  let beamOn = 0;   // the beam's R + G at Projector beams 1, for the 0 run
  // The beam in the haze, from the side: the air in its frame, 2 m out, against the air above the frame's top edge there.
  await session(0.6, {}, async (shoot) => {
    const at = await shoot([5, 2.2, 5.5], [-0.3, 1.0, -0.5], 55, 'engine-projlight-haze.png');
    if (!at) return;
    const ai = at([-0.8, 1.5, 2.0]), ao = at([-0.8, 2.8, 2.0]);
    console.log(`   air in the beam ${f1(ai)} · above it ${f1(ao)}`);
    beamOn = ai[0] + ai[1];
    note(ai[0] + ai[1] > ao[0] + ao[1] + 40, 'the projector\'s BEAM in the haze — lit in its frame, dark above it', `${f1(ai)} vs ${f1(ao)}`);
  });
  // Projector beams 0: the same air, no beam (the scene's "Projector beams" strength).
  await session(0.6, {}, async (shoot) => {
    const at = await shoot([5, 2.2, 5.5], [-0.3, 1.0, -0.5], 55, 'engine-projlight-nobeam.png');
    if (!at) return;
    const ai = at([-0.8, 1.5, 2.0]), ao = at([-0.8, 2.8, 2.0]);
    console.log(`   Projector beams 0: air in the beam ${f1(ai)} · above it ${f1(ao)}`);
    // What is left is the room's own faint haze (the D5c build reads the same 10 there, with no projector light at all).
    note(ai[0] + ai[1] < 0.1 * beamOn, 'Projector beams 0 — no beam in the air', `${f1(ai)} vs ${beamOn.toFixed(0)} (R + G) at 1`);
  }, { projectorBeams: 0 });
  // Glow: the wall 0.2 m above the picture's top edge (the frame's top is 4.05 m up there), bloom on, glow 0 then 3.
  const glowAt = {};
  for (const g of [0, 3]) {
    await session(0.6, { ARTLUX_VIEW3D_VOLUME: '0', ARTLUX_VIEW3D_BLOOM: '1' }, async (shoot) => {
      const at = await shoot([0, 3.2, 7], [0, 0.8, -1], 50, `engine-projlight-glow${g}.png`);
      if (at) glowAt[g] = at([-1.5, 4.25, -2.999]);
    }, { glowStrength: g });
  }
  if (glowAt[0] && glowAt[3]) {
    console.log(`   above the picture's edge: Glow 0 ${f1(glowAt[0])} · Glow 3 ${f1(glowAt[3])}`);
    // The brightest channel (the picture's colour decides which; V1's glare threshold falls as Glow rises).
    note(Math.max(...glowAt[3]) > Math.max(...glowAt[0]) + 6, 'Glow 3 spreads the picture\'s light past its edge — Glow 0 does not', `${f1(glowAt[3])} vs ${f1(glowAt[0])}`);
  }
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine projector light: ${failures.length} FAILED` : 'engine projector light: all passed');
  process.exit(failures.length ? 1 : 0);
})();
