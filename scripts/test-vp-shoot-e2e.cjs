#!/usr/bin/env node
// VP-UX UX6 END TO END — SHOOT MODE, on the wire (plans/vp-ux.md §9's UX6 gate). The real app with the native engine and
// Art-Net out. A project holding a VP Stage only (never applied — it compiles itself on load): a tracked camera, two
// WORLD PRESETS (a red box, a blue box, in the same place), the outside view from a stage eye. Two LEDs: one samples
// the Stage's inner surface (the camera's picture), one its outer surface (the stage eye's).
//   1. Shoot mode from the UI: the panel replaces the browser; NO setup control is reachable (no New stage / Add camera /
//      Set stage origin / camera fields, the inspector is a lock note, no 3D handle);
//   2. a WORLD SWITCH over OSC (/artlux/vp/world Blue) reaches the wall — the inner LED turns blue on the wire; the time
//      from the datagram to the first blue Art-Net frame is reported against the 2-frame gate; then back by number (1);
//      and from the panel's own button;
//   3. EXPOSURE: inner −1 stop → the red LED reads 255 → ~188 (sRGB of half the light); outer −2 → ~137; Reset → 255;
//   4. FREEZE: frozen, the camera pans 90° and the LED stays red; unfrozen, it goes black (it follows again);
//   5. HIDE INNER says so on the status chip, and is refused with no outside view (not reachable here: there is one);
//   6. LEAVING (Esc) changes nothing on the wire; the setup comes back;
//   7. THE DP'S TABLET (show-control's remote, the VP tab — tabletExt / vpTablet): the snapshot carries the tab with the
//      presets; a world switch POSTed as the tablet does reaches the wall — timed against the same 2-frame gate; a
//      refused press (freeze while panned off tracking… here: a world that does not exist) comes back as a notice; and
//      the operator's Lock refuses the tablet (423) and the wall does not move;
//   8. RECORD TAKE: started over OSC, the camera sweeping a known pan, stopped from the tablet — REC on the status chip
//      meanwhile; then the take is in the project's list, its .vptake.jsonl and .csv are in <project>/assets/takes/,
//      every 50 Hz packet is in the file with no gap, the OpenTrackIO file beside them says the same pan in its own sign,
//      and the CSV's pan is the pan the tracker sent (the orientation
//      convention end to end). The timecode half is test:ltc's (the engine with a real LTC signal);
//   9. VP-K K7 — A GREEN-SCREEN STAGE: the Stage switched to Kind = green screen makes a Camera feed and a Key (the feed
//      over the camera view, the Stage's camera + screens); in Shoot mode the panel has the Key group; OSC
//      /artlux/vp/key/view matte · /ai 1 · /offscreen world and the tablet's Key group (AI off) write the Key's
//      settings; a take recorded now carries the key's settings in its header and in the project, and (K7-2) the key's
//      plate + matte as two MP4s + a frame index beside it; and (K7-3) Program out on with no card: the inspector says why.
//
//   node scripts/test-vp-shoot-e2e.cjs
// Scratch profile; kills only the app it started. Needs `npx electron-vite build` and the engine built.
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const dgram = require('node:dgram');
const { encode } = require('./lib/freed.cjs');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const EXE = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const CDP_PORT = process.env.ARTLUX_CDP_PORT || '9395';
const FREED = +(process.env.VP_SHOOT_FREED_PORT || 40174);
const ART = +(process.env.VP_SHOOT_ART_PORT || 6499);
const OSC_PORT = +(process.env.VP_SHOOT_OSC_PORT || 10017);
const TABLET_PORT = +(process.env.VP_SHOOT_TABLET_PORT || 8799);
const TOKEN = 'tok-vp-shoot-test';
const FPS = 60;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-shoot-e2e-'));
const PROFILE = path.join(WORK, 'profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

// ── OSC (scripts/lidar-emitter.cjs's encoder, with strings) ──
const pad = (s) => { const raw = Buffer.from(s, 'utf8'); const b = Buffer.alloc((Math.floor(raw.length / 4) + 1) * 4); raw.copy(b); return b; };
function osc(address, type, value) {
  if (!type) return Buffer.concat([pad(address), pad(',')]);
  if (type === 's') return Buffer.concat([pad(address), pad(',s'), pad(String(value))]);
  const arg = Buffer.alloc(4);
  if (type === 'i') arg.writeInt32BE(value | 0); else arg.writeFloatBE(value);
  return Buffer.concat([pad(address), pad(',' + type), arg]);
}

function boxGltf(file, rgb) {
  const pos = [], nrm = [], idx = [];
  const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
    [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  for (const [n, u, w] of faces) {
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) pos.push(0.5 * n[k] + 0.5 * a * u[k] + 0.5 * b * w[k]); nrm.push(...n); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const pb = Buffer.from(new Float32Array(pos).buffer), nb = Buffer.from(new Float32Array(nrm).buffer), ib = Buffer.from(new Uint16Array(idx).buffer);
  const buf = Buffer.concat([pb, nb, ib]);
  fs.writeFileSync(file, JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'box' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0, 0, 0, 1], metallicFactor: 0, roughnessFactor: 1 }, emissiveFactor: rgb }],
    buffers: [{ byteLength: buf.length, uri: 'data:application/octet-stream;base64,' + buf.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pb.length }, { buffer: 0, byteOffset: pb.length, byteLength: nb.length }, { buffer: 0, byteOffset: pb.length + nb.length, byteLength: ib.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' }, { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' }],
  }));
}

