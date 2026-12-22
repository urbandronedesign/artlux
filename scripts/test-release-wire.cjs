#!/usr/bin/env node
// RELEASE WIRE REGRESSION — the same show through the RELEASED app and through this tree, and the Art-Net bytes
// compared. Written 2026-12-04 before the native engine reached main (docs/BRANCHES.md): the dev line refactored the
// browser output path every macOS / Linux show and every Windows fallback runs on (packUniverses.ts and ledLayout.ts
// extracted, output-engine split into core.rs), and every parity test so far compared dev with dev — none with what
// venues run. This one compares with the installed release.
//
//   node scripts/test-release-wire.cjs --old "C:\Program Files\ArtLux\ArtLux.exe" --packaged <new exe or electron.exe>
//
// Runs, each headless on its own SCRATCH profile (its prefs carry the Art-Net target; the operator's are never
// touched), own process only:
//   OLD   the released app as installed (it has no engine on Windows before v0.39 — its own output path);
//   APP   this tree with --no-native-engine (the path macOS, Linux and a Windows fallback run);
//   ENG   this tree with the native engine (Windows) — reported, and held to the same bytes.
// The show is STILL (images + still shaders), so the settled payloads are comparable byte for byte: strips, a
// serpentine matrix, RGBW, GRB, a start address mid-universe, a fixture spilling into the next universe.
const { spawn, execSync } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? path.resolve(process.argv[i + 1]) : null; };
const OLD = arg('--old'); const EXE = arg('--packaged');
if (!OLD || !EXE) { console.error('usage: node scripts/test-release-wire.cjs --old <released ArtLux.exe> --packaged <new exe | electron.exe>'); process.exit(2); }
const ROOT = path.resolve(__dirname, '..');
const PORT = 6493;
const WORK = path.join(os.tmpdir(), 'artlux-release-wire');
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(WORK, { recursive: true });

// A still picture with structure in both axes (a screenshot from the repo — any PNG does).
const IMG = path.join(ROOT, 'examples', 'audio', 'tuto', 'images', '02-mixer-regions.png');
const UV = `vec4 shaderColor(vec2 uv) {
  return vec4(uv.x, uv.y, 0.5 + 0.5 * sin(uv.x * 9.0 + uv.y * 4.0), 1.0);
}`;
const project = path.join(WORK, 'release-wire.artlux');
// rgbwMode is set EXPLICITLY on every 3-channel fixture compared byte for byte. Left unset, v0.38.0 subtracted the
// neutral part of each colour into a W channel a 3-channel strip does not have (white went dark on the wire); the
// v0.39 line keeps full RGB there (3a00febf). That one INTENDED difference has its own fixture, f6, checked below —
// the first version of this test left the mode unset everywhere and so measured the fix, not the packing.
const fx = (o) => ({ x: 0.05, width: 0.9, height: 0.01, rotation: 0, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3, rgbwMode: 'NONE', ...o });
const CHANGED_U = 6;
fs.writeFileSync(project, JSON.stringify({
  version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
  surfaces: [
    // Already the picture's shape (1920x1078; the canvas is square, so w/h IS the pixel ratio): a surface of another
    // shape auto-fits on load, and v0.38.0's LEDs kept sampling the PRE-fit outline (fixed on the v0.39 line,
    // 3c33624b, in the CHANGELOG) — a mismatched rect would measure that fix, not the packing.
    { id: 'sI', name: 'Image', x: 0.02, y: 0.02, width: 0.8, height: 0.4492, rotation: 0, zIndex: 0, content: { type: 'IMAGE', url: IMG, opacity: 1 } },
    { id: 'sU', name: 'UV', x: 0.02, y: 0.52, width: 0.96, height: 0.46, rotation: 0, zIndex: 1, content: { type: 'SHADER', shaderSource: UV, opacity: 1 } },
  ],
  fixtures: [
    fx({ id: 'f1', name: 'image strip RGB', surfaceId: 'sI', width: 0.75, y: 0.1, ledCount: 150, universe: 0 }),
    fx({ id: 'f2', name: 'image strip GRB @ 301', surfaceId: 'sI', width: 0.75, y: 0.3, ledCount: 60, universe: 1, startAddress: 301, colorOrder: 'GRB' }),
    fx({ id: 'f3', name: 'image matrix serpentine', surfaceId: 'sI', x: 0.3, y: 0.15, width: 0.4, height: 0.25, ledCount: 160, universe: 2, shape: 'MATRIX', matrixWidth: 16, matrixHeight: 10, serpentine: true }),
    fx({ id: 'f4', name: 'uv strip RGBW (BGR, W subtracted)', surfaceId: 'sU', y: 0.6, ledCount: 100, universe: 3, channelsPerPixel: 4, colorOrder: 'BGR', rgbwMode: 'SUBTRACT' }),
    fx({ id: 'f5', name: 'uv strip spilling 4→5', surfaceId: 'sU', y: 0.8, ledCount: 200, universe: 4, reverse: true }),
    fx({ id: 'f6', name: 'uv strip RGB, mode never set (the v0.39 fix)', surfaceId: 'sU', y: 0.7, ledCount: 100, universe: CHANGED_U, rgbwMode: undefined }),
  ],
  controllers: [], groups: [], scenes: [], cueBanks: [],
}, null, 2));

