// SEAMLESS LOOPS — every frame of a looping film, read off the wire by its NUMBER (2026-12-20, the owner: "I really want a
// seamless loop when playing videos in loop and no stuttering").
//
//   node scripts/test-video-loop.cjs --packaged <ArtLux.exe> [--media <dir>] [--truck <film.mp4>] [--out <dir>]
//        [--only <case,…>] [--seconds 20]
//
// The other video tests watch the wire for GAPS, which cannot tell a repeated or a skipped frame from a fresh one. Here
// each test film carries its frame index as a binary code in a strip across its top (16 blocks: white, 14 bits, black),
// drawn by ffmpeg's geq from the frame number, so a row of LEDs through the strip DECODES which frame is on the wire,
// packet by packet. The wire runs at 120 Hz (AppSettings.fps) so the engine's every new picture is seen.
//
// Films (made once into --media, cached): 1080p H.264 at 24, 25, 29.97, 30 fps (4 s); 1080p HAP Q 30 fps (4 s); a 6 s
// H.264 for a loop REGION; and, with --truck, 8 s of the owner's 5760x2880 film as HEVC and as HAP Q with the code laid
// over it. Loop modes: the TIMELINE looping over a clip that fills it; a loop REGION (1–3 s) inside a longer clip; a film
// set straight on a SURFACE (content VIDEO, loop) — each its own launch, scratch profile, own process tree only; the
// main ones with the engine on and off.
//
// Per case, from the decoded sequence (consecutive repeats folded into runs): every step is the next frame — or, from
// the loop's last frame, its first (a WRAP); a step to anything else is a SKIP (forward) or a BACKSTEP; a run held past
// one frame period + one engine tick + 10 ms is a STALL; a packet with no readable code past start-up is BLACK. Verdicts:
// wraps seen, 0 skips, 0 backsteps, 0 stalls, 0 black — all of them at the wraps too.
const { spawn, execSync, execFileSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged'));
if (!EXE) { console.error('usage: node scripts/test-video-loop.cjs --packaged <ArtLux.exe> [--media dir] [--truck film.mp4] [--out dir] [--only a,b] [--seconds 20]'); process.exit(2); }
const MEDIA = path.resolve(arg('--media', path.join(os.tmpdir(), 'artlux-video-loop-media')));
const TRUCK = arg('--truck') && path.resolve(arg('--truck'));
const OUT = path.resolve(arg('--out', path.join(os.tmpdir(), `artlux-video-loop-${Date.now()}`)));
const ONLY = arg('--only') ? arg('--only').split(',') : null;
const SECONDS = Number(arg('--seconds', '20'));
fs.mkdirSync(MEDIA, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const PORT = 6503, WIRE_HZ = 120, BLOCKS = 16, BITS = 14, LEDS = 160;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── the films ──────────────────────────────────────────────────────────────────────────────────────────────────────
// The strip: 12 % of the height, 16 blocks across — block 0 white, block 15 black (the reader's check that it is
// reading the strip), blocks 1–14 the frame index's bits 13..0, white = 1.
const STRIP = 0.12;
const code = (w, h) => `color=c=black:s=${w}x${Math.round(h * STRIP / 2) * 2}:r=RATE:d=SECS,format=gray,geq=lum='if(eq(floor(X*${BLOCKS}/W),0),255,if(eq(floor(X*${BLOCKS}/W),${BLOCKS - 1}),0,255*mod(floor(N/pow(2,${BITS}-floor(X*${BLOCKS}/W))),2)))'`;
function make(name, build) {
  const f = path.join(MEDIA, name);
  if (fs.existsSync(f) && fs.statSync(f).size > 0) return f;
  console.log(`  making ${name} …`);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...build(f)], { stdio: 'inherit' });
  return f;
}
const synth = (rate, secs, w = 1920, h = 1080) => ['-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:r=${rate}:d=${secs}`, '-f', 'lavfi', '-i', code(w, h).replace('RATE', rate).replace('SECS', secs),
  '-filter_complex', '[0][1]overlay=0:0:shortest=1,format=yuv420p'];