function project() {
  const red = path.join(WORK, 'red.gltf'), blue = path.join(WORK, 'blue.gltf');
  boxGltf(red, [1, 0, 0]); boxGltf(blue, [0, 0, 1]);
  const at = { position: { x: 0, y: 0, z: -2 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true };
  // The Stage's tiles (vpStage.managedRect): slot 0 x 0.02–0.32, slot 1 x 0.34–0.64; y 0.02, 0.3 × 720/1280 tall.
  const yc = 0.02 + 0.15 * 720 / 1280 - 0.002;
  const led = (id, x, start) => ({ id, name: id, surfaceId: id === 'fIn' ? 'stA-inner' : 'stA-outer', x, y: yc, width: 0.1, height: 0.004, rotation: 0, reverse: false, colorData: [],
    startAddress: start, ledCount: 1, universe: 0, colorOrder: 'RGB', channelsPerPixel: 3 });
  const file = path.join(WORK, 'vp-shoot.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [], fixtures: [led('fIn', 0.12, 1), led('fOut', 0.44, 4)], controllers: [], groups: [], scenes: [], cueBanks: [], globalBrightness: 1,
    scene3D: { models: [{ id: 'red-box', name: 'Red box', path: red, ...at }, { id: 'blue-box', name: 'Blue box', path: blue, ...at }],
      lightIntensity: 1, environment: false, exposure: 1, gridVisible: false, reflectiveFloor: false },
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: FREED }, axes: 'freed-zup', fovDeg: 50,
      sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1280, 720] } }], lenses: [],
      stages: [{ id: 'stA', name: 'Stage A', camera: 'cam1', screens: [], world: { models: ['red-box'], look: 'simple' },
        worlds: [{ id: 'wr', name: 'Red', models: ['red-box'] }, { id: 'wb', name: 'Blue', models: ['blue-box'] }],
        inner: { overscan: 0, feather: 0 }, outer: { mode: 'stageEye' }, managed: {} }] },
  }, null, 2));
  return file;
}

