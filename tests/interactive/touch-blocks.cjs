// The blocks of the library that want a finger, each in the whole app, hidden: once on the window of a screen, once on the table, whose Background shows the same picture.
//   node tests/interactive/touch-blocks.cjs [--no-build] [block …]. Only made-up fingers, no window is shown. What each block does with a tap is tested in packages/ix-blocks; here: the finger gets there.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
Object.assign(process.env, { ARTLUX_IX_OUTPUT: 'browser', ARTLUX_NVWARP_PRETEND: '1', ARTLUX_IX_SOFTWARE: '1' });
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs'), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-touch-'))), load = f => import(pathToFileURL(path.join(root, f))), only = process.argv.slice(2).filter(x => !x.startsWith('--')), LIB = path.join(root, 'packages/ix-blocks/library');
let a = null;
const WIDE = 1000 * 16 / 9;
/** `at`: the finger, in units from the middle. `pull`: where it goes. `sees`: what must be another one afterwards, out of all that the page of the drawings is told. */
const BLOCKS = {
  attract: { files: { Picture: 'slides/examples/hills.jpg' }, event: 'Start', at: [[0, 0], [300, 200]] },
  story: { files: { 'Picture 1': 'slides/examples/hills.jpg' }, at: [[700, 0], [700, 0]], text: true },
  find: { files: { Picture: 'slides/examples/hills.jpg' }, event: 'Found', at: [[344, -247], [-520, -20]] },
  quiz: { files: {}, at: 'answers', text: true },
  compare: { files: { Before: 'compare/examples/before.jpg', After: 'compare/examples/after.jpg' }, at: [[200, 0], [-300, 0]], pull: [[-413, 50], [437, 50]] },
  'through-time': { files: { Picture: 'slides/examples/hills.jpg' }, at: [[200, 100], [-300, 100]], pull: [[-613, 100], [587, 100]] },
};
(async () => {
  if (!process.argv.includes('--no-build')) build();
  await load('packages/ix-map/test/hook.ts'); const { saveProject } = await load('packages/ix-project/src/index.ts'), { alone, change, connect } = await load('packages/ix-blocks/test/stage.ts'), { n } = await load('packages/ix-blocks/src/make.ts');
  for (const [id, b] of Object.entries(BLOCKS).filter(([id]) => !only.length || only.includes(id))) {
    const began = Date.now(), dir = path.join(tmp, id); let p = change(alone(id), [connect('it.Wall', 'table.Background')]); fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
    for (const [pin, f] of Object.entries(b.files)) { const to = path.basename(f), node = `f${pin.replace(/\W/g, '')}`; fs.copyFileSync(path.join(LIB, f), path.join(dir, 'assets', to)); p = change(p, [{ do: 'addNode', graph: 'root', id: node, node: { ...n('image-file', {}, { set: { File: `assets/${to}` } }), at: [-300, 0] } }, connect(`${node}.Picture`, `it.${pin}`)]); }
    if (b.event) p = change(p, [{ do: 'setOutput', id: 'probe', output: { kind: 'screen', name: 'Probe', width: 320, height: 180 } }, ...[['count', 'counter', { Max: 100 }], ['bar', 'rectangle', {}], ['sheet', 'renderer-2d', {}]].map(([k, u, v], i) => ({ do: 'addNode', graph: 'root', id: k, node: { ...n(u, v), at: [600 + 200 * i, 900] } })), { do: 'addNode', graph: 'root', id: 'probe', node: { ...n('screen', {}, { set: { Output: 'probe' } }), at: [1300, 900] } }, connect(`it.${b.event}`, 'count.Up'), connect('count.Value', 'bar.Width'), connect('bar.Layer', 'sheet.Layers'), connect('sheet.Picture', 'probe.Picture')]);
    for (const [f, text] of Object.entries(saveProject(p))) { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); }
    a = await launch(path.join(tmp, `profile-${id}`), [dir]); await a.see('.rail');
    await a.page.evaluate(() => { const seen = window.seen = {}, post = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (m, ...r) { if (m?.kind === 'image' && m.changed) for (const c of m.changed) Object.assign(seen[String(c.key ?? `${c.run}/${c.node}`)] ??= { use: c.use }, c.in); return post.call(this, m, ...r); }; });
    if (!await a.has('[data-output="wall"]')) await a.button('Outputs');
    for (const o of ['wall', 'table']) { await a.see(`[data-output="${o}"]`); await a.page.evaluate(o => { [...document.querySelectorAll(`[data-output="${o}"] button`)].find(x => x.textContent.trim() === 'A window of its own' || x.ariaLabel === 'A window of its own').click(); }, o); await wait(300); }
    const find = async (what, is) => until(what, async () => { for (const p of await a.browser.pages()) try { if (await is(p)) return p; } catch { /* It goes just now. */ } }, 30000);
    const wall = () => find('the window of the screen', p => p.evaluate(() => /^out-/.test(window.name) && innerWidth > 100)), table = () => find('the table', async p => p.url() === 'app://table/' && await p.evaluate(() => document.getElementById('glass')?.getBoundingClientRect().width > 100));
    await wall(); await table();
    await a.main.run(`electron.BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().startsWith('app://studio/')).forEach(w => w.webContents.forcefullyCrashRenderer())`);
    await until('the drawings', () => a.page.evaluate(() => Object.keys(window.seen).length > 3), 30000); await wait(4000);
    const all = () => a.page.evaluate(() => JSON.parse(JSON.stringify(window.seen))), texts = async () => Object.values(await all()).filter(x => typeof x.Text === 'string' || Array.isArray(x.Text)).map(x => JSON.stringify(x.Text)), count = async () => { const v = Object.entries(await all()).find(([k]) => k.endsWith('/bar'))?.[1].Width; return Array.isArray(v) ? v[0] : v; };
    const answers = async () => { const l = Object.values(await all()).filter(x => Array.isArray(x.At) && x.At.length >= 2 && x.Width !== undefined); return l[0]?.At ?? []; };
    const seenNow = async () => (b.event ? await count() : JSON.stringify(b.text ? await texts() : await all()));
    for (const [i, [name, pageOf]] of [['screen', wall], ['table', table]].entries()) {
      // Drawn by a busy processor, the page of the outputs can be taken for dead and come again: its window of now.
      const page = await pageOf();
      const box = await page.evaluate(t => { const r = t ? document.getElementById('glass').getBoundingClientRect() : { x: 0, y: 0, width: innerWidth, height: innerHeight }; return { x: r.x, y: r.y, w: r.width, h: r.height }; }, name === 'table'), c = await page.createCDPSession();
      const places = b.at === 'answers' ? (await answers()).map(p => [p.x, p.y]) : b.at; assert.ok(places[i], `${id}: no place for a finger`);
      const send = (type, [x, y] = []) => c.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ id: 1, x: box.x + (x / WIDE + 0.5) * box.w, y: box.y + (y / 1000 + 0.5) * box.h }] });
      let was = ''; if (b.pull) was = 'nobody'; else if (!b.event) await until(`${id} rests`, async () => { const s = await seenNow(), same = s === was; was = s; await wait(200); return same; }, 15000); else was = await seenNow();
      const under = async () => { const x = b.pull[i][0]; return Object.values(await all()).some(v => JSON.stringify(v).match(/-?\d+(\.\d+)?/g)?.some(n => Math.abs(+n - x) < 12)); }; if (b.pull) assert.equal(await under(), false, 'the place must be a new one');
      const from = places[i]; await send('touchStart', from); await wait(60);
      if (b.pull) for (let k = 1; k <= 20; k++) { const to = b.pull[i]; await send('touchMove', [from[0] + (to[0] - from[0]) * k / 20, from[1] + (to[1] - from[1]) * k / 20]); await wait(16); }
      // A finger that stays: something that is drawn stands under it. By itself it may sway, so "another one than before" would prove nothing.
      if (b.pull) await until(`${id} on the ${name}: the line under the finger`, under, 8000).catch(async e => { throw new Error(`${e.message} ${JSON.stringify(await all()).slice(0, 2500)}`); });
      await send('touchEnd'); if (!b.pull) await until(`${id} on the ${name}: a finger at ${from}`, async () => await seenNow() !== was, /* The next question comes when the answer has been read. */ b.at === 'answers' ? 30000 : 6000).catch(async e => { throw new Error(`${e.message} ${String(was).slice(0, 600)}`); });
      if (process.env.IX_SHOTS && name === 'table') { await wait(1200); const { data } = await c.send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); fs.writeFileSync(path.join(process.env.IX_SHOTS, `block-${id}.png`), Buffer.from(data, 'base64')); }
      if (process.env.IX_SAY) console.log(id, name, String(was).slice(0, 300), '→', String(await seenNow()).slice(0, 300));
      await wait(1500);
    }
    assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length'), 0); await a.close(); await a.end(); a = null; console.log(`ok  ${id}: on a screen and on the table (${((Date.now() - began) / 1000).toFixed(0)} s)`);
  }
})().catch(e => { console.error(`BAD ${e.message} ${e.stack.split("\n").filter(l => l.includes("touch-blocks")).map(l => l.trim()).join(" ")}`); if (a) console.error(a.errors, a.log().slice(-1500)); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); if (!process.env.IX_OUT && !process.argv.includes('--no-build')) fs.rmSync(path.join(root, `dist/interactive-run-${process.pid}`), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