const FILMS = {
  'h264-24': () => make('h264-24.mp4', (f) => [...synth('24', 4), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '24', f]),
  'h264-25': () => make('h264-25.mp4', (f) => [...synth('25', 4), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '25', f]),
  'h264-2997': () => make('h264-2997.mp4', (f) => [...synth('30000/1001', 4), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '30', f]),
  'h264-30': () => make('h264-30.mp4', (f) => [...synth('30', 4), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '30', f]),
  'h264-60': () => make('h264-60.mp4', (f) => [...synth('60', 4), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '60', f]),
  'h264-30-6s': () => make('h264-30-6s.mp4', (f) => [...synth('30', 6), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '30', f]),
  'hapq-30': () => make('hapq-30.mov', (f) => [...synth('30', 4).slice(0, -1), '[0][1]overlay=0:0:shortest=1,format=rgba', '-c:v', 'hap', '-format', 'hap_q', '-chunks', '8', f]),
  'truck-hevc': () => TRUCK && make('truck-hevc-8s.mp4', (f) => ['-ss', '20', '-t', '8', '-i', TRUCK, '-f', 'lavfi', '-i', code(5760, 2880).replace('RATE', '30000/1001').replace('SECS', '8'),
    '-filter_complex', '[0:v][1]overlay=0:0:shortest=1,format=yuv420p', '-an', '-c:v', 'hevc_nvenc', '-b:v', '76M', '-g', '30', f]),
  'truck-hapq': () => TRUCK && make('truck-hapq-8s.mov', (f) => ['-ss', '20', '-t', '8', '-i', TRUCK, '-f', 'lavfi', '-i', code(5760, 2880).replace('RATE', '30000/1001').replace('SECS', '8'),
    '-filter_complex', '[0:v][1]overlay=0:0:shortest=1,format=rgba', '-an', '-c:v', 'hap', '-format', 'hap_q', '-chunks', '16', f]),
};
function probe(f) {
  const o = execSync(`ffprobe -v error -select_streams v -show_entries stream=width,height,r_frame_rate,nb_frames -show_entries format=duration -of json "${f}"`, { encoding: 'utf8' });
  const j = JSON.parse(o); const s = j.streams[0]; const [a, b] = s.r_frame_rate.split('/').map(Number);
  return { w: s.width, h: s.height, fps: a / b, n: Number(s.nb_frames) || Math.round(Number(j.format.duration) * a / b), dur: Number(j.format.duration) };
}

// ── the cases ───────────────────────────────────────────────────────────────────────────────────────────────────────
const CASES = [
  { id: 'timeline-h264-30', film: 'h264-30', mode: 'timeline' },
  { id: 'timeline-h264-2997', film: 'h264-2997', mode: 'timeline' },
  { id: 'timeline-h264-25', film: 'h264-25', mode: 'timeline' },
  { id: 'timeline-h264-24', film: 'h264-24', mode: 'timeline' },
  { id: 'timeline-hapq-30', film: 'hapq-30', mode: 'timeline' },
  { id: 'region-h264-30', film: 'h264-30-6s', mode: 'region', region: [1, 3] },
  { id: 'region-hapq-30', film: 'hapq-30', mode: 'region', region: [1, 3] },
  { id: 'surface-h264-30', film: 'h264-30', mode: 'surface' },
  { id: 'surface-hapq-30', film: 'hapq-30', mode: 'surface' },
  { id: 'timeline-truck-hevc', film: 'truck-hevc', mode: 'timeline', secs: 30 },
  { id: 'timeline-truck-hapq', film: 'truck-hapq', mode: 'timeline', secs: 30 },
  { id: 'off-timeline-h264-30', film: 'h264-30', mode: 'timeline', off: true },
  { id: 'off-timeline-hapq-30', film: 'hapq-30', mode: 'timeline', off: true },
  { id: 'off-surface-h264-30', film: 'h264-30', mode: 'surface', off: true },
  { id: 'surface-h264-60', film: 'h264-60', mode: 'surface' },
  { id: 'off-region-h264-30', film: 'h264-30-6s', mode: 'region', region: [1, 3], off: true },
];

