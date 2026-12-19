#!/usr/bin/env node
// VIDEO STATES — a show made ONLY of video, cycled unattended by the state machine, measured on the wire and logged
// in full. Written 2026-12-17 (v0.39.0-rc.3) at the owner's request: "a test using only videos with multiple states
// and scenes", "log everything".
//
//   node scripts/test-video-states.cjs --packaged <ArtLux.exe> --media <dir> [--fhd <film.mp4>] [--phone <full-range.mp4>]
//        [--seconds 300] [--no-native-engine] [--out <dir>]
//
// <dir> holds the engine-test clips: hap-1080.mov, hapq-1080.mov, hapq-motion.mov, hapa.mov (HAP / HAP Q / HAP Alpha),
// groupe5_pods.mp4 + group1_drone.mp4 (H.264 5360x1080), anticipation_05.mp4 (H.264 1080p, 4 s), capture003.mp4
// (HEVC 5.7K full range). --fhd: an H.264 1080p limited-range film (scene 2/4); --phone: a full-range phone clip (scene 5).
//
// THE SHOW. Four surfaces (Main / Side / Floor / Strip), one LED line on each, universes 0-3. Six states, one scene each:
//   1 HAP        HAP Q motion · HAP Alpha · HAP 1080 · HAP Q 1080                    → after 20 s, fade 1 s
//   2 MP4        H.264 5360x1080 x2 · 1080p film · a 4 s 1080p loop                  → after 20 s, fade 2 s
//   3 Timeline   a cut list HAP → MP4 → HAP Q → MP4 on Main, HAP Alpha on Side        → when its timeline ends, fade 1 s
//   4 Mixed      HAP and MP4 side by side, swapped surfaces from 1 and 2             → after 20 s, fade 2 s
//   5 Full range HEVC 5.7K full range · phone clip (the app keeps these — engine→app) → after 20 s, fade 1 s
//   6 One clip   HAP Q motion on all four surfaces (one file, four users)             → after 15 s, fade 1 s → back to 1
//
// WHAT IS LOGGED (everything lands in <out>/, timestamps in ms since launch):
//   events.jsonl   every event: state/scene entered, isVideoPlaying, page console (all levels), page errors, app
//                  stdout/stderr lines, wire-owner changes (engine / app per universe), black runs, gaps
//   wire-1s.csv    per second per universe: packets, payload changes, all-zero packets, max gap, sender
//   metrics/*.txt  the app's metrics endpoint scraped every 10 s
//   app.log        the app's stdout/stderr;  machine-logs/  the run's machine logs (profile + project)
//   summary.md     per state visit: duration, wire owner, liveness and gaps per universe; the verdicts
//
// WHAT IS ASSERTED: every state visited in order and the cycle completed at least once; every universe on the wire
// with no gap over 250 ms; every universe MOVING in every state visit (videos only — a frozen surface fails); no
// all-black run over 300 ms on any universe after start-up (a fade crosses, it does not dip); no page errors.
// Own scratch profile (--user-data-dir), own pid tree only, ARTLUX_NVWARP_PRETEND set (no projector here anyway).
const { spawn, execFile, execSync } = require('node:child_process');
const dgram = require('node:dgram'); const fs = require('node:fs'); const http = require('node:http');
const os = require('node:os'); const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged'));
const MEDIA = arg('--media') && path.resolve(arg('--media'));
if (!EXE || !MEDIA) { console.error('usage: node scripts/test-video-states.cjs --packaged <ArtLux.exe> --media <dir> [--fhd f.mp4] [--phone f.mp4] [--seconds 300]'); process.exit(2); }
const SECONDS = Number(arg('--seconds', '300'));
const ENGINE_OFF = process.argv.includes('--no-native-engine');
// --fade0: every transition cuts (no fade). --prefit: each scene stores its surfaces already at their film's shape
// (ffprobe), as a scene captured in the app would — so a fade moves no geometry. Both isolate what a fade does.
const FADE0 = process.argv.includes('--fade0'); const PREFIT = process.argv.includes('--prefit');
// --lock: every surface LOCKED to 16:9 (Transform ▸ Aspect) — never auto-fitted, so stored and live rects are the same.
const LOCK = process.argv.includes('--lock');
const PORT = 6496, CDP = 9336, METRICS = 9474;
const OUT = path.resolve(arg('--out', path.join(os.tmpdir(), 'artlux-video-states', new Date().toISOString().replace(/[:.]/g, '-'))));
const PROFILE = path.join(OUT, 'profile'); const PROJDIR = path.join(OUT, 'project');
fs.mkdirSync(PROFILE, { recursive: true }); fs.mkdirSync(PROJDIR, { recursive: true }); fs.mkdirSync(path.join(OUT, 'metrics'), { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));

