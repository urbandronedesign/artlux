// The library of widgets with a real mouse and real fingers, on the real demo, in a browser that nobody sees: `node test/widgets-walk.cjs`. IX_SHOTS=<folder> keeps pictures, IX_ONLY=palette|touch|speed does one part.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { start, open } = require('./browser.cjs');
const shots = process.env.IX_SHOTS, near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
if (shots) fs.mkdirSync(shots, { recursive: true });
let count = 0;
const steps = a => async (what, f) => { try { await f(); assert.deepEqual(a.errors, [], 'console'); } catch (e) { if (shots) await a.shot(path.join(shots, 'FAILED.png')); e.message = `${what}: ${e.message}`; throw e; } if (shots) await a.shot(path.join(shots, `${String(++count).padStart(2, '0')}-${what.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png`)); else count++; };
const until = async (a, what, f, ms = 4000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return; await a.wait(40); } throw new Error(`it never happens: ${what}`); };
const LIST = 'One\nTwo\nThree\nFour', node = (use, name, set = {}, more = {}) => ({ use: `artlux/${use}@1`, name, at: [0, 900], set: { 'On Page': 'Menu', ...set }, ...more });
/** The page Menu with only these on it. */
const only = (a, nodes, channels = {}) => a.page.evaluate((nodes, channels) => { const g = 'puck:menu', d = window.demo, r = d.edit([...Object.entries(d.project.pucks.menu.graph.nodes).filter(([, n]) => n.set?.['On Page'] === 'Menu').map(([id]) => ({ do: 'removeNode', graph: g, id })), ...Object.entries(channels).map(([id, c]) => ({ do: 'setChannel', id, channel: { name: id, of: 'table', write: 'all', ...c } })), ...Object.entries(nodes).map(([id, node]) => ({ do: 'addNode', graph: g, id, node }))]); if (r !== true) throw new Error(r); }, nodes, channels);

