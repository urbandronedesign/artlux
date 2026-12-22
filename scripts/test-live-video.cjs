// LIVE VIDEO IN — Spout and NDI at full HD and above, every SENT frame read back off the wire by its NUMBER
// (2026-12-20, the owner: "test NDI and Spout, minimum full HD").
//
//   node scripts/test-live-video.cjs --packaged <ArtLux.exe> [--out <dir>] [--only <case,…>] [--seconds 20]
//
// A sender publishes frames that carry their own number as the binary strip test:video-loop burns into its films (top
// 12 %, 16 blocks: white, the number's 14 bits, black) — Spout through the engine's test tool (artlux-engine
// --spout-send <name> --strip WxH@fps, Spout's own library), NDI through the app's own addon (native/ndi ndi.node
// sendFrame) in a child process. Each sender logs `f <n> <unix ms>` per send. The app receives the source on a
// surface; a row of LEDs through the strip decodes which sent frame is on the wire at 120 Hz.
//
// Per case: the picture arrives; the share of SENT frames that reached the wire (unsynchronised clocks drop the odd
// frame — a source frame and the engine tick beat — so the bar is 98 %, 99.5 % for 30 fps); never a frame held past two
// source periods + one engine tick + 10 ms (a stutter a viewer sees); never out of order; never unreadable once
// running; and the latency from send to wire (median, p95), reported. Engine-off cases use 30 fps sources: a hidden
// app window (headless, and the editor in broadcast) produces at most 30 new pictures a second without the engine,
// whatever the Engine rate says — measured 2026-12-20, a 60 fps film shows every other frame there (an open finding).
//
// Each case is its own launch with a scratch profile; only this test's own processes are stopped.
const { spawn, execSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged'));
if (!EXE) { console.error('usage: node scripts/test-live-video.cjs --packaged <ArtLux.exe> [--out dir] [--only a,b] [--seconds 20]'); process.exit(2); }
const OUT = path.resolve(arg('--out', path.join(os.tmpdir(), `artlux-live-video-${Date.now()}`)));
const ONLY = arg('--only') ? arg('--only').split(',') : null;
const SECONDS = Number(arg('--seconds', '20'));
fs.mkdirSync(OUT, { recursive: true });
const PORT = 6504, WIRE_HZ = 120, BLOCKS = 16, BITS = 14, LEDS = 160, STRIP = 0.12, TICK_MS = 1000 / 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ENGINE = path.join(ROOT, 'engine', 'target', 'release', 'artlux-engine.exe');
const NDI_NODE = path.join(ROOT, 'native', 'ndi', 'ndi.node');
// The Spout sender runs from a COPY under another name, so nothing that stops artlux-engine.exe by name touches it.
const SPOUT_EXE = path.join(OUT, 'spout-strip-sender.exe');
fs.copyFileSync(ENGINE, SPOUT_EXE);
// ndi.node links the NDI runtime: the PATH the app's NDI plugin builds (ndiManager).
const ndiDirs = [process.env.NDI_RUNTIME_DIR_V6, process.env.NDI_RUNTIME_DIR_V5, 'C:\\Program Files\\NDI\\NDI 6 Runtime\\v6',
  process.env.NDI_SDK_DIR ? path.join(process.env.NDI_SDK_DIR, 'Bin', 'x64') : null].filter((d) => d && fs.existsSync(d));
// The NDI sender: the strip drawn into an RGBA frame, paced to a deadline per frame; prints its full source name (the
// app matches a source by it exactly) once discovery sees it.
const NDI_SCRIPT = path.join(OUT, 'ndi-strip-sender.cjs');
fs.writeFileSync(NDI_SCRIPT, `const a = require(${JSON.stringify(NDI_NODE)});
const [name, w, h, fps] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5]];
a.sendCreate('t', name);
const px = Buffer.alloc(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; px[i] = Math.floor(x * 255 / w); px[i + 1] = Math.floor(y * 255 / h); px[i + 2] = 128; px[i + 3] = 255; }
const sh = Math.max(2, Math.round(h * ${STRIP} / 2) * 2), row = Buffer.alloc(w * 4);
const period = 1000 / fps, t0 = performance.now(); let n = 0, named = false;
const spin = (until) => { while (performance.now() < until) { /* the last ms, spun: a timer alone drifts */ } };
function tick() {
  const due = t0 + n * period; const wait = due - performance.now();
  if (wait > 2) return void setTimeout(tick, wait - 2);
  spin(due);
  const code = n % ${1 << BITS};
  for (let x = 0; x < w; x++) { const k = Math.floor(x * ${BLOCKS} / w); const v = k === 0 ? 255 : k === ${BLOCKS - 1} ? 0 : ((code >> (${BITS} - k)) & 1) * 255; row[x * 4] = row[x * 4 + 1] = row[x * 4 + 2] = v; row[x * 4 + 3] = 255; }
  for (let y = 0; y < sh; y++) row.copy(px, y * w * 4);
  a.sendFrame('t', w, h, px);
  process.stdout.write('f ' + code + ' ' + Date.now() + '\\n');
  n++;
  if (!named && n % 30 === 0) { const s = a.listSources().find((x) => x.endsWith('(' + name + ')')); if (s) { named = true; process.stdout.write('name ' + s + '\\n'); } }
  setImmediate(tick);
}
tick();
`);

const CASES = [
  { id: 'spout-1080p60', kind: 'spout', w: 1920, h: 1080, fps: 60 },
  { id: 'spout-1080p30', kind: 'spout', w: 1920, h: 1080, fps: 30 },
  { id: 'spout-2160p60', kind: 'spout', w: 3840, h: 2160, fps: 60 },
  { id: 'ndi-1080p60', kind: 'ndi', w: 1920, h: 1080, fps: 60 },
  { id: 'ndi-1080p30', kind: 'ndi', w: 1920, h: 1080, fps: 30 },
  { id: 'ndi-2160p30', kind: 'ndi', w: 3840, h: 2160, fps: 30 },
  { id: 'off-spout-1080p30', kind: 'spout', w: 1920, h: 1080, fps: 30, off: true },
  { id: 'off-ndi-1080p30', kind: 'ndi', w: 1920, h: 1080, fps: 30, off: true },
];

function project(dir, c, sourceName) {
  const sh = c.h / c.w, sy = 0.1;
  const content = c.kind === 'spout' ? { type: 'SPOUT', spoutName: sourceName, opacity: 1 } : { type: 'NDI', ndiName: sourceName, opacity: 1 };
  const p = {
    version: '1.2', timestamp: new Date().toISOString(),
    surfaces: [{ id: 's1', name: 'Live', x: 0, y: sy, width: 1, height: sh, rotation: 0, zIndex: 0, content }],
    fixtures: [{ id: 'fC', name: 'code', surfaceId: 's1', x: 0, y: sy + sh * STRIP / 2 - 0.004, width: 1, height: 0.008, rotation: 0, ledCount: LEDS, universe: 0, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3 }],
    controllers: [{ id: 'c_local', name: 'Art-Net (this PC)', protocol: 'artnet', ip: '127.0.0.1', broadcast: false }],
    fixtureProfiles: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [], lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false },
    timeline: { markers: [], holdAtEnd: false, trackingTakes: [], automation: [], audio: { tracks: [], clips: [] }, boundedDuration: true, lightingTakes: [], lightingSequences: [], colorLanes: [],
      layers: [], clips: [], duration: 30, fps: 30, inPoint: null, outPoint: null, loop: true },
    assets: [], projectorOutputs: [],
  };
  const f = path.join(dir, 'live.artlux'); fs.writeFileSync(f, JSON.stringify(p, null, 2)); return f;
}