// ── media ───────────────────────────────────────────────────────────────────────────────────────────────────────
const M = (f) => { const p = path.join(MEDIA, f); if (!fs.existsSync(p)) { console.error(`missing ${p}`); process.exit(2); } return p; };
const HAP = M('hap-1080.mov'), HAPQ = M('hapq-1080.mov'), HAPQM = M('hapq-motion.mov'), HAPA = M('hapa.mov');
const PODS = M('groupe5_pods.mp4'), DRONE = M('group1_drone.mp4'), ANTI = M('anticipation_05.mp4'), HEVC = M('capture003.mp4');
const FHD = arg('--fhd') ? path.resolve(arg('--fhd')) : ANTI;
const PHONE = arg('--phone') ? path.resolve(arg('--phone')) : HEVC;

// ── the project ─────────────────────────────────────────────────────────────────────────────────────────────────
const RECTS = { srf_main: [0.02, 0.02, 0.62, 0.35], srf_side: [0.67, 0.02, 0.31, 0.35], srf_floor: [0.02, 0.42, 0.62, 0.30], srf_strip: [0.67, 0.42, 0.31, 0.30] };
const NAMES = { srf_main: 'Main', srf_side: 'Side', floor: 'Floor', srf_floor: 'Floor', srf_strip: 'Strip' };
const SIDS = Object.keys(RECTS);
const aspectOf = (() => { const memo = new Map(); return (f) => { if (!memo.has(f)) { try { const [w, h] = execSync(`ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "${f}"`, { encoding: 'utf8' }).trim().split(',').map(Number); memo.set(f, w / h); } catch { memo.set(f, null); } } return memo.get(f); }; })();
const surf = (id, content, z) => { const [x, y, w, h] = RECTS[id]; const a = PREFIT && content.type === 'VIDEO' ? aspectOf(content.url) : null; return { id, name: NAMES[id], x, y, width: w, height: LOCK ? w / (16 / 9) : a ? w / a : h, ...(LOCK ? { aspect: '16:9' } : {}), rotation: 0, zIndex: z, content: { opacity: 1, ...content } }; };
const video = (url) => ({ type: 'VIDEO', url, loop: true });
// The LED line sits near the TOP of its surface: a surface auto-fits to its film's aspect keeping width and top-left,
// so a 5360x1080 film makes Main only 0.125 tall — a line at mid-height then samples outside the picture and reads as
// a 20 s black run (the first run of this test, 2026-12-17). 0.03 below the top is inside every fit used here.
const fixtures = SIDS.map((sid, u) => { const [x, y, w, h] = RECTS[sid]; return { id: `fx_${sid}`, name: `LED ${NAMES[sid]}`, x: x + 0.01, y: y + 0.03, width: w - 0.02, height: 0.02, rotation: 0, universe: u, startAddress: 1, ledCount: 170, reverse: false, colorData: [], source: 'MEDIA', surfaceId: sid, controllerId: 'c_local', shape: 'LINE', colorOrder: 'RGB', rgbwMode: 'NONE', channelsPerPixel: 3, patchLocked: true }; });
const tl = (o = {}) => ({ layers: [], clips: [], duration: 30, fps: 60, markers: [], inPoint: null, outPoint: null, loop: true, holdAtEnd: false, trackingTakes: [], automation: [], audio: { tracks: [], clips: [] }, boundedDuration: true, lightingTakes: [], lightingSequences: [], colorLanes: [], ...o });
const scene = (id, name, contents, timeline, fadeSec = 1) => ({ id, name, fadeSec, surfaces: SIDS.map((sid, z) => surf(sid, contents[z], z)), timeline: timeline ?? tl(), globalBrightness: 1, fixtures });
const clip = (id, layerId, name, p, start, duration) => ({ id, layerId, name, path: p, start, duration, inPoint: 0, sourceDuration: duration, fadeIn: 0.3, fadeOut: 0.3 });
const SCENES = [
  scene('sc_hap', '1 · HAP', [video(HAPQM), video(HAPA), video(HAP), video(HAPQ)]),
  scene('sc_mp4', '2 · MP4 H.264', [video(PODS), video(FHD), video(DRONE), video(ANTI)]),
  scene('sc_cuts', '3 · Timeline cuts', [{ type: 'LAYER', layerId: 'lay_v', layerIds: ['lay_v'] }, { type: 'LAYER', layerId: 'lay_s', layerIds: ['lay_s'] }, video(HAP), video(ANTI)],
    tl({ duration: 16, loop: false, layers: [{ id: 'lay_v', name: 'Video', kind: 'video', enabled: true, opacity: 1, blendMode: 'normal' }, { id: 'lay_s', name: 'Side', kind: 'video', enabled: true, opacity: 1, blendMode: 'normal' }],
      clips: [clip('c1', 'lay_v', 'HAP', HAP, 0, 4), clip('c2', 'lay_v', 'MP4 pods', PODS, 4, 4), clip('c3', 'lay_v', 'HAP Q motion', HAPQM, 8, 4), clip('c4', 'lay_v', 'MP4 drone', DRONE, 12, 4), clip('c5', 'lay_s', 'HAP Alpha', HAPA, 0, 16)] })),
  scene('sc_mix', '4 · HAP + MP4', [video(DRONE), video(HAPQM), video(PODS), video(HAPA)]),
  scene('sc_full', '5 · Full range (app)', [video(HEVC), video(PHONE), video(HEVC), video(PHONE)]),
  scene('sc_one', '6 · One clip x4', [video(HAPQM), video(HAPQM), video(HAPQM), video(HAPQM)]),
];
const DELAYS = [20, 20, null, 20, 20, 15]; const FADES = FADE0 ? [0, 0, 0, 0, 0, 0] : [1, 2, 1, 2, 1, 1];
const states = SCENES.map((s, i) => ({ id: `st_${s.id}`, name: s.name, sceneId: s.id, x: 60 + i * 220, y: 160, entry: [{ kind: 'play' }] }));
const transitions = SCENES.map((s, i) => ({ id: `tr_${i + 1}`, from: states[i].id, to: states[(i + 1) % SCENES.length].id,
  trigger: DELAYS[i] == null ? { kind: 'onTimelineEnd' } : { kind: 'afterDelay', seconds: DELAYS[i] }, fadeSec: FADES[i], waitForContent: true }));
