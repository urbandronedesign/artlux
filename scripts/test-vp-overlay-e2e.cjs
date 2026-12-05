#!/usr/bin/env node
// VP-UX UX4 END TO END — the INNER-FRUSTUM BORDER lands on the projected picture's edge, in pixels, in the real app's 3D
// view (plans/vp-ux.md §9's UX4 gate). A 4 × 3 m wall 3 m in front of a FreeD-tracked camera (fov 30°, overscan 20 %,
// no feather), projected from it (`uvProjFrom: vp:cam1`) with a SOLID RED image surface. In the VP workspace:
//   1. "Show in 3D ▸ Frustum border on screens" is clicked OFF, the 3D view is captured; clicked ON, captured again. The
//      difference is the border, nothing else. Along rows through the wall, from each side inward:
//        • the first line (the picture's edge) is on the red picture's edge — within 2 device px;
//        • a second line (the camera's frame) lies INSIDE the red, as overscan says it must;
//   2. the tracker pans the camera 4° — the picture moves, and the border moves with it (checked the same way);
//   3. "Set stage origin from tracker now" after that pan: the stage turns by the camera's heading and the picture goes
//      back where it was before the pan; "Restore the previous origin" puts the old values back exactly;
//   4. the 3D handle on the selected camera's stage origin: a drag moves the origin in the document, not the view;
//   5. the latency ghost: with a delay set it is drawn once the Health tab is open.
//
//   node scripts/test-vp-overlay-e2e.cjs [--packaged <ArtLux.exe>]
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
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9394';
const FREED = +(process.env.VP_OVERLAY_FREED_PORT || 40164);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-overlay-e2e-'));
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

// ── The assets: a 4 × 3 quad (glTF, UVs) and a solid red image ──
function quadGltf(file, w, h) {
  const pos = [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0];
  const nrm = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1];
  const uv = [0, 1, 1, 1, 1, 0, 0, 0];
  const idx = [0, 1, 2, 0, 2, 3];
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
  const pb = f32(pos), nb = f32(nrm), ub = f32(uv), ib = Buffer.from(new Uint16Array([...idx]).buffer);
  const buf = Buffer.concat([pb, nb, ub, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Screen' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.1, 0.1, 0.1, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length },
      { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ub.length }, { buffer: 0, byteOffset: pb.length + nb.length + ub.length, byteLength: ib.length }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-w / 2, -h / 2, 0], max: [w / 2, h / 2, 0] },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' }, { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' }],
  }));
}
function solidPng(file, rgb) {
  const png = new PNG({ width: 64, height: 64 });
  for (let i = 0; i < 64 * 64; i++) png.data.set([...rgb, 255], i * 4);
  fs.writeFileSync(file, PNG.sync.write(png));
}

