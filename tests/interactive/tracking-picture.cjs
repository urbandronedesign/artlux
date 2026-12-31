// *TrackingPicture* in the real app, hidden: a made tracking program on 127.0.0.1 sends the floor and the wall of the room, and no node
// *People* is in the project. The floor is on a screen of 1920 x 1080 and on an LED strip, the wall on a second screen; a third one shows the
// floor with a picture Behind and with numbers, a fourth stands upright. The screens are asked for their pixels.
//   node tests/interactive/tracking-picture.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures at the size of the screens: give IX_CARD=1 with it.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-picture-'))), dir = path.join(tmp, 'Room'); let a = null, done = 0, ticking = null;
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED', ['floor', 'wall', 'behind']).catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-2000)); } throw e; } done++; console.log(`ok  ${name}`); }
const shot = async (name, outputs) => { if (!process.env.IX_SHOTS) return; fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); for (const o of outputs) { const u = await a.page.evaluate(o => document.querySelector(`[data-output="${o}"] canvas.preview`)?.toDataURL('image/png') ?? null, o); if (u) fs.writeFileSync(path.join(process.env.IX_SHOTS, `${name}-${o}.png`), Buffer.from(u.split(',')[1], 'base64')); } };
/** A screen: its size, the pixels that are not dark, their box, how many are white, and their colours as hues (in 36 parts). */
const seen = o => a.page.evaluate(o => {
  const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null;
  const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, hues = new Array(36).fill(0), boxes = [];
  let lit = 0, white = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gr = d[i + 1], b = d[i + 2], most = Math.max(r, gr, b), least = Math.min(r, gr, b);
    if (most < 110) continue; const x = i / 4 % c.width, y = Math.floor(i / 4 / c.width); lit++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    if (least > 200) { white++; continue; } if (most - least < 80) continue;
    const h = most === r ? ((gr - b) / (most - least) + 6) % 6 : most === gr ? (b - r) / (most - least) + 2 : (r - gr) / (most - least) + 4; const k = Math.floor(h * 6) % 36, q = boxes[k] ??= [x, y, x, y]; hues[k]++; q[0] = Math.min(q[0], x); q[1] = Math.min(q[1], y); q[2] = Math.max(q[2], x); q[3] = Math.max(q[3], y);
  }
  // Colours with a tail: what they cover is longer than a dot, which is 0.08 of the height across.
  const tails = boxes.filter(q => q && Math.max(q[2] - q[0], q[3] - q[1]) > 0.11 * c.height).length;
  return { w: c.width, h: c.height, lit, white, hues, tails, box: lit ? [x0, y0, x1 + 1, y1 + 1] : null };
}, o);
/** How many colours stand apart. */
const colours = hues => { const all = hues.reduce((s, v) => s + v, 0), on = hues.map(v => v > all * 0.04); let n = 0; on.forEach((v, i) => { if (v && !on[(i + 35) % 36]) n++; }); return n; };
/** The lights of the strip that are lit: their places from 0 to 1. */
const lamps = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="strip"] canvas.preview'); if (!c?.width) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, 1).data, out = []; for (let i = 0; i < c.width; i++) if (Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) > 80) out.push((i + 0.5) / c.width); return out; });

// ── the tracking program ──
const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
/** The room: both surfaces are as large as this, in metres. */
const W = 5.825, H = 3.125;
const specs = s => [msg(`/${s}/specs/Scalex`, W), msg(`/${s}/specs/Scaley`, H)];
const blob = (s, slot, at) => [msg(`/${s}/blobs/blob${slot}/id`, at ? slot + 1 : 0, 'i'), ...at ? [msg(`/${s}/blobs/blob${slot}/tx`, at[0]), msg(`/${s}/blobs/blob${slot}/ty`, at[1])] : []];
/** Who is there: a function of the time (s) that gives a place, in metres. Each person is two dots, as such a sensor sees legs; a hand is one. */
let floor = [], hands = [], sending = true, port = 0;
const sock = dgram.createSocket('udp4'), began = Date.now();
const freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
const tick = () => { if (!sending) return; const t = (Date.now() - began) / 1000, out = [...specs('MUR'), ...specs('SOL')];
  for (let k = 0; k < 2; k++) out.push(...blob('MUR', k, hands[k]?.(t)));
  for (let k = 0; k < 30; k++) { const p = floor[k]?.(t); for (const [i, dx] of [-0.1, 0.1].entries()) out.push(...blob('SOL', 2 * k + i, p && [p[0] + dx, p[1]])); }
  for (const b of out) sock.send(b, port, '127.0.0.1'); };
