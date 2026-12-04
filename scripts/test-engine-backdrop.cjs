#!/usr/bin/env node
// P4 — THE HDRI BACKDROP (plans/engine-p-pbr-hdri.md; owner: "like the HDRI Backdrop plugin in Unreal Engine").
// scene3D.environmentMap.backdrop: off / sky / grounded, both renderers. A white slab floats 1.5 m over the stage, a wash
// light straight down from 5 m lights a pool round it, the camera looks at it from the front with the horizon in frame:
//   off / sky / sky-blur: the sky HDRI (kloofendal) — off keeps the dark background; Sky shows the blue sky behind
//     everything; blur keeps its brightness and loses its detail;
//   grounded / grounded-b: the studio HDRI (its floor a white cyclorama) Grounded — the stage floor shows the photo's
//     ground (far brighter than the dark floor); seen from a second camera the SAME ground points read the same (the
//     projection is fixed in the world, not to the view);
//   grounded-head: + the wash on — the ground CATCHES its light (the pool brighter than the unlit ground), and the slab's
//     SHADOW in the pool stays at the unlit ground's level;
//   grounded-shift: the projection centre moved 3 m — the ground under the camera changes (it is projected from there);
//   grounded-head-ld: the lighting distance 0.4 m round the centre — the pool 0.85 m out is the bare photograph;
//   the editor's own Rendered view (three — RenderedMode's TSL copy of bd_dir): its viewport's top band, off against
//     sky (a sky behind it) and grounded (the dome's wall).
//
//   node scripts/test-engine-backdrop.cjs --packaged <ArtLux.exe> --assets <dir> [--only a,b]
//   (the P3 assets: Poly Haven CC0 studio_small_09_2k.hdr, kloofendal_48d_partly_cloudy_puresky_2k.hdr)

const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const pk = process.argv.indexOf('--packaged');
const EXE = pk > 0 ? path.resolve(process.argv[pk + 1]) : null;
if (!EXE) { console.error('usage: node scripts/test-engine-backdrop.cjs --packaged <ArtLux.exe> --assets <dir>'); process.exit(2); }
const CDP_PORT = '9413';
const WORK = path.join(os.tmpdir(), 'artlux-engine-backdrop');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

/** A box `sx × sy × sz` m centred on its origin, as an embedded glTF of one rough, non-metal colour. */
function boxGltf(file, [sx, sy, sz], color, [metal, rough] = [0, 1]) {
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
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: metal, roughnessFactor: rough } }],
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

const ai = process.argv.indexOf('--assets');
const ASSETS = ai > 0 ? path.resolve(process.argv[ai + 1]) : null;
if (!ASSETS) { console.error('--assets <dir> is required (see the header)'); process.exit(2); }
const A_STUDIO = path.join(ASSETS, 'studio_small_09_2k.hdr'), A_SKY = path.join(ASSETS, 'kloofendal_48d_partly_cloudy_puresky_2k.hdr');
for (const f of [A_STUDIO, A_SKY]) if (!fs.existsSync(f)) { console.error(`missing ${f}`); process.exit(2); }

const CAM_A = { eye: [0, 2.5, 6], target: [0, 1.2, 0] };
const CAM_B = { eye: [4.5, 3.2, 4.5], target: [0, 0.8, 0] };
const VARIANTS = {
  off: { env: { path: A_SKY, intensity: 0.25, backdrop: 'off' }, cam: CAM_A, editor: true },
  sky: { env: { path: A_SKY, intensity: 0.25, backdrop: 'sky' }, cam: CAM_A, editor: true },
  'sky-blur': { env: { path: A_SKY, intensity: 0.25, backdrop: 'sky', blur: 0.7 }, cam: CAM_A },
  grounded: { env: { path: A_STUDIO, intensity: 1, backdrop: 'grounded', groundHeight: 1.7, groundSize: 40 }, cam: CAM_A, editor: true },
  'grounded-b': { env: { path: A_STUDIO, intensity: 1, backdrop: 'grounded', groundHeight: 1.7, groundSize: 40 }, cam: CAM_B },
  'grounded-head': { env: { path: A_STUDIO, intensity: 1, backdrop: 'grounded', groundHeight: 1.7, groundSize: 40 }, cam: CAM_A, head: true },
  // Unreal's Projection Center moved 3 m along X: the same ground points show other parts of the photo.
  'grounded-shift': { env: { path: A_STUDIO, intensity: 1, backdrop: 'grounded', groundHeight: 1.7, groundSize: 40, groundX: 3 }, cam: CAM_A },
  // Its Lighting Distance Factor so short (1 % of 40 m: 0.4 m round the centre) the pool 0.85 m out is not caught.
  'grounded-head-ld': { env: { path: A_STUDIO, intensity: 1, backdrop: 'grounded', groundHeight: 1.7, groundSize: 40, lightingDistance: 0.01 }, cam: CAM_A, head: true },
  'studio-off': { env: { path: A_STUDIO, intensity: 1, backdrop: 'off' }, cam: CAM_A },
};
// Ground points measured (world, on the floor): in the pool beside the slab's shadow, in the shadow, and two away from both.
const POOL = [0.8, 0, 0.35], SHADOW = [0, 0, 0.1], G1 = [-1.8, 0, 1.6], G2 = [1.9, 0, 2.2];

