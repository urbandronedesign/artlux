// Files in the chat, in the real app, hidden: a path in the sentence, the trial, Accept with its copy, one step of undo. A model on this PC says what the test wants. node tests/interactive/chat-files.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-chat-files-'))), at = (...p) => path.join(tmp, ...p), profile = at('profile'), dir = at('Piece'), out = at('Some where', 'else'), is = f => fs.existsSync(path.join(dir, f));
let a = null, done = 0, next = [];
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `files-${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(await a.text('.chat').catch(() => ''), a.errors, a.log().slice(-1500)); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** One colour, 64 × 36. */
function png([r, g, b]) {
  const part = (kind, d) => { const x = Buffer.concat([Buffer.from(kind, 'latin1'), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13);
  head.writeUInt32BE(64, 0); head.writeUInt32BE(36, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: 36 }, () => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 64 }, () => [r, g, b]).flat())]))))), part('IEND', Buffer.alloc(0))]);
}
const RED = [220, 30, 30], GREEN = [30, 200, 30];
const pixel = (output = 'wall') => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3); }, output);
const shows = (what, rgb) => until(what, async () => { const c = await pixel(); return c && rgb.every((v, i) => Math.abs(v - c[i]) < 12); });
const lines = sel => a.page.evaluate(s => [...document.querySelectorAll(`.chat ${s}`)].map(e => e.textContent), sel), field = () => a.page.evaluate(() => document.querySelector('.chat textarea').value);
const type = async (text, ...answers) => { next = answers; await a.page.click('.chat textarea'); await a.page.keyboard.type(text); await a.page.keyboard.press('Enter'); }, still = () => until('the end of the answer', async () => !(await a.has('.chat .stop')), 60_000), awake = () => until('the card is awake', () => a.page.evaluate(() => { const b = [...document.querySelectorAll('.chat .card .row button')]; return b.length > 1 && b.every(x => !x.disabled); }));
const show = file => ({ calls: [{ name: 'edit', args: { why: 'The new picture on the wall', edits: [{ do: 'setSetting', graph: 'root', id: 'sun', name: 'File', value: file }] } }] });

(async () => {
  const { falseModel } = await import(pathToFileURL(path.join(root, 'packages/ix-chat/test/false-model.ts'))), { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  const near = await falseModel(() => next.shift() ?? { text: 'Nothing more.' }, { models: ['class-model'] }), sent = () => JSON.stringify(near.asked.map(q => q.messages));
  // Heard by nobody: the model is chosen by its address.
  process.env.ARTLUX_IX_EARS = '1'; process.env.ARTLUX_IX_LLM = near.url;
  if (!process.argv.includes('--no-build')) build();
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(dir, 'assets/sun.png'), png(RED)); fs.writeFileSync(path.join(out, 'the green.png'), png(GREEN)); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/waves.mp4'), path.join(out, 'tide.mp4'));
  for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes: { sun: { use: 'artlux/image-file@1', at: [0, 0], set: { File: 'assets/sun.png' } }, wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } } }, wires: [{ from: ['sun', 'Picture'], to: ['wall', 'Picture'] }] } }))) fs.writeFileSync(path.join(dir, f), text);
  a = await launch(profile, [dir]); await a.titled(/Piece - /); await a.see('.rail'); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await shows('the red one', RED);
  await a.page.click('.chat-bt'); await a.see('.chat .which'); await a.page.click('.chat .which'); await a.see('.chat input[aria-label="Address"]'); await a.page.type('.chat input[aria-label="Address"]', near.url.replace('http://', '').replace('/v1', '')); await a.page.keyboard.press('Enter');
  await until('awake', () => a.page.evaluate(() => [...document.querySelectorAll('.chat .setup button')].some(b => b.textContent === 'OK, begin' && !b.disabled))); assert.match(await a.text('.chat .setup'), /Never where it lies/); await a.button('OK, begin'); await a.see('.chat textarea');

  await step('a path that leads nowhere is said, the words stay, and nobody is asked', async () => {
    await type(`Show ${path.join(out, 'none.png')} on the wall`); await until('said', async () => /"none.png" is not there/.test((await lines('.say .bad'))[0] ?? '')); assert.match(await field(), /none.png on the wall/); assert.equal(near.asked.length, 0); await shot('not-there');
    await a.page.evaluate(() => { document.querySelector('.chat textarea').select(); }); await a.page.keyboard.press('Backspace');
  });
  await step('a path in the sentence: the model hears the name and the size, never the place', async () => {
    await type(`Show ${path.join(out, 'the green.png')} on the wall`, show('assets/the green.png'), { text: 'The green one is on the wall.' }); await a.see('.chat .card'); await still();
    assert.match(sent(), /assets\/the green\.png/); assert.match(sent(), /64 × 36/); assert.doesNotMatch(sent(), /Some where|ix-chat-files/); assert.match((await lines('.me')).at(-1), /^Show the green\.png on the wall/); assert.equal(is('assets/the green.png'), false); await shot('card');
  });
  await step('Try it plays it from where it lies; nothing is in the project yet', async () => {
    await awake(); await a.button('Try it'); await a.see('.trying-line'); await shows('the green one', GREEN); await shot('try'); assert.equal(is('assets/the green.png'), false); await a.page.click('.trying-line button'); await shows('the red one again', RED);
  });
  await step('Accept copies it, and Undo is one step', async () => {
    await awake(); await a.button('Accept'); await shows('the green one', GREEN); assert.ok(is('assets/the green.png')); await a.menu('save'); await until('written', () => fs.readdirSync(dir, { recursive: true }).map(String).some(f => f.endsWith('.json') && fs.readFileSync(path.join(dir, f), 'utf8').includes('assets/the green.png')));
    await a.menu('undo'); await shows('the red one', RED); assert.equal(await a.enabled('undo'), false); await a.menu('redo'); await shows('the green one', GREEN);
  });
  await step('with the button +: a chip with what stands inside; × takes it away; "To content" copies it at once', async () => {
    await a.folder(path.join(out, 'tide.mp4')); await a.page.click('.chat .add'); await a.see('.chat .chips li'); console.log('   ', await lines('.chips span')); assert.match((await lines('.chips small'))[0], /^film · 8 s · \d+ × \d+ · /); await shot('chip');
    await a.page.click('.chat .chips .x'); await until('gone', async () => !(await a.has('.chat .chips'))); await a.page.click('.chat .add'); await a.see('.chat .chips li'); await a.button('To content'); await until('copied', () => is('assets/tide.mp4')); await until('no chip', async () => !(await a.has('.chat .chips')));
  });
  await step('a pasted picture: the model is tried once, then gets a small copy without what stood in the file', async () => {
    const paste = big => a.page.evaluate(async big => {
      const c = new OffscreenCanvas(big ? 3000 : 300, big ? 1500 : 200), g = c.getContext('2d'); g.fillStyle = '#246'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fd0'; g.fillRect(20, 20, 80, 60);
      const d = new DataTransfer(); d.items.add(new File([await c.convertToBlob({ type: 'image/png' })], 'image.png', { type: 'image/png' })); document.querySelector('.chat textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    }, big), before = near.asked.length;
    next = [{ text: 'yellow, blue, red' }]; await paste(true); await a.see('.chat .chips img'); await until('tried', () => near.asked.length === before + 1); await until('known', async () => !(await lines('.say .did')).length); assert.equal(await a.page.evaluate(() => [...document.querySelectorAll('.chat .roles button')].map(b => b.ariaPressed).join()), 'true,false,false'); await shot('sketch');
    await type('Build this', { text: 'I read a yellow box at the top left.' }); await until('sent', () => near.asked.length === before + 2); await still(); const parts = near.asked.at(-1).messages.flatMap(m => (Array.isArray(m.content) ? m.content.filter(c => c.type === 'image_url') : [])), jpeg = Buffer.from(parts[0].image_url.url.split(',')[1], 'base64');
    assert.equal(parts.length, 1); assert.equal(jpeg.subarray(0, 3).toString('hex'), 'ffd8ff'); assert.equal(jpeg.includes('Exif'), false); let at = 2; while (![0xc0, 0xc2].includes(jpeg[at + 1])) at += 2 + jpeg.readUInt16BE(at + 2); assert.deepEqual([jpeg.readUInt16BE(at + 7), jpeg.readUInt16BE(at + 5)], [1600, 800]); assert.doesNotMatch(sent(), /pasted[\\\\/]pasted/); await until('no chip', async () => !(await a.has('.chat .chips'))); await shot('read');
  });
  assert.deepEqual(a.errors, []); await a.close(); await a.end(); near.stop();
  console.log(`${done} steps`);
})().then(() => { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }, async e => { console.error(e); process.exitCode = 1; }).finally(killAll);
