#!/usr/bin/env node
// VP-K K3 — LEARN THE SCREEN, in the engine, on the wire (plans/vp-keyer.md; engine learn.rs, keyer.rs, runtime.rs).
//
//   node scripts/test-engine-vp-learn.cjs [--engine <artlux-engine.exe>]
//
// A studio with no studio: a Camera feed (`sG`) plays an UNEVENLY lit green picture (a hot spot left, dark right); a
// 4 × 2.25 m plane 3 m in front of the stage origin wears it; a Virtual camera (`sV`) renders that plane from a tracked
// camera fed FreeD on loopback — so `sV` IS a camera picture of a green screen, moving with the tracker. A Key (`sK`)
// keys `sV` with camera cam1 and the plane as its SCREEN (`content.key.screens`), in the SCREEN view (the colour the
// keyer compares each pixel with):
//   1. learning ON, the camera panning ±10°: the vpPose report's `learn` line counts frames and the coverage rises past
//      90 %, and the Screen view's LEDs read the screen's OWN colours (the hot spot bright, the dark side dark) — the
//      learned screen, not a guess;
//   2. learning OFF: the learned screen is SAVED to `learnFile` (a .vpscreen, the size the header says);
//   3. CLEAR (the counter bumped): nothing learned (frames 0) — and an engine restart READS the file back (frames > 0
//      at once, learning off);
//   4. K5 — THE GARBAGE MATTE: the camera panned 30° so the plane's edge crosses the frame — one LED on the screen, the
//      other past its edge, where the Virtual camera draws black (what a colour key KEEPS: black has no green). In the
//      MATTE view: off → the off-screen side stays in the key (α 1); `keep` → the same (the plate as shot); `world` → it
//      goes (α 0) — the screen side keyed in all three; and `world` with nothing learned (forgotten) still works.
// Touches no ArtLux process: it spawns its own engine and kills only that pid.

const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const freed = require('./lib/freed.cjs');
const v210 = require('./lib/v210.cjs');

const ROOT = path.resolve(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }
const WORK = path.join(os.tmpdir(), 'artlux-engine-vp-learn');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const PORT = 6499;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// The green screen's picture: a hot spot on the left, falling to dark on the right.
const green = path.join(WORK, 'green.v210plate');
{
  const [w, h] = [192, 108];
  const px = (x, y) => { const u = x / w, v = y / h; const hot = Math.exp(-((u - 0.25) ** 2 + (v - 0.5) ** 2) / 0.05); const l = 0.15 + 0.85 * hot; return [0.08 * l + 0.02, 0.62 * l + 0.03, 0.18 * l + 0.02]; };
  fs.writeFileSync(green, Buffer.concat([v210.plateHeader({ w, h, fps: [25, 1] }), v210.pack(w, h, px)]));
}
const learnFile = path.join(WORK, 'assets', 'vp-screens', 'sK.vpscreen');
const AT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -3, 1];   // the plane at z = −3, facing the camera (column-major)
const world = { proj: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], warped: false, lights: { ambient: [1, 1, 1], sky: [0, 0, 0], ground: [0, 0, 0], dir: [0, 1, 0] },
  models: [{ id: 'screen', kind: 'plane', w: 4, h: 2.25, mv: AT, world: AT, src: { surface: 'sG' } }] };
const surface = (id, content, x) => ({ id, name: id, x, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content });
const led = (id, sid, ox, u, v, addr) => ({ id, name: id, surfaceId: sid, x: ox + u - 0.01, y: v, width: 0.02, height: 0.002, rotation: 0, reverse: false, colorData: [], startAddress: addr, ledCount: 1, universe: 0, channelsPerPixel: 3 });
// LEDs on the Key's Screen view: left third (the hot spot) and right third (dark), at mid height.
const fixtures = [led('kL', 'sK', 4, 0.3, 0.5, 1), led('kR', 'sK', 4, 0.8, 0.5, 4), led('vC', 'sV', 2, 0.5, 0.5, 7)];
const doc = (rev, key) => ({ rev, fixtures, controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: 1, port: PORT, outputEnabled: true, sources: {}, lights: [],
  surfaces: [
    surface('sG', { type: 'VP_SDI', sdi: { input: 'file', path: green, loop: true } }, 0),
    surface('sV', { type: 'VP_CAMERA', vpCameraId: 'cam1', world, w: 320, h: 180 }, 2),
    surface('sK', { type: 'VP_KEY', key: { plate: 'sV', view: 'screen', camera: 'cam1', screens: world, learnFile, ...key } }, 4),
  ] });

