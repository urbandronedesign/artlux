#!/usr/bin/env node
// VP3-4 — THE FULL 3D LOOK AS A VIRTUAL CAMERA'S PICTURE, in the engine alone, proved ON THE WIRE
// (plans/virtual-production.md §6.1b VP3-4; engine view3d.rs present_to / Target::Offscreen, runtime.rs VpFull).
//
//   node scripts/test-engine-vp-full.cjs [--engine <artlux-engine.exe>]
//
// Drives `artlux-engine --serve` as main does (stdio JSON), feeds it FreeD on loopback, listens for its Art-Net. The
// document: ONE surface whose content is VP_CAMERA (camera cam1) with `look: 'full'` and a `world3d` (the scene3d
// message's JSON): a 1 m MATTE WHITE box (no emission) 2 m ahead (z = −2), at the camera's height (1.5 m), and ONE light — a dimmer + white head (a
// two-channel profile sent in the document) hung above the camera's view and aimed at the box's face; no environment,
// no room fill. One pixel fixture, a single RGBW LED at the surface's centre, on universe 0 (a white the sampler sees lands on W). So the LED is the centre of the
// camera's picture, drawn by the 3D view's full renderer:
//   1. the light ON (dimmer 1): the box's face is LIT — the LED is clearly not black;
//   2. the light OFF (dimmer 0): DARK — the Rendered look keeps the editor's fixed fill (view3d.rs env_light: ambient
//      0.04 + hemisphere 0.06, the same in three's RenderedMode), so a white box with no light reads ~43 / 255, never 0;
//      the light ON reads 255. Under a quarter of the lit value: the light did it — the full renderer's lighting;
//   3. the light ON again, FreeD panned 90°: looking away — BLACK;
//   4. the per-tick cost while the camera moves (ARTLUX_ENGINE_STATS: the render thread and the vpfull presenter).
// The simple look (no `look` field) is test:engine-vp-world's. Touches no ArtLux process: it spawns its own engine in a
// scratch dir and kills only that pid.
const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }
const freed = require('./lib/freed.cjs');
const WORK = path.join(os.tmpdir(), 'artlux-engine-vp-full');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const PORT = 6498;   // not 6454: never the app's own input socket
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// ── the world: a 1 m white matte box (glTF, embedded buffer), placed at z = −2 ─────────────────────────────────────────────────
const box = path.join(WORK, 'box.gltf');
{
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
  fs.writeFileSync(box, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 } }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' }],
  }));
}
// Everything 1.5 m up — the camera too (FreeD z, freed-zup): the Rendered look's stage floor is at y = 0, and a camera at
// floor height would put the centre LED on the horizon.
const H = 1.5;
const AT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, H, -2, 1];   // world: translate (0, 1.5, −2), column-major
// The head: above the camera's view (0, 1.5 + 0.6, −0.5), turned 31° down about +X so its −Z axis meets the box's face centre.
const th = -Math.atan2(0.6, 1.0);
const Q = [Math.sin(th / 2), 0, 0, Math.cos(th / 2)];
const world3d = {
  models: [{ id: 'box', kind: 'glb', path: box, matrix: AT }],
  leds: [], lines: [], handles: [],
  lights: [{ id: 'L1', pos: [0, H + 0.6, -0.5], apex: [0, H + 0.6, -0.5], q: Q, panMid: 0, tiltMid: 0, lensHalf: 20, fieldRatio: 1.25, lensR: 0.05 }],
  beams: { haze: 0, cones: false, rendered: true, selected: [], lightGain: 6, env: false, glow: 0, projBeams: 1, ledLights: 1, upscaling: 'off', refineStill: false, render: { envIntensity: 0 }, envMap: null },
  grid: { visible: true, labels: true },   // stripped by the engine (Scene::for_camera): a camera never sees the editor's grid
};
const profiles = { 'test/dim-white': { channels: [{ key: 'dim', role: 'dimmer', default: 0 }, { key: 'w', role: 'white', default: 1 }], modes: [{ key: '2ch', slots: [{ channelKey: 'dim', byte: 1 }, { channelKey: 'w', byte: 1 }] }] } };
const light = (dim) => ({ id: 'L1', name: 'spot', surfaceId: null, x: 0, y: 0, width: 0, height: 0, rotation: 0, reverse: false, colorData: [], startAddress: 1, ledCount: 1, universe: 1,
  profileId: 'test/dim-white', profileMode: '2ch', dmx: { dim, w: 1 } });
