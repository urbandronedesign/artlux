// VIDEO PLAYS WITHOUT A HITCH — the owner's truck-scan session, replayed and measured on the wire (2026-12-20).
//
//   node scripts/test-video-smooth.cjs --packaged <ArtLux.exe> --film <film.mp4> [--out <dir>] [--no-native-engine]
//        [--only region,end,steps]
//
// The owner saw the video freeze on ArtLux Dev with the truck-scan project: ONE heavy film (5760x2880 HEVC, 76 Mbit/s,
// 29.97 fps, full range, a key frame a second) on a Layer surface, two 3D screens showing it. Their log held two faults:
//   1. a LOOP REGION (0–14.2 s) wrapping: "mp4: waited ~19 ms for frame 0" at EVERY wrap — the decoder reads ahead in
//      FILE order and wraps at the file's end, so the region's start was never ready;
//   2. STEPPING THE PAUSED PLAYHEAD round the film's END: a fresh decoder turned patient, its 5 s limit ran out while
//      every step asked for another frame, "frame failed … no frame at 77444033 µs in 5 s" — then every frame failed,
//      the render thread drew nothing for 3 s and main killed and restarted the engine.
// Three phases, each its own launch (a scratch profile, own process tree only), the film sampled by three rows of LEDs
// to 127.0.0.1 Art-Net:
//   region — the timeline loops 0–14.2 s, played 50 s (three wraps);
//   end    — the whole film loops; played from 70 s across the file's end and on for 15 s;
//   steps  — paused, the playhead stepped round the end exactly as the owner's anchors did, held, then played.
// A HITCH is a gap over 70 ms between two picture changes on the wire while playing (the film changes every 33 ms; the
// wire's own packets are ~23 ms apart, so a repeat frame alone shows as ~45–68 ms). Verdicts: no hitch past start-up,
// no engine restart, no "frame failed", and every step's frame reaches the wire.
const { spawn, execSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged'));
const FILM = arg('--film') && path.resolve(arg('--film'));
if (!EXE || !FILM || !fs.existsSync(FILM)) { console.error('usage: node scripts/test-video-smooth.cjs --packaged <ArtLux.exe> --film <film.mp4> [--out <dir>] [--no-native-engine] [--only region,end,steps]'); process.exit(2); }
const ENGINE_OFF = process.argv.includes('--no-native-engine');
const ENGINE_FPS = Number(arg('--engine-fps')) || 0;   // Preferences ▸ engineFps (the app's tick cap), when given
const ONLY = (arg('--only') || 'region,end,steps').split(',');
const OUT = path.resolve(arg('--out') || path.join(os.tmpdir(), `artlux-video-smooth-${Date.now()}`));
fs.mkdirSync(OUT, { recursive: true });
const PORT = 6498, OSC_PORT = 10008;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HITCH_MS = 70;

// The film's length from its own header (ffprobe when present; else the owner's file's).
let DUR = 77.644233;
try { DUR = Number(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${FILM}"`, { encoding: 'utf8' }).trim()) || DUR; } catch { /* no ffprobe */ }

// ── OSC (scripts/lidar-emitter.cjs's encoder) ──────────────────────────────────────────────────────────────────
const pad = (s) => { const raw = Buffer.from(s, 'utf8'); const b = Buffer.alloc((Math.floor(raw.length / 4) + 1) * 4); raw.copy(b); return b; };
function osc(address, type, value) {
  if (!type) return Buffer.concat([pad(address), pad(',')]);
  const a = Buffer.alloc(4); if (type === 'i') a.writeInt32BE(value | 0); else a.writeFloatBE(value);
  return Buffer.concat([pad(address), pad(',' + type), a]);
}
const oscOut = dgram.createSocket('udp4');
const fire = (address, type, value) => new Promise((r) => oscOut.send(osc(address, type, value), OSC_PORT, '127.0.0.1', () => r()));

// ── the project: the owner's truck-scan, its film absolute, three rows of LEDs on its surface ─────────────────────
function project(dir, region) {
  const fixtures = [0.3, 0.5, 0.7].map((y, u) => ({ id: `f${u}`, name: `row ${u}`, surfaceId: 's1', x: 0.02, y, width: 0.96, height: 0.01, rotation: 0, ledCount: 170, universe: u, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3 }));
  const p = {
    version: '1.2', timestamp: new Date().toISOString(),
    surfaces: [{ id: 's1', name: 'Surface 1', x: 0, y: 0.21875, width: 1, height: 0.5625, rotation: 0, zIndex: 0, content: { type: 'LAYER', layerId: 'L1' }, aspect: '16:9', portrait: false }],
    fixtures, controllers: [{ id: 'c_local', name: 'Art-Net (this PC)', protocol: 'artnet', ip: '127.0.0.1', broadcast: false }],
    fixtureProfiles: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [
      { id: 'sc1', name: 'Screen 1', kind: 'plane', path: '', position: { x: -5.96, y: 4.85, z: 19.25 }, rotation: { x: 0, y: 0, z: 0 }, scale: 2, visible: true, scaleXYZ: [16.25, 16.71, 2], layerId: 'L1' },
      { id: 'sc2', name: 'Screen 2', kind: 'plane', path: '', position: { x: -0.93, y: 1.68, z: -0.28 }, rotation: { x: 0, y: 0, z: 0 }, scale: 2, visible: true, scaleXYZ: [6.06, 4.27, 2], layerId: 'L1' },
    ], lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false },
    timeline: {
      layers: [{ enabled: true, id: 'L1', name: 'Track 1' }],
      clips: [{ id: 'c1', layerId: 'L1', name: path.basename(FILM, path.extname(FILM)), path: FILM, start: 0, duration: DUR, inPoint: 0, sourceDuration: DUR }],
      duration: DUR, fps: 30, markers: [], inPoint: region ? 0 : null, outPoint: region ? 14.2 : null, loop: true, holdAtEnd: false,
      trackingTakes: [], automation: [], audio: { tracks: [], clips: [] }, boundedDuration: true, lightingTakes: [], lightingSequences: [], colorLanes: [],
    },
    stateMachine: { enabled: false, states: [], transitions: [], initialStateId: null, regions: [] },
    assets: [], projectorOutputs: [],
  };
  const f = path.join(dir, 'video-smooth.artlux'); fs.writeFileSync(f, JSON.stringify(p, null, 2)); return f;
}

// ── one launch: the wire watched, a script of transport steps, the engine's log kept ─────────────────────────────
async function phase(name, region, script) {
  const dir = path.join(OUT, name); fs.mkdirSync(dir, { recursive: true });
  const PROFILE = path.join(dir, 'profile');
  fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ ...(ENGINE_OFF ? { nativeEngineOff: true } : {}), appSettings: {
    outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet', ...(ENGINE_FPS ? { engineFps: ENGINE_FPS } : {}),
    oscEnabled: true, oscListenPort: OSC_PORT, oscListenAddress: '', oscControlPrefix: '/artlux' } }));
  const proj = project(dir, region);
  const T0 = Date.now(); const now = () => Date.now() - T0;
  const log = []; const marks = [];   // marks: { t, what, playing }
  let playing = false;
  // per universe: the last payload and the time it last CHANGED; changes kept for the hitch scan
  const U = new Map(); const changes = [];
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  sock.on('message', (m) => {
    if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000) return;
    const u = m.readUInt16LE(14); const hex = m.subarray(18).toString('hex'); const t = now();
    const s = U.get(u) ?? { last: null }; U.set(u, s);
    if (hex !== s.last) { changes.push({ t, u }); s.last = hex; }
  });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--headless', `--project=${proj}`, ENGINE_OFF ? '--no-native-engine' : '--native-engine'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const take = (d) => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) log.push(`${now()} ${l}`); };
  child.stdout.on('data', take); child.stderr.on('data', take);
  const mark = (what) => { marks.push({ t: now(), what, playing }); };
  const step = async (what, fn, wait) => { mark(what); await fn(); await sleep(wait); };
  try {
    // ready: the first picture changes on the wire
    for (let i = 0; i < 120 && changes.length < 30; i++) await sleep(500);
    await sleep(3000);
    await script({ step, fire, play: async (w) => { playing = true; await step('play', () => fire('/artlux/transport/play'), w); },
      pause: async (w) => { await step('pause', () => fire('/artlux/transport/pause'), 0); playing = false; await sleep(w); } });
    mark('end');
  } finally {
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500); sock.close();
  }
  fs.writeFileSync(path.join(dir, 'app.log'), log.join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'marks.json'), JSON.stringify(marks, null, 1));
  fs.writeFileSync(path.join(dir, 'changes.csv'), 't_ms,universe\n' + changes.map((c) => `${c.t},${c.u}`).join('\n') + '\n');
  return { name, log, marks, changes };
}