const project = path.join(PROJDIR, 'video-states.artlux');
fs.writeFileSync(project, JSON.stringify({
  version: '1.2', timestamp: new Date().toISOString(),
  surfaces: SCENES[0].surfaces, fixtures, controllers: [{ id: 'c_local', name: 'Art-Net (this PC)', protocol: 'artnet', ip: '127.0.0.1', broadcast: false }],
  fixtureProfiles: [], globalBrightness: 1, groups: [], scenes: SCENES, cueBanks: [],
  scene3D: { models: [], lightIntensity: 1, environment: true, exposure: 1, gridVisible: true, reflectiveFloor: false, trackingViz: false },
  timeline: tl(), stateMachine: { enabled: true, states, transitions, initialStateId: states[0].id, regions: [] },
  assets: [], projectorOutputs: [],
}, null, 2));
fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ ...(ENGINE_OFF ? { nativeEngineOff: true } : {}), appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet' } }));

// ── logging ─────────────────────────────────────────────────────────────────────────────────────────────────────
const T0 = Date.now(); const now = () => Date.now() - T0;
const events = fs.createWriteStream(path.join(OUT, 'events.jsonl'));
const ev = (kind, data) => events.write(JSON.stringify({ t: now(), kind, ...data }) + '\n');
const csv = fs.createWriteStream(path.join(OUT, 'wire-1s.csv')); csv.write('t_ms,state,universe,packets,changes,zero_packets,max_gap_ms,sender\n');
const applog = fs.createWriteStream(path.join(OUT, 'app.log'));

