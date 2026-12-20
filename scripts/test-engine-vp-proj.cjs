#!/usr/bin/env node
// VP3-1 — A PROJECTION THAT FOLLOWS A TRACKED CAMERA, in the engine alone (plans/virtual-production.md §6.1–6.2).
//
//   node scripts/test-engine-vp-proj.cjs [--engine <artlux-engine.exe>]
//
// Drives `artlux-engine --serve` as main does (stdio JSON) and feeds it FreeD on loopback, as a VIVE Mars would. A
// picture — left half RED, right half BLUE — is PROJECTED onto a 2 × 1.2 m plane at the origin, `proj.follow: "cam1"`,
// in BOTH of the engine's projected paths:
//   O. a calibrated projector OUTPUT in render mode (calib3d.rs) — its pixels read back from the projector hold file
//      (hold.rs `<ARTLUX_ENGINE_HOLD>.proj-<id>`, what main shows across an engine death);
//   V. the 3D VIEW (view3d.rs) — a one-quad GLB wearing the content, its pixels from `view3dSave`.
// Both are watched from a fixed camera at (0, 0, 3) looking at the plane. The red/blue edge lands on the plane
// where the PROJECTING camera's axis meets it — at world x = that camera's x — so its column says who projects:
//   1. no FreeD yet: the HOST's placeholder (a camera at x = −0.5) — the engine keeps it, it does not blank;
//   2. FreeD at x = 0: the edge moves to x = 0 — the engine replaced view / eye from the tracker;
//   3. FreeD at x = +0.3: it follows (the output redraws with NO new document: the pose alone is a change);
//   4. FreeD stops: the projection stays at the last pose (frozen, not snapped back to the host's);
//   5. the engine says so, once per binding ("projection follows tracked camera cam1").
// Windows only (the engine's windows). Opens two small windows briefly; touches no ArtLux process (it spawns its own
// engine, and kills only that pid).

const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', 'artlux-engine.exe');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }
const THREE = require(path.join(ROOT, 'node_modules', 'three'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));
const freed = require('./lib/freed.cjs');
const WORK = path.join(os.tmpdir(), 'artlux-engine-vp-proj');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// ── the assets ─────────────────────────────────────────────────────────────────────────────────────────────────────
const img = path.join(WORK, 'red-blue.png');
{
  const png = new PNG({ width: 256, height: 256 });
  for (let i = 0; i < 256 * 256; i++) png.data.set((i % 256) < 128 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
  fs.writeFileSync(img, PNG.sync.write(png));
}
const PW = 2, PH = 1.2;   // the plane, metres, centred on the origin, facing +Z
// One quad as a glTF binary: POSITION, NORMAL, TEXCOORD_0, u16 indices.
const glb = path.join(WORK, 'quad.glb');
{
  const pos = [-PW / 2, -PH / 2, 0, PW / 2, -PH / 2, 0, PW / 2, PH / 2, 0, -PW / 2, PH / 2, 0];
  const nrm = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1];
  const uv = [0, 1, 1, 1, 1, 0, 0, 0];
  const idx = [0, 1, 2, 0, 2, 3];
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
  const bin = Buffer.concat([f32(pos), f32(nrm), f32(uv), Buffer.from(new Uint16Array([...idx, 0, 0]).buffer)]);   // padded to 4
  const json = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Screen' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 }] }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 48 }, { buffer: 0, byteOffset: 96, byteLength: 32 }, { buffer: 0, byteOffset: 128, byteLength: 12 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [-PW / 2, -PH / 2, 0], max: [PW / 2, PH / 2, 0] },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  fs.writeFileSync(glb, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(bin.length, 0x004e4942), bin]));
}

// ── the cameras (three's own matrices — what the host sends) ───────────────────────────────────────────────────────
const VIEW_FOV = 50, VIEW_Z = 3;
const watch = new THREE.PerspectiveCamera(VIEW_FOV, 1, 0.1, 100);
watch.position.set(0, 0, VIEW_Z); watch.updateMatrixWorld(true); watch.updateProjectionMatrix();
const ID = new THREE.Matrix4().toArray();
const placeholder = (() => {
  const c = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 250);
  c.position.set(-0.5, 0, 2); c.updateMatrixWorld(true); c.updateProjectionMatrix();
  return { view: new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).toArray(), eye: [-0.5, 0, 2] };
})();
const proj = { ...placeholder, soft: 0, cull: false, occlude: true, bias: 0.02, follow: 'cam1' };
// Where world x lands, as a column of a W-wide picture seen from `watch` (aspect a: the picture's own).
const colOf = (x, W, a) => (W / 2) * (1 + x / (VIEW_Z * Math.tan(VIEW_FOV * Math.PI / 360) * a));

