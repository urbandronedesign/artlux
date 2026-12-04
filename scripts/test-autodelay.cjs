#!/usr/bin/env node
// VP4 §5.4 — AUTOMATIC TRACKING-DELAY ESTIMATION, in the engine alone (plans/virtual-production.md §5.4;
// engine/artlux-engine/src/autodelay.rs).
//
//   node scripts/test-autodelay.cjs [--engine <artlux-engine.exe>]
//
// Drives `artlux-engine --serve` as main does (stdio JSON) and feeds it FreeD on loopback as a VIVE Mars would: a pan of
// sharp, eased moves at irregular times — what an operator's "a few sharp pans" looks like. The camera feed is the
// engine's TEST HOOK (`ARTLUX_VP_TEST_FEED=1`): the measured surface shows a noise texture moved by the tracker's own
// yaw / pitch from ARTLUX_VP_TEST_FEED_DELAY_MS ago — a feed whose latency is known exactly. So the whole measuring
// path runs for real (the surface read back at 160×90 on the render thread, phase correlation, the tracker's raw
// samples, the cross-correlation, the `vpDelay` answer) and only the camera is synthetic.
//   for N = 60 and 120 ms: `vpMeasureDelay` → `vpDelay` ok, delayMs within ±5 ms of N, confidence > 0.3;
//   no pan at all: ok:false and a "pan" hint;
//   no camera chosen: refused at once.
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
const WORK = path.join(os.tmpdir(), 'artlux-engine-autodelay');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const PORT = 6498;   // Art-Net out: never the app's own 6454
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// Sharp, eased moves (start s, amplitude deg, duration s) — irregular, so the correlation has ONE peak.
const MOVES = [[0.4, 30, 0.25], [1.3, -45, 0.3], [2.0, 20, 0.18], [3.1, -10, 0.4], [3.9, 35, 0.22], [4.6, -40, 0.35],
  [5.7, 15, 0.2], [6.3, 25, 0.3], [7.2, -30, 0.25], [8.0, 20, 0.2]];
const pan = (t) => MOVES.reduce((a, [s, amp, d]) => { const u = Math.min(1, Math.max(0, (t - s) / d)); return a + amp * (0.5 - 0.5 * Math.cos(Math.PI * u)); }, 0);

const fixtures = [{ id: 'f1', name: 'LED', surfaceId: 'sFeed', x: 0.45, y: 0.498, width: 0.1, height: 0.004, rotation: 0, reverse: false, colorData: [], startAddress: 1, ledCount: 1, universe: 0 }];
const doc = (rev) => ({ rev, fixtures, surfaces: [{ id: 'sFeed', name: 'Camera feed', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'NONE' } }],
  controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: 1, port: PORT, outputEnabled: true, sources: {}, lights: [] });

async function run(delayMs) {
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_VP_TEST_FEED: '1', ARTLUX_VP_TEST_FEED_DELAY_MS: String(delayMs), ARTLUX_NVWARP_PRETEND: '1', ARTLUX_ENGINE_HOLD: path.join(WORK, `hold${delayMs}`) } });
  const lines = []; let buf = '', err = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { err += d; });
  const send = (o) => eng.stdin.write(JSON.stringify(o) + '\n');
  const waitFor = async (pred, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = lines.find(pred); if (l) return l; await sleep(20); } return null; };
  const fpsock = dgram.createSocket('udp4');
  let ticking = true, panning = null;
  try {
    const hello = await waitFor((l) => l.type === 'hello');
    if (!hello) throw new Error('no engine hello');
    const fport = await new Promise((r) => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const p = s.address().port; s.close(); r(p); }); });
    send({ type: 'vp', cameras: [{ id: 'cam1', port: fport, axes: 'freed-zup', delayMs: 0, fovDeg: 50, aspect: 16 / 9 }] });
    send({ type: 'output', broadcast: false, fps: 44, keepAlive: true, sync: false });
    send({ type: 'doc', doc: doc(1) });
    await waitFor((l) => l.type === 'owns' && l.rev === 1);
    (async () => { let k = 0; while (ticking) { send({ type: 'tick', rev: 1, t: k++ / 60, brightness: 1 }); if (k % 60 === 0) send({ ping: k }); await sleep(16); } })();
    // FreeD at ~50 Hz, from the wall clock (a late timer sends the pose of NOW, as a real tracker would).
    (async () => { while (ticking) { const p = panning === null ? 0 : pan((Date.now() - panning) / 1000); fpsock.send(freed.encode({ camera: 1, pan: p, tilt: 0, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0, user: 0 }), fport, '127.0.0.1'); await sleep(20); } })();
    await sleep(600);

    // 0. refused at once without a camera.
    send({ type: 'vpMeasureDelay', camera: '', surface: 'sFeed', seconds: 8 });
    const r0 = await waitFor((l) => l.type === 'vpDelay', 3000);
    ok(r0 && r0.ok === false && /camera/.test(r0.why), `N=${delayMs}: no camera chosen — refused: "${r0?.why}"`);
    lines.length = 0;

    // 1. no pan: ok false, "pan".
    send({ type: 'vpMeasureDelay', camera: 'cam1', surface: 'sFeed', seconds: 3 });
    const r1 = await waitFor((l) => l.type === 'vpDelay', 8000);
    ok(r1 && r1.ok === false && /pan/i.test(r1.why), `N=${delayMs}: a still camera — no estimate: "${r1?.why}" (${r1?.frames} frames, ${r1?.samples} samples)`);
    lines.length = 0;

    // 2. sharp pans: the delay.
    panning = Date.now();
    send({ type: 'vpMeasureDelay', camera: 'cam1', surface: 'sFeed', seconds: 9 });
    const r2 = await waitFor((l) => l.type === 'vpDelay', 15000);
    ok(r2 && r2.ok === true && Math.abs(r2.delayMs - delayMs) <= 5, `N=${delayMs}: measured ${r2?.delayMs} ms (±5) — ${r2?.frames} frames, ${r2?.samples} samples${r2?.why ? `, "${r2.why}"` : ''}`);
    ok(r2 && r2.confidence > 0.3, `N=${delayMs}: confidence ${r2?.confidence?.toFixed?.(2)} (> 0.3), peak r ${r2?.peakCorr?.toFixed?.(2)}`);
    ok(/TEST FEED/.test(err), `N=${delayMs}: the engine says it runs the test feed`);
  } catch (e) {
    ok(false, String(e));
  } finally {
    ticking = false;
    try { send({ quit: true }); } catch { /* gone */ }
    await sleep(1200);
    try { eng.kill(); } catch { /* gone */ }
    fpsock.close();
    if (fails) console.log(`\n--- engine stderr (tail) ---\n${err.split('\n').slice(-25).join('\n')}`);
  }
}

(async () => {
  for (const n of [60, 120]) await run(n);
  console.log(fails ? `\n${fails} FAILED` : '\nall ok');
  process.exit(fails ? 1 : 0);
})();
