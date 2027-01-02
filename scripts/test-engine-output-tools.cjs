#!/usr/bin/env node
// THE OPERATOR'S TOOLS ON AN OUTPUT THE ENGINE SHOWS — and a quit that ends cleanly.
//
//   npm run test:engine-output-tools [-- --packaged <ArtLux.exe>]
//
// Align's handles, the alignment patterns and Identify are drawn in the APP's projector window; the engine's window lies
// over it. Until 2027-01-02 the engine kept the output, so all of them did nothing on the wall, and Calibrate (which did
// hand the output back) showed BLACK for a surface only the engine draws, for as long as the session stayed open.
// Here: one WINDOWED output of a Virtual camera looking at a red box (only the engine draws that). For each tool: the app
// takes the output back (main's log says why), its window SHOWS the box (read from that window, not from the desktop), and
// the engine has the output again when the tool is put away. Then the editor is closed as a person closes it, and the
// process must end with code 0: a crash while quitting is invisible on screen (the sound addon's thread, same date).
// Scratch profile, NVAPI never reached, only its own process is ever killed. About 40 s.
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const args = process.argv.slice(2);
const EXE = args.includes('--packaged') ? path.resolve(args[args.indexOf('--packaged') + 1]) : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9398';
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-output-tools-'));
const PROFILE = path.join(WORK, 'profile');
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(100); } };
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

function boxGltf(file) {   // a 1 m cube, emissive red
  const pos = [], nrm = [], idx = [];
  for (const [n, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]]) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push(0.5 * (n[k] + a * u[k] + b * w[k])); nrm.push(...n); }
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
  const box = path.join(WORK, 'box.gltf');
  boxGltf(box);
  const file = path.join(WORK, 'tools.artlux'), c = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] };
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [{ id: 'sV', name: 'Virtual camera', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_CAMERA', vpCameraId: 'cam1', opacity: 1 } }],
    projectorOutputs: [{ surfaceId: 'sV', enabled: true, displayId: -1, cornerPin: c, warp: null, softEdge: { left: 0, right: 0, top: 0, bottom: 0, gamma: 2.2 }, gamma: 1 }],
    fixtures: [], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [{ id: 'world-box', name: 'Red box', kind: 'glb', path: box, vpWorld: true, position: { x: 0, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'fixed' }, axes: 'freed-zup', fovDeg: 50, overscan: 0.15,
      sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1280, 720] } }], lenses: [] },
  }, null, 2));
  return file;
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '0', ARTLUX_CDP_PORT: CDP_PORT };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project()}`], { env });
  let log = '', exit = null;
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  child.on('exit', (code) => { exit = code ?? -1; });
  const owner = () => (log.match(/\[engine\] (?:owns (?:the )?projector output|the app keeps the projector outputs)[^\n]*/g) || []).pop() || '';
  const engineHas = () => until(() => /owns the projector outputs/.test(owner()), 15000);
  try {
    const ver = await until(async () => { try { return JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { return null; } }, 60000);
    if (!ver) throw new Error('no CDP endpoint');
    const browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    const pageOf = (re) => until(async () => (await browser.pages()).find((p) => re.test(p.url())), 30000);
    const ed = await pageOf(/index\.html/), out = await pageOf(/projector\.html/);
    await until(() => ed.evaluate(() => !!document.querySelector('[role="tablist"] button')), 30000);
    check(await engineHas(), 'the engine shows the output', owner());
    const ctx = (name) => ed.evaluate((n) => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => x.textContent.trim() === n)?.click(); }, name);
    const press = (by, v) => ed.evaluate((by, v) => {
      const b = [...document.querySelectorAll('button')].find((x) => !x.disabled && x.getClientRects().length && (by === 'text' ? x.textContent.trim() === v : x.title.startsWith(v)));
      b?.click(); return !!b;
    }, by, v);
    // The share of the app's own output window that is the box's red (its page alone, never the desktop).
    const red = async () => {
      const b64 = await out.screenshot({ encoding: 'base64' });
      return ed.evaluate(async (b64) => {
        const bm = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(160, 90), g = c.getContext('2d'); g.drawImage(bm, 0, 0, 160, 90);
        const d = g.getImageData(0, 0, 160, 90).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 60 && d[i] > 2 * d[i + 1] && d[i] > 2 * d[i + 2]) n++;
        return n / (160 * 90);
      }, b64);
    };
    const shows = () => until(async () => { const r = await red(); return r > 0.03 ? r : 0; }, 8000);
    await ctx('Proj');
    await until(() => ed.evaluate(() => [...document.querySelectorAll('button')].some((x) => x.textContent.trim() === 'Align' && !x.disabled)), 10000);

    for (const [name, on, off, why, pic] of [
      ['Align', ['text', 'Align'], ['text', 'Aligning'], /corners are being aligned/, true],
      ['an alignment pattern', ['text', 'Grid'], ['text', 'Off'], /alignment pattern is up/, false],
      ['Identify all', ['text', 'Identify all'], ['text', 'Identify off'], /being identified/, false],
    ]) {
      check(await press(...on), `${name}: pressed`);
      check(await until(() => why.test(owner()), 8000), `${name}: the app takes the output`, owner());
      if (pic) { const r = await shows(); check(r, `${name}: the app's window shows the engine's picture, not black`, `${Math.round(r * 100)} % red`); }
      await press(...off);
      check(await engineHas(), `${name}: put away, the engine has the output again`);
    }
    // Calibrate: only in a build with the authoring half (not ArtLux Show).
    if (await press('title', 'Calibrate projector')) {
      check(await until(() => /calibration session is open/.test(owner()), 15000), 'Calibrate: the app takes the output', owner());
      await ctx('Proj');
      const r = await shows();
      check(r, 'Calibrate, then back to Outputs with the session open: a picture, not black', `${Math.round(r * 100)} % red`);
    }
    await sleep(1000);
    await ed.evaluate(() => { setTimeout(() => window.close(), 50); });   // the title bar's close, nothing changed
    await until(() => exit !== null, 20000);
    check(exit === 0, 'closing the app ends the process cleanly', exit === null ? 'still running after 20 s' : `exit code ${exit} (0x${(exit >>> 0).toString(16)})`);
  } catch (e) { check(false, 'the test ran to its end', e.message); }
  if (exit === null) { try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
  if (fails) { const f = path.join(os.tmpdir(), 'artlux-output-tools.log'); fs.writeFileSync(f, log); console.log(`  the app's log: ${f}`); }
  await sleep(500);
  try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a file still held */ }
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
