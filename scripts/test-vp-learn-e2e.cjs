#!/usr/bin/env node
// VP-K K3 END TO END — LEARN THE SCREEN in the real app (plans/vp-keyer.md; vpKeySource.tsx, nativeLink.withKeyScreens,
// venueLink.screensDoc, engine learn.rs).
//
// A saved project: a tracked camera (FreeD on loopback), a 3D plane model that IS the green screen (showing a Camera feed
// of an unevenly lit green picture, and marked as the virtual world so a Virtual camera surface renders it from the
// tracker — the stand-in for the real camera's picture), and a Key with that picture as its plate, the camera, and the
// plane as its screen, learning. The app, not the test, builds what the engine needs: the plane's mesh in world space
// (`key.screens`) and the file beside the project (`key.learnFile`). Checked:
//   1. the camera pans: the Key's learn status (vpPose → vpStore.learnOf) counts frames and covers the screen in view;
//   2. learning switched off through the host (as the content editor does it): the learned screen is SAVED in the
//      project's assets/vp-screens/ (the .vpscreen header: one layer, the frames learned).
//
//   node scripts/test-vp-learn-e2e.cjs [--packaged <ArtLux.exe>]
// Scratch profile; kills only the app it started. Needs `npx electron-vite build` and the engine built.
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dgram = require('node:dgram');
const { encode } = require('./lib/freed.cjs');
const v210 = require('./lib/v210.cjs');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const args = process.argv.slice(2);
const EXE = args.includes('--packaged') ? path.resolve(args[args.indexOf('--packaged') + 1]) : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9397';
const FREED = +(process.env.VP_LEARN_FREED_PORT || 40177);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-learn-'));
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

function project() {
  const green = path.join(WORK, 'green.v210plate');
  const [w, h] = [192, 108];
  const px = (x, y) => { const u = x / w, v = y / h; const hot = Math.exp(-((u - 0.25) ** 2 + (v - 0.5) ** 2) / 0.05); const l = 0.15 + 0.85 * hot; return [0.08 * l + 0.02, 0.62 * l + 0.03, 0.18 * l + 0.02]; };
  fs.writeFileSync(green, Buffer.concat([v210.plateHeader({ w, h, fps: [25, 1] }), v210.pack(w, h, px)]));
  const file = path.join(WORK, 'vp-learn.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [
      { id: 'sG', name: 'Green picture', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_SDI', opacity: 1, sdi: { input: 'file', path: green, loop: true } } },
      { id: 'sV', name: 'Camera picture', x: 2, y: 0, width: 1, height: 1, rotation: 0, zIndex: 1, content: { type: 'VP_CAMERA', vpCameraId: 'cam1', opacity: 1 } },
      { id: 'sK', name: 'Key', x: 4, y: 0, width: 1, height: 1, rotation: 0, zIndex: 2, content: { type: 'VP_KEY', opacity: 1, key: { plate: 'sV', view: 'screen', camera: 'cam1', screenIds: ['screen'], learn: true, uid: 'k1' } } },
    ],
    fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [{ id: 'screen', name: 'Green screen', kind: 'plane', surfaceId: 'sG', vpWorld: true, position: { x: 0, y: 0, z: -3 }, rotation: { x: 0, y: 0, z: 0 }, scale: 2.2, visible: true }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: FREED }, axes: 'freed-zup', fovDeg: 50, overscan: 0,
      sensor: { widthMm: 24.89, heightMm: 14.0, resolution: [640, 360] } }], lenses: [] },
  }, null, 2));
  return file;
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  const fd = dgram.createSocket('udp4');
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1', ARTLUX_CDP_PORT: CDP_PORT };
  delete env.ELECTRON_RUN_AS_NODE;
  const proj = project();
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${proj}`], { env, stdio: ['ignore', log, log] });
  let pan = 0, sending = true;
  (async () => { while (sending) { fd.send(encode({ camera: 1, pan, tilt: 0, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0 }), FREED, '127.0.0.1'); await sleep(20); } })();
  let browser = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    if (!page) throw new Error('no editor page');
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!window.__vpStages)) break; await sleep(1000); }
    // 1. learn while the camera pans ±8°.
    const learn = () => page.evaluate(() => window.__vpStages.learn('k1') ?? null);
    const t0 = Date.now();
    let s = null;
    while (Date.now() - t0 < 60000) {
      pan = 8 * Math.sin((Date.now() - t0) / 700);
      s = await learn();
      if (s && s.state === 'ok' && s.frames > 40 && s.coverage > 0.9) break;
      await sleep(100);
    }
    check(!!s && s.state === 'ok' && s.learning === true && s.frames > 40, 'the Key learns its screen from the tracked camera (the app built the screen meshes + the file)', JSON.stringify(s));
    check(!!s && s.coverage > 0.9, 'the screen in view is covered', s ? `${Math.round(s.coverage * 100)} %` : '');
    pan = 0;
    // 2. learning off through the host → saved beside the project.
    const done = await page.evaluate(() => {
      const sk = window.__vpStages.doc().surfaces.find((x) => x.id === 'sK');
      if (!sk) return 'no sK';
      window.__vpStages.upsertSurface({ ...sk, content: { ...sk.content, key: { ...sk.content.key, learn: false } } });
      return 'ok';
    });
    const file = path.join(WORK, 'assets', 'vp-screens', 'sK.vpscreen');
    let head = null;
    for (let i = 0; i < 50 && !head; i++) { if (fs.existsSync(file) && fs.statSync(file).size > 256) { try { head = JSON.parse(fs.readFileSync(file).subarray(0, 256).toString().trim()); } catch { /* being written */ } } if (!head) await sleep(200); }
    check(done === 'ok' && !!head && head.type === 'artluxScreen' && head.layers === 1 && head.frames > 40, 'learning switched off: the learned screen is saved in the project (assets/vp-screens)', head ? JSON.stringify(head) : `${done}, no file at ${file}`);
    const L = fs.readFileSync(logf, 'utf8');
    check(/learned screen saved to/.test(L), 'the engine says it saved it', (L.match(/key sK: learned screen saved[^\n]*/) ?? [''])[0]);
  } catch (e) {
    check(false, 'the run', e.message);
  } finally {
    sending = false;
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    fd.close();
  }
  if (fails) console.log(`  log: ${logf}`);
  console.log(fails ? `\ntest:vp-learn-e2e FAILED (${fails})` : '\ntest:vp-learn-e2e OK');
  process.exit(fails ? 1 : 0);
})();
