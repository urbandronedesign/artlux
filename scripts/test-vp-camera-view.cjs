#!/usr/bin/env node
// VP-UX §5.1 (UX2) END TO END — the CAMERA VIEW shows the engine's picture of a Virtual camera surface, in the EDITOR.
// A project with a tracked camera, a `vpWorld` red emissive box 2 m ahead and a VP_CAMERA surface is opened with the
// native engine (not headless: the Camera View is an editor panel). The test goes to the VP context, finds a visible
// Camera View (the split view's companion, or the dock tab), drives the camera over FreeD and reads the view's
// PICTURE canvas (the overlays are a separate canvas above it, so the centre cross does not hide the centre pixel):
//   camera looking at the box → the centre pixel is red; panned 90° → not red; back → red.
//   the blit rate (the view's own counter, window.__vpCameraView) stays ≤ 20 per second and is not zero;
//   VP-K K1: a CAMERA FEED (the test pattern, 480×270) picked in the view's picture list ("Feed: …") — its bars are in
//   the view: the red bar red, the blue bar blue (the engine's v210 decode, through the same preview door);
//   VP-K K2: a KEY (a badly lit green plate with a grey square, keyed over the test pattern) picked in the same list
//   ("Key: …") — the square grey, the screen's dark corner the pattern's white bar behind it (keyed out, no fog);
//   leaving the VP context withdraws the watch (the engine stops sending: no blit for a second).
//
//   node scripts/test-vp-camera-view.cjs [--packaged <ArtLux.exe>]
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
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9391';
const FREED = +(process.env.VP_CAMVIEW_FREED_PORT || 40153);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-camera-view-'));
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

// The world: a 1 m box with an emissive red material (test-vp-world-e2e's).
function boxGltf(file) {
  const pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, w] of faces) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push(0.5 * n[k] + 0.5 * a * u[k] + 0.5 * b * w[k]); nrm.push(...n); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 }, emissiveFactor: [1, 0, 0] }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' }],
  }));
}

