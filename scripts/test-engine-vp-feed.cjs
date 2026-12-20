#!/usr/bin/env node
// VP-K K1 — THE CAMERA'S PICTURE IN THE ENGINE, proved ON THE WIRE (plans/vp-keyer.md; engine plate.rs, v210.rs, sdi.rs).
//
//   node scripts/test-engine-vp-feed.cjs [--engine <artlux-engine.exe>]
//
// Drives `artlux-engine --serve` as main does and listens for its Art-Net. Three Camera feed (VP_SDI) surfaces:
//   A. the TEST PATTERN (480×270, 50p): eight LEDs, one in the middle of each 100 % colour bar — every bar's colour
//      arrives on the wire (white, yellow, cyan, green, magenta, red, blue, black), through v210 → the GPU decode;
//   B. a RECORDED PLATE (`.v210plate`, written here by scripts/lib/v210.cjs): three solid frames RED, GREEN, BLUE at 25p
//      from 10:00:00:00, looping — the LED cycles through all three, and the status line's timecode is the FILE'S
//      (10:00:00:00 … :02, then again);
//   C. a DECKLINK that is not there (this machine has no card, or the card is not named "nope"): the engine still OWNS
//      the wire (a missing capture card never hands the show back), the surface is black, and the status line says why;
//   D. (only where ffmpeg is INSTALLED — on PATH, or ARTLUX_FFMPEG) a CAMERA FILE: the same three frames encoded as 10-bit
//      ProRes 422 HQ in a .mov with a start timecode of 10:00:00:00, played through the ffmpeg pipe — the K0 footage's
//      path (Media Express records ProRes): every frame on the wire, the timecode read from the file. Skipped otherwise;
//   E. VP-K K2, a KEY: a BADLY LIT green plate (2.5 stops darker in the corners, greyer there, a grey square in front)
//      keyed over a BLUE background plate, on the wire (universe 1): the square stays grey, a dark CORNER is the
//      background (blue) with the local screen colour — and NOT with one colour for the frame (the classic key leaves
//      fog there: the reason the keyer exists); the Matte view is white in the square;
//   F. VP-K K4, the AI ASSIST — its APP FALLBACK (this engine runs with ONNX Runtime pointed at an empty folder, so its
//      own AI is off and says why; test:vp-assist-e2e proves the in-engine one on a real person): a GREEN COSTUME (a square close to the screen's green) — keyed through to the blue
//      background by the colour key alone; kept, in its own green, while a fresh person mask (`keyMask`, as the app's
//      segmenter sends it) covers it; and keyed through again once the masks stop (older than 0.4 s: never trusted);
//   G. VP-K K7-3, an SDI PROGRAM OUT of the key (`sdiOuts` in the VP message) on a machine with NO card: the status line
//      says why (state error, the DeckLink reason), the key goes on being keyed on the wire meanwhile, and taking the
//      output away clears its line;
// and the `plateDevices` answer (the DeckLinks it sees — `decklinkOut` too: those that can play out — and ffmpeg).
// Touches no ArtLux process: it spawns its own engine and kills only that pid.

const { spawn } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const v210 = require('./lib/v210.cjs');

const ROOT = path.resolve(__dirname, '..');
const ek = process.argv.indexOf('--engine');
const ENGINE = ek > 0 ? path.resolve(process.argv[ek + 1]) : path.join(ROOT, 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');
if (!fs.existsSync(ENGINE)) { console.error(`no engine at ${ENGINE} (npm run build:engine)`); process.exit(2); }
const WORK = path.join(os.tmpdir(), 'artlux-engine-vp-feed');
fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(WORK, { recursive: true });
const PORT = 6498;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); };

// B's plate: 3 solid frames.
const plate = path.join(WORK, 'rgb.v210plate');
{
  const [w, h] = [96, 54];
  const cols = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  fs.writeFileSync(plate, Buffer.concat([v210.plateHeader({ w, h, fps: [25, 1], tc: '10:00:00:00' }), ...cols.map((c) => v210.pack(w, h, () => c))]));
}