function buildProject(tag) {
  const v = VARIANTS[tag];
  const slab = path.join(WORK, 'slab.gltf');
  boxGltf(slab, [0.8, 0.05, 0.8], [0.8, 0.8, 0.8]);
  const file = path.join(WORK, `bd-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: v.head ? 1 : 0, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 0, y: 5, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [{ id: 'slab', name: 'Slab', kind: 'mesh', path: slab, position: { x: 0, y: 1.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }],
      lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0,
      environmentMap: v.env },
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

/** A band of rows (fractions of the height) of a picture: its mean luminance, mean colour, and detail (high-pass energy:
 *  the mean |pixel − its 5 × 5 neighbourhood's mean|). */
function band(img, y0f, y1f, x0f = 0.05, x1f = 0.95) {
  const L = (x, y) => { const k = (y * img.width + x) * 4; return 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; };
  const y0 = Math.max(3, Math.round(img.height * y0f)), y1 = Math.min(img.height - 3, Math.round(img.height * y1f));
  const x0 = Math.max(3, Math.round(img.width * x0f)), x1 = Math.min(img.width - 3, Math.round(img.width * x1f));
  let s = 0, hp = 0, n = 0; const c = [0, 0, 0];
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
    const l = L(x, y); s += l;
    let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) m += L(x + dx, y + dy);
    hp += Math.abs(l - m / 25);
    const k = (y * img.width + x) * 4; for (let j = 0; j < 3; j++) c[j] += img.data[k + j];
    n++;
  }
  return { mean: s / n, detail: hp / n, rgb: c.map((x) => x / n) };
}

const FOV = 50;
async function run(tag) {
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const v = VARIANTS[tag];
  const project = buildProject(tag);
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' });
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
  let browser = null, out = null;
  const C = v.cam;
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
    // The editor's own Rendered view: the 3D viewport's canvas (the largest), its top band — the backdrop if any.
    let editor = null;
    if (v.editor) {
      await sleep(9000);
      const r = await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; const q = c?.getBoundingClientRect(); return q ? { x: q.x, y: q.y, width: q.width, height: q.height } : null; });
      if (r) {
        const f = path.join(WORK, `editor-${tag}.png`);
        await page.screenshot({ path: f, clip: r });
        const img = read(f);
        editor = band(img, 0.0, 0.12);
      }
    }
    if (!await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; })) note(false, `${tag}: opened the engine window`);
    await sleep(4000);
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), C.eye, C.target, FOV);
    await cam();
    for (let i = 0; i < 60 && !/3D view loaded .*slab\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    let envLine = null;
    for (let i = 0; i < 120 && !envLine; i++) { envLine = /3D view: the environment is (.*)/.exec(fs.readFileSync(logf, 'utf8'))?.[1] ?? null; if (!envLine) await sleep(500); }
    note(!!envLine, `${tag}: the engine took the HDRI atlas`, envLine ? '' : 'no "the environment is" line in the log');
    await sleep(1000); await cam();
    await sleep(5000);
    const f = path.join(WORK, `bd-${tag}.png`);
    let img = null;
    for (let i = 0; i < 10; i++) {
      const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture: ${c}`);
      const now = read(f);
      if (img && diff(img, now) < 1.0) { img = now; break; }
      img = now;
      await sleep(2000);
    }
    const lum = (p, r = 8) => lumOf(patch(img, C.eye, C.target, FOV, p, r));
    out = { top: band(img, 0.0, 0.12), pool: lum(POOL), shadow: lum(SHADOW), g1: lum(G1), g2: lum(G2), editor };
    console.log(`   ${tag}: top band mean ${out.top.mean.toFixed(1)} detail ${out.top.detail.toFixed(2)} rgb ${out.top.rgb.map((x) => x.toFixed(0)).join('/')}; ground pool ${out.pool.toFixed(1)}, shadow ${out.shadow.toFixed(1)}, g1 ${out.g1.toFixed(1)}, g2 ${out.g2.toFixed(1)}${editor ? `; editor top ${editor.mean.toFixed(1)} rgb ${editor.rgb.map((x) => x.toFixed(0)).join('/')}` : ''}`);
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
  const oi = process.argv.indexOf('--only');
  const only = oi > 0 ? process.argv[oi + 1].split(',') : null;
  const r = {};
  for (const tag of Object.keys(VARIANTS)) if (!only || only.includes(tag)) r[tag] = await run(tag);
  const have = (...t) => t.every((k) => r[k]);
  if (have('off', 'sky')) {
    note(r.off.top.mean < 25, 'Off keeps the dark background', `top band ${r.off.top.mean.toFixed(1)}`);
    note(r.sky.top.mean > r.off.top.mean + 40 && r.sky.top.rgb[2] > r.sky.top.rgb[0] + 15, 'Sky shows the blue sky behind the scene', `top band ${r.sky.top.mean.toFixed(1)} (rgb ${r.sky.top.rgb.map((x) => x.toFixed(0)).join('/')}) against ${r.off.top.mean.toFixed(1)}`);
    note(Math.abs(r.sky.g1 - r.off.g1) < 8, '… and keeps the stage floor (Sky is a background only)', `floor ${r.sky.g1.toFixed(1)} against ${r.off.g1.toFixed(1)}`);
    // The editor's AgX tone curve desaturates (the engine's is filmic): its sky is bluish, not as blue.
    if (r.off.editor && r.sky.editor) note(r.sky.editor.mean > r.off.editor.mean + 40 && r.sky.editor.rgb[2] > r.sky.editor.rgb[0] + 5, 'the editor’s Rendered view shows the sky too (three)', `top band ${r.sky.editor.mean.toFixed(1)} against ${r.off.editor.mean.toFixed(1)}`);
    else note(false, 'the editor’s Rendered view was captured');
  }
  if (have('sky', 'sky-blur')) {
    note(r['sky-blur'].top.detail < r.sky.top.detail * 0.5 && Math.abs(r['sky-blur'].top.mean - r.sky.top.mean) < r.sky.top.mean * 0.25,
      'Blur softens the backdrop and keeps its brightness', `detail ${r.sky.top.detail.toFixed(2)} → ${r['sky-blur'].top.detail.toFixed(2)}, mean ${r.sky.top.mean.toFixed(1)} → ${r['sky-blur'].top.mean.toFixed(1)}`);
  }
  if (have('grounded', 'studio-off')) {
    // The slab's surroundings (pool, shadow) are the cyclorama's white floor in the photo; the stage floor is dark.
    const g = (o) => (o.pool + o.shadow) / 2;
    note(g(r.grounded) > g(r['studio-off']) + 40, 'Grounded: the stage floor shows the photographed ground', `ground ${g(r.grounded).toFixed(1)} against the stage floor ${g(r['studio-off']).toFixed(1)}`);
    note(r.grounded.top.mean > r['studio-off'].top.mean + 15, '… with the dome’s wall behind the scene', `top band ${r.grounded.top.mean.toFixed(1)} against ${r['studio-off'].top.mean.toFixed(1)}`);
    if (r.grounded.editor && r.off.editor) note(r.grounded.editor.mean > r.off.editor.mean + 15, 'the editor’s Rendered view shows the dome too (three)', `top band ${r.grounded.editor.mean.toFixed(1)} against ${r.off.editor.mean.toFixed(1)}`);
  }
  if (have('grounded', 'grounded-b')) {
    // pool, shadow (the white cyclorama floor) and g2 (the dark studio floor) — each well inside one area of the photo;
    // g1 sits on the edge between them, where a patch of so many pixels mixes them differently from each camera.
    const ks = ['pool', 'shadow', 'g2'];
    const d = Math.max(...ks.map((k) => Math.abs(r.grounded[k] - r['grounded-b'][k])));
    note(d < 6, 'the ground is fixed in the world: two cameras read the same ground points alike', ks.map((k) => `${k} ${r.grounded[k].toFixed(1)} / ${r['grounded-b'][k].toFixed(1)}`).join(', '));
  }
  if (have('grounded', 'grounded-head')) {
    const a = r.grounded, b = r['grounded-head'];
    note(b.pool > a.pool + 15, 'the ground catches the head’s light (its pool)', `pool ${a.pool.toFixed(1)} → ${b.pool.toFixed(1)}`);
    note(b.shadow < b.pool - 15 && Math.abs(b.shadow - a.shadow) < Math.max(10, (b.pool - a.pool) * 0.35), '… and the slab’s shadow in it (the pool’s light taken away)', `shadow ${a.shadow.toFixed(1)} → ${b.shadow.toFixed(1)}, pool ${b.pool.toFixed(1)}`);
    note(Math.abs(b.g1 - a.g1) < 8, '… and away from the pool the ground is unchanged', `g1 ${a.g1.toFixed(1)} / ${b.g1.toFixed(1)}`);
  }
  if (have('grounded', 'grounded-shift')) {
    const d = Math.max(Math.abs(r.grounded.g1 - r['grounded-shift'].g1), Math.abs(r.grounded.g2 - r['grounded-shift'].g2), Math.abs(r.grounded.pool - r['grounded-shift'].pool));
    note(d > 8, 'moving the projection centre moves the photographed ground', `largest change at the measured points ${d.toFixed(1)}`);
  }
  if (have('grounded', 'grounded-head', 'grounded-head-ld')) {
    note(Math.abs(r['grounded-head-ld'].pool - r.grounded.pool) < Math.max(6, (r['grounded-head'].pool - r.grounded.pool) * 0.25), 'beyond the lighting distance the ground does not catch the head’s light',
      `pool ${r['grounded-head-ld'].pool.toFixed(1)} against unlit ${r.grounded.pool.toFixed(1)} (caught ${r['grounded-head'].pool.toFixed(1)})`);
  }
  if (!Object.keys(r).length || !Object.values(r).every(Boolean)) note(false, 'the runs', 'a run captured nothing');
  console.log(failures.length ? `engine backdrop: ${failures.length} FAILED` : 'engine backdrop: all passed');
  process.exit(failures.length ? 1 : 0);
})();
