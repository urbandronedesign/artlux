#!/usr/bin/env node
// VP3-2 END TO END, ON THE WIRE — the whole app, not the engine alone: a PROJECT FILE with a tracked camera, a world
// model marked `vpWorld` and a surface whose content is the Virtual camera, opened headless with the native engine.
// What it proves that test-engine-vp-world cannot: the app builds the world document (venueLink.vpWorldDoc), sends the
// camera set (`vp`) and the VP_CAMERA surface with its size, and the engine's picture reaches a fixture's Art-Net bytes.
//   a pixel fixture samples the middle of the Virtual camera surface; the world is one emissive red box 2 m ahead.
//   camera looking at it → the LED is red; panned 90° → black.
//
// --full (VP3-4): the surface's Look is Full — the app must build `content.world3d` from the DOCUMENT (venueLink.vpWorld3d)
// with no 3D view mounted (headless never mounts one), and say so in the log; the LED checks hold either way (the engine
// falls back to the Simple look when it does not draw Full).
//
//   node scripts/test-vp-world-e2e.cjs [--full] [--packaged node_modules/electron/dist/electron.exe]
// Scratch profile; kills only the app it started.
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dgram = require('node:dgram');
const { encode } = require('./lib/freed.cjs');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const args = process.argv.slice(2);
const EXE = args.includes('--packaged') ? path.resolve(args[args.indexOf('--packaged') + 1]) : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const FULL = args.includes('--full');
// --stage (UX3): the project holds NO surface and NO world flag — only a VP STAGE written into the file, never applied
// (`managed` empty). The plugin's own pass gives it its first compile on load, headless, with no UI: the inner surface
// appears under its readable id (`<stage>-inner`), which the fixture samples.
const STAGE = args.includes('--stage');
const ART = +(process.env.VP_E2E_ART_PORT || 6498);      // Art-Net out, not 6454 (the app's own input socket)
const FREED = +(process.env.VP_E2E_FREED_PORT || 40151);    // not Mars's 40000
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-world-e2e-'));
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

// The world: a 1 m box with an emissive red material (unlit-safe), as a glTF with an embedded buffer.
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
  const box = path.join(WORK, 'box.gltf');
  boxGltf(box);
  const file = path.join(WORK, 'vp-world.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: STAGE ? [{ id: 'other', name: 'Other', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'NONE' } }]
      : [{ id: 'sV', name: 'Virtual camera', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_CAMERA', vpCameraId: 'cam1', opacity: 1, ...(FULL ? { look: 'full' } : {}) } }],
    // Fixtures sit in STAGE-canvas coordinates. A Stage puts its surface in a corner tile (vpStage.managedRect: x 0.02,
    // y 0.02, 0.3 wide, the camera's aspect tall) — so with --stage the LED is at that tile's centre.
    fixtures: [{ id: 'f1', name: 'centre LED', surfaceId: STAGE ? 'stA-inner' : 'sV', ...(STAGE ? { x: 0.12, y: 0.02 + 0.15 * 720 / 1280 - 0.002 } : { x: 0.45, y: 0.498 }), width: 0.1, height: 0.004, rotation: 0, reverse: false, colorData: [],
      startAddress: 1, ledCount: 1, universe: 0, colorOrder: 'RGB', channelsPerPixel: 3 }],
    controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [{ id: 'world-box', name: 'Red box', kind: 'glb', path: box, ...(STAGE ? {} : { vpWorld: true }), position: { x: 0, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: FREED }, axes: 'freed-zup', fovDeg: 50,
      sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1280, 720] } }], lenses: [],
      ...(STAGE ? { stages: [{ id: 'stA', name: 'Stage A', camera: 'cam1', screens: [], world: { models: ['world-box'], look: FULL ? 'full' : 'simple' },
        inner: { overscan: 0, feather: 0 }, outer: { mode: 'none' }, managed: {} }] } : {}) },
  }, null, 2));
  return file;
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: ART, broadcast: false, protocol: 'artnet' } }));
  const art = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let led = null, packets = 0;
  art.on('message', (m) => {
    if (m.length < 21 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return;
    led = [m[18], m[19], m[20]]; packets++;
  });
  await new Promise((r) => art.bind(ART, '127.0.0.1', r));
  const fd = dgram.createSocket('udp4');
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--headless', '--native-engine', `--project=${project()}`], { env, stdio: ['ignore', log, log] });
  let pose = null, sending = true;
  (async () => { while (sending) { if (pose) fd.send(encode({ camera: 1, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0, ...pose }), FREED, '127.0.0.1'); await sleep(20); } })();
  // Full (VP3-4) LIGHTS the emissive box (tone map, room light, bloom), so its red is dominant rather than pure.
  const red = FULL ? (c) => !!c && c[0] > 120 && c[0] > 2 * c[1] && c[0] > 2 * c[2] : (c) => !!c && c[0] > 150 && c[1] < 40 && c[2] < 40;
  const black = (c) => !!c && c[0] < 20 && c[1] < 20 && c[2] < 20;
  const until = async (pred, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred(led)) return true; await sleep(100); } return pred(led); };
  try {
    pose = { pan: 0, tilt: 0 };                       // at the origin, looking −Z: the box is straight ahead
    check(await until(red, 45000), 'the app opens the project, the engine draws the world from the tracked camera: the LED is red', `LED ${JSON.stringify(led)}, ${packets} packets`);
    pose = { pan: 90, tilt: 0 };
    check(await until(black, 3000), 'the camera pans 90° away from the box: the LED goes black', `LED ${JSON.stringify(led)}`);
    pose = { pan: 0, tilt: 0 };
    check(await until(red, 3000), 'and back: red again', `LED ${JSON.stringify(led)}`);
    const L = fs.readFileSync(logf, 'utf8');
    // The engine names the look it draws. Full can only be drawn from `content.world3d`, which headless can only have
    // from the DOCUMENT path (venueLink.vpWorld3d) — no 3D view is ever mounted here. (The renderer's own `[vp] world3d`
    // line goes to its devtools console, which headless does not forward to this log.)
    check(FULL ? /VP world \(full look\) drawn from tracked camera cam1/.test(L) : /VP world drawn from tracked camera cam1/.test(L),
      FULL ? 'Full look, headless: the engine was sent world3d and draws the full look from cam1' : 'the engine log says it draws the world from cam1',
      (L.match(/VP world[^\n]*/g) ?? []).join(' | '));
    check(!/the virtual world leaves out/.test(L), 'the app left no world model out');
  } catch (e) {
    check(false, 'the run', e.message);
  } finally {
    sending = false;
    try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    art.close(); fd.close();
  }
  if (fails) console.log(`  log: ${logf}`);
  console.log(fails ? `\ntest:vp-world-e2e FAILED (${fails})` : '\ntest:vp-world-e2e OK');
  process.exit(fails ? 1 : 0);
})();