function decode(data) {
  const v = (k) => data[(k * (LEDS / BLOCKS) + LEDS / BLOCKS / 2) * 3] ?? 0;
  if (!(v(0) > 160 && v(BLOCKS - 1) < 96)) return null;
  let n = 0; for (let k = 1; k <= BITS; k++) n = n * 2 + (v(k) > 128 ? 1 : 0);
  return n;
}
const pct = (a, q) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

async function run(c) {
  const dir = path.join(OUT, c.id); fs.mkdirSync(dir, { recursive: true });
  const PROFILE = path.join(dir, 'profile'); fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ ...(c.off ? { nativeEngineOff: true } : {}),
    appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet', fps: WIRE_HZ, ...(c.off && arg('--off-fps') ? { engineFps: Number(arg('--off-fps')) } : {}) } }));
  // ── the sender, first: an NDI source has to be discovered before the app can name it ──
  const NAME = `ArtLux live test ${c.id}`;
  const sent = new Map();   // code → send ms (the latest send of that code)
  const sends = [];         // [code, send ms], every send
  let fullName = c.kind === 'spout' ? NAME : null, senderErr = '';
  const sender = c.kind === 'spout'
    ? spawn(SPOUT_EXE, ['--spout-send', NAME, '--strip', `${c.w}x${c.h}@${c.fps}`, '--seconds', '600'], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(process.execPath, [NDI_SCRIPT, NAME, String(c.w), String(c.h), String(c.fps)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: [...ndiDirs, process.env.PATH].join(';') } });
  let buf = '';
  sender.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (l.startsWith('f ')) { const [, n, t] = l.split(' '); sent.set(+n, +t); sends.push([+n, +t]); }
      else if (l.startsWith('name ')) fullName = l.slice(5);
    }
  });
  sender.stderr.on('data', (d) => { senderErr += d; });
  for (let i = 0; i < 100 && !fullName; i++) await sleep(200);
  if (!fullName) { try { execSync(`taskkill /PID ${sender.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ } return { id: c.id, error: `the ${c.kind} sender never appeared: ${senderErr.trim().slice(0, 300)}` }; }
  const proj = project(dir, c, fullName);
  const pk = [];   // { t (unix ms), i }
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  sock.on('message', (m) => { if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return; pk.push({ t: Date.now(), i: decode(m.subarray(18)) }); });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const lags = []; let lastBeat = Date.now();
  const beat = setInterval(() => { const n = Date.now(); if (n - lastBeat > 40) lags.push([lastBeat, n]); lastBeat = n; }, 5);
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  if (c.kind === 'ndi') env.PATH = [...ndiDirs, process.env.PATH].join(';');
  const log = []; const T0 = Date.now();
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--headless', `--project=${proj}`, c.off ? '--no-native-engine' : '--native-engine'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const take = (d) => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) log.push(`${Date.now() - T0} ${l}`); };
  child.stdout.on('data', take); child.stderr.on('data', take);
  let from = null, firstAt = null;
  try {
    for (let i = 0; i < 120 && pk.filter((p) => p.i != null).length < 60; i++) await sleep(500);
    firstAt = pk.find((p) => p.i != null)?.t;
    await sleep(3000);
    from = Date.now();
    await sleep(SECONDS * 1000);
  } finally {
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${sender.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500); sock.close(); clearInterval(beat);
  }
  fs.writeFileSync(path.join(dir, 'app.log'), log.join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'wire.csv'), 't_ms,frame\n' + pk.map((p) => `${p.t},${p.i ?? ''}`).join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'sent.csv'), 'frame,t_ms\n' + sends.map(([n, t]) => `${n},${t}`).join('\n') + '\n');
  const win = pk.filter((p) => from != null && p.t >= from);
  const runs = []; for (const p of win) { if (p.i == null) continue; const r = runs[runs.length - 1]; if (r && r.i === p.i) r.end = p.t; else runs.push({ i: p.i, start: p.t, end: p.t }); }
  const period = 1000 / c.fps, holdMax = 2 * period + TICK_MS + 10;
  const res = { id: c.id, source: fullName, size: `${c.w}x${c.h}`, fps: c.fps, shown: runs.length, dropped: 0, backsteps: [], stalls: [], receiverStalls: [], black: win.filter((p) => p.i == null).length, latency: [], firstMs: firstAt ? firstAt - T0 : null };
  const M = 1 << BITS;
  for (let k = 1; k < runs.length; k++) {
    const a = runs[k - 1], b = runs[k];
    const held = b.start - a.start;
    if (k > 1 && held > holdMax) ((lags.some(([x, y]) => x < b.start && y > a.start)) ? res.receiverStalls : res.stalls).push({ frame: a.i, ms: held });
    const step = (b.i - a.i + M) % M;
    if (step === 0) continue;
    if (step > M / 2) res.backsteps.push({ from: a.i, to: b.i }); else res.dropped += step - 1;
  }
  for (const r of runs) { const s = sent.get(r.i); if (s != null && r.start >= s && r.start - s < 2000) res.latency.push(r.start - s); }
  // What the sender actually managed in the window (a 4K NDI send in Node can fall short of its rate — that is the
  // sender, not ArtLux, so the share is of frames SENT).
  const sentIn = sends.filter(([, t]) => t >= from - 200 && t < from + SECONDS * 1000 - 200).length;
  res.sentFps = +(sentIn / SECONDS).toFixed(1);
  res.shownShare = res.shown + res.dropped > 0 ? res.shown / (res.shown + res.dropped) : 0;
  res.restarts = log.filter((l) => /restarting in|render thread stalled|frame failed/.test(l)).length;
  return res;
}

(async () => {
  console.log(`live video in — ${EXE}\n  logs ${OUT}\n`);
  let fails = 0; const rows = []; const results = [];
  const note = (ok, what, detail = '') => { if (!ok) fails++; const l = `${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` — ${detail}` : ''}`; rows.push(l); console.log(l); };
  for (const c of CASES) {
    if (ONLY && !ONLY.includes(c.id)) continue;
    const r = await run(c); results.push(r);
    if (r.error) { note(false, `${c.id}: the sender runs`, r.error); continue; }
    note(r.shown > 0 && r.firstMs != null, `${r.id} (${r.size} @ ${r.fps}, sent ${r.sentFps} fps): the picture arrives`, r.firstMs != null ? `first frame on the wire ${(r.firstMs / 1000).toFixed(1)} s after launch` : 'never');
    const bar = c.fps >= 50 ? 0.98 : 0.995;
    note(r.shownShare >= bar, `${r.id}: sent frames that reached the wire ≥ ${(bar * 100).toFixed(1)} %`, `${(r.shownShare * 100).toFixed(2)} % (${r.shown} shown, ${r.dropped} dropped)`);
    note(r.stalls.length === 0, `${r.id}: no frame held past ${(2 * 1000 / r.fps + TICK_MS + 10).toFixed(0)} ms`, r.stalls.slice(0, 5).map((s) => `frame ${s.frame} ${s.ms} ms`).join(', ') || 'none');
    if (r.receiverStalls.length) console.log(`     ${r.id}: ${r.receiverStalls.length} hold(s) overlapped THIS test's own pause (not counted)`);
    note(r.backsteps.length === 0, `${r.id}: never out of order`, r.backsteps.slice(0, 4).map((s) => `${s.from}→${s.to}`).join(', ') || 'none');
    note(r.black === 0, `${r.id}: never black or unreadable`, r.black ? `${r.black} packet(s)` : 'none');
    note(r.restarts === 0, `${r.id}: no engine stall or failure`, r.restarts ? `${r.restarts} line(s)` : 'none');
    console.log(`     ${r.id}: latency send → wire median ${pct(r.latency, 0.5)} ms, p95 ${pct(r.latency, 0.95)} ms`);
    rows.push(`     latency median ${pct(r.latency, 0.5)} ms, p95 ${pct(r.latency, 0.95)} ms`);
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results.map((r) => ({ ...r, latency: r.latency ? { p50: pct(r.latency, 0.5), p95: pct(r.latency, 0.95), n: r.latency.length } : undefined })), null, 1));
  fs.writeFileSync(path.join(OUT, 'summary.txt'), rows.join('\n') + `\n${fails ? `${fails} FAILED` : 'ALL OK'}\n`);
  console.log(fails ? `\nlive video: ${fails} FAILED` : '\nlive video OK');
  process.exit(fails ? 1 : 0);
})();
