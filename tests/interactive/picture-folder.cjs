// A folder of pictures in the real app, hidden: chosen in the Inspector, one after the other without a dark moment, a new one while it plays, and many of them. node tests/interactive/picture-folder.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-folder-'))), dir = path.join(tmp, 'Birds'), at = f => path.join(dir, 'assets', f); let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
/** One colour. */
function png(rgb, w = 640, h = 360) {
  const part = (kind, d) => { const x = Buffer.concat([Buffer.from(kind, 'latin1'), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13), line = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, Buffer.from(rgb))]);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(line)))), part('IEND', Buffer.alloc(0))]);
}
const RED = [220, 30, 30], GREEN = [30, 200, 30], BLUE = [30, 30, 220], WHITE = [230, 230, 230], near = (c, rgb) => !!c && rgb.every((v, i) => Math.abs(v - c[i]) < 14);
/** The middle of a screen, as its window in the app shows it. `drawn`: through a Renderer. `straight`: the wire goes to the Screen itself. */
const pixel = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3); }, o);
const shows = (name, rgb) => until(`${name} on both screens`, async () => near(await pixel('drawn'), rgb) && near(await pixel('straight'), rgb));
const now = pin => a.page.evaluate(p => [...document.querySelectorAll('.insp .row')].filter(r => r.querySelector('.k')?.textContent === p && r.querySelector('.now')).at(-1)?.querySelector('.now').textContent ?? null, pin);
const write = async (label, text) => { const f = `.insp [aria-label="${label}"]`; await a.page.click(f, { count: 3 }); await a.page.keyboard.down('Control'); await a.page.keyboard.press('a'); await a.page.keyboard.up('Control'); await a.page.keyboard.type(text); await a.page.keyboard.press('Enter'); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  fs.mkdirSync(at('birds'), { recursive: true }); fs.mkdirSync(at('other')); fs.writeFileSync(at('birds/1 robin.png'), png(RED)); fs.writeFileSync(at('birds/2 finch.png'), png(GREEN)); fs.writeFileSync(at('birds/10 jay.png'), png(BLUE)); fs.writeFileSync(at('other/top.png'), png(WHITE)); fs.writeFileSync(at('alone.png'), png(WHITE));
  const screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), files = saveProject({ format: 1, name: 'Birds', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { drawn: screen('Drawn'), straight: screen('Straight') } }, root: {
    nodes: { birds: { use: 'artlux/picture-folder@1', at: [0, 0] }, picture: { use: 'artlux/draw-picture@1', at: [300, 0], in: { Height: { value: 1080 } } }, sheet: { use: 'artlux/renderer-2d@1', at: [600, 0], set: { Width: 1920, Height: 1080 } }, one: { use: 'artlux/screen@1', at: [900, 0], set: { Output: 'drawn' } }, two: { use: 'artlux/screen@1', at: [900, 200], set: { Output: 'straight' } } },
    wires: [{ from: ['birds', 'Picture'], to: ['picture', 'Picture'] }, { from: ['picture', 'Layer'], to: ['sheet', 'Layers'] }, { from: ['sheet', 'Picture'], to: ['one', 'Picture'] }, { from: ['birds', 'Picture'], to: ['two', 'Picture'] }] } });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Birds - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="drawn"] canvas.preview'); await a.see('[data-output="straight"] canvas.preview'); await a.button('Fit');

  await step('the folder is chosen from a list: those that hold pictures', async () => {
    await a.page.click('.cv .n[data-n="birds"] > .h .nm'); await a.page.click('.insp button.file[aria-label="Folder"]'); await a.see('.files [data-file="assets/birds"]'); await shot('f1-list');
    assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.files [data-file]')].map(e => e.dataset.file)), ['assets/birds', 'assets/other']); assert.equal(await a.has('.files [data-bring]'), false);
    await a.page.click('.files [data-file="assets/birds"]'); await shows('the first', RED); await until('its name', async () => (await now('Name')) === '1 robin' && (await now('Count')) === '3'); await shot('f2-first');
  });
  await step('the next ones by number, 2 before 10, never a dark moment between them', async () => {
    await a.page.evaluate(() => { window.dark = []; const look = () => { for (const o of ['drawn', 'straight']) { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) continue; const g = new OffscreenCanvas(1, 1).getContext('2d'); g.drawImage(c, c.width >> 1, c.height >> 1, 1, 1, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; if (d[0] + d[1] + d[2] < 150) window.dark.push(o); } window.looks = (window.looks ?? 0) + 1; window.on = requestAnimationFrame(look); }; look(); });
    for (const [i, name, rgb] of [['1', '2 finch', GREEN], ['2', '10 jay', BLUE], ['3', '1 robin', RED], ['1', '2 finch', GREEN]]) { await write('Index', i); await shows(name, rgb); await until(`the name ${name}`, async () => (await now('Name')) === name); }
    const { dark, looks } = await a.page.evaluate(() => { cancelAnimationFrame(window.on); return { dark: window.dark, looks: window.looks }; }); assert.ok(looks > 20, `only ${looks} looks`); assert.deepEqual(dark, []);
  });
  await step('a new picture while it plays; by its name; a name that is not there', async () => {
    fs.writeFileSync(at('birds/3 owl.png'), png(WHITE)); await until('four', async () => (await now('Count')) === '4'); await write('By Name', '3 owl'); await shows('the owl', WHITE);
    await write('By Name', 'eagle'); await until('it says so', async () => /no picture is called "eagle"/.test((await a.text('.insp .problems')) ?? '')); await shot('f3-eagle'); await write('By Name', '10 JAY.png'); await shows('the jay', BLUE); await until('nothing is said', async () => !(await a.has('.insp .problems')));
  });
  await step('the page Content counts the pictures of the folder as used', async () => {
    await a.button('Content'); const card = f => `.ixf .f-list [data-key="file:${f}"]`; await until('a card', () => a.page.evaluate(() => !!document.querySelector('.ixf .f-list [data-key]')));
    if (!(await a.has(card('assets/birds/3 owl.png')))) { await a.page.click('.ixf .f-list [data-key="folder:assets/birds"]', { count: 2 }); await a.see(card('assets/birds/3 owl.png')); } await a.page.click(card('assets/birds/3 owl.png')); await until('its uses', async () => /PictureFolder|birds/i.test((await a.text('.f-uses')) ?? '')); await shot('f4-content');
  });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
