// Takes of the sensor in the real app, hidden: a made tracking program on 127.0.0.1 is recorded from the page *Sensor*, then silent, and the take plays in its place:
// the person lights the floor at the same places and the hand taps the button on the wall as often as it did. A take of ArtLux Show is brought in, and a show that begins ends the play.
// node tests/interactive/takes.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), dgram = require('node:dgram'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-takes-'))), show = path.join(tmp, 'Show'), dir = path.join(show, 'projects', 'Room'), folder = path.join(dir, 'assets', 'tracking');
let a = null, done = 0, ticking = null;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('takes-FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** The page at the two sizes that are looked at, with the takes in sight. */
const pictures = async name => { if (!process.env.IX_SHOTS) return;
  for (const [width, height] of [[1440, 900], [1280, 720]]) { await a.page.setViewport({ width, height }); await wait(800); await a.page.evaluate(() => document.querySelector('.sensor-page .sx-takes')?.scrollIntoView({ block: 'end' })); await shot(`${name}-${width}x${height}`); }
  await a.page.setViewport(null); await wait(500); };
const light = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, x = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) { n++; x += i / 4 % c.width; y += Math.floor(i / 4 / c.width); } return n ? [x / n / c.width, y / n / c.height] : null; }, o);
/** How wide the light of the button is: 300 for each tap. */
const wide = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="right"] canvas.preview'), g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let lo = 1e9, hi = -1; for (let i = 0; i < d.length; i += 4) if (d[i] > 120) { const x = i / 4 % c.width; lo = Math.min(lo, x); hi = Math.max(hi, x); } return hi < 0 ? 0 : (hi - lo + 1) / c.width * 1000 * 16 / 9; });
const at = (p, q) => q === null ? !p : p && Math.abs(p[0] - q[0]) < 0.04 && Math.abs(p[1] - q[1]) < 0.06;
const floor = (what, q) => until(what, async () => at(await light('left'), q), 20000);
const taps = (what, n) => until(what, async () => Math.abs(await wide() - n * 300) < 30, 20000);