// ── the wire: every packet, per universe ────────────────────────────────────────────────────────────────────────
const portOwner = new Map();
function pollOwners() {
  execFile('powershell', ['-NoProfile', '-Command', 'Get-NetUDPEndpoint -ErrorAction SilentlyContinue | ForEach-Object { $p = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue; if ($p) { "$($_.LocalPort) $($p.ProcessName) $($p.Id)" } }'], { windowsHide: true }, (err, out) => {
    if (!err) for (const l of out.split(/\r?\n/)) { const m = /^(\d+) (.+) (\d+)$/.exec(l.trim()); if (m) portOwner.set(Number(m[1]), m[2]); }
  });
}
const who = (port) => { const n = portOwner.get(port); return !n ? 'pending' : /artlux-engine/i.test(n) ? 'engine' : /electron|artlux/i.test(n) ? 'app' : n; };
const U = new Map();     // universe → running stats
let curState = null;
const visits = [];       // { state, scene, from, to, u: { [u]: { pk, ch, zero, maxGap, owners: {} } } }
const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
sock.on('message', (m, rinfo) => {
  if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000) return;
  const u = m.readUInt16LE(14); const data = m.subarray(18); const t = now();
  const hex = data.toString('hex'); const zero = !data.some((b) => b !== 0); const sender = who(rinfo.port);
  let s = U.get(u); if (!s) { s = { last: null, lastT: t, sec: { pk: 0, ch: 0, zero: 0, gap: 0, senders: {} }, zeroSince: null, sender: null }; U.set(u, s); }
  const gap = t - s.lastT; s.lastT = t; const changed = hex !== s.last;
  s.sec.pk++; if (changed) s.sec.ch++; if (zero) s.sec.zero++; s.sec.gap = Math.max(s.sec.gap, gap); s.sec.senders[sender] = (s.sec.senders[sender] || 0) + 1;
  s.last = hex;
  if (zero && s.zeroSince == null) s.zeroSince = t;
  if (!zero && s.zeroSince != null) { const d = t - s.zeroSince; if (d > 50) ev('black', { universe: u, ms: d, state: curState }); s.zeroSince = null; }
  if (gap > 250 && t > 15000) ev('gap', { universe: u, ms: gap, state: curState });
  if (sender !== 'pending' && sender !== s.sender) { ev('owner', { universe: u, from: s.sender, to: sender, state: curState }); s.sender = sender; }
  const v = visits[visits.length - 1];
  if (v) { const vu = (v.u[u] ??= { pk: 0, ch: 0, zero: 0, maxGap: 0, owners: {}, black: 0 }); vu.pk++; if (changed) vu.ch++; if (zero) vu.zero++; vu.maxGap = Math.max(vu.maxGap, gap); vu.owners[sender] = (vu.owners[sender] || 0) + 1; }
});
setInterval(() => {
  for (const [u, s] of U) { csv.write(`${now()},${curState ?? ''},${u},${s.sec.pk},${s.sec.ch},${s.sec.zero},${s.sec.gap},${Object.entries(s.sec.senders).map(([k, n]) => `${k}:${n}`).join(' ')}\n`); s.sec = { pk: 0, ch: 0, zero: 0, gap: 0, senders: {} }; }
}, 1000);

