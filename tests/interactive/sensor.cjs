// Real people in the piece, in the real app, hidden: a made tracking program on 127.0.0.1 sends a floor and a wall, two areas of the room lay them on two screens of 1920 x 1080 without a table, and light is where somebody stands.
// node tests/interactive/sensor.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-sensor-'))), dir = path.join(tmp, 'Room'); let a = null, done = 0, ticking = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** Where the light is on a screen, from 0 to 1. Null: it is dark. */
const light = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, x = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) { n++; x += i / 4 % c.width; y += Math.floor(i / 4 / c.width); } return n ? [x / n / c.width, y / n / c.height] : null; }, o);
const at = (p, q) => q === null ? !p : p && Math.abs(p[0] - q[0]) < 0.04 && Math.abs(p[1] - q[1]) < 0.06;
const lit = (what, left, right) => until(what, async () => at(await light('left'), left) && at(await light('right'), right), 15000);

// ── the tracking program ──
const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
/** One person on a surface: two dots, as such a sensor sees legs. */
const person = (s, w, h, slot, x, y) => [msg(`/${s}/specs/Scalex`, w), msg(`/${s}/specs/Scaley`, h), ...[-0.1, 0.1].flatMap((dx, k) => [msg(`/${s}/blobs/blob${slot + k}/id`, slot + k + 1, 'i'), msg(`/${s}/blobs/blob${slot + k}/tx`, x + dx), msg(`/${s}/blobs/blob${slot + k}/ty`, y)])];
const sock = dgram.createSocket('udp4');
const freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
let port = 0, sending = true;
const tick = () => { if (sending) for (const b of [...person('SOL', 6.4, 3.6, 0, 1.6, 0.9), ...person('MUR', 4, 2, 0, -1, 0)]) sock.send(b, port, '127.0.0.1'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = (a, b) => ({ from: a.split('.'), to: b.split('.') });
  const area = (name, from, screen, width, height) => ({ name, from, kind: 'people', screens: [screen], place: { by: 'numbers', width, height, x: 0, y: 0, turn: 0, mirror: false } });
  const part = (n, where, y) => ({ [`who${n}`]: { use: 'artlux/people@1', set: { Where: where }, at: [0, y] }, [`spots${n}`]: { use: 'artlux/circle@1', at: [300, y], in: { Radius: { value: 90 } } }, [`sheet${n}`]: { use: 'artlux/renderer-2d@1', at: [600, y] }, [`out${n}`]: { use: 'artlux/screen@1', at: [900, y], set: { Output: n === 1 ? 'left' : 'right' } } });
  const wires = n => [wire(`who${n}.Points`, `spots${n}.At`), wire(`spots${n}.Layer`, `sheet${n}.Layers`), wire(`sheet${n}.Picture`, `out${n}.Picture`)];
  fs.mkdirSync(dir, { recursive: true });
  const files = saveProject({ format: 1, name: 'Room', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: screen('Left'), right: screen('Right') }, areas: { floor: area('Floor', 'SOL', 'left', 6.4, 3.6), wall: area('Wall', 'MUR', 'right', 4, 2) } }, root: { nodes: { ...part(1, 'Floor', 0), ...part(2, 'Wall', 300) }, wires: [...wires(1), ...wires(2)] } });
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Room - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="right"] canvas.preview');
  const sentence = () => a.text('[data-fact="hears"]'), says = (what, re) => until(what, async () => re.test(await sentence() ?? ''), 15000);
  const doorPid = () => a.main.run(`electron.app.getAppMetrics().find(p => p.name === 'ArtLux Interactive sensors')?.pid ?? null`);

  await step('nothing is sent: dark, and the door is open in a process of its own', async () => { await a.button('Controls'); await a.see('.glass.floor'); await lit('dark', null, null); await until('the door', doorPid); });
  ticking = setInterval(tick, 40);
  await step('the floor on the left screen and the wall on the right one, each at its place', async () => { await lit('both', [0.75, 0.25], [0.25, 0.5]); await says('heard', /^The sensor is heard: Floor 1 person, Wall 1 person$/); await shot('s1-heard'); });
  await step('somebody on the simulated floor keeps the sensor away; taken away, it is heard again', async () => {
    const [x, y] = await a.page.evaluate(() => { const r = document.querySelector('.glass.floor').getBoundingClientRect(); return [r.left + r.width * 0.25, r.top + r.height * 0.5]; });
    await a.page.mouse.click(x, y); await says('simulated', /^Simulated people\. Take them away to hear the sensor\.$/); await until('the door closes', async () => !(await doorPid()), 15000); await shot('s2-simulated');
    await a.page.evaluate(() => [...document.querySelectorAll('.floor-tools button')].at(-1).click()); await lit('both again', [0.75, 0.25], [0.25, 0.5]);
  });
  await step('silence: both dark', async () => { sending = false; await lit('dark', null, null); await says('silent', /silent/); });
  await step('the process of the door is killed: the piece goes on, and hears again', async () => {
    sending = true; await lit('both', [0.75, 0.25], [0.25, 0.5]);
    const pid = await doorPid(); assert.ok(pid); await a.main.run(`process.kill(${pid})`);
    await until('another process', async () => { const p = await doorPid(); return p && p !== pid; }, 15000); await lit('both after the kill', [0.75, 0.25], [0.25, 0.5]);
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
