// *Person* alone in the project, in the real app, hidden: a made tracking program on 127.0.0.1 sends a floor, and each of two nodes keeps its visitor while the others come and go.
// The light of Place 0 is red, that of Place 1 green. No node People: that the sensor is heard at all is part of what is shown.
// node tests/interactive/tracking-person.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-person-'))), dir = path.join(tmp, 'Visitors'); let a = null, done = 0, ticking = null;
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) console.error(a.errors, a.log()); throw e; } done++; console.log(`ok  ${name}`); }

// ── the tracking program ──
const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
const W = 5.825, H = 3.125;
/** Who is on the floor, in metres of the sensor: each is two dots, as such a sensor sees legs. `key`: which dots are theirs. */
let there = [];
const frame = () => [msg('/SOL/specs/Scalex', W), msg('/SOL/specs/Scaley', H), ...[0, 1, 2].flatMap(key => {
  const who = there.find(p => p.key === key);
  return [-0.1, 0.1].flatMap((dx, k) => { const n = key * 2 + k; return [msg(`/SOL/blobs/blob${n}/id`, who ? n + 1 : 0, 'i'), ...who ? [msg(`/SOL/blobs/blob${n}/tx`, who.at[0] + dx), msg(`/SOL/blobs/blob${n}/ty`, who.at[1])] : []]; });
})];
const sock = dgram.createSocket('udp4'), freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
const first = { key: 0, at: [W / 4, H / 4] }, second = { key: 1, at: [-W / 4, H / 4] }, third = { key: 2, at: [W / 4, -H / 4] };

/** Where the light of one colour is, from 0 to 1 of the picture. Null: there is none. `c`: 0 red, 1 green. */
const light = c => a.page.evaluate(c => { const e = document.querySelector('[data-output="only"] canvas.preview'); if (!e?.width) return null; const g = new OffscreenCanvas(e.width, e.height).getContext('2d'); g.drawImage(e, 0, 0); const d = g.getImageData(0, 0, e.width, e.height).data; let n = 0, x = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i + c] > 120 && d[i + 1 - c] < 80) { n++; x += i / 4 % e.width; y += Math.floor(i / 4 / e.width); } return n ? [x / n / e.width, y / n / e.height] : null; }, c);
const at = (p, q) => q === null ? !p : p && Math.abs(p[0] - q[0]) < 0.04 && Math.abs(p[1] - q[1]) < 0.06;
const lit = async (what, red, green) => { await until(what, async () => at(await light(0), red) && at(await light(1), green), 15000).catch(async e => { throw new Error(`${e.message}: red ${await light(0)}, green ${await light(1)}`); }); if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `person-${done}.png`)); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), wire = (a, b) => ({ from: a.split('.'), to: b.split('.') });
  const part = (n, place, colour, y) => ({ [`person${n}`]: { use: 'artlux/person@1', at: [0, y], in: { Place: { value: place } } }, [`paint${n}`]: { use: 'artlux/fill-paint@1', at: [0, y + 300], in: { Colour: { value: colour } } }, [`spot${n}`]: { use: 'artlux/circle@1', at: [300, y], in: { Radius: { value: 90 } } } });
  const wires = n => [wire(`person${n}.At`, `spot${n}.At`), wire(`person${n}.Here`, `spot${n}.Enabled`), wire(`paint${n}.Paint`, `spot${n}.Paint`), wire(`spot${n}.Layer`, 'sheet.Layers')];
  const floor = { name: 'Floor', from: 'SOL', kind: 'people', screens: ['only'], place: { by: 'numbers', width: W, height: H, x: 0, y: 0, turn: 0, mirror: false } };
  for (const [f, t] of Object.entries(saveProject({ format: 1, name: 'Visitors', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { only: { kind: 'screen', name: 'Only', width: 1920, height: 1080 } }, areas: { floor } },
    root: { nodes: { ...part(1, 0, { r: 1, g: 0, b: 0 }, 0), ...part(2, 1, { r: 0, g: 1, b: 0 }, 600), sheet: { use: 'artlux/renderer-2d@1', at: [600, 0] }, out: { use: 'artlux/screen@1', at: [900, 0], set: { Output: 'only' } } }, wires: [...wires(1), ...wires(2), wire('sheet.Picture', 'out.Picture')] } }))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  ticking = setInterval(() => { for (const b of frame()) sock.send(b, port, '127.0.0.1'); }, 40);
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Visitors - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="only"] canvas.preview');

  await step('an empty floor: dark', async () => { await lit('dark', null, null); });
  await step('the first visitor has place 0', async () => { there = [first]; await lit('red', [0.75, 0.25], null); });
  await step('the second has place 1, and the first light stays with the first', async () => { there = [first, second]; await lit('both', [0.75, 0.25], [0.25, 0.25]); });
  await step('the first leaves: the second stays with their light, and place 0 is dark', async () => { there = [second]; await lit('green alone', null, [0.25, 0.25]); });
  await step('the next who comes takes place 0', async () => { there = [second, third]; await lit('both again', [0.75, 0.75], [0.25, 0.25]); });
  await step('everybody leaves: dark', async () => { there = []; await lit('dark again', null, null); });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