async function palette(b) {
  const a = await open(b, 1440, 1000, '?design'), step = steps(a), nodes = () => a.project(p => p.pucks.menu.graph.nodes), past = () => a.project((p, d) => d.history.past.length), chosen = async () => { const [id] = await a.page.evaluate(() => window.ui.sel?.ids ?? []); return [id, (await nodes())[id]]; };
  const find = '[aria-label="Search the palette"]', seen = () => a.page.evaluate(() => [...document.querySelectorAll('[aria-label^="Add: "]')].map(e => e.getAttribute('aria-label').slice(5)));
  await step('searched by another word, Enter adds the first', async () => {
    await a.click(find); await a.page.keyboard.type('pie'); await a.wait(80); assert.deepEqual((await seen())[0], 'RadialMenu'); const n = await past(); await a.page.keyboard.press('Enter'); await a.wait(120); assert.equal(await past(), n + 1, 'one step'); const [, x] = await chosen(); assert.equal(x.use, 'artlux/radial-menu@1');
    await a.type(find, 'zzz').catch(() => {}); assert.deepEqual(await seen(), []); await a.click(find); await a.page.keyboard.press('Escape'); await a.wait(80); assert.ok((await seen()).length > 15, 'all again');
  });
  await step('another shape, its wires stay', async () => {
    const [id] = await chosen(); assert.equal(await a.page.evaluate(id => window.demo.edit([{ do: 'connect', graph: 'puck:menu', from: [id, 'Quiz'], to: ['out', 'Start'] }]), id), true); await a.wait(80);
    for (const s of ['Carousel', 'ButtonRing', 'RadialMenu', 'ButtonRing']) { await a.click(`.swaps [aria-label="${s}"]`); await a.wait(80); const [now, x] = await chosen(); assert.equal(now, id); assert.equal(x.use.toLowerCase().replace(/[^a-z]/g, ''), `artlux${s.toLowerCase()}`); assert.ok((await a.project(p => p.pucks.menu.graph.wires)).some(w => w.from[0] === id && w.from[1] === 'Quiz'), s); }
  });
  await step('dragged from the palette to a place', async () => {
    const c = await a.at('.floor .disc .body'), s = await a.page.evaluate(() => document.querySelector('.floor .disc .body').getBoundingClientRect().width / 69), p = [c[0] + 120 * s, c[1] - 100 * s];
    await a.drag('[aria-label="Add: Toggle"]', p, async () => { await a.page.mouse.move(p[0] + 1, p[1]); await a.page.mouse.move(...p); }); await a.wait(100); const [id, x] = await chosen(); assert.equal(x.use, 'artlux/toggle@1'); near(x.set.Place.x, 120, 1.5, 'x'); near(x.set.Place.y, -100, 1.5, 'y'); assert.ok(await a.has(`[data-thing="${id}"]`));
  });
  await step('the four styles', async () => { for (const s of ['Line', 'Solid', 'Glass', 'Soft']) { await a.click(`[aria-label="Style"] [aria-label="${s}"]`); assert.equal((await a.project(p => Object.values(p.pucks.menu.graph.nodes).find(n => n.use === 'artlux/puck-page@1').set?.Style)) ?? 'Line', s); } });
  await step('kept, used again, forgotten', async () => {
    const n = await past(), [, was] = await chosen(); await a.button('Keep as widget'); await a.wait(80); assert.equal(await past(), n, 'the project does not change'); assert.equal((await a.page.evaluate(() => window.mine)).length, 1);
    await a.click('[aria-label="My widgets"] [aria-label^="Add: "]'); await a.wait(100); const [, x] = await chosen(); assert.equal(x.use, was.use); assert.equal(x.set.Channel, was.set.Channel); assert.equal(await past(), n + 1);
    await a.move('[aria-label="My widgets"] [aria-label^="Add: "]'); await a.click('[aria-label^="Forget: "]'); assert.equal((await a.page.evaluate(() => window.mine)).length, 0);
  });
  const words = () => a.page.evaluate(() => [...document.querySelectorAll('[role="status"].mute')].map(e => e.textContent));
  await step('beside a card of the author, and another shape of it', async () => {
    await only(a, { card: node('card', 'Read me', { Place: { x: 0, y: -90 } }) }); await a.wait(80); await a.click('[aria-label="Add: RadialMenu"]'); await a.wait(120);
    const [, x] = await chosen(); assert.ok(x.set.Distance > 100, `Distance ${x.set.Distance}`); assert.deepEqual(await words(), []);
    await a.click('.swaps [aria-label="ButtonRing"]'); await a.wait(120); assert.ok((await chosen())[1].set.Distance > 100); assert.deepEqual(await words(), []);
  });
  await step('no room, and nothing to keep: a word says so', async () => {
    await only(a, Object.fromEntries([-80, -125, -170, -215].map((y, i) => [`c${i}`, node('card', 'Read me', { Place: { x: 0, y } })]))); await a.wait(80); await a.click('[aria-label="Add: RadialMenu"]'); await a.wait(120); assert.match((await words()).join(), /^No free place around the puck/);
    await a.page.keyboard.press('Escape'); await only(a, {}); await a.wait(120); await a.button('Keep as widget'); await a.wait(80); assert.deepEqual(await words(), ['Choose something on the page first']); assert.equal((await a.page.evaluate(() => window.mine)).length, 0);
    await only(a, { card: node('card', 'Read me') }); await a.wait(80);
  });
  await step('a whole page, by a click', async () => { const n = await past(), t = await a.count('.tab'); await a.click('[aria-label="Add: Quiz"]'); await a.wait(150); assert.equal(await past(), n + 1); assert.equal(await a.count('.tab'), t + 3); });
  assert.deepEqual(await a.page.evaluate(() => window.ui.refused), []); await a.page.close();
}

