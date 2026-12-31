// *TriggerZone* alone, in the real app, hidden: no node People and no wire to the sensor. A made tracking program on 127.0.0.1 sends a person on the
// floor and a hand on the wall. Each zone lights a disc on its screen. On the page *Sensor* the zones are drawn, filled, pulled, and made with + Zone.
// node tests/interactive/tracking-zone.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-zone-'))), dir = path.join(tmp, 'Zones'); let a = null, done = 0, ticking = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** The page at the two sizes that are looked at. */
const pictures = async name => { if (!process.env.IX_SHOTS) return;
  for (const [width, height] of [[1440, 900], [1280, 720]]) { await a.page.setViewport({ width, height }); await wait(800); await shot(`${name}-${width}x${height}`); }
  await a.page.setViewport(null); await wait(500); };
/** A screen is lit or it is dark. */
const light = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) return true; return false; }, o);
const lit = (what, left, right) => until(what, async () => await light('left') === left && await light('right') === right, 15000);

// ── the tracking program ──
const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
/** The room: both surfaces are as large as this, in metres. */
const W = 5.825, H = 3.125;
/** One person on the floor: two dots, as such a sensor sees legs. One hand on the wall: one dot. Null: nobody. */
const person = at => [msg('/SOL/specs/Scalex', W), msg('/SOL/specs/Scaley', H), ...[-0.1, 0.1].flatMap((dx, k) => [msg(`/SOL/blobs/blob${k}/id`, at ? k + 1 : 0, 'i'), ...at ? [msg(`/SOL/blobs/blob${k}/tx`, at[0] + dx), msg(`/SOL/blobs/blob${k}/ty`, at[1])] : []])];
const hand = at => [msg('/MUR/specs/Scalex', W), msg('/MUR/specs/Scaley', H), msg('/MUR/blobs/blob0/id', at ? 1 : 0, 'i'), ...at ? [msg('/MUR/blobs/blob0/tx', at[0]), msg('/MUR/blobs/blob0/ty', at[1])] : []];
const sock = dgram.createSocket('udp4');
const freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
let port = 0, stands = null, presses = null;
const tick = () => { for (const b of [...hand(presses), ...person(stands)]) sock.send(b, port, '127.0.0.1'); };
/** The middle of the floor, and a place well beside the zone there. */
const MIDDLE = [0, 0], AWAY = [W / 3, 0];
/** In the zone of the wall, which is left of its middle, and beside it. */
const IN = [-W / 4, 0], BESIDE = [W / 4, 0];

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { openProject, saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  const screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = (x, y) => ({ from: x.split('.'), to: y.split('.') });
  const area = (name, kind, from, to) => ({ name, kind, from, screens: [to], place: { by: 'numbers', width: W, height: H, x: 0, y: 0, turn: 0, mirror: false } });
  // A zone, a disc that it switches on, and the screen of its area.
  const part = (n, zone, output, y) => ({ [`zone${n}`]: { use: 'artlux/trigger-zone@1', name: zone.name, at: [0, y], set: zone.set, in: zone.in }, [`disc${n}`]: { use: 'artlux/circle@1', at: [300, y], in: { Radius: { value: 90 } } }, [`sheet${n}`]: { use: 'artlux/renderer-2d@1', at: [600, y] }, [`out${n}`]: { use: 'artlux/screen@1', at: [900, y], set: { Output: output } } });
  const wires = n => [wire(`zone${n}.Inside`, `disc${n}.Enabled`), wire(`disc${n}.Layer`, `sheet${n}.Layers`), wire(`sheet${n}.Picture`, `out${n}.Picture`)];
  const write = (to, files) => { for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.writeFileSync(path.join(to, f), t); } };
  write(dir, saveProject({ format: 1, name: 'Zones', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: screen('Left'), right: screen('Right') }, areas: { floor: area('Floor', 'people', 'SOL', 'left'), wall: area('Wall', 'touch', 'MUR', 'right') } },
    root: { nodes: { ...part(1, { name: 'Stand here', set: {}, in: {} }, 'left', 0), ...part(2, { name: 'Hand here', set: { Where: 'Wall', Shape: 'Circle' }, in: { At: { value: { x: -444, y: 0 } } } }, 'right', 400) }, wires: [...wires(1), ...wires(2)] } }));
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Zones - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="right"] canvas.preview');
  const read = () => { const r = openProject(Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile() && !e.name.endsWith('.tmp') && !e.name.startsWith('.')).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replace(/\\/g, '/'), fs.readFileSync(f, 'utf8')]; }))); assert.ok(r.ok, r.reason); return r.project; };
  const saved = async (what, f) => { await a.menu('save'); await until(what, async () => f(read()), 15000); };
  const view = () => a.page.evaluate(() => { const e = document.querySelector('.sensor-page .sx-view'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), [s, x, y] = e.dataset.view.split(' ').map(Number); return { s, x: r.left + x, y: r.top + y }; });
  /** What is drawn: name, middle, width, height, filled. */
  const drawn = () => a.page.evaluate(() => JSON.parse(document.querySelector('.sensor-page .sx-view')?.dataset.zones ?? '[]'));
  const shows = (what, want) => until(what, async () => JSON.stringify(await drawn()) === JSON.stringify(want), 15000).catch(async e => { throw new Error(`${e.message}: ${JSON.stringify(await drawn())}`); });
  const doorPid = () => a.main.run(`electron.app.getAppMetrics().find(p => p.name === 'ArtLux Interactive sensors')?.pid ?? null`);
  /** Metres of the sensor in one unit of the picture, across: the area lays 1000 * 16 / 9 units onto its width. */
  const across = W / (1000 * 16 / 9);
  const pull = async (from, to) => { await a.page.mouse.move(...from); await a.page.mouse.down(); await a.page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await a.page.mouse.move(...to, { steps: 4 }); await a.page.mouse.up(); };

  await step('a project with TriggerZone alone opens the door of the sensor', async () => { ticking = setInterval(tick, 40); await until('the door', doorPid, 15000); await wait(1500); await lit('nobody: both screens dark', false, false); });
  await step('somebody in the middle of the floor lights the floor screen, and nothing on the wall', async () => {
    stands = AWAY; await wait(1500); await lit('beside the zone', false, false);
    stands = MIDDLE; await lit('in the zone', true, false);
    stands = AWAY; await lit('gone again', false, false);
  });
  await step('a hand in the zone of the wall lights the wall screen, and nothing on the floor', async () => {
    presses = BESIDE; await wait(1500); await lit('a hand beside the zone', false, false);
    presses = IN; await lit('a hand in the zone', false, true);
    presses = null; await lit('no hand', false, false);
  });
  await step('the page Sensor draws each zone on its area with its name, and fills it while somebody is inside', async () => {
    await a.button('Sensor'); await a.see('.sensor-page [data-surface="SOL"]');
    await shows('the zone of the floor alone, empty', [['Stand here', 0, 0, 400, 400, 0]]);
    stands = MIDDLE; await shows('filled', [['Stand here', 0, 0, 400, 400, 1]]); await view(); await pictures('floor-inside');
    await a.button('Wall'); presses = BESIDE; await shows('the zone of the wall alone', [['Hand here', -444, 0, 400, 400, 0]]);
    presses = IN; await shows('filled by a hand', [['Hand here', -444, 0, 400, 400, 1]]); await view(); await pictures('wall-inside');
    presses = null; await a.button('Floor'); stands = null; await shows('empty', [['Stand here', 0, 0, 400, 400, 0]]);
  });
  const zone = () => read().root.nodes.zone1;
  await step('a zone is moved and sized with the mouse, one undo for each pull', async () => {
    await wait(300); let v = await view();
    await pull([v.x, v.y], [v.x + 60, v.y]);
    const by = 60 / v.s / across;
    await saved('moved', () => Math.abs((zone().in?.At?.value.x ?? 0) - by) < 4);
    await a.menu('undo'); await saved('one undo', () => !zone().in?.At && !zone().in?.Width); await shows('back', [['Stand here', 0, 0, 400, 400, 0]]);
    v = await view(); const edge = v.x + 200 * across * v.s;
    await pull([edge, v.y], [edge + 40, v.y]);
    const wide = 400 + 2 * 40 / v.s / across;
    await saved('wider', () => Math.abs((zone().in?.Width?.value ?? 0) - wide) < 6); assert.equal(zone().in.Height.value, 400, 'the other side stays');
    await a.menu('undo'); await saved('one undo of the size', () => !zone().in?.Width);
  });
  const added = () => Object.values(read().root.nodes).filter(n => n.use === 'artlux/trigger-zone@1' && !['Stand here', 'Hand here'].includes(n.name));
  await step('+ Zone puts one on the canvas, on the floor, in the middle, and it is drawn at once', async () => {
    await a.button('+ Zone'); await shows('drawn', [['Stand here', 0, 0, 400, 400, 0], ['Zone', 0, 0, 400, 400, 0]]);
    await saved('the node', () => added().length === 1); assert.deepEqual([added()[0].name, added()[0].set?.Where ?? ''], ['Zone', '']);
    await a.menu('undo'); await saved('one undo', () => !added().length); await shows('gone', [['Stand here', 0, 0, 400, 400, 0]]);
  });
  await step('+ Zone on the wall names the wall', async () => {
    await a.button('Wall'); await shows('the wall', [['Hand here', -444, 0, 400, 400, 0]]);
    await a.button('+ Zone'); await shows('drawn on the wall', [['Hand here', -444, 0, 400, 400, 0], ['Zone', 0, 0, 400, 400, 0]]);
    await saved('the node', () => added().length === 1); assert.equal(added()[0].set.Where, 'Wall');
    await view(); await pictures('wall-plus-zone');
    await a.button('Floor'); await shows('not on the floor', [['Stand here', 0, 0, 400, 400, 0]]);
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
