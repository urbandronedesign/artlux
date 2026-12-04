#!/usr/bin/env node
// R4-3 — ONE BOUNCE OF LIGHT (engine view3d.rs rt_bounce, rt.rs pools + instance records; plans/engine-r-pathtracing-dlss.md).
// Under Ray Reconstruction each lit pixel sends one diffuse ray; where it lands, the stage lights are reflected by that
// surface's average colour back to the pixel. Rendered's own floor is near black, so the scene brings its own: a white
// SLAB (6 × 0.1 × 6 m) on the floor and a white WALL (0.1 × 3 × 6 m) standing at its −X edge; one wash 4 m up points
// straight down at x = +1.2 — its cone (field half-angle ~25°) stops ~0.8 m short of the wall. Seen from +X, beams off.
// The room's ambient fill (environment) and the lens glare (bloom) are off: the wall is lit by the bounce alone. Runs:
//   no bounce (ARTLUX_VIEW3D_BOUNCE=0)  — the wall unlit;
//   bounce                              — the lit slab lights the wall: it must be clearly brighter;
//   bounce on a RED slab (and its own no-bounce run) — the light the wall gains must be red (the hit's colour, from
//                                         its record), where the white slab's was grey.
// And the pool on the slab (lit directly) is the same with the bounce on (within 10 %), and the frame holds still.
//
//   node scripts/test-engine-bounce.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-bounce.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const CDP_PORT = '9404';
const WORK = path.join(os.tmpdir(), 'artlux-engine-bounce');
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

