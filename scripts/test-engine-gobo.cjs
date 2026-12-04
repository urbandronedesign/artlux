#!/usr/bin/env node
// D5b — A GOBO ON THE FLOOR (plans/engine-d5-volumetrics-gobos.md): two Varytec Hero Spot 230s (18ch — the library's
// one head with a bar gobo) hung 4 m up, aimed straight down, Rendered, the engine window looking down on their pools.
//
//   node scripts/test-engine-gobo.cjs --packaged <ArtLux.exe> [--keep]
//
// Head A's gobo wheels are OPEN: its pool is a round spot. Head B's rotatable wheel selects "1-vertical-bar" (bytes
// 48–57): its light comes through a bar — the pool is a stripe along world Z (the head's right is +X, the image's
// vertical runs down −Z), short across X and long along Z. Before D5b both pools were round. ARTLUX_VIEW3D_BEAMS=0 (the
// floor alone). Packaged app, SCRATCH profile, own processes only.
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
if (!EXE) { console.error('usage: node scripts/test-engine-gobo.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9389';
const WORK = path.join(os.tmpdir(), 'artlux-engine-gobo');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

const HEADS = [{ id: 'fx_open', x: -1.6, gobo: 0 }, { id: 'fx_bar', x: 1.6, gobo: 52 / 255 }];
function buildProject() {
  const fixtures = HEADS.map((h, i) => ({ id: h.id, name: h.id, x: 0, y: 0, width: 0.02, height: 0.02, rotation: 0, universe: 0, startAddress: 1 + i * 18, ledCount: 1,
    reverse: false, colorData: [], profileId: 'varytec/hero-spot-230', profileMode: '18ch', controllerId: 'ctl',
    // Dimmer 0.18: Q1 keeps a head's flux across angles, and this spot's narrow lens makes it ~5.5 × a wash — at full
    // its pools saturate, and 'above half the centre' then measures the glow, not the shape.
    dmx: { pan: 0.5, tilt: 0.5, dimmer: 0.18, 'shutter-strobe': 1, 'gobo-wheel': 0, 'rotatable-gobo-wheel': h.gobo, focus: 0.5 },
    position3D: { x: h.x, y: 4, z: 0 }, rotation3D: { pitch: -90, yaw: 0, roll: 0 } }));
  const file = path.join(WORK, 'gobo.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures,
    controllers: [{ id: 'ctl', name: 'Lighting interface', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0, drives: 'light' }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [], lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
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
  // Bloom off: the pools' shape, not their glow.
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_VIEW3D_BEAMS: '0', ARTLUX_VIEW3D_BLOOM: '0' };
  delete env.ELECTRON_RUN_AS_NODE; delete env.ARTLUX_VIEW3D_DEFERRED;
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
    const EYE = [0, 9, 0.01], TARGET = [0, 0, 0], FOV = 50;
    await page.evaluate((e, t, f) => window.artlux.nativeEngineView3d(true, { position: e, target: t, fov: f }), EYE, TARGET, FOV);
    await sleep(5000);
    note(/3D view gobos: \d+ at 256/.test(fs.readFileSync(path.join(WORK, 'app.log'), 'utf8')), 'the engine loaded the gobos');
    const shot = path.join(WORK, 'engine-gobo.png');
    const cap = capture(shot);
    note(cap.startsWith('OK'), 'captured the engine window', cap);
    if (cap.startsWith('OK')) {
      const img = PNG.sync.read(fs.readFileSync(shot));
      const { width: w, height: h } = img;
      const lum = (p) => { const [u, v] = toClient(EYE, TARGET, FOV, p, w, h).map(Math.round); if (u < 0 || v < 0 || u >= w || v >= h) return 0; const k = (v * w + u) * 4; return 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; };
      // A pool's lit EXTENT along X and along Z through its centre: how far (cm steps) the floor stays above half the centre.
      const extent = (x0, axis) => {
        const c = lum([x0, 0, 0]); let n = 0;
        for (let s = -1.5; s <= 1.5; s += 0.01) { const p = axis === 'x' ? [x0 + s, 0, 0] : [x0, 0, s]; if (lum(p) > c * 0.5) n++; }
        return { c, m: n / 100 };
      };
      const ax = extent(HEADS[0].x, 'x'), az = extent(HEADS[0].x, 'z'), bx = extent(HEADS[1].x, 'x'), bz = extent(HEADS[1].x, 'z');
      console.log(`   open head: centre ${ax.c.toFixed(0)}, lit ${ax.m.toFixed(2)} m across X × ${az.m.toFixed(2)} m along Z`);
      console.log(`   bar gobo:  centre ${bx.c.toFixed(0)}, lit ${bx.m.toFixed(2)} m across X × ${bz.m.toFixed(2)} m along Z`);
      note(ax.c > 40 && Math.abs(ax.m - az.m) < 0.25 * Math.max(ax.m, az.m), 'the open head\'s pool is round', `${ax.m.toFixed(2)} × ${az.m.toFixed(2)} m`);
      note(bx.c > 40 && bx.m < 0.45 * bz.m && bz.m > 0.6 * az.m, 'the bar gobo\'s pool is a bar along Z — narrow across X', `${bx.m.toFixed(2)} × ${bz.m.toFixed(2)} m`);
      console.log(`   screenshot: ${shot}`);
    }
  } catch (e) {
    note(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine gobo: ${failures.length} FAILED` : 'engine gobo: all passed');
  process.exit(failures.length ? 1 : 0);
})();
