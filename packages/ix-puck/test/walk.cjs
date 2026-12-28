// What an author and a visitor do, with real mouse, keyboard and touch events, on the real demo: `npm run walk`. IX_SHOTS=<folder> keeps a picture of each step.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { start, open } = require('./browser.cjs');
const shots = process.env.IX_SHOTS, began = Date.now(), near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
if (shots) fs.mkdirSync(shots, { recursive: true });

/** Nothing lies on something else, and nothing that is written is cut. */
const looks = () => {
  const bad = [], seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('the window scrolls');
  for (const box of document.querySelectorAll('.bar, .left')) if (seen(box) && box.scrollWidth > box.clientWidth + 1) bad.push(`${box.className} is wider than its place`);
  for (const e of document.querySelectorAll('.ixp button:not(.name)')) if (seen(e) && e.scrollWidth > e.clientWidth + 1) bad.push(`cut: ${e.textContent}`);
  for (const bar of document.querySelectorAll('.bar')) { const l = [...bar.children].map(e => [e, seen(e)]).filter(x => x[1]); l.forEach(([a, ra], i) => l.slice(i + 1).forEach(([b, rb]) => { if (Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left) > 1 && Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) > 1) bad.push(`on each other: ${a.textContent} and ${b.textContent}`); })); }
  return bad;
};
let count = 0;
function steps(a, name) {
  let n = 0;
  return async (what, f) => {
    try { await f(); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, [], 'console'); } catch (e) { if (shots) await a.shot(path.join(shots, `${name}-FAILED.png`)); e.message = `${name}, ${what}: ${e.message}`; throw e; }
    if (shots) await a.shot(path.join(shots, `${name}-${String(++n).padStart(2, '0')}-${what.replace(/[^a-z0-9]+/gi, '-')}.png`));
    count++;
  };
}
const until = async (a, what, f, ms = 4000) => { for (let t = 0; t < ms; t += 40) { if (await f()) return; await a.wait(40); } throw new Error(`it never happens: ${what}`); };
/** Fingers on a touch screen: all that are down, at each moment. */
async function touch(a) { const c = await a.page.createCDPSession(); return (type, ...l) => c.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) }); }