// The edge: in the middle row, the red→blue (or blue→red) step nearest the centre, among lit pixels.
function edge(px, w, h) {
  const y = Math.floor(h / 2);
  const side = (x) => { const i = (y * w + x) * 4; const r = px[i], b = px[i + 2]; return r + b < 60 ? 0 : (r > b ? 1 : -1); };
  let best = null;
  for (let x = 1; x < w; x++) {
    const a = side(x - 1), b = side(x);
    if (a && b && a !== b && (best === null || Math.abs(x - w / 2) < Math.abs(best - w / 2))) best = x;
  }
  return best;
}
function readHold(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString('latin1', 0, 8) !== 'ALPROJ01') return null;
    const seq = Number(b.readBigUInt64LE(8)), slot = b.readUInt32LE(16), w = b.readUInt32LE(20), h = b.readUInt32LE(24), len = b.readUInt32LE(28);
    return { seq, w, h, px: b.subarray(64 + slot * len, 64 + slot * len + len) };
  } catch { return null; }
}

(async () => {
  const HOLD = path.join(WORK, 'hold');
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_ENGINE_HOLD: HOLD, ARTLUX_NVWARP_PRETEND: '1' } });
  const lines = []; let buf = '', err = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { err += d; });
  const send = (o) => eng.stdin.write(JSON.stringify(o) + '\n');
  const waitFor = async (pred, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = lines.find(pred); if (l) return l; await sleep(20); } return null; };
  const quit = () => { try { send({ quit: true }); } catch { /* gone */ } setTimeout(() => { try { eng.kill(); } catch { /* gone */ } }, 1500); };
  try {
    const hello = await waitFor((l) => l.type === 'hello');
    ok(!!hello, `the engine said hello (${hello?.adapter})`);
    if (!hello) throw new Error('no engine');

    // FreeD: a free port, the camera configured with its lens (VP3-1's fields).
    const sock = dgram.createSocket('udp4');
    const port = await new Promise((r) => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const p = s.address().port; s.close(); r(p); }); });
    send({ type: 'vp', cameras: [{ id: 'cam1', port, axes: 'freed-zup', fovDeg: 50, aspect: 1, near: 0.05, far: 250 }] });

    // The document: one image surface, one calibrated output (windowed, small) whose venue is the plane.
    const surfaces = [{ id: 'sA', name: 'A', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: img } }];
    const venue = { proj: watch.projectionMatrix.toArray(), models: [{ id: 'pl', kind: 'plane', w: PW, h: PH,
      mv: new THREE.Matrix4().multiplyMatrices(watch.matrixWorldInverse, new THREE.Matrix4()).toArray(), world: ID, src: { surface: 'sA', proj } }] };
    const doc = { rev: 1, fixtures: [], surfaces, controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: 2.2, port: 6493,
      outputEnabled: false, sources: { sA: { kind: 'image', path: img } }, lights: [],
      projectors: [{ id: 'o1', name: 'VP test', title: 'VP test', surfaceId: 'sA', window: { x: 60, y: 60, width: 400, height: 400 }, output: {}, calib: venue }] };
    send({ type: 'doc', doc });
    // The 3D view: the same plane as a GLB wearing the projected content, watched from the same place.
    send({ type: 'scene3d', models: [{ id: 'g', kind: 'glb', path: glb, matrix: ID, content: { src: [{ surface: 'sA', proj }], mesh: [0] } }], beams: { rendered: false, cones: false, haze: 0 } });
    send({ type: 'view3d', open: true, camera: { position: [0, 0, VIEW_Z], target: [0, 0, 0], fov: VIEW_FOV } });
    let ticking = true;
    (async () => { let k = 0; while (ticking) { send({ type: 'tick', rev: 1, t: k++ / 30, brightness: 1 }); if (k % 30 === 0) send({ ping: k }); await sleep(33); } })();
    let freedPose = null;
    (async () => { while (ticking) { if (freedPose) sock.send(freed.encode({ camera: 1, pan: 0, tilt: 0, roll: 0, zoom: 0, focus: 0, user: 0, ...freedPose }), port, '127.0.0.1'); await sleep(20); } })();

    let saveId = 0;
    const shoot3d = async () => {
      const id = ++saveId, file = path.join(WORK, `view-${id}.png`);
      send({ type: 'view3dSave', id, path: file });
      const r = await waitFor((l) => l.type === 'view3dSaved' && l.id === id, 15000);
      if (!r?.ok || !fs.existsSync(file)) return { err: r?.error || 'no answer' };
      const p = PNG.sync.read(fs.readFileSync(file));
      return { w: p.width, h: p.height, e: edge(p.data, p.width, p.height) };
    };
    const holdFile = `${HOLD}.proj-o1`;
    const shootOut = async () => {
      // The presenter re-writes the hold only after it DREW (O2-6) — at most every 500 ms. A newer one within 1.5 s:
      // the output redrew; none: it is still, and the current one is what is on the screen.
      const s0 = readHold(holdFile)?.seq ?? -1;
      const t0 = Date.now();
      let h = null;
      while (Date.now() - t0 < 1500) { h = readHold(holdFile); if (h && h.seq > s0) break; await sleep(100); }
      if (!h) return { err: 'no hold picture' };
      return { w: h.w, h: h.h, e: edge(h.px, h.w, h.h), redrew: h.seq > s0 };
    };
    const near = (got, want, tol = 4) => got != null && Math.abs(got - want) <= tol;
    const check = async (what, x) => {
      const o = await shootOut(), v = await shoot3d();
      const ow = o.err ? null : colOf(x, o.w, 1);
      const vw = v.err ? null : colOf(x, v.w, v.w / v.h);
      ok(!o.err && near(o.e, ow), `output: ${what} — the edge at column ${o.e ?? o.err} (x = ${x} m → ${ow?.toFixed(1)} of ${o.w})`);
      ok(!v.err && near(v.e, vw), `3D view: ${what} — the edge at column ${v.e ?? v.err} (x = ${x} m → ${vw?.toFixed(1)} of ${v.w})`);
      return o;
    };

    await waitFor((l) => l.type === 'projOwns' && l.open > 0, 10000).then((l) => ok(!!l, `the output window opened (${l ? JSON.stringify(l.owned) : 'no projOwns'})`));
    // The GLB loaded and the picture published: the 3D view shows an edge at all (the first frames are the empty room).
    for (let k = 0; k < 20; k++) { const v = await shoot3d(); if (v.e != null) break; await sleep(500); }
    await check('no FreeD yet: the host\'s placeholder stands', -0.5);
    freedPose = { x: 0, y: -2000, z: 0 };   // FreeD Z-up: artlux (0, 0, 2) — 2 m in front of the plane, looking at it
    await sleep(600);
    await check('FreeD at x = 0: the tracked camera projects', 0);
    freedPose = { x: 300, y: -2000, z: 0 };
    await sleep(600);
    await check('FreeD at x = +0.3: it follows (no new document)', 0.3);
    freedPose = null;
    await sleep(1200);
    await check('FreeD stopped: frozen at the last pose, not snapped back', 0.3);
    // Still camera, still picture: the output is NOT redrawn (a follow is a compare, not a forced redraw per frame).
    const still = await shootOut();
    ok(!still.err && !still.redrew, `a still tracked camera does not redraw the output (${still.err || (still.redrew ? 'it redrew' : 'no new picture in 1.5 s')})`);
    ok(/3D view: projection follows tracked camera cam1/.test(err), 'the 3D view says it follows cam1');
    ok(/projector output 'o1': projection follows tracked camera cam1/.test(err), 'the output says it follows cam1');
    ok((err.match(/projection follows tracked camera cam1/g) || []).length === 2, `once per binding (${(err.match(/projection follows tracked camera cam1/g) || []).length} lines)`);
    ticking = false;
    sock.close();
  } catch (e) {
    ok(false, String(e));
  } finally {
    quit();
    await sleep(1800);
    if (fails) console.log(`\n--- engine stderr (tail) ---\n${err.split('\n').slice(-40).join('\n')}`);
    console.log(fails ? `\n${fails} FAILED` : '\nall ok');
    process.exit(fails ? 1 : 0);
  }
})();
