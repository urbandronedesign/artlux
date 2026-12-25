// The page of the table in a frame from another address, with its rules (CSP), played by a small app. Nobody sees a window.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { build, serve, chrome, card } = require('./browser.cjs');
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
    browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), protocolTimeout: 120000, defaultViewport: { width: 1280, height: 720 }, args: ['--no-first-run', ...card(), '--site-per-process', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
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
    water: { use: 'artlux/layer@1', at: [0, 0], in: { Scene: { value: 'assets/scenes/water' } } }, stones: { use: 'artlux/layer@1', at: [0, 200], set: { Pins: '{"inputs":[],"outputs":[],"events":["Tapped"]}' }, in: { Scene: { value: 'assets/scenes/stones' } } },
    ui: { use: 'puck:ui', at: [0, 400] }, ask1: { use: 'block:ask', at: [0, 500] }, ask2: { use: 'block:ask', at: [0, 600] }, table: { use: 'artlux/table@1', at: [400, 0], set: { Output: 'table' } } },
    wires: [{ from: ['water', '3D Scene'], to: ['table', 'Background'] }, { from: ['stones', '3D Scene'], to: ['table', '3D Scene'] }, { from: ['ui', 'Puck UI'], to: ['table', 'Puck UI'] }] } }),
  'blocks/ask.json': J({ format: 1, id: 'ask', name: 'Ask', inputs: [], outputs: [], graph: { nodes: { yes: { name: 'Yes', use: 'artlux/button@1', at: [0, 0], set: { Place: { x: 1300, y: 700 } } }, no: { name: 'No', use: 'artlux/button@1', at: [0, 90], in: { Show: { value: false } } } }, wires: [] } }),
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

    // A button in a block, and the block stands there twice.
    const yes = await t.frame().evaluate(() => [...document.querySelectorAll('[data-node=yes]')].map(e => { const b = e.getBoundingClientRect(); return { run: Number(e.closest('[data-run]').dataset.run), x: (b.left + b.width / 2) / innerWidth * 1660, y: (b.top + b.height / 2) / innerHeight * 934 }; }));
    await run(app => { app.hands.length = 0; app.taken.length = 0; }); for (const [i, b] of yes.entries()) await tap(960 + i, b.x, b.y);
    r = await run(app => ({ hands: app.hands, taken: app.taken })); const hidden = await t.frame().evaluate(() => document.querySelectorAll('[data-node=no]').length);
    ok('a block with a button is used twice: two buttons beside each other on the table, and each finger presses the one of its own copy', () => { assert.equal(yes.length, 2, J(yes)); assert.equal(hidden, 0); assert.ok(Math.abs(yes[0].x - 1300) < 2 && Math.abs(yes[0].y - 700) < 2 && yes[1].x > yes[0].x + 20, J(yes)); assert.deepEqual(r.hands.filter(h => h.kind === 'press').map(h => [h.run, h.node, h.pin]), yes.map(b => [b.run, 'yes', 'Pressed'])); assert.deepEqual(r.taken.map(x => x.on), ['page', 'page']); });
    await run((app, b) => { app.pucks = [[1, b.x - 45, b.y, 0]]; app.hands.length = 0; app.taken.length = 0; }, yes[0]); await wait(400); await tap(970, yes[0].x, yes[0].y); r = await run(app => ({ taken: app.taken, hands: app.hands })); await run(app => { app.pucks = [[1, 1300, 300, 0]]; }); await wait(300);
    ok('a hand that holds a puck beside the button of a block presses nothing', () => { assert.deepEqual(r.taken.map(x => x.on), ['band']); assert.deepEqual(r.hands.filter(h => h.kind === 'press'), []); });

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

    // A scene that never ends, twice: it alone is set aside.
    const parent = await run(app => app.played);
    fs.writeFileSync(path.join(assets, 'scenes/stones/scene.js'), 'export default ({ THREE }) => ({ layer() { const group = new THREE.Group(); return { group, update({ t }) { for (;;) {} } }; } });');
    await run(app => app.link.changed(['assets/scenes/stones/scene.js']));
    await run(app => app.wait(() => app.problems.some(p => /does not run/.test(p.text)) && app.readyAt && app.drawn.n > 5, 100000)); r = await run(app => ({ played: app.played, said: app.problems, ready: app.drawn.ready }));
    const button = await t.frame().evaluate(() => !!document.querySelector('[data-node=go]'));
    ok(`a scene that never ends: the app goes on (${r.played - parent} images meanwhile); then without this scene, with the other one and the pucks`, () => { assert.ok(button); assert.ok(r.ready); assert.equal(r.said.length, 1, J(r.said)); assert.match(J(r.said[0]), /stones/); assert.ok(r.played - parent > 200); });
    fs.copyFileSync(path.join(here, 'examples/stones/scene.js'), path.join(assets, 'scenes/stones/scene.js'));
    await run(async app => { app.readyAt = 0; app.link.changed(['assets/scenes/stones/scene.js']); await app.wait(() => !app.problems.length && app.readyAt && app.drawn.ready, 20000); });
    ok('it is repaired: it is back', () => {});

    // The graphics card, as the driver does it; nothing heavy is drawn.
    const lose = back => t.frame().evaluate(back => { const c = [...document.querySelectorAll('canvas')].find(c => c.getContext('webgl2')), x = c.getContext('webgl2').getExtension('WEBGL_lose_context'); x.loseContext(); if (back) setTimeout(() => x.restoreContext(), 500); }, back);
    let hellos = await run(app => app.hellos); await lose(true); await wait(5000); r = await run(app => [app.hellos, app.problems]); ok('the card is lost and back at once: the same page goes on', () => assert.deepEqual(r, [hellos, []]));
    await lose(false); await run((app, n) => app.wait(() => app.hellos > n && app.readyAt && app.drawn.ready, 20000), hellos); r = await run(app => app.problems); ok('it does not come back: a new page after some seconds, and no scene is blamed', () => assert.deepEqual(r, []));
    hellos = await run(app => app.hellos);
    fs.writeFileSync(path.join(assets, 'scenes/stones/scene.js'), "export default ({ THREE }) => { globalThis.many = Array.from({ length: 17 }, () => new THREE.WebGLRenderer()); return { layer: () => ({ group: new THREE.Group() }) }; };");
    await run(async app => { app.link.changed(['assets/scenes/stones/scene.js']); await app.wait(() => app.problems.some(x => /more than 6 are open/.test(x.text))); }); await wait(4000);
    r = [await run(app => [app.hellos, app.drawn.ready]), await t.frame().evaluate(() => [...document.querySelectorAll('canvas')].map(c => c.getContext('webgl2')?.isContextLost() ?? false))];
    ok('a scene that opens 17 graphics contexts: said, and the table keeps its own', () => { assert.deepEqual(r[0], [hellos, true]); assert.ok(r[1].every(x => !x)); });
    fs.copyFileSync(path.join(here, 'examples/stones/scene.js'), path.join(assets, 'scenes/stones/scene.js')); await run(async app => { app.link.changed(['assets/scenes/stones/scene.js']); await app.wait(() => !app.problems.length && app.drawn.ready, 20000); });

    // What a scene can do to the page.
    const stones = code => { fs.writeFileSync(path.join(assets, 'scenes/stones/scene.js'), `export default async ({ THREE }) => { ${code} };`); return run(app => app.link.changed(['assets/scenes/stones/scene.js'])); };
    await stones("return { layer: () => ({ group: new THREE.Group(), update() { if (!window.did) { window.did = true; document.body.innerHTML = ''; } } }) }");
    await run(app => app.wait(() => app.problems.some(p => /has removed it/.test(p.text)))); await wait(300);
    ok('a scene empties the page: put back, and said', () => {}); r = await t.frame().evaluate(() => [!!document.querySelector('canvas'), !!document.querySelector('[data-node=go]')]); ok('the canvas and the pucks are there', () => assert.deepEqual(r, [true, true]));
    for (const k of [1, 2, 3]) { const n = await run(app => app.hellos); await stones(`await null; setInterval(() => { (window.live ??= new Set()).add(${k}); }, 20); return { layer: () => ({ group: new THREE.Group() }) }`); if (k > 1) await run((app, n) => app.wait(() => app.hellos > n && app.readyAt && app.drawn.ready), n); else await wait(800); }
    await wait(300); r = await t.frame().evaluate(() => [...window.live]); ok('a timer of nobody, set after an await, is gone after the scene was saved again: with a new page', () => assert.deepEqual(r, [3]));
    hellos = await run(app => app.hellos); for (const k of [4, 5]) { await stones(`const live = window.live = new Set(); setInterval(() => live.add(${k}), 20); return { layer: () => ({ group: new THREE.Group() }) }`); if (k === 4) await run((app, n) => app.wait(() => app.hellos > n && app.readyAt && app.drawn.ready), hellos); await wait(800); }
    r = [await t.frame().evaluate(async () => { window.live.clear(); await new Promise(q => setTimeout(q, 200)); return [...window.live]; }), await run(app => app.hellos)]; ok('one set in make() ends with it, in the same page', () => assert.deepEqual(r, [[5], hellos + 1]));
    // It hides our picture.
    await stones("return { layer: () => ({ group: new THREE.Group(), update() { for (const e of document.querySelectorAll('canvas, .stage, .pages')) e.style.opacity = '0'; } }) }"); await run(app => app.wait(() => app.problems.some(p => /how the picture stands/.test(p.text)))); await wait(200);
    r = await t.frame().evaluate(() => [...document.querySelectorAll('canvas, .stage, .pages')].map(e => getComputedStyle(e).opacity)); ok('a scene makes the picture and the pages invisible: put back, and said', () => assert.deepEqual([...new Set(r)], ['1']));
    // It loads its page again and again.
    await stones("return { layer: () => { setTimeout(() => location.reload(), 300); return { group: new THREE.Group() }; } }");
    await run(app => app.wait(() => app.problems.some(p => /perhaps this code/.test(p.text)) && app.readyAt && app.drawn.ready, 60000)); hellos = await run(app => app.hellos); await wait(3000); r = await run(app => app.hellos); ok('a scene that loads the page again: found, and the page stays', () => assert.equal(r, hellos));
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
