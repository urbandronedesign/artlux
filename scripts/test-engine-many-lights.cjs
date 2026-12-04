#!/usr/bin/env node
// D2a-3 — EVERY HEAD IS A LIGHT in the engine's Rendered look (plans/engine-d2-many-lights.md).
//
//   node scripts/test-engine-many-lights.cjs --packaged <ArtLux.exe> [--forward] [--keep]
//
// Twenty-four wide washes (ADJ Flat Par QA12, 40° lens) hung 5 m up in a 6 × 4 grid, 4 m apart, each turned straight
// down: twenty-four separate pools (radius ≈ 1.8 m) on Rendered's dark stage floor. The engine runs with
// ARTLUX_VIEW3D_BEAMS=0, so no haze volume is drawn over a pool — the floor alone says which heads LIGHT. The engine's 3D view looks straight down at the grid;
// each pool's centre is projected with the window's own camera and judged lit against the floor between pools.
//
//   default    the deferred path (D2a-3): ALL 24 pools are lit — before D2a-3 only the brightest 8 were (the
//              editor's MoverLights cap), and the other 16 heads lit nothing;
//   --forward  ARTLUX_VIEW3D_DEFERRED=0, the forward fallback, which keeps the editor's 8: exactly 8 pools lit.
//
// Also: no cluster may report an overflow (24 spots cannot fill a cluster's 128). Packaged app, SCRATCH profile,
// own processes only.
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
if (!EXE) { console.error('usage: node scripts/test-engine-many-lights.cjs --packaged <ArtLux.exe> [--forward]'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const FORWARD = process.argv.includes('--forward');
const CDP_PORT = '9381';
const WORK = path.join(os.tmpdir(), FORWARD ? 'artlux-engine-many-lights-fwd' : 'artlux-engine-many-lights');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

const COLS = 6, ROWS = 4, STEP = 4, HEIGHT = 5;
const heads = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) heads.push([(c - (COLS - 1) / 2) * STEP, (r - (ROWS - 1) / 2) * STEP]);

function buildProject() {
  const file = path.join(WORK, 'many-lights.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [],
    fixtures: heads.map(([x, z], i) => ({ id: `fx_${i}`, name: `Wash ${i + 1}`, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0,
      universe: 0, startAddress: 1 + i * 5, ledCount: 1, reverse: false, colorData: [],
      profileId: 'american-dj/flat-par-qa12', profileMode: '5ch', dmx: { dimmer: 1, red: 1, green: 1, blue: 1, amber: 0 },
      position3D: { x, y: HEIGHT, z }, rotation3D: { pitch: -90, yaw: 0, roll: 0 }, controllerId: 'ctl' })),
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [], lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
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
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  // ARTLUX_VIEW3D_BEAMS=0: no haze volumes (Rendered forces haze ≥ 0.35 and from above each pool sits under its cone).
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BEAMS: '0' };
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
    note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'the editor in Rendered');
    await sleep(1500);
    note(await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); return !!b; }), 'opened the engine window');
    await sleep(4000);
    // Straight down (a hair off vertical, so the camera's up is defined), the whole grid in view.
    const EYE = [0, 30, 0.01], TARGET = [0, 0, 0], FOV = 50;
    await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
    await sleep(4000);
    const shot = path.join(WORK, 'engine-many-lights.png');
    const cap = capture(shot);
    note(cap.startsWith('OK'), 'captured the engine window', cap);
    if (cap.startsWith('OK')) {
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      const luma = (x, z, rad) => {
        let s = 0, n = 0;
        for (let dx = -rad; dx <= rad; dx += 0.05) for (let dz = -rad; dz <= rad; dz += 0.05) {
          const [u, v] = toClient(EYE, TARGET, FOV, [x + dx, 0, z + dz], w, h).map(Math.round);
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const k = (v * w + u) * 4;
          s += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; n++;
        }
        return n ? s / n : NaN;
      };
      // The floor between pools: the middle of each square of four heads (2.83 m from each — outside every pool).
      const gaps = [];
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) gaps.push(luma((c - (COLS - 2) / 2) * STEP, (r - (ROWS - 2) / 2) * STEP, 0.3));
      const dark = Math.max(...gaps);
      const pools = heads.map(([x, z]) => luma(x, z, 0.5));
      // Lit = at least half the brightest pool. An unlit pool next to a lit one is not black: Rendered's bloom spreads
      // the neighbour's light over it (measured 9–13 against 69 on the forward run).
      const top = Math.max(...pools);
      const lit = pools.filter((p) => p > Math.max(dark + 12, top / 2)).length;
      console.log(`   the floor between pools ≤ ${dark.toFixed(1)}; the pools ${pools.map((p) => p.toFixed(0)).join(' ')}`);
      const want = FORWARD ? 8 : heads.length;
      note(lit === want, FORWARD ? 'the forward fallback lights the editor\'s 8 pools' : `every head lights its pool (${heads.length})`, `${lit} lit of ${heads.length}`);
      console.log(`   screenshot: ${shot}`);
    }
    const over = fs.readFileSync(logf, 'utf8').match(/3D view lights: \d+ cluster.*/g) || [];
    note(over.length === 0, 'no cluster overflow reported', over.length ? over[over.length - 1] : '');
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500);
    if (!KEEP && !failures.length) try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch { /* busy */ }
  }
  console.log('');
  console.log(failures.length ? `engine many lights: ${failures.length} FAILED` : 'engine many lights OK');
  process.exit(failures.length ? 1 : 0);
})();
