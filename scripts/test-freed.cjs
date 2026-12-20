#!/usr/bin/env node
// VP1 — FREED INTO THE ENGINE (plans/virtual-production.md §2.1, §3; plans/vp-kickoff-a6000.md §5 step 4).
//
//   node scripts/test-freed.cjs [--engine <artlux-engine.exe>]      (npm run test:freed)
//
// `artlux-engine --serve` binds the FreeD port ITSELF (engine/artlux-engine/src/trackin.rs) — the pose never hops
// through main's JSON on the show path. This drives the engine exactly as main does (stdio JSON, no app, no window):
// sends a `vp` config, plays deterministic D1 packets at it over UDP with the reference encoder (scripts/lib/freed.cjs),
// and reads the 30 Hz `vpPose` lines back. Gates:
//   - 'freed-zup' with identity stage / nodal: the pose is the packet's, within 0.1 mm and 0.01°;
//   - a stage translation applies (a reconfigure keeps the stream — same id + port);
//   - a bad-checksum packet is counted in `bad` and never used;
//   - 600 ms of silence: ok flips to false and ageMs keeps growing.
'use strict';
const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const path = require('node:path');
const fs = require('node:fs');
const freed = require('./lib/freed.cjs');

const ROOT = path.join(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }

let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The expected pose, computed independently of the engine's code but by the SAME definitions (trackin.rs to_artlux):
// freed-zup → artlux (x, z, −y) in metres; q = Ry(−pan) · Rx(tilt) · Rz(−roll), xyzw.
const qaxis = (ax, deg) => { const h = deg * Math.PI / 360, s = Math.sin(h); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(h)]; };
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
function expected(p) {
  const d = freed.decode(freed.encode(p)); // what the wire can carry: 1/32768°, 1/64 mm
  return {
    pos: [d.x / 1000, d.z / 1000, -d.y / 1000],
    quat: qmul(qmul(qaxis([0, 1, 0], -d.pan), qaxis([1, 0, 0], d.tilt)), qaxis([0, 0, 1], -d.roll)),
  };
}
const angleDeg = (a, b) => { const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]); return 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI; };
const distMm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000;

async function freePort() {
  const s = dgram.createSocket('udp4');
  await new Promise((r) => s.bind(0, '127.0.0.1', r));
  const p = s.address().port; s.close(); return p;
}