// ── the tracking program ──
const text = s => { const b = Buffer.alloc((Math.floor(s.length / 4) + 1) * 4); b.write(s); return b; };
const msg = (address, v, t = 'f') => { const n = Buffer.alloc(4); if (t === 'f') n.writeFloatBE(v); else n.writeInt32BE(v); return Buffer.concat([text(address), text(`,${t}`), n]); };
const W = 5.825, H = 3.125, sock = dgram.createSocket('udp4');
const freePort = () => new Promise(res => { const s = dgram.createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
let port = 0, sending = false, stands = [W / 4, H / 4], presses = null;
const specs = s => [msg(`/${s}/specs/Scalex`, W), msg(`/${s}/specs/Scaley`, H)];
const tick = () => { if (!sending) return; for (const b of [...specs('MUR'), msg('/MUR/blobs/blob0/id', presses ? 1 : 0, 'i'), ...presses ? [msg('/MUR/blobs/blob0/tx', presses[0]), msg('/MUR/blobs/blob0/ty', presses[1])] : [], ...specs('SOL'),
  ...[-0.1, 0.1].flatMap((dx, k) => [msg(`/SOL/blobs/blob${k}/id`, k + 1, 'i'), msg(`/SOL/blobs/blob${k}/tx`, stands[0] + dx), msg(`/SOL/blobs/blob${k}/ty`, stands[1])])]) sock.send(b, port, '127.0.0.1'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  port = await freePort(); process.env.ARTLUX_IX_SENSOR = String(port);
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = (a, b) => ({ from: a.split('.'), to: b.split('.') });
  const area = (name, from, kind, o) => ({ name, from, kind, screens: [o], place: { by: 'numbers', width: W, height: H, x: 0, y: 0, turn: 0, mirror: false } });
  const nodes = { who: { use: 'artlux/people@1', set: { Where: 'Floor' }, at: [0, 0] }, spots: { use: 'artlux/circle@1', at: [300, 0], in: { Radius: { value: 90 } } }, sheet: { use: 'artlux/renderer-2d@1', at: [600, 0] }, out: { use: 'artlux/screen@1', at: [900, 0], set: { Output: 'left' } },
    grey: { use: 'artlux/fill-paint@1', at: [0, 800], in: { Colour: { value: { r: 0.3, g: 0.3, b: 0.3 } } } }, button: { use: 'artlux/rectangle@1', at: [300, 800], in: { At: { value: { x: 444, y: 250 } }, Width: { value: 400 }, Height: { value: 300 } } }, press: { use: 'artlux/touch-2d@1', at: [600, 800] },
    count: { use: 'artlux/counter@1', at: [900, 800], in: { Max: { value: 1000 } } }, times: { use: 'artlux/multiply@1', at: [1200, 800], in: { B: { value: 300 } } }, white: { use: 'artlux/fill-paint@1', at: [1200, 950] }, bar: { use: 'artlux/rectangle@1', at: [1500, 800], in: { At: { value: { x: -444, y: -250 } }, Height: { value: 200 } } }, wall: { use: 'artlux/renderer-2d@1', at: [1800, 800] }, out2: { use: 'artlux/screen@1', at: [2100, 800], set: { Output: 'right' } } };
  const wires = [wire('who.Points', 'spots.At'), wire('spots.Layer', 'sheet.Layers'), wire('sheet.Picture', 'out.Picture'), wire('grey.Paint', 'button.Paint'), wire('button.Layer', 'press.Layers'), wire('press.Layer', 'wall.Layers'), wire('press.Tapped', 'count.Up'), wire('count.Value', 'times.A'), wire('times.Result', 'bar.Width'), wire('white.Paint', 'bar.Paint'), wire('bar.Layer', 'wall.Layers'), wire('wall.Picture', 'out2.Picture')];
  const files = saveProject({ format: 1, name: 'Room', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: screen('Left'), right: screen('Right') }, areas: { floor: area('Floor', 'SOL', 'people', 'left'), hands: area('Wall', 'MUR', 'touch', 'right') } }, root: { nodes, wires } });
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); }
  fs.writeFileSync(path.join(show, 'show.json'), `${JSON.stringify({ format: 1, name: 'Room', rows: [{ id: 'row1', project: 'projects/Room', stays: { for: 'hand' } }], hours: [], after: 'again', polite: 0, fade: 0.1 }, null, 2)}\n`);
  fs.mkdirSync(path.join(tmp, 'profile'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'profile', 'show.json'), JSON.stringify({ dir: show }));
  const takes = () => a.text('.sensor-page .sx-takes'), state = () => a.text('.sensor-page .sx-state'), chip = () => a.text('.take-chip'), files_ = () => (fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []);
  /** A button of the takes, or of one of them. */
  const press = async (label, take) => { const h = await until(`the button ${label}`, () => a.page.evaluateHandle((l, t) => [...document.querySelectorAll(t ? `.sensor-page [data-take="${t}"] button` : '.sensor-page .sx-takes button')].find(b => b.textContent.replace(/^[▸▾]/, '') === l && !b.disabled) ?? null, label, take ?? null).then(x => x.asElement()), 15000); await h.evaluate(e => e.scrollIntoView({ block: 'center' })); await h.click(); };
  const tap = async () => { presses = [W / 4, -H / 4]; await wait(300); presses = null; };
  const FIRST = [0.75, 0.25], THEN = [0.25, 0.75];

  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Room - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="right"] canvas.preview');
  ticking = setInterval(tick, 40);

  await step('the page Sensor: with no take the part is closed', async () => {
    sending = true; await floor('the live person', FIRST);
    await a.button('Sensor'); await a.see('.sensor-page [data-surface="SOL"]'); await until('closed', async () => await takes() === '▸Takes', 15000); assert.equal(await chip(), null);
    await pictures('takes-none');
  });
  await step('Record: the red dot and the time on the page and in the top bar; Throw away keeps nothing', async () => {
    await press('Takes'); await press('Record'); await until('recording', async () => /^▾TakesRecording 0:0\d/.test(await takes()) && /^Recording 0:0\dStop$/.test(await chip() ?? ''), 15000);
    await press('Throw away'); await until('gone', async () => await chip() === null, 15000); assert.deepEqual(files_(), []);
  });
  await step('a person at two places and two taps are recorded; Stop keeps it', async () => {
    await press('Record'); await until('recording', async () => !!(await chip()), 15000); await wait(400);
    await tap(); await taps('one tap', 1); await wait(400); stands = [-W / 4, -H / 4]; await floor('the second place', THEN); await wait(400); await tap(); await taps('two taps', 2); await wait(600);
    await pictures('takes-recording');
    await press('Stop'); await until('kept', async () => /Kept as Take 1\./.test(await takes()) && !(await chip()), 15000);
    await until('in the list', () => a.has('.sensor-page [data-take="Take 1"] .sx-curve'), 15000); assert.deepEqual(files_(), ['Take 1.lblob']);
    await pictures('takes-list');
  });
  await step('the sensor is silent, the take plays: the same places, the same taps', async () => {
    sending = false; await floor('dark', null); assert.ok(Math.abs(await wide() - 600) < 30);
    await press('Play', 'Take 1'); await until('said', async () => /Playing the take Take 1, not the sensor\./.test(await state()) && /^Playing a takeStop$/.test(await chip() ?? ''), 15000);
    await floor('the first place again', FIRST); await taps('the third tap', 3); await floor('the second place again', THEN); await taps('the fourth', 4);
    await until('a line to jump on', () => a.has('.sensor-page [data-take="Take 1"] input[type=range]'));
    await pictures('takes-playing');
    // And the top of the page, where it says that this is not the sensor.
    if (process.env.IX_SHOTS) { for (const [width, height] of [[1440, 900], [1280, 720]]) { await a.page.setViewport({ width, height }); await wait(800); await a.page.evaluate(() => { for (const e of document.querySelectorAll('.sensor-page .sx-cols, .sensor-page .sx-col')) e.scrollTop = 0; }); await shot(`takes-playing-top-${width}x${height}`); } await a.page.setViewport(null); await wait(500); }
    // Over and over.
    await floor('round again', FIRST); await taps('a fifth', 5);
  });
  await step('the page is left: the take goes on, and the top bar stops it', async () => {
    await a.page.click('.sensor-page header b'); await a.page.keyboard.press('Escape'); await until('back', async () => !(await a.has('.sensor-page')));
    await floor('still playing', THEN); await floor('and again', FIRST); await a.page.click('.take-chip button'); await until('stopped', async () => await chip() === null, 15000); await floor('dark', null);
    sending = true; stands = [W / 4, -H / 4]; await floor('the sensor again', [0.75, 0.75]);
  });
  await step('a take of ArtLux Show is brought in and plays; it gets a name, and goes to the bin', async () => {
    await a.button('Sensor'); await a.see('.sensor-page [data-take="Take 1"]'); await a.folder(path.join(root, 'examples/lidar-tracking/assets/tracking/demo.lblob'));
    await press('Bring in…'); await until('there', () => a.has('.sensor-page [data-take="demo"] .sx-curve'), 15000);
    sending = false; await press('Play', 'demo'); await until('its people', async () => /[1-9]\d* dots/.test(await a.text('.sensor-page [data-surface="SOL"]') ?? '') && !!(await light('left')), 20000);
    await press('Stop', 'demo'); await until('stopped', async () => await chip() === null, 15000);
    await a.page.click('.sensor-page [data-take="demo"] input', { count: 3 }); await a.page.keyboard.type('Morning'); await a.page.keyboard.press('Enter');
    await until('renamed', () => a.has('.sensor-page [data-take="Morning"]'), 15000); assert.deepEqual(files_(), ['Morning.lblob', 'Take 1.lblob']);
    await press('×', 'Morning'); await until('removed', async () => !(await a.has('.sensor-page [data-take="Morning"]')), 15000); assert.deepEqual(files_(), ['Take 1.lblob']);
  });
  assert.deepEqual(a.errors, []);
  await step('a show begins: the take ends, and the sensor is heard', async () => {
    await press('Play', 'Take 1'); await until('playing', async () => !!(await chip()), 15000);
    sending = true; stands = [W / 4, -H / 4];
    assert.deepEqual(await a.page.evaluate(() => window.ix.show({ do: 'ask', ask: { do: 'start' } })), { ok: true });
    await a.see('.showing'); await until('the take ends', () => a.page.evaluate(() => !document.querySelector('.take-chip')), 20000);
    const no = await a.page.evaluate(() => window.ix.take(0, { do: 'play', name: 'Take 1' })); assert.ok(!no.ok, JSON.stringify(no));
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { clearInterval(ticking); sock.close(); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
