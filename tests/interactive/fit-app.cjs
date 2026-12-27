// A lighter file that an assistant proposes, in the real app, hidden: nothing is made before the click, Accept makes it, Undo goes back, Refuse makes nothing. node tests/interactive/fit-app.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), zlib = require('node:zlib'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-fit-app-'))), profile = path.join(tmp, 'profile'), dir = path.join(tmp, 'Light'), settings = path.join(profile, 'assistant.json'), file = f => path.join(dir, ...f.split('/'));
let a = null, done = 0, id = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `fit-${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** Never the port of the app itself: whoever runs this may have it open. */
const freePort = () => new Promise(r => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const use = (name, args = {}) => new Promise((res, rej) => {
  const { port } = JSON.parse(fs.readFileSync(settings, 'utf8')), key = JSON.parse(fs.readFileSync(path.join(profile, `claude-key-${port}.json`), 'utf8')).Authorization;
  const q = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/mcp', agent: false, headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' } }, r => { let t = ''; r.setEncoding('utf8').on('data', d => { t += d; }).on('end', () => { const x = JSON.parse(t).result; if (x.isError) rej(new Error(x.content[0].text)); else res(x.content[0].text); }); });
  q.on('error', rej); q.end(JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }));
});
const rev = async () => /rev (\w+)/.exec(await use('look'))[1], propose = async (f, size) => use('edit', { rev: await rev(), why: 'Lighter for the graphics card', edits: [{ do: 'makeFit', file: f, size }] });
/** The buttons sleep for a moment when a proposal has just come. Then a click of the mouse, where the button is. */
const awake = () => until('the buttons are awake', () => a.page.evaluate(() => { const b = [...document.querySelectorAll('.assistant-line button')]; return b.length > 1 && b.every(x => !x.disabled); }));
const click = async text => { await awake(); const at = await a.page.evaluate(t => { const r = [...document.querySelectorAll('.assistant-line button')].find(b => b.textContent.trim() === t).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, text); await a.page.mouse.click(...at); };
const pixel = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3); });
const GREEN = [30, 200, 30], shows = what => until(what, async () => { const c = await pixel(); return c && GREEN.every((v, i) => Math.abs(v - c[i]) < 12); });
const node = n => a.text(`[data-n="${n}"]`), gone = () => until('the line is gone', async () => !(await a.has('.assistant-line'))), assets = () => fs.readdirSync(file('assets'), { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => /\.(png|glb)$/.test(f)).sort();
function png(n, [r, g, b]) {
  const part = (kind, d) => { const x = Buffer.concat([Buffer.from(kind, 'latin1'), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(x)); return Buffer.concat([l, x, c]); }, head = Buffer.alloc(13), row = Buffer.alloc(1 + 3 * n);
  head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2; for (let x = 0; x < n; x++) row.set([r, g, b], 1 + 3 * x);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(n).fill(row)))), part('IEND', Buffer.alloc(0))]);
}

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const load = f => import(pathToFileURL(path.join(root, f))), { saveProject } = await load('packages/ix-project/src/index.ts'), { glb } = await load('packages/ix-files/test/heavy.ts'), { weighFile } = await load('packages/ix-files/src/index.ts');
  const put = (f, b) => { fs.mkdirSync(path.dirname(file(f)), { recursive: true }); fs.writeFileSync(file(f), b); }, big = png(4096, GREEN), HILL = 'assets/pictures/hill.png', SMALL = 'assets/pictures/hill (512).png', first = ['kite.glb', 'pictures/hill.png'];
  put(HILL, big); put('assets/kite.glb', glb(12, [png(2048, GREEN)]));
  for (const [f, t] of Object.entries(saveProject({ format: 1, name: 'Light', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes: { hill: { use: 'artlux/image-file@1', at: [0, 0], set: { File: HILL } }, wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } }, kite: { use: 'artlux/model-file@1', at: [0, 400], set: { File: 'assets/kite.glb' } } }, wires: [{ from: ['hill', 'Picture'], to: ['wall', 'Picture'] }] } }))) put(f, t);
  fs.mkdirSync(profile, { recursive: true }); fs.writeFileSync(settings, JSON.stringify({ port: await freePort() }));
  a = await launch(profile, [dir]); await a.titled(/Light - /); await a.see('.rail'); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await shows('the picture');
  await a.page.click('.bt.assistant'); await a.page.click('#assistant-panel .switch input'); await until('it listens', async () => (await a.text('.bt.assistant')) === 'Assistant: on'); await a.page.click('.bt.assistant');

  await step('proposed: the line says what Accept makes, and nothing is made yet; Show shows the picture as it was', async () => {
    const t = await propose(HILL, 512); assert.match(t, /PROPOSED, not done/); assert.match(t, /1\.4 MB/); await a.see('.assistant-line'); assert.match(await a.text('.assistant-line'), /Lighter for the graphics card.*Accept makes .*hill \(512\)\.png/); assert.deepEqual(assets(), first); await shot('1-proposed');
    await click('Show'); await wait(400); await shows('the original in the proposal'); await click('Show'); assert.deepEqual(assets(), first); assert.doesNotMatch(await node('hill'), /512/);
  });
  await step('Accept, by the mouse: the light one stands beside the original, the node has it, the wall shows the same', async () => {
    await click('Accept'); await until('the light one', () => fs.existsSync(file(SMALL)), 30000); await until('the node has it, in its name and in its field', async () => (await node('hill')).split('hill (512).png').length === 3); await gone(); await shows('the light one'); await shot('2-accepted');
    assert.deepEqual((await weighFile(file(SMALL))).pictures.map(x => [x.width, x.height]), [[512, 512]]); assert.ok(fs.readFileSync(file(HILL)).equals(big), 'the original is as it was'); assert.match(await use('look'), /accepted your proposal/); await a.titled(/^●/);
  });
  await step('one Undo: the original again; Redo: the light one, which is still there', async () => {
    await a.menu('undo'); await until('the original', async () => !/512/.test(await node('hill'))); await shows('the original'); await until('as it was saved', async () => !(await a.title()).startsWith('●')); assert.ok(fs.existsSync(file(SMALL))); await shot('3-undone');
    await a.menu('redo'); await until('the light one', async () => /512/.test(await node('hill'))); await shows('the light one again'); await a.menu('undo'); await until('the original once more', async () => !/512/.test(await node('hill')));
  });
  await step('Refuse, by the mouse: no file, no change, and the assistant hears it', async () => {
    const before = assets(), was = await node('kite'); await propose('assets/kite.glb', 256); await a.see('.assistant-line'); assert.match(await a.text('.assistant-line'), /Accept makes .*kite \(256\)\.glb/); await click('Refuse'); await gone(); await wait(1500);
    assert.deepEqual(assets(), before); assert.equal(await node('kite'), was); assert.ok(!(await a.title()).startsWith('●')); assert.match(await use('look'), /REFUSED your proposal/); await shot('4-refused');
  });
  assert.deepEqual(a.errors, []); await a.kill(); a = null; console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
