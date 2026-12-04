#!/usr/bin/env node
// VP3-2 — A SURFACE WHOSE PICTURE IS THE VIRTUAL WORLD SEEN FROM A TRACKED CAMERA, in the engine alone, proved ON THE
// WIRE (plans/virtual-production.md §6.1b; engine/artlux-engine/src/vpworld.rs).
//
//   node scripts/test-engine-vp-world.cjs [--engine <artlux-engine.exe>]
//
// Drives `artlux-engine --serve` as main does (stdio JSON), feeds it FreeD on loopback as a VIVE Mars would, and
// listens for its Art-Net. The document: ONE surface whose content is VP_CAMERA (camera cam1) and whose world is one
// 1 m box wearing its OWN material — black, emissive RED, no light — 2 m in front of the origin (z = −2). One pixel
// fixture, a single LED at the surface's centre, on universe 0 to 127.0.0.1. So the LED is the centre of the camera's
// picture:
//   0. no FreeD yet: the camera's REST pose (tracker origin, unrotated: at the origin looking −Z) — the box: RED;
//   1. FreeD at the origin, pan 0: looking at the box — RED;
//   2. FreeD panned 90°: looking away — BLACK (nothing else in the world; the render is cleared to black);
//   3. FreeD stops: it stays at the last pose — BLACK (a snap back to the rest pose would be red);
//   4. a world the engine cannot read: the document is REFUSED with the reason (the app keeps the wire).
// Touches no ArtLux process: it spawns its own engine and kills only that pid.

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
const WORK = path.join(os.tmpdir(), 'artlux-engine-vp-world');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const PORT = 6497;   // not 6454: never the app's own input socket
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// ── the world: a 1 m box (glTF, embedded buffer), placed at z = −2 ─────────────────────────────────────────────────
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
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 }, emissiveFactor: [1, 0, 0] }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' }],
  }));
}
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const AT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -2, 1];   // world: translate (0, 0, −2), column-major
// The host's world-space venue (the VP3-2 contract): mv = world, nm of world, a world light direction, proj a placeholder.
const world = {
  proj: ID, warped: false,
  lights: { ambient: [0, 0, 0], sky: [0, 0, 0], ground: [0, 0, 0], dir: [0, 1, 0] },
  models: [{ id: 'box', kind: 'glb', path: box,
    meshes: [{ mv: AT, world: AT, nm: [1, 0, 0, 0, 1, 0, 0, 0, 1], own: { color: [0, 0, 0], metalness: 0, emissive: [1, 0, 0], side: 0, maps: [] } }],
    content: { src: [], mesh: [-1] } }],
};
const surface = (w) => ({ id: 'sV', name: 'Virtual camera', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_CAMERA', vpCameraId: 'cam1', world: w } });
const fixtures = [{ id: 'f1', name: 'centre LED', surfaceId: 'sV', x: 0.45, y: 0.498, width: 0.1, height: 0.004, rotation: 0, reverse: false, colorData: [], startAddress: 1, ledCount: 1, universe: 0 }];
const doc = (rev, w = world) => ({ rev, fixtures, surfaces: [surface(w)], controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false },
  gamma: 1, port: PORT, outputEnabled: true, sources: {}, lights: [] });

(async () => {
  const sock = dgram.createSocket('udp4');
  let led = null, packets = 0;
  sock.on('message', (m) => {
    if (m.length < 21 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return;
    led = [m[18], m[19], m[20]]; packets++;
  });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_ENGINE_STATS: '1', ARTLUX_NVWARP_PRETEND: '1', ARTLUX_ENGINE_HOLD: path.join(WORK, 'hold') } });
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
    send({ type: 'doc', doc: doc(1) });
    const o1 = await waitFor((l) => l.type === 'owns' && l.rev === 1);
    ok(o1?.owns === true, `a VP_CAMERA surface: the engine OWNS the wire${o1?.why ? ` — ${o1.why}` : ''}`);
    let rev = 1;
    (async () => { let k = 0; while (ticking) { send({ type: 'tick', rev, t: k++ / 30, brightness: 1 }); if (k % 30 === 0) send({ ping: k }); await sleep(33); } })();
    (async () => { while (ticking) { if (freedPose) fpsock.send(freed.encode({ camera: 1, pan: 0, tilt: 0, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0, user: 0, ...freedPose }), fport, '127.0.0.1'); await sleep(20); } })();

    const red = (c) => c && c[0] > 150 && c[1] < 40 && c[2] < 40;
    const black = (c) => c && c[0] < 20 && c[1] < 20 && c[2] < 20;
    // The box loads asynchronously (black until then): wait for red, up to 10 s.
    const until = async (pred, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred(led)) return true; await sleep(50); } return pred(led); };
    ok(await until(red, 10000), `0. no FreeD yet — the rest pose (origin, looking −Z) sees the box: LED ${JSON.stringify(led)} red (${packets} packets)`);
    freedPose = { pan: 0 };
    await sleep(700);
    ok(red(led), `1. FreeD at the origin, pan 0 — looking at the box: LED ${JSON.stringify(led)} red`);
    freedPose = { pan: 90 };
    ok(await until(black, 1500), `2. FreeD panned 90° — looking away: LED ${JSON.stringify(led)} black`);
    freedPose = null;
    await sleep(1500);
    ok(black(led), `3. FreeD stopped — frozen at the last pose, not snapped back to rest: LED ${JSON.stringify(led)} black`);
    ok(/VP world drawn from tracked camera cam1/.test(err), 'the engine says it draws the world from cam1');
    // The cost while the camera MOVES (every tick redraws): a 6 s pan sweep, read from ARTLUX_ENGINE_STATS (5 s windows).
    const t0 = Date.now();
    while (Date.now() - t0 < 6000) { freedPose = { pan: 30 * Math.sin((Date.now() - t0) / 500) }; await sleep(20); }
    freedPose = null;
    // 4. a world it cannot read: refused, with the reason.
    rev = 2;
    send({ type: 'doc', doc: doc(2, { models: 'nope' }) });
    const o2 = await waitFor((l) => l.type === 'owns' && l.rev === 2);
    ok(o2 && o2.owns === false && /virtual camera/.test(o2.why || ''), `an unreadable world is REFUSED — "${o2?.why}"`);
    // Per-tick cost, from the engine's own profile if it prints one (informational).
    for (const l of err.split('\n').filter((x) => /stats render/.test(x))) console.log(`     ${l.replace(/^.*stats render: /, 'render thread: ').trim()}`);
  } catch (e) {
    ok(false, String(e));
  } finally {
    ticking = false;
    try { send({ quit: true }); } catch { /* gone */ }
    await sleep(1500);
    try { eng.kill(); } catch { /* gone */ }
    sock.close(); fpsock.close();
    if (fails) console.log(`\n--- engine stderr (tail) ---\n${err.split('\n').slice(-40).join('\n')}`);
    console.log(fails ? `\n${fails} FAILED` : '\nall ok');
    process.exit(fails ? 1 : 0);
  }
})();
