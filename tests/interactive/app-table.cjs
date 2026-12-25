// The table in the room, in the real app, hidden: node tests/interactive/app-table.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Its window is never shown, and every display here is only a name: what a real one does (scaling, a cable that is pulled, true millimetres) needs one.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, glass, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-table-'))), at = (...p) => path.join(tmp, ...p), profile = at('profile'), dir = at('Room');
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
let a = null, done = 0;
const shot = async (p, name) => { if (!process.env.IX_SHOTS) return; const c = await p.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png' }); await c.detach(); fs.writeFileSync(path.join(process.env.IX_SHOTS, `${name}.png`), Buffer.from(data, 'base64')); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot(a.page, 'FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }

const WIN = 'electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === "app://table/")';
const count = () => a.main.run('electron.BrowserWindow.getAllWindows().length'), pid = () => a.main.run(`${WIN}?.webContents.getOSProcessId() ?? 0`);
/** The page in the room. Not before it stands: a debugger that comes earlier may stop it. */
const inRoom = async () => { await until('its page', () => a.main.run(`!!${WIN} && !${WIN}.webContents.isLoading()`)); return until('its page, for us', async () => (await a.browser.pages()).find(p => p.url() === 'app://table/')); };
const word = async () => (await a.text('[data-output="table"] .state')) ?? 'closed';
const tool = name => a.page.evaluate(n => { document.querySelector(`[data-output="table"] [aria-label="${n}"]`).click(); }, name);
/** Of the piece: what was pressed changes it, once for each press. */
const state = () => a.page.evaluate(() => [...document.querySelectorAll('.ixp-table .bar .who .bt')].map(b => b.getAttribute('aria-pressed')).join());
/** From what is kept for a crash, every other second. */
const counted = () => { try { return JSON.parse(json(path.join(profile, 'recovery/visit.json')).visit).play.visit.channels.taps; } catch { return 0; } };
const area = p => p.evaluate(() => { const r = document.querySelector('.stage canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, W: innerWidth, H: innerHeight }; });
const bright = async p => { const c = await p.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png' }); await c.detach(); return a.page.evaluate(async d => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const e = document.createElement('canvas'); e.width = i.width; e.height = i.height; const g = e.getContext('2d'); g.drawImage(i, 0, 0); const at = (x, y) => [...g.getImageData(Math.round(x * (i.width - 1)), Math.round(y * (i.height - 1)), 1, 1).data].slice(0, 3); return { middle: at(0.5, 0.5), left: at(0.01, 0.5), top: at(0.5, 0.01) }; }, data); };
const red = c => c[0] > 150 && c[1] < 80 && c[2] < 80, black = c => c.every(v => v < 8);
/** Fingers and feet on the glass in the room, in mm of the table, as Windows would give them. */
async function hands(p) {
  const c = await p.createCDPSession(), touch = async (type, points) => { const r = await area(p); await c.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(q => ({ id: q.id, x: r.x + q.x / 1660 * r.w, y: r.y + q.y / 930 * r.h })) }); };
  return { down: l => touch('touchStart', l), move: l => touch('touchMove', l), up: l => touch('touchEnd', l) };
}

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { testFeet } = await import(pathToFileURL(path.join(root, 'packages/ix-play/src/index.ts')));
  a = await launch(profile); await a.button('Open the example'); await a.titled(/^Autumn table - /); await a.folder(dir); await a.menu('saveAs'); await until('saved', () => fs.existsSync(path.join(dir, 'project.json'))); await a.titled(/^Room - /); await a.close(); await a.end();
  // A background in one colour, that also counts every finger it gets.
  const scene = path.join(dir, 'assets/scenes/own'); fs.mkdirSync(scene, { recursive: true }); fs.writeFileSync(path.join(scene, 'scene.json'), JSON.stringify({ scene: 1, name: 'Own', inputs: [], events: ['Tapped'] }));
  fs.writeFileSync(path.join(scene, 'scene.js'), "export default function make({ THREE, table }) { return { layer() { const m = new THREE.Mesh(new THREE.BoxGeometry(table.width, 10, table.height), new THREE.MeshBasicMaterial({ color: '#ff0000' })); m.position.set(table.width / 2, 0, table.height / 2); m.userData.touch = true; return { group: m, tap(_hit, emit) { window.taps = (window.taps ?? 0) + 1; emit('Tapped'); }, update() {} }; } }; }");
  { const f = path.join(dir, 'project.json'), p = json(f), g = p.root, [t] = Object.entries(g.nodes).find(([, n]) => n.use === 'artlux/table@1'); p.name = 'Room';
    g.nodes.own = { use: 'artlux/scene-file@1', at: [0, 900], set: { File: 'assets/scenes/own' } }; g.nodes.ownlayer = { use: 'artlux/layer@1', at: [240, 900], set: { Pins: JSON.stringify({ inputs: [], events: ['Tapped'] }) } };
    // Each tap counts one: two would be one finger played twice.
    const add = [{ channel: 'taps', add: 1 }]; const cf = path.join(dir, 'channels.json'), c = json(cf), all = c.channels ?? c; all.taps = { ...all.score, name: 'test/taps' }; fs.writeFileSync(cf, JSON.stringify(c)); g.nodes.counts = { use: 'automata', at: [480, 900], machine: { first: 'none', states: { none: { name: 'None', at: [0, 0] }, a: { name: 'A', at: [200, 0], sets: add }, b: { name: 'B', at: [400, 0], sets: add } }, arrows: [['c1', 'none', 'a'], ['c2', 'a', 'b'], ['c3', 'b', 'a']].map(([id, from, to]) => ({ id, from, to, when: { word: 'tap' } })) } };
    g.wires = [...g.wires.filter(w => !(w.to[0] === t && w.to[1] === 'Background')), { from: ['own', 'Scene'], to: ['ownlayer', 'Scene'] }, { from: ['ownlayer', '3D Scene'], to: [t, 'Background'] }, { from: ['ownlayer', 'Tapped'], to: ['counts', 'tap'] }]; fs.writeFileSync(f, JSON.stringify(p)); }
  a = await launch(profile, [dir]); await a.titled(/^Room - /).catch(async e => { throw new Error(`${e.message}: ${await a.page.evaluate(() => document.body.innerText)}`); }); await a.see('.rail'); await a.button('Outputs'); await a.see('[data-output="table"] .glass');
  let w, h;

  await step('the table opens like a screen: a window of its own, and the one in the app goes on', async () => {
    assert.equal(await count(), 1); assert.equal(await word(), 'closed'); assert.equal(await a.has('[data-output="table"] [aria-label="Slices and mapping"]'), false, 'never warped'); assert.equal(await a.has('[aria-label="Table window"]'), false);
    await a.button('Puck 1'); await glass(a.page).there(); await tool('A window of its own'); w = await inRoom(); assert.equal(await word(), 'window'); assert.equal(await count(), 2);
    await until('the scene', async () => red((await bright(w)).middle), 20000); await glass(w).there(); await glass(a.page).there(); assert.equal(await a.main.run(`${WIN}.isVisible()`), false, 'only here, in a test');
    const r = await area(w); assert.ok(Math.abs(r.w / r.h - 1660 / 930) < 0.02, 'its shape'); assert.deepEqual([r.x, r.y], [0, 0]);
    // Nothing of the simulator, no arrow, no word.
    assert.equal(await w.evaluate(() => document.querySelectorAll('.finger, [data-disc], .say, button.bt').length), 0); assert.equal(await w.evaluate(() => getComputedStyle(document.getElementById('glass')).cursor), 'none'); await shot(w, 't1-output'); await shot(a.page, 't2-outputs');
  });
  await step('what runs in it has no way out, and another process than the one in the app', async () => {
    const other = await a.main.run('electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.mainFrame.framesInSubtree.find(f => f.url === "app://table/").osProcessId'); assert.ok(other > 0 && other !== await pid());
    assert.deepEqual(await w.evaluate(async () => { const no = async u => { try { await fetch(u); return 'open'; } catch { return 'shut'; } }; return [typeof window.ix, typeof window.require, window.open('about:blank') === null, origin, await no('app://interactive/index.html'), await no('app://project/1/assets/x.png'), await no('http://127.0.0.1:1/')]; }), ['undefined', 'undefined', true, 'app://table', 'shut', 'shut', 'shut']);
    await w.evaluate(() => { location.href = 'app://interactive/index.html'; }); await wait(200); assert.equal(await a.main.run(`!!${WIN}`), true); assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.webContents.getURL().includes("index.html")).length'), 1);
  });
  await step('nor does it reach anybody by the ways that its policy does not know', async () => {
    const got = [], udp = require('node:dgram').createSocket('udp4'), tcp = require('node:net').createServer(s => { got.push('tcp'); s.destroy(); }); udp.on('message', () => got.push('udp'));
    await new Promise(r => udp.bind(0, '127.0.0.1', r)); await new Promise(r => tcp.listen(0, '127.0.0.1', r));
    const out = (u, t) => new Promise(done => { const said = []; setTimeout(() => done(said.join()), 1500); const all = [window]; try { const f = document.createElement('iframe'); document.body.append(f); all.push(f.contentWindow); } catch { /* */ }
      for (const x of all) try { const c = new x.RTCPeerConnection({ iceServers: [{ urls: `stun:127.0.0.1:${u}` }, { urls: `turn:127.0.0.1:${t}?transport=tcp`, username: 'a', credential: 'b' }] }); c.onicecandidate = e => { if (e.candidate?.candidate) said.push(e.candidate.candidate); }; c.createDataChannel('x'); c.createOffer().then(o => c.setLocalDescription(o)).catch(() => {}); } catch { /* */ }
      try { new WebSocket(`ws://127.0.0.1:${t}`); } catch { /* */ } try { new WebTransport(`https://127.0.0.1:${u}`); } catch { /* */ } fetch(`http://127.0.0.1:${t}`).catch(() => {}); navigator.sendBeacon?.(`http://127.0.0.1:${t}`); for (const rel of ['preconnect', 'prefetch', 'dns-prefetch']) { const l = document.createElement('link'); l.rel = rel; l.href = `http://127.0.0.1:${t}/`; document.head.append(l); } new Image().src = `http://127.0.0.1:${t}/`; });
    try { for (const p of [w, a.page.frames().find(f => f.url() === 'app://table/')]) { const said = await p.evaluate(out, udp.address().port, tcp.address().port); assert.deepEqual([said, got], ['', []]); } } finally { udp.close(); tcp.close(); }
  });
  await step('a mouse at the desk is one more finger, and is played once', async () => {
    const taps = p => p.evaluate(() => window.taps ?? 0), inApp = () => a.page.frames().find(f => f.url() === 'app://table/').evaluate(() => window.taps ?? 0);
    const r = await area(w); await w.mouse.move(r.w * 0.6, r.h * 0.1); /* The arrow is there for a moment. */ assert.equal(await w.evaluate(() => getComputedStyle(document.getElementById('glass')).cursor), 'default'); await w.mouse.down(); await wait(80); await w.mouse.up(); await until('both pages have it', async () => await taps(w) === 1 && await inApp() === 1); assert.equal(await state(), 'true,false', 'the simulated puck stays'); await until('it is kept', () => counted() >= 1); assert.equal(counted(), 1, 'one press, although both pages heard it');
    await until('and goes', () => w.evaluate(() => getComputedStyle(document.getElementById('glass')).cursor === 'none'), 4000);
  });
  await step('a real hand takes over: the simulated pucks are lifted, a real one is found, and the app shows it', async () => {
    h = await hands(w); const feet = testFeet(2, 1100, 500, 30).map((f, i) => ({ id: i + 1, x: f.x, y: f.y }));
    await h.down(feet); await until('it has taken over', async () => (await state()) === 'false,false'); await until('the real puck, in the app', () => a.has('[data-disc="2"]')); await until('the other one is lifted, after its second', async () => !(await a.has('[data-disc="1"]')));
    await until('its page', async () => (await glass(w).button()) !== null); assert.equal(await a.text('[data-output="table"] .say'), 'Somebody touches the real table'); await shot(w, 't3-real-puck'); await shot(a.page, 't4-app-real-puck');
    for (let i = 1; i <= 10; i++) { await h.move(feet.map(f => ({ ...f, x: f.x - 30 * i }))); await wait(16); }
    const where = () => a.page.evaluate(() => { const g = document.querySelector('[data-output="table"] .glass').getBoundingClientRect(), d = document.querySelector('[data-disc="2"] svg').getBoundingClientRect(); return (d.x + d.width / 2 - g.x) / g.width * 1660; }); await until('it follows', async () => Math.abs(await where() - 800) < 4);
    await h.up([]); await until('the simulator again', async () => !(await a.has('[data-output="table"] .say')) || (await a.text('[data-output="table"] .say')).startsWith('Double-click'), 5000); await a.button('Puck 1'); await until('put down', async () => (await state()) === 'true,false');
  });
  await step('five fingers beside two pucks: the first four count, and the fifth disturbs nobody', async () => {
    const feet = (n, x) => testFeet(n, x, 600, 0).map((f, i) => ({ id: n * 10 + i, x: f.x, y: f.y })), four = [200, 500, 900, 1300].map((x, i) => ({ id: 40 + i, x, y: 150 })), all = [...feet(1, 400), ...feet(2, 1100), ...four], n = await w.evaluate(() => window.taps ?? 0);
    await h.down(all); await until('two pucks', async () => await a.has('[data-disc="1"]') && await a.has('[data-disc="2"]')); await until('four fingers', async () => await a.page.evaluate(() => document.querySelectorAll('[data-output="table"] .finger').length) === 4);
    await h.down([...all, { id: 50, x: 1550, y: 150 }]); await wait(100); assert.ok(await a.has('[data-disc="1"]') && await a.has('[data-disc="2"]')); await h.up([]); await wait(300); assert.equal(await w.evaluate(() => window.taps ?? 0) - n, 4, 'a tap of each, and none of the fifth'); await until('the simulator again', async () => !(await a.text('[data-output="table"] .say').catch(() => ''))?.startsWith('Somebody'), 5000); await a.button('Puck 1'); await until('put down', async () => (await state()) === 'true,false');
  });
  await step('a blackout leaves the table on; the switch and Identify say the same as for a screen', async () => {
    await a.button('Blackout'); await wait(300); assert.ok(red((await bright(w)).middle)); assert.equal(await word(), 'window'); await glass(w).there(); await glass(a.page).there(); await a.button('Blackout');
    await a.page.click('[data-output="table"] .name'); await a.see('.insp .where'); await a.button('Identify'); await until('white', async () => (await bright(w)).middle.every(v => v > 240), 1500); // It blinks: between two flashes the picture is there too, so it must be seen for longer than one.
    let calm = 0; await until('as before', async () => { calm = red((await bright(w)).middle) ? calm || Date.now() : 0; return calm > 0 && Date.now() - calm > 900; }, 6000); await shot(a.page, 't5-details');
  });
  await step('its shape follows the mm, and comes back with undo', async () => {
    const shape = async () => { const r = await area(w); return [r.W / r.H, r.x, r.y]; }, was = await area(w); await a.see('.insp [aria-label="Height"]'); await a.page.click('.insp [aria-label="Height"]', { count: 3 }); await a.page.keyboard.type('1400'); await a.page.keyboard.press('Enter');
    await until('as the new table', async () => { const [k, x, y] = await shape(); return Math.abs(k - 1660 / 1400) < 0.02 && x === 0 && y === 0; }); await a.menu('undo'); await until('as before', async () => { const [k] = await shape(); return Math.abs(k - was.W / was.H) < 0.02; }); assert.doesNotMatch(await a.title(), /^●/);
  });
  await step('Ctrl+S, Ctrl+Z and Ctrl+Y are heard in its window too', async () => {
    const press = (k, m = ['control']) => a.main.run(`void ${WIN}.webContents.sendInputEvent({ type: "keyDown", keyCode: "${k}", modifiers: ${JSON.stringify(m)} })`), field = '.insp [aria-label="Width"]', width = () => json(path.join(dir, 'room.json')).outputs.table.widthMm;
    await a.page.click(field, { count: 3 }); await a.page.keyboard.type('1700'); await a.page.keyboard.press('Enter'); await until('not saved', async () => (await a.title()).startsWith('●')); await press('Z'); await until('undone', async () => !(await a.title()).startsWith('●')); await press('Y'); await until('again', async () => (await a.title()).startsWith('●')); await press('S'); await until('on the disk', () => { try { return width() === 1700; } catch { return false; } });
    await press('Z'); await until('undone', async () => (await a.title()).startsWith('●')); await press('S'); await until('on the disk', () => { try { return width() === 1660; } catch { return false; } }); await until('saved', async () => !(await a.title()).startsWith('●')); assert.equal(await count(), 2);
  });
  await step('in another shape it is black around, and a finger is still where it is', async () => {
    await a.main.run(`${WIN}.setAspectRatio(0)`); await a.main.run(`${WIN}.setContentSize(1200, 500)`); await until('black at the sides', async () => { const r = await area(w); return r.W === 1200 && Math.abs(r.w - 500 * 1660 / 930) < 2 && Math.abs(r.x - (1200 - r.w) / 2) < 2; }); await wait(200);
    const b = await bright(w); assert.ok(black(b.left) && red(b.middle), JSON.stringify(b)); await shot(w, 't6-other-shape'); const n = await w.evaluate(() => window.taps ?? 0), r = await area(w); await w.mouse.move(r.x + r.w * 0.6, r.h * 0.1); await w.mouse.down(); await wait(80); await w.mouse.up(); await until('a tap', () => w.evaluate(n => window.taps === n + 1, n)); await w.mouse.move(5, 250); await w.mouse.down(); await wait(80); await w.mouse.up(); await wait(100); assert.equal(await w.evaluate(() => window.taps), n + 1, 'nothing is on the black');
  });
  await step('over the app it asks, and Escape brings the app back', async () => {
    await tool('Full screen'); await a.see('[data-output="table"] .menu'); await a.page.evaluate(() => [...document.querySelectorAll('[data-output="table"] .menu button')].find(b => b.textContent.includes('this app')).click()); await a.see('[data-output="table"] .ask'); await a.button('Cover it'); await until('full screen', async () => /^full screen/.test(await word()));
    const same = await a.main.run(`(() => { const w = ${WIN}, d = electron.screen.getDisplayMatching(w.getBounds()).bounds, b = w.getBounds(); return [b.width - d.width, b.height - d.height, w.isVisible(), w.isFullScreen()]; })()`); assert.deepEqual(same, [0, 0, false, false]); assert.equal(await count(), 2, 'the same window'); assert.equal(await pid() > 0, true);
    await a.main.run(`void ${WIN}.close()`); await wait(400); assert.equal(await count(), 2, 'Alt+F4 over a whole display does not take the table away');
    await a.main.run('void electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" })'); await until('away', async () => await count() === 1); assert.equal(await word(), 'closed'); await until('kept', () => { const p = json(path.join(profile, 'state.json')).rooms?.[dir]?.table; return p?.as === 'full' && p.open === false; });
  });
  await step('a puck that lies there is still there after either page has died, moves, and leaves nothing behind', async () => {
    await tool('A window of its own'); w = await inRoom(); await until('the scene', async () => red((await bright(w)).middle), 20000); h = await hands(w);
    const feet = x => testFeet(2, x, 500, 30).map((f, i) => ({ id: i + 1, x: f.x, y: f.y })), where = () => a.page.evaluate(() => { const g = document.querySelector('[data-output="table"] .glass')?.getBoundingClientRect(), d = document.querySelector('[data-disc="2"] svg')?.getBoundingClientRect(); return g && d ? (d.x + d.width / 2 - g.x) / g.width * 1660 : null; });
    const at = async (what, x) => until(what, async () => { const p = await where().catch(() => null); return p !== null && Math.abs(p - x) < 4; }, 8000), slide = async (from, to) => { for (let i = 1; i <= 10; i++) { await h.move(feet(from + (to - from) * i / 10)); await wait(16); } };
    await h.down(feet(1100)); await at('it is found', 1100);
    a.errors.length = 0; await a.main.run('void electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.forcefullyCrashRenderer()'); await wait(500); await a.titled(/^Room/); a.page = await until('the window of the app', async () => (await a.browser.pages()).find(p => p.url().includes('index.html'))); if (!await a.has('[data-output="table"]')) await a.button('Outputs'); await a.see('[data-output="table"] .glass');
    await at('it lies still', 1100); await slide(1100, 900); await at('it follows', 900);
    // Its own page: Windows does not say again what lies there. As soon as it moves it is known.
    const first = await pid(); void a.main.run(`void ${WIN}.webContents.forcefullyCrashRenderer()`).catch(() => {}); await until('another process', async () => { const p = await pid().catch(() => 0); return p > 0 && p !== first; }); w = await inRoom(); await until('the scene again', async () => red((await bright(w)).middle), 20000);
    // The driver cannot go on with a touch of the page that died, so here the page is told what Windows would tell it.
    const r = await area(w), tell = (t, x, b) => w.evaluate((l, t, b) => { const g = document.getElementById('glass'); for (const p of l) g.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 500 + p.id, pointerType: 'touch', buttons: b, clientX: p.x, clientY: p.y })); }, feet(x).map(p => ({ id: p.id, x: r.x + p.x / 1660 * r.w, y: r.y + p.y / 930 * r.h })), t, b);
    await tell('pointerrawupdate', 901, 1); await at('known again', 901); await tell('pointerrawupdate', 800, 1); await at('it follows', 800); await tell('pointerup', 800, 0); await until('and is gone', async () => (await where()) === null, 5000); await until('the simulator again', async () => !(await a.text('[data-output="table"] .say').catch(() => ''))?.startsWith('Somebody'), 5000);
    await a.main.run(`void ${WIN}.close()`); await until('one window', async () => await count() === 1); await a.button('Puck 1'); await until('put down', async () => (await state()) === 'true,false');
  });
  await step('its page dies, or hangs: it comes back, and nothing else stops', async () => {
    await tool('A window of its own'); w = await inRoom(); await until('the scene', async () => red((await bright(w)).middle), 20000); const app = await a.main.run('electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.getOSProcessId()'), first = await pid();
    void a.main.run(`void ${WIN}.webContents.forcefullyCrashRenderer()`).catch(() => {}); await until('another process', async () => { const p = await pid().catch(() => 0); return p > 0 && p !== first; }); w = await inRoom(); await until('the scene again', async () => red((await bright(w)).middle), 20000);
    const second = await pid(), t = Date.now(); void w.evaluate(() => { for (;;); }).catch(() => {}); await until('ended and begun again', async () => { const p = await pid().catch(() => 0); return p > 0 && p !== second; }, 12000); const took = Date.now() - t; w = await inRoom(); await until('the scene again', async () => red((await bright(w)).middle), 20000); await glass(a.page).there(); console.log(`    after a hang: ${took} ms`);
    assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.getOSProcessId()'), app);
  });
  await step('the window of the app dies: the table keeps its picture, and goes on when it is back', async () => {
    const mine = await pid(); a.errors.length = 0; await a.main.run('void electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.forcefullyCrashRenderer()'); await wait(150); assert.ok(red((await bright2(w)).middle), 'its last picture'); await a.titled(/^Room/); await a.see('.rail'); await wait(500); assert.equal(await pid(), mine, 'the same page');
    a.page = await until('the window of the app', async () => (await a.browser.pages()).find(p => p.url().includes('index.html'))); if (!await a.has('[data-output="table"]')) await a.button('Outputs'); await a.see('[data-output="table"] .glass'); const r = await area(w), n = await w.evaluate(() => window.taps ?? 0); await w.mouse.move(r.x + r.w * 0.6, r.y + r.h * 0.1); await w.mouse.down(); await wait(80); await w.mouse.up(); await until('it hears again', () => w.evaluate(n => (window.taps ?? 0) !== n, n), 15000);
  });
  await step('its page is back under a resting finger, and nobody sees the table in the app: a tap is heard at once', async () => {
    await a.button('Logic'); await until('not in sight', async () => !(await a.has('[data-output="table"]'))); const tell = (id, t, x, b) => w.evaluate((id, t, x, b) => document.getElementById('glass').dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', button: 0, buttons: b, clientX: x * innerWidth, clientY: innerHeight * 0.1 })), id, t, x, b);
    const first = await pid(); void a.main.run(`void ${WIN}.webContents.forcefullyCrashRenderer()`).catch(() => {}); await until('another process', async () => { const p = await pid().catch(() => 0); return p > 0 && p !== first; }); w = await inRoom(); await until('its glass', () => w.evaluate(() => !document.getElementById('glass').hidden && !!document.querySelector('.stage'))); for (let i = 0; i < 30; i++) { await tell(700, 'pointerrawupdate', 0.2 + i / 1000, 1); await wait(20); }
    await until('the scene', async () => red((await bright(w)).middle), 20000); await wait(300); const n = counted(); await tell(701, 'pointerdown', 0.6, 1); await wait(100); await tell(701, 'pointerup', 0.6, 0); await until('heard once', () => counted() > n, 5000); assert.equal(counted(), n + 1); await tell(700, 'pointerup', 0.23, 0); await wait(300);
    await a.button('Outputs'); await a.see('[data-output="table"] .glass'); await until('the simulator again', async () => !(await a.text('[data-output="table"] .say').catch(() => ''))?.startsWith('Somebody'), 5000);
  });
  await step('Quit asks only the app: after Cancel the table is still there, and the next day too', async () => {
    const quit = () => a.main.run('void setTimeout(() => electron.app.quit(), 20)'), place = () => json(path.join(profile, 'state.json')).rooms?.[dir]?.table; await until('open', async () => (await word()) === 'window');
    await a.page.click('[data-output="table"] .name'); await a.see('.insp [aria-label="Width"]'); await a.page.click('.insp [aria-label="Width"]', { count: 3 }); await a.page.keyboard.type('1661'); await a.page.keyboard.press('Enter'); await until('not saved', async () => (await a.title()).startsWith('●'));
    await quit(); await a.see('dialog[open]'); await wait(400); await a.button('Cancel'); await wait(400); assert.equal(await count(), 2); assert.equal(await word(), 'window'); assert.equal(place().open, true); await a.menu('undo'); await until('as saved', async () => !(await a.title()).startsWith('●'));
    // As from the taskbar, or at the end of Windows: every window is told, the table first.
    await a.main.run(`(${WIN}.close(), electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).close(), true)`); assert.equal(await a.end(), 0); assert.equal(place().open, true);
    a = await launch(profile, [dir]); await a.titled(/^Room - /); w = await inRoom(); await until('the scene', async () => red((await bright(w)).middle), 20000); await quit(); assert.equal(await a.end(), 0); assert.equal(place().open, true);
    a = await launch(profile, [dir]); await a.titled(/^Room - /); await a.see('.rail'); await inRoom(); if (!await a.has('[data-output="table"]')) await a.button('Outputs'); await a.see('[data-output="table"] .glass');
  });
  await step('another project finds nothing that the scenes of the one before have kept', async () => {
    const pages = async () => [await inRoom(), await until('the frame', async () => a.page.frames().find(f => f.url() === 'app://table/'))], kept = () => new Promise(r => { const q = indexedDB.databases(); q.then(l => r([localStorage.getItem('left'), l.length])); });
    for (const p of await pages()) { await p.evaluate(() => { localStorage.setItem('left', 'here'); return new Promise(r => { const q = indexedDB.open('left'); q.onsuccess = () => { q.result.close(); r(); }; }); }); assert.deepEqual(await p.evaluate(kept), ['here', 1]); }
    await a.folder(dir); await a.menu('open'); await wait(1000); await a.titled(/^Room - /); for (const p of await pages()) assert.deepEqual(await p.evaluate(kept), [null, 0]); w = await inRoom(); await until('the scene', async () => red((await bright(w)).middle), 20000); if (!await a.has('[data-output="table"]')) await a.button('Outputs'); await a.see('[data-output="table"] .glass');
  });
  await step('closed from its title bar it is closed; the next day it is back where it was; the end takes it along', async () => {
    await a.main.run(`void ${WIN}.close()`); await until('one window', async () => await count() === 1); await until('closed', async () => (await word()) === 'closed'); await tool('A window of its own'); await inRoom(); await until('kept', () => json(path.join(profile, 'state.json')).rooms?.[dir]?.table?.open === true); await a.close(); assert.equal(await a.end(), 0);
    a = await launch(profile, [dir]); await a.titled(/^Room - /); await inRoom(); assert.deepEqual(a.errors, []); await a.close(); assert.equal(await a.end(), 0);
  });
  console.log(`\n${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().catch(e => { console.error(`\nNOT TRUE: ${e.stack}`); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(); });
/** While the page of the app is dead somebody else has to look at the picture. */
async function bright2(p) { const c = await p.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png' }); await c.detach(); const f = at('picture.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); const [m] = await a.main.run(`(() => { const i = electron.nativeImage.createFromPath(${JSON.stringify(f)}), s = i.getSize(), b = i.toBitmap(), k = (Math.round(s.height / 2) * s.width + Math.round(s.width / 2)) * 4; return [[b[k + 2], b[k + 1], b[k]]]; })()`); return { middle: m }; }
