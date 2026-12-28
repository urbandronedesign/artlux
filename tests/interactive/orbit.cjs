// The example with the mill in the real app, hidden, with made-up fingers on the glass of the table: node tests/interactive/orbit.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// One finger goes around, two zoom, three move it, a tap selects a part, two taps go back. What the camera does is read from what the app tells the page of the table.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-orbit-'))), dir = path.join(tmp, 'Orbit'), WIN = 'electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === "app://table/")';
const only = process.argv.includes('--only') ? new RegExp(process.argv[process.argv.indexOf('--only') + 1]) : null;
let a = null, w, shots = 0;
const shot = async name => { const c = await w.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png' }); await c.detach(); if (process.env.IX_SHOTS) { fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); fs.writeFileSync(path.join(process.env.IX_SHOTS, `${++shots}-${name}.png`), Buffer.from(data, 'base64')); } return data; };
async function step(name, f) { if (only && !only.test(name)) return; const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-1500)); throw e; } console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** Each image that the app sends: the pins of the camera and what is selected. */
const listen = () => a.page.evaluate(() => {
  const seen = window.seen = { now: {}, all: [], text: null }, post = MessagePort.prototype.postMessage;
  const look = (v, deep) => { if (!v || typeof v !== 'object' || deep > 6 || ArrayBuffer.isView(v)) return; if (v.use === 'artlux/orbit-camera@1' && v.in) { Object.assign(seen.now, v.in); seen.all.push({ t: performance.now(), ...seen.now }); if (seen.all.length > 5000) seen.all.shift(); return; } if (v.use === 'artlux/model-parts@1' && v.in) { seen.part = v.in['#part']; return; } for (const x of Array.isArray(v) ? v : Object.values(v)) look(x, deep + 1); };
  MessagePort.prototype.postMessage = function (m, ...r) { look(m, 0); return post.call(this, m, ...r); };
});
const cam = () => a.page.evaluate(() => ({ ...window.seen.now })), part = () => a.page.evaluate(() => window.seen.part ?? ''), mark = () => a.page.evaluate(() => { window.seen.all.length = 0; }), all = () => a.page.evaluate(() => window.seen.all.slice());
const rest = async () => { let was = ''; await until('the view rests', async () => { const s = JSON.stringify(await cam()), is = s === was; was = s; await wait(250); return is; }, 15000); return cam(); };
/** The largest step of a pin between two images. */
const jump = (l, pin) => l.slice(1).reduce((m, x, i) => Math.max(m, Math.abs(x[pin] - l[i][pin])), 0);
/** The same for a second, as the images may come slowly here: a leap would be endless fast. */
const speed = (l, pin) => l.slice(1).reduce((m, x, i) => Math.max(m, Math.abs(x[pin] - l[i][pin]) / Math.max(16, x.t - l[i].t) * 1000), 0);

