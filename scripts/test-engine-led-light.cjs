#!/usr/bin/env node
// D6a — THE LED FIXTURES LIGHT THE ROOM (plans/engine-d6-led-lights.md). Rendered, no heads, no models: two 2 m pixel
// tapes (120 LEDs each) lying 0.15 m above the stage floor, 3 m apart — A sampling the RED half of a surface, B the
// GREEN half. In the engine window:
//   - the floor in front of A is lit red, in front of B green; the floor far from both stays dark;
//   - the haze just above A glows red;
//   - (a second run) LED light 0: the floor in front of A is dark again — the LEDs still glow, they light nothing.
// Before D6a an LED fixture lit nothing.
//
//   node scripts/test-engine-led-light.cjs --packaged <ArtLux.exe> [--keep]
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
if (!EXE) { console.error('usage: node scripts/test-engine-led-light.cjs --packaged <ArtLux.exe>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
const CDP_PORT = '9393';
const WORK = path.join(os.tmpdir(), 'artlux-engine-ledlight');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

function buildProject(haze, look = {}) {
  const pic = new PNG({ width: 64, height: 32 });
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) { const k = (y * 64 + x) * 4; const left = x < 32;
    pic.data[k] = left ? 255 : 0; pic.data[k + 1] = left ? 0 : 255; pic.data[k + 2] = 0; pic.data[k + 3] = 255; }
  const picture = path.join(WORK, 'picture.png');
  fs.writeFileSync(picture, PNG.sync.write(pic));
  const tape = (id, sx, x, addr) => ({ id, name: id, surfaceId: 'sL', x: sx, y: 0.4, width: 0.3, height: 0.2, rotation: 0, ledCount: 120,
    universe: 0, startAddress: addr, colorOrder: 'RGB', channelsPerPixel: 3, controllerId: 'ctl',
    layout3D: { type: 'line', ledSpacing: 2 / 119, matrixRows: 8, matrixCols: 8, serpentine: true, arcRadius: 1, arcAngle: 90 },
    position3D: { x, y: 0.15, z: 0 }, rotation3D: { pitch: 0, yaw: 0, roll: 0 } });
  const file = path.join(WORK, `ledlight-${Object.values(look).join('-') || 'base'}.artlux`);
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [{ id: 'sL', name: 'Colours', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: picture, opacity: 1 } }],
    fixtures: [tape('tapeA', 0.05, -1.5, 1), tape('tapeB', 0.65, 1.5, 361)],
    controllers: [{ id: 'ctl', name: 'Pixels', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0 }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [], lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false, augmentaViz: false,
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
      if (first) for (let i = 0; i < 30 && !/3D view LED lights|3D view beams/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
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
  const VIEW = [[0, 2.5, 5], [0, 0.2, 0], 50];
  let lit = null;
  await session(0.35, {}, async (shoot) => {
    const at = await shoot(...VIEW, 'engine-ledlight.png');
    if (!at) return;
    const fa = at([-1.5, 0, 0.5]), fb = at([1.5, 0, 0.5]), far = at([0, 0, 2.5]), air = at([-1.5, 0.55, 0]), sky = at([0, 2.4, -2]);
    console.log(`   floor before A ${f1(fa)} · before B ${f1(fb)} · far from both ${f1(far)} · air above A ${f1(air)} · high above ${f1(sky)}`);
    note(fa[0] > far[0] + 25 && fa[0] > fa[1] + 20, 'tape A LIGHTS the floor in front of it — red', `${f1(fa)} vs ${f1(far)}`);
    note(fb[1] > far[1] + 25 && fb[1] > fb[0] + 20, 'tape B lights the floor green', `${f1(fb)} vs ${f1(far)}`);
    note(air[0] > sky[0] + 8 && air[0] > air[1], 'the haze above tape A glows red', `${f1(air)} vs ${f1(sky)}`);
    lit = fa;
  });
  await session(0.35, {}, async (shoot) => {
    const at = await shoot(...VIEW, 'engine-ledlight-off.png');
    if (!at || !lit) return;
    const fa = at([-1.5, 0, 0.5]), far = at([0, 0, 2.5]);
    console.log(`   LED light 0: floor before A ${f1(fa)} · far ${f1(far)}`);
    note(fa[0] - far[0] < 0.2 * (lit[0] - far[0]), 'LED light 0 — the tape lights nothing', `${f1(fa)} vs ${f1(lit)} at 1`);
  }, { ledLights: 0 });
  if (!KEEP) await sleep(500);
  console.log(failures.length ? `engine LED light: ${failures.length} FAILED` : 'engine LED light: all passed');
  process.exit(failures.length ? 1 : 0);
})();