const FILE = path.join(WORK, 'vp-overlay.artlux');
function project() {
  const quad = path.join(WORK, 'wall.gltf'), red = path.join(WORK, 'red.png');
  quadGltf(quad, 4, 3);
  solidPng(red, [255, 0, 0]);
  fs.writeFileSync(FILE, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [{ id: 'red', name: 'Red', x: 0.02, y: 0.02, width: 0.3, height: 0.2, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: red, opacity: 1 } }],
    fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: {
      models: [{ id: 'wall', name: 'Wall', path: quad, position: { x: 0, y: 0, z: -3 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true,
        surfaceId: 'red', uvMode: 'projected', uvProjFrom: 'vp:cam1', uvProjSoft: 0 }],
      // A viewer beside and above the tracked camera: the wall nearly square-on, the camera's own frustum lines off the
      // picture's edges (they would otherwise draw over the very pixels being measured).
      views: [{ id: 'tv', name: 'Overlay test', kind: 'persp', position: [1.4, 1.0, 2.2], target: [0, 0, -3] }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false,
    },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: FREED }, axes: 'freed-zup', fovDeg: 30, overscan: 0.2,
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
    await sleep(2500);

    // The saved view: pick it in the 3D view's view <select> (React listens to the native setter + a bubbling change).
    const viewed = await page.evaluate(() => {
      const sel = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'named:tv'));
      if (!sel) return false;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, 'named:tv');
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    });
    check(viewed, 'the 3D view looks from the test view');
    await sleep(2500);

    // The 3D view's canvas: the largest visible canvas that is not the Camera View's picture.
    const rect = () => page.evaluate(() => {
      const c = [...document.querySelectorAll('canvas')].filter((x) => !x.hasAttribute('data-vp-camera-picture') && x.clientWidth > 100 && x.clientHeight > 100)
        .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
      if (!c) return null;
      const r = c.getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    });
    const shot = async () => {
      const r = await rect();
      const buf = await page.screenshot({ clip: r, type: 'png', captureBeyondViewport: false });
      return PNG.sync.read(Buffer.from(buf));
    };
    const toggleBorder = () => page.evaluate(() => {
      const lab = [...document.querySelectorAll('label')].find((x) => (x.textContent || '').trim() === 'Frustum border on screens');
      lab?.querySelector('input[type=checkbox]')?.click();
      return lab?.querySelector('input[type=checkbox]')?.checked ?? null;
    });
    const isRed = (d, i) => d[i] > 150 && d[i + 1] < 90 && d[i + 2] < 90;

    // Wait for the projected picture to be in the view (the tracker spoke, the editor re-aimed).
    let base = null;
    for (let i = 0; i < 60; i++) {
      base = await shot();
      let n = 0;
      for (let k = 0; k < base.data.length; k += 4 * 7) if (isRed(base.data, k)) n++;
      if (n > 200) break;
      await sleep(500);
    }

    /** Border OFF, then ON: the rows through the red picture, the red run's two ends, and the line clusters beside them. */
    async function measure(tag) {
      if (await toggleBorder() !== false) await toggleBorder();   // → OFF
      await sleep(700);
      const off = await shot();
      await toggleBorder();                                        // → ON
      await sleep(700);
      const on = await shot();
      if (process.env.VP_OVERLAY_SHOTS) { fs.writeFileSync(path.join(process.env.VP_OVERLAY_SHOTS, `${tag}-off.png`), PNG.sync.write(off)); fs.writeFileSync(path.join(process.env.VP_OVERLAY_SHOTS, `${tag}-on.png`), PNG.sync.write(on)); }
      const W = off.width, H = off.height;
      if (on.width !== W || on.height !== H) return { ok: false, why: 'shots differ in size' };
      const diff = (x, y) => { const i = (y * W + x) * 4; return Math.max(Math.abs(on.data[i] - off.data[i]), Math.abs(on.data[i + 1] - off.data[i + 1]), Math.abs(on.data[i + 2] - off.data[i + 2])); };
      // Rows with a long red run.
      const rows = [];
      for (let y = 0; y < H; y += 3) {
        let x0 = -1, x1 = -1;
        for (let x = 0; x < W; x++) if (isRed(off.data, (y * W + x) * 4)) { if (x0 < 0) x0 = x; x1 = x; }
        if (x0 >= 0 && x1 - x0 > W * 0.15) rows.push({ y, x0, x1 });
      }
      if (rows.length < 6) return { ok: false, why: `only ${rows.length} red rows` };
      // The middle half of those rows (away from the top / bottom edges, where the side lines meet the horizontal ones).
      const mid = rows.slice(Math.floor(rows.length / 4), Math.ceil((rows.length * 3) / 4));
      const LINE = 110;  // a line (≥ 170 over red or black), not the band's tint (≈ 60 over red: blended in linear light)
      const errs = [], inside = [];
      for (const r of mid) {
        // Left side: from 12 px outside the red edge inward — the first line cluster's centre, then the next one.
        const clusters = (from, to, step) => {
          const out = [];
          let cur = null;
          for (let x = from; step > 0 ? x <= to : x >= to; x += step) {
            if (x < 0 || x >= W) continue;
            if (diff(x, r.y) > LINE) { if (!cur) cur = { a: x, b: x }; else cur.b = x; } else if (cur) { out.push((cur.a + cur.b) / 2); cur = null; }
          }
          if (cur) out.push((cur.a + cur.b) / 2);
          return out;
        };
        const mx = Math.round((r.x0 + r.x1) / 2);
        const L = clusters(r.x0 - 12, mx, 1), R = clusters(r.x1 + 12, mx, -1);
        if (L.length) errs.push(Math.abs(L[0] - r.x0)); else errs.push(Infinity);
        if (R.length) errs.push(Math.abs(R[0] - r.x1)); else errs.push(Infinity);
        inside.push(L.length >= 2 && L[1] > r.x0 + 2 && R.length >= 2 && R[1] < r.x1 - 2);
      }
      errs.sort((a, b) => a - b);
      const med = errs[Math.floor(errs.length / 2)], p90 = errs[Math.floor(errs.length * 0.9)];
      const frameOk = inside.filter(Boolean).length / inside.length;
      console.log(`    ${tag}: ${mid.length} rows, picture-edge error median ${med} px, p90 ${p90} px; frame line inside on ${(frameOk * 100).toFixed(0)} % of rows; red run ${mid[0].x0}…${mid[0].x1}`);
      return { ok: true, med, p90, frameOk, x0: mid[Math.floor(mid.length / 2)].x0 };
    }

    console.log('1. the border on the picture\'s edge');
    const a = await measure('still');
    check(a.ok && a.med <= 2 && a.p90 <= 3, 'the picture-edge line sits on the red picture\'s edge (median ≤ 2 px, p90 ≤ 3 px)', a.ok ? `${a.med} / ${a.p90} px` : a.why);
    check(a.ok && a.frameOk >= 0.8, 'the camera-frame line lies inside the picture (overscan 20 %)', a.ok ? `${(a.frameOk * 100).toFixed(0)} % of rows` : a.why);

    console.log('2. it follows the tracker');
    pose = { pan: 4, tilt: 0 };
    await sleep(2000);
    const b = await measure('panned 4°');
    check(b.ok && a.ok && Math.abs(b.x0 - a.x0) > 8, 'the picture moved', b.ok && a.ok ? `${a.x0} → ${b.x0} px` : '');
    check(b.ok && b.med <= 2 && b.p90 <= 3, 'and the border moved with it', b.ok ? `${b.med} / ${b.p90} px` : b.why);

    console.log('3. set stage origin from tracker now');
    const clickButton = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === l); b?.click(); return !!b; }, label);
    const stageOf = () => page.evaluate(() => window.__vpStages.doc().vp.cameras.find((c) => c.id === 'cam1').stage);
    await page.evaluate(() => { document.querySelector('[aria-label="Camera 1"]')?.click(); });
    await sleep(600);
    const s0 = await stageOf();
    check(await clickButton('Set stage origin from tracker now'), 'the button is in the camera’s Placement');
    await sleep(800);
    const s1 = await stageOf();
    const yawDeg = (q) => (2 * Math.atan2(q[1], q[3]) * 180) / Math.PI;
    check(Math.abs(s1.r[0]) < 1e-6 && Math.abs(s1.r[2]) < 1e-6 && Math.abs(Math.abs(yawDeg(s1.r)) - 4) < 0.2, 'the stage turns about the vertical by the camera’s 4° heading', `${yawDeg(s1.r).toFixed(2)}°`);
    await sleep(1500);
    const c = await measure('origin set');
    check(c.ok && a.ok && Math.abs(c.x0 - a.x0) <= 3, 'the picture is back where it was before the pan (the camera now looks straight ahead)', c.ok && a.ok ? `${a.x0} → ${b.x0} → ${c.x0} px` : '');
    check(await clickButton('Restore the previous origin'), 'Restore the previous origin is offered');
    await sleep(800);
    const s2 = await stageOf();
    check(JSON.stringify(s2) === JSON.stringify(s0), 'and puts the old origin back exactly', JSON.stringify(s2));

    console.log('4. the 3D handle (Move) on the selected camera’s stage origin');
    const giz = await page.evaluate(() => (window.__artluxGizmos ? window.__artluxGizmos() : []));
    check(giz.length === 1, 'one handle in the 3D view', JSON.stringify(giz));
    if (giz.length === 1) {
      const g = giz[0];
      await page.mouse.move(g.x, g.y);
      await sleep(200);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) { await page.mouse.move(g.x + i * 5, g.y); await sleep(30); }
      await page.mouse.up();
      await sleep(800);
      const s3 = await stageOf();
      const moved = Math.hypot(s3.t[0] - s2.t[0], s3.t[1] - s2.t[1], s3.t[2] - s2.t[2]);
      check(moved > 0.05, 'dragging it moves the stage origin in the document', `${JSON.stringify(s2.t)} → ${JSON.stringify(s3.t)}`);
      const view = await page.evaluate(() => window.__artluxView3d && window.__artluxView3d());
      check(!!view && JSON.stringify(view.position) === JSON.stringify([1.4, 1, 2.2]), 'and the view camera did not orbit', JSON.stringify(view && view.position));
    }

    console.log('5. the latency ghost (a delay set, Health closed → open)');
    const ghosts = () => page.evaluate(() => (window.__vpGhosts ? window.__vpGhosts() : null));
    // The delay, from the camera inspector: select Camera 1 in the browser, type 200 in "Delay (ms)".
    await page.evaluate(() => { document.querySelector('[aria-label="Camera 1"]')?.click(); });
    await sleep(600);
    const typed = await page.evaluate(() => {
      const lab = [...document.querySelectorAll('label, span, div')].find((x) => (x.textContent || '').trim() === 'Delay (ms)');
      let el = lab, inp = null;
      for (let i = 0; i < 4 && el && !inp; i++) { inp = el.querySelector('input'); el = el.parentElement; }
      if (!inp) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, '200');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    });
    check(typed, 'the delay is set from the camera inspector');
    await sleep(1500);
    const before = await ghosts();
    const healthWasOpen = await page.evaluate(() => [...document.querySelectorAll('[role="tab"], button')].some((x) => /VP Health/.test(x.textContent || '') && x.getAttribute('aria-selected') === 'true'));
    if (!healthWasOpen) check(Array.isArray(before) && before.length === 0, 'no ghost while Health is closed', JSON.stringify(before));
    else console.log('    (Health is already the open dock tab in this workspace — the "no ghost while closed" half is not checked)');
    await page.evaluate(() => { [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'Open VP Health (graphs)')?.click(); });
    let after = null;
    for (let i = 0; i < 20; i++) { after = await ghosts(); if (after && after.includes('cam1')) break; await sleep(250); }
    check(Array.isArray(after) && after.includes('cam1'), 'with Health open, Camera 1 has its latency ghost', JSON.stringify(after));
  } catch (e) {
    fails++;
    console.log(`  FAIL  ${e && e.stack || e}`);
  } finally {
    sending = false;
    try { fd.close(); } catch { /* closed */ }
    try { await browser?.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* already gone */ }
    await sleep(800);
    if (fails) console.log(`  (app log: ${logf})`);
    else { try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a handle may linger */ } }
  }
  console.log(fails ? `\n${fails} FAILED` : '\nall ok');
  process.exit(fails ? 1 : 0);
})();
