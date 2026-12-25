// DRAWN PICTURES, WITH THE REAL ENGINE AND A REAL HIDDEN WINDOW, by hand (about a minute): node tests/interactive/scenes-real.cjs
// A page paints a sheet of twelve pictures (ten of 1080p, two of 4K) → Electron's shared texture → ix-engine → the native engine → strips
// that read them, heard on 127.0.0.1. Each image carries its number, so each packet tells which one it is, and whether all are of one moment.
// Nothing is seen on the screen, never port 6454. ONE engine at a time on a PC: look first. ARTLUX_ENGINE names another engine. IX_ONLY=13: only those parts.
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs');
if (!process.versions.electron) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scenes-')), env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  const c = spawn(require('electron'), [__filename, `--user-data-dir=${profile}`], { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, env }), stop = setTimeout(() => c.kill(), 150_000);
  c.on('exit', code => { clearTimeout(stop); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); process.exit(code ?? 1); });
} else require('electron').app.whenReady().then(main).catch(e => { console.error(e); require('electron').app.exit(1); });

const HTML = `<!doctype html><style>html,body{margin:0;background:transparent;overflow:hidden}canvas{display:block}</style><canvas></canvas><script>
const c = document.querySelector('canvas'), g = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); g.enable(g.SCISSOR_TEST);
let sheet = null, n = 0, still = false; window.at = {};
const PATCHES = [[1,0,0,1],[0,.5,0,.5],[0,0,0,0],[1,1,1,1],[.25,.25,.25,.25],[0,1,0,1],[1,0,1,1],[0,0,0,1]];
window.take = s => { sheet = s; c.width = s.width; c.height = s.height; c.style.width = s.width + 'px'; c.style.height = s.height + 'px'; };
window.hold = v => { still = v; };
window.image = () => {
  if (!sheet || still) return sheet && sheet.n;
  n++; window.at[n] = performance.timeOrigin + performance.now(); g.scissor(0, 0, c.width, c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
  for (const p of sheet.places) {
    const box = (x, y, w, h, q) => { g.scissor(p.x + Math.round(x * p.w), c.height - p.y - Math.round((y + h) * p.h), Math.round(w * p.w), Math.round(h * p.h)); g.clearColor(...q); g.clear(g.COLOR_BUFFER_BIT); };
    for (const y of [0, .85]) for (let k = 0; k < 16; k++) { const v = k === 0 ? 1 : k === 15 ? 0 : (n >> (14 - k)) & 1; box(k / 16, y, 1 / 16, .15, [v, v, v, 1]); }
    PATCHES.forEach((q, i) => box(i / 8, .3, 1 / 8, .4, q));
  }
  return sheet.n;
};</script>`;