(async () => {
  fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: {
    outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: ART, broadcast: false, protocol: 'artnet', gamma: 1, fps: FPS,
    oscEnabled: true, oscListenPort: OSC_PORT, oscListenAddress: '', oscControlPrefix: '/artlux',
    plugins: { 'show-control': { enabled: true, port: TABLET_PORT } } } }));
  // A tablet already paired (show-control auth.ts's sidecar, in the SCRATCH profile): the test is the DP's tablet.
  fs.writeFileSync(path.join(PROFILE, 'showctl-devices.json'), JSON.stringify({ pin: '4321', devices: [{ token: TOKEN, name: 'DP tablet', pairedAt: Date.now() }] }));
  // The wire: every ArtDmx frame of universe 0, timestamped.
  const art = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let inner = null, outer = null, packets = 0;
  const watchers = new Set();
  art.on('message', (m) => {
    if (m.length < 24 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return;
    inner = [m[18], m[19], m[20]]; outer = [m[21], m[22], m[23]]; packets++;
    const t = performance.now();
    for (const w of watchers) w(t);
  });
  await new Promise((r) => art.bind(ART, '127.0.0.1', r));
  const out = dgram.createSocket('udp4');
  const fire = (address, type, value) => new Promise((r) => out.send(osc(address, type, value), OSC_PORT, '127.0.0.1', () => r(performance.now())));
  const fd = dgram.createSocket('udp4');
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_NVWARP_PRETEND: '1', ARTLUX_CDP_PORT: CDP_PORT };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project()}`], { env, stdio: ['ignore', log, log] });
  let pose = { pan: 0, tilt: 0 }, sending = true;
  (async () => { while (sending) { fd.send(encode({ camera: 1, roll: 0, x: 0, y: 0, z: 0, zoom: 0, focus: 0, ...pose }), FREED, '127.0.0.1'); await sleep(20); } })();
  const red = (c) => !!c && c[0] > 150 && c[1] < 40 && c[2] < 40;
  const blue = (c) => !!c && c[2] > 150 && c[0] < 40 && c[1] < 40;
  const black = (c) => !!c && c[0] < 20 && c[1] < 20 && c[2] < 20;
  const until = async (pred, ms, which = () => inner) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (pred(which())) return true; await sleep(30); } return pred(which()); };
  /** ms from `t0` to the first Art-Net frame whose inner LED passes `pred` (and how many frames went by). */
  const timeTo = (pred, t0, ms) => new Promise((res) => {
    let frames = 0;
    const w = (t) => { frames++; if (pred(inner)) { watchers.delete(w); res({ ms: t - t0, frames }); } };
    watchers.add(w);
    setTimeout(() => { watchers.delete(w); res(null); }, ms);
  });
  let browser = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    if (!page) throw new Error('no editor page');
    check(await until(red, 45000), 'the Stage compiles itself on load and the engine draws the Red world: the inner LED is red', `inner ${JSON.stringify(inner)}, ${packets} packets`);
    check(await until(red, 5000, () => outer), 'the stage eye sees it too: the outer LED is red', `outer ${JSON.stringify(outer)}`);
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button'))) break; await sleep(1000); }
    await page.evaluate(() => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === 'VP')?.click(); });
    await sleep(2000);
    const clickButton = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === l); b?.click(); return !!b; }, label);
    const hasButton = (label) => page.evaluate((l) => [...document.querySelectorAll('button')].some((x) => (x.textContent || '').trim() === l && x.offsetParent !== null), label);
    const text = () => page.evaluate(() => document.body.innerText);

    console.log('1. Shoot mode — nothing that sets the stage up');
    check(await hasButton('New stage') && await hasButton('Add camera'), 'before: the setup controls are there');
    check(await clickButton('Shoot mode'), 'enter Shoot mode from the VP browser');
    await sleep(800);
    check(await page.evaluate(() => !!document.querySelector('[data-vp-shoot-panel]')), 'the Shoot panel replaces the browser');
    const setup = [];
    for (const l of ['New stage', 'Add camera', 'Set stage origin from tracker now', 'Save as world preset', 'Measure delay']) if (await hasButton(l)) setup.push(l);
    check(setup.length === 0, 'no setup control is reachable', setup.join(', ') || 'none');
    check(/Setup is locked while the camera rolls/.test(await text()), 'the inspector is the lock note');
    check(JSON.stringify(await page.evaluate(() => (window.__artluxGizmos ? window.__artluxGizmos() : []))) === '[]', 'no 3D handle');

    console.log('2. world switch over OSC — on the wire');
    const fps = FPS, frame = 1000 / fps;
    let t0 = await fire('/artlux/vp/world', 's', 'Blue');
    let r = await timeTo(blue, t0, 5000);
    check(!!r, 'OSC /artlux/vp/world Blue: the inner LED turns blue', r ? `${r.ms.toFixed(0)} ms = ${(r.ms / frame).toFixed(1)} frames at ${fps} fps (${r.frames} Art-Net frames)` : `inner ${JSON.stringify(inner)}`);
    const firstMs = r?.ms;
    t0 = await fire('/artlux/vp/world', 'i', 1);
    r = await timeTo(red, t0, 5000);
    check(!!r, 'OSC /artlux/vp/world 1 (by number): back to red', r ? `${r.ms.toFixed(0)} ms = ${(r.ms / frame).toFixed(1)} frames` : '');
    const times = [];
    for (let i = 0; i < 4; i++) {
      await sleep(600);
      t0 = await fire('/artlux/vp/world', 's', i % 2 ? 'Red' : 'Blue');
      r = await timeTo(i % 2 ? red : blue, t0, 5000);
      if (r) times.push(r.ms);
    }
    times.sort((a, b) => a - b);
    const med = times[Math.floor(times.length / 2)];
    console.log(`    switches: ${times.map((t) => t.toFixed(0)).join(', ')} ms (first ${firstMs?.toFixed(0)} ms)`);
    check(times.length === 4 && med <= 2 * frame + 5, `a world switch reaches the wall within 2 frames (gate: ≤ ${(2 * frame).toFixed(1)} ms at ${fps} fps; median of 4)`, `median ${med?.toFixed(0)} ms = ${(med / frame).toFixed(1)} frames`);
    await until(blue, 2000);
    const clicked = await page.evaluate(() => { const b = document.querySelector('[data-vp-shoot-world="Red"]'); b?.click(); return !!b; });
    check(clicked && await until(red, 3000), 'the panel’s Red button switches back', `inner ${JSON.stringify(inner)}`);

    console.log('3. exposure');
    t0 = await fire('/artlux/vp/exposure/inner', 'f', -1);
    r = await timeTo((c) => !!c && c[0] < 230, t0, 3000);
    console.log(`    exposure change on the wire after ${r ? r.ms.toFixed(0) : '—'} ms (no world reload: the document path alone)`);
    check(await until((c) => !!c && Math.abs(c[0] - 188) <= 8 && c[1] < 30, 3000), 'inner −1 stop: 255 → ~188 (half the light, sRGB-encoded)', `inner ${JSON.stringify(inner)}`);
    await fire('/artlux/vp/exposure/outer', 'f', -2);
    check(await until((c) => !!c && Math.abs(c[0] - 137) <= 8 && c[1] < 30, 3000, () => outer), 'outer −2 stops: 255 → ~137, the inner untouched', `outer ${JSON.stringify(outer)}, inner ${JSON.stringify(inner)}`);
    await fire('/artlux/vp/exposure/reset');
    check(await until((c) => red(c) && c[0] > 245, 3000) && await until((c) => red(c) && c[0] > 245, 3000, () => outer), 'Reset: both back to 255', `inner ${JSON.stringify(inner)} outer ${JSON.stringify(outer)}`);
    const saved = await page.evaluate(() => window.__vpStages.doc().vp.stages[0]);
    check(!saved.inner.exposure && !saved.outer.exposure, 'and the Stage holds no exposure again');

    console.log('4. freeze');
    check(await clickButton('Freeze'), 'Freeze from the panel');
    await sleep(500);
    pose = { pan: 90, tilt: 0 };
    await sleep(1500);
    check(red(inner), 'frozen: the camera pans 90° and the wall holds the red box', `inner ${JSON.stringify(inner)}`);
    check(/FROZEN · Camera 1/.test(await text()), 'the status says FROZEN');
    await fire('/artlux/vp/freeze', 'i', 0);
    check(await until(black, 3000), 'unfrozen over OSC: the wall follows the camera again (black, panned away)', `inner ${JSON.stringify(inner)}`);
    pose = { pan: 0, tilt: 0 };
    await until(red, 3000);

    console.log('5. hide inner');
    await fire('/artlux/vp/hide', 'i', 1);
    await sleep(800);
    check(/INNER HIDDEN · Camera 1/.test(await text()) && await page.evaluate(() => document.querySelector('[data-vp-shoot="hide"]')?.getAttribute('aria-pressed') === 'true'), 'OSC /artlux/vp/hide 1: the panel and the status say the inner is hidden');
    await clickButton('▲ Inner hidden');
    await sleep(500);
    check(!/INNER HIDDEN/.test(await text()), 'shown again from the panel');

    console.log('6. leave');
    const before = JSON.stringify(inner);
    await page.keyboard.press('Escape');
    await sleep(800);
    check(!(await page.evaluate(() => !!document.querySelector('[data-vp-shoot-panel]'))) && await hasButton('New stage'), 'Esc leaves Shoot mode; the setup is back');
    check(JSON.stringify(inner) === before, 'and the wire did not change', `${before} → ${JSON.stringify(inner)}`);
    await fire('/artlux/vp/shoot', 'i', 1);
    await sleep(600);
    check(await page.evaluate(() => !!document.querySelector('[data-vp-shoot-panel]')), 'OSC /artlux/vp/shoot 1 enters it again');

    console.log('7. the DP\u2019s tablet');
    // The tablet's own stream, as the page opens it: the snapshot must carry the VP tab.
    const events = [];
    const sse = http.get(`http://127.0.0.1:${TABLET_PORT}/events?token=${TOKEN}`, (res) => {
      let buf = '';
      res.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); const m = /^data: (.*)$/m.exec(line); if (m) { try { events.push(JSON.parse(m[1])); } catch { /* */ } } } });
    });
    sse.on('error', () => { /* reported by the checks */ });
    const vpTab = () => { const snaps = events.filter((e) => e.t === 'snapshot'); const s = snaps[snaps.length - 1]; return s && (s.snapshot.ext || []).find((x) => x.id === 'vp'); };
    for (let i = 0; i < 40 && !vpTab(); i++) await sleep(250);
    const tab = vpTab();
    const worldCtl = tab && tab.groups.flatMap((g) => g.controls).find((c) => c.id === 'world');
    check(!!tab && tab.title === 'Virtual production', 'the tablet\u2019s snapshot carries the Virtual production tab', tab ? JSON.stringify(tab.groups[0].controls[0]) : `${events.length} events`);
    check(!!worldCtl && worldCtl.items.map((x) => x.label).join(',') === 'Red,Blue', 'with the two world presets', JSON.stringify(worldCtl && worldCtl.items));
    const post = (command) => new Promise((res) => {
      const body = JSON.stringify({ command });
      const t0 = performance.now();
      const rq = http.request({ host: '127.0.0.1', port: TABLET_PORT, path: '/command', method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}`, 'Content-Length': Buffer.byteLength(body) } },
        (r) => { r.resume(); r.on('end', () => res({ status: r.statusCode, t0 })); });
      rq.on('error', () => res({ status: 0, t0 })); rq.end(body);
    });
    await until(red, 3000);
    const ttimes = [];
    for (let i = 0; i < 4; i++) {
      await sleep(600);
      const want = i % 2 ? 'wr' : 'wb';
      const t0 = performance.now();
      const p = timeTo(i % 2 ? red : blue, t0, 5000);
      const r1 = await post({ kind: 'ext', section: 'vp', control: 'world', value: want });
      const r2 = await p;
      if (r1.status === 200 && r2) ttimes.push(r2.ms);
    }
    ttimes.sort((a, b) => a - b);
    const tmed = ttimes[Math.floor(ttimes.length / 2)];
    console.log(`    tablet switches: ${ttimes.map((t) => t.toFixed(0)).join(', ')} ms`);
    check(ttimes.length === 4 && tmed <= 2 * (1000 / FPS) + 5, `a world switch from the tablet reaches the wall within 2 frames (median of 4)`, `median ${tmed?.toFixed(0)} ms = ${(tmed / (1000 / FPS)).toFixed(1)} frames`);
    const ext = events.length;
    await post({ kind: 'ext', section: 'vp', control: 'world', value: 'Nowhere' });
    for (let i = 0; i < 20 && !events.slice(ext).some((e) => e.t === 'notice'); i++) await sleep(150);
    const notice = events.slice(ext).find((e) => e.t === 'notice');
    check(!!notice && /no world "Nowhere"/.test(notice.text), 'a refused press comes back to the tablet as a notice, with the reason', notice ? notice.text : 'no notice');
    await post({ kind: 'ext', section: 'vp', control: 'freeze', value: true });
    for (let i = 0; i < 20 && !/FROZEN/.test(JSON.stringify(vpTab() || {})); i++) await sleep(150);
    check(/FROZEN/.test(JSON.stringify(vpTab() || {})) && /FROZEN · Camera 1/.test(await text()), 'Freeze from the tablet: the tablet\u2019s tab and the operator\u2019s status both say FROZEN');
    await post({ kind: 'ext', section: 'vp', control: 'freeze', value: false });
    // The operator's Lock (the Show Control panel) refuses every remote — the tablet included.
    await page.evaluate(() => window.artlux.pluginSend('showctl:set-lock', true));
    await sleep(400);
    const before7 = JSON.stringify(inner);
    const locked = await post({ kind: 'ext', section: 'vp', control: 'world', value: 'wb' });
    await sleep(500);
    check(locked.status === 423 && JSON.stringify(inner) === before7, 'locked: the tablet is refused (423) and the wall does not move', `${locked.status}, ${before7} → ${JSON.stringify(inner)}`);
    await page.evaluate(() => window.artlux.pluginSend('showctl:set-lock', false));

    console.log('8. record take');
    await fire('/artlux/vp/record', 'i', 1);
    let recOn = false;
    for (let i = 0; i < 30 && !recOn; i++) { recOn = /● REC Stage A T1/.test(await text()); if (!recOn) await sleep(100); }
    check(recOn, 'OSC /artlux/vp/record 1: REC Stage A T1 on the status chip');
    const sent = [];
    for (let k = 0; k <= 100; k++) { pose = { pan: k * 0.2, tilt: 0 }; sent.push(pose.pan); await sleep(20); }   // a 0 → 20° sweep over ~2 s
    const sseRec = vpTab();
    const recCtl = sseRec && sseRec.groups.flatMap((g) => g.controls).find((c) => c.id === 'record');
    check(!!recCtl && recCtl.on === true, 'the tablet’s Record toggle reads on', JSON.stringify(recCtl));
    const stop = await post({ kind: 'ext', section: 'vp', control: 'record', value: false });
    let takes = [];
    for (let i = 0; i < 40 && !takes.length; i++) { takes = await page.evaluate(() => window.__vpStages.doc().vp.takes || []); if (!takes.length) await sleep(150); }
    const tk = takes[0];
    check(stop.status === 200 && !!tk && tk.name === 'Stage A T1', 'stopped from the tablet: the take is in the project', JSON.stringify(tk));
    const absTake = tk && path.join(WORK, tk.file), absCsv = tk && tk.csv && path.join(WORK, tk.csv);
    check(!!tk && tk.file === 'assets/takes/Stage_A_T1.vptake.jsonl' && fs.existsSync(absTake) && !!absCsv && fs.existsSync(absCsv), 'its files are in <project>/assets/takes/, stored relative (portable)', tk && `${tk.file} · ${tk.csv}`);
    if (tk && fs.existsSync(absTake)) {
      const lines = fs.readFileSync(absTake, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      const smp = lines.filter((l) => l.cam === 'cam1');
      const gaps = smp.slice(1).map((l, i) => l.t - smp[i].t);
      const maxGap = Math.max(...gaps), rate = smp.length / (smp[smp.length - 1].t || 1);
      check(rate > 45 && rate < 55 && maxGap < 0.06, 'every 50 Hz packet is in it, no gap', `${smp.length} samples, ${rate.toFixed(1)} Hz, longest gap ${(maxGap * 1000).toFixed(0)} ms`);
      check(lines[0].type === 'artluxVpTake' && lines[0].meta && lines[0].meta.cameras && lines[0].meta.cameras[0].fovDeg === 50 && lines[lines.length - 1].type === 'end', 'header with the camera’s settings, and the end line');
      check(tk.samples === smp.length && Math.abs(tk.secs - smp[smp.length - 1].t) < 0.01 && tk.tcIn === null, 'the list’s summary matches the file (no timecode input here: tc none)', `${tk.samples} / ${smp.length}, ${tk.secs} s`);
      const csvRows = fs.readFileSync(absCsv, 'utf8').trim().split('\n').filter((l) => !l.startsWith('#'));
      const hdr = csvRows[0].split(','), iP = hdr.indexOf('pan_deg'), iR = hdr.indexOf('raw_pan');
      const worst = Math.max(...csvRows.slice(1).map((r) => { const c = r.split(','); return Math.abs(Number(c[iP]) - Number(c[iR])); }));
      check(csvRows.length - 1 === smp.length && worst < 1e-3, 'the CSV: one row per sample, and its pan IS the pan the tracker sent (sign and all)', `${csvRows.length - 1} rows, worst |pan − raw pan| ${worst.toExponential(1)}°`);
      // OpenTrackIO beside it: one sample per take sample, Z up, and its pan is MINUS the sent pan (OpenTrackIO's + pan
      // turns left; FreeD's / ArtLux's turns right) — the camera turned the same way, said in the standard's signs.
      const absOtio = tk.otio && path.join(WORK, tk.otio);
      const otio = absOtio && fs.existsSync(absOtio) ? fs.readFileSync(absOtio, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
      const worstO = otio.length ? Math.max(...otio.map((o, i) => Math.abs(o.transforms[0].rotation.pan + smp[i].raw.pan))) : Infinity;
      check(tk.otio === 'assets/takes/Stage_A_T1.opentrackio.jsonl' && otio.length === smp.length && otio.every((o) => o.protocol.name === 'OpenTrackIO' && o.sourceNumber === 1) && worstO < 1e-3,
        'the OpenTrackIO file: one sample per take sample, its pan = −(the sent pan) (the standard’s + pan turns left)', `${otio.length} samples, worst ${worstO.toExponential(1)}°`);
      const pans = smp.map((l) => l.raw.pan);
      check(Math.min(...pans) <= 1 && Math.max(...pans) >= 19, 'the sweep is in it, 0 → 20°', `${Math.min(...pans)} … ${Math.max(...pans)}`);
    }
    // Polled: the chip repaints on the status tick, which may land just after the take reaches the project's list.
    let recGone = false; const tRec = Date.now();
    for (let i = 0; i < 30 && !recGone; i++) { recGone = !/● REC/.test(await text()); if (!recGone) await sleep(100); }
    check(recGone, 'REC is gone from the status chip', `${Date.now() - tRec} ms`);
    await page.keyboard.press('Escape');   // out of Shoot mode (entered over OSC in 6)
    await sleep(500);
    await page.evaluate(() => { [...document.querySelectorAll('[role="tab"], button')].find((x) => (x.textContent || '').trim() === 'Takes')?.click(); });
    let listed = false;
    for (let i = 0; i < 20 && !listed; i++) { listed = await page.evaluate(() => !!document.querySelector('[data-vp-take="Stage A T1"]')); if (!listed) await sleep(150); }
    check(listed && /2:0\d|0:02/.test(await page.evaluate(() => document.querySelector('[data-vp-take="Stage A T1"]')?.textContent || '')), 'the Takes tab lists it, with its length', await page.evaluate(() => document.querySelector('[data-vp-take="Stage A T1"]')?.textContent || 'not found'));
    // "Write the CSV and OpenTrackIO files again" (a take recorded before the export, a file deleted by hand): delete
    // both, press the row's button, both are back — made from the take file alone.
    if (tk && tk.otio && tk.csv) {
      const absO = path.join(WORK, tk.otio), absC = path.join(WORK, tk.csv);
      fs.rmSync(absO, { force: true }); fs.rmSync(absC, { force: true });
      await page.evaluate(() => document.querySelector('[data-vp-take="Stage A T1"] [title^="Write the CSV and OpenTrackIO"]')?.click());
      let back = false;
      for (let i = 0; i < 30 && !back; i++) { back = fs.existsSync(absO) && fs.existsSync(absC); if (!back) await sleep(100); }
      const n = back ? fs.readFileSync(absO, 'utf8').trim().split('\n').length : 0;
      check(back && n === tk.samples, 'Write again: the CSV and OpenTrackIO files are made again from the take file', `${n} samples`);
    }
    console.log('9. a green-screen Stage (K7)');
    {
      const st0 = await page.evaluate(() => window.__vpStages.doc().vp.stages[0]);
      await page.evaluate((s) => window.__vpStages.saveStage({ ...s, kind: 'greenscreen' }), st0);
      let g = null;
      for (let i = 0; i < 40; i++) {
        g = await page.evaluate(() => { const d = window.__vpStages.doc(); const s = d.vp.stages[0]; const by = (id) => d.surfaces.find((x) => x.id === id);
          return { s, feed: by(s.managed.feedSurface), key: by(s.managed.keySurface), outer: s.managed.outerSurface || null, eye: s.managed.eye || null }; });
        if (g.feed && g.key) break;
        await sleep(150);
      }
      const k = g && g.key && g.key.content.key;
      check(!!g && g.s.kind === 'greenscreen' && g.feed?.content.type === 'VP_SDI' && g.key?.content.type === 'VP_KEY' && k.plate === g.feed.id && k.background === g.s.managed.innerSurface && k.camera === g.s.camera,
        'Kind = green screen: a Camera feed and a Key are made (the feed over the camera view, the Stage camera)', JSON.stringify(k));
      check(!!g && !g.outer && !g.eye, 'and the stage eye + outside view are gone');
      await fire('/artlux/vp/shoot', 'i', 1);
      let keyUi = false;
      for (let i = 0; i < 20 && !keyUi; i++) { keyUi = await page.evaluate(() => !!document.querySelector('[data-vp-shoot-key]')); if (!keyUi) await sleep(150); }
      check(keyUi && !(await page.evaluate(() => !!document.querySelector('[data-vp-shoot="hide"]'))), 'Shoot mode shows the Key group (and no Hide inner)');
      const keyNow = () => page.evaluate((id) => window.__vpStages.doc().surfaces.find((x) => x.id === id)?.content.key || {}, g.key.id);
      await fire('/artlux/vp/key/view', 's', 'matte'); await fire('/artlux/vp/key/ai', 'i', 1); await fire('/artlux/vp/key/offscreen', 's', 'world');
      let kk = {};
      for (let i = 0; i < 20; i++) { kk = await keyNow(); if (kk.view === 'matte' && kk.assist === true && kk.garbage === 'world') break; await sleep(100); }
      check(kk.view === 'matte' && kk.assist === true && kk.garbage === 'world' && kk.plate === g.feed.id, 'OSC key/view matte, key/ai 1, key/offscreen world: written on the Key (its plate kept)', JSON.stringify({ view: kk.view, assist: kk.assist, garbage: kk.garbage }));
      let kg = null;
      for (let i = 0; i < 20 && !kg; i++) { const t = vpTab(); kg = t && t.groups.find((x) => x.title === 'Key'); if (!kg) await sleep(150); }
      check(!!kg && kg.controls.find((c) => c.id === 'keyai')?.on === true, 'the tablet has the Key group, AI on', kg ? JSON.stringify(kg.controls.map((c) => c.id)) : 'none');
      const off = await post({ kind: 'ext', section: 'vp', control: 'keyai', value: false });
      for (let i = 0; i < 20; i++) { kk = await keyNow(); if (kk.assist !== true) break; await sleep(100); }
      check(off.status === 200 && kk.assist !== true, 'AI off from the tablet', `${off.status}`);
      // K7-2: the made feed's DeckLink is not on this machine — its input switched to the test pattern (as an operator
      // would pick a source), so the key has pictures to record.
      await page.evaluate((id) => { const f = window.__vpStages.doc().surfaces.find((x) => x.id === id); window.__vpStages.upsertSurface({ ...f, content: { ...f.content, sdi: { input: 'pattern', w: 640, h: 360, fps: 25 } } }); }, g.feed.id);
      await sleep(1500);
      await fire('/artlux/vp/record', 'i', 1);
      await sleep(2500);
      await fire('/artlux/vp/record', 'i', 0);
      let t2 = null;
      for (let i = 0; i < 40 && !t2; i++) { t2 = (await page.evaluate(() => window.__vpStages.doc().vp.takes || [])).find((t) => t.name !== 'Stage A T1'); if (!t2) await sleep(150); }
      const head = t2 && fs.existsSync(path.join(WORK, t2.file)) ? JSON.parse(fs.readFileSync(path.join(WORK, t2.file), 'utf8').split('\n')[0]) : null;
      check(!!t2 && t2.key?.view === 'matte' && t2.key?.garbage === 'world' && !('screens' in (t2.key || {})) && head?.meta?.key?.garbage === 'world',
        'a take now carries the key’s settings (in the project and the file header; no meshes)', JSON.stringify({ take: t2, head: head && head.meta && head.meta.key }));
      const md = t2 && t2.media;
      const mabs = (f) => f && path.join(WORK, f);
      const big = (f) => !!f && fs.existsSync(mabs(f)) && fs.statSync(mabs(f)).size > 2000 && fs.readFileSync(mabs(f)).subarray(4, 8).toString() === 'ftyp';
      const lines = md && md.index && fs.existsSync(mabs(md.index)) ? fs.readFileSync(mabs(md.index), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
      check(!!md && big(md.plate) && big(md.matte) && md.frames > 30 && lines.length === md.frames && md.plate.startsWith('assets/takes/'),
        'K7-2: the take recorded the plate + matte — two MP4s and a frame index beside it, stored relative', JSON.stringify(md));
      check(!!md && md.dropped <= Math.max(1, md.frames * 0.05) && lines.every((l, i) => l.n === i && typeof l.tc === 'string'), 'every frame numbered with the plate’s timecode, (almost) none dropped', lines.length ? `${lines[0].tc} … ${lines[lines.length - 1].tc}, dropped ${md && md.dropped}` : 'no index');
      await page.keyboard.press('Escape');
      // K7-3 — PROGRAM OUT (SDI), the whole loop with no card: the Stage asks for it, the engine tries, and the Stage's
      // inspector says why it cannot (the DeckLink driver is not on this machine).
      await sleep(400);
      const st9 = await page.evaluate(() => window.__vpStages.doc().vp.stages[0]);
      await page.evaluate((s) => { window.__vpStages.saveStage({ ...s, programOut: {} }); window.__vpStages.selectStage(s.id); }, st9);
      let po = '';
      for (let i = 0; i < 60 && !/DeckLink/.test(po); i++) { po = await page.evaluate(() => document.querySelector('[data-vp-program-out-status]')?.textContent || ''); if (!/DeckLink/.test(po)) await sleep(150); }
      check(/DeckLink/.test(po) && await page.evaluate(() => !!document.querySelector('[data-vp-program-out]')), 'K7-3: Program out on — the engine tries the card and the Stage’s inspector says why it cannot', po);
    }
    pose = { pan: 0, tilt: 0 };
    sse.destroy();
  } catch (e) {
    fails++;
    console.log(`  FAIL  ${e && e.stack || e}`);
  } finally {
    sending = false;
    try { await browser?.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    try { art.close(); out.close(); fd.close(); } catch { /* closed */ }
    await sleep(800);
    if (fails) console.log(`  (app log: ${logf})`);
    else { try { fs.rmSync(WORK, { recursive: true, force: true }); } catch { /* a handle may linger */ } }
  }
  console.log(fails ? `\n${fails} FAILED` : '\nall ok');
  process.exit(fails ? 1 : 0);
})();