async function design(b, w, h) {
  const a = await open(b, w, h, '?design'), step = steps(a, `design-${w}`), thing = id => `[data-thing="${id}"]`, page = n => `[data-tab="${n}"] > button`;
  const nodes = () => a.project(p => p.pucks.menu.graph.nodes), node = async id => (await nodes())[id], place = async id => (await node(id)).set?.Place, past = () => a.project((p, d) => d.history.past.length), sel = () => a.page.evaluate(() => window.ui.sel?.ids ?? []), back = async () => { await a.page.evaluate(() => window.demo.undo()); await a.wait(60); };
  const scale = () => a.page.evaluate(() => document.querySelector(':is(.floor, .turner) .disc .body').getBoundingClientRect().width / 69), centre = () => a.at(':is(.floor, .turner) .disc .body');
  const mm = async id => { const p = await a.at(thing(id)), c = await centre(), s = await scale(); return { x: (p[0] - c[0]) / s, y: (p[1] - c[1]) / s }; };
  const named = async name => Object.entries(await nodes()).find(([, n]) => n.name === name)[0];

  await step('two pages as tabs', async () => { assert.equal(await a.count('.tab'), 2); assert.equal(await a.count('.row'), 2); assert.equal(await a.count('.hold'), 2); assert.equal(await past(), 0); });
  await step('a drag is one step to undo, and the others stay', async () => {
    const p = await a.at(thing('start')), other = await mm('light'), s = await scale(), was = await mm('start');
    await a.page.keyboard.down('Alt'); await a.drag(p, [p[0] - 40, p[1] + 133], async () => { assert.equal(await past(), 0, 'only a trial'); assert.ok(await a.page.evaluate(() => window.ui.trial !== null)); }); await a.page.keyboard.up('Alt');
    assert.equal(await past(), 1); const at = await place('start'); near(at.x, was.x - 40 / s, 0.6, 'x'); near(at.y, was.y + 133 / s, 0.6, 'y');
    const o = await mm('light'); near(o.x, other.x, 0.5, 'the other one'); near(o.y, other.y, 0.5, 'the other one'); assert.deepEqual(await sel(), ['start']);
    await back(); assert.equal(await place('start'), undefined);
  });
  await step('Esc gives a drag up', async () => {
    const n = await past(), p = await a.at(thing('start')), m = a.page.mouse; await m.move(...p); await m.down(); await m.move(p[0] + 90, p[1] + 90, { steps: 4 }); await a.key('Escape'); await m.move(p[0] + 120, p[1] + 90); await m.up(); await a.wait(60);
    assert.equal(await past(), n); assert.equal(await a.page.evaluate(() => window.ui.trial), null); assert.equal(await place('start'), undefined);
  });
  await step('it catches the ring and 15 degrees', async () => {
    const p = await a.at(thing('start')), c = await centre(), s = await scale(), r = 101.4, q = 226 * Math.PI / 180;
    await a.drag(p, [c[0] + Math.sin(q) * r * s, c[1] - Math.cos(q) * r * s], async () => assert.ok(await a.has('.guide')));
    const at = await place('start'); near(Math.hypot(at.x, at.y), 100, 0.2, 'ring'); near(Math.atan2(at.x, -at.y) * 180 / Math.PI, -135, 0.2, 'angle'); assert.equal(await a.has('.guide'), false);
  });
  await step('a corner makes it larger, its middle stays', async () => {
    const before = await mm('start'), p = await a.at('[data-corner="11"]'), c = await a.at(thing('start')), n = await past();
    await a.drag(p, [c[0] + (p[0] - c[0]) * 1.5, c[1] + (p[1] - c[1]) * 1.5]); near((await node('start')).set.Size, 33, 2, 'size'); const now = await mm('start'); near(now.x, before.x, 0.6, 'x'); near(now.y, before.y, 0.6, 'y'); assert.equal(await past(), n + 1);
  });
  await step('arrow keys: 1 mm, with Shift 5, quick ones are one step', async () => {
    const at = await place('start'), n = await past(); await a.key('ArrowRight'); await a.key('ArrowRight'); await a.key('ArrowUp', 'Shift'); const now = await place('start'); near(now.x, at.x + 2, 0.05, 'x'); near(now.y, at.y - 5, 0.05, 'y'); assert.equal(await past(), n + 1);
  });
  await step('a double click writes the text', async () => { await a.twice(thing('start')); await a.page.keyboard.type('Begin the tour'); await a.page.keyboard.press('Enter'); await a.wait(80); assert.equal((await node('start')).name, 'Begin the tour'); assert.equal(await a.page.evaluate(() => document.activeElement.className), 'ixp ixp-design', 'the keys go on working'); });
  await step('a frame takes several, and they move together', async () => {
    const box = await a.page.evaluate(() => { const l = [...document.querySelectorAll('.hold')].map(e => e.getBoundingClientRect()); return [Math.min(...l.map(r => r.left)) - 12, Math.min(...l.map(r => r.top)) - 12, Math.max(...l.map(r => r.right)) + 12, Math.max(...l.map(r => r.bottom)) + 12]; });
    await a.drag([box[0], box[1]], [box[2], box[3]]); assert.equal((await sel()).length, 2); const x = (await place('start')).x, y = (await place('light')).x; await a.key('ArrowRight', 'Shift'); near((await place('start')).x, x + 5, 0.05, 'one'); near((await place('light')).x, y + 5, 0.05, 'the other');
  });
  await step('copy, paste, delete', async () => { await a.click(thing('light')); await a.clip('copy'); await a.clip('paste'); assert.equal(await a.count('.hold'), 3); const [id] = await sel(); assert.notEqual(id, 'light'); await a.key('Delete'); assert.equal(await a.count('.hold'), 2); assert.equal(await node(id), undefined); });
  const row = id => `[data-row="${id}"]`, order = () => a.page.evaluate(() => [...document.querySelectorAll('[data-row]')].map(e => e.dataset.row));
  await step('a copied group brings its things; what cannot be pasted is said', async () => {
    const n = await past(), was = await a.count('.row'); await a.click(row('start')); await a.page.keyboard.down('Control'); await a.click(row('light')); await a.page.keyboard.up('Control'); await a.key('g', 'Control'); const [g] = await sel(); assert.equal((await node(g)).use, 'artlux/group@1');
    await a.clip('cut'); assert.equal(await a.count('.row'), was - 2); await a.clip('paste'); assert.equal(await a.count('.row'), was + 1, 'the group and both'); await a.clip('paste'); assert.equal(await a.count('.row'), was + 4); assert.equal((await sel()).length, 1);
    while (await past() > n) await back(); assert.equal(await a.count('.row'), was);
    const say = async (text, what) => { await a.page.evaluate(t => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('.ixp-design').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text); await a.wait(80); assert.match(await a.text('.foot .doubt'), what); }; await say('hello', /Nothing to paste/); await say('{"nodes":{"x":{"use":"artlux/timer@1","at":[0,0]}}}', /in Graph/); assert.equal(await past(), n);
  });
  await step('locked really is; Enter on a button presses the button', async () => {
    const n = await past(), was = JSON.stringify(await nodes()); await a.click(row('start')); await a.click(`${row('start')} .tiny`); await a.click(thing('light')); await a.key('a', 'Control'); assert.deepEqual(await sel(), ['light']); await a.click(row('start')); await a.page.evaluate(() => document.querySelector('.ixp-design').focus());
    for (const k of ['ArrowRight', 'Delete', 'F2']) { await a.key(k); assert.equal(await past(), n, k); assert.match(await a.text('.foot .doubt'), /Locked/); } assert.equal(JSON.stringify(await nodes()), was); assert.equal(await a.has('.ixp-design input.words'), false, 'a text field opened, 1'); await a.clip('cut'); assert.equal(await past(), n);
    await a.move(row('start')); await a.page.focus(`${row('start')} .tiny`); await a.key('Enter'); assert.equal(await a.has('.ixp-design input.words'), false, 'a text field opened, 2'); assert.equal(await a.has('.tiny.on'), false, 'unlocked'); await a.page.focus('.try'); await a.key('Enter'); assert.ok(await a.has('.try.on')); await a.key('Enter'); assert.equal(await a.has('.ixp-design input.words'), false, 'a text field opened, 3');
  });
  await step('the tree by keyboard; a hidden thing is gone from the page and still in the tree', async () => {
    const l = await order(), n = await past(); await a.click(row(l[0])); await a.key('ArrowDown'); assert.deepEqual(await sel(), [l[1]]); assert.equal(await a.page.evaluate(() => document.activeElement.dataset.row), l[1]); await a.key('ArrowUp', 'Shift'); assert.equal((await sel()).length, 2); await a.key('End'); assert.deepEqual(await sel(), [l.at(-1)]); assert.equal(await past(), n, 'nothing was pushed');
    await a.key('Home'); await a.key('F2'); await a.page.keyboard.down('Control'); await a.page.keyboard.press('a'); await a.page.keyboard.up('Control'); await a.page.keyboard.type('First'); await a.page.keyboard.press('Enter'); await a.wait(80); assert.equal((await node(l[0])).name, 'First'); assert.equal(await a.page.evaluate(() => document.activeElement.dataset.row), l[0]); await back();
    await a.click(row(l[1])); await a.move(row(l[0])); await a.click(`${row(l[0])} .tiny:last-child`); assert.equal(await a.has(thing(l[0])), false); assert.ok(await a.has(row(l[0]))); await a.click(row(l[0])); assert.ok(await a.has(thing(l[0])), 'chosen, one sees it'); await back();
  });
  await step('an older view, without what came later', async () => { const v = await a.page.evaluate(() => { const v = window.ui.view; window.ui.setView({ part: 'menu', page: 'Menu', zoom: null, try: false }); return v; }); await a.wait(100); assert.equal(await a.count('.tab'), 2); await a.page.evaluate(v => window.ui.setView(v), v); await a.wait(60); });
  await step('one of everything', async () => { for (const t of ['Button', 'Dial', 'Slider', 'Label', 'Picture']) { await a.click(`[aria-label="Add: ${t}"]`); if (t === 'Label') { await a.key('F2'); await a.page.keyboard.type('A long line that says what one can do here'); await a.page.keyboard.press('Enter'); await a.wait(80); } } assert.equal(await a.count('.hold'), 7); });
  await step('a ring is pulled', async () => { const c = await centre(), s = await scale(), id = await named('Dial'), r = 65 * Math.SQRT1_2 * s, q = 85 * Math.SQRT1_2 * s; await a.click(`[data-row="${id}"]`); assert.deepEqual(await sel(), [id]); const was = await a.at('[data-corner="45"]'), d = ((await node(id)).set.Size ?? 130) / 2, k = 20 * Math.SQRT1_2 * s; await a.drag(was, [was[0] - k, was[1] + k]); near((await node(id)).set.Size, 2 * d - 40, 5, 'by the way of the hand'); await back(); });
  await step('the tree: another order, hide, lock, rename', async () => {
    const [x, y] = await order(), p = await a.at(row(y)), q = await a.at(row(x)); await a.drag(p, [q[0], q[1] - 11], async () => assert.ok(await a.has('.row.above'))); assert.deepEqual((await order()).slice(0, 2), [y, x]); await back(); assert.deepEqual((await order()).slice(0, 2), [x, y]);
    await a.move(row('light')); await a.click(`${row('light')} .tiny:last-child`); assert.ok(await a.has(`${row('light')}.pale`)); assert.deepEqual((await node('light')).in.Show, { value: false }); await a.click(`${row('light')} .tiny:last-child`); assert.equal(await a.has('.row.pale'), false);
    await a.click(`${row('light')} .tiny`); const at = await mm('light'), l = await a.at(thing('light')); await a.drag(l, [l[0] + 40, l[1] + 40]); near((await mm('light')).x, at.x, 0.1, 'locked'); await a.move(row('light')); await a.click(`${row('light')} .tiny`);
    const n = await named('Picture'); await a.twice(`${row(n)} .nm`); await a.page.keyboard.type('Sky'); await a.page.keyboard.press('Enter'); await a.wait(80); assert.equal((await node(n)).name, 'Sky');
  });
  await step('a group: made, turned round, filled, taken apart', async () => {
    const [b1, b2] = [await named('Button'), 'light']; await a.click(row(b1)); await a.page.keyboard.down('Control'); await a.click(row(b2)); await a.page.keyboard.up('Control'); await a.click('[aria-label="Add: Ring"]'); const [g] = await sel(); assert.equal((await node(g)).use, 'artlux/group@1'); assert.equal((await node(b2)).set.In, g);
    await a.click('.opts button:nth-child(3)'); const u = await mm(b1), v = await mm(b2); near(u.y, v.y, 0.5, 'side by side'); await a.click('[aria-label="Add: Button"]'); const [c3] = await sel(); assert.equal((await node(c3)).set.In, g, 'a new one goes into it');
    const l = await a.at(thing(c3)); await a.drag(l, [l[0], l[1] + 60 * await scale()]); assert.equal((await node(c3)).set.In, '', 'pulled away it leaves');
    await a.drag(await a.at(row(c3)), await a.at(row(g)), async () => assert.ok(await a.has('.row.in'))); assert.equal((await node(c3)).set.In, g, 'and back, in the tree');
    await a.click(row(g)); await a.key('Delete'); assert.equal(await node(b2), undefined, 'with what is in it'); await back(); assert.ok(await node(b2)); for (let k = 0; k < 6 && await node(g); k++) await back(); assert.equal(await node(g), undefined);
  });
  await step('the palette: dropped where one lets go, and into a row', async () => {
    // Over a new element the browser first says *enter*, and only the next move says *over*.
    const put = (name, p) => a.drag(`[aria-label="Add: ${name}"]`, p, async () => { await a.page.mouse.move(p[0] + 1, p[1]); await a.page.mouse.move(...p); }), n = await past(), spot = async (x, y) => { const c = await centre(), s = await scale(); return [c[0] + x * s, c[1] + y * s]; };
    await put('Button', await spot(80, -110)); const [id] = await sel(), at = await place(id); near(at.x, 80, 1, 'x'); near(at.y, -110, 1, 'y'); assert.equal(await past(), n + 1);
    await put('Row', await spot(-20, 110)); const [g] = await sel(); await put('Button', await a.at(thing(g))); assert.equal((await node((await sel())[0])).set.In, g); for (let i = 0; i < 3; i++) await back(); assert.equal(await past(), n);
  });
  await step('a place on the table: at the edge everything stays on the glass', async () => {
    const n = await past(), m = await a.page.evaluate(() => { const r = document.querySelector('.mini svg').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
    await a.drag([m[0] + m[2] / 2, m[1] + m[3] / 2], [m[0] + 4, m[1] + m[3] - 4]); assert.ok(await a.has('.end')); await a.button('+ second puck'); assert.match(await a.text('.left'), /Done to go on/); assert.ok(await a.has('.beside')); await a.wait(300);
    const out = await a.page.evaluate(() => { const e = document.querySelector('.end').getBoundingClientRect(); return [...document.querySelectorAll('.at:not(.beside) .thing.touch .in')].filter(x => { const r = x.getBoundingClientRect(); return r.left < e.left - 3 || r.bottom > e.bottom + 3; }).length; }); assert.equal(out, 0); assert.equal(await past(), n, 'only looked at'); if (shots) await a.shot(path.join(shots, `corner-${w}.png`)); await a.button('Done'); assert.equal(await a.has('.end'), false);
  });
  await step('it warns in place', async () => { const p = await a.at(thing('start')), c = await centre(), s = await scale(); await a.drag(p, [c[0], c[1] + 48 * s]); assert.ok(await a.has('.warning')); assert.match(await a.text('.foot .doubt'), /Under the puck|Fingers that hold the puck|Touches/); });
  await step('automatic place, and Graph', async () => { await a.button('automatic'); assert.deepEqual(await place('start'), { x: 0, y: 0 }); await a.button('Graph'); assert.deepEqual(await a.page.evaluate(() => window.ui.shown.at(-1)), ['puck:menu', 'start']); });
  await step('a page more, and a button that goes there', async () => {
    await a.click('[aria-label="Add a page"]'); assert.equal(await a.count('.tab'), 3); assert.equal(await a.count('.hold'), 0, 'empty'); await a.click('[aria-label="Add: Button"]'); await a.click(page('Menu')); await a.click(thing('start')); await a.choose('[aria-label="Goes to"]', 'Page 3'); assert.equal(await a.page.evaluate(() => document.querySelector('[aria-label="Goes to"]').value), 'Page 3');
    await a.twice(page('Page 3')); await a.page.keyboard.type('Time'); await a.page.keyboard.press('Enter'); await a.wait(100); assert.ok(await a.has(page('Time'))); assert.equal(await a.count('.hold'), 1, 'its button came with it');
  });
  await step('Try: a tap is a real tap', async () => {
    await a.button('Try'); await a.button('Put the puck on the table'); await until(a, 'the page one worked on', () => a.has('.stage [data-page="Time"]')); await a.click(page('Menu')); await until(a, 'the page', () => a.has('.stage [data-page="Menu"]')); await a.wait(200); const n = await past();
    await a.click('.stage [data-node="start"]'); await until(a, 'the other page', () => a.has('.stage [data-page="Time"]')); assert.ok(await a.has('[data-tab="Time"].on')); assert.equal(await past(), n);
    await a.click(page('Menu')); await until(a, 'back, from the tab', () => a.has('.stage [data-page="Menu"]'));
  });
  await step('Try: a dial turns', async () => {
    await a.wait(250); const c = await centre(), id = await named('Dial'), v = () => a.page.evaluate(i => window.demo.out.visit.channels[window.demo.project.pucks.menu.graph.nodes[i].set.Channel], id), k = await a.at(`.stage [data-node="${id}"] .knob`), R = Math.hypot(k[0] - c[0], k[1] - c[1]), on = q => [c[0] + Math.sin(q) * R, c[1] - Math.cos(q) * R], q0 = Math.atan2(k[0] - c[0], c[1] - k[1]);
    const m = a.page.mouse; await m.move(...on(q0)); await m.down(); for (let i = 1; i <= 20; i++) await m.move(...on(q0 + (i / 20) * Math.PI / 2)); await a.wait(100); await m.up(); await a.wait(80); near(await v(), 90 / 286, 0.02, 'a quarter turn');
  });
  await step('back to the design, at life-size, then larger', async () => { await a.button('Stop'); await a.button('100 %'); near(await scale(), 96 / 25.4, 0.08, 'life-size'); await a.page.mouse.move(...await centre()); await a.page.mouse.wheel({ deltaY: -300 }); await a.wait(80); assert.ok(await scale() > 5); await a.button('Fit'); });
  await step('a page goes, with what stood on it', async () => { await a.click(page('Time')); await a.click('[aria-label="Remove page Time"]'); assert.equal(await a.count('.tab'), 2); assert.ok(!Object.values(await nodes()).some(n => n.set?.['On Page'] === 'Time')); });
  assert.deepEqual(await a.page.evaluate(() => window.ui.refused), [], 'no edit was refused');
  await a.page.close();
}
/** What stands on the page of the designer is what the table shows: the drawings, with their values, are the same. */
async function values(b) {
  const a = await open(b, 1600, 900), step = steps(a, 'values'), of = { of: 'table', write: 'all' };
  const channels = { spot: { name: 'spot', kind: 'point', start: { x: 0.7, y: 0.2 }, ...of }, lamp: { name: 'lamp', kind: 'switch', start: true, ...of }, which: { name: 'which', kind: 'text', start: 'Two', ...of }, time: { name: 'time', kind: 'number', start: 9, min: 0, max: 24, ...of } };
  await a.page.evaluate(channels => window.demo.edit(Object.entries(channels).map(([id, channel]) => ({ do: 'setChannel', id, channel }))), channels);
  await a.page.evaluate(() => window.demo.sim.move(1, 830, 465));
  const three = 'One\nTwo\nThree';
  for (const [what, nodes] of Object.entries({
    'a gauge and badges with a written value': { x1: ['gauge', { Look: 'Round' }, { Value: 0.6 }], x2: ['badges', {}, { Done: 3 }], x3: ['countdown', { Look: 'Round' }, { Done: 0.25 }] },
    'a pad and a switch': { x1: ['xy-pad', { Channel: 'spot' }], x2: ['toggle', { Channel: 'lamp' }] },
    'an arc and a dial': { x1: ['arc-slider', { Channel: 'time' }], x2: ['dial', { Channel: 'time' }] },
    'notches and a menu': { x1: ['step-ring', { Channel: 'time' }], x2: ['radial-menu', { Items: three, Channel: 'which' }] },
    'round buttons': { x1: ['button-ring', { Items: three, Channel: 'which' }] }, 'cards': { x1: ['carousel', { Items: three, Channel: 'which' }] },
  })) await step(what, async () => {
    const r = await a.page.evaluate(nodes => { const g = window.demo.project.pucks.menu.graph, graph = 'puck:menu'; return window.demo.edit([...Object.keys(g.nodes).filter(i => g.nodes[i].set?.['On Page'] === 'Menu').map(id => ({ do: 'removeNode', graph, id })), ...Object.entries(nodes).map(([id, [use, set, values]], i) => ({ do: 'addNode', graph, id, node: { use: `artlux/${use}@1`, name: `Thing ${i}`, at: [0, 400 + i * 96], set: { 'On Page': 'Menu', ...set }, ...(values && { in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) }) } }))]); }, nodes);
    assert.equal(r, true); await a.wait(700);
    const drawn = where => a.page.evaluate(w => Object.fromEntries([...document.querySelectorAll(`${w} [data-node]`)].map(g => { const c = g.querySelector('.in').cloneNode(true); for (const e of c.querySelectorAll('.hit')) e.remove(); return [g.dataset.node, c.innerHTML.replace(/ data-fingers="0"/g, '').replace(/ style=""/g, '').replace(/-?\d+\.\d+/g, n => `${Math.round(n * 10) / 10 + 0}`)]; })), where);
    const here = await drawn('.at:not(.beside)'), there = await drawn('.ixp-puckpage'); assert.deepEqual(Object.keys(here).sort(), Object.keys(nodes)); assert.deepEqual(here, there);
  });
  await a.page.close();
}
/** A menu, by its slices: their text, where each one leads, and the puck that turns. */
async function menus(b) {
  const a = await open(b, 1440, 900, '?empty&design'), step = steps(a, 'menus'), graph = () => a.project(p => Object.values(p.pucks)[0].graph), named = async use => Object.entries((await graph()).nodes).find(([, n]) => n.use === `artlux/${use}@1`)?.[0];
  const items = async use => (await graph()).nodes[await named(use)].set.Items, slice = (id, item) => `.at:not(.beside) [data-node="${id}"] [data-part="${item}"] .words`, foot = () => a.text('.foot'), past = () => a.project((p, d) => d.history.past.length);
  await a.button('Make the first one'); await a.click('[data-row="start"]'); await a.key('Delete'); await a.click('[aria-label="Add: Menu"]'); await a.wait(200);
  const menu = await named('radial-menu');
  await step('a double click on a slice writes that slice', async () => { const n = await past(); await a.twice(slice(menu, 'Films')); assert.equal(await a.page.evaluate(() => document.querySelector('.ixp-design input.words').value), 'Films'); await a.page.keyboard.type('Cinema'); await a.key('Enter'); assert.equal(await items('radial-menu'), 'Story\nCinema\nMusic'); assert.equal(await past(), n + 1); assert.ok((await graph()).wires.some(w => w.from[0] === menu && w.from[1] === 'Cinema'), 'it still leads there'); });
  await step('F2 begins with the first, Tab goes on; a name that is taken says why', async () => {
    await a.key('F2'); await a.page.keyboard.type('Tale'); await a.key('Tab'); assert.equal(await a.page.evaluate(() => document.querySelector('.ixp-design input.words').value), 'Cinema'); await a.page.keyboard.type('Tale'); await a.key('Enter'); assert.match(await foot(), /"Tale" is there twice/); assert.equal(await items('radial-menu'), 'Tale\nCinema\nMusic');
  });
  await step('each item says where it goes', async () => {
    const to = i => a.page.evaluate(i => document.querySelector(`[aria-label="${i} goes to"]`).value, i); assert.deepEqual([await to('Tale'), await to('Cinema'), await to('Music')], ['Story', 'Films', 'Music']);
    await a.choose('[aria-label="Tale goes to"]', 'Films'); assert.deepEqual([await to('Tale'), await to('Cinema')], ['Films', 'Films']); await a.choose('[aria-label="Cinema goes to"]', ''); assert.deepEqual([await to('Tale'), await to('Cinema')], ['Films', '']);
  });
  await step('Try: the slice goes there', async () => { await a.button('Try'); await a.button('Put the puck on the table'); await until(a, 'the menu', () => a.has('.stage [data-page="Menu 2"], .stage [data-page="Menu"]')); await a.wait(250); await a.click(`.stage [data-node="${menu}"] [data-part="Tale"] .words`); await until(a, 'the films', () => a.has('.stage [data-page="Films"]')); await a.button('Stop'); });
  await step('Try: the puck is turned by hand and by the wheel, and the next picture comes', async () => {
    await a.click('[aria-label="Add a page"]'); await a.click('[aria-label="Add: Picture gallery"]'); await a.wait(200); const cards = await named('carousel'); assert.ok(cards);
    await a.button('Try'); await until(a, 'the cards', () => a.has(`.stage [data-run] [data-node="${cards}"]`)); await a.wait(300);
    const front = () => a.page.evaluate(c => document.querySelector(`.stage [data-run] [data-node="${c}"] .front`).dataset.part, cards), c = await a.at('.turner .disc .body'), at = q => [c[0] + Math.sin(q * Math.PI / 180) * 60, c[1] - Math.cos(q * Math.PI / 180) * 60]; assert.equal(await front(), 'Photo 1');
    const m = a.page.mouse; await m.move(...at(0)); await m.down(); for (let q = 0; q >= -70; q -= 5) { await m.move(...at(q)); await a.wait(20); } await a.wait(400); await m.up(); assert.equal(await front(), 'Photo 3');
    /* The last catch was at -60: a card comes back 30 degrees from there, not from where the hand let go. */ for (let i = 0; i < 9; i++) { await m.wheel({ deltaY: 100 }); await a.wait(30); if (i === 4) { await a.wait(300); assert.equal(await front(), 'Photo 3', 'not yet'); } } await a.wait(400); assert.equal(await front(), 'Photo 2'); near(await a.page.evaluate(() => window.demo.sim.pucks[1].angle), 335, 0.6, 'the puck'); await a.button('Stop');
  });
  await step('a page: a used name says why; an undo stays on the page', async () => {
    const tab = n => `[data-tab="${n}"] > button`, on = () => a.page.evaluate(() => document.querySelector('.tab.on').dataset.tab), name = async (n, to) => { await a.twice(tab(n)); await a.page.keyboard.type(to); await a.key('Enter'); }; await a.click(tab('Films')); await name('Films', 'Music'); assert.match(await foot(), /There is a page "Music" already/); assert.equal(await on(), 'Films');
    await name('Films', 'Cinema'); assert.equal(await on(), 'Cinema'); await a.page.evaluate(() => window.demo.undo()); await a.wait(80); assert.equal(await on(), 'Films'); await a.page.evaluate(() => window.demo.redo()); await a.wait(80); assert.equal(await on(), 'Cinema'); await a.page.evaluate(() => window.demo.undo()); await a.wait(80);
    await a.click(tab('Music')); await a.click('[aria-label="Add a page"]'); assert.notEqual(await on(), 'Music'); await a.page.evaluate(() => window.demo.undo()); await a.wait(80); assert.equal(await on(), 'Music', 'where one was before');
  });
  await step('a page goes: what led there is said', async () => { const tab = n => `[data-tab="${n}"] > button`; await a.click(tab('Films')); await a.click('[aria-label="Remove page Films"]'); assert.match(await foot(), /Tale: goes to no page now/); await a.click(tab('Menu')); await a.click('[data-row]'); assert.equal(await a.page.evaluate(() => document.querySelector('[aria-label="Tale goes to"]').value), ''); });
  await step('an overlap in a group is said while the group is chosen', async () => {
    assert.equal(await a.page.evaluate(() => { const p = Object.values(window.demo.project.pucks)[0], graph = `puck:${p.id}`, node = (use, name, set) => ({ use: `artlux/${use}@1`, name, at: [900, name.length * 100], set: { 'On Page': 'Menu', ...set } }); return window.demo.edit([{ do: 'addNode', graph, id: 'both', node: node('group', 'Both', { Layout: 'Free', Place: { x: 0, y: 130 } }) }, ...['Left', 'Right'].map((n, i) => ({ do: 'addNode', graph, id: n.toLowerCase(), node: node('button', n, { In: 'both', Place: { x: 1 + i * 6, y: 0.1 } }) }))]); }), true);
    await a.wait(80); await a.click('[data-row="both"]'); assert.match(await foot(), /Touches (Left|Right)/); await a.page.evaluate(() => window.demo.undo()); await a.wait(80);
  });
  await step('a ring is pulled away and stays as thick', async () => { const c = await a.at('.floor .disc .body'), s = await a.page.evaluate(() => document.querySelector('.floor .disc .body').getBoundingClientRect().width / 69), p = [c[0], c[1] - 60 * s]; await a.drag(p, [p[0], p[1] - 20 * s]); const set = (await graph()).nodes[menu].set; assert.ok(set.Distance > 60, `${set.Distance}`); assert.equal(set.Size, undefined); const [, x, y] = /(\d+) × (\d+) mm/.exec(await foot()); assert.equal(x, y); });
  assert.deepEqual(await a.page.evaluate(() => window.ui.refused), [], 'no edit was refused');
  await a.page.close();
}
/** Every widget: its corner goes where the hand goes. Four have words that do not grow with them, so theirs is only the nearest there is; a card is as high as its text, so only its side follows. */
async function corners(b) {
  const a = await open(b, 1440, 900, '?design'), step = steps(a, 'corners');
  for (const [name, by] of [['Button', 3], ['Label', 3], ['Picture', 3], ['Dial', 3], ['Slider', 6], ['Card', 3], ['RadialMenu', 3], ['ButtonRing', 3], ['Carousel', 3], ['StepRing', 3], ['TimeRing', 3], ['Gauge', 3], ['Countdown', 3], ['ArcSlider', 3], ['XYPad', 6], ['Toggle', 6], ['Badges', 6]]) await step(name, async () => {
    await a.page.evaluate(() => { const p = window.demo.project.pucks.menu.graph; window.demo.edit(Object.keys(p.nodes).filter(i => p.nodes[i].set?.['On Page'] === 'Menu').map(id => ({ do: 'removeNode', graph: 'puck:menu', id }))); });
    await a.wait(60); await a.click(`[aria-label="Add: ${name}"]`); const read = () => a.page.evaluate(() => { const l = [...document.querySelectorAll('.corner')].map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), d = document.querySelector('.floor .disc .body').getBoundingClientRect(); return { l, c: [d.x + d.width / 2, d.y + d.height / 2], s: d.width / 69 }; });
    await a.page.evaluate(() => document.querySelector('[aria-label="Zoom"] button:nth-child(2)').click()); await a.wait(150);
    const was = await read(), ring = was.l.length < 4 || Math.abs(was.l.reduce((n, p) => n + p[0], 0) / 4 - was.c[0]) + Math.abs(was.l.reduce((n, p) => n + p[1], 0) / 4 - was.c[1]) < 2, i = ring && was.l.length < 4 ? 1 : 2, p = was.l[i], mid = ring ? was.c : [(was.l[0][0] + was.l[2][0]) / 2, (was.l[0][1] + was.l[2][1]) / 2];
    const to = [p[0] + (p[0] - mid[0]) * 0.3, p[1] + (p[1] - mid[1]) * 0.3], m = a.page.mouse; await m.move(...p); await m.down(); await a.page.keyboard.down('Alt'); await m.move(...to, { steps: 6 }); await a.wait(60); const now = await read(), far = q => Math.hypot(q[0] - mid[0], q[1] - mid[1]), off = ring ? Math.abs(far(now.l[i]) - far(to)) / was.s : Math.hypot(now.l[i][0] - to[0], name === 'Card' ? 0 : now.l[i][1] - to[1]) / was.s; await a.page.keyboard.up('Alt'); await m.up(); await a.wait(80);
    assert.ok(off <= by, `${off.toFixed(1)} mm from the hand`); assert.ok(far(now.l[i]) - far(p) > 2, 'it grew');
    await a.page.evaluate(() => window.ui.setView({ ...window.ui.view, zoom: null }));
  });
  await a.page.close();
}
async function empty(b) {
  const a = await open(b, 1366, 768, '?empty'), step = steps(a, 'empty');
  await step('a new project', async () => assert.ok(await a.has('.stage.none')));
  await step('one click makes a puck UI that works', async () => { await a.button('Make the first one'); assert.equal(await a.count('.hold'), 1); await a.twice('[data-disc="1"] .body'); await until(a, 'its page', () => a.has('.ixp-table [data-page="Menu"]')); });
  await a.page.close();
}