// Hitches: gaps between changes of universe 1 (the middle row) inside PLAYING spans, past their first 1.5 s (a seek or
// a play is allowed its first frame).
function hitches(r) {
  const spans = []; let open = null;
  for (const m of r.marks) {
    if (m.what === 'play') open = m.t + 1500;
    else if (open != null && (m.what === 'pause' || m.what === 'end' || /^seek/.test(m.what))) { spans.push([open, m.t]); open = /^seek/.test(m.what) ? m.t + 1500 : null; }
  }
  const t = r.changes.filter((c) => c.u === 1).map((c) => c.t);
  const out = [];
  for (const [a, b] of spans) {
    const inside = t.filter((x) => x >= a && x <= b);
    for (let i = 1; i < inside.length; i++) if (inside[i] - inside[i - 1] > HITCH_MS) out.push({ at: inside[i - 1], ms: inside[i] - inside[i - 1] });
    if (inside.length) { const tail = b - inside[inside.length - 1]; if (tail > 250) out.push({ at: inside[inside.length - 1], ms: tail, open: true }); }
  }
  const playMs = spans.reduce((s, [a, b]) => s + Math.max(0, b - a), 0);
  const n = spans.reduce((s, [a, b]) => s + t.filter((x) => x >= a && x <= b).length, 0);
  // The decoder's own waits inside those spans: a wait of 15–50 ms does not show on a ~44 Hz wire, but it is a dropped
  // frame in every 60 fps view (the 3D view, a projector).
  const waits = r.log.map((l) => { const m = /^(\d+) .*mp4: (waited [\d.]+ ms for frame \d+\/\d+|frame \d+\/\d+ [^]*? not ready)/.exec(l); return m && { t: Number(m[1]), what: m[2] }; })
    .filter((w) => w && spans.some(([a, b]) => w.t >= a && w.t <= b));
  return { list: out, rate: playMs ? n / (playMs / 1000) : 0, waits };
}