function project(dir, c, film, info) {
  const aspect = info.w / info.h;
  const sh = 1 / aspect;   // the canvas is square: a normalized height of width/aspect is the film's shape
  const sy = 0.1;
  const fixtures = [{ id: 'fC', name: 'code', surfaceId: 's1', x: 0, y: sy + sh * STRIP / 2 - 0.004, width: 1, height: 0.008, rotation: 0, ledCount: LEDS, universe: 0, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3 }];
  const D = info.n / info.fps;
  const content = c.mode === 'surface' ? { type: 'VIDEO', url: film, loop: true } : { type: 'LAYER', layerId: 'L1' };
  const tl = c.mode === 'surface'
    ? { layers: [], clips: [], duration: 30, fps: 30, inPoint: null, outPoint: null, loop: true }
    : { layers: [{ enabled: true, id: 'L1', name: 'Video' }], clips: [{ id: 'c1', layerId: 'L1', name: path.basename(film), path: film, start: 0, duration: D, inPoint: 0, sourceDuration: D }],
      duration: D, fps: 30, inPoint: c.region ? c.region[0] : null, outPoint: c.region ? c.region[1] : null, loop: true };
  const p = {
    version: '1.2', timestamp: new Date().toISOString(),
    surfaces: [{ id: 's1', name: 'Film', x: 0, y: sy, width: 1, height: sh, rotation: 0, zIndex: 0, content }],
    fixtures, controllers: [{ id: 'c_local', name: 'Art-Net (this PC)', protocol: 'artnet', ip: '127.0.0.1', broadcast: false }],
    fixtureProfiles: [], globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    scene3D: { models: [], lightIntensity: 1, environment: true, exposure: 1, gridVisible: false, reflectiveFloor: false, trackingViz: false },
    timeline: { markers: [], holdAtEnd: false, trackingTakes: [], automation: [], audio: { tracks: [], clips: [] }, boundedDuration: true, lightingTakes: [], lightingSequences: [], colorLanes: [], ...tl },
    stateMachine: { enabled: true, initialStateId: 'st', states: [{ id: 'st', name: 'Play', x: 100, y: 100, entry: [{ kind: 'play' }] }], transitions: [], regions: [] },
    assets: [], projectorOutputs: [],
  };
  const f = path.join(dir, 'loop.artlux'); fs.writeFileSync(f, JSON.stringify(p, null, 2)); return f;
}

function decode(data) {
  const v = (k) => data[(k * (LEDS / BLOCKS) + LEDS / BLOCKS / 2) * 3] ?? 0;   // the R of the LED at block k's middle
  if (!(v(0) > 160 && v(BLOCKS - 1) < 96)) return null;
  let n = 0; for (let k = 1; k <= BITS; k++) n = n * 2 + (v(k) > 128 ? 1 : 0);
  return n;
}

async function run(c) {
  const film = FILMS[c.film]?.(); if (!film) return { id: c.id, skipped: 'no film (needs --truck)' };
  const info = probe(film);
  const dir = path.join(OUT, c.id); fs.mkdirSync(dir, { recursive: true });
  const PROFILE = path.join(dir, 'profile'); fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ ...(c.off ? { nativeEngineOff: true } : {}), appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet', fps: WIRE_HZ, ...(c.offFps ? { engineFps: c.offFps } : {}) } }));
  const proj = project(dir, c, film, info);
  const T0 = Date.now(); const now = () => Date.now() - T0;
  const pk = [];   // { t, i } — i null when unreadable
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  sock.on('message', (m) => { if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return; pk.push({ t: now(), i: decode(m.subarray(18)) }); });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  // THIS PROCESS'S OWN PAUSES: a 5 ms timer that fires late means packets queued unread and then land at once — a hold
  // that overlaps one is the receiver's, not ArtLux's, and is reported apart.
  const lags = []; let lastBeat = Date.now();
  const beat = setInterval(() => { const n = Date.now(); if (n - lastBeat > 40) lags.push([lastBeat - T0, n - T0]); lastBeat = n; }, 5);
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  const log = [];
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, '--headless', `--project=${proj}`, c.off ? '--no-native-engine' : '--native-engine'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const take = (d) => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) log.push(`${now()} ${l}`); };
  child.stdout.on('data', take); child.stderr.on('data', take);
  let from = null;
  try {
    for (let i = 0; i < 120 && pk.filter((p) => p.i != null).length < 60; i++) await sleep(500);
    await sleep(3000);
    from = now();
    await sleep((c.secs ?? SECONDS) * 1000);
  } finally {
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500); sock.close(); clearInterval(beat);
  }
  fs.writeFileSync(path.join(dir, 'app.log'), log.join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'wire.csv'), 't_ms,frame\n' + pk.map((p) => `${p.t},${p.i ?? ''}`).join('\n') + '\n');
  // The loop's frames: [first, last] — the region's (frames at or after its in-point, before its out-point), else all.
  const first = c.region ? Math.round(c.region[0] * info.fps) : 0;
  const last = c.region ? Math.ceil(c.region[1] * info.fps) - 1 : info.n - 1;
  const win = pk.filter((p) => from != null && p.t >= from);
  const pps = win.length / ((c.secs ?? SECONDS));
  const black = win.filter((p) => p.i == null);
  const runs = []; for (const p of win) { if (p.i == null) continue; const r = runs[runs.length - 1]; if (r && r.i === p.i) r.end = p.t; else runs.push({ i: p.i, start: p.t, end: p.t }); }
  const period = 1000 / info.fps; const tick = 1000 / 60; const holdMax = period + tick + 10;
  const res = { id: c.id, film: path.basename(film), fps: +info.fps.toFixed(3), frames: info.n, loop: [first, last], pps: +pps.toFixed(0), wraps: 0, skips: [], backsteps: [], stalls: [], receiverStalls: [], black: black.length, wrapHolds: [] };
  for (let k = 1; k < runs.length; k++) {
    const a = runs[k - 1], b = runs[k];
    const held = b.start - a.start;   // how long a was the picture (from its first packet to the next picture's)
    if (k > 1 && held > holdMax) {
      const mine = lags.some(([x, y]) => x < b.start && y > a.start);
      (mine ? res.receiverStalls : res.stalls).push({ frame: a.i, ms: held, at: a.start });
    }
    if (b.i === a.i + 1 && a.i < last) continue;
    if (a.i >= last - 0 && b.i === first) { res.wraps++; res.wrapHolds.push(held); continue; }
    if (b.i === first && a.i < last) { res.skips.push({ from: a.i, to: b.i, at: a.start, note: `wrapped ${last - a.i} frame(s) early` }); res.wraps++; continue; }
    if (b.i > a.i) res.skips.push({ from: a.i, to: b.i, at: a.start, note: a.i >= last - 1 || b.i <= first + 1 ? 'at the wrap' : '' });
    else res.backsteps.push({ from: a.i, to: b.i, at: a.start });
  }
  res.restarts = log.filter((l) => /restarting in|render thread stalled|frame failed/.test(l)).length;
  return res;
}

