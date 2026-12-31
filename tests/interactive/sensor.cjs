// Real people in the piece, in the real app, hidden: a made tracking program on 127.0.0.1 sends the two surfaces of the room, the wall first. The page *Sensor* lays them on two screens of 1920 x 1080 without a table, and light is where somebody stands.
// node tests/interactive/sensor.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-sensor-'))), dir = path.join(tmp, 'Room'); let a = null, done = 0, ticking = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** The page at the two sizes that are looked at. */
const pictures = async name => { if (!process.env.IX_SHOTS) return;
  for (const [width, height] of [[1440, 900], [1280, 720]]) { await a.page.setViewport({ width, height }); await wait(800); await shot(`${name}-${width}x${height}`); }
  await a.page.setViewport(null); await wait(500); };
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
/** One hand on the wall: one dot. */
const hand = (s, w, h, x, y) => [msg(`/${s}/specs/Scalex`, w), msg(`/${s}/specs/Scaley`, h), msg(`/${s}/blobs/blob0/id`, 1, 'i'), msg(`/${s}/blobs/blob0/tx`, x), msg(`/${s}/blobs/blob0/ty`, y)];
/** The room: both surfaces are as large as this, in metres. */
const W = 5.825, H = 3.125;
/** Where the one person on the floor stands, in metres of the sensor. */
let stands = [W / 4, H / 4];
const tick = () => { if (sending) for (const b of [...hand('MUR', W, H, -W / 4, 0), ...person('SOL', W, H, 0, ...stands)]) sock.send(b, port, '127.0.0.1'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = (a, b) => ({ from: a.split('.'), to: b.split('.') });
  const part = (n, where, y) => ({ [`who${n}`]: { use: 'artlux/people@1', set: { Where: where }, at: [0, y] }, [`spots${n}`]: { use: 'artlux/circle@1', at: [300, y], in: { Radius: { value: 90 } } }, [`sheet${n}`]: { use: 'artlux/renderer-2d@1', at: [600, y] }, [`out${n}`]: { use: 'artlux/screen@1', at: [900, y], set: { Output: n === 1 ? 'left' : 'right' } } });
  const wires = n => [wire(`who${n}.Points`, `spots${n}.At`), wire(`spots${n}.Layer`, `sheet${n}.Layers`), wire(`sheet${n}.Picture`, `out${n}.Picture`)];
  fs.mkdirSync(dir, { recursive: true });
  const zone = { hit: { use: 'artlux/hit-zone@1', at: [300, 600], in: { 'Zone At': { value: { x: 0, y: 0 } }, Width: { value: 300 } } } };
  const files = saveProject({ format: 1, name: 'Room', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: screen('Left'), right: screen('Right') } }, root: { nodes: { ...part(1, 'Floor', 0), ...part(2, 'Wall', 300), ...zone }, wires: [...wires(1), ...wires(2), wire('who1.Points', 'hit.Points')] } });
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Room - /).catch(async e => { throw new Error(`${e.message} ${await a.title()} ${a.errors} ${a.log()} ${await a.text("dialog[open]")}`); }); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="right"] canvas.preview');
  const sentence = () => a.text('[data-fact="hears"]'), says = (what, re) => until(what, async () => re.test(await sentence() ?? ''), 15000);
  const { openProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  const read = () => { const r = openProject(Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile() && !e.name.endsWith('.tmp') && !e.name.startsWith('.')).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replace(/\\/g, '/'), fs.readFileSync(f, 'utf8')]; }))); assert.ok(r.ok, r.reason); return r.project; };
  const saved = async (what, f) => { await a.menu('save'); await until(what, async () => f(read()), 15000); };
  const view = () => a.page.evaluate(() => { const e = document.querySelector('.sensor-page .sx-view'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), [s, x, y] = e.dataset.view.split(' ').map(Number); return { s, x: r.left + x, y: r.top + y, people: Number(e.dataset.people) }; });
  /** The test pictures that the app holds for its screens. */
  const laid = () => { const d = path.join(os.tmpdir(), `artlux-interactive-${a.pid}`); try { return fs.readdirSync(d).filter(f => f.endsWith('.png')).map(f => path.join(d, f)); } catch { return []; } };
  const doorPid = () => a.main.run(`electron.app.getAppMetrics().find(p => p.name === 'ArtLux Interactive sensors')?.pid ?? null`);

  await step('nothing is sent: dark, and the door is open in a process of its own', async () => { await a.button('Controls'); await a.see('.glass.floor'); await lit('dark', null, null); await until('the door', doorPid); });
  ticking = setInterval(tick, 40);
  await step('the page Sensor: where it listens, what each surface sends, and every address that arrives', async () => {
    await a.button('Sensor'); await a.see('.sensor-page [data-surface="SOL"]');
    await until('the lines', async () => /^Floor \(SOL\) 5\.825 × 3\.125 m · 2 dots → 1 person · nearest pair 0\.20 m, joined below 0\.80 m$/.test(await a.text('[data-surface="SOL"]') ?? '') && /^Wall \(MUR\) 5\.825 × 3\.125 m · 1 dot → 1 hand$/.test(await a.text('[data-surface="MUR"]') ?? ''), 15000).catch(async e => { throw new Error(`${e.message} ${await a.text('[data-surface="SOL"]')} | ${await a.text('[data-surface="MUR"]')}`); });
    await until('the state', async () => /The sensor is heard\d+ messages a second/.test(await a.text('.sensor-page .sx-state') ?? ''), 15000);
    assert.match(await a.text('.sensor-page'), new RegExp(`sends to 127\\.0\\.0\\.1, port ${port}`));
    await a.page.click('.sensor-page .sx-fold'); await until('the list', async () => /\/SOL\/blobs\/blob0\/tx1\.3/.test(await a.text('.sensor-page table') ?? ''), 15000);
    await a.page.click('.sensor-page .sx-fold');
  });
  await step('Floor and wall: two areas of the room in one step, and somebody lights the floor screen where they stand', async () => {
    await a.button('Floor and wall'); await saved('both areas', p => Object.keys(p.room.areas ?? {}).length === 2);
    const l = Object.values(read().room.areas);
    assert.deepEqual(l.map(x => [x.name, x.kind, x.from, x.screens, x.place.width, x.place.height]).sort(), [['Floor', 'people', 'SOL', ['left'], W, H], ['Wall', 'touch', 'MUR', ['right'], W, H]]);
    await a.menu('undo'); await saved('one undo takes both', p => !Object.keys(p.room.areas ?? {}).length); await a.menu('redo'); await saved('and back', p => Object.keys(p.room.areas ?? {}).length === 2);
    // A hand on the wall is nobody for a node People.
    await lit('the floor only', [0.75, 0.25], null); await until('the live view', async () => (await view()).people === 1, 15000);
    assert.match(await a.text('.sensor-page .sx-areas'), /Joined below/); await a.button('Wall'); await until('the wall', async () => /each dot is a hand/.test(await a.text('.sensor-page .sx-areas') ?? '')); assert.doesNotMatch(await a.text('.sensor-page .sx-areas'), /Joined below/); await a.button('Floor');
  });
  await step('a zone is pulled on the live view, in one step', async () => {
    await wait(300); const v = await view(), where = () => read().root.nodes.hit.in['Zone At'].value;
    await a.page.mouse.move(v.x, v.y); await a.page.mouse.down(); await a.page.mouse.move(v.x + 30, v.y, { steps: 4 }); await a.page.mouse.move(v.x + 60, v.y, { steps: 4 }); await a.page.mouse.up();
    const by = 60 / v.s * (1000 * 16 / 9) / W;
    await saved('moved', p => Math.abs(p.root.nodes.hit.in['Zone At'].value.x - by) < 4); assert.ok(Math.abs(where().y) < 4, JSON.stringify(where()));
    await a.menu('undo'); await saved('one undo', p => p.root.nodes.hit.in['Zone At'].value.x === 0); await pictures('b-page');
  });
  await step('Grid lays metres over the piece on the screen of the area, and goes with the page', async () => {
    await a.page.evaluate(() => document.querySelector('.sensor-page .sx-wide > .buttons button').scrollIntoView({ block: 'center' })); await a.page.click('.sensor-page .sx-wide > .buttons button'); await until('one picture, for the floor screen', async () => laid().length === 1, 15000);
    const png = fs.readFileSync(laid()[0]); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1920, 1080]); if (process.env.IX_SHOTS) fs.copyFileSync(laid()[0], path.join(process.env.IX_SHOTS, 'b-grid-picture.png'));
    await a.page.click('.sensor-page header b'); await a.page.keyboard.press('Escape'); await until('back', async () => !(await a.has('.sensor-page'))); await until('taken away', async () => !laid().length, 20000); await says('heard', /^The sensor is heard: 1 person$/);
  });
  await step('four marks on the floor lay the picture, and Keep writes it: somebody is then at their place in the light', async () => {
    await a.button('Sensor'); await a.see('.sensor-page [data-surface="SOL"]');
    const press = text => a.page.evaluate(t => { const b = [...document.querySelectorAll('.sensor-page .sx-wide > .buttons button')].find(b => b.textContent === t); b.scrollIntoView({ block: 'center' }); b.click(); }, text);
    const said = (what, re) => until(what, async () => re.test(await a.text('.sensor-page [data-marks]') ?? ''), 15000);
    // A projector that covers 5 m by 2.5 m of the floor, its middle 0.3 m to the right and 0.2 m below that of the sensor.
    const floor = (u, v) => [0.3 + (u - 0.5) * 5, -0.2 + (0.5 - v) * 2.5];
    stands = floor(0.1, 0.1); sending = false; await press('Walk the marks'); await said('the first', /^Stand on mark 1 0 of 4$/); await until('the dark picture', async () => laid().length === 1, 15000);
    sending = true;
    for (const [k, mark] of [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]].entries()) {
      stands = floor(...mark); await said(`mark ${k + 1}`, k < 3 ? new RegExp(`mark ${k + 2} ${k + 1} of 4$`) : /^Stand here 4 of 4$/);
      if (k === 1) { await wait(600); if (process.env.IX_SHOTS) fs.copyFileSync(laid().at(-1), path.join(process.env.IX_SHOTS, 'c-mark-3.png')); }
    }
    assert.equal(read().room.areas && Object.values(read().room.areas).find(x => x.name === 'Floor').place.by, 'numbers', 'the old values until Keep');
    stands = floor(0.5, 0.5); await said('how far off', /^\d+ cm off/); await pictures('c-page'); await press('Keep');
    await until('the marks are gone from the floor', async () => !laid().length && !(await a.has('.sensor-page [data-marks]')), 20000);
    await saved('the marks', p => Object.values(p.room.areas).find(x => x.name === 'Floor').place.by === 'marks');
    stands = floor(0.75, 0.25); await lit('at the place in the picture', [0.75, 0.25], null);
    await a.page.click('.sensor-page header b'); await a.page.keyboard.press('Escape'); await until('back', async () => !(await a.has('.sensor-page')));
  });
  await step('somebody on the simulated floor keeps the sensor away; taken away, it is heard again', async () => {
    // The floor is as large as the area that the marks laid, round the sensor: 5.6 by 2.9 m. A person put where the marks say picture (0.25, 0.75) is lit there.
    const [x, y] = await a.page.evaluate(() => { const r = document.querySelector('.glass.floor').getBoundingClientRect(); return [r.left + r.width * (0.5 - 0.95 / 5.6), r.top + r.height * (0.5 + 0.825 / 2.9)]; });
    await a.page.mouse.click(x, y); await says('simulated', /^Simulated people\. Take them away to hear the sensor\.$/); await lit('the simulated one, in the picture', [0.25, 0.75], null);
    await until('the size is said', async () => /As large as the floor of the room: 5\.6 × 2\.9 m/.test(await a.text('.floor-tools') ?? '')); await until('the door closes', async () => !(await doorPid()), 15000); await shot('s2-simulated');
    await a.page.evaluate(() => [...document.querySelectorAll('.floor-tools button')].at(-1).click()); await lit('the sensor again', [0.75, 0.25], null);
  });
  await step('silence: dark', async () => { sending = false; await lit('dark', null, null); await says('silent', /silent/); });
  await step('the process of the door is killed: the piece goes on, and hears again', async () => {
    sending = true; await lit('heard again', [0.75, 0.25], null);
    const pid = await doorPid(); assert.ok(pid); await a.main.run(`process.kill(${pid})`);
    await until('another process', async () => { const p = await doorPid(); return p && p !== pid; }, 15000); await lit('after the kill', [0.75, 0.25], null);
  });
  if (process.env.IX_SHOTS) await step('pictures of the page as a whole page, while it walks the marks', async () => {
    await a.button('Outputs'); await a.page.click('.dock header button[title="Open as a page"]').catch(() => {}); await a.button('Sensor'); await a.see('.sensor-page [data-surface="SOL"]');
    await a.button('Walk the marks'); await a.see('.sensor-page [data-marks]'); await pictures('page');
    await a.button('Stop'); await until('gone', async () => !laid().length, 20000);
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
