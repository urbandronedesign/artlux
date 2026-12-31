// *Hands* alone in a project, in the real app, hidden: no node *People*, no touch node. A made tracking program on 127.0.0.1 sends the two surfaces of the room,
// and a light stands on the wall screen where each hand is. Whoever walks on the floor is no hand.
// node tests/interactive/tracking-hands.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-hands-'))), dir = path.join(tmp, 'Hands'); let a = null, done = 0, ticking = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('hands-FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** The middles of the lights on the screen, each from 0 to 1, left first. Lights of this walk never stand above each other. */
const lights = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, cols = new Array(c.width).fill(0), rows = new Array(c.width).fill(0);
  for (let i = 0; i < d.length; i += 4) if (d[i] > 120) { const x = i / 4 % c.width; cols[x]++; rows[x] += Math.floor(i / 4 / c.width); }
  const out = []; let n = 0, x = 0, y = 0; for (let k = 0; k <= c.width; k++) { if (cols[k]) { n += cols[k]; x += k * cols[k]; y += rows[k]; } else if (n) { out.push([x / n / c.width, y / n / c.height]); n = x = y = 0; } } return out; });
const lit = (what, ...want) => until(what, async () => { const l = await lights(); return l && l.length === want.length && want.every((q, i) => Math.abs(l[i][0] - q[0]) < 0.04 && Math.abs(l[i][1] - q[1]) < 0.06); }, 15000).catch(async e => { throw new Error(`${e.message}: ${JSON.stringify(await lights())}`); });

const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
/** The dots of a surface, each in its own slot. An empty slot says that it is empty. */
const surface = (s, w, h, dots) => [msg(`/${s}/specs/Scalex`, w), msg(`/${s}/specs/Scaley`, h), ...[0, 1].flatMap(k => (dots[k] ? [msg(`/${s}/blobs/blob${k}/id`, k + 1, 'i'), msg(`/${s}/blobs/blob${k}/tx`, dots[k][0]), msg(`/${s}/blobs/blob${k}/ty`, dots[k][1])] : [msg(`/${s}/blobs/blob${k}/id`, 0, 'i')]))];
const sock = dgram.createSocket('udp4');
const freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
/** Metres. The hands on the wall, from its middle, y up; and two legs of somebody on the floor. */
const W = 5.825, H = 3.125;
let port = 0, hands = [];
const tick = () => { for (const b of [...surface('MUR', W, H, hands), ...surface('SOL', W, H, [[-0.1, 0], [0.1, 0]])]) sock.send(b, port, '127.0.0.1'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), wire = (x, y) => ({ from: x.split('.'), to: y.split('.') });
  const wall = { name: 'Wall', from: 'MUR', kind: 'touch', screens: ['wall'], place: { by: 'numbers', width: W, height: H, x: 0, y: 0, turn: 0, mirror: false } };
  const files = saveProject({ format: 1, name: 'Hands', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, areas: { wall } },
    root: { nodes: { who: { use: 'artlux/hands@1', at: [0, 0] }, spots: { use: 'artlux/circle@1', at: [300, 0], in: { Radius: { value: 80 } } }, sheet: { use: 'artlux/renderer-2d@1', at: [600, 0] }, out: { use: 'artlux/screen@1', at: [900, 0], set: { Output: 'wall' } } },
      wires: [wire('who.Points', 'spots.At'), wire('spots.Layer', 'sheet.Layers'), wire('sheet.Picture', 'out.Picture')] } });
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Hands - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview');
  const doorPid = () => a.main.run(`electron.app.getAppMetrics().find(p => p.name === 'ArtLux Interactive sensors')?.pid ?? null`);
  await step('no hand yet is no fault: it is said on the node, and not under To look at', async () => {
    const sign = () => a.page.evaluate(() => { const s = document.querySelector('.n[data-n="who"] .sign'); return s && `${s.className} ${s.title}`; });
    await until('the word on the node', async () => /warning.*no hand is on the wall yet/.test(await sign() ?? ''), 15000); await a.see('.side .insp'); await shot('hands-quiet');
    assert.doesNotMatch(await a.page.evaluate(() => document.querySelector('.side .insp').innerText), /To look at|no hand/i);
  });
  await step('a project with Hands alone opens the door to the sensor', async () => { await until('the door', doorPid, 15000); ticking = setInterval(tick, 40); await lit('nobody: dark, also with somebody on the floor'); });
  await step('a hand: a light where it is', async () => { hands = [[-W / 4, H / 4]]; await lit('one hand', [0.25, 0.25]); });
  await step('two hands, two lights', async () => { hands = [[-W / 4, H / 4], [W / 4, -H / 4]]; await lit('two hands', [0.25, 0.25], [0.75, 0.75]); await shot('hands-two'); });
  await step('one goes, the other stays; then none', async () => { hands = [null, [W / 4, -H / 4]]; await lit('one left', [0.75, 0.75]); hands = []; await lit('dark again'); });
  // A help never hears the sensor: there the mouse on the wall is the hand.
  await step('the help of Hands opens over the work, and a press on its wall is a hand', async () => {
    await a.page.click('.n[data-n="who"] > .h .nm'); await a.page.keyboard.press('F1'); const glass = '.helpbox svg[data-screen="wall"]'; await a.see(glass);
    const bright = () => a.page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.helpbox canvas')].map(c => { if (!c.width) return 0; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) n++; return n; })));
    await wait(1000); await shot('hands-help'); assert.equal(await bright(), 0, 'nobody before the press');
    const [x, y] = await a.page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width * 0.3, r.y + r.height * 0.4]; }, glass);
    await a.page.mouse.move(x, y); await a.page.mouse.down(); await until('a light', async () => await bright() > 0, 15000); await shot('hands-help-pressed');
    await a.page.mouse.up(); await until('dark again', async () => await bright() === 0, 15000);
  });
  await step('the help of the arrows: they walk', async () => {
    await a.button('All help'); const sel = '[data-help="how:arrow-walks"]'; await a.see(sel); await a.page.evaluate(q => document.querySelector(q).click(), sel); await a.see('.helpbox .floor, .helpbox .glass'); await wait(3000); await shot('arrows-help');
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
