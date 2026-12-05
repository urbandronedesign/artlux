#!/usr/bin/env node
// VP4 §5.3 — LTC TIMECODE INTO THE ENGINE (engine/artlux-engine/src/ltc.rs, tc.rs).
//
//   node scripts/test-ltc.cjs [--engine <artlux-engine.exe>]      (npm run test:ltc)
//
// No sound card needed: the engine's test hook ARTLUX_LTC_FILE makes the LTC input read a WAV in real time (looped)
// instead of a device. This writes that WAV with its own LTC ENCODER (below — written from SMPTE 12M like tc.rs's
// test encoder, not from the decoder: biphase-mark, 80-bit words, sync word 0x3FFD, BCD fields, polarity bit 59 at
// 25 fps), 48 kHz / 25 fps from 10:00:00:00, then drives `artlux-engine --serve` exactly as main does. Gates:
//   - `ltcDevices` answers with a list (whatever this machine has; may be empty);
//   - vpPose's top-level tc reports LOCKED within 1 s of the `ltc` config, at 25 fps, not drop-frame;
//   - the timecode ADVANCES at 25 fps: two reports ~1 s apart differ by the elapsed time × 25, ±1 frame;
//   - it is the file's clock: the first locked value is 10:00:00:xx (within the first seconds of the file);
//   - the tracked camera's newest FreeD sample carries a tc, within 2 frames of the top-level one;
//   - device "" turns it off: tc goes null.
'use strict';
const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const freed = require('./lib/freed.cjs');

const ROOT = path.join(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }

let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── The encoder ──────────────────────────────────────────────────────────────────────────────────
const SR = 48000, FPS = 25, SECONDS = 40;
function word(h, m, s, f) {
  const w = new Array(80).fill(0);
  const put = (at, len, v) => { for (let i = 0; i < len; i++) w[at + i] = (v >> i) & 1; };
  put(0, 4, f % 10); put(8, 2, Math.floor(f / 10));
  put(16, 4, s % 10); put(24, 3, Math.floor(s / 10));
  put(32, 4, m % 10); put(40, 3, Math.floor(m / 10));
  put(48, 4, h % 10); put(56, 2, Math.floor(h / 10));
  // Sync word, bits 64–79 as transmitted: 0011111111111101.
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1].forEach((b, i) => { w[64 + i] = b; });
  // Polarity correction (bit 59 at 25 fps): an even number of ones in the word.
  if (w.reduce((a, b) => a + b, 0) % 2) w[59] = 1;
  return w;
}
function ltcWav() {
  const n = SR * SECONDS, pcm = new Int16Array(n);
  const period = SR / (FPS * 80);   // samples per bit (24 at 48k / 25 fps)
  let level = -1, t = 0;
  const edges = [];
  for (let k = 0; k < FPS * SECONDS; k++) {
    const fr = k % FPS, sec = Math.floor(k / FPS) % 60, min = Math.floor(k / FPS / 60);
    for (const b of word(10, min, sec, fr)) { edges.push(t); if (b) edges.push(t + period / 2); t += period; }
  }
  edges.push(t);
  // Box-filtered levels (an edge mid-sample gives an intermediate value, like a band-limited converter), at −6 dBFS.
  let ei = 0;
  for (let i = 0; i < n; i++) {
    let acc = 0, cur = i;
    while (ei < edges.length && edges[ei] < i + 1) { const e = Math.max(edges[ei], i); acc += level * (e - cur); cur = e; level = -level; ei++; }
    acc += level * (i + 1 - cur);
    pcm[i] = Math.round(acc * 0.5 * 32767);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + n * 2, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(n * 2, 40);
  return Buffer.concat([head, Buffer.from(pcm.buffer)]);
}
const frames = (s) => { const [h, m, sec, f] = s.split(/[:;]/).map(Number); return ((h * 60 + m) * 60 + sec) * FPS + f; };

async function freePort() {
  const s = dgram.createSocket('udp4');
  await new Promise((r) => s.bind(0, '127.0.0.1', r));
  const p = s.address().port; s.close(); return p;
}

(async () => {
  const wav = path.join(os.tmpdir(), `artlux-test-ltc-${process.pid}.wav`);
  fs.writeFileSync(wav, ltcWav());
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_LTC_FILE: wav } });
  let latest = null, latestAt = 0, hello = null, devices = null, buf = '';
  const waiters = [];
  const takeAnswers = [];
  eng.stdout.on('data', (b) => {
    buf += b.toString();
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try {
        const m = JSON.parse(line);
        if (m.type === 'hello') hello = m;
        if (m.type === 'ltcDevices') devices = m;
        if (m.type === 'vpTake') takeAnswers.push(m);
        if (m.type === 'vpPose') { latest = m; latestAt = performance.now(); waiters.splice(0).forEach((w) => w(m)); }
      } catch { /* not ours */ }
    }
  });
  let stderr = ''; eng.stderr.on('data', (b) => { stderr += b; });
  const send = (m) => eng.stdin.write(JSON.stringify(m) + '\n');
  const nextPose = () => new Promise((r) => waiters.push(r));
  const quit = () => { try { eng.stdin.write('{"quit":true}\n'); } catch { /* gone */ } setTimeout(() => eng.kill(), 3000).unref(); };
  const done = (code) => { quit(); try { fs.unlinkSync(wav); } catch { /* held */ } setTimeout(() => process.exit(code), 500); };

  for (let t = 0; !hello && t < 300; t++) await sleep(100);
  check('the engine said hello', !!hello, hello?.adapter);
  if (!hello) { console.log(stderr.trim()); return done(1); }

  send({ type: 'ltcDevices' });
  for (let t = 0; !devices && t < 50; t++) await sleep(100);
  check('ltcDevices answers with a list', Array.isArray(devices?.list), devices ? `${devices.list.length} input(s): ${devices.list.map((d) => `${d.name} (${d.channels} ch)`).join(', ')}` : 'no answer');

  // One tracked camera, FreeD at 50 Hz.
  const port = await freePort();
  send({ type: 'vp', cameras: [{ id: 'cam1', port, axes: 'freed-zup', delayMs: 0, predictMs: 0, filter: { kind: 'none', minCutoff: 1, beta: 0 },
    nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] }, stage: { t: [0, 0, 0], r: [0, 0, 0, 1], scale: 1 } }] });
  const tx = dgram.createSocket('udp4');
  let sending = true;
  const pump = (async () => { while (sending) { tx.send(freed.encode({ camera: 1, pan: 10, tilt: 0, roll: 0, x: 0, y: 0, z: 1500, zoom: 0, focus: 0, user: 0 }), port, '127.0.0.1'); await sleep(20); } })();

  const t0 = performance.now();
  send({ type: 'ltc', device: 'test file', channel: 0 });
  let lockedAt = null, first = null;
  while (performance.now() - t0 < 3000) {
    const m = await nextPose();
    if (m.tc?.locked) { lockedAt = performance.now() - t0; first = m; break; }
  }
  check('vpPose.tc locked within 1 s', lockedAt != null && lockedAt <= 1000, lockedAt != null ? `${lockedAt.toFixed(0)} ms` : `never (${JSON.stringify(latest?.tc)}) ${stderr.trim().split('\n').slice(-3).join(' | ')}`);
  if (!first) { sending = false; await pump; tx.close(); return done(1); }
  check('25 fps, non-drop', first.tc.fps === 25 && first.tc.df === false, `fps ${first.tc.fps}, df ${first.tc.df}`);
  check('the file\'s clock (10:00:00:xx at the start)', /^10:00:0[0-2]:\d\d$/.test(first.tc.tc), first.tc.tc);

  // Two reports ~1 s apart.
  const a = { tc: first.tc.tc, at: latestAt };
  await sleep(1000);
  const bm = await nextPose();
  const b = { tc: bm.tc?.tc, at: latestAt };
  const dF = b.tc ? frames(b.tc) - frames(a.tc) : NaN;
  const want = (b.at - a.at) / 1000 * FPS;
  check('advances at 25 fps (Δ = elapsed × 25 ± 1 frame)', Math.abs(dF - want) <= 1 && Math.abs(dF - 25) <= 2, `${a.tc} → ${b.tc}: Δ ${dF} frames over ${(b.at - a.at).toFixed(0)} ms (expected ${want.toFixed(1)})`);

  const cam = bm.cams?.find((c) => c.id === 'cam1');
  check('the camera\'s newest FreeD sample carries a tc', typeof cam?.tc === 'string', cam?.tc);
  if (typeof cam?.tc === 'string' && b.tc) check('…within 2 frames of the input\'s', Math.abs(frames(cam.tc) - frames(b.tc)) <= 2, `${cam.tc} vs ${b.tc}`);

  // UX6 — RECORD TAKE (vptake.rs): two seconds of the 50 Hz FreeD stream into a file, every sample stamped with the LTC
  // frame it arrived in — the take's timecode IS the house clock, advancing at 25 fps across the samples.
  {
    const takePath = path.join(os.tmpdir(), `artlux-ltc-take-${process.pid}.vptake.jsonl`);
    try { fs.unlinkSync(takePath); } catch { /* none */ }
    const answer = async () => { for (let t = 0; !takeAnswers.length && t < 50; t++) await sleep(100); return takeAnswers.shift(); };
    send({ type: 'vpTake', op: 'start', path: takePath, cams: ['cam1'], meta: { test: true } });
    const a = await answer();
    check('a take starts (vpTake start answered ok)', a?.ok === true, JSON.stringify(a));
    await sleep(500);
    const live = (await nextPose()).take;
    check('vpPose reports the take while it records', !!live && live.samples > 0, JSON.stringify(live));
    await sleep(1500);
    send({ type: 'vpTake', op: 'stop' });
    const z = await answer();
    check('it stops with a summary', z?.ok === true && z.samples > 0, JSON.stringify(z));
    const lines = fs.existsSync(takePath) ? fs.readFileSync(takePath, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
    const samples = lines.filter((l) => l.cam === 'cam1');
    const rate = samples.length / Math.max(1e-6, samples[samples.length - 1]?.t ?? 0);
    check('every FreeD packet is in it (~50 Hz, as sent)', samples.length === z?.samples && rate > 45 && rate < 55, `${samples.length} samples, ${rate.toFixed(1)} Hz`);
    check('every sample carries a timecode', samples.length > 0 && samples.every((l) => typeof l.tc === 'string'), samples.find((l) => typeof l.tc !== 'string') ? 'one has none' : '');
    const f0 = samples[0] && frames(samples[0].tc), f1 = samples.length && frames(samples[samples.length - 1].tc);
    const span = samples.length ? samples[samples.length - 1].t - samples[0].t : 0;
    check('the timecode advances at 25 fps across the take (± 1 frame)', Math.abs((f1 - f0) - span * FPS) <= 1, `${samples[0]?.tc} → ${samples[samples.length - 1]?.tc} over ${span.toFixed(2)} s`);
    check('the summary’s tc in / out are the first / last sample’s', z?.cams?.cam1?.tcIn === samples[0]?.tc && z?.cams?.cam1?.tcOut === samples[samples.length - 1]?.tc, `${z?.cams?.cam1?.tcIn} → ${z?.cams?.cam1?.tcOut}`);
    check('the file ends with its end line', lines[lines.length - 1]?.type === 'end' && lines[0]?.type === 'artluxVpTake', `${lines[0]?.type} … ${lines[lines.length - 1]?.type}`);
    try { fs.unlinkSync(takePath); } catch { /* */ }
  }

  send({ type: 'ltc', device: '', channel: 0 });
  await sleep(200);
  const off = await nextPose();
  check('device "" turns it off (tc null)', off.tc === null, JSON.stringify(off.tc));

  sending = false; await pump; tx.close();
  console.log(failed ? `\n${failed} check(s) FAILED` : '\nall LTC checks passed');
  done(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