function buildProject(tag, slabColor, screen) {
  const slab = path.join(WORK, `slab-${tag}.gltf`), wall = path.join(WORK, 'wall.gltf');
  boxGltf(slab, [6, 0.1, 6], slabColor);
  boxGltf(wall, [0.1, 3, 6], [0.8, 0.8, 0.8]);
  // R4-3b: the screen's picture — its left half red, its right half green.
  const pic = new PNG({ width: 320, height: 180 });
  for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) { const k = (y * 320 + x) * 4; const left = x < 160;
    pic.data[k] = left ? 255 : 0; pic.data[k + 1] = left ? 0 : 255; pic.data[k + 2] = 0; pic.data[k + 3] = 255; }
  const picture = path.join(WORK, 'picture.png');
  fs.writeFileSync(picture, PNG.sync.write(pic));
  const file = path.join(WORK, `bounce-${tag}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: screen ? [{ id: 'sP', name: 'Screen', x: 0.1, y: 0.1, width: 0.5, height: 0.28125, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: picture, opacity: 1 } }] : [],
    fixtures: [{ id: 'fx_w', name: 'Wash', x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: screen ? 0 : 0.5, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x: 1.2, y: 4, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
        { id: 'slab', name: 'Slab', kind: 'mesh', path: slab, position: { x: 0, y: 0.05, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
        { id: 'wall', name: 'Wall', kind: 'mesh', path: wall, position: { x: -3.05, y: 1.6, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true },
        ...(screen ? [{ id: 'scr', name: 'Screen', kind: 'plane', path: '', surfaceId: 'sP', position: { x: 0, y: 1.6, z: -2.9 }, rotation: { x: 0, y: 0, z: 0 }, scale: 3, visible: true }] : [])],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false, trackingSmoothing: 0.6, trackingPredictMs: 50, hazeDensity: 0 },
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

const FOV = 50;
const A = { eye: [5.5, 2.4, 0], target: [-3, 1.2, 0] };
// The wall's lit face (x = −3.0), at the pool's height side; and the pool on the slab.
const WALL = [[-2.99, 0.7, 0.9], [-2.99, 0.7, -0.9], [-2.99, 1.2, 0]];
const POOL = [[1.2, 0.1, 0.7], [1.2, 0.1, -0.7]];
// R4-3b: the screen scene, seen from the front — the floor in front of each half of the screen, and each half itself.
const B = { eye: [0, 2.6, 4.5], target: [0, 0.8, -2] };
const FLOOR_L = [[-0.9, 0.1, -2.2], [-0.9, 0.1, -1.6]], FLOOR_R = [[0.9, 0.1, -2.2], [0.9, 0.1, -1.6]];
const SCR_L = [[-0.6, 1.6, -2.89]], SCR_R = [[0.6, 1.6, -2.89]];
const SPECK_BAND = [[-2.6, 0.1, 0.6], [2.6, 0.1, -2.6]];

async function run(tag, extra, slabColor, screen = false) {
  // The last run's app may still hold the debugging port while its process tree closes: wait for it to be free.
  for (let i = 0; i < 40; i++) { try { await get(`http://127.0.0.1:${CDP_PORT}/json/version`); await sleep(500); } catch { break; } }
  const project = buildProject(tag, slabColor, screen);
  const V = screen ? B : A;
  const logf = path.join(WORK, `app-${tag}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_DLSS: 'dlaa', ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0', ARTLUX_NVWARP_PRETEND: '1' }, extra);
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
    const cam = () => page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), V.eye, V.target, FOV);
    await cam();
    for (let i = 0; i < 30 && !/3D view loaded .*wall\.gltf/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(1000); await cam();
    await sleep(6000);
    const shot = (name) => { const f = path.join(WORK, `bounce-${tag}-${name}.png`); const c = capture(f); if (!c.startsWith('OK')) throw new Error(`capture ${name}: ${c}`); return read(f); };
    const a1 = shot('a');
    await sleep(1200);
    const a2 = shot('a2');
    const lg = fs.readFileSync(logf, 'utf8');
    const avg = (pts) => { const c = pts.map((p) => patch(a1, V.eye, V.target, FOV, p)); return [0, 1, 2].map((i) => c.reduce((s, x) => s + x[i], 0) / c.length); };
    if (screen) {
      out = { rr: /DLSS Ray Reconstruction/.test(lg), fl: avg(FLOOR_L), fr: avg(FLOOR_R), sl: avg(SCR_L), sr: avg(SCR_R), still: diff(a1, a2), specks: specks(a1, V.eye, V.target, FOV, ...SPECK_BAND) };
      const f = (c) => c.map((x) => x.toFixed(1)).join(' / ');
      console.log(`   ${tag}: screen left ${f(out.sl)}, right ${f(out.sr)}; floor left ${f(out.fl)}, right ${f(out.fr)}, still ${out.still.toFixed(2)}, specks ${out.specks}${out.rr ? ' — RR' : ''}`);
      return out;
    }
    out = { rr: /DLSS Ray Reconstruction/.test(lg), wall: avg(WALL), pool: avg(POOL), still: diff(a1, a2) };
    console.log(`   ${tag}: wall rgb ${out.wall.map((x) => x.toFixed(1)).join(' / ')} (lum ${lumOf(out.wall).toFixed(1)}), pool lum ${lumOf(out.pool).toFixed(1)}, still ${out.still.toFixed(2)}${out.rr ? ' — RR' : ''}`);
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
  const off = await run('no-bounce', { ARTLUX_VIEW3D_BOUNCE: '0' }, [0.8, 0.8, 0.8]);
  const on = await run('bounce', {}, [0.8, 0.8, 0.8]);
  const redOff = await run('no-bounce-red', { ARTLUX_VIEW3D_BOUNCE: '0' }, [0.8, 0.05, 0.05]);
  const red = await run('bounce-red', {}, [0.8, 0.05, 0.05]);
  if (off && on && red && redOff) {
    note(on.rr, 'Ray Reconstruction is up (the bounce runs under it)');
    const gain = lumOf(on.wall) - lumOf(off.wall);
    // (Rendered always lays the editor's room fill over the scene — the wall reads ~96 unbounced; the gain is the measure.)
    note(gain > 8, 'the lit slab LIGHTS THE WALL (one bounce)', `wall ${lumOf(on.wall).toFixed(1)} against ${lumOf(off.wall).toFixed(1)} without (+${gain.toFixed(1)})`);
    const g = on.wall.map((x, i) => x - off.wall[i]), rg = red.wall.map((x, i) => x - redOff.wall[i]);
    note(Math.abs(g[0] - g[1]) < Math.max(g[0], g[1]) * 0.25, 'off a white slab the light it gains is white', `+${g.map((x) => x.toFixed(1)).join(' / ')}`);
    note(rg[0] > 4 && rg[0] > 2.5 * Math.max(rg[1], 0.5), 'off a red slab it is RED — the colour of the surface the ray hit', `+${rg.map((x) => x.toFixed(1)).join(' / ')}`);
    note(Math.abs(lumOf(on.pool) / lumOf(off.pool) - 1) < 0.1, 'the pool lit directly is the same', `${lumOf(on.pool).toFixed(1)} vs ${lumOf(off.pool).toFixed(1)}`);
    note(on.still < 1, 'and the frame holds still', `mean |Δ| ${on.still.toFixed(2)}`);
  } else note(false, 'the runs', 'a run captured nothing');
  // R4-3b — A SCREEN LIGHTS THE ROOM: the wash off, a screen at the slab's back edge showing red | green.
  const sOff = await run('screen-no-bounce', { ARTLUX_VIEW3D_BOUNCE: '0' }, [0.8, 0.8, 0.8], true);
  const sOn = await run('screen', {}, [0.8, 0.8, 0.8], true);
  const sBounce = await run('screen-bounce-only', { ARTLUX_VIEW3D_SCREEN_NEE: '0' }, [0.8, 0.8, 0.8], true);
  if (sOff && sOn && sBounce) {
    const leftRed = sOn.sl[0] > sOn.sl[1] + 60, rightGreen = sOn.sr[1] > sOn.sr[0] + 60;
    note(leftRed && rightGreen, '(the screen shows its picture: red on the left, green on the right)', `left ${sOn.sl.map((x) => x.toFixed(0)).join('/')}, right ${sOn.sr.map((x) => x.toFixed(0)).join('/')}`);
    const dl = sOn.fl.map((x, i) => x - sOff.fl[i]), dr = sOn.fr.map((x, i) => x - sOff.fr[i]);
    note(dl[0] > 5 && dl[0] > 2 * Math.max(dl[1], 0.5), 'the floor before the RED half turns red (the picture lights it, by its UVs)', `+${dl.map((x) => x.toFixed(1)).join(' / ')}`);
    note(dr[1] > 5 && dr[1] > 2 * Math.max(dr[0], 0.5), 'the floor before the GREEN half turns green', `+${dr.map((x) => x.toFixed(1)).join(' / ')}`);
    note(Math.abs(lumOf(sOff.fl) - lumOf(sOff.fr)) < 4, '(without the bounce the floor is the same both sides)', `${lumOf(sOff.fl).toFixed(1)} vs ${lumOf(sOff.fr).toFixed(1)}`);
    note(sOn.still < 1, 'and the frame holds still', `mean |Δ| ${sOn.still.toFixed(2)}`);
    // The screen sampled directly (the default) against found by the bounce rays alone: the same light, without specks.
    const bl = sBounce.fl.map((x, i) => x - sOff.fl[i]);
    note(Math.abs(bl[0] - dl[0]) < Math.max(dl[0] * 0.15, 3), 'the same light as the bounce rays find alone (two estimators agree)', `red +${dl[0].toFixed(1)} vs +${bl[0].toFixed(1)}`);
    // (Measured: 0 sampled directly, 116 found by the bounce rays alone, 0 without the bounce.)
    note(sBounce.specks > 20 && sOn.specks * 4 < sBounce.specks, 'the screen sampled directly leaves no specks on the floor', `${sOn.specks} against ${sBounce.specks} found by chance`);
  } else note(false, 'the screen runs', 'a run captured nothing');
  console.log(failures.length ? `engine bounce: ${failures.length} FAILED` : 'engine bounce: all passed');
  process.exit(failures.length ? 1 : 0);
})();