async function run(label, exe, extra) {
  fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet' } }));
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  const last = new Map();
  sock.on('message', (m) => {
    if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000) return;
    last.set(m.readUInt16LE(14), Array.from(m.subarray(18, 18 + m.readUInt16BE(16))));
  });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const logf = path.join(WORK, `run-${label}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, [...require('./lib/test-app.cjs').appArgs(exe), `--user-data-dir=${PROFILE}`, '--headless', `--project=${project}`, ...extra], { env, stdio: ['ignore', log, log] });
  try {
    await sleep(15000); last.clear();      // the settled tail only
    await sleep(4000);
  } finally {
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    sock.close();
  }
  return { label, last, log: fs.readFileSync(logf, 'utf8') };
}

(async () => {
  const runs = [await run('old', OLD, [])];
  await sleep(1500); runs.push(await run('app', EXE, ['--no-native-engine']));
  if (process.platform === 'win32') { await sleep(1500); runs.push(await run('engine', EXE, ['--native-engine'])); }
  const [O] = runs;
  let failed = 0;
  const unis = [...new Set(runs.flatMap((r) => [...r.last.keys()]))].sort((a, b) => a - b);
  console.log(`universes seen: ${unis.join(', ')}  (expected 0-6)`);
  for (const want of [0, 1, 2, 3, 4, 5, CHANGED_U]) if (!O.last.has(want)) { console.log(`FAIL: the released app sent no universe ${want} — the rig is wrong, not the build`); failed++; }
  for (const R of runs.slice(1)) {
    for (const u of unis) {
      const a = O.last.get(u), b = R.last.get(u);
      if (u === CHANGED_U && a && b) {
        // The release took min(r,g,b) out of every pixel; this tree must send the full colour, and removing the
        // minimum from it must give back what the release sent (±1 for the LUT). Anything else is a new difference.
        let bad = 0, kept = 0;
        for (let i = 0; i + 2 < Math.min(a.length, b.length, 300); i += 3) {
          const m = Math.min(b[i], b[i + 1], b[i + 2]);
          if (m > 0) kept++;
          for (let c = 0; c < 3; c++) if (Math.abs(b[i + c] - m - a[i + c]) > 1) bad++;
        }
        const ok = !bad && kept > 0;
        if (!ok) failed++;
        console.log(`${ok ? '     ' : 'FAIL '}${R.label.padEnd(6)} universe ${u}: RGB strip with no RGBW mode keeps its white (${kept} of 100 pixels carry white the release dropped${bad ? `, ${bad} channels NOT explained by that` : ''})${ok ? '  INTENDED CHANGE' : ''}`);
        continue;
      }
      if (!a || !b) { console.log(`FAIL ${R.label} universe ${u}: missing (old ${!!a}, ${R.label} ${!!b})`); failed++; continue; }
      let max = 0, diff = 0; const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) { const d = Math.abs((a[i] ?? 0) - (b[i] ?? 0)); if (d > max) max = d; if (d) diff++; }
      if (diff) failed++;
      console.log(`${diff ? 'FAIL ' : '     '}${R.label.padEnd(6)} universe ${u}: ${diff} of ${n} channels differ from the release, max ${max}${a.length !== b.length ? ` (lengths ${a.length} / ${b.length})` : ''}${diff ? '' : '  IDENTICAL'}`);
    }
  }
  const eng = runs.find((r) => r.label === 'engine');
  if (eng && !/owns the wire/.test(eng.log)) { console.log('FAIL: the engine never took the wire in the engine run'); failed++; }
  console.log(failed ? `\nrelease wire: ${failed} FAILED (logs in ${WORK})` : '\nrelease wire OK — this tree puts the same bytes on the wire as the release');
  process.exit(failed ? 1 : 0);
})();
