#!/usr/bin/env node
// VP-K K4 END TO END — the AI ASSIST on a REAL PERSON, in the app (plans/vp-keyer.md; vpAssist.ts, engine keyer.rs).
//
// A green-screen clip with a person in it (ARTLUX_ASSIST_CLIP — any MP4; the K2/K3 tests used Mixkit's free "man on a
// green screen on a phone call", id 28286, 720p) plays on a Video surface; a Key keys it with AI ASSIST on, in its AI
// view (the person mask the keyer receives). The test opens the Key in the Camera View and checks:
//   1. the ENGINE makes the masks itself (VP-K K4-2: ONNX Runtime + DirectML running MODNet on every plate frame, no IPC —
//      the vpPose report's `assist` line says source "engine", counts them, the last fresh, at most a frame or two behind
//      the plate); the app's MediaPipe segmenter stands down;
//   2. the mask IS the person: bright where the man is (the frame's middle, his shirt), dark in the screen's corners;
//   3. the costs, printed: masks per second, the segmenter's time per picture — and, with ARTLUX_ASSIST_FPS=<the clip's
//      rate>, checked: one mask per new frame.
// Skipped without a clip. Scratch profile; kills only the app it started. Needs `npx electron-vite build`, the engine
// built, and the MediaPipe assets (npm run assets:mediapipe).
//
//   ARTLUX_ASSIST_CLIP=<mp4> node scripts/test-vp-assist-e2e.cjs [--packaged <ArtLux.exe>]
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const CLIP = process.env.ARTLUX_ASSIST_CLIP;
if (!CLIP || !fs.existsSync(CLIP)) { console.log('no ARTLUX_ASSIST_CLIP (a green-screen MP4 with a person) — skipped'); process.exit(0); }
const args = process.argv.slice(2);
const EXE = args.includes('--packaged') ? path.resolve(args[args.indexOf('--packaged') + 1]) : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9398';
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-assist-'));
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  const file = path.join(WORK, 'vp-assist.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [
      { id: 'sC', name: 'Clip', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VIDEO', url: CLIP, opacity: 1 } },
      { id: 'sK', name: 'Key', x: 2, y: 0, width: 1, height: 1, rotation: 0, zIndex: 1, content: { type: 'VP_KEY', opacity: 1, key: { plate: 'sC', view: 'assist', assist: true } } },
    ],
    fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [], lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'fixed' }, axes: 'freed-zup', fovDeg: 50 }], lenses: [] },
  }, null, 2));
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1', ARTLUX_CDP_PORT: CDP_PORT };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${file}`], { env, stdio: ['ignore', log, log] });
  let browser = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    if (!page) throw new Error('no editor page');
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button') && !!window.__vpStages)) break; await sleep(1000); }
    // Play (a Video surface plays with the transport), and show the Key large in the VP context's Camera View.
    await page.keyboard.press('Space').catch(() => {});
    await page.evaluate(() => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === 'VP')?.click(); });
    await sleep(2000);
    // The Key is the only picture the view can show here (no Virtual camera surface): it shows it with no list to pick from.
    let shown = null;
    for (let i = 0; i < 40 && shown !== 'sK'; i++) { shown = await page.evaluate(() => Object.values(window.__vpCameraView || {}).map((v) => v.surface).find(Boolean) ?? null); if (shown !== 'sK') await sleep(250); }
    check(shown === 'sK', 'the Camera View shows the Key', String(shown));
    // 1. masks reach the engine.
    let a = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) { a = await page.evaluate(() => (window.__vpStages.assist() || []).find((x) => x.surface === 'sK') ?? null); if (a && a.masks > 20) break; await sleep(250); }
    check(!!a && a.source === 'engine' && !a.err && a.masks > 20 && a.ageMs !== null && a.ageMs < 400, 'the ENGINE makes the masks (ONNX Runtime + DirectML), fresh', JSON.stringify(a));
    // The assist's real LAG: the age of the plate picture behind the mask now in use (shrink → read-back → net → upload).
    const lags = [];
    for (let i = 0; i < 20; i++) { const x = await page.evaluate(() => (window.__vpStages.assist() || []).find((y) => y.surface === 'sK') ?? null); if (x && typeof x.lagMs === 'number') lags.push(x.lagMs); await sleep(100); }
    lags.sort((p, q) => p - q);
    const lag = lags[Math.floor(lags.length / 2)];
    check(lags.length > 10 && lag < 60, 'the picture behind the mask in use is young (median lag, in ms)', `median ${lag} ms, max ${lags[lags.length - 1]} ms, ${a?.inferMs} ms a picture`);
    // 3. the costs.
    // The count is read AGAIN here, not reused from step 1: that one is ~2 s older (the lag loop above), and dividing
    // six seconds of masks by four read as 38 masks/s on a 25 fps clip (2026-12-05) — the engine was feeding the net once
    // per new frame all along (logged: every step one frame, 40 000 µs). Against the clip's own rate it is now a check.
    const a1 = await page.evaluate(() => (window.__vpStages.assist() || []).find((x) => x.surface === 'sK') ?? null);
    const m0 = a1?.masks ?? 0, t1 = Date.now();
    await sleep(4000);
    const a2 = await page.evaluate(() => (window.__vpStages.assist() || []).find((x) => x.surface === 'sK') ?? null);
    const rate = ((a2?.masks ?? 0) - m0) / ((Date.now() - t1) / 1000);
    console.log(`     masks: ${rate.toFixed(1)} per second; the last ${Math.round(a2?.ageMs ?? -1)} ms old`);
    // ARTLUX_ASSIST_FPS=<the clip's frame rate>: never MORE than one mask per frame (a repeated picture is not re-run).
    // Not a lower bound: the net runs once per picture the ENGINE shows, and a 1080p60 file here shows 30 new pictures a
    // second (measured 2026-12-05: 30.0 masks/s; a 25 fps clip gives 25.0).
    const fps = Number(process.env.ARTLUX_ASSIST_FPS || 0);
    if (fps > 0) check(rate <= fps * 1.1 && rate > 5, `at most one mask per frame (the clip is ${fps} fps)`, `${rate.toFixed(1)} masks a second`);
    // 2. the AI view: the person bright, the screen's corners dark (the view letterboxes the 16:9 picture).
    const at = (u, v) => page.evaluate((u, v) => {
      const c = [...document.querySelectorAll('[data-vp-camera-picture]')].filter((x) => x.clientWidth > 40).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!c || !c.width) return null;
      const s = Math.min(c.width / 16, c.height / 9), x0 = (c.width - 16 * s) / 2, y0 = (c.height - 9 * s) / 2;
      const d = c.getContext('2d').getImageData(Math.floor(x0 + u * 16 * s), Math.floor(y0 + v * 9 * s), 1, 1).data;
      return d[0];
    }, u, v);
    let person = 0, corners = 255;
    for (let i = 0; i < 40; i++) {
      person = Math.min(await at(0.55, 0.75) ?? 0, await at(0.5, 0.3) ?? 0);
      corners = Math.max(await at(0.05, 0.1) ?? 255, await at(0.95, 0.1) ?? 255);
      if (person > 200 && corners < 40) break;
      await sleep(250);
    }
    check(person > 200 && corners < 40, 'the AI view: the person is white (his shirt, his head), the screen’s corners black', `person ${person}, corners ${corners}`);
    const st = await page.evaluate(() => window.__vpAssist ? { ...window.__vpAssist.stats(), error: window.__vpAssist.error() } : null);
    check(!!st && st.masks === 0, 'the app’s MediaPipe segmenter stood down (the engine covers the Key)', JSON.stringify(st));
  } catch (e) {
    check(false, 'the run', e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
  }
  if (fails) console.log(`  log: ${logf}`);
  console.log(fails ? `\ntest:vp-assist-e2e FAILED (${fails})` : '\ntest:vp-assist-e2e OK');
  process.exit(fails ? 1 : 0);
})();
