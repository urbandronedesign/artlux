// The page of the table in a frame from another address, with its rules (CSP), played by a small app. Nobody sees a window.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { build, serve, chrome } = require('./browser.cjs');
const here = path.join(__dirname, '..'), wait = ms => new Promise(q => setTimeout(q, ms));

/** `assets`: the folder that is `assets` of the project. */
async function table(assets, args = '') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-table-')), servers = [];
  let browser = null;
  const stop = async () => { await browser?.close().catch(() => {}); for (const s of servers) s.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
  try {
    await Promise.all([build(path.join(dir, 'app'), 'app.html'), build(path.join(dir, 'table'), 'index.html', path.join(here, 'src/table-page'))]);
    // The rules are written by the package itself.
    const { tablePolicy } = await import('../src/table-page/link.ts');
    const app = await serve(path.join(dir, 'app'), { assets }); servers.push(app);
    let rules = ''; const page = await serve(path.join(dir, 'table'), {}, (q, a) => { a.setHeader('content-security-policy', rules); return false; }, '127.0.0.2'); servers.push(page);
    rules = tablePolicy(page.url.slice(0, -1), app.url.slice(0, -1));
    browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), protocolTimeout: 120000, defaultViewport: { width: 1280, height: 720 }, args: ['--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--site-per-process', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
    const p = await browser.newPage(), errors = [];
    p.on('console', m => { if (['error', 'warn'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`); }); p.on('pageerror', e => errors.push(`thrown: ${e.message}`));
    // The app does this with the process id of the frame. Here: the process of this browser that works without a break.
    const info = await browser.target().createCDPSession(), load = async () => new Map((await info.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer').map(x => [x.id, x.cpuTime]));
    await p.exposeFunction('endPage', async () => { const a = await load(); await wait(500); const [pid, busy] = [...await load()].map(([id, t]) => [id, t - (a.get(id) ?? t)]).sort((x, y) => y[1] - x[1])[0]; if (busy > 0.4) { process.kill(pid); await wait(300); } });
    await p.goto(`${app.url}app.html?page=${encodeURIComponent(page.url + 'index.html')}${args}`); await p.waitForFunction('window.ready === true');
    return { p, errors, browser, stop, frame: () => p.frames().find(f => f.url().startsWith(page.url)) };
  } catch (e) { await stop(); throw e; }
}
module.exports = { table, wait };

const J = JSON.stringify;
const PROJECT = {
  'project.json': J({ format: 1, name: 'Test', root: { nodes: {
    water: { use: 'artlux/layer@1', at: [0, 0], in: { Scene: { value: 'assets/scenes/water' } } }, stones: { use: 'artlux/layer@1', at: [0, 200], in: { Scene: { value: 'assets/scenes/stones' } } },
    ui: { use: 'puck:ui', at: [0, 400] }, table: { use: 'artlux/table@1', at: [400, 0], set: { Output: 'table' } } },
    wires: [{ from: ['water', '3D Scene'], to: ['table', 'Background'] }, { from: ['stones', '3D Scene'], to: ['table', '3D Scene'] }, { from: ['ui', 'Puck UI'], to: ['table', 'Puck UI'] }] } }),
  'pucks/ui.json': J({ format: 1, id: 'ui', name: 'PuckUI', inputs: [], outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: {
    go: { name: 'Go', use: 'artlux/button@1', at: [0, 0], set: { 'On Page': 'Home', Place: { x: 0, y: 84 }, Size: 24 } }, page: { use: 'artlux/puck-page@1', at: [200, 0], in: { Page: { value: 'Home' } } }, out: { use: 'out', at: [400, 0] } }, wires: [{ from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } }),
  'channels.json': J({ format: 1, channels: {} }), 'room.json': J({ format: 1, outputs: { table: { name: 'Table', kind: 'table', heightMm: 934, widthMm: 1660 } } }),
};
async function main() {
  let failed = 0; const began = Date.now(), ok = (name, f) => { try { f(); console.log(`ok  ${name}`); } catch (e) { failed++; console.log(`BAD ${name}\n    ${e.message.split('\n').slice(0, 12).join('\n    ')}`); } };
  const assets = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-assets-')); for (const n of ['water', 'stones']) fs.cpSync(path.join(here, 'examples', n), path.join(assets, 'scenes', n), { recursive: true });
  const t = await table(assets);
  try {
    const { p } = t, run = (f, ...a) => p.evaluate(`(${f})(window.app, ...${J(a)})`), shot = () => p.screenshot({ encoding: 'base64' });
    await run((app, files) => app.open(files), PROJECT);
    await run(app => app.wait(() => app.readyAt, 30000));
    let r = await run(app => ({ ms: Math.round(app.readyAt - app.startAt), problems: app.problems, hellos: app.hellos }));
    ok(`the page says HELLO, is told all, and is whole after ${r.ms} ms`, () => { assert.deepEqual(r.problems, []); assert.equal(r.hellos, 1); });
    ok('its rules let it draw: nothing in the console', () => assert.deepEqual(t.errors, []));

    // Taps: on a stone, on a button, in the band, on nothing.
    await run(app => { app.pucks = [[1, 1300, 300, 0]]; }); await wait(700);
    if (process.argv.includes('--out')) fs.writeFileSync(path.join(process.argv.at(-1), 'table-page.png'), Buffer.from(await shot(), 'base64'));
    const at = await t.frame().evaluate(() => { const b = document.querySelector('[data-node=go]').getBoundingClientRect(); return { x: (b.left + b.width / 2) / innerWidth * 1660, y: (b.top + b.height / 2) / innerHeight * 934 }; });
    const tap = async (id, x, y) => { await run((app, id, x, y) => { app.fingers = [{ id, x, y }]; }, id, x, y); await wait(150); await run(app => { app.fingers = []; }); await wait(150); };
    await tap(901, at.x, at.y); await tap(902, 1300, 252); await tap(903, 20, 20);
    let stone = null; for (let k = 0; k < 40 && !stone; k++) { await tap(910 + k, 1660 * (0.15 + 0.03 * (k % 10)), 934 * (0.16 + 0.04 * Math.floor(k / 10))); stone = (await run(app => app.taken)).find(x => x.on === 'scene'); }
    r = await run(app => ({ taken: app.taken, hands: app.hands }));
    ok('a finger: a button of the page, nobody in the band of the puck, nobody on the water, a stone of the scene', () => { const on = id => r.taken.find(x => x.id % 1000 === id || x.id === id)?.on; assert.equal(r.taken[0].on, 'page'); assert.equal(r.taken[0].node, 'go'); assert.equal(r.taken[1].on, 'band', J(r.taken.slice(0, 4))); assert.equal(r.taken[2].on, 'nobody', J(on(903))); assert.equal(stone?.node, 'stones'); });
    ok('what was touched comes back as hands, with run, node and pin', () => { assert.ok(r.hands.some(h => h.kind === 'press' && h.node === 'go' && h.pin === 'Pressed'), J(r.hands)); assert.ok(r.hands.some(h => h.kind === 'press' && h.node === 'stones' && h.pin === 'Tapped'), J(r.hands)); });

    // The author drags a node: an edit in each image.
    r = await run(async app => { app.reads = []; app.gaps = []; app.project_ms = []; const read = app.reads; for (let k = 0; k < 90; k++) { app.edit(p => { p.root.nodes.stones.at = [k, 200]; }); await new Promise(requestAnimationFrame); } const m = app.project_ms.sort((a, b) => a - b), g = app.gaps.sort((a, b) => a - b); return { reads: read.length, median: m[m.length >> 1], worst: m.at(-1), gap: g[g.length >> 1], far: g.at(-1) }; });
    ok(`a node is dragged for 90 images: nothing is loaded again; project() and image() take ${r.median.toFixed(2)} ms (worst ${r.worst.toFixed(1)}), from image to image ${r.gap.toFixed(0)} (worst ${r.far.toFixed(0)})`, () => { assert.equal(r.reads, 0); assert.ok(r.median < 3); });

    // A saved file.
    fs.appendFileSync(path.join(assets, 'scenes/stones/scene.js'), '\nthrow new Error("half written");\n');
    await run(async app => { app.link.changed(['assets/scenes/stones/scene.js']); await app.wait(() => app.problems.length); }); r = await run(app => app.problems);
    ok('a scene is saved with a mistake: said, with its line; the old one plays on', () => { assert.match(r[0].text, /half written.*line \d+/); });
    fs.copyFileSync(path.join(here, 'examples/stones/scene.js'), path.join(assets, 'scenes/stones/scene.js'));
    await run(async app => { app.link.changed(['assets/scenes/stones/scene.js']); await app.wait(() => !app.problems.length); });
    ok('it is repaired: gone', () => {});

    // Reload, then the process dies.
    await run(async app => { app.load(); await app.wait(() => app.hellos === 2 && app.readyAt); }); r = await run(app => ({ hellos: app.hellos, ms: Math.round(app.readyAt - app.startAt) }));
    ok(`loaded again: whole after ${r.ms} ms, from the messages alone`, () => assert.equal(r.hellos, 2));
    await t.frame().goto('chrome://crash').catch(() => {});
    await run(app => app.wait(() => app.dead === 1 && app.hellos === 3 && app.readyAt, 15000));
    ok('its process dies: found dead, loaded again, whole', () => {});

    // A scene that never ends, three times: the pages of the pucks stay.
    const parent = await run(app => app.played);
    fs.writeFileSync(path.join(assets, 'scenes/stones/scene.js'), 'export default ({ THREE }) => ({ layer() { const group = new THREE.Group(); return { group, update({ t }) { for (;;) {} } }; } });');
    await run(app => app.link.changed(['assets/scenes/stones/scene.js']));
    await run(app => app.wait(() => app.problems.some(p => /3D scenes are off/.test(p.text)) && app.readyAt && app.drawn.n > 5, 100000)); r = await run(app => ({ played: app.played, off: app.problems[0].text }));
    const button = await t.frame().evaluate(() => !!document.querySelector('[data-node=go]'));
    ok(`a scene that never ends: the app goes on (${r.played - parent} images meanwhile); then without the 3D, with the pucks`, () => { assert.ok(button); assert.match(r.off, /"assets\/scenes\/stones" took too long/); assert.ok(r.played - parent > 200); });
    fs.copyFileSync(path.join(here, 'examples/stones/scene.js'), path.join(assets, 'scenes/stones/scene.js'));
    await run(async app => { app.readyAt = 0; app.link.changed(['assets/scenes/stones/scene.js']); await app.wait(() => !app.problems.length && app.readyAt && app.drawn.ready, 20000); });
    ok('it is repaired: the 3D is back', () => {});

    // What a scene can do to the page.
    const stones = code => { fs.writeFileSync(path.join(assets, 'scenes/stones/scene.js'), `export default ({ THREE }) => { ${code} };`); return run(app => app.link.changed(['assets/scenes/stones/scene.js'])); };
    await stones("return { layer: () => ({ group: new THREE.Group(), update() { if (!window.did) { window.did = true; document.body.innerHTML = ''; } } }) }");
    await run(app => app.wait(() => app.problems.some(p => /has removed it/.test(p.text)))); await wait(300);
    ok('a scene empties the page: put back, and said', () => {}); r = await t.frame().evaluate(() => [!!document.querySelector('canvas'), !!document.querySelector('[data-node=go]')]); ok('the canvas and the pucks are there', () => assert.deepEqual(r, [true, true]));
    for (const k of [1, 2, 3]) { const n = await run(app => app.hellos); await stones(`setInterval(() => { (window.live ??= new Set()).add(${k}); }, 20); return { layer: () => ({ group: new THREE.Group() }) }`); if (k > 1) await run((app, n) => app.wait(() => app.hellos > n && app.readyAt && app.drawn.ready), n); else await wait(800); }
    await wait(300); r = await t.frame().evaluate(() => [...window.live]); ok('a timer of a scene is gone after it was saved again', () => assert.deepEqual(r, [3]));
    fs.copyFileSync(path.join(here, 'examples/stones/scene.js'), path.join(assets, 'scenes/stones/scene.js'));

    // The real glass: raw points.
    await run((app, files) => { app.pucks = []; app.reports = []; app.open(files, 'glass'); }, PROJECT); await run(app => app.wait(() => app.drawn?.ready && app.reports.length));
    const cdp = await p.createCDPSession(), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
    await run(app => { app.reports = []; }); await touch('touchStart', [[1, 640, 360]]); await touch('touchStart', [[1, 640, 360], [2, 320, 180]]); await touch('touchMove', [[1, 650, 360], [2, 330, 180]]); await touch('touchEnd', []); await wait(200);
    r = await run(app => ({ reports: app.reports, now: performance.now() }));
    ok('the points of the glass, in mm, one report for each of the table, none after now', () => { const n = r.reports.map(x => x.points.length); assert.equal(n[0], 1, J(r.reports)); assert.equal(Math.max(...n), 2); assert.equal(n.at(-1), 0); const both = r.reports.find(x => x.points.length === 2 && Math.abs(x.points[0].x - 650 / 1280 * 1660) < 0.5); assert.ok(both && Math.abs(both.points[1].x - 330 / 1280 * 1660) < 0.5, J(r.reports)); assert.ok(r.reports.every((x, i, a) => x.t <= r.now && (!i || x.t >= a[i - 1].t))); });
    ok('nothing else in the console', () => assert.deepEqual(t.errors.filter(e => !/half written/.test(e)), []));
  } finally { await t.stop(); fs.rmSync(assets, { recursive: true, force: true }); }
  console.log(`${failed ? `${failed} BAD` : 'all good'}, ${((Date.now() - began) / 1000).toFixed(0)} s`); process.exit(failed ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