// D's camera file, made by ffmpeg from the same frames (raw v210 in, ProRes 422 HQ 10-bit out, timecode in the .mov).
const { spawnSync } = require('node:child_process');
const FFMPEG = process.env.ARTLUX_FFMPEG || 'ffmpeg';
let prores = null;
{
  const raw = path.join(WORK, 'rgb.v210');
  fs.writeFileSync(raw, fs.readFileSync(plate).subarray(4096));
  const out = path.join(WORK, 'rgb.mov');
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-vcodec', 'v210', '-s', '96x54', '-r', '25', '-i', raw, '-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', '-timecode', '10:00:00:00', out], { encoding: 'utf8' });
  if (r.status === 0 && fs.existsSync(out)) prores = out;
  else console.log('     (no ffmpeg on this machine — section D, the ProRes camera file, skipped)');
}

// E's plates: a badly lit green screen with a grey square (the screen falls off 2.5 stops towards the corners), and blue.
const keyPlate = path.join(WORK, 'badly-lit.v210plate'), bluePlate = path.join(WORK, 'blue.v210plate');
{
  const [w, h] = [192, 108];
  const px = (x, y) => {
    if (x >= 72 && x < 120 && y >= 30 && y < 78) return [0.5, 0.5, 0.5];
    const u = x / w - 0.5, v = y / h - 0.5, r2 = (u * u + v * v) / 0.5;
    const light = Math.pow(2, -2.5 * r2), grey = 0.35 * r2;
    return [0.10, 0.62, 0.20].map((c) => (c * (1 - grey) + 0.30 * grey) * light);
  };
  fs.writeFileSync(keyPlate, Buffer.concat([v210.plateHeader({ w, h, fps: [25, 1], tc: '01:00:00:00' }), v210.pack(w, h, px)]));
  fs.writeFileSync(bluePlate, Buffer.concat([v210.plateHeader({ w, h, fps: [25, 1] }), v210.pack(w, h, () => [0, 0, 1])]));
}
// F's plate: an even green screen with a GREEN-COSTUME square (what a colour key takes for screen).
const shirtPlate = path.join(WORK, 'green-shirt.v210plate');
fs.writeFileSync(shirtPlate, Buffer.concat([v210.plateHeader({ w: 192, h: 108, fps: [25, 1] }),
  v210.pack(192, 108, (x, y) => (x >= 72 && x < 120 && y >= 30 && y < 78 ? [0.16, 0.52, 0.26] : [0.10, 0.62, 0.20]))]));