async function engine(fport) {
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_NVWARP_PRETEND: '1', ARTLUX_ENGINE_HOLD: path.join(WORK, 'hold') } });
  const e = { eng, lines: [], err: '' };
  let buf = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { e.lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { e.err += d; });
  e.send = (o) => eng.stdin.write(JSON.stringify(o) + '\n');
  e.waitFor = async (pred, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = e.lines.find(pred); if (l) return l; await sleep(20); } return null; };
  e.learn = () => { const l = [...e.lines].reverse().find((x) => x.type === 'vpPose' && Array.isArray(x.learn)); return l?.learn.find((s) => s.surface === 'sK'); };
  ok(!!(await e.waitFor((l) => l.type === 'hello')), 'the engine said hello');
  e.send({ type: 'vp', cameras: [{ id: 'cam1', port: fport, axes: 'freed-zup', fovDeg: 50, aspect: 16 / 9, near: 0.05, far: 250 }] });
  e.send({ type: 'output', broadcast: false, fps: 44, keepAlive: true, sync: false });
  return e;
}

(async () => {
  const sock = dgram.createSocket('udp4');
  let dmx = null;
  sock.on('message', (m) => { if (m.length >= 18 && m.toString('latin1', 0, 7) === 'Art-Net' && m.readUInt16LE(8) === 0x5000 && m.readUInt16LE(14) === 0) dmx = m.subarray(18); });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const fport = await new Promise((r) => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const p = s.address().port; s.close(); r(p); }); });
  const fpsock = dgram.createSocket('udp4');
  let ticking = true, pan = 0;
  let e = null;
  const tick = (e, rev) => { (async () => { let k = 0; while (ticking && e.alive) { e.send({ type: 'tick', rev: rev(), t: k++ / 30, brightness: 1 }); if (k % 30 === 0) e.send({ ping: k }); await sleep(33); } })(); };
  (async () => { while (ticking) { fpsock.send(freed.encode({ camera: 1, pan, tilt: 0, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0, user: 0 }), fport, '127.0.0.1'); await sleep(20); } })();
  try {
    e = await engine(fport); e.alive = true;
    let rev = 1;
    e.send({ type: 'doc', doc: doc(1, { learn: true }) });
    const o1 = await e.waitFor((l) => l.type === 'owns' && l.rev === 1);
    ok(o1?.owns === true, `a Key that learns its screen: the engine owns the wire${o1?.why ? ` — ${o1.why}` : ''}`);
    tick(e, () => rev);
    // 1. learn while the camera pans ±10° (the plane fills the frame at the centre; the sweep shows its edges).
    const t0 = Date.now();
    while (Date.now() - t0 < 6000) { pan = 10 * Math.sin((Date.now() - t0) / 600); await sleep(20); }
    pan = 0;
    await sleep(1500);
    const s1 = e.learn();
    ok(s1 && s1.state === 'ok' && s1.learning === true && s1.frames > 30, `1. learning: ${s1?.frames} frames learned (state ${s1?.state})`);
    ok(s1 && s1.coverage > 0.9, `1. the screen in view is learned: coverage ${s1 ? Math.round(s1.coverage * 100) : '?'} %`);
    const L = dmx && [dmx[0], dmx[1], dmx[2]], R = dmx && [dmx[3], dmx[4], dmx[5]], V = dmx && [dmx[6], dmx[7], dmx[8]];
    ok(L && R && L[1] > 1.5 * R[1] && L[1] > 60 && L[1] > 2 * L[0] && R[1] > 2 * R[0], `1. the Screen view reads the screen's own light: hot left [${L}] vs dark right [${R}] (the camera's picture at its centre [${V}])`);
    // 2. learning off: saved.
    rev = 2;
    e.send({ type: 'doc', doc: doc(2, { learn: false }) });
    await e.waitFor((l) => l.type === 'owns' && l.rev === 2);
    await sleep(800);
    const size = fs.existsSync(learnFile) ? fs.statSync(learnFile).size : 0;
    const head = size ? JSON.parse(fs.readFileSync(learnFile).subarray(0, 256).toString().trim()) : null;
    ok(size === 256 + 2 * 1 * 512 * 512 * 8 && head?.type === 'artluxScreen' && head.layers === 1 && head.frames > 30, `2. learning off: saved to the project (${(size / 1048576).toFixed(1)} MB, ${head?.frames} frames)`);
    // 3. clear → nothing learned; then a restart reads the file back.
    rev = 3;
    e.send({ type: 'doc', doc: doc(3, { learn: false, clear: 1, learnFile: '' }) });
    await e.waitFor((l) => l.type === 'owns' && l.rev === 3);
    await sleep(800);
    const s3 = e.learn();
    ok(s3 && s3.frames === 0 && s3.state === 'empty', `3. clear: nothing learned (${JSON.stringify(s3 && { state: s3.state, frames: s3.frames })})`);
    e.alive = false; e.send({ quit: true }); await sleep(1200); try { e.eng.kill(); } catch { /* gone */ }
    e = await engine(fport); e.alive = true; rev = 4;
    e.send({ type: 'doc', doc: doc(4, { learn: false }) });
    await e.waitFor((l) => l.type === 'owns' && l.rev === 4);
    tick(e, () => rev);
    await sleep(2500);
    const s4 = e.learn();
    ok(s4 && s4.state === 'ok' && s4.frames > 30 && s4.learning === false, `3. a restarted engine reads the learned screen back from the project: ${s4?.frames} frames, learning ${s4?.learning}`);
    // 4. the garbage matte.
    pan = 30;
    const mattes = {};
    for (const [n, g] of [['off', undefined], ['keep', 'keep'], ['world', 'world']]) {
      rev += 1;
      e.send({ type: 'doc', doc: doc(rev, { learn: false, view: 'matte', garbage: g, garbageGrow: 0, garbageSoft: 0 }) });
      await e.waitFor((l) => l.type === 'owns' && l.rev === rev);
      await sleep(900);
      mattes[n] = dmx && [dmx[0], dmx[3]];
    }
    const side = (m) => m && [Math.min(m[0], m[1]), Math.max(m[0], m[1])];   // [on the screen, past its edge]
    const [o, k, w] = [side(mattes.off), side(mattes.keep), side(mattes.world)];
    ok(o && o[0] < 10 && o[1] > 245, `4. garbage off: the screen keyed, past its edge kept by the colour key — α [${mattes.off}]`);
    ok(k && k[0] < 10 && k[1] > 245, `4. garbage keep: past the edge the plate as shot — α [${mattes.keep}]`);
    ok(w && w[0] < 10 && w[1] < 10, `4. garbage world: past the edge the world (α 0), the screen keyed — α [${mattes.world}]`);
    // …and with NOTHING learned (forgotten): the footprint needs only the camera and the models.
    rev += 1;
    e.send({ type: 'doc', doc: doc(rev, { learn: false, view: 'matte', garbage: 'world', garbageGrow: 0, garbageSoft: 0, clear: 2, learnFile: '' }) });
    await e.waitFor((l) => l.type === 'owns' && l.rev === rev);
    await sleep(900);
    const s5 = e.learn(), m5 = dmx && [dmx[0], dmx[3]];
    ok(s5?.frames === 0 && m5 && Math.max(...m5) < 10, `4. garbage world with nothing learned (frames ${s5?.frames}): still the world past the edge — α [${m5}]`);
  } catch (err) {
    ok(false, String(err));
  } finally {
    ticking = false;
    if (e) { e.alive = false; try { e.send({ quit: true }); } catch { /* gone */ } await sleep(1200); try { e.eng.kill(); } catch { /* gone */ } }
    sock.close(); fpsock.close();
    if (fails && e) console.log(`\n--- engine stderr (tail) ---\n${e.err.split('\n').slice(-30).join('\n')}`);
    console.log(fails ? `\n${fails} FAILED` : '\nall ok');
    process.exit(fails ? 1 : 0);
  }
})();
