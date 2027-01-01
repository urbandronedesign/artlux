#!/usr/bin/env node
// THE ENGINE AFTER A FAULT, when it does NOT own the wire — a projector-only show, or a 3D view alone. Main restarts an
// engine that EXITS, and one that stops putting LED frames out; with no wire there are no such frames to miss, so these
// faults have to be answered by the engine itself:
//   1. the GPU device is LOST (ARTLUX_ENGINE_DRED_TEST removes the engine's own device: no driver reset, the screen is
//      untouched) → the fault report is written, then the process exits 70, and main starts a new one;
//   2. ONE output's presenter thread dies (ARTLUX_OUTPUT_CRASH_TEST) → that window is opened again and goes on drawing,
//      the other output never stops; an output that dies again and again is closed and handed back to the app.
//
//   node scripts/test-engine-recover.cjs [engine.exe]      (opens two small windows for a few seconds; the parts run together)
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ENGINE = process.argv[2] || path.resolve(__dirname, '..', 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} — npm run build:engine`); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

const surface = { id: 's', name: 'Wave', x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'EFFECT', effectId: 3, paletteId: 2, speed: 0.6, intensity: 0.4 } };
const projector = (id, x) => ({ id, name: id, title: `recover test ${id}`, surfaceId: 's', window: { x, y: 60, width: 220, height: 160 }, output: {} });

/** One engine with `outs` windowed outputs and no wire, ticked at 60 Hz as main ticks it. */
function start(env, outs) {
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_ENGINE_STATS: '1', ...env } });
  const r = { err: '', lines: [], exit: null, at: Date.now(), exitAt: null };
  let buf = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { r.lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { r.err += d; });
  eng.stdin.on('error', () => { /* it exited */ });
  eng.on('exit', (code, signal) => { r.exit = signal || code; r.exitAt = Date.now(); });
  const send = (o) => { if (r.exit === null) eng.stdin.write(JSON.stringify(o) + '\n'); };
  send({ type: 'doc', doc: { rev: 1, fixtures: [], surfaces: [surface], controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: 1, port: 6481, outputEnabled: false, sources: { s: { kind: 'effect' } }, lights: [], projectors: outs } });
  let n = 0;
  const timer = setInterval(() => send({ type: 'tick', rev: 1, t: (n += 1) / 60, brightness: 1, proj: { brightness: 1, booting: false } }), 16);
  r.until = async (pred, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred()) return true; await sleep(25); } return pred(); };
  r.close = async () => { clearInterval(timer); send({ quit: true }); if (!await r.until(() => r.exit !== null, 3000)) eng.kill(); };
  return r;
}
const count = (s, re) => (s.match(re) || []).length;

async function lost() {
  const e = start({ ARTLUX_ENGINE_DRED_TEST: '3' }, [projector('gone', 60)]);
  const removed = await e.until(() => /removing the engine's device/.test(e.err), 20000);
  const at = Date.now();
  await e.until(() => e.exit !== null, 6000);
  const took = e.exitAt ? e.exitAt - at : null;
  await e.close();
  if (process.env.VERBOSE) console.log(e.err.slice(-3000));
  ok(removed, 'GPU lost: the engine was drawing a projector window, without the wire, when its device went');
  ok(e.exit === 70 && took !== null && took < 2000, `GPU lost: the engine ended itself, so main starts a new one (exit ${e.exit}${took === null ? '' : `, ${took} ms after`})`);
  ok(/GPU LOST: /.test(e.err), 'GPU lost: the fault report was written before it ended');
}

async function died() {
  const e = start({ ARTLUX_OUTPUT_CRASH_TEST: 'dies:3' }, [projector('dies', 300), projector('lives', 540)]);
  const drew = (id) => count(e.err, new RegExp(`stats output '${id}': (?!0\\.0)`, 'g'));
  const again = await e.until(() => /output 'dies': its presenter died/.test(e.err), 20000);
  const before = [drew('dies'), drew('lives')];
  const back = await e.until(() => drew('dies') > before[0] && drew('lives') > before[1], 15000);
  const owned = e.lines.filter((l) => l.type === 'projOwns').pop();
  ok(again, 'a presenter that died is seen, and its window opened again');
  ok(back, 'and it draws again, while the other output went on');
  ok(owned?.owns === true && owned.owned?.length === 2, `the engine still owns both (${owned?.owned})`);
  ok(e.exit === null, `the engine went on (${e.exit ?? 'running'})`);
  await e.close();
  if (process.env.VERBOSE) console.log(e.err.slice(-3000));
}

async function again() {
  const e = start({ ARTLUX_OUTPUT_CRASH_TEST: 'bad:1:always' }, [projector('bad', 780), projector('good', 1020)]);
  const last = () => e.lines.filter((l) => l.type === 'projOwns').pop();
  const given = await e.until(() => last()?.kept?.includes('bad'), 20000);
  const n = count(e.err, /output 'bad': its presenter died/g);
  ok(given && last().owned?.join() === 'good', `an output that keeps dying is handed back to the app, the other kept (${JSON.stringify(last()?.owned)}, kept by the app ${JSON.stringify(last()?.kept)})`);
  ok(n === 3, `after three deaths (${n})`);
  await e.close();
  if (process.env.VERBOSE) console.log(e.err.slice(-3000));
}

(async () => {
  const only = process.env.ONLY;
  await Promise.all(Object.entries({ lost, died, again }).filter(([k]) => !only || only === k).map(([, f]) => f()));
  console.log(fails ? `\n${fails} failed` : '\nall passed');
  process.exit(fails ? 1 : 0);
})();
