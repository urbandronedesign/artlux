#!/usr/bin/env node
// D3b-1 — GLASS AND FACES, part one: glTF's alphaMode MASK and doubleSided in the engine's Rendered look
// (plans/engine-d3-shadows.md D3b).
//
//   node scripts/test-engine-faces.cjs --packaged <ArtLux.exe> [--forward] [--keep]   (--forward: ARTLUX_VIEW3D_DEFERRED=0)
//
// One wash 5 m up, straight down. 1 m under it a 0.4 m DOUBLE-sided quad whose alpha is a 2 × 2 checker, MASK at
// 0.5 (GLTFLoader's alphaTest): its shadow on the floor (5 × larger) must be a checker too — two quadrants dark, two
// lit through the holes. (Double-sided: three draws a single-sided material's shadow from its BACK faces, so a flat
// single-sided quad lit from its front casts nothing — in the editor and here.) Beside it, two SINGLE-sided glowing
// panels: one facing the camera (drawn) and one facing away (culled — three's FrontSide). ARTLUX_VIEW3D_BEAMS=0.
// D3b-2: a tinted GLASS pane (BLEND, alpha 0.4, blue, double-sided) half in front of the facing panel: through it the
// panel is dimmer and still there (blended over it — GLTFLoader's transparent, NormalBlending; alpha-over, not
// transmission, so a pane in a dark room darkens what is behind it more than it tints it). An opaque sheet would hide
// the panel (≈ the pane's own dark blue), no glass would leave it at full brightness.
// Before D3b-1 the engine drew every mesh opaque and from both sides: the quad's shadow was a solid square and the
// far panel glowed; before D3b-2 the glass was a solid sheet; before D4a-1 the panel's glow stopped a few px past it. Packaged app, SCRATCH profile, own processes only.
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
if (!EXE) { console.error('usage: node scripts/test-engine-faces.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const FORWARD = process.argv.includes('--forward');
const CDP_PORT = '9385';
const WORK = path.join(os.tmpdir(), FORWARD ? 'artlux-engine-faces-fwd' : 'artlux-engine-faces');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A one-quad glTF: `pos` 4 corners (CCW seen from the side `nrm` points to), its material, an optional base texture. */
function quadGltf(file, pos, nrm, mat, texture) {
  const uv = [0, 0, 0, 1, 1, 1, 1, 0];
  const pb = Buffer.from(new Float32Array(pos.flat()).buffer), nb = Buffer.from(new Float32Array([nrm, nrm, nrm, nrm].flat()).buffer);
  const ub = Buffer.from(new Float32Array(uv).buffer), ib = Buffer.from(new Uint16Array([0, 1, 2, 0, 2, 3]).buffer);
  const buf = Buffer.concat([pb, nb, ub, ib]);
  const lo = [0, 1, 2].map((k) => Math.min(...pos.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pos.map((p) => p[k])));
  const views = [[0, pb.length], [pb.length, nb.length], [pb.length + nb.length, ub.length], [pb.length + nb.length + ub.length, ib.length]];
  const g = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [mat],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: views.map(([o, l]) => ({ buffer: 0, byteOffset: o, byteLength: l })),
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: lo, max: hi },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  };
  if (texture) {
    g.images = [{ uri: 'data:image/png;base64,' + texture.toString('base64') }];
    g.samplers = [{ magFilter: 9728, minFilter: 9728 }];
    g.textures = [{ source: 0, sampler: 0 }];
    mat.pbrMetallicRoughness.baseColorTexture = { index: 0 };
  }
  fs.writeFileSync(file, JSON.stringify(g));
}

/** 2 × 2 RGBA: opaque white at (0, 0) and (1, 1), transparent at the other two. */
function checker() {
  const p = new PNG({ width: 2, height: 2 });
  for (let i = 0; i < 4; i++) { p.data[i * 4] = p.data[i * 4 + 1] = p.data[i * 4 + 2] = 255; p.data[i * 4 + 3] = (i === 0 || i === 3) ? 255 : 0; }
  return PNG.sync.write(p);
}

