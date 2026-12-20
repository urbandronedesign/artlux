#!/usr/bin/env node
// VP-UX UX3 END TO END — a VP STAGE built from the UI, in the real app with the native engine. The gate of plans/vp-ux.md
// §9: the docs' 14-step recipe in ONE Stage, ≤ 5 actions. A project with a tracked camera, a screen mesh ("Wall") and a
// red emissive box — and NO surface, NO projection, NO world flag. In the Virtual Production workspace:
//   action 1  New stage                      (picks Camera 1; outside view = a stage eye)
//   action 2  tick "Wall" under Screens
//   action 3  tick "Red box" under World
// then it checks, through the app and the engine:
//   • the Camera View (which finds a Virtual camera surface of Camera 1 — only the Stage made one) shows the box: the
//     centre pixel red, panned away not red, back red — so the compiled surface reaches the engine;
//   • the Stage reads "● Ready" — tracking received, and the document matches the Stage (no drift);
//   • saving writes the compiled primitives to the file: the inner VP_CAMERA surface, the wall projected from vp:cam1
//     bound to it with its feather and the eye's outside view, the box marked vpWorld, the eye camera, the overscan;
//   • a hand edit is never reverted: the file is not the judge here — the Stage's banner is (unit-tested in
//     test:vp-stage); this test proves Delete ▸ "Remove them too" takes the Stage's pieces away and releases the wall.
//
//   node scripts/test-vp-stage-e2e.cjs [--packaged <ArtLux.exe>]
// Scratch profile; kills only the app it started. Needs `npx electron-vite build` and the engine built.
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dgram = require('node:dgram');
const { encode } = require('./lib/freed.cjs');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const args = process.argv.slice(2);
const EXE = args.includes('--packaged') ? path.resolve(args[args.indexOf('--packaged') + 1]) : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9393';
const FREED = +(process.env.VP_STAGE_FREED_PORT || 40154);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-stage-e2e-'));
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

