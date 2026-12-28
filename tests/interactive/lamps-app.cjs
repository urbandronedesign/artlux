// The whole app, hidden, with the person's own lamps: node tests/interactive/lamps-app.cjs [--no-build] [--shots=<folder>]
// One that ArtLux Show has and one from a .gdtf file: found, taken, driven, saved, and there again when both folders are empty. All folders are of the test; nothing goes to any lamp.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '../..'), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-lamps-'))), dir = path.join(tmp, 'Piece'), profile = path.join(tmp, 'profile'), show = path.join(tmp, 'show'), LOCAL = path.join(root, 'resources/fixture-library-local');
Object.assign(process.env, { ARTLUX_IX_OUTPUT: 'browser', ARTLUX_NVWARP_PRETEND: '1', ARTLUX_IX_SHOW_LAMPS: show, ARTLUX_IX_SOFTWARE: '1' });
const { launch, killAll, until, build, tidy } = require('./app-driver.cjs'), shots = process.argv.find(a => a.startsWith('--shots='))?.slice(8); if (shots) fs.mkdirSync(shots, { recursive: true });
let a = null; const ok = t => console.log(`ok  ${t}`), wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, root: { nodes: {}, wires: [] } }))) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
  fs.mkdirSync(profile); fs.writeFileSync(path.join(profile, 'chat.json'), '{"off":true,"open":false}');
  const kratos = JSON.parse(fs.readFileSync(path.join(LOCAL, 'beamz-kratos.json'), 'utf8')), one = Array.isArray(kratos) ? kratos[0] : kratos;
  fs.mkdirSync(show); fs.writeFileSync(path.join(show, 'mine.json'), JSON.stringify({ ...one, id: 'mine/first', manufacturer: 'Homemade', model: 'First Head' })); fs.writeFileSync(path.join(show, 'broken.json'), '{"id":');
  a = await launch(profile, [dir]); let { page } = a; const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, `${n}.png`) }); };
  const says = () => page.evaluate(() => document.querySelector('.insp').innerText), finder = () => page.evaluate(() => document.querySelector('.lamp-find')?.innerText ?? ''), lamp = () => page.evaluate(() => document.querySelector('.insp .chip').textContent);
  const chip = async t => { await page.evaluate(t => { const b = [...document.querySelectorAll('.insp button')].find(x => x.textContent.trim().startsWith(t)); if (!b) throw new Error(`no button ${t}`); b.click(); }, t); await wait(250); };
  const row = async t => { await page.evaluate(t => { const b = [...document.querySelectorAll('.lamp-rows button')].find(x => x.innerText.includes(t)); if (!b) throw new Error(`no lamp ${t}`); b.click(); }, t); };
  await a.titled(/Piece/); await a.see('.rail'); await a.button('Outputs'); await wait(500); await a.button('+ Light'); await a.see('.win.light'); await wait(500);

  await chip('Generic Dimmer + RGB'); await until('the lamp of ArtLux Show', async () => /First Head/.test(await finder())); await shot('1-yours'); assert.match(await finder(), /First Head[^]*yours/); ok('the lamp of ArtLux Show stands first, before anything is looked for, and says that it is yours');
  fs.writeFileSync(path.join(show, 'later.json'), JSON.stringify({ ...one, id: 'mine/second', manufacturer: 'Homemade', model: 'Second Head' })); await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await until('the new one', async () => /Second Head/.test(await finder())); ok('one that was added now is there without a new start');
  await row('Second Head'); await until('taken', async () => /Second Head/.test(await lamp())); await shot('2-taken'); assert.match(await says(), /Not checked with the real lamp: test it first\./); ok('one that nobody checked says so under its name');

  const bad = path.join(tmp, 'bad.gdtf'); fs.writeFileSync(bad, 'no lamp'); await chip('Homemade Second Head'); await a.folder(null); await chip('Import GDTF'); await wait(300); assert.doesNotMatch(await finder(), /cannot|no GDTF/); await a.folder(bad); await chip('Import GDTF'); await until('why not', async () => /no GDTF/.test(await finder())); await shot('3-refused'); assert.match(await lamp(), /Second Head/); ok('a file that is no lamp: it is said, and the lamp stays');
  // A dropped file, as the browser gives it.
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'drop-from'; document.body.append(i); }); await (await page.$('#drop-from')).uploadFile(path.join(LOCAL, 'Generic@CW_WW_2ch.gdtf'));
  await page.evaluate(() => { const d = new DataTransfer(), i = document.querySelector('#drop-from'), p = document.querySelector('.lamp-find'); d.items.add(i.files[0]); for (const t of ['dragover', 'drop']) p.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: d })); i.remove(); });
  await until('the dropped lamp', async () => /CW/i.test(await lamp())); const dropped = await lamp(); ok(`a dropped file is taken: ${dropped.trim()}`);
  await chip(dropped.trim()); await a.folder(path.join(LOCAL, 'Generic@RGBW_4ch.gdtf')); await chip('Import GDTF'); await until('the imported lamp', async () => /RGBW/i.test(await lamp())); await shot('4-imported'); assert.doesNotMatch(await says(), /Not checked/);
  const own = path.join(profile, 'fixture-profiles'); assert.equal(fs.readdirSync(own).length, 2); assert.deepEqual(fs.readdirSync(show).sort(), ['broken.json', 'later.json', 'mine.json']); ok(`${(await lamp()).trim()} by the dialog; both are kept in the app's own folder, none in the one of ArtLux Show`);

  await chip('DMXLight'); await wait(800); assert.match(await says(), /Dimmer|Colour/); await shot('5-node'); assert.match(await page.evaluate(() => document.querySelector('.n[data-n]').innerText), /#ffffff/i); ok('Colour reads as white while nobody uses it');
  const input = await page.evaluate(() => { const e = document.querySelector('.insp [aria-label="Dimmer"]'); e?.scrollIntoView({ block: 'nearest' }); return !!e; }); assert.ok(input, 'a Dimmer'); await page.click('.insp [aria-label="Dimmer"]', { count: 2 }); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.type('0.5'); await page.keyboard.press('Enter'); await wait(500); await shot('6-driven');
  const look = () => page.evaluate(() => document.querySelector('.insp .lamps canvas').toDataURL()); const half = await look(); ok('it has its inputs, and the window shows its light');
  a.menu('save'); const at = path.join(dir, 'room.json'); await until('saved', () => /RGBW/i.test(fs.readFileSync(at, 'utf8'))); const text = fs.readFileSync(at, 'utf8'); assert.ok(!text.includes('gdtf"') || !/[A-Z]:[\\/]/.test(text)); assert.doesNotMatch(text, /[A-Z]:\\\\|\.gdtf/); ok(`saved with its lamp (${Math.ceil(text.length / 1024)} KB), without where the file was`);
  assert.match(a.log(), /broken\.json is left out/); await a.close(); await a.end(); a = null; ok('the broken one is in the log');

  fs.rmSync(own, { recursive: true }); fs.rmSync(show, { recursive: true });
  a = await launch(profile, [dir]); page = a.page; await a.titled(/Piece/); await a.see('.rail'); await wait(500); await a.button('Outputs'); await a.see('.win.light'); await page.click('.win.light .bar'); await wait(400); await chip('DMXLight'); await wait(800); assert.match(await lamp(), /RGBW/i); await until('the same light', async () => await look() === half).catch(async () => assert.equal(await look(), half)); await shot('7-again');
  assert.deepEqual(a.errors, []); assert.ok(!fs.existsSync(show)); ok('opened again with both folders gone: the lamp is there and shines the same'); await a.kill(); a = null;
})().catch(e => { console.error(`BAD ${e.message}`); if (a) console.error(a.errors, a.log().slice(-3000)); process.exitCode = 1; }).finally(async () => { await killAll(); tidy?.(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
