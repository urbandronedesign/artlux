#!/usr/bin/env node
// A CHANNEL LANE DOES NOT RE-SEND THE DOCUMENT — in the REAL app with the native engine (Windows).
//
//   node scripts/test-engine-channel-lane.cjs [--packaged <ArtLux.exe or node_modules/electron/dist/electron.exe>]
//
// A lane on a light's channel (`fixtures.<id>.dmx.<key>`) used to change the fixtures array every frame, so the whole
// document went to the engine 60 times a second. The tick carries the values now (`ldmx`). A show whose state A runs
// such lanes and whose state B (20 s later) has none, run twice — the app alone, then with the engine:
//   a. the engine's bytes are the app's: every tick byte for byte (the engine's own check, `light bytes`), and on the
//      wire a stepped channel holds the app's two values and a ramp stays inside the app's range;
//   b. the document's revision stands still while the lanes run (on the old code it counts up ~60 a second);
//   c. when the lanes stop, the wire is the app's again, byte for byte;
//   d. the app's own LED sampling stands down and stays down.
// Art-Net to loopback, headless, SCRATCH profile, its own process tree only.
'use strict';
const { spawn, execSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const testApp = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const pk = process.argv.indexOf('--packaged');
const EXE = pk > 0 ? path.resolve(process.argv[pk + 1]) : path.join(testApp.ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const PORT = 6491;
const WORK = path.join(os.tmpdir(), 'artlux-engine-channel-lane');
const PROFILE = path.join(WORK, 'profile');
const DUMP = path.join(WORK, 'doc.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(WORK, { recursive: true });
const { PNG } = require(path.join(testApp.ROOT, 'node_modules', 'pngjs'));

// ── the project: one pixel strip on a still, three lights ──────────────────────────────────────────────
const png = new PNG({ width: 32, height: 18 });
for (let i = 0; i < 32 * 18; i++) png.data.set([(i * 37) % 256, (i * 11) % 256, (i * 5) % 256, 255], i * 4);
const still = path.join(WORK, 'still.png'); fs.writeFileSync(still, PNG.sync.write(png));
const surfaces = [{ id: 'sS', name: 'Still', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: still, opacity: 1 } }];
const head = (id, startAddress, profileId, profileMode, dmx) => ({ id, name: id, x: 0.5, y: 0.8, width: 0.02, height: 0.02, rotation: 0,
  ledCount: 1, universe: 2, startAddress, colorOrder: 'RGB', channelsPerPixel: 3, profileId, profileMode, ...(dmx ? { dmx } : {}) });
const fixtures = [
  { id: 'fP', name: 'Strip', surfaceId: 'sS', x: 0.1, y: 0.5, width: 0.8, height: 0.01, rotation: 0, ledCount: 100, universe: 0, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3 },
  head('L1', 1, 'generic/rgbw-fader', '8bit', { red: 0, green: 0, blue: 0.5 }),   // red: stepped lane; green: a ramp
  head('L2', 11, 'generic/rgbw-fader', '8bit', { blue: 0.25 }),                  // red lane on a channel never authored
  head('L3', 21, 'generic/dimmer-1ch', undefined, undefined),                    // no `dmx` at all: the app ignores its lane
];
const keys = (list) => list.map(([t, v, curve]) => ({ t, v, ...(curve ? { curve } : {}) }));
const lane = (id, target, k) => ({ id, targetPath: `fixtures.${target}`, keyframes: keys(k) });
const STEPS = Array.from({ length: 16 }, (_, i) => [i * 2, i % 2 ? 0.8 : 0.2, 'hold']);
const lanes = [
  lane('a', 'L1.dmx.red', STEPS),
  lane('b', 'L1.dmx.green', [[0, 0.3], [30, 0.9]]),
  lane('c', 'L2.dmx.red', STEPS),
  lane('d', 'L3.dmx.dimmer', STEPS),
];
const timeline = (automation) => ({ layers: [], clips: [], duration: 600, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false,
  holdAtEnd: false, trackingTakes: [], automation, audio: { tracks: [], clips: [] }, boundedDuration: true });
const scene = (id, automation) => ({ id, name: id, accent: '#38bdf8', fadeSec: 0, globalBrightness: 1, groups: [], surfaces, fixtures, timeline: timeline(automation) });
const LANES_FOR = 20;
const project = path.join(WORK, 'channel-lane.artlux');
fs.writeFileSync(project, JSON.stringify({
  version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces, fixtures, controllers: [], groups: [], cueBanks: [], globalBrightness: 1,
  timeline: timeline([]), scenes: [scene('scA', lanes), scene('scB', [])],
  stateMachine: { enabled: true, initialStateId: 'A', regions: [],
    states: ['A', 'B'].map((id, i) => ({ id, name: id, x: 100 + i * 200, y: 100, sceneId: `sc${id}`, entry: [{ kind: 'play' }] })),
    transitions: [{ id: 't', from: 'A', to: 'B', trigger: { kind: 'afterDelay', seconds: LANES_FOR } }] },
}, null, 2));

// ── the wire: universe 2 (the lights). Green of L1 is above 0 only while the lanes run ───────────────────
const packets = [];
const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
sock.on('message', (m) => {
  if (m.length < 18 || m.toString('latin1', 0, 8) !== 'Art-Net\u0000' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 2) return;
  packets.push({ at: Date.now(), data: Buffer.from(m.subarray(18, 18 + m.readUInt16BE(16))) });
});
const running = (p) => p.data[1] > 0;
async function waitUntil(pred, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred()) return true; await sleep(50); } return false; }
const docRev = () => { for (let i = 0; i < 100; i++) { try { return JSON.parse(fs.readFileSync(DUMP, 'utf8')).rev; } catch { /* being written */ } } return NaN; };