const keySurf = (id, key, x) => ({ id, name: id, x, y: 2, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_KEY', key } });
// One LED (universe 1, RGB) at (u, v) of a surface whose top-left is (ox, oy) — fixture positions are in the STAGE's
// coordinates, not the surface's; 3 channels from `addr`.
const led = (id, surfaceId, [ox, oy], u, v, addr) => ({ id, name: id, surfaceId, x: ox + u - 0.01, y: oy + v, width: 0.02, height: 0.002, rotation: 0, reverse: false, colorData: [], startAddress: addr, ledCount: 1, universe: 1, channelsPerPixel: 3 });

const surf = (id, sdi, x) => ({ id, name: id, x, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content: { type: 'VP_SDI', sdi } });
// A: 160 LEDs across the whole width at y = 0.6 (in the bars, below the moving box at y 0.16–0.51) — the engine sizes a
// surface's atlas cell by its LEDs, so 8 LEDs would read an 8-px-wide downscale (averages); 160 keep each bar 20 LEDs
// wide, and the LED at each bar's centre (20 i + 10) is read. B, C: one LED each, after them in the same universe.
// RGB, 3 channels a pixel (the default is 4: RGBW with the white pulled out — white would read as W only).
const fixtures = [
  { id: 'fA', name: 'bars', surfaceId: 'sA', x: 0, y: 0.6, width: 1, height: 0.002, rotation: 0, reverse: false, colorData: [], startAddress: 1, ledCount: 160, universe: 0, channelsPerPixel: 3 },
  { id: 'fB', name: 'plate', surfaceId: 'sB', x: 2.45, y: 0.5, width: 0.1, height: 0.002, rotation: 0, reverse: false, colorData: [], startAddress: 481, ledCount: 1, universe: 0, channelsPerPixel: 3 },
  { id: 'fD', name: 'prores', surfaceId: 'sD', x: 6.45, y: 0.5, width: 0.1, height: 0.002, rotation: 0, reverse: false, colorData: [], startAddress: 487, ledCount: 1, universe: 0, channelsPerPixel: 3 },
  // E: the key (local) — the square's centre and a dark corner; the key (one colour) — the same corner; the matte view — the square.
  led('fShirt', 'sKa', [6, 2], 0.5, 0.5, 13),
  led('eSq', 'sK', [0, 2], 0.5, 0.5, 1), led('eCorner', 'sK', [0, 2], 0.06, 0.08, 4), led('eCorner1', 'sK1', [2, 2], 0.06, 0.08, 7), led('eMatte', 'sKm', [4, 2], 0.5, 0.5, 10),
  { id: 'fC', name: 'decklink', surfaceId: 'sC', x: 4.45, y: 0.5, width: 0.1, height: 0.002, rotation: 0, reverse: false, colorData: [], startAddress: 484, ledCount: 1, universe: 0, channelsPerPixel: 3 },
];
const doc = (rev) => ({ rev, fixtures, controllers: [], defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, gamma: 1, port: PORT, outputEnabled: true, sources: {}, lights: [],
  surfaces: [surf('sA', { input: 'pattern', w: 480, h: 270, fps: 50 }, 0), surf('sB', { input: 'file', path: plate, loop: true }, 2), surf('sC', { input: 'decklink', device: 'nope' }, 4),
    surf('sP', { input: 'file', path: keyPlate, loop: true }, 8), surf('sBl', { input: 'file', path: bluePlate, loop: true }, 10),
    keySurf('sK', { plate: 'sP', background: 'sBl' }, 0), keySurf('sK1', { plate: 'sP', background: 'sBl', local: false }, 2), keySurf('sKm', { plate: 'sP', view: 'matte' }, 4),
    surf('sSh', { input: 'file', path: shirtPlate, loop: true }, 12), keySurf('sKa', { plate: 'sSh', background: 'sBl', assist: true }, 6), ...(prores ? [surf('sD', { input: 'file', path: prores, loop: true }, 6)] : [])] });

(async () => {
  const sock = dgram.createSocket('udp4');
  let dmx = null, dmx1 = null, packets = 0;
  sock.on('message', (m) => {
    if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000) return;
    if (m.readUInt16LE(14) === 1) { dmx1 = m.subarray(18); return; }
    if (m.readUInt16LE(14) !== 0) return;
    dmx = m.subarray(18); packets++;
  });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const eng = spawn(ENGINE, ['--serve'], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ARTLUX_NVWARP_PRETEND: '1', ARTLUX_ENGINE_HOLD: path.join(WORK, 'hold'), ARTLUX_ORT_DIR: path.join(WORK, 'no-onnxruntime') } });
  const lines = []; let buf = '', err = '';
  eng.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { try { lines.push(JSON.parse(buf.slice(0, i))); } catch { /* not ours */ } buf = buf.slice(i + 1); } });
  eng.stderr.on('data', (d) => { err += d; });
  const send = (o) => eng.stdin.write(JSON.stringify(o) + '\n');
  const waitFor = async (pred, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const l = lines.find(pred); if (l) return l; await sleep(20); } return null; };
  let ticking = true;
  try {
    const hello = await waitFor((l) => l.type === 'hello');
    ok(!!hello, `the engine said hello (${hello?.adapter})`);
    if (!hello) throw new Error('no engine');
    send({ type: 'output', broadcast: false, fps: 44, keepAlive: true, sync: false });
    send({ type: 'doc', doc: doc(1) });
    const o1 = await waitFor((l) => l.type === 'owns' && l.rev === 1);
    ok(o1?.owns === true, `three Camera feed surfaces (one a DeckLink that is not there): the engine OWNS the wire${o1?.why ? ` — ${o1.why}` : ''}`);
    (async () => { let k = 0; while (ticking) { send({ type: 'tick', rev: 1, t: k++ / 30, brightness: 1 }); if (k % 30 === 0) send({ ping: k }); await sleep(33); } })();

    // A — the bars, LED by LED.
    const BARS = [['white', [255, 255, 255]], ['yellow', [255, 255, 0]], ['cyan', [0, 255, 255]], ['green', [0, 255, 0]], ['magenta', [255, 0, 255]], ['red', [255, 0, 0]], ['blue', [0, 0, 255]], ['black', [0, 0, 0]]];
    const t0 = Date.now();
    let worst = 999;
    while (Date.now() - t0 < 8000) {
      if (dmx && dmx.length >= 486) {
        worst = Math.max(...BARS.map(([, c], i) => Math.max(...c.map((v, k) => Math.abs(dmx[(20 * i + 10) * 3 + k] - v)))));
        if (worst <= 3) break;
      }
      await sleep(50);
    }
    ok(worst <= 3, `A. test pattern: all eight 100 % bars on the wire within ${worst} level(s) — ${dmx ? BARS.map((_, i) => `[${[...dmx.subarray((20 * i + 10) * 3, (20 * i + 10) * 3 + 3)].join(',')}]`).join(' ') : 'no DMX'}`);

    // B — the plate cycles R → G → B, and the status line carries the FILE's timecode.
    const seen = new Set();
    const t1 = Date.now();
    while (Date.now() - t1 < 4000 && seen.size < 3) {
      if (dmx && dmx.length >= 486) {
        const [r, g, b] = [dmx[480], dmx[481], dmx[482]];
        if (r > 230 && g < 25 && b < 25) seen.add('red');
        if (g > 230 && r < 25 && b < 25) seen.add('green');
        if (b > 230 && r < 25 && g < 25) seen.add('blue');
      }
      await sleep(5);
    }
    ok(seen.size === 3, `B. recorded plate: the LED shows every frame of the file, looping — ${[...seen].join(', ') || 'nothing'}`);
    await sleep(1500);   // a few loops of the 3-frame plate in the 30 Hz reports
    const reports = lines.filter((l) => l.type === 'vpPose' && Array.isArray(l.plates));
    const tcs = new Set(reports.flatMap((l) => l.plates.filter((p) => p.surface === 'sB' && p.tc).map((p) => p.tc)));
    ok([...tcs].every((t) => /^10:00:00:0[0-2]$/.test(t)) && tcs.size >= 2, `B. its status line carries the file's timecode (10:00:00:00 … :02, again at each loop) — ${[...tcs].sort().join(' ')}`);
    const lastB = [...reports].reverse().map((l) => l.plates.find((p) => p.surface === 'sB')).find(Boolean);
    ok(lastB && lastB.state === 'ok' && lastB.w === 96 && lastB.h === 54 && lastB.fps === 25 && lastB.format === '10-bit 4:2:2', `B. status: ${JSON.stringify(lastB && { state: lastB.state, w: lastB.w, h: lastB.h, fps: lastB.fps, format: lastB.format, frames: lastB.frames })}`);
    const lastA = [...reports].reverse().map((l) => l.plates.find((p) => p.surface === 'sA')).find(Boolean);
    ok(lastA && lastA.state === 'ok' && /^10:00:\d\d:\d\d$/.test(lastA.tc || '') && lastA.fps === 50, `A. the pattern's running timecode and rate — ${lastA?.tc} @ ${lastA?.fps}`);

    // C — the DeckLink that is not there.
    const c = [...reports].reverse().map((l) => l.plates.find((p) => p.surface === 'sC')).find(Boolean);
    ok(c && c.state === 'error' && /DeckLink|driver|card/i.test(c.err || ''), `C. a missing DeckLink: black, and the status says why — "${c?.err}"`);
    ok(dmx && dmx[483] === 0 && dmx[484] === 0 && dmx[485] === 0, `C. its LED is black: [${dmx ? [...dmx.subarray(483, 486)].join(',') : '-'}]`);

    // D — the ProRes camera file through ffmpeg.
    if (prores) {
      const seenD = new Set();
      const t2 = Date.now();
      while (Date.now() - t2 < 6000 && seenD.size < 3) {
        if (dmx && dmx.length >= 489) {
          const [r, g, b] = [dmx[486], dmx[487], dmx[488]];
          if (r > 225 && g < 30 && b < 30) seenD.add('red');
          if (g > 225 && r < 30 && b < 30) seenD.add('green');
          if (b > 225 && r < 30 && g < 30) seenD.add('blue');
        }
        await sleep(5);
      }
      ok(seenD.size === 3, `D. a ProRes 422 HQ camera file, through ffmpeg: every frame on the wire, looping — ${[...seenD].join(', ') || 'nothing'}`);
      await sleep(600);
      const dl = lines.filter((l) => l.type === 'vpPose' && Array.isArray(l.plates)).flatMap((l) => l.plates.filter((p) => p.surface === 'sD'));
      const dtc = new Set(dl.map((p) => p.tc).filter(Boolean));
      const last = dl[dl.length - 1];
      ok(last?.state === 'ok' && last.decoder === 'ffmpeg' && last.w === 96 && [...dtc].every((t) => /^10:00:00:0[0-2]$/.test(t)) && dtc.has('10:00:00:00'),
        `D. its timecode is the FILE's (ffprobe: 10:00:00:00 …) — ${[...dtc].sort().join(' ')} · ${last?.state} via ${last?.decoder}`);
    }

    // E — the key.
    {
      const rgb = (a) => (dmx1 && dmx1.length >= a + 2 ? [dmx1[a - 1], dmx1[a], dmx1[a + 1]] : null);
      const blue = (c) => !!c && c[2] > 220 && c[0] < 25 && c[1] < 25;
      const grey = (c) => !!c && Math.abs(c[0] - 128) < 14 && Math.abs(c[1] - 128) < 14 && Math.abs(c[2] - 128) < 14;
      const t3 = Date.now();
      while (Date.now() - t3 < 6000 && !(grey(rgb(1)) && blue(rgb(4)) && rgb(10)?.[0] > 240)) await sleep(50);
      ok(grey(rgb(1)), `E. key: the grey square stays grey — [${rgb(1)}]`);
      ok(blue(rgb(4)), `E. key: a DARK CORNER of the badly lit screen is keyed out — the background, blue — [${rgb(4)}]`);
      const c1 = rgb(7);
      ok(!!c1 && !blue(c1), `E. one colour for the frame (Local screen colour off): that corner is NOT clean — fog — [${c1}] (why the local colour exists)`);
      ok(rgb(10)?.[0] > 240, `E. the Matte view is white in the square — [${rgb(10)}]`);
    }

    // F — the AI assist.
    {
      const rgb = () => (dmx1 && dmx1.length >= 15 ? [dmx1[12], dmx1[13], dmx1[14]] : null);
      const blue = (c) => !!c && c[2] > 220 && c[0] < 25 && c[1] < 25;
      const greenish = (c) => !!c && c[1] > 100 && c[1] > 1.6 * c[0] && c[2] < 120;
      await sleep(500);
      ok(blue(rgb()), `F. a green costume, no mask yet: the colour key takes it for screen — keyed through to blue [${rgb()}]`);
      // The mask: the costume square (and a little around it), 48 × 27, sent every 100 ms as the segmenter would.
      const [mw, mh] = [48, 27];
      const mask = Buffer.alloc(mw * mh);
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) mask[y * mw + x] = (x >= 17 && x < 31 && y >= 6 && y < 21) ? 255 : 0;
      let masking = true;
      (async () => { while (masking) { send({ type: 'keyMask', surface: 'sKa', w: mw, h: mh, data: mask.toString('base64') }); await sleep(100); } })();
      const t4 = Date.now();
      while (Date.now() - t4 < 3000 && !greenish(rgb())) await sleep(50);
      ok(greenish(rgb()), `F. with a fresh person mask: the costume is KEPT, in its own green [${rgb()}]`);
      await sleep(1200);   // a second of masks streaming at 10 Hz, as the segmenter sends them
      const as = lines.filter((l) => l.type === 'vpPose' && Array.isArray(l.assist)).map((l) => l.assist.find((a) => a.surface === 'sKa')).filter(Boolean).pop();
      ok(as && as.source === 'app' && as.masks > 3 && as.ageMs < 400 && /ONNX Runtime/.test(as.engineWhy || ''), `F. the status line: the app's masks, and why not the engine's — ${JSON.stringify(as)}`);
      masking = false;
      const t5 = Date.now();
      while (Date.now() - t5 < 3000 && !blue(rgb())) await sleep(50);
      ok(blue(rgb()), `F. the masks stop: after 0.4 s the key goes on without them — keyed through again [${rgb()}] after ${Date.now() - t5} ms`);
    }

    // G — an SDI program out with no card.
    {
      const rgb = (a) => (dmx1 && dmx1.length >= a + 2 ? [dmx1[a - 1], dmx1[a], dmx1[a + 1]] : null);
      const grey = (c) => !!c && Math.abs(c[0] - 128) < 14 && Math.abs(c[1] - 128) < 14 && Math.abs(c[2] - 128) < 14;
      send({ type: 'vp', cameras: [], sdiOuts: [{ id: 'sdi-test', surface: 'sK', device: '', mode: 'auto', keyFill: false }] });
      const sdiLine = async (pred, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const l = lines.filter((x) => x.type === 'vpPose' && Array.isArray(x.sdiOuts)).slice(-1)[0]; const o = l && l.sdiOuts.find((x) => x.id === 'sdi-test'); if (pred(o, l)) return o; await sleep(100); } return undefined; };
      const st = await sdiLine((o) => o && o.state === 'error', 8000);
      ok(!!st && /DeckLink/.test(st.why || '') && st.surface === 'sK' && st.mode === '720p50', `G. an SDI out with no card: the status says why, in the mode Auto chose from the key's plate (under 1080 lines at 50 fps → 720p50) — ${JSON.stringify(st)}`);
      await sleep(400);
      ok(grey(rgb(1)), `G. and the key goes on, on the wire — [${rgb(1)}]`);
      send({ type: 'vp', cameras: [] });
      const gone = await sdiLine((o, l) => !!l && !o, 3000);
      ok(gone === undefined && lines.filter((x) => x.type === 'vpPose' && Array.isArray(x.sdiOuts)).slice(-1)[0]?.sdiOuts.length === 0, 'G. the output taken away: its status line goes');
    }

    // The device list.
    send({ type: 'plateDevices' });
    const pd = await waitFor((l) => l.type === 'plateDevices', 10000);
    ok(!!pd && Array.isArray(pd.decklink) && Array.isArray(pd.decklinkOut) && typeof pd.ffmpeg === 'boolean', `plateDevices answers: ${pd?.decklink?.length ?? '?'} DeckLink(s)${pd?.decklinkWhy ? ` (${pd.decklinkWhy})` : ''}, ffmpeg ${pd?.ffmpeg}`);

    // A surface removed: its input closes and leaves the status.
    send({ type: 'doc', doc: { ...doc(2), surfaces: doc(2).surfaces.slice(0, 1), fixtures: fixtures.slice(0, 1) } });
    await waitFor((l) => l.type === 'owns' && l.rev === 2);
    await sleep(500);
    const after = lines.filter((l) => l.type === 'vpPose' && Array.isArray(l.plates)).slice(-1)[0];
    ok(after && after.plates.length === 1 && after.plates[0].surface === 'sA', `surfaces removed: their inputs close — ${after?.plates.map((p) => p.surface).join(',')}`);
  } catch (e) {
    ok(false, String(e));
  } finally {
    ticking = false;
    try { send({ quit: true }); } catch { /* gone */ }
    await sleep(1500);
    try { eng.kill(); } catch { /* gone */ }
    sock.close();
    if (fails) console.log(`\n--- engine stderr (tail) ---\n${err.split('\n').slice(-30).join('\n')}`);
    console.log(fails ? `\n${fails} FAILED` : '\nall ok');
    process.exit(fails ? 1 : 0);
  }
})();