(async () => {
  let fails = 0; const lines = [];
  const note = (ok, what, detail = '') => { if (!ok) fails++; const l = `${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` — ${detail}` : ''}`; lines.push(l); console.log(l); };
  const common = (r) => {
    const restarts = r.log.filter((l) => /restarting in|render thread stalled|killing pid/.test(l));
    note(restarts.length === 0, `${r.name}: the engine never stalled or restarted`, restarts.slice(0, 2).join(' | '));
    const failed = r.log.filter((l) => /frame failed/.test(l));
    note(failed.length === 0, `${r.name}: no "frame failed"`, failed.slice(0, 2).map((l) => l.slice(0, 220)).join(' | '));
    const waits = r.log.filter((l) => /mp4: waited|not ready in/.test(l));
    console.log(`     ${r.name}: ${waits.length} decoder wait line(s)${waits.length ? ':\n       ' + waits.slice(0, 8).map((l) => l.replace(/^.*artlux-engine: /, '').slice(0, 170)).join('\n       ') : ''}`);
  };
  const hitchVerdict = (r) => {
    const h = hitches(r);
    note(h.list.length === 0, `${r.name}: no hitch over ${HITCH_MS} ms while playing`, `${h.rate.toFixed(1)} changes/s; ${h.list.length ? h.list.slice(0, 8).map((x) => `${x.ms} ms at ${(x.at / 1000).toFixed(1)} s${x.open ? ' (frozen)' : ''}`).join(', ') : 'none'}`);
    note(h.rate > 25, `${r.name}: the film moves at its own rate on the wire`, `${h.rate.toFixed(1)} changes/s (29.97 fps film)`);
    if (!ENGINE_OFF) note(h.waits.length === 0, `${r.name}: the engine never waited for a frame while playing`, h.waits.length ? h.waits.slice(0, 4).map((w) => `${w.what} at ${(w.t / 1000).toFixed(1)} s`).join(', ') : 'none');
  };
  console.log(`video smooth — ${EXE}\n  film ${FILM} (${DUR.toFixed(2)} s), engine ${ENGINE_OFF ? 'OFF' : 'on'}, logs ${OUT}\n`);

  if (ONLY.includes('region')) {
    const r = await phase('region', true, async ({ play }) => { await play(50000); });
    common(r); hitchVerdict(r);
  }
  if (ONLY.includes('end')) {
    const r = await phase('end', false, async ({ step, play, fire }) => {
      await step('seek 70', () => fire('/artlux/transport/seek', 'f', 70), 1500);
      await play(16000);
    });
    common(r); hitchVerdict(r);
  }
  if (ONLY.includes('steps')) {
    // The owner's anchors 25 → 67 (their log, 11:35:00–11:35:12), then the hold, then play.
    const STEPS = [76.4489, 76.7016, 76.9543, 77.2070, 77.4598, 77.5861, 77.7125, 77.8388, 77.9652, 77.7125, 77.3334, 76.9543, 76.8279, 76.9543, 77.0807, 77.2070, 77.3334, 77.4598];
    const r = await phase('steps', false, async ({ step, pause, play, fire }) => {
      await play(3000);
      await pause(1000);
      for (const s of STEPS) await step(`step ${s}`, () => fire('/artlux/transport/seek', 'f', s), 350);
      await step('hold', async () => {}, 8000);
      await play(6000);
    });
    common(r);
    // Each step's picture reaches the wire: a change within 600 ms of a seek to a frame not shown before it. Steps past
    // the film's last frame show the last frame (no change after the first of them) — only the distinct ones count.
    const t = r.changes.filter((c) => c.u === 1).map((c) => c.t);
    const steps = r.marks.filter((m) => /^step /.test(m.what));
    const lastFrame = DUR - 1 / 29.97 - 0.001; let prevT = null; let missed = [];
    for (const m of steps) {
      const at = Number(m.what.slice(5)); const tt = Math.min(at, lastFrame);
      if (prevT != null && Math.abs(Math.floor(tt * 29.97) - Math.floor(prevT * 29.97)) === 0) { prevT = tt; continue; }
      prevT = tt;
      if (!t.some((x) => x > m.t && x < m.t + 600)) missed.push(at);
    }
    note(missed.length === 0, 'steps: every step\'s frame reached the wire within 600 ms', missed.length ? `missed ${missed.join(', ')}` : `${steps.length} steps`);
    const after = r.marks.find((m, i) => m.what === 'play' && i > 2);
    const moving = after ? t.filter((x) => x > after.t + 1500 && x < after.t + 6000).length / 4.5 : 0;
    note(moving > 25, 'steps: playing again after the steps, the film moves', `${moving.toFixed(1)} changes/s`);
  }
  fs.writeFileSync(path.join(OUT, 'summary.txt'), lines.join('\n') + `\n${fails ? `${fails} FAILED` : 'ALL OK'}\n`);
  console.log(fails ? `\nvideo smooth: ${fails} FAILED` : '\nvideo smooth OK');
  oscOut.close(); process.exit(fails ? 1 : 0);
})();