let child = null;
const stop = async () => { if (child) { try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ } child = null; } await sleep(2000); };

/** One run: what the wire carried while the lanes ran and after, the document's revisions, the log. */
async function run(native) {
  fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet' } }));
  fs.rmSync(DUMP, { force: true });
  packets.length = 0;
  const logf = path.join(WORK, `run-${native ? 'engine' : 'app'}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_ENGINE_DOC_DUMP: DUMP }; delete env.ELECTRON_RUN_AS_NODE;
  child = spawn(EXE, [...testApp.appArgs(EXE), `--user-data-dir=${PROFILE}`, '--headless', `--project=${project}`, native ? '--native-engine' : '--no-native-engine'], { env, stdio: ['ignore', log, log] });
  const r = { started: false, stopped: false, revs: null, during: [], after: [], lines: [] };
  r.started = await waitUntil(() => packets.some(running), 90000);
  if (r.started) {
    await sleep(3000);
    if (native) { const a = docRev(); await sleep(8000); r.revs = [a, docRev()]; r.mark = fs.readFileSync(logf, 'utf8').length; }
    r.stopped = await waitUntil(() => packets.length > 0 && !running(packets[packets.length - 1]), (LANES_FOR + 15) * 1000);
    r.during = packets.filter(running);
    await sleep(1000);
    const from = Date.now();
    await sleep(2000);
    r.after = packets.filter((p) => p.at >= from);
  }
  r.log = fs.readFileSync(logf, 'utf8');
  r.lines = r.log.split(/\r?\n/);
  await stop();
  return r;
}

(async () => {
  let fails = 0;
  const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  try {
    const A = await run(false);
    ok(A.started && A.stopped, `the app alone: the lanes run, then stop (${A.during.length} packets with them)`);
    const B = await run(true);
    ok(B.started && B.stopped, `with the engine: the same (${B.during.length} packets with them)`);
    ok(B.lines.some((l) => /\[engine\] owns the wire/.test(l)) && !B.lines.some((l) => /EMERGENCY|keeps the wire/.test(l)), 'the engine owned the wire throughout');

    // a. the bytes
    const sums = B.lines.map((l) => l.match(/light bytes: (\d+) tick\(s\) solved .*, (\d+) tick\(s\) differing/)).filter(Boolean);
    const [, ticks, differing] = sums[sums.length - 1] ?? [0, '0', '-1'];
    ok(Number(ticks) > 600 && differing === '0' && !B.lines.some((l) => /light bytes: differs/.test(l)), `a. engine and app bytes agree tick by tick (${ticks}+ solved, ${differing} differing)`);
    const values = (r, i) => [...new Set(r.during.map((p) => p.data[i]))].sort((x, y) => x - y);
    for (const [i, what] of [[0, 'L1 red (stepped)'], [2, 'L1 blue (no lane)'], [10, 'L2 red (stepped, never authored)'], [12, 'L2 blue (no lane)'], [20, 'L3 dimmer (no dmx: lane ignored)']]) {
      ok(String(values(A, i)) === String(values(B, i)), `a. ${what}: the app's values ${JSON.stringify(values(A, i))}, the engine's ${JSON.stringify(values(B, i))}`);
    }
    const ga = values(A, 1), gb = values(B, 1);
    ok(gb.length > 20 && gb[0] >= ga[0] - 3 && gb[gb.length - 1] <= ga[ga.length - 1] + 3, `a. L1 green (ramp): app ${ga[0]}..${ga[ga.length - 1]}, engine ${gb[0]}..${gb[gb.length - 1]} (${gb.length} values)`);

    // b. the document
    ok(B.revs && B.revs[1] - B.revs[0] <= 1, `b. the document stands still while the lanes run (revision ${B.revs?.[0]} → ${B.revs?.[1]} over 8 s)`);

    // c. after
    const hex = (r) => [...new Set(r.after.map((p) => p.data.toString('hex')))];
    const [ha, hb] = [hex(A), hex(B)];
    ok(ha.length === 1 && hb.length === 1 && ha[0] === hb[0], `c. with the lanes gone the wire is the app's again, byte for byte (L1 ${JSON.stringify([...Buffer.from(hb[0] ?? '', 'hex').subarray(0, 4)])})`);

    // d. the app's own sampling
    const idle = B.lines.findIndex((l) => /own LED sampling stands down/.test(l));
    const during = B.log.slice(0, B.mark ?? 0);
    ok(idle >= 0 && during.lastIndexOf('own LED sampling stands down') > during.lastIndexOf('own LED sampling runs again'), 'd. the app\'s own LED sampling stands down while the lanes run');
  } finally {
    await stop();
    sock.close();
  }
  console.log(fails ? `\nchannel lane: ${fails} FAILED` : '\nchannel lane OK');
  process.exit(fails ? 1 : 0);
})();