function project() {
  // K2's plate: a badly lit green screen (2.5 stops of falloff to the corners) with a grey square in front.
  const plate = path.join(WORK, 'badly-lit.v210plate');
  {
    const [w, h] = [192, 108];
    const px = (x, y) => {
      if (x >= 72 && x < 120 && y >= 30 && y < 78) return [0.5, 0.5, 0.5];
      const u = x / w - 0.5, v = y / h - 0.5, r2 = (u * u + v * v) / 0.5;
      const light = Math.pow(2, -2.5 * r2), grey = 0.35 * r2;
      return [0.10, 0.62, 0.20].map((c) => (c * (1 - grey) + 0.30 * grey) * light);
    };
    fs.writeFileSync(plate, Buffer.concat([v210.plateHeader({ w, h, fps: [25, 1] }), v210.pack(w, h, px)]));
  }
  const box = path.join(WORK, 'box.gltf');
  boxGltf(box);
  const file = path.join(WORK, 'vp-camera-view.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [{ id: 'sV', name: 'Virtual camera', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_CAMERA', vpCameraId: 'cam1', opacity: 1 } },
      { id: 'sF', name: 'Pattern', x: 2, y: 0, width: 1, height: 1, rotation: 0, zIndex: 1, content: { type: 'VP_SDI', opacity: 1, sdi: { input: 'pattern', w: 480, h: 270, fps: 50 } } },
      { id: 'sG', name: 'Green plate', x: 4, y: 0, width: 1, height: 1, rotation: 0, zIndex: 2, content: { type: 'VP_SDI', opacity: 1, sdi: { input: 'file', path: plate, loop: true } } },
      { id: 'sK', name: 'Key', x: 6, y: 0, width: 1, height: 1, rotation: 0, zIndex: 3, content: { type: 'VP_KEY', opacity: 1, key: { plate: 'sG', background: 'sF' } } }],
    fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [{ id: 'world-box', name: 'Red box', kind: 'glb', path: box, vpWorld: true, position: { x: 0, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: FREED }, axes: 'freed-zup', fovDeg: 50, overscan: 0.15,
      sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1280, 720] } }], lenses: [] },
  }, null, 2));
  return file;
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  // Output off: the engine owns nothing — the Camera View alone must make it draw the Virtual camera.
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const fd = dgram.createSocket('udp4');
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1', ARTLUX_CDP_PORT: CDP_PORT };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project()}`], { env, stdio: ['ignore', log, log] });
  let pose = { pan: 0, tilt: 0 }, sending = true;
  (async () => { while (sending) { fd.send(encode({ camera: 1, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0, ...pose }), FREED, '127.0.0.1'); await sleep(20); } })();
  let browser = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    if (!page) throw new Error('no editor page');
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button'))) break; await sleep(1000); }
    await sleep(3000);
    const rail = await page.evaluate(() => { const b = [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === 'VP'); b?.click(); return !!b; });
    if (!rail) throw new Error('no VP rail entry');
    await sleep(2000);
    // A VISIBLE Camera View: the companion (split view) first; else open its dock tab.
    const visibleView = () => page.evaluate(() => [...document.querySelectorAll('[data-vp-camera-picture]')].some((c) => c.clientWidth > 40 && c.clientHeight > 40));
    // The COMPANION itself (split view beside the 3D scene), under the dockable shell — the default. It used to be
    // unreachable there (only the dock tab mounted); WorkspaceShell + DockRenderer now pair a 3D context's companion.
    const companion = await page.evaluate(() => [...document.querySelectorAll('[data-vp-camera-view="vp.viewport.camera"]')].some((c) => c.clientWidth > 120 && c.clientHeight > 80));
    check(companion, 'the Camera View companion is shown beside the 3D scene (split view, dockable shell)');
    if (!await visibleView()) {
      await page.evaluate(() => { [...document.querySelectorAll('button, [role="tab"]')].find((x) => (x.textContent || '').trim() === 'Camera View')?.click(); });
      await sleep(1500);
    }
    check(await visibleView(), 'the VP context shows a Camera View (companion or dock tab)');
    // The centre pixel of the visible view's PICTURE canvas.
    const centre = () => page.evaluate(() => {
      const c = [...document.querySelectorAll('[data-vp-camera-picture]')].filter((x) => x.clientWidth > 40).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!c || !c.width) return null;
      const d = c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
      return [d[0], d[1], d[2], d[3]];
    });
    const red = (c) => !!c && c[0] > 150 && c[1] < 60 && c[2] < 60;
    const notRed = (c) => !!c && !(c[0] > 120 && c[0] > 2 * c[1] && c[0] > 2 * c[2]);
    const until = async (pred, ms) => { const t0 = Date.now(); let c = null; while (Date.now() - t0 < ms) { c = await centre(); if (pred(c)) return c; await sleep(100); } return c; };
    let c = await until(red, 45000);
    check(red(c), 'the camera looks at the box: the Camera View\'s centre pixel is red', JSON.stringify(c));
    pose = { pan: 90, tilt: 0 };
    c = await until(notRed, 4000);
    check(notRed(c), 'the camera pans 90° away: the centre pixel is not red', JSON.stringify(c));
    pose = { pan: 0, tilt: 0 };
    c = await until(red, 4000);
    check(red(c), 'and back: red again', JSON.stringify(c));
    // The blit rate while the camera MOVES (every engine frame is new): ≤ 20 / s, and not zero.
    let moving = true;
    (async () => { let t = 0; while (moving) { pose = { pan: 10 * Math.sin(t), tilt: 0 }; t += 0.05; await sleep(20); } })();
    const blits = () => page.evaluate(() => Object.values(window.__vpCameraView || {}).reduce((s, v) => s + (v.blits || 0), 0));
    const b0 = await blits(), t0 = Date.now();
    await sleep(5000);
    const b1 = await blits(), secs = (Date.now() - t0) / 1000;
    const rate = (b1 - b0) / secs;
    check(rate > 2 && rate <= 21, 'the Camera View blits at ≤ 20 Hz while the camera moves', `${rate.toFixed(1)} blits/s`);
    moving = false;
    // VP-K K1: the CAMERA FEED in the same view — picked from its picture list.
    const picked = await page.evaluate(() => {
      const sel = [...document.querySelectorAll('select[aria-label="Picture"]')].find((x) => x.offsetParent);
      if (!sel) return null;
      const opt = [...sel.options].find((o) => /^Feed: /.test(o.text));
      if (!opt) return [...sel.options].map((o) => o.text).join(' | ');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, opt.value);
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return opt.text;
    });
    check(picked === 'Feed: Pattern', 'the Camera View lists the Camera feed in its picture list, and picks it', String(picked));
    // A point of the PICTURE (480×270 pattern coordinates) in the letterboxed view canvas.
    const at = (px, py) => page.evaluate((px, py) => {
      const c = [...document.querySelectorAll('[data-vp-camera-picture]')].filter((x) => x.clientWidth > 40).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!c || !c.width) return null;
      const s = Math.min(c.width / 480, c.height / 270), x0 = (c.width - 480 * s) / 2, y0 = (c.height - 270 * s) / 2;
      const d = c.getContext('2d').getImageData(Math.floor(x0 + px * s), Math.floor(y0 + py * s), 1, 1).data;
      return [d[0], d[1], d[2]];
    }, px, py);
    let rb = null;
    for (let i = 0; i < 80; i++) { rb = [await at(330, 162), await at(390, 162)]; if (rb[0] && rb[0][0] > 200 && rb[0][1] < 50 && rb[0][2] < 50 && rb[1][2] > 200 && rb[1][0] < 50 && rb[1][1] < 50) break; await sleep(100); }
    const good = !!rb[0] && rb[0][0] > 200 && rb[0][1] < 50 && rb[0][2] < 50 && rb[1][2] > 200 && rb[1][0] < 50 && rb[1][1] < 50;
    check(good, 'the feed’s test pattern is in the view: the red bar red, the blue bar blue', JSON.stringify(rb));
    // VP-K K2: the KEY in the same view.
    const pickedK = await page.evaluate(() => {
      const sel = [...document.querySelectorAll('select[aria-label="Picture"]')].find((x) => x.offsetParent);
      const opt = sel && [...sel.options].find((o) => /^Key: /.test(o.text));
      if (!opt) return sel ? [...sel.options].map((o) => o.text).join(' | ') : null;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, opt.value);
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return opt.text;
    });
    check(pickedK === 'Key: Key', 'the Camera View lists the Key, and picks it', String(pickedK));
    // The key is the plate's size (192×108); the corner (u 0.06, v 0.08) lies over the pattern's white bar.
    const atK = (u, v) => page.evaluate((u, v) => {
      const c = [...document.querySelectorAll('[data-vp-camera-picture]')].filter((x) => x.clientWidth > 40).sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!c || !c.width) return null;
      const s = Math.min(c.width / 192, c.height / 108), x0 = (c.width - 192 * s) / 2, y0 = (c.height - 108 * s) / 2;
      const d = c.getContext('2d').getImageData(Math.floor(x0 + u * 192 * s), Math.floor(y0 + v * 108 * s), 1, 1).data;
      return [d[0], d[1], d[2]];
    }, u, v);
    let kq = null;
    const greyish = (c) => !!c && Math.abs(c[0] - 128) < 16 && Math.abs(c[1] - 128) < 16 && Math.abs(c[2] - 128) < 16;
    const white = (c) => !!c && c[0] > 235 && c[1] > 235 && c[2] > 235;
    for (let i = 0; i < 80; i++) { kq = [await atK(0.5, 0.5), await atK(0.06, 0.08)]; if (greyish(kq[0]) && white(kq[1])) break; await sleep(100); }
    check(greyish(kq[0]) && white(kq[1]), 'the key in the view: the grey square kept, the badly lit corner keyed out to the white bar behind it', JSON.stringify(kq));
    // Leaving the context: the view unmounts, the watch is withdrawn, nothing blits.
    await page.evaluate(() => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() !== 'VP')?.click(); });
    await sleep(1500);
    const gone = await page.evaluate(() => Object.keys(window.__vpCameraView || {}).length);
    check(gone === 0, 'leaving the VP context unmounts the Camera View', `${gone} view(s) left`);
    const L = fs.readFileSync(logf, 'utf8');
    check(/preview: sV → the editor at/.test(L), 'the engine previews the Virtual camera surface through the film-preview door', (L.match(/preview: sV[^\n]*/) ?? [''])[0]);
  } catch (e) {
    check(false, 'the run', e.message);
  } finally {
    sending = false;
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    fd.close();
  }
  if (fails) console.log(`  log: ${logf}`);
  console.log(fails ? `\ntest:vp-camera-view FAILED (${fails})` : '\ntest:vp-camera-view OK');
  process.exit(fails ? 1 : 0);
})();