const surface = () => ({ id: 'sV', name: 'Virtual camera', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_CAMERA', vpCameraId: 'cam1', look: 'full', world3d, w: 1280, h: 720 } });
const pixel = { id: 'f1', name: 'centre LED', surfaceId: 'sV', x: 0.45, y: 0.498, width: 0.1, height: 0.004, rotation: 0, reverse: false, colorData: [], startAddress: 1, ledCount: 1, universe: 0 };
const doc = (rev, dim) => ({ rev, fixtures: [pixel, light(dim)], surfaces: [surface()], controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false },
  gamma: 1, port: PORT, outputEnabled: true, sources: {}, lights: ['L1'], profiles });

(async () => {
  const sock = dgram.createSocket('udp4');
  let led = null, packets = 0;
  sock.on('message', (m) => {
    if (m.length < 21 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return;
    led = [m[18], m[19], m[20], m[21]]; packets++;   // RGBW: a white the LED sampler sees goes to W (raw[3])
  });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const eng = spawn(ENGINE, ['--serve'], { cwd: WORK, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_ENGINE_STATS: '1', ARTLUX_NVWARP_PRETEND: '1', ARTLUX_ENGINE_HOLD: path.join(WORK, 'hold'),
    // Every published frame logged (and saved) — how 3b counts redraws.
    ARTLUX_VPFULL_DEBUG: (fs.mkdirSync(path.join(WORK, 'frames'), { recursive: true }), path.join(WORK, 'frames')) } });
  const lines = []; let buf = '', err = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { err += d; });
  const send = (o) => eng.stdin.write(JSON.stringify(o) + '\n');
  const waitFor = async (pred, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = lines.find(pred); if (l) return l; await sleep(20); } return null; };
  const fpsock = dgram.createSocket('udp4');
  let ticking = true, freedPose = null;
  try {
    const hello = await waitFor((l) => l.type === 'hello');
    ok(!!hello, `the engine said hello (${hello?.adapter})`);
    if (!hello) throw new Error('no engine');
    const fport = await new Promise((r) => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const p = s.address().port; s.close(); r(p); }); });
    send({ type: 'vp', cameras: [{ id: 'cam1', port: fport, axes: 'freed-zup', fovDeg: 50, aspect: 16 / 9, near: 0.05, far: 250 }] });
    send({ type: 'output', broadcast: false, fps: 44, keepAlive: true, sync: false });
    send({ type: 'doc', doc: doc(1, 1) });
    const o1 = await waitFor((l) => l.type === 'owns' && l.rev === 1);
    ok(o1?.owns === true, `a VP_CAMERA surface with the full look: the engine OWNS the wire${o1?.why ? ` — ${o1.why}` : ''}`);
    let rev = 1;
    (async () => { let k = 0; while (ticking) { send({ type: 'tick', rev, t: k++ / 30, brightness: 1 }); if (k % 30 === 0) send({ ping: k }); await sleep(33); } })();
    (async () => { while (ticking) { if (freedPose) fpsock.send(freed.encode({ camera: 1, pan: 0, tilt: 0, roll: 0, x: 0, y: 0, z: H * 1000, zoom: 0, focus: 0, user: 0, ...freedPose }), fport, '127.0.0.1'); await sleep(20); } })();

    const peak = (c) => (c ? Math.max(c[0], c[1], c[2], c[3]) : 0);
    const lit = (c) => peak(c) > 150;
    const dark = (c) => c && peak(c) < 64;   // the fixed fill only (see 2.)
    const black = (c) => c && peak(c) < 12;
    const until = async (pred, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred(led)) return true; await sleep(50); } return pred(led); };
    freedPose = { pan: 0 };
    // The box loads asynchronously (black until then), and the presenter makes its pipelines first: up to 20 s.
    ok(await until(lit, 20000), `1. the light ON — the white box's face is lit: LED ${JSON.stringify(led)} (${packets} packets)`);
    const onLed = led;
    rev = 2; send({ type: 'doc', doc: doc(2, 0) });
    const o2 = await waitFor((l) => l.type === 'owns' && l.rev === 2);
    ok(o2?.owns === true, `the light-off document is taken${o2?.why ? ` — ${o2.why}` : ''}`);
    ok(await until(dark, 4000) && peak(led) * 4 < peak(onLed), `2. the light OFF — the non-emissive box goes DARK (the fill only): LED ${JSON.stringify(led)} (was ${JSON.stringify(onLed)}): the light lit it`);
    rev = 3; send({ type: 'doc', doc: doc(3, 1) });
    ok(await until(lit, 4000), `   the light ON again: LED ${JSON.stringify(led)} lit`);
    freedPose = { pan: 90 };
    ok(await until(black, 2000), `3. FreeD panned 90° — looking away: LED ${JSON.stringify(led)} black`);
    ok(/VP world \(full look\) drawn from tracked camera cam1/.test(err), 'the engine says it draws the full look from cam1');
    ok(!/VP world drawn from tracked camera/.test(err), 'the simple look (vpworld.rs) was not used for it');
    // 3b. A STILL camera that keeps STREAMING (a tripod: FreeD goes on, with sensor noise far under a pixel) is not
    //     redrawn — trackin's still-camera hysteresis hands every render the same bits (found in VP3-4: it redrew
    //     every tick). Counted from the presenter's own "vpfull frame N" lines over 3 s; a real move then redraws.
    const frames = (from) => (err.slice(from).match(/vpfull frame \d+:/g) || []).length;
    let k = 0;
    freedPose = { pan: 90 };
    await sleep(800);                       // let the last move settle
    const still0 = err.length;
    const tS = Date.now();
    while (Date.now() - tS < 3000) { k++; freedPose = { pan: 90 + (k % 2 ? 0.0002 : -0.0002), x: k % 2 ? 0.01 : -0.01 }; await sleep(20); }
    const stillN = frames(still0);
    ok(stillN <= 1, `3b. a still camera streaming FreeD (with 0.01 mm / 0.0002° noise) is not redrawn: ${stillN} frames in 3 s`);
    const move0 = err.length;
    const tM = Date.now();
    while (Date.now() - tM < 1000) { freedPose = { pan: 90 + 10 * (Date.now() - tM) / 1000 }; await sleep(20); }
    const moveN = frames(move0);
    ok(moveN >= 10, `    and a camera that moves is redrawn: ${moveN} frames in 1 s`);
    // 4. the cost while the camera MOVES (every tick redraws): an 11 s pan sweep over the box, read from the 5 s stats windows.
    const t0 = Date.now();
    const mark = err.length;
    while (Date.now() - t0 < 11000) { freedPose = { pan: 20 * Math.sin((Date.now() - t0) / 500) }; await sleep(20); }
    freedPose = null;
    const stats = err.slice(mark).split('\n').filter((x) => /stats (render|vpfull)/.test(x));
    for (const l of stats) console.log(`     ${l.replace(/^.*stats /, '').trim()}`);
    ok(stats.some((l) => /stats vpfull/.test(l)), 'the vpfull presenter reported its frame times');
  } catch (e) {
    ok(false, String(e));
  } finally {
    ticking = false;
    try { send({ quit: true }); } catch { /* gone */ }
    await sleep(1500);
    try { eng.kill(); } catch { /* gone */ }
    sock.close(); fpsock.close();
    if (fails) { fs.writeFileSync(path.join(WORK, 'stderr.txt'), err); console.log(`\n--- engine stderr (tail; whole: ${path.join(WORK, 'stderr.txt')}) ---\n${err.split('\n').slice(-40).join('\n')}`); }
    console.log(fails ? `\n${fails} FAILED` : '\nall ok');
    process.exit(fails ? 1 : 0);
  }
})();