(async () => {
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  pollOwners(); const ownerTimer = setInterval(pollOwners, 2000);
  const env = { ...process.env, ARTLUX_CDP_PORT: String(CDP), ARTLUX_METRICS_PORT: String(METRICS), ARTLUX_AUTOSAVE_DIR: path.join(OUT, 'autosave'), ARTLUX_NVWARP_PRETEND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, `--project=${project}`, ...(ENGINE_OFF ? ['--no-native-engine'] : [])], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const line = (src) => (d) => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) { applog.write(`${now()} ${src} ${l}\n`); ev('app', { src, line: l.slice(0, 2000) }); } };
  child.stdout.on('data', line('out')); child.stderr.on('data', line('err'));
  ev('launch', { exe: EXE, project, engine: !ENGINE_OFF, pid: child.pid });
  const metricsTimer = setInterval(async () => { try { fs.writeFileSync(path.join(OUT, 'metrics', `${String(now()).padStart(7, '0')}.txt`), await get(`http://127.0.0.1:${METRICS}/metrics`)); } catch { /* not up */ } }, 10000);
  let browser = null; const pageErrors = [];
  try {
    for (let i = 0; i < 90; i++) { try { await get(`http://127.0.0.1:${CDP}/json/version`); break; } catch { await sleep(1000); } }
    browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${CDP}`, defaultViewport: null });
    let page = null; for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())); if (!page) await sleep(1000); }
    page.on('console', (m) => ev('console', { level: m.type(), text: m.text().slice(0, 2000) }));
    page.on('pageerror', (e) => { pageErrors.push(e.message); ev('pageerror', { message: e.message, stack: (e.stack || '').slice(0, 2000) }); });
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!window.__showHost?.ready?.()).catch(() => false)) break; await sleep(1000); }
    ev('ready', { engine: await page.evaluate(() => window.artlux.nativeEngineEnabled?.()).catch(() => null), dlss: await page.evaluate(() => window.artlux.nativeEngineDlss?.()).catch(() => null) });
    // The scene the machine is in, read from the Show Host's session replica every 200 ms.
    const sceneName = Object.fromEntries(SCENES.map((s) => [s.id, s.name]));
    let lastPlaying = null; const end = T0 + SECONDS * 1000;
    while (Date.now() < end) {
      const st = await page.evaluate(() => ({ scene: window.__showHost.get('session', 'activeSceneId'), playing: window.__showHost.get('session', 'isVideoPlaying') })).catch(() => null);
      if (st && st.scene !== curState) {
        const t = now(); if (visits.length) visits[visits.length - 1].to = t;
        ev('state', { from: curState, to: st.scene, name: sceneName[st.scene] }); console.log(`${(t / 1000).toFixed(1).padStart(6)} s  → ${sceneName[st.scene] ?? st.scene}`);
        curState = st.scene; visits.push({ scene: st.scene, name: sceneName[st.scene], from: t, to: null, u: {} });
      }
      if (st && st.playing !== lastPlaying) { ev('playing', { playing: st.playing }); lastPlaying = st.playing; }
      await sleep(200);
    }
    if (visits.length) visits[visits.length - 1].to = now();
  } catch (e) { ev('harness-error', { message: e.stack }); console.log('HARNESS ERROR', e.message); }
  finally {
    clearInterval(ownerTimer); clearInterval(metricsTimer);
    try { await browser?.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(2000); sock.close();
  }
  // machine logs: the profile's and the project's
  for (const d of [path.join(PROFILE, 'logs'), path.join(PROJDIR, 'logs')]) if (fs.existsSync(d)) fs.cpSync(d, path.join(OUT, 'machine-logs', path.basename(path.dirname(d))), { recursive: true });

  // ── verdicts ──────────────────────────────────────────────────────────────────────────────────────────────────
  let fails = 0; const out = [];
  const note = (ok, what, detail = '') => { if (!ok) fails++; const l = `${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` — ${detail}` : ''}`; out.push(l); console.log(l); };
  const order = SCENES.map((s) => s.id); const seen = visits.map((v) => v.scene);
  let inOrder = true; for (let i = 1; i < seen.length; i++) if (order.indexOf(seen[i]) !== (order.indexOf(seen[i - 1]) + 1) % order.length) inOrder = false;
  note(inOrder, 'the states follow the machine in order', seen.map((s) => order.indexOf(s) + 1).join(' → '));
  note(new Set(seen).size === order.length, 'every state was visited (a full cycle)', `${new Set(seen).size} of ${order.length}`);
  const table = ['| # | state | from s | for s | universe: pkts/s · moving changes/s · max gap ms · owner |', '|---|---|---|---|---|'];
  visits.forEach((v, i) => {
    const dur = (v.to - v.from) / 1000; const full = i > 0 && i < visits.length - 1;   // the first and last visits are partial
    const cells = [0, 1, 2, 3].map((u) => { const x = v.u[u]; if (!x) return `u${u} NONE`; const own = Object.entries(x.owners).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${Math.round(100 * n / x.pk)}%`).join('/'); return `u${u} ${(x.pk / dur).toFixed(0)} · ${(x.ch / dur).toFixed(1)} · ${x.maxGap} · ${own}`; });
    table.push(`| ${i + 1} | ${v.name} | ${(v.from / 1000).toFixed(1)} | ${dur.toFixed(1)} | ${cells.join('<br>')} |`);
    if (!full || dur < 3) return;
    for (const u of [0, 1, 2, 3]) {
      const x = v.u[u];
      note(!!x && x.ch / dur > 0.5, `visit ${i + 1} ${v.name}: universe ${u} MOVES`, x ? `${(x.ch / dur).toFixed(1)} changes/s` : 'no packets');
      note(!!x && x.maxGap <= 250, `visit ${i + 1} ${v.name}: universe ${u} never silent over 250 ms`, x ? `max gap ${x.maxGap} ms` : 'no packets');
    }
  });
  const ev2 = fs.readFileSync(path.join(OUT, 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const blacks = ev2.filter((e) => e.kind === 'black' && e.t > 15000 && e.ms > 300);
  note(blacks.length === 0, 'no universe went black for over 300 ms after start-up', blacks.slice(0, 5).map((b) => `u${b.universe} ${b.ms} ms in ${b.state}`).join(', '));
  note(pageErrors.length === 0, 'no page errors', [...new Set(pageErrors)].slice(0, 3).join(' | '));
  const owners = ev2.filter((e) => e.kind === 'owner').length; const states = ev2.filter((e) => e.kind === 'state').length;
  const warn = ev2.filter((e) => e.kind === 'console' && /warn|error/.test(e.level)).length;
  fs.writeFileSync(path.join(OUT, 'summary.md'), [`# Video states — ${new Date(T0).toISOString()}`, '', `- build: ${EXE}`, `- engine: ${ENGINE_OFF ? 'OFF (--no-native-engine)' : 'on'}, run ${SECONDS} s, ${states} state changes, ${owners} wire-owner changes, ${warn} console warnings/errors, ${pageErrors.length} page errors`, '', ...table, '', '## Verdicts', '', ...out.map((l) => `- ${l}`), '', fails ? `**${fails} FAILED**` : '**ALL OK**', ''].join('\n'));
  console.log(`\nlogs: ${OUT}`);
  console.log(fails ? `video states: ${fails} FAILED` : 'video states OK');
  process.exit(fails ? 1 : 0);
})();