(async () => {
  console.log(`video loop — ${EXE}\n  media ${MEDIA}${TRUCK ? `, truck ${TRUCK}` : ''}, logs ${OUT}\n`);
  let fails = 0; const rows = [];
  const note = (ok, what, detail = '') => { if (!ok) fails++; const l = `${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` — ${detail}` : ''}`; rows.push(l); console.log(l); };
  const results = [];
  for (const c of CASES) {
    if (ONLY && !ONLY.includes(c.id)) continue;
    const r = await run(c); results.push(r);
    if (r.skipped) { console.log(`skip ${c.id}: ${r.skipped}`); continue; }
    const tag = `${r.id} (${r.film}, ${r.fps} fps, loop ${r.loop[0]}–${r.loop[1]}, ${r.pps} pkt/s)`;
    note(r.wraps >= 2, `${tag}: it loops`, `${r.wraps} wrap(s)`);
    note(r.skips.length === 0, `${r.id}: no frame skipped`, r.skips.slice(0, 4).map((s) => `${s.from}→${s.to}${s.note ? ` (${s.note})` : ''}`).join(', ') || 'none');
    note(r.backsteps.length === 0, `${r.id}: no frame out of order`, r.backsteps.slice(0, 4).map((s) => `${s.from}→${s.to}`).join(', ') || 'none');
    note(r.stalls.length === 0, `${r.id}: no frame held past ${(1000 / r.fps + 1000 / 60 + 10).toFixed(0)} ms`, r.stalls.slice(0, 4).map((s) => `frame ${s.frame} ${s.ms} ms`).join(', ') || `longest at a wrap ${Math.max(0, ...r.wrapHolds)} ms`);
    if (r.receiverStalls.length) console.log(`     ${r.id}: ${r.receiverStalls.length} hold(s) overlapped THIS test's own pause (not counted): ${r.receiverStalls.map((x) => `frame ${x.frame} ${x.ms} ms`).join(', ')}`);
    note(r.black === 0, `${r.id}: never black or unreadable`, r.black ? `${r.black} packet(s)` : 'none');
    note(r.restarts === 0, `${r.id}: no engine stall or failure`, r.restarts ? `${r.restarts} line(s)` : 'none');
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  fs.writeFileSync(path.join(OUT, 'summary.txt'), rows.join('\n') + `\n${fails ? `${fails} FAILED` : 'ALL OK'}\n`);
  console.log(fails ? `\nvideo loop: ${fails} FAILED` : '\nvideo loop OK');
  process.exit(fails ? 1 : 0);
})();