const stand = (x, y) => () => [x, y];
/** Round an oval of its own, at about 1.3 m/s. */
const walker = (k, of) => t => [(k / of - 0.5) * (W - 1.2) + 0.6 + 0.45 * Math.cos(t * 1.8 + k), (k % 2 ? -0.35 : 0.35) + 0.7 * Math.sin(t * 1.8 + k)];

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  const screen = (name, width = 1920, height = 1080) => ({ kind: 'screen', name, width, height }), wire = (a, b) => ({ from: a.split('.'), to: b.split('.') });
  const area = (name, from, kind, screens) => ({ name, from, kind, screens, place: { by: 'numbers', width: W, height: H, x: 0, y: 0, turn: 0, mirror: false } });
  const picture = (set, y, more) => ({ use: 'artlux/tracking-picture@1', set: { Size: 'As the screen', ...set }, at: [300, y], ...more }), out = (Output, y) => ({ use: 'artlux/screen@1', at: [900, y], set: { Output } });
  const project = { format: 1, name: 'Room', blocks: {}, pucks: {}, channels: {}, room: { format: 1,
    outputs: { floor: screen('Floor'), wall: screen('Wall'), behind: screen('With a picture behind'), upright: screen('Upright', 1080, 1920), strip: { kind: 'strip', name: 'Strip', count: 100, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } },
    areas: { floor: area('Floor', 'SOL', 'people', ['floor']), wall: area('Wall', 'MUR', 'touch', ['wall']) } },
    root: { nodes: { onFloor: picture({}, 0), floor: out('floor', 0), lamps: { use: 'artlux/led-strip@1', at: [900, 200], set: { Output: 'strip', From: { x: 0, y: 0.25 }, To: { x: 1, y: 0.25 }, Width: 0.01 } },
      onWall: picture({ Where: 'Wall' }, 400), wall: out('wall', 400), image: { use: 'artlux/image-file@1', at: [0, 800], set: { File: 'assets/hills.jpg' } }, both: picture({ Numbers: true }, 800), behind: out('behind', 800), tall: picture({}, 1200), upright: out('upright', 1200) },
      wires: [wire('onFloor.Picture', 'floor.Picture'), wire('onFloor.Picture', 'lamps.Picture'), wire('onWall.Picture', 'wall.Picture'), wire('image.Picture', 'both.Behind'), wire('both.Picture', 'behind.Picture'), wire('tall.Picture', 'upright.Picture')] } };
  for (const [f, t] of Object.entries(saveProject(project))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/hills.jpg'), path.join(dir, 'assets/hills.jpg'));

  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/^Room - /, 20000); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="upright"] canvas.preview');
  // Pictures to keep are taken at the size of the screens of the room: only the card (IX_CARD=1) keeps up with such a window.
  if (process.env.IX_SHOTS) await a.page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1920 / 442 });
  ticking = setInterval(tick, 33);
  const settled = async (what, f, ms = 30000) => until(what, async () => { const s = await f(); return s ?? false; }, ms);

  await step('nobody: nothing on the floor, the wall or the strip; Behind is there', async () => {
    await settled('drawn', async () => { const s = await seen('behind'); return s && s.lit > s.w * s.h * 0.2 ? s : null; });
    for (const o of ['floor', 'wall', 'upright']) assert.equal((await seen(o)).lit, 0, o);
    assert.deepEqual(await lamps(), []);
  });
  await step('one who stands: a disc of 40 of 1000 at their place, on the strip too, and round on an upright screen', async () => {
    // 233 of 1000 to the right of the middle: the upright screen, 562 wide, holds it too.
    floor = [stand(W / 8, H / 4)];
    let last = null;
    const s = await settled('the dot', async () => { const s = await seen('floor'); return s.lit && !s.white && String(s.box) === String(last) ? s : (last = s.box, null); });
    const [x0, y0, x1, y1] = s.box, across = 0.08 * s.h;
    assert.ok(Math.abs((x0 + x1) / 2 / s.w - 0.625) < 0.01 && Math.abs((y0 + y1) / 2 / s.h - 0.25) < 0.015, `place ${s.box} of ${s.w} x ${s.h}`);
    // The soft edge ends at the radius, so what is bright is a little less than twice the radius across.
    assert.ok(Math.abs(x1 - x0 - 0.96 * across) < 2.5 && Math.abs(y1 - y0 - 0.96 * across) < 2.5, `size ${x1 - x0} x ${y1 - y0}, expected ${across}`);
    assert.equal(colours(s.hues), 1, `${s.hues}`); assert.equal(s.white, 0, 'no arrow while standing');
    const u = await seen('upright'); assert.ok(u.h > u.w, `${u.w} x ${u.h}`); const [a0, b0, a1, b1] = u.box;
    assert.ok(Math.abs(a1 - a0 - 0.96 * 0.08 * u.h) < 2.5 && Math.abs(b1 - b0 - 0.96 * 0.08 * u.h) < 2.5, `upright ${u.box} of ${u.w} x ${u.h}`);
    const l = await settled('the strip', async () => { const l = await lamps(); return l.length ? l : null; });
    assert.ok(Math.abs((l[0] + l.at(-1)) / 2 - 0.625) < 0.02, `lamps ${l}`);
    await shot('1-one-standing', ['floor', 'upright']);
  });
  await step('five walk: five colours, arrows, tails', async () => {
    floor = [0, 1, 2, 3, 4].map(k => walker(k, 5));
    const s = await settled('five', async () => { const s = await seen('floor'); 
      // Each of the five has a tail, not only the first.
      return colours(s.hues) === 5 && s.tails >= 5 && s.white > 0 ? s : null; });
    await shot('2-five-walking', ['floor']); await shot('3-behind-numbers', ['behind']);
    const b = await seen('behind'); assert.ok(b.white > 0 && b.lit > b.w * b.h * 0.2, 'numbers and the picture behind');
  });
  await step('they stop: the tails are gone after their time, five discs stay', async () => {
    floor = [0, 1, 2, 3, 4].map(k => stand((k / 5 - 0.5) * (W - 1.2) + 0.6, k % 2 ? -0.6 : 0.6));
    await settled('five discs and no tail', async () => { const s = await seen('floor'), disc = Math.PI * (0.038 * s.h) ** 2; return !s.white && Math.abs(s.lit - 5 * disc) < disc ? true : null; });
  });
  await step('two hands on the wall: two dots without arrows, and the floor is not touched', async () => {
    floor = []; hands = [t => [-1.4 + 0.5 * Math.cos(t * 2), 0.5 * Math.sin(t * 2)], t => [1.4 + 0.5 * Math.sin(t * 2), 0.5 * Math.cos(t * 2)]];
    const s = await settled('two', async () => { const s = await seen('wall'); return colours(s.hues) === 2 ? s : null; });
    assert.equal(s.white, 0, 'no arrows for hands'); await shot('4-two-hands', ['wall']);
    await settled('the floor is empty', async () => (await seen('floor')).lit === 0 ? true : null);
  });
  await step('all away, and then a silent sensor: nothing', async () => {
    hands = []; await settled('empty', async () => (await seen('wall')).lit === 0 ? true : null);
    floor = [stand(0, 0)]; await settled('there', async () => (await seen('floor')).lit ? true : null); sending = false;
    await settled('gone', async () => (await seen('floor')).lit === 0 ? true : null);
    assert.deepEqual(await lamps(), []);
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