const S = 0.2;   // the mask quad's half side; it hangs at y = 4, the head at 5 → its shadow on the floor is 5 × as big
function buildProject() {
  const mask = path.join(WORK, 'mask.gltf'), front = path.join(WORK, 'front.gltf'), back = path.join(WORK, 'back.gltf'), glass = path.join(WORK, 'glass.gltf');
  // Horizontal, facing up (CCW from above); uv (0, 0) at (−S, −S): the opaque texels are the (x < 0, z < 0) and
  // (x > 0, z > 0) quadrants.
  quadGltf(mask, [[-S, 0, -S], [-S, 0, S], [S, 0, S], [S, 0, -S]], [0, 1, 0],
    { doubleSided: true, alphaMode: 'MASK', alphaCutoff: 0.5, pbrMetallicRoughness: { baseColorFactor: [0.02, 0.02, 0.02, 1], metallicFactor: 0, roughnessFactor: 1 } }, checker());
  const glow = () => ({ doubleSided: false, emissiveFactor: [0.6, 0.6, 0.6], pbrMetallicRoughness: { baseColorFactor: [0.5, 0.5, 0.5, 1], metallicFactor: 0, roughnessFactor: 1 } });
  // Vertical 1 × 1 panels: one facing +z (toward the camera), one facing −z (away). Built CENTRED and placed at half
  // their height: a model is placed by its bounding box's centre (as the editor places it), so a quad built from y = 0
  // would sink half under the floor (measured: the first run's panels were half as tall as drawn).
  quadGltf(front, [[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]], [0, 0, 1], glow());
  quadGltf(back, [[-0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0], [0.5, -0.5, 0]], [0, 0, -1], glow());
  // The glass pane, 0.5 m in front of the facing panel, over its right half as the camera sees it (x −2.4…−1.8, y 0…1.2).
  quadGltf(glass, [[-0.3, -0.6, 0], [0.3, -0.6, 0], [0.3, 0.6, 0], [-0.3, 0.6, 0]], [0, 0, 1],
    { doubleSided: true, alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorFactor: [0.2, 0.4, 1.0, 0.4], metallicFactor: 0, roughnessFactor: 0.3 } });
  const model = (id, p, x, y, z) => ({ id, name: id, kind: 'mesh', path: p, position: { x, y, z }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true });
  const file = path.join(WORK, 'faces.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 1, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 0, y: 5, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [model('mask', mask, 0, 4, 0), model('front', front, -2.5, 0.5, 1), model('back', back, 2.5, 0.5, 1), model('glass', glass, -2.1, 0.6, 1.5)],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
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
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BEAMS: '0' };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED;
  if (FORWARD) env.ARTLUX_VIEW3D_DEFERRED = '0';
  // `--packaged` may name Electron itself (node_modules/electron/dist/electron.exe): the app then runs from this tree's
  // build (out/, the engine from engine/target/release), leaving an installed ArtLux Dev alone.
  const asElectron = /electron\.exe$/i.test(EXE);
  const child = spawn(EXE, [...(asElectron ? ['.'] : []), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log], ...(asElectron ? { cwd: ROOT } : {}) });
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
    const EYE = [0, 6, 8], TARGET = [0, 0.5, 0], FOV = 50;
    await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
    await sleep(5000);
    const shot = path.join(WORK, 'engine-faces.png');
    const cap = capture(shot);
    note(cap.startsWith('OK'), 'captured the engine window', cap);
    if (cap.startsWith('OK')) {
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      const luma = (p, rad, vertical) => {
        let s = 0, n = 0;
        for (let a = -rad; a <= rad; a += 0.02) for (let b = -rad; b <= rad; b += 0.02) {
          const q = vertical ? [p[0] + a, p[1] + b, p[2]] : [p[0] + a, p[1], p[2] + b];
          const [u, v] = toClient(EYE, TARGET, FOV, q, w, h).map(Math.round);
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const k = (v * w + u) * 4;
          s += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; n++;
        }
        return n ? s / n : NaN;
      };
      // The floor under the quad's quadrants: 0.5 m out on the diagonals (the quadrant centres × 5).
      const shade = [luma([-0.5, 0, -0.5], 0.1), luma([0.5, 0, 0.5], 0.1)];
      const holes = [luma([0.5, 0, -0.5], 0.1), luma([-0.5, 0, 0.5], 0.1)];
      console.log(`   floor under the opaque quadrants ${shade.map((x) => x.toFixed(0)).join(' / ')}, under the holes ${holes.map((x) => x.toFixed(0)).join(' / ')}`);
      note(Math.max(...shade) < 0.5 * Math.min(...holes) && Math.min(...holes) > 40, 'the MASK quad\'s shadow is cut out — light through its holes, shadow under its opaque quadrants');
      const front = luma([-2.5, 0.5, 1], 0.2, true), back = luma([2.5, 0.5, 1], 0.2, true);
      console.log(`   single-sided panels: facing the camera ${front.toFixed(0)}, facing away ${back.toFixed(0)}`);
      note(front > 60, 'a single-sided panel facing the camera is drawn', front.toFixed(0));
      note(back < 25, 'a single-sided panel facing away is culled (three\'s FrontSide)', back.toFixed(0));
      // The facing panel's two halves, read on the panel (z = 1): the left in the clear, the right behind the glass.
      const rgb = (q, rad) => {
        const s = [0, 0, 0]; let n = 0;
        for (let a = -rad; a <= rad; a += 0.02) for (let b = -rad; b <= rad; b += 0.02) {
          const [u, v] = toClient(EYE, TARGET, FOV, [q[0] + a, q[1] + b, q[2]], w, h).map(Math.round);
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const k = (v * w + u) * 4; for (let c = 0; c < 3; c++) s[c] += img.data[k + c]; n++;
        }
        return s.map((x) => x / Math.max(n, 1));
      };
      const clear = rgb([-2.75, 0.5, 1], 0.08), through = rgb([-2.25, 0.5, 1], 0.08);
      const L = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      console.log(`   the panel in the clear ${clear.map((x) => x.toFixed(0)).join('/')}, through the glass ${through.map((x) => x.toFixed(0)).join('/')}`);
      // Alpha 0.4 over the panel keeps ~60 % of it plus the pane's own (dim) light — measured 0.78; the D3b-1 opaque sheet
      // read 0.42 (its own blue-grey), no glass 1.0.
      note(L(through) > 0.6 * L(clear) && L(through) < 0.92 * L(clear), 'GLASS: the panel shows through it, dimmed', `${L(through).toFixed(0)} of ${L(clear).toFixed(0)}`);
      // D4a-1 — THE GLOW (three's BloomNode, the editor's): the air left of the glowing panel, 0.3 m and 1.5 m out, against
      // 3.5 m out. The editor's wide Gaussian levels light it well past the panel (the parity capture: 58 → 22 → 14 at
      // 30 / 100 / 160 px); the 13-tap chain before D4a-1 left it at the background a few px out (16 → 7 → 7).
      const near = luma([-3.3, 0.5, 1], 0.08, true), mid = luma([-4.5, 0.5, 1], 0.08, true), far = luma([-6.5, 0.5, 1], 0.08, true);
      console.log(`   the glow left of the panel: 0.3 m ${near.toFixed(0)}, 1.5 m ${mid.toFixed(0)}, 3.5 m ${far.toFixed(0)}`);
      // V1 (owner 2026-11-29: "the bloom is washing out the rendered scene"): the engine's bloom is now a lens's glare on
      // what is past white (2.0) — a panel at its own brightness no longer spreads over the air beside it at the default
      // Glow (three's 0.6 / 0.8 lit it 58 → 22 at 0.3 / 1.5 m). The haze makes the glow round lights (test:engine-haze);
      // Glow 3 still spreads a picture's light (test:engine-projector-light).
      note(near < far + 6 && mid < far + 3, 'GLOW: at the default Glow the panel does not wash the air beside it (V1)', `${near.toFixed(0)} / ${mid.toFixed(0)} / ${far.toFixed(0)}`);
      console.log(`   screenshot: ${shot}`);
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
  console.log(failures.length ? `engine faces: ${failures.length} FAILED` : 'engine faces OK');
  process.exit(failures.length ? 1 : 0);
})();
