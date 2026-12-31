// A table saved again while the piece plays, in the real app, hidden: the new row is seen, and a file that is half written or no table at all leaves the last good one. node tests/interactive/table-file.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-table-'))), dir = path.join(tmp, 'Towns'), csv = path.join(dir, 'assets/towns.csv'); let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name}`); }
const pixel = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3); });
const near = (c, rgb) => !!c && rgb.every((v, i) => Math.abs(v - c[i]) < 12), RED = [220, 30, 30], GREEN = [30, 200, 30], BLUE = [30, 30, 220];
/** The value beside the node: on the canvas it is not written while one sees it from afar. */
const town = () => a.page.evaluate(() => [...document.querySelectorAll('.insp .row')].find(r => r.querySelector('.k')?.textContent === 'Town' && r.querySelector('.now'))?.querySelector('.now').textContent ?? null), said = () => a.text('.insp .problems');
const shows = (name, rgb) => until(`${name} on the wall and beside the node`, async () => near(await pixel(), rgb) && (await town())?.includes(name));
/** As a program that saves: a new file takes the place of the old one. */
const swap = text => { const t = path.join(dir, 'assets/~towns.tmp'); fs.writeFileSync(t, text); fs.renameSync(t, csv); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); fs.writeFileSync(csv, 'Town;Colour\r\nOslo;#dc1e1e\r\n');
  const files = saveProject({ format: 1, name: 'Towns', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: {
    nodes: { towns: { use: 'artlux/table-file@1', at: [0, 0], set: { File: 'assets/towns.csv', Columns: 'Town\nColour: colour', Give: 'One row' } }, fill: { use: 'artlux/fill@1', at: [300, 0] }, wall: { use: 'artlux/screen@1', at: [600, 0], set: { Output: 'wall' } } },
    wires: [{ from: ['towns', 'Colour'], to: ['fill', 'Colour'] }, { from: ['fill', 'Picture'], to: ['wall', 'Picture'] }] } });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/Towns - /); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await a.button('Fit');

  await step('the row of the file is on the wall', async () => { await a.page.click('.cv .n[data-n="towns"] > .h .nm'); await a.see('.insp'); await shows('Oslo', RED); assert.equal(await said(), null); await shot('t1-oslo'); });
  await step('saved again while it plays: the new row, and the visit goes on', async () => { fs.writeFileSync(csv, 'Town;Colour\r\nRiga;#1ec81e\r\n'); await shows('Riga', GREEN); assert.equal(await said(), null); await shot('t2-riga'); });
  await step('saved by a program that puts a new file in its place', async () => { swap('Town;Colour\r\nOslo;#dc1e1e\r\n'); await shows('Oslo', RED); swap('Town;Colour\r\nRiga;#1ec81e\r\n'); await shows('Riga', GREEN); });
  await step('no table any more: the last good one stays, and the author reads it', async () => {
    fs.writeFileSync(csv, Buffer.from([0x50, 0x4b, 3, 4, 20, 0, 6, 0, 8, 0, 0, 0, 0x21, 0]));
    const seen = []; await until('it is said', async () => { seen.push(near(await pixel(), GREEN)); return /last good table is used/.test((await said()) ?? ''); });
    assert.ok(seen.every(Boolean), 'the wall never lost its colour'); assert.ok((await town()).includes('Riga')); console.log(`    ${await said()}`); await shot('t3-broken');
  });
  await step('a good one again: its row, and nothing is said any more', async () => { fs.writeFileSync(csv, 'Town;Colour\r\nBergen;#1e1edc\r\n'); await shows('Bergen', BLUE); await until('nothing is said', async () => (await said()) === null); await shot('t4-bergen'); });
  assert.deepEqual(a.errors, []); console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