/** In a small window of the host: all of the table, from edge to edge, and one line over it. */
async function framed(b) {
  for (const [w, h, kind] of [[300, 208, 'bar'], [700, 432, 'bar'], [400, 224, 'bare']]) {
    const a = await open(b, w, h, `?table&framed=${kind}`), step = steps(a, `framed-${w}`);
    await step('the glass fills it', async () => {
      const r = await a.page.evaluate(() => { const g = document.querySelector('.glass').getBoundingClientRect(), b = document.querySelector('.bar'); return { x: g.left, w: g.width, bar: b?.offsetHeight ?? 0, texts: [...document.querySelectorAll('.bar button')].map(e => e.textContent), out: b ? Math.max(...[...b.children].map(e => e.getBoundingClientRect().right)) : 0, h: g.height }; });
      assert.equal(r.bar, kind === 'bar' ? 40 : 0); if (kind === 'bar') assert.deepEqual(r.texts, ['Puck 1', 'Puck 2', 'New visit']); assert.ok(r.out <= w, `${r.out}`); near(r.x, 0, 1.5, 'left'); near(r.w, w, 3, 'width');
    });
    await a.page.close();
  }
  const a = await open(b, 256, 400, '?tools'), step = steps(a, 'tools');
  await step('the rest of the tools, in a narrow column', async () => { await a.choose('[aria-label="Number printed on puck 1"]', '7'); assert.equal(await a.page.evaluate(() => window.demo.sim.printed[0]), 7); await a.button('Record'); assert.ok(await a.has('.clock')); await a.button('Stop'); await a.button('Tremble'); assert.equal(await a.page.evaluate(() => document.querySelector('.ixp-tools').scrollWidth <= 256), true); });
  await a.page.close();
}
async function table(b, w, h) {
  const a = await open(b, w, h, '?table'), step = steps(a, `table-${w}`), m = a.page.mouse, sim = f => a.page.evaluate(`(${f})(window.demo.sim, window.demo)`), disc = p => `[data-disc="${p}"] .body`, on = p => a.has(`.ixp-table [data-puck="${p}"]:not(.leaves)`), log = () => a.page.evaluate(() => window.demo.log.filter(l => l.kind === 'enter').map(l => l.state));
  const press = (node, p) => a.click(`[data-puck="${p}"] [data-node="${node}"]`), named = n => a.click(`[aria-label="${n}"]`);
  await step('a double click puts a puck down', async () => { assert.ok(await a.has('.say')); await a.twice(disc(1)); await until(a, 'its page', () => on(1)); assert.equal(await a.has('.say'), false); });
  await step('it is dragged, turned by the wheel and by its handle', async () => {
    const before = await sim(s => ({ ...s.pucks[1] })), p = await a.at(disc(1)); await a.drag(p, [p[0] + 60, p[1] - 30]); const q = await sim(s => ({ ...s.pucks[1] })); assert.ok(q.x > before.x + 5 && q.y < before.y - 2); await a.wait(250);
    await a.move(disc(1)); for (let i = 0; i < 3; i++) await m.wheel({ deltaY: 100 }); await a.wait(80); assert.equal((await sim(s => s.pucks[1])).angle, 15);
    const c = await a.at(disc(1)), k = await a.at('[data-disc="1"] .turn'); await a.drag(k, [c[0] + 60, c[1]]); near((await sim(s => s.pucks[1])).angle, 90, 4, 'its arrow');
  });
  await step('the wheel over the glass zooms, the middle button moves', async () => {
    const wide = () => a.page.evaluate(() => document.querySelector('.glass').getBoundingClientRect().toJSON()); await named('Whole table'); await a.wait(250); const x = await wide(), c = await a.at('.room'), q = [c[0] + 60, c[1] - 50]; await m.move(...q); await m.wheel({ deltaY: -500 }); await a.wait(80); const y = await wide(); assert.ok(y.width > x.width * 1.8);
    near((q[0] - y.left) / y.width, (q[0] - x.left) / x.width, 0.01, 'what is under the pointer stays'); await m.down({ button: 'middle' }); await m.move(q[0] - 40, q[1], { steps: 3 }); await m.up({ button: 'middle' }); await a.wait(60); near((await wide()).left, y.left - 40, 1.5, 'moved');
    await named('Follow'); await a.wait(300); const d = await a.at(disc(1)); near(d[0], c[0], 2, 'the puck is in the middle'); near(d[1], c[1], 2, 'the puck is in the middle');
  });
  await step('a finger opens a page; pulled away it presses nothing', async () => {
    const p = await a.at('[data-puck="1"] [data-node="light"]'); await m.move(...p); await m.down(); await a.wait(60); assert.ok(await a.has('[data-node="light"] .in.down'), 'it looks pressed at once'); await m.move(p[0], p[1] - 60, { steps: 3 }); await m.up(); await a.wait(200); assert.ok(await a.has('[data-page="Menu"]'));
    await press('light', 1); await until(a, 'the page', () => a.has('.ixp-puckpage[data-page="Light"]')); await a.wait(260); assert.equal(await a.has('.leaves'), false, 'the old one is gone');
  });
  await step('lost feet are not a lifted puck', async () => { const run = () => a.page.evaluate(() => document.querySelector('[data-puck="1"]')?.dataset.run), r = await run(); await a.page.evaluate(() => document.querySelector('.ixp-table').focus()); await a.key('f'); await until(a, 'pale', () => a.has('[data-puck="1"].lost')); await until(a, 'back', async () => !(await a.has('.lost'))); assert.equal(await run(), r); assert.ok(await a.has('[data-page="Light"]')); });
  await step('fingers on the glass: Shift leaves them, four at most', async () => {
    const r = await a.at('.room'), k = a.page.keyboard, y = r[1] + (w < 700 ? 180 : 330); await k.down('Shift'); for (let i = 0; i < 5; i++) await a.click([r[0] - 100 + i * 45, y]); await k.up('Shift'); assert.equal(await sim(s => s.points.filter(p => p.id >= 1000).length), 4); assert.match(await a.text('.say'), /4 fingers/);
    for (let i = 0; i < 4; i++) await a.click('[data-finger]'); assert.equal(await a.count('[data-finger]'), 0); await m.move(r[0], y); await m.down(); await a.wait(50); assert.equal(await a.count('[data-finger]'), 1); await m.up(); await a.wait(50); assert.equal(await a.count('[data-finger]'), 0);
  });
  await step('a piece that zooms with fingers: the wheel is two of them, the middle button three, Ctrl zooms the table', async () => {
    const seen = () => sim(s => s.points.filter(p => p.id >= 1000).map(p => p.x)), r = await a.at('.room'), q = [r[0] + (w < 700 ? 60 : 200), r[1] - 60], wide = () => a.page.evaluate(() => document.querySelector('.glass').getBoundingClientRect().width), k = a.page.keyboard, was = await wide();
    await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 'zoomer', node: { use: 'artlux/touch-gesture@1', at: [0, 900] } }])); await a.wait(150);
    await m.move(...q); await m.wheel({ deltaY: -100 }); await a.wait(40); assert.equal((await seen()).length, 2); assert.equal(await wide(), was, 'the table stays'); await until(a, 'lifted again', async () => !(await seen()).length);
    await m.down({ button: 'middle' }); await a.wait(40); const x = await seen(); assert.equal(x.length, 3); await m.move(q[0] - 30, q[1], { steps: 3 }); await a.wait(40); assert.ok((await seen())[0] < x[0]); await m.up({ button: 'middle' }); await a.wait(40); assert.equal((await seen()).length, 0);
    await k.down('Control'); await m.wheel({ deltaY: -200 }); await k.up('Control'); await a.wait(120); assert.ok((await wide()) > was); await named('Follow'); await a.page.evaluate(() => window.demo.edit([{ do: 'removeNode', graph: 'root', id: 'zoomer' }])); await a.wait(250);
  });
  await step('a fifth finger presses nothing; a dial whose page goes writes nothing more', async () => {
    await a.page.evaluate(() => { const s = window.demo.sim; s.hand({ kind: 'newVisit' }); for (let i = 0; i < 4; i++) s.finger({ x: 40 + i * 60, y: 40 }, true); }); await a.wait(400); await press('light', 1); await a.wait(300); assert.ok(await a.has('[data-puck="1"][data-page="Menu"]:not(.leaves)'), 'four are there'); await a.page.evaluate(() => { const s = window.demo.sim; for (const id of [...s.fingers.keys()]) s.lift(id); });
    await a.wait(60); await press('light', 1); await until(a, 'Light', () => a.has('[data-puck="1"][data-page="Light"]')); await a.wait(300); const k = await a.at('[data-puck="1"] .dial .knob'), c = await a.at(disc(1)), hour = () => a.page.evaluate(() => window.demo.out.visit.channels.hour);
    await m.move(...k); await m.down(); await m.move(k[0] + (c[0] - k[0]) * 0.1, k[1] + (c[1] - k[1]) * 0.1 - 20, { steps: 4 }); await a.wait(60); await a.page.evaluate(() => { const s = window.demo.sim, r = +document.querySelector('[data-puck="1"][data-page="Light"]').dataset.run; s.hand({ kind: 'press', run: r, node: 'back', pin: 'Pressed' }); }); await until(a, 'Menu', () => a.has('[data-puck="1"][data-page="Menu"]')); await a.wait(100);
    await a.page.evaluate(() => window.demo.sim.hand({ kind: 'turn', channel: 'hour', value: 3, puck: 1 })); await a.wait(120); await m.move(k[0] + 60, k[1] + 60, { steps: 4 }); await a.wait(80); assert.equal(await hour(), 3, 'the finger let go'); await m.up(); await a.wait(80); assert.equal(await hour(), 3);
  });
  await step('a finger whose page goes does not write its old value over a new one', async () => {
    await a.wait(250); await press('light', 1); await until(a, 'Light', () => a.has('[data-puck="1"][data-page="Light"]')); await a.wait(300); const k = await a.at('[data-puck="1"] .dial .knob');
    await m.move(...k); await m.down(); await a.wait(80);
    // Something else writes the channel in every image, always another value; the last time in the image where the page is gone already.
    const last = await a.page.evaluate(() => new Promise(done => { const { sim, feed } = window.demo, r = +document.querySelector('[data-puck="1"][data-page="Light"]').dataset.run; let v = 15; sim.hand({ kind: 'press', run: r, node: 'back', pin: 'Pressed' }); const off = feed.subscribe(f => { const on = Object.entries(f.values).find(([key, x]) => key.startsWith(`${r}/`) && x['Puck UI'])?.[1]['Puck UI'].page; if (on !== 'Light') { off(); done(v); } else sim.hand({ kind: 'turn', channel: 'hour', value: ++v / 2, puck: 1 }); }); }));
    await a.wait(150); assert.ok(last > 15, 'it was written'); assert.equal(await a.page.evaluate(() => window.demo.out.visit.channels.hour), last / 2); await m.up();
  });
  await step('trembling feet, another printed puck', async () => { await named('Tremble'); await a.choose('[aria-label="Number printed on puck 1"]', '7'); await a.wait(1500); assert.ok(await on(1)); near(await a.page.evaluate(() => window.demo.out.pucks[0].at.x), (await sim(s => s.pucks[1])).x, 1, 'found'); await named('Tremble'); });
  await step('sides where visitors stand', async () => { for (const s of ['top', 'left', 'right']) await named(`Visitors at the ${s}`); assert.deepEqual(await sim(s => s.sides), ['bottom']); await named('Visitors at the bottom'); assert.deepEqual(await sim(s => s.sides), ['bottom'], 'one at least'); });
  await step('a visit is kept and plays again, four times faster', async () => {
    await a.page.evaluate(() => { window.demo.log.length = 0; }); await a.button('Record'); await until(a, 'its page', () => a.has('.ixp-puckpage[data-page="Menu"]:not(.leaves)')); await a.wait(300); await press('light', 1); await a.wait(400); await press('back', 1); await a.wait(400); await press('start', 1); await a.wait(700); const first = await log(); await a.button('Stop'); await a.page.evaluate(() => { window.demo.log.length = 0; });
    const t = Date.now(); await a.button('4×'); await until(a, 'it ends', () => sim(s => s.speed === null), 9000); const again = await log(), tail = l => l.slice(-3); assert.ok(Date.now() - t < 2500); assert.ok(first.length > 3); assert.deepEqual(tail(again), tail(first)); assert.equal(await sim(s => s.missed), 0);
  });
  // As small as a stamp, the handle of the puck lies on its buttons.
  if (w > 700) await step('two pucks side by side: nothing jumps, a press counts, the pages are apart', async () => {
    await a.page.evaluate(() => { const s = window.demo.sim; s.hand({ kind: 'newVisit' }); s.move(1, 700, 465); s.move(2, 1200, 465); }); await named('Whole table'); await until(a, 'both', async () => (await on(1)) && on(2)); await a.wait(1300);
    // Where each thing stands on its own page, in mm, in every image that the browser draws.
    await a.page.evaluate(() => { const last = new Map(); window.jump = 0; window.watch = true; const f = () => { for (const g of document.querySelectorAll('.ixp-puckpage:not(.leaves) .thing')) { const [, x, y] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(g.style.transform), k = g.closest('[data-run]').dataset.run + g.closest('[data-page]').dataset.page + g.dataset.node, o = last.get(k); if (o) window.jump = Math.max(window.jump, Math.hypot(x - o[0], y - o[1])); last.set(k, [+x, +y]); } if (window.watch) requestAnimationFrame(f); }; f(); });
    const q = await a.at('[data-puck="1"] [data-node="light"]'), carry = to => a.page.evaluate(async to => { const s = window.demo.sim, from = s.pucks[2].x; for (let i = 1; i <= 40; i++) { s.move(2, from + (to - from) * i / 40, 465); await new Promise(requestAnimationFrame); } }, to);
    await m.move(...q); await m.down(); await carry(800); await a.wait(700); assert.deepEqual(await a.at('[data-puck="1"] [data-node="light"]'), q, 'it stays under the finger'); await m.up(); await until(a, 'the press counts', () => a.has('[data-puck="1"][data-page="Light"]'));
    await a.wait(1300); const r = await a.page.evaluate(() => { window.watch = false; const l = p => [...document.querySelectorAll(`[data-puck="${p}"] .thing.button, [data-puck="${p}"] .dial .track`)].map(e => e.getBoundingClientRect()), x = l(1), y = l(2); return { jump: window.jump, mine: x.length, theirs: y.length, over: Math.max(...x.map(r => r.right)) - Math.min(...y.map(r => r.left)) }; });
    assert.ok(r.jump <= 3.01 && r.jump > 0.5, `${r.jump} mm in one image`); assert.ok(r.mine && r.theirs); assert.ok(r.over < 0, `the pages overlap by ${r.over}`);
    await a.page.evaluate(() => window.demo.sim.put(2, false)); await a.wait(500);
  });
  if (w > 700) await step('three to choose from: the third waits and says why, and comes when one is lifted', async () => {
    assert.equal(await a.has('[data-disc="3"]'), false, 'two, as long as nothing is made for a third'); assert.equal(await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 'third', node: { use: 'puck:menu', at: [0, 900], puck: 3 } }, { do: 'connect', graph: 'root', from: ['third', 'Puck UI'], to: ['table', 'Puck UI'] }])), true);
    await a.wait(1300); await a.page.evaluate(() => { const s = window.demo.sim; s.move(1, 560, 380); s.move(2, 1100, 380); }); await named('Whole table'); await until(a, 'both', async () => (await on(1)) && on(2)); await a.button('Puck 3'); await until(a, 'it waits', () => a.has('.waits')); await a.wait(400); assert.match(await a.text('.say'), /Puck 3 waits/); assert.equal(await on(3), false); assert.ok(await on(1) && await on(2));
    if (shots) await a.shot(path.join(shots, 'three-one-waits.png')); await a.button('Puck 2'); await until(a, 'the third', () => on(3)); await a.wait(300); assert.equal(await a.has('.say'), false); assert.ok(await on(1)); await a.page.evaluate(() => window.demo.undo()); await a.wait(1300); assert.equal(await a.has('[data-disc="3"]'), false);
  });
  await step('it is lifted', async () => { await a.twice(disc(1)); await until(a, 'gone', async () => !(await on(1))); });

  // ---- real fingers
  const t = await touch(a);
  if (w > 700) await step('two people turn two dials at once, with four fingers', async () => {
    await a.page.evaluate(() => { const s = window.demo.sim; s.hand({ kind: 'newVisit' }); s.move(1, 700, 465); s.move(2, 960, 465); }); await named('Whole table'); await a.wait(600);
    const c0 = await a.at('.room'); await m.move(c0[0] - 1, c0[1] - 60); await m.wheel({ deltaY: -250 }); await a.wait(80);
    for (const p of [1, 2]) { const q = await a.at(`[data-puck="${p}"] [data-node="light"]`); await t('touchStart', q); await a.wait(40); await t('touchEnd'); await until(a, 'Light', () => a.has(`[data-puck="${p}"][data-page="Light"]`)); }
    await a.wait(300); const dial = await a.page.evaluate(() => [1, 2].map(p => { const h = document.querySelector(`[data-puck="${p}"] .dial .hit`), r = h.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: h.r.baseVal.value * h.getScreenCTM().a }; }));
    const at = (d, q) => [d.x + Math.sin(q) * d.r, d.y - Math.cos(q) * d.r], value = () => a.page.evaluate(() => window.demo.out.visit.channels.hour), v0 = await value(), free = [[c0[0] - 250, c0[1] + 250], [c0[0] + 250, c0[1] + 250]];
    await t('touchStart', at(dial[0], -0.6), at(dial[1], -0.6), ...free); await a.wait(60); assert.equal(await a.count('.dial .in.down'), 2); assert.equal(await sim(s => s.points.filter(p => p.id >= 1000).length), 4);
    for (let i = 1; i <= 15; i++) await t('touchMove', at(dial[0], -0.6 + i * 0.03), at(dial[1], -0.6 + i * 0.03), ...free); await a.wait(80); near(await value() - v0, 2 * 0.45 * 180 / Math.PI / 286 * 24, 0.6, 'both add'); await t('touchEnd'); await a.wait(80); assert.equal(await a.count('.dial .in.down'), 0); assert.equal(await sim(s => s.fingers.size), 0);
    const n = await log(), q = await a.at('[data-puck="1"] [data-node="back"]'); await t('touchStart', q); await a.wait(50); await t('touchCancel'); await a.wait(150); assert.equal((await log()).length, n.length, 'a finger that the system takes away presses nothing'); assert.equal(await sim(s => s.fingers.size), 0);
  });
  await a.page.close();
}
/** 60 images a second with two pages: one slides through the corners and turns, a dial follows. */
async function speed(b) {
  const a = await open(b, 1920, 1080, '?table');
  const r = await a.page.evaluate(async () => {
    const { sim, times } = window.demo, wait = ms => new Promise(f => setTimeout(f, ms)); sim.move(1, 500, 465); sim.move(2, 1100, 465); await wait(500);
    for (const p of [1, 2]) sim.hand({ kind: 'press', run: +document.querySelector(`[data-puck="${p}"]`).dataset.run, node: 'light', pin: 'Pressed' }); await wait(400);
    times.length = 0; const gaps = []; let last = performance.now(), n = 0; const end = last + 4000;
    await new Promise(done => { const f = () => { const now = performance.now(); gaps.push(now - last); last = now; n++; const q = n / 40; sim.move(1, 90 + 700 * (1 + Math.sin(q)) / 2, 90 + 700 * (1 + Math.cos(q * 1.3)) / 2); sim.turn(2, n * 2); sim.hand({ kind: 'turn', channel: 'hour', value: 12 + 11 * Math.sin(q), puck: 1 }); if (now < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    const mean = gaps.reduce((s, v) => s + v, 0) / gaps.length; gaps.sort((x, y) => x - y); times.sort((x, y) => x - y); return { fps: Math.round(1000 / mean), p99: +gaps[Math.floor(gaps.length * 0.99)].toFixed(1), work: +times[Math.floor(times.length / 2)].toFixed(2), work99: +times[Math.floor(times.length * 0.99)].toFixed(2) };
  });
  if (shots) await a.shot(path.join(shots, 'speed.png'));
  console.log('two pages, one sliding into the corners:', r); assert.ok(r.fps >= 57, `${r.fps} images a second`); count++;
  await a.page.close();
}
(async () => {
  const b = await start(), only = process.env.IX_ONLY;
  try {
    for (const [n, f] of [['design', async () => { await design(b, 1440, 900); await design(b, 1920, 1080); }], ['corners', () => corners(b)], ['values', () => values(b)], ['menus', () => menus(b)], ['empty', () => empty(b)], ['table', async () => { await table(b, 1440, 900); await table(b, 360, 560); }], ['framed', () => framed(b)], ['speed', () => speed(b)]]) if (!only || only === n) await f();
    console.log(`walk: ${count} steps, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  } catch (e) { console.error(e.message.split('\n').slice(0, 12).join('\n')); console.error((e.stack ?? '').split('\n').filter(l => l.includes('walk.cjs')).slice(0, 3).join('\n')); process.exitCode = 1; } finally { await b.stop(); }
})();