async function touch(b) {
  const a = await open(b, 1920, 1080, '?table'), step = steps(a), cdp = await a.page.createCDPSession(), t = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
  const ch = id => a.page.evaluate(id => window.demo.out.visit.channels[id], id), said = (id, pin) => a.page.evaluate((id, pin) => { const v = window.demo.out.values, k = Object.keys(v).find(k => k.endsWith(`/${id}`)); return k && v[k][pin]; }, id, pin), sim = f => a.page.evaluate(`(${f})(window.demo.sim)`);
  const part = (id, item) => a.at(`[data-puck="1"]:not(.leaves) [data-node="${id}"] [data-part="${item}"] text`), hit = id => a.at(`[data-puck="1"]:not(.leaves) [data-node="${id}"] .hit`);
  const tap = async p => { await t('touchStart', p); await a.wait(50); await t('touchEnd'); await a.wait(120); }, down = async () => { await sim(s => { s.move(1, 800, 465); s.turn(1, 0); }); await until(a, 'the page', () => a.has('[data-puck="1"][data-page="Menu"]:not(.leaves)')); await a.wait(350); };
  const text = start => ({ kind: 'text', start });
  await step('a finger on each slice, and one that slides off', async () => {
    await only(a, { w: node('radial-menu', 'M', { Items: LIST, Channel: 'pick' }) }, { pick: text('One') }); await down();
    for (const i of ['Two', 'Three', 'Four', 'One']) { await tap(await part('w', i)); assert.equal(await ch('pick'), i); assert.equal(await said('w', 'Chosen'), i); }
    const p = await part('w', 'Three'), q = await part('w', 'One'); await t('touchStart', p); await a.wait(40); await t('touchMove', q); await a.wait(40); await t('touchEnd'); await a.wait(100); assert.equal(await ch('pick'), 'One', 'pulled away: nothing');
  });
  await step('eight round buttons', async () => { const l = [...'ABCDEFGH']; await only(a, { w: node('button-ring', 'M', { Items: l.join('\n'), Channel: 'pick' }) }); await a.wait(300); for (const i of l) { await tap(await part('w', i)); assert.equal(await ch('pick'), i); } });
  await step('cards: the puck turns them, and a side card comes when it is tapped', async () => {
    await only(a, { w: node('carousel', 'M', { Items: LIST, Channel: 'pick' }) }); await a.page.evaluate(() => window.demo.sim.hand({ kind: 'set', channel: 'pick', value: 'One' })); await a.wait(350);
    for (let i = 1; i <= 17; i++) { await a.page.evaluate(i => window.demo.sim.turn(1, -2 * i), i); await a.wait(20); } await a.wait(250); assert.equal(await ch('pick'), 'Two');
    const s = await part('w', 'Three'); await tap(s); assert.equal(await ch('pick'), 'Three'); await sim(s => s.turn(1, 0)); await a.wait(200);
  });
  await step('a switch, a field, a slider in an arc', async () => {
    await only(a, { sw: node('toggle', 'Sound', { Channel: 'on', Place: { x: -120, y: -40 } }), pad: node('xy-pad', 'Where', { Channel: 'spot', Place: { x: 130, y: -30 } }), arc: node('arc-slider', 'Hour', { Channel: 'much' }) }, { on: { kind: 'switch', start: false }, spot: { kind: 'point', start: { x: 0.5, y: 0.5 } }, much: { kind: 'number', start: 0.5, min: 0, max: 1 } }); await a.wait(350);
    await tap(await hit('sw')); assert.equal(await ch('on'), true); await tap(await hit('sw')); assert.equal(await ch('on'), false);
    const box = await a.page.evaluate(() => { const r = document.querySelector('[data-puck="1"] [data-node="pad"] .hit').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), at = (x, y) => [box[0] + x * box[2], box[1] + y * box[3]];
    await t('touchStart', at(0.5, 0.5)); for (let i = 1; i <= 8; i++) { await t('touchMove', at(0.5 + i * 0.04, 0.5 - i * 0.04)); await a.wait(20); } await t('touchEnd'); await a.wait(100); const v = await ch('spot'); const kn = await a.at('[data-puck="1"] [data-node="pad"] .knob'), to = at(0.82, 0.18); near(kn[0], to[0], 3, 'under the finger, x'); near(kn[1], to[1], 3, 'under the finger, y'); assert.ok(v.x > 0.8 && v.y > 0.8, JSON.stringify(v));
    const c = await a.at('[data-disc="1"] .body'), k = await a.at('[data-puck="1"] [data-node="arc"] .knob'), R = Math.hypot(k[0] - c[0], k[1] - c[1]), q = Math.atan2(k[0] - c[0], c[1] - k[1]), on = d => [c[0] + Math.sin(q + d) * R, c[1] - Math.cos(q + d) * R], was = await ch('much');
    await t('touchStart', on(0)); for (let i = 1; i <= 10; i++) { await t('touchMove', on(i * 0.03)); await a.wait(20); } await a.wait(60); const now = await ch('much'); assert.ok(Math.abs(now - was) > 0.05, `the arc: ${was} to ${now}`);
    // The knob is under the finger.
    const f = await a.at('[data-puck="1"] [data-node="arc"] .knob'), w = on(0.3); near(f[0], w[0], 6, 'under the finger, x'); near(f[1], w[1], 6, 'under the finger, y'); await t('touchEnd'); await a.wait(60);
  });
  await a.page.close();
}

/** 60 images a second: both pages full, both pucks carried along edges and through corners, and turned all the time. */
async function speed(b) {
  const a = await open(b, 1920, 1080, '?table');
  await only(a, { menu: node('radial-menu', 'M', { Items: 'Water\nStones\nWind\nTrees\nBirds\nLight\nNight\nSea', Channel: 'pick' }), arc: node('arc-slider', 'Hour', { Channel: 'much' }), cards: node('carousel', 'Cards', { Items: LIST, Channel: 'card' }), sw: node('toggle', 'Sound', { Channel: 'on' }), pad: node('xy-pad', 'Where', { Channel: 'spot' }), found: node('badges', 'Found', {}, { in: { Done: { channel: 'much' } } }), level: node('gauge', 'Level', {}, { in: { Value: { channel: 'much' } } }), card: node('card', 'A title', {}, { in: { Text: { value: 'A few lines to read. The card grows with its text, and it stays easy to read.' } } }) },
    { pick: { kind: 'text', start: 'Wind' }, card: { kind: 'text', start: 'One' }, on: { kind: 'switch', start: false }, spot: { kind: 'point', start: { x: 0.5, y: 0.5 } }, much: { kind: 'number', start: 0.5, min: 0, max: 1 } });
  await a.page.evaluate(() => { window.demo.sim.move(1, 500, 465); window.demo.sim.move(2, 1200, 465); }); await until(a, 'both pages', async () => (await a.count('[data-page="Menu"]')) === 2); await a.wait(400);
  for (const mode of ['still, turned', 'carried and turned']) {
    const r = await a.page.evaluate(async carried => {
      const { sim, times } = window.demo; times.length = 0; const gaps = []; let last = performance.now(), n = 0; const end = last + 8000;
      await new Promise(done => { const f = () => { const now = performance.now(); gaps.push(now - last); last = now; n++; const q = n / 45; if (carried) { sim.move(1, 60 + 640 * (1 + Math.sin(q)) / 2, 60 + 810 * (1 + Math.cos(q * 1.3)) / 2); sim.move(2, 960 + 640 * (1 + Math.cos(q * 0.9)) / 2, 60 + 810 * (1 + Math.sin(q * 1.1)) / 2); } sim.turn(1, n * 1.5); sim.turn(2, -n); sim.hand({ kind: 'turn', channel: 'much', value: (1 + Math.sin(q)) / 2, puck: 1 }); if (now < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
      const mean = gaps.reduce((s, v) => s + v, 0) / gaps.length, of = (l, k) => +[...l].sort((x, y) => x - y)[Math.floor(l.length * k)].toFixed(1); return { fps: Math.round(1000 / mean), p99: of(gaps, 0.99), worst: of(gaps, 0.9999), late: gaps.filter(g => g > 25).length, of: gaps.length, work: of(times, 0.5), work99: of(times, 0.99) };
    }, mode.startsWith('carried'));
    if (shots) await a.shot(path.join(shots, `speed-${mode.split(/[ ,]/)[0]}.png`)); console.log(`two full pages, ${mode}:`, r); assert.ok(r.fps >= 57, `${r.fps} images a second`); count++;
  }
  assert.deepEqual(a.errors, []); await a.page.close();
}
(async () => {
  const b = await start(), began = Date.now();
  try { for (const [n, f] of Object.entries({ palette, touch, speed })) if (!process.env.IX_ONLY || process.env.IX_ONLY === n) await f(b); console.log(`widgets: ${count} steps, ${((Date.now() - began) / 1000).toFixed(0)} s`); }
  catch (e) { console.error(e.message.split('\n').slice(0, 14).join('\n')); console.error((e.stack ?? '').split('\n').filter(l => l.includes('widgets-walk')).slice(0, 3).join('\n')); process.exitCode = 1; } finally { await b.stop(); }
})();