async function main() {
  const { app, BrowserWindow } = require('electron'), dgram = require('node:dgram'), { pathToFileURL } = require('node:url'), at = p => pathToFileURL(path.join(__dirname, '../../packages', p)).href;
  const { startRoomEngine } = await import(at('ix-engine/src/index.ts')), { evaluateRoom } = await import(at('ix-room/src/index.ts'));
  const EXE = process.env.ARTLUX_ENGINE ?? path.join(__dirname, '../../engine/target/release/artlux-engine.exe'), part = n => !process.env.IX_ONLY || process.env.IX_ONLY.includes(String(n));
  const now = () => performance.timeOrigin + performance.now(), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
  const ok = (good, what) => { console.log(`${good ? 'ok  ' : 'BAD '} ${what}`); if (!good) bad++; };
  const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1], most = a => a.reduce((m, x) => Math.max(m, x), 0);
  if (!fs.existsSync(EXE)) { console.log(`no engine at ${EXE}`); return app.exit(1); }

  // Strip i reads the number of picture i; two more read the numbers at its foot, and the patches of picture 0.
  const N = 12, line = y => ({ y, from: 1 / 32, to: 31 / 32 }), strips = [...Array(N)].map((_, i) => ({ id: `s${String(i).padStart(2, '0')}`, of: i, ...line(.07), count: 16 }));
  strips.push({ id: 't0', of: 0, ...line(.93), count: 16 }, { id: 't1', of: 0, y: .5, from: 1 / 16, to: 15 / 16, count: 8 });
  const BLUE = { kind: 'fill', colour: { r: 0, g: 0, b: 1 } }, size = i => i < 10 ? [1920, 1080] : [3840, 2160], scene = i => ({ kind: 'scene', run: 0, node: `p${i}`, width: size(i)[0], height: size(i)[1] });
  const project = { format: 1, name: 'Scenes', blocks: {}, pucks: {}, channels: {}, root: { wires: [], nodes: Object.fromEntries(strips.map(s => [s.id, { use: 'artlux/led-strip@1', at: [0, 0], set: { Output: s.id, From: { x: s.from, y: s.y }, To: { x: s.to, y: s.y }, Width: .02 } }])) },
    room: { format: 1, outputs: Object.fromEntries(strips.map((s, i) => [s.id, { kind: 'strip', name: s.id, protocol: 'artnet', host: '127.0.0.1', universe: i, channel: 1, count: s.count, order: 'rgb' }])) } };
  const heard = [], sock = dgram.createSocket('udp4'); do await new Promise(r => sock.bind(0, '127.0.0.1', r)); while (sock.address().port === 6454);
  sock.on('message', m => { if (m.length > 18 && m.readUInt16LE(8) === 0x5000) heard.push({ t: now(), u: m.readUInt16LE(14), b: Buffer.from(m.subarray(18)) }); });
  const told = [], room = startRoomEngine({ path: EXE, folder: os.tmpdir(), artnetPort: sock.address().port, lampFps: 60, on: e => { if (e.kind === 'problem' || e.kind === 'failed' || (e.kind === 'lamps' && !e.owns)) told.push(e.text); } });
  let win = null, paints = 0, dead = false;
  const open = async () => {
    win = new BrowserWindow({ show: false, width: 64, height: 64, frame: false, transparent: true, webPreferences: { offscreen: { useSharedTexture: true, deviceScaleFactor: 1 }, backgroundThrottling: false, sandbox: true, partition: 'scenes' } });
    win.webContents.setFrameRate(60);
    win.webContents.on('paint', e => { const x = e.texture; if (!x) return; paints++; room.scenes.painted({ handle: x.textureInfo.handle.ntHandle, width: x.textureInfo.codedSize.width, height: x.textureInfo.codedSize.height, release: () => x.release() }); });
    win.webContents.on('render-process-gone', () => { dead = true; room.scenes.closed(); });
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(HTML)}`); given = null; dead = false;
  };
  let given = null, looks = () => ({}), said = [], run = true, silent = false; const js = f => win.webContents.executeJavaScript(f);
  await open();
  const beat = (async () => { const t0 = performance.now(); for (let i = 0; run; i++) {
    const d = t0 + i * 1000 / 60 - performance.now(); if (d > 0) await sleep(d); else if (d < -500) i = Math.ceil((performance.now() - t0) * 60 / 1000);
    said = room.show(project, evaluateRoom(project, looks(), i * 1000 / 60)).map(p => p.text);
    const s = room.scenes.sheet; if (!s || dead || silent) continue;
    if (s !== given) { given = s; win.setContentSize(s.width, s.height); void js(`take(${JSON.stringify(s)})`).catch(() => {}); }
    void js('image()').then(n => { if (n) room.scenes.drew(n); }).catch(() => {});
  } })();
  const on = (list, under) => Object.fromEntries(strips.filter(s => list.includes(s.of)).map(s => [`0/${s.id}`, { Picture: under ? { kind: 'stack', layers: [{ picture: under, opacity: 1 }, { picture: scene(s.of), opacity: 1 }] } : scene(s.of) }]));
  const code = b => { let v = 0; for (let k = 1; k < 15; k++) v = v * 2 + (b[k * 3] > 60 ? 1 : 0); return b[0] > 200 && b[45] < 50 ? v : -1; };
  const until = async (what, f, ms = 15_000) => { const t = now(); while (!f()) { if (now() - t > ms) { ok(false, `${what}: not after ${ms} ms (${[...new Set(said)].join(' | ')} ${told.join(' | ')})`); return -1; } await sleep(5); } return now() - t; };
  const lately = u => heard.findLast(h => h.u === u), all = [...Array(N).keys()], has = l => l.every(i => { const h = lately(i); return h && now() - h.t < 200 && code(h.b) > 0; });
  const texts = () => [...new Set([...said, ...told])];
  const PATCHES = '255,0,0 0,55,56 0,0,255 255,255,255 12,12,255 0,255,0 255,0,255 0,0,0', patches = () => { const b = lately(N + 1).b; return [...Array(8)].map((_, i) => [...b.subarray(i * 3, i * 3 + 3)].join()).join(' '); };

  looks = () => on([0], BLUE); const first = await until('the first picture', () => has([0]), 30_000); console.log(`     first picture ${first.toFixed(0)} ms after the start`);
  if (part(1)) {
    looks = () => on(all, BLUE); await until('all twelve', () => has(all)); await sleep(1500); const from = heard.length, p = paints; await sleep(6000);
    const h = heard.slice(from), rounds = []; for (const x of h) { if (x.u === 0) rounds.push([]); if (rounds.length) rounds.at(-1).push(x); }
    const whole = rounds.filter(r => r.length === strips.length), codes = whole.map(r => r.slice(0, N + 1).map(x => code(x.b))), ns = codes.map(c => c[0]), at = await js('window.at');
    ok(whole.length > 300 && codes.every(c => c[0] > 0 && c.every(x => x === c[0])), `twelve pictures, ${room.scenes.sheet.width} × ${room.scenes.sheet.height}: in ${whole.length} of ${whole.length} frames all are of one moment, top and foot (${codes.filter(c => c.some(x => x !== c[0])).length} not)`);
    const seen = new Map(); whole.forEach((r, i) => { if (!seen.has(ns[i])) seen.set(ns[i], r[0].t); }); const drawn = Math.max(...ns) - Math.min(...ns) + 1, late = [...seen].map(([n, t]) => t - at[n]);
    ok(ns.every((n, i) => !i || n >= ns[i - 1]) && seen.size > drawn * .85, `${((paints - p) / 6).toFixed(0)} paints a second; ${seen.size} of ${drawn} images on the wire, never backwards`);
    console.log(`     from the drawing to the lamps: ${mid(late).toFixed(0)} ms in the middle, ${most(late).toFixed(0)} at most`);
  }
  if (part(2)) {
    looks = () => on([0], BLUE); await until('one', () => has([0])); await sleep(300);
    ok(patches() === PATCHES, `half transparent and empty places let the colour under them be seen: ${patches()}`);
    looks = () => on([0]); await sleep(300); ok(patches() === PATCHES.replace('0,55,56', '0,55,0').replace('0,0,255', '0,0,0').replace('12,12,255', '12,12,12'), `alone it stands on black: ${patches()}`);
  }
  if (part(3)) {
    // Listed before its time, then a cut; while others come and the sheet moves.
    const s = strips[1].id, show = (a, b) => ({ [`0/${s}`]: { Picture: { kind: 'stack', layers: [{ picture: scene(1), opacity: a }, { picture: scene(11), opacity: b }] } }, ...on([0], BLUE) });
    looks = () => show(1, 0); await until('before the cut', () => has([0, 1])); await sleep(1500); const from = heard.length;
    looks = () => show(0, 1); await sleep(1000); looks = () => ({ ...show(0, 1), ...on([2, 3, 4, 5, 10], BLUE) }); await until('more', () => has([2, 10])); await sleep(700); looks = () => ({ ...show(0, 1) }); await sleep(6500);
    const h = heard.slice(from), of = u => h.filter(x => x.u === u); let gap = 0, last = null;
    for (const x of of(0)) { const c = code(x.b); if (last && c === last.c) gap = Math.max(gap, x.t - last.t); else last = { c, t: x.t }; }
    ok([0, 1].every(u => of(u).every(x => code(x.b) > 0)), `a cut, and a sheet that changes three times: never empty in ${of(0).length + of(1).length} packets`); ok(gap < 400, `   the longest stand of a picture that was there: ${gap.toFixed(0)} ms`);
  }
  if (part(4)) {
    looks = () => on([0], BLUE); await until('moving', () => has([0])); await js('hold(true)'); await sleep(500); const n = code(lately(0).b), p = paints, pid = room.engine.pid; process.kill(pid);
    const back = await until('after the engine died', () => room.engine.pid !== pid && room.engine.state === 'up' && lately(0).t > now() - 50 && code(lately(0).b) === n); await sleep(200);
    ok(back > 0 && paints === p && code(lately(0).b) === n, `the engine is killed while nothing moves: the same image is back after ${back.toFixed(0)} ms, without a new paint`);
    await sleep(3000); ok(code(lately(0).b) === n, 'a page that has nothing new, and says so, is not silent'); await js('hold(false)');
  }
  if (part(5)) {
    await until('moving', () => has([0])); silent = true; const t = now(); await sleep(1700); ok(code(lately(0).b) > 0, 'a page that hangs: its last image stays'); await until('empty', () => code(lately(0).b) < 0);
    ok(now() - t < 2400 && patches() === Array(8).fill('0,0,255').join(' '), `   and after ${(now() - t).toFixed(0)} ms its layer is empty`); await sleep(50); ok(texts().some(x => /has stopped/.test(x)), `   ${texts().join(' | ')}`);
    silent = false; const b = await until('again', () => has([0])); ok(b < 300, `   back ${b.toFixed(0)} ms after it goes on`); await sleep(50); ok(!said.length, '   and nothing is said any more');
  }
  if (part(6)) {
    const old = win; old.webContents.forcefullyCrashRenderer(); await until('gone', () => dead); await sleep(300); ok(code(lately(0).b) > 0, 'its process is ended: the last image stays'); const t = now(); await new Promise(r => { win.webContents.once('did-finish-load', r); win.reload(); }); given = null; dead = false;
    let holes = 0; const from = heard.length; await until('a new one', () => { const l = lately(0); return l.t > t + 100 && given && code(l.b) > 0 && code(l.b) < 60; }); await sleep(500); holes = heard.slice(from).filter(x => x.u === 0 && code(x.b) < 0).length;
    ok(has([0]) && !holes, `   a new page is there ${(now() - t - 500).toFixed(0)} ms later, without a hole`);
  }
  run = false; await beat; ok(!told.length || part(4) || part(6), `nothing said by the engine${told.length ? `: ${told.join(' | ')}` : ''}`); await room.stop({ dark: false }); win.destroy(); sock.close(); console.log(bad ? `${bad} BAD` : 'ALL GOOD'); app.exit(bad ? 1 : 0);
}