(async () => {
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'] });
  let latest = null, hello = null, buf = '';
  eng.stdout.on('data', (b) => {
    buf += b.toString();
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try { const m = JSON.parse(line); if (m.type === 'hello') hello = m; if (m.type === 'vpPose') latest = m; } catch { /* not ours */ }
    }
  });
  let stderr = ''; eng.stderr.on('data', (b) => { stderr += b; });
  const send = (m) => eng.stdin.write(JSON.stringify(m) + '\n');
  const quit = () => { try { eng.stdin.write('{"quit":true}\n'); } catch { /* gone */ } setTimeout(() => eng.kill(), 3000).unref(); };

  for (let t = 0; !hello && t < 300; t++) await sleep(100);
  check('the engine said hello', !!hello, hello?.adapter);
  if (!hello) { console.log(stderr.trim()); quit(); process.exit(1); }

  const port = await freePort();
  const cam = (extra = {}) => ({ id: 'cam1', port, cameraId: 3, axes: 'freed-zup', delayMs: 0, predictMs: 0,
    filter: { kind: 'none', minCutoff: 1, beta: 0 }, nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] }, stage: { t: [0, 0, 0], r: [0, 0, 0, 1], scale: 1 }, ...extra });
  send({ type: 'vp', cameras: [cam()] });

  const tx = dgram.createSocket('udp4');
  const A = { camera: 3, pan: 37.25, tilt: -12.5, roll: 3.75, x: 1234.5, y: -2345.25, z: 1650, zoom: 4321, focus: 8765, user: 42 };
  // Another camera id on the same port: the cameraId filter must ignore it.
  const OTHER = { ...A, camera: 9, x: 99999, pan: -90 };
  let sending = true;
  const pump = (async () => {
    while (sending) {
      tx.send(freed.encode(A), port, '127.0.0.1');
      tx.send(freed.encode(OTHER), port, '127.0.0.1');
      await sleep(20); // 50 Hz, a genlocked Mars at 50p
    }
  })();
  await sleep(700);
  const c1 = latest?.cams?.find((c) => c.id === 'cam1');
  const e = expected(A);
  check('vpPose arrives for cam1', !!c1, c1 ? `hz ${c1.hz}, age ${c1.ageMs?.toFixed(1)} ms` : 'none');
  if (c1) {
    check('ok while packets flow', c1.ok === true && c1.hz >= 15); // Node's setTimeout(20) on Windows ticks at ~31 ms: the sender, not the engine
    check('position within 0.1 mm (freed-zup, identity stage/nodal)', c1.pos && distMm(c1.pos, e.pos) < 0.1, `${c1.pos?.map((v) => v.toFixed(6))} vs ${e.pos.map((v) => v.toFixed(6))} (${c1.pos && distMm(c1.pos, e.pos).toExponential(2)} mm)`);
    check('orientation within 0.01°', c1.quat && angleDeg(c1.quat, e.quat) < 0.01, `${c1.quat && angleDeg(c1.quat, e.quat).toExponential(2)}°`);
    check('the cameraId filter keeps the other Rover out', c1.raw?.x === A.x && c1.raw?.pan === A.pan);
    check('lens counts + user pass through', c1.zoom === A.zoom && c1.focus === A.focus && c1.user === A.user);
  }

  // A stage translation — same id + port, so the stream (and its ring) carries on.
  const T = [1.5, -0.25, 4];
  send({ type: 'vp', cameras: [cam({ stage: { t: T, r: [0, 0, 0, 1], scale: 1 } })] });
  await sleep(300);
  const c2 = latest?.cams?.find((c) => c.id === 'cam1');
  const e2 = e.pos.map((v, i) => v + T[i]);
  check('a stage translation applies', c2?.pos && distMm(c2.pos, e2) < 0.1, `${c2?.pos?.map((v) => v.toFixed(4))} vs ${e2.map((v) => v.toFixed(4))}`);

  // Bad checksums: stop the good stream, send corrupted packets of ANOTHER pose — counted, never used.
  sending = false; await pump;
  const badBefore = latest?.cams?.[0]?.bad ?? 0;
  for (let i = 0; i < 5; i++) {
    const b = freed.encode({ ...A, x: 5000, pan: 120 }); b[28] ^= 0x55;
    tx.send(b, port, '127.0.0.1');
    await sleep(20);
  }
  await sleep(150);
  const c3 = latest?.cams?.find((c) => c.id === 'cam1');
  check('bad-checksum packets are counted', c3 && c3.bad - badBefore === 5, `bad ${badBefore} → ${c3?.bad}`);
  check('…and not used', c3?.pos && distMm(c3.pos, e2) < 0.1 && c3.raw?.x === A.x);

  // Silence: >500 ms with no packet → ok false (from the last GOOD packet; the bad ones above do not count as life).
  await sleep(600);
  const c4 = latest?.cams?.find((c) => c.id === 'cam1');
  check('ok flips to false after 600 ms of silence', c4?.ok === false && c4.ageMs > 600, `ok ${c4?.ok}, age ${c4?.ageMs?.toFixed(0)} ms`);
  await sleep(200);
  const c5 = latest?.cams?.find((c) => c.id === 'cam1');
  check('ageMs keeps growing', c5?.ageMs > c4?.ageMs);

  // No cameras → no reports.
  send({ type: 'vp', cameras: [] });
  await sleep(200);
  latest = null;
  await sleep(300);
  check('no cameras: nothing emitted', latest === null);

  tx.close();
  quit();
  console.log(failed ? `\ntest:freed: ${failed} FAILED` : '\nPASS');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