const FILE = path.join(WORK, 'vp-stage.artlux');
function project() {
  const box = path.join(WORK, 'box.gltf');
  boxGltf(box);
  const at = (z) => ({ position: { x: 0, y: 0, z }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true });
  fs.writeFileSync(FILE, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [], fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [{ id: 'wall', name: 'Wall', path: box, ...at(-4) }, { id: 'world-box', name: 'Red box', path: box, ...at(-2) }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: FREED }, axes: 'freed-zup', fovDeg: 50,
      sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1280, 720] } }], lenses: [] },
  }, null, 2));
  return FILE;
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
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
    const text = () => page.evaluate(() => document.body.innerText);

    // ── The three actions ──
    let actions = 0;
    const clickButton = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === l); b?.click(); return !!b; }, label);
    const tick = (list, name) => page.evaluate((l, n) => {
      const lab = [...document.querySelectorAll(`[data-vp-stage-list="${l}"] label`)].find((x) => (x.textContent || '').trim() === n);
      const box = lab?.querySelector('input[type=checkbox]');
      if (!box || box.checked) return false;
      box.click(); return true;
    }, list, name);
    check(await clickButton('New stage'), 'action 1: New stage'); actions++;
    await sleep(800);
    check(await tick('screens', 'Wall'), 'action 2: tick Wall under Screens'); actions++;
    await sleep(800);
    check(await tick('world', 'Red box'), 'action 3: tick Red box under World'); actions++;
    check(actions <= 5, `the recipe took ${actions} actions (gate: ≤ 5)`);

    // ── The engine draws the Stage's camera view ──
    const visibleView = () => page.evaluate(() => [...document.querySelectorAll('[data-vp-camera-picture]')].some((c) => c.clientWidth > 40 && c.clientHeight > 40));
    for (let i = 0; i < 10 && !await visibleView(); i++) await sleep(500);
    if (!await visibleView()) { await page.evaluate(() => { [...document.querySelectorAll('button, [role="tab"]')].find((x) => (x.textContent || '').trim() === 'Camera View')?.click(); }); await sleep(1500); }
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
    check(red(c), 'the Stage\'s camera view reaches the engine: the Camera View\'s centre pixel is red', JSON.stringify(c));
    pose = { pan: 90, tilt: 0 };
    c = await until(notRed, 4000);
    check(notRed(c), 'panned 90° away: not red', JSON.stringify(c));
    pose = { pan: 0, tilt: 0 };
    c = await until(red, 4000);
    check(red(c), 'and back: red', JSON.stringify(c));

    // ── The Stage says Ready (tracking + the document matches it) ──
    let t = '';
    for (let i = 0; i < 20; i++) { t = await text(); if (/● Ready/.test(t)) break; await sleep(250); }
    check(/● Ready/.test(t), 'the Stage reads "● Ready"', (t.match(/(▲|■|○|●) (No camera|Camera gone|Tracking lost|No tracking|Modified|No screens|No world|Ready)/) ?? ['(no status)'])[0]);
    check(/camera view \(surface\)/.test(t) && /Stage 1 eye \(fixed camera\)/.test(t), 'the inspector lists what the Stage made (camera view, outside view, the eye)');

    // ── Save: the compiled primitives are in the file ──
    // Judged by the file's mtime — a file that was never written must not pass the checks below by default.
    // Ctrl+S is a NATIVE menu accelerator (src/main/menu.ts), which a CDP key press never reaches — so the test saves
    // through the host's own save (host.project.save, what the calibration wizards call), via the plugin's test hook.
    const save = async () => {
      const m0 = fs.statSync(FILE).mtimeMs;
      const ok = await page.evaluate(() => window.__vpStages?.save?.());
      if (!ok) return null;
      for (let i = 0; i < 30; i++) { await sleep(300); try { if (fs.statSync(FILE).mtimeMs !== m0) { await sleep(300); return JSON.parse(fs.readFileSync(FILE, 'utf8')); } } catch { /* writing */ } }
      return null;
    };
    let saved = await save();
    if (saved && !saved.vp?.stages?.length) saved = null;
    check(!!saved, 'saving writes the project with its Stage');
    if (saved) {
      const st = saved.vp.stages[0];
      const inner = saved.surfaces.find((s) => s.id === st.managed.innerSurface);
      const outer = saved.surfaces.find((s) => s.id === st.managed.outerSurface);
      const wall = saved.scene3D.models.find((m) => m.id === 'wall');
      const boxm = saved.scene3D.models.find((m) => m.id === 'world-box');
      const eye = saved.vp.cameras.find((k) => k.id === st.managed.eye);
      check(st.camera === 'cam1' && st.screens.join() === 'wall' && st.world.models.join() === 'world-box', 'the Stage: Camera 1, screen Wall, world Red box', JSON.stringify(st));
      check(inner?.content?.type === 'VP_CAMERA' && inner.content.vpCameraId === 'cam1', 'the inner surface: a Virtual camera of cam1', JSON.stringify(inner?.content));
      check(!!eye && eye.source.kind === 'fixed' && outer?.content?.vpCameraId === eye.id, 'the stage eye and its outside-view surface');
      check(wall?.surfaceId === inner?.id && wall.uvMode === 'projected' && wall.uvProjFrom === 'vp:cam1' && wall.uvProjSoft === st.inner.feather,
        'the wall: bound to the camera view, projected from vp:cam1, feathered', JSON.stringify({ s: wall?.surfaceId, m: wall?.uvMode, f: wall?.uvProjFrom, soft: wall?.uvProjSoft }));
      check(wall?.uvProjUnder?.surfaceId === outer?.id && wall.uvProjUnder.from === `vp:${eye?.id}`, 'the wall\'s outside view: the outer surface from the eye');
      check(boxm?.vpWorld === true && !wall?.vpWorld, 'the box is the world; the wall is not');
      check(saved.vp.cameras.find((k) => k.id === 'cam1')?.overscan === st.inner.overscan, 'the camera carries the Stage\'s overscan', String(saved.vp.cameras.find((k) => k.id === 'cam1')?.overscan));
    }

    // ── Delete ▸ Remove them too ──
    await page.evaluate(() => { [...document.querySelectorAll('button')].find((x) => x.getAttribute('title') === 'Delete this Stage')?.click(); });
    await sleep(600);
    check(await clickButton('Remove them too'), 'Delete asks, and "Remove them too" is offered');
    await sleep(1200);
    t = await text();
    check(/No Stage yet/.test(t), 'the Stage is gone from the outline');
    const after = await save();
    if (after) {
      check(!after.vp?.stages?.length, 'the saved file has no Stage');
      const wall = after.scene3D.models.find((m) => m.id === 'wall');
      // (A project saved with NO surface reopens with the app's default "Surface 1" — App applyProjectData — not the Stage's.)
      check(!after.surfaces.some((s) => s.content?.type === 'VP_CAMERA') && after.vp.cameras.length === 1, 'its surfaces and its eye are removed', `${JSON.stringify(after.surfaces.map((s) => [s.id, s.name, s.content?.type]))}, ${after.vp.cameras.length} camera(s)`);
      check(!wall?.uvProjFrom && !wall?.surfaceId && !wall?.uvProjUnder, 'the wall is released', JSON.stringify(wall));
    } else check(false, 'saved after the delete');
  } catch (e) {
    check(false, 'the run', e.message);
  } finally {
    sending = false;
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    fd.close();
  }
  if (fails) console.log(`  log: ${logf}`);
  console.log(fails ? `\ntest:vp-stage-e2e FAILED (${fails})` : '\ntest:vp-stage-e2e OK');
  process.exit(fails ? 1 : 0);
})();