(async () => {
  if (!process.argv.includes('--no-build')) build();
  fs.cpSync(path.join(root, 'examples/interactive-orbit'), dir, { recursive: true });
  a = await launch(path.join(tmp, 'profile'), [dir]); await a.titled(/^Orbit - /); await a.see('.rail'); await listen(); await a.button('Outputs'); await a.see('[data-output="table"] .glass');
  await a.page.evaluate(() => document.querySelector('[data-output="table"] [aria-label="A window of its own"]').click());
  await until('its page', () => a.main.run(`!!${WIN} && !${WIN}.webContents.isLoading()`)); w = await until('its page, for us', async () => (await a.browser.pages()).find(p => p.url() === 'app://table/')); await until('its size', () => w.evaluate(() => document.getElementById('glass')?.getBoundingClientRect().width > 100));
  const c = await w.createCDPSession(), box = await w.evaluate(() => { const r = document.getElementById('glass').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), on = new Map();
  const send = type => c.send('Input.dispatchTouchEvent', { type, touchPoints: [...on].map(([id, p]) => ({ id, x: box.x + p[0] / 1660 * box.w, y: box.y + p[1] / 934 * box.h })) });
  const down = async (id, x, y) => { on.set(id, [x, y]); await send('touchStart'); }, up = async (...ids) => { for (const id of ids) { on.delete(id); await send(on.size ? 'touchMove' : 'touchEnd'); } };
  const go = async (to, ms = 500) => { const from = new Map([...on].map(([k, p]) => [k, [...p]])), n = Math.round(ms / 16); for (let i = 1; i <= n; i++) { for (const [id, p] of from) { const q = to(id, i / n, p); on.set(id, q); } await send('touchMove'); await wait(12); } };
  /** Not waiting for the answer to the first word: drawn by a busy processor it may come so late that the tap is a finger that rests. */
  const tap = async (x, y) => { on.set(9, [x, y]); const a = send('touchStart'); await wait(60); on.delete(9); await Promise.all([a, send(on.size ? 'touchMove' : 'touchEnd')]); };
  /** Not waiting for each answer: drawn by the processor, an image may take longer than the pause between two taps. */
  const twice = async (x, y) => { const all = []; for (let k = 0; k < 2; k++) { on.set(9, [x + k, y]); all.push(send('touchStart')); await wait(60); on.delete(9); all.push(send('touchEnd')); await wait(90); } await Promise.all(all); };
  await until('the mill', async () => (await cam()).Distance > 0, 20000); await wait(1500); const first = await rest();

  await step('the table shows the picture of the Renderer, and the first view is that of the block', async () => { assert.ok(Math.abs(first.Distance - 1900) < 1 && Math.abs(first.Yaw - 0.08) < 1e-3 && Math.abs(first.Pitch - 0.05) < 1e-3, JSON.stringify(first)); await shot('first-view'); assert.equal(await a.main.run(`${WIN}.isVisible()`), false); });
  await step('one finger goes around it: no jump, it runs on a little and rests', async () => {
    await mark(); await down(1, 700, 500); await wait(120); await go((_, u, p) => [700 + 300 * u, 500 - 60 * u]); const end = await cam(); await up(1); const r = await rest(), l = await all();
    assert.ok(Math.abs(r.Yaw - first.Yaw) > 0.1, JSON.stringify(r)); assert.equal(r.Distance, first.Distance); assert.ok(Math.abs(r.Yaw - end.Yaw) > 1e-4, 'it runs on'); assert.ok(jump(l, 'Yaw') < 0.03, `jump ${jump(l, 'Yaw')}`); await shot('one-finger');
  });
  await step('two fingers zoom, twice as far apart is twice as near; pulled together they do nothing else; the limits hold', async () => {
    const was = await rest(); await mark(); await down(1, 700, 500); await wait(30); await down(2, 860, 500); await wait(150); await go((id, u) => [id === 1 ? 700 - 80 * u : 860 + 80 * u, 500], 600); await wait(100); await up(1); await wait(60); await up(2); const near = await rest(), l = await all();
    console.log(`    ${was.Distance.toFixed(0)} → ${near.Distance.toFixed(0)}, largest step ${jump(l, 'Distance').toFixed(1)}`); assert.ok(near.Distance / was.Distance > 0.44 && near.Distance / was.Distance < 0.62, `${near.Distance / was.Distance}`); assert.ok(Math.abs(near.Yaw - was.Yaw) < 1e-6 && Math.abs(near.Pitch - was.Pitch) < 1e-6); assert.ok(jump(l, 'Distance') < 160); await shot('two-fingers');
    await down(1, 700, 400); await down(2, 900, 400); await wait(150); await go((id, u, p) => [(id === 1 ? 700 : 900) + 200 * u, 400 + 100 * u]); await up(1, 2); const same = await rest(); assert.ok(Math.abs(same.Distance / near.Distance - 1) < 0.02, 'a pull of two is no zoom'); assert.ok(Math.abs(same.Yaw - near.Yaw) < 1e-6);
    for (let k = 0; k < 3; k++) { await down(1, 760, 500); await down(2, 840, 500); await wait(120); await go((id, u) => [id === 1 ? 760 - 400 * u : 840 + 400 * u, 500], 300); await up(1, 2); } assert.ok((await rest()).Distance < 750, `${(await cam()).Distance}`); assert.ok((await all()).every(x => x.Distance >= 699.9)); await shot('nearest');
  });
  await step('three fingers move it, and a puck that is put down and pulled moves nothing', async () => {
    const was = await rest(); await mark(); await down(1, 700, 600); await down(2, 780, 560); await down(3, 850, 620); await wait(400); await go((id, u, p) => [[700, 780, 850][id - 1] + 160 * u, [600, 560, 620][id - 1] - 60 * u]); await up(1); await up(2); await wait(50); await up(3); const r = await rest();
    assert.ok(Math.hypot(r['Target X'] - was['Target X'], r['Target Y'] - was['Target Y'], r['Target Z'] - was['Target Z']) > 40, JSON.stringify([was, r])); assert.ok(Math.abs(r.Distance - was.Distance) < 1 && Math.abs(r.Yaw - was.Yaw) < 1e-6); await shot('three-fingers');
    const { testFeet } = await import(require('node:url').pathToFileURL(path.join(root, 'packages/ix-play/src/index.ts'))); const feet = (x, y, t = 0) => testFeet(1, x, y, t).map(p => [p.x, p.y]), f = feet(500, 400);
    for (let i = 0; i < 3; i++) on.set(20 + i, f[i]); await send('touchStart'); await wait(600); await go((id, u) => feet(500 + 300 * u, 400, 40 * u)[id - 20], 700); await wait(300); assert.deepEqual(await rest(), r, 'a puck is no hand');
    // With the puck there, a finger goes on as before.
    await down(1, 1200, 600); await wait(120); await go((id, u, p) => (id === 1 ? [1200 - 200 * u, 600] : p), 300); await up(1); assert.ok(Math.abs((await rest()).Yaw - r.Yaw) > 0.05); await up(20, 21, 22); await wait(1300);
  });
  await step('two taps: back to the first view, softly, and nothing is selected', async () => {
    await down(1, 500, 600); await wait(120); await go((_, u) => [500 + 200 * u, 600], 300); await up(1); await rest(); await mark(); await twice(200, 150); await wait(400); const r = await rest(), l = await all(); for (const k of Object.keys(first)) if (typeof first[k] === 'number') assert.ok(Math.abs(r[k] - first[k]) < 0.5, `${k}: ${r[k]}`); console.log(`    largest step ${jump(l, 'Distance').toFixed(0)}, fastest ${speed(l, 'Distance').toFixed(0)} in a second, ${l.length} images`); assert.ok(speed(l, 'Distance') < 8000 && l.length > 8); assert.equal(await part(), '');
  });
  const find = async () => { /* Where the parts are now, by asking the glass at many places. */ const out = {}; for (const [x, y] of [[830, 200], [830, 260], [830, 320], [830, 520], [880, 560], [830, 640], [760, 440]]) { await tap(x, y); await wait(500); const n = await part(); if (n && !out[n]) { out[n] = [x, y]; await shot(`part-${n}`); } await tap(120, 120); await wait(450); await twice(400, 100); await wait(300); await rest(); } return out; };
  await step('a tap selects a part: it is lit, named, and the view turns to it; a tap beside it clears; a pull selects nothing', async () => {
    const parts = await find(); console.log(`    ${JSON.stringify(parts)}`); assert.ok(Object.keys(parts).length >= 2, JSON.stringify(parts)); const [x, y] = Object.entries(parts).find(([n]) => n !== 'Wheel')[1];
    const was = await rest(); await mark(); await tap(x, y); await until('it is selected', async () => await part() !== ''); /* A wing may pass there just now. */ const name = await part(); await wait(300); const r = await rest(), l = await all(); /* The tower and the wheel fill half of the picture from here already. */ assert.ok(name !== 'Roof' || r.Distance < was.Distance - 50, JSON.stringify([was, r])); assert.ok(Math.abs(r['Target Y'] - was['Target Y']) > 5, 'it looks there'); assert.ok(speed(l, 'Distance') < 8000, `${speed(l, 'Distance')}`); await wait(900); await shot('selected');
    await down(1, 830, 500); await wait(100); await go((_, u) => [830 + 120 * u, 500], 300); await up(1); await rest(); assert.equal(await part(), name, 'a pull changes nothing'); await tap(60, 60); await until('nothing is selected', async () => await part() === '');
  });
  await step('the author reads the names of the parts at the model, and does not have to open Blender', async () => {
    const id = Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8')).root.nodes).find(([, n]) => n.use === 'artlux/model-file@1')[0]; await a.button('Canvas'); await a.lean(); await a.page.click(`.n[data-n="${id}"] > .h .nm`);
    const names = await until('the names', () => a.page.evaluate(() => { const l = [...document.querySelectorAll('.names button')].map(b => b.textContent); return l.length ? l : null; })); assert.deepEqual(names, ['Tower', 'Roof', 'Wheel', 'Door']);
    const c = await a.page.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png' }); if (process.env.IX_SHOTS) fs.writeFileSync(path.join(process.env.IX_SHOTS, 'details.png'), Buffer.from(data, 'base64'));
  });
  await a.close(); await a.end(); a = null;
})().catch(e => { console.error(`BAD ${e.message}`); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); if (!process.env.IX_OUT && !process.argv.includes('--no-build')) fs.rmSync(path.join(root, `dist/interactive-run-${process.pid}`), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
