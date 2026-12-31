// What an author does, with a real mouse and keyboard, on the real demo: `npm run walk`. IX_SHOTS=<folder> keeps a picture of each step.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { start, open } = require('./browser.cjs'), { cables, cablesSpeed } = require('./walk-cables.cjs'), { crowded, timeline } = require('./walk-timeline.cjs'), { content } = require('./walk-content.cjs'), { controls } = require('./walk-controls.cjs'), { many, pictures } = require('./walk-looks.cjs'), { code } = require('./walk-code.cjs'), { show } = require('./walk-show.cjs'), { scenes } = require('./walk-scenes.cjs'), { library } = require('./walk-library.cjs'), { whiles } = require('./walk-while.cjs'), { frames, framesSpeed } = require('./walk-frames.cjs');
const shots = process.env.IX_SHOTS, SIZES = [[1440, 900], [1366, 768]], began = Date.now();
const out = side => `.r.o[data-node="${side[0]}"][data-pin="${side[1]}"] .s`, into = side => `.r.i[data-node="${side[0]}"][data-pin="${side[1]}"] .s`;
const node = id => `[data-n="${id}"]`, head = id => `${node(id)} > .h .nm`, state = id => `[data-state="${id}"]`, arrow = id => `[data-lb="${id}"]`, field = name => `.insp [aria-label="${name}"]`;

/** Nothing lies on something else, and nothing that is written is cut. Read from the page itself. */
const looks = () => {
  const bad = [], seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' ? r : null; };
  const hit = (a, b, by = 2) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > by && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > by;
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('the page scrolls');
  for (const box of document.querySelectorAll('.top, .rail, .insp, .tree, .dock, .page, .cards, .lib, .cards-of, .chosen, .keep, .lacking')) if (seen(box) && box.scrollWidth > box.clientWidth + 1) bad.push(`${box.className} is wider than its place: ${box.scrollWidth} > ${box.clientWidth}`);
  for (const e of document.querySelectorAll('.top button, .rail button, .insp button, .insp .kd, .insp h3, .insp h4, .dock button.bt, .page .bt, .go, .lib button, .keep button')) { const r = seen(e); if (r && !e.matches('.chip, .problem') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(`cut: "${e.textContent}"`); }
  for (const box of document.querySelectorAll('.insp')) { const c = box.getBoundingClientRect(); for (const e of box.querySelectorAll('button, input, select, .num, .now')) { const r = seen(e); if (r && (r.right > c.right + 1 || r.left < c.left - 1)) bad.push(`outside the inspector: ${e.className || e.tagName} ${e.getAttribute('aria-label') ?? e.textContent}`); } }
  for (const box of document.querySelectorAll('.win > .bar, .insp .where')) { const c = seen(box); if (c) for (const e of box.querySelectorAll('button, select, .state, .scr, .lights, .now, .name')) { const r = seen(e); if (r && (r.right > c.right + 1 || r.left < c.left - 1)) bad.push(`outside its window: "${e.textContent || e.getAttribute('aria-label')}"`); } }
  for (const row of document.querySelectorAll('.win > .bar, .does, .insp .where .modes, .insp .row, .insp .line, .insp .buttons, .insp .opts, .top')) { const l = [...row.children].map(e => [e, seen(e)]).filter(x => x[1] && !x[0].matches('.sp')); l.forEach(([a, ra], i) => l.slice(i + 1).forEach(([b, rb]) => { if (hit(ra, rb)) bad.push(`on each other: "${a.textContent || a.getAttribute('aria-label')}" and "${b.textContent || b.getAttribute('aria-label')}"`); })); }
  for (const cv of document.querySelectorAll('.cv')) {
    const list = [...cv.querySelectorAll('.world > .n')].map(e => [e, seen(e)]).filter(x => x[1]);
    list.forEach(([a, ra], i) => list.slice(i + 1).forEach(([b, rb]) => { if (!a.contains(b) && hit(ra, rb)) bad.push(`nodes on each other: ${a.dataset.n} and ${b.dataset.n}`); }));
    for (const row of cv.classList.contains('far') ? [] : cv.querySelectorAll('.r')) { const l = [...row.children].filter(e => !e.matches('.s')).map(e => [e, seen(e)]).filter(x => x[1]); l.forEach(([a, ra], i) => l.slice(i + 1).forEach(([b, rb]) => { if (hit(ra, rb)) bad.push(`in a node: "${a.textContent}" on "${b.textContent}"`); })); }
  }
  return [...new Set(bad)];
};

/** Zoomed out the values are hidden and nothing writes them: who wants to read one turns the wheel over it first. */
const closer = async (a, sel, less = '.cv.less') => { for (let i = 0; i < 12 && await a.has(less); i++) { await a.page.mouse.move(...await a.at(sel)); await a.page.mouse.wheel({ deltaY: -120 }); await a.wait(60); } };

async function walk(b, w, h) {
  const a = await open(b, w, h), steps = [];
  /** Half way through a step, with a page or a list still open. `over-`: something is in the hand, and lies on the rest. */
  const look = async name => { const bad = await a.page.evaluate(looks); if (shots) await a.shot(path.join(shots, `${w}-at-${name}.png`)); if (!name.startsWith('over-')) assert.deepEqual(bad, [], name); };
  const step = async (name, f) => {
    try { await f(); } catch (e) {
      if (shots) await a.shot(path.join(shots, `${w}-FAILED-${steps.length + 1}.png`)); e.message = `${w}x${h}, ${name}: ${e.message}`;
      // IX_ALL=1: go on, from the project as it was, to see what else is wrong.
      if (!process.env.IX_ALL) throw e;
      console.error(e.message); process.exitCode = 1; await a.page.mouse.up().catch(() => {}); for (let i = 0; i < 9; i++) await a.key('Escape'); for (let i = await past(); i > 0; i--) await a.key(z, 'Control'); await a.button('Fit'); steps.push(name); return;
    }
    const bad = await a.page.evaluate(looks);
    if (shots) await a.shot(path.join(shots, `${w}-${String(steps.length + 1).padStart(2, '0')}-${name.replace(/[^a-z]+/gi, '-')}.png`));
    assert.deepEqual(bad, [], `${w}x${h}, ${name}`);
    assert.deepEqual(a.errors, [], `${w}x${h}, ${name}: console`);
    steps.push(name);
  };
  const past = () => a.project((p, d) => d.history.past.length), toast = () => a.text('.toast'), z = 'z';
  const nodes = () => a.project(p => Object.keys(p.root.nodes).length);
  const zoom = () => a.page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.world')).transform).a);
  /** Everything in view: the button once or twice, it says which. */
  const all = async () => { for (let i = 0; i < 2; i++) { if (await a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(); return [...document.querySelectorAll('.cv .world > .n')].every(e => { const r = e.getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; }); })) return; await a.button('Fit'); } };
  const until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };

  await step('the piece runs and shows it', async () => {
    assert.equal(await a.text('.project'), 'Autumn table');
    await until('Rest is lit', () => a.has(`${state('rest')}.act`)); await until('its block too', () => a.has(`${node('water')}.act`));
    await closer(a, node('logic'));
    const first = await a.text(`${node('logic')} [data-pin="Strip"] .v`);
    await until('the light moves', async () => (await a.text(`${node('logic')} [data-pin="Strip"] .v`)) !== first);
    assert.equal(await past(), 0, 'looking changes nothing');
  });
  await step('the first Fit shows everything too', async () => { await a.button('Fit'); assert.ok(await a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(); return [...document.querySelectorAll('.cv .world > .n')].every(e => { const r = e.getBoundingClientRect(); return r.left >= c.left && r.right <= c.right; }); })); });
  await step('a node is moved, one step to undo', async () => {
    const p = await a.at(head('quiz')), before = await a.project(p => p.root.nodes.quiz.at);
    await a.drag(p, [p[0] + 6, p[1] + 60]);
    const after = await a.project(p => p.root.nodes.quiz.at);
    assert.ok(after[1] > before[1] + 20 && after[1] % 8 === 0); assert.equal(await past(), 1);
    await a.key(z, 'Control'); assert.deepEqual(await a.project(p => p.root.nodes.quiz.at), before);
    await a.button('Redo'); assert.deepEqual(await a.project(p => p.root.nodes.quiz.at), after);
    await a.button('Undo'); assert.equal(await past(), 0);
  });
  await step('a refused wire says why', async () => {
    const said = await a.drag(out(['puck', 'Start']), into(['wall', 'Picture']), async () => { await look('refused'); return a.text('.hint'); });
    assert.match(said, /event.*"Wall".*picture/); assert.match(await toast(), /event.*picture/); assert.equal(await past(), 0);
    await a.click('.toast');
  });
  await step('a wire is pulled off and put elsewhere', async () => {
    const wired = () => a.project(p => p.root.wires.filter(w => w.from[0] === 'switch').map(w => `${w.from[1]} ${w.to[0]}`).sort());
    await a.drag(into(['wall', 'Picture']), into(['side', 'Picture']));
    assert.deepEqual(await wired(), ['Left side'], 'an input keeps one wire');
    await a.key(z, 'Control'); assert.deepEqual(await wired(), ['Left wall', 'Right side']);
    await a.drag(into(['side', 'Picture']), await a.empty()); assert.deepEqual(await wired(), ['Left wall']);
    await a.drag(out(['switch', 'Right']), into(['side', 'Picture'])); assert.deepEqual(await wired(), ['Left wall', 'Right side']);
  });
  await step('a wire tells its value', async () => {
    const p = await a.page.evaluate(() => { const e = document.querySelector('path.hit[data-wire*="strip"]'), q = e.getPointAtLength(e.getTotalLength() / 2), r = new DOMPoint(q.x, q.y).matrixTransform(e.getScreenCTM()); return [r.x, r.y]; });
    await a.move(p); await a.wait(700); assert.match(await a.text('.tip'), /^\d.*Logic · Strip/); assert.ok(await a.has('path.w.dim'));
    await a.click(p); assert.match(await a.text('.insp'), /Wire/);
  });
  let added;
  await step('a node is found by a plain word', async () => {
    const n = await nodes(), p = await a.empty();
    await a.twice(p); await a.page.keyboard.type('smooth'); await a.wait(80);
    assert.match(await a.text('.found button'), /^Damper/); await look('add');
    await a.page.keyboard.press('Enter'); await a.wait(100);
    assert.equal(await nodes(), n + 1); added = await a.page.evaluate(() => document.querySelector('.n.sel').dataset.n);
    assert.match(await a.text('.insp'), /Damper/);
  });
  await step('copy, paste, duplicate, remove', async () => {
    const n = await nodes();
    await a.click(head(added)); await a.clip('copy'); await a.move(await a.empty()); await a.clip('paste'); assert.equal(await nodes(), n + 1);
    await a.key('Delete'); assert.equal(await nodes(), n);
    await a.click(head(added)); await a.key('d', 'Control'); assert.equal(await nodes(), n + 1);
    await a.key('Delete'); await a.click(head(added)); await a.key('Delete'); assert.equal(await nodes(), n - 1);
  });
  await step('a wire dropped on nothing offers what takes it', async () => {
    const n = await nodes(), wires = await a.project(p => p.root.wires.length);
    await a.drag(out(['logic', 'Strip']), await a.empty());
    assert.match(await a.page.evaluate(() => document.querySelector('.add input').placeholder), /takes this number/);
    await a.page.keyboard.type('mult'); await a.wait(80); await a.page.keyboard.press('Enter'); await a.wait(100);
    assert.equal(await nodes(), n + 1); assert.equal(await a.project(p => p.root.wires.length), wires + 1);
    await a.key(z, 'Control'); assert.equal(await nodes(), n, 'node and wire are one step');
  });
  await step('nodes become a block', async () => {
    await a.click(head('switch')); await a.page.keyboard.down('Shift'); await a.click(head('wall')); await a.page.keyboard.up('Shift');
    assert.match(await a.text('.insp'), /2 nodes/); await look('two');
    await a.key('Escape');
    await all(); const s = await a.at(head('dunes')), t = await a.at(head('forest'));
    await a.page.keyboard.down('Shift'); await a.drag([s[0] - 34, s[1] - 14], [t[0] + 20, t[1] + 8]); await a.page.keyboard.up('Shift');
    assert.match(await a.text('.insp'), /3 nodes/);
    await a.key('Escape'); await a.click(head('switch')); await a.key('g', 'Control');
    const made = await a.project(p => Object.values(p.blocks).map(b => b.name)); assert.ok(made.includes('NewBlock'), await toast());
    await a.key(z, 'Control'); assert.equal(await a.project(p => Object.keys(p.blocks).length), 3);
  });
  await step('a block is entered, and left', async () => {
    await a.key('Escape'); await a.twice(head('eve')); assert.match(await a.text('.crumbs'), /Autumn table›StonesEvening/); assert.ok(await a.has(node('tl')));
  });
  await step('a wire makes a new output, on all copies', async () => {
    await a.drag(out(['light', 'Value']), `.r.i.new[data-node="out"] .s`); assert.deepEqual(await a.project(p => p.blocks.stones.outputs.at(-1)), { name: 'Value', kind: 'number' }, await toast());
    await a.key(z, 'Control'); assert.equal(await a.project(p => p.blocks.stones.outputs.length), 4);
  });
  await step('a number is dragged, one step to undo', async () => {
    const n = await past(), p = await a.at(`${node('tl')} .num`);
    await a.drag(p, [p[0] + 70, p[1]]); const v = await a.project(p => p.blocks.stones.graph.nodes.tl.set.Length); assert.ok(v > 10000, `${v}`); assert.equal(await past(), n + 1);
    await a.twice(`${node('tl')} .num`); await a.page.keyboard.type('4'); await a.page.keyboard.press('Enter'); await a.wait(80);
    assert.equal(await a.project(p => p.blocks.stones.graph.nodes.tl.set.Length), 4000); await look('inside');
    await a.key('Escape'); await a.key('Escape'); assert.equal(await a.text('.crumbs'), 'Autumn table');
  });
  await step('a new state, and an arrow to it', async () => {
    await a.key('f'); const r = await a.page.evaluate(() => { const r = document.querySelector('[data-n=logic] .ab').getBoundingClientRect(); return [r.right - 56, r.bottom - 30]; });
    await a.twice(r); const id = await a.project(p => Object.keys(p.root.nodes.logic.machine.states).find(s => p.root.nodes.logic.machine.states[s].name === 'State 1')); assert.ok(id);
    await a.type(field('Name'), 'Applause'); assert.match(await a.text(state(id)), /Applause/);
    await a.click(state('quiz')); await a.drag(`${state('quiz')} .tr`, state(id));
    const m = await a.project(p => p.root.nodes.logic.machine.arrows.at(-1)); assert.equal(m.to, id); assert.match(await a.text('.insp'), /Quiz → Applause/);
    await a.click(state(id)); await a.drag(`${state(id)} .tr`, state('rest')); await a.button('a time', '.insp'); assert.match(await a.text('.insp'), /After3 s/);
    await a.click(state(id)); await a.choose(field('Plays'), 'water'); assert.match(await a.text(state(id)), /Water/);
  });
  await step('a condition on an arrow', async () => {
    await a.click(arrow('a2')); await a.button('+ Condition', '.insp'); assert.ok(await a.project(p => p.root.nodes.logic.machine.arrows[1].if));
    await a.choose(field('Channel'), 'speed'); assert.match(await a.text(arrow('a2')), /Start · speed > 2/); await look('condition');
    await a.key(z, 'Control'); await a.key(z, 'Control'); assert.match(await a.text(arrow('a2')), /Start$/);
  });
  await step('a state gets states inside', async () => {
    await a.click(state('day')); await a.button('Give it its own states', '.insp'); await a.button('Enter', '.insp');
    assert.match(await a.text('.crumbs'), /Logic›Day/); assert.equal(await a.count('.st'), 2);
    await a.twice(await a.empty()); assert.equal(await a.count('.st'), 3); await look('states');
    await a.key('Escape'); await a.key('Escape'); assert.equal(await a.text('.crumbs'), 'Autumn table');
  });
  await step('go to a state now, and time runs down', async () => {
    await a.button('Fit');
    await a.click(state('day')); await a.button('▶ Go to this state now', '.insp'); await until('Day is lit', () => a.has(`${state('day')}.act`)); await until('Stones too', () => a.has(`${node('day')}.act`));
    assert.match(await a.text(`${state('day')} .sec`), /^\d+ s$/);
  });
  await step('a block is dropped on the Automata: a state plays it', async () => {
    await a.twice(await a.empty()); await a.page.keyboard.type('new block'); await a.wait(80); await a.page.keyboard.press('Enter'); await a.wait(120); await a.button('Fit');
    const id = await a.page.evaluate(() => document.querySelector('.n.sel').dataset.n), r = await a.page.evaluate(() => { const r = document.querySelector('[data-n=logic] .ab').getBoundingClientRect(); return [r.x + r.width * 0.5, r.bottom - 14]; });
    const was = await a.project(`p => p.root.nodes['${id}'].at`);
    await a.drag(head(id), r); assert.ok(await a.page.evaluate(id => Object.values(window.demo.project.root.nodes.logic.machine.states).some(s => s.play === id), id), await toast());
    assert.deepEqual(await a.project(`p => p.root.nodes['${id}'].at`), was, 'the block stays where it was'); await look('dropped');
    await a.key(z, 'Control'); await a.key(z, 'Control'); await a.button('Fit');
  });
  await step('the Automata alone', async () => {
    await a.click(`${node('logic')} .h .x`);
    assert.match(await a.text('.crumbs'), /Logic/); assert.ok(await a.has(`${state('day')}.act`)); await look('automata'); await a.key('Escape');
  });
  await step('the hand of a visitor', async () => {
    await a.click(state('rest')); await a.button('▶ Go to this state now', '.insp'); await until('Rest again', () => a.has(`${state('rest')}.act`));
    await a.click('.table .go', 0); // the button Start beside the puck
    await until('the arrow lights', () => a.has(`${arrow('a2')}.fl`), 600); await until('Day', () => a.has(`${state('day')}.act`));
    await a.click(state('rest')); await a.button('▶ Go to this state now', '.insp'); await a.click(`${node('puck')} .go`); await until('Day by the button on the node', () => a.has(`${state('day')}.act`));
  });
  await step('the time left on an arrow', async () => {
    await a.click('.table .go', 1); await a.twice(head('puck')); await until('seconds on the arrow', async () => /\d+ s$/.test(await a.text(arrow('m3')))); await look('puck');
    await a.drag(out(['start', 'Pressed']), arrow('m3')); assert.deepEqual(await a.project(p => p.pucks.menu.graph.nodes.pages.machine.arrows[2].when), { word: 'start' }, await toast());
    await a.key(z, 'Control'); assert.match(await a.text(arrow('m3')), /after 20 s/); await a.key('Escape');
  });
  await step('an optional pin: hidden, open under a wire, and never a secret', async () => {
    const k = await past(), at = () => a.page.evaluate(() => [...document.querySelectorAll('.world > .n')].map(n => { const r = n.getBoundingClientRect(); return [n.dataset.n, r.x, r.y, r.height]; })), more = `${node('start')} .more`, shown = () => a.page.evaluate(s => document.querySelector(s)?.getClientRects().length > 0, more);
    await a.twice(head('puck')); await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'puck:menu', id: 'th', node: { use: 'artlux/threshold@1', at: [-300, 0] } }])); await a.wait(80); await all(); assert.equal(await shown(), false);
    const pin = await a.project((p, d) => document.querySelector('[data-n="th"] .r.o').dataset.pin), was = await at(), h = await a.at(head('start'));
    // Resting on it, it opens; away again, it closes; only passing over it does nothing; and nothing has moved.
    await a.drag(out(['th', pin]), h, async () => { assert.equal(await shown(), false, 'only passing'); await a.rest(); assert.equal(await shown(), true); assert.equal(await a.count('.n.open'), 1); assert.deepEqual(await at(), was); await look('over-optional'); await a.page.mouse.move(h[0], h[1] - 90, { steps: 4 }); assert.equal(await shown(), false); await a.page.mouse.move(...h, { steps: 4 }); await a.rest(); await a.page.mouse.move(...await a.at(into(['start', 'Show'])), { steps: 6 }); assert.equal(await shown(), true); });
    const wire = () => a.project(p => p.pucks.menu.graph.wires.filter(w => w.to[0] === 'start').map(w => w.to[1]).join()); assert.equal(await wire(), 'Show'); assert.ok(await a.has(`${node('start')} > .r.i[data-pin="Show"]`));
    await a.key(z, 'Control'); assert.equal(await wire(), ''); assert.equal(await a.has(`${node('start')} > .r.i`), false);
    // The inspector has it always; what is set there leaves a mark.
    await a.click(head('start')); assert.equal(await a.has(`${node('start')} .also`), false); await a.click('.insp summary'); await a.click(field('Lit')); assert.equal(await a.page.evaluate(() => document.querySelector('[data-n="start"] .also').title), 'Lit: on'); await a.click(field('Lit')); assert.equal(await a.has(`${node('start')} .also`), false, 'as it is without being set');
    for (let i = await past(); i > k; i--) await a.key(z, 'Control'); await a.key('Escape'); await a.key('Escape');
    assert.equal(await a.text('.crumbs'), 'Autumn table');
  });
  await step('a wire begins at a hidden pin, from the dots', async () => {
    const k = await past(); await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 'lfo', node: { use: 'artlux/lfo@1', at: [456, -312] } }, { do: 'addNode', graph: 'root', id: 't', node: { use: 'artlux/transform-3d@1', at: [696, -312] } }])); await a.wait(80); await all();
    const scale = `${node('t')} [data-pin="Scale X"]`, dots = `${node('t')} .dots`, seen = () => a.page.evaluate(s => document.querySelector(s).getClientRects().length > 0, scale); assert.equal(await seen(), false);
    assert.equal(await a.page.evaluate(s => document.querySelector(s).tagName, dots), 'BUTTON'); assert.match(await a.page.evaluate(s => document.querySelector(s).getAttribute('aria-label'), dots), /^More pins of /);
    await a.click(dots); assert.equal(await seen(), true); await look('over-dots'); await a.move(await a.empty()); assert.equal(await seen(), true, 'it stays'); await a.click(dots); assert.equal(await seen(), false); await a.page.focus(dots); await a.key('Enter'); assert.equal(await seen(), true, 'with the keys too');
    await a.drag(`${scale} .s`, out(['lfo', 'Wave']), async () => { assert.equal(await seen(), true, 'the place it comes from'); });
    assert.deepEqual(await a.project(p => p.root.wires.filter(w => w.to[0] === 't')), [{ from: ['lfo', 'Wave'], to: ['t', 'Scale X'] }]); assert.ok(await a.has(`${node('t')} > .r.i[data-pin="Scale X"]`));
    await a.key(z, 'Control'); await a.click(head('lfo')); assert.equal(await seen(), false, 'a click elsewhere closes it');
    // On the head: never to a pin that one does not see. Only passing over it: nothing opens, and the node below is reached.
    await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 'th', node: { use: 'artlux/threshold@1', at: [936, -312], in: { Value: { value: 0.4 }, Limit: { value: 0.3 } } } }])); await a.wait(80); await all();
    assert.match(await a.drag(out(['lfo', 'Wave']), head('th'), () => a.text('.hint')), /Let go on the pin of/); assert.equal(await a.project(p => p.root.wires.filter(w => w.to[0] === 'th').length), 0);
    for (let i = await past(); i > k; i--) await a.key(z, 'Control'); await a.key('Escape'); await a.button('Fit');
  });
  await step('the tree', async () => {
    await a.key('t'); const n = await a.count('.tr-row'); assert.ok(n >= 12);
    const row = await a.page.evaluate(() => [...document.querySelectorAll('.tr-row')].findIndex(r => r.textContent.includes('Quiz')));
    await a.click('.tr-row .fold', row); assert.ok(await a.count('.tr-row') > n); await look('tree');
    const at = await a.page.evaluate(() => [...document.querySelectorAll('.tr-row')].findIndex(r => r.textContent.includes('QuizLogic'))); await a.click('.tr-row .go-to', at);
    assert.match(await a.text('.crumbs'), /Quiz/); assert.match(await a.page.evaluate(() => document.querySelector('.insp input').value), /QuizLogic/);
    await a.key('t'); await a.key('Escape');
  });
  await step('the channels', async () => {
    await a.key('c'); assert.ok(await a.has('.dock.bottom')); await look('dock');
    await a.button('Fit'); await a.drag('.chc[data-channel="speed"] .grip', arrow('a3')); assert.match(await a.text(arrow('a3')), /finished · speed/);
    await a.drag('.chc[data-channel="screen"] .grip', state('eve')); assert.match(await a.text(state('eve')), /screen = /);
    await a.drag('.chc[data-channel="speed"] .grip', '.r.i[data-node="switch"][data-pin="Which"] .k'); assert.equal(await a.project(p => p.root.nodes.switch.in.Which.channel), 'speed');
    for (let i = 0; i < 3; i++) await a.key(z, 'Control');
    const n = await past(), p = await a.at('.chc[data-channel="screen"] .num'); await a.drag(p, [p[0] + 200, p[1]]); assert.equal(await past(), n, 'a hand is not an edit');
    await until('the other screen', () => a.has(`${node('switch')} .r.o.now[data-pin="Right"]`));
  });
  await step('the dock goes to the side', async () => { const m = await a.at('.panes'); await a.drag('.dock header b', [w - 330, m[1] - 60]); assert.ok(await a.has('.dock.right')); await look('dock-right'); await a.key('c'); });
  await step('the page of channels', async () => {
    await a.rail('Channels'); assert.equal(await a.count('.chr'), 4);
    await a.button('+ New channel'); assert.equal(await a.count('.chr'), 5); await a.type(field('Name'), 'sea/colour'); await a.choose(field('Kind'), 'colour');
    assert.equal(await a.project(p => Object.values(p.channels).find(c => c.name === 'sea/colour').kind), 'colour'); await look('channels');
    await a.click('.chr[data-channel="hour"] .uses button', 0); assert.ok(!(await a.text('.crumbs')).includes('Channels')); await a.key('Escape'); await a.key('Escape');
  });
  await step('all the logic', async () => { await a.key('l'); assert.equal(await a.count('.card'), 3); await a.click(`.card ${state('again')}`); assert.match(await a.page.evaluate(() => document.querySelector('.insp input').value), /Again/); await look('logic'); await a.key('l'); });
  await step('two halves', async () => {
    await a.key('Escape'); await a.click(head('quiz')); await a.key('s'); assert.equal(await a.count('.pane'), 2); assert.match(await a.text('.crumbs', 1), /Quiz/);
    const x = (await a.at('.divide'))[0], y = (await a.at('.divide'))[1]; await a.drag([x, y], [x - 120, y]); assert.ok((await a.at('.divide'))[0] < x - 100); await look('split');
    await a.key('s'); assert.equal(await a.count('.pane'), 1); while ((await a.text('.crumbs')).includes('›')) await a.key('Escape');
  });

  // ── what a review found, one step for each ──
  const m = a.page.mouse, doc = () => a.project(p => JSON.stringify(p)), view = () => a.page.evaluate(() => document.querySelector('.world').style.transform), rect = sel => a.page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => Math.round(v)); }, sel);
  const hold = async (from, to) => { const p = await a.at(from), q = await a.at(to); await m.move(...p); await m.down(); await m.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 4 }); await m.move(...q, { steps: 4 }); await a.wait(40); };
  const clean = async () => assert.ok(!await a.page.evaluate(() => document.querySelector('.ghost, .cv .drop, .cv .land, .carry, .panning, .wiring') || [...document.querySelectorAll('.n')].some(n => n.style.translate)), 'something is left of a drag');
  await step('a number in focus: digits write, Delete stays in it', async () => {
    await a.button('Fit'); await a.twice(head('eve')); const len = () => a.project(p => p.blocks.stones.graph.nodes.tl.set.Length), num = `${node('tl')} .num`, n = await a.count('.world > .n');
    await a.click(num); await a.page.keyboard.type('7'); await a.page.keyboard.press('Enter'); await a.wait(60); assert.equal(await len(), 7000);
    for (const k of ['Delete', 'Backspace']) { await a.click(num); await a.key(k); await a.key(k); await a.key('Escape'); assert.equal(await len(), 7000, k); }
    await a.click('.insp .num'); await a.key('Delete'); await a.key('Escape'); assert.equal(await a.count('.world > .n'), n);
    await a.key(z, 'Control'); await a.key('Escape');
    assert.equal(await a.text('.crumbs'), 'Autumn table');
  });
  await step('entering clears the selection, Delete only takes what one sees', async () => {
    const n = await nodes(); await a.click(head('quiz')); await a.click(`${node('quiz')} .h .x`); assert.ok(!await a.has('.n.sel')); await a.key('Delete'); await a.key('Escape');
    await a.click(head('sea')); await a.click(head('quiz')); await a.key('s'); await a.click(await a.empty(1)); await a.key('Delete'); assert.equal(await nodes(), n);
    await a.key('s'); while ((await a.text('.crumbs')).includes('›')) await a.key('Escape');
  });
  await step('a name is kept whatever is clicked next', async () => {
    await a.button('Fit'); await a.click(state('quiz')); const p = await a.at(field('Name')); await m.click(p[0], p[1], { count: 3 }); await a.page.keyboard.type('Questions'); await a.click(head('water')); assert.match(await a.text(state('quiz')), /Questions/);
    await a.key(z, 'Control'); assert.match(await a.text(state('quiz')), /^Quiz/);
  });
  await step('Undo works from a list and from a tick', async () => {
    await a.click(state('quiz')); const was = await doc(); await a.page.focus(field('Plays')); await a.choose(field('Plays'), 'water'); assert.notEqual(await doc(), was); await a.key(z, 'Control'); assert.equal(await doc(), was);
    await a.click(arrow('a3')); await a.button('a value', '.insp'); await a.click('.insp input[type=checkbox]'); await a.key(z, 'Control'); await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('a block dropped on a state is played by it', async () => {
    const was = await doc(), n = await a.project(p => Object.keys(p.root.nodes.logic.machine.states).length); await a.button('Fit');
    await a.drag(head('water'), state('quiz'), () => look('over-a-state')); assert.equal(await a.project(p => p.root.nodes.logic.machine.states.quiz.play), 'water'); assert.equal(await a.project(p => Object.keys(p.root.nodes.logic.machine.states).length), n);
    await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('too small to aim at: a node only moves', async () => {
    const was = await a.project(p => JSON.stringify(p.root.nodes.logic.machine)); const p = await a.empty(); await m.move(...p); while (await zoom() > 0.36) { await m.wheel({ deltaY: 100 }); await a.wait(20); }
    await a.drag(head('water'), await a.at(`${node('logic')} .ab`)); assert.equal(await a.project(p => JSON.stringify(p.root.nodes.logic.machine)), was); await a.key(z, 'Control'); await a.button('Fit');
  });
  await step('the search: new things first, a film by its word', async () => {
    const first = async word => { await a.twice(await a.empty()); await a.page.keyboard.type(word); await a.wait(80); return a.text('.found button b'); };
    for (const [word, name] of [['block', 'New block'], ['puck', 'New puck UI'], ['film', 'VideoFile']]) { assert.equal(await first(word), name); await a.key('Escape'); }
    assert.equal(await first('channel'), 'New channel'); await a.page.keyboard.press('Enter'); await a.wait(100); assert.ok(await a.has('.dock .chc.sel')); await look('new-channel'); await a.key(z, 'Control'); await a.key('c');
  });
  await step('every drag is given up with Escape, and when its end is lost', async () => {
    await a.key('c'); await a.button('Fit'); const was = await doc(), n = await past(), v = await view(), empty = await a.empty();
    const drags = [['a node', head('quiz'), empty], ['a block to a state', head('water'), state('quiz')], ['a state', state('eve'), empty], ['an arrow', `${state('rest')} .tr`, empty], ['a wire', out(['logic', 'Strip']), empty], ['a wire taken off', into(['side', 'Picture']), empty], ['the view', empty, [empty[0] - 90, empty[1] - 60]], ['a channel', '.chc[data-channel="speed"] .grip', state('quiz')]];
    for (const [name, from, to] of drags) for (const how of ['Escape', 'blur']) {
      if (name.includes('arrow')) await a.move(state('rest'));
      await hold(from, to); if (how === 'Escape') { await a.page.keyboard.press('Delete'); await a.page.keyboard.press('s'); await a.page.keyboard.press('Escape'); } else await a.page.evaluate(() => { dispatchEvent(new Event('blur')); });
      await a.wait(40); await clean(); await m.up(); await a.wait(40);
      assert.equal(await doc(), was, `${name}, ${how}`); assert.equal(await past(), n, name); assert.equal(await view(), v, `${name}, ${how}: the view`); assert.equal(await a.text('.crumbs'), 'Autumn table', `${name}, ${how}: another pane`); assert.equal(await a.count('.pane'), 1);
    }
    await a.key('c');
  });
  await step('Escape in a number: the value and the place stay', async () => {
    await a.twice(head('eve')); const was = await doc(), p = await a.at(`${node('tl')} .num`); const text = await a.text(`${node('tl')} .num`), tried = () => a.page.evaluate(() => window.demo.sim.play.project.blocks.stones.graph.nodes.tl.set.Length), v = await tried(); await hold(p, [p[0] + 60, p[1]]); assert.notEqual(await a.text(`${node('tl')} .num`), text); assert.ok(await tried() > v, 'the piece already runs with it'); assert.equal(await doc(), was, 'nothing is kept yet'); await a.page.keyboard.press('Escape'); await m.up(); await a.wait(60);
    assert.equal(await doc(), was); assert.equal(await tried(), v); assert.match(await a.text('.crumbs'), /StonesEvening/);
  });
  await step('a wire pulled out of In, and out of Out', async () => {
    const was = await doc(), free = ['light', 'Hour'], n = await a.project(p => p.blocks.stones.inputs.length);
    await a.drag('.r.new[data-node="in"] .s', into(free)); assert.equal(await a.project(p => p.blocks.stones.inputs.length), n + 1, await toast()); assert.ok(await a.project(`p => p.blocks.stones.graph.wires.some(w => w.from[0] === 'in' && w.to[0] === '${free[0]}' && w.to[1] === '${free[1]}')`));
    await a.key(z, 'Control'); assert.equal(await doc(), was);
    await a.drag('.r.new[data-node="out"] .s', out(['light', 'Value'])); assert.deepEqual(await a.project(p => p.blocks.stones.outputs.at(-1)), { name: 'Value', kind: 'number' }, await toast()); await look('pulled-out');
    await a.key(z, 'Control'); assert.equal(await doc(), was); await a.key('Escape');
  });
  await step('others change the project meanwhile', async () => {
    const rename = name => a.page.evaluate(name => window.demo.edit([{ do: 'renameNode', graph: 'root', id: 'sea', name }]), name);
    await a.click(state('quiz')); const p = await a.at(field('Name')); await m.click(p[0], p[1], { count: 3 }); await a.page.keyboard.type('Ques'); await rename('Ocean'); await a.wait(60); await a.page.keyboard.type('tions'); await a.page.keyboard.press('Enter'); await a.wait(60);
    assert.equal(await a.project(p => p.root.nodes.logic.machine.states.quiz.name), 'Questions'); assert.equal(await a.project(p => p.root.nodes.sea.name), 'Ocean');
    const at = await a.project(p => p.root.nodes.quiz.at), q = await a.at(head('quiz')); await hold(q, [q[0], q[1] + 60]); await rename('Lake'); await a.wait(40); await m.up(); await a.wait(80);
    assert.equal(await a.project(p => p.root.nodes.sea.name), 'Lake'); assert.ok((await a.project(p => p.root.nodes.quiz.at))[1] > at[1] + 20); for (let i = 0; i < 4; i++) await a.key(z, 'Control');
  });
  await step('each place keeps its view', async () => {
    const e = await a.empty(); await a.drag(e, [e[0] - 70, e[1] - 40]); const v = await view(); await a.twice(head('eve')); assert.notEqual(await view(), v); await a.key('Escape'); assert.equal(await view(), v);
  });
  await step('a state goes left and up, the others stay', async () => {
    await a.button('Fit'); const was = await doc(), others = async () => [await rect(state('day')), await rect(state('quiz')), await rect(state('eve'))], before = await others(), p = await a.at(state('rest'));
    await a.drag(p, [p[0] - 110, p[1] - 130]); assert.deepEqual(await others(), before); await look('grown'); await a.key(z, 'Control'); assert.deepEqual(await others(), before); assert.equal(await doc(), was);
  });
  await step('the right button and sideways scrolling pan', async () => {
    const e = await a.empty(), v = async () => { const t = await a.page.evaluate(() => { const t = new DOMMatrix(document.querySelector('.world').style.transform); return [t.e, t.f, t.a]; }); return t; }, s = await v();
    await m.move(...e); await m.down({ button: 'right' }); await m.move(e[0] - 40, e[1] - 30, { steps: 4 }); await m.up({ button: 'right' }); await a.wait(40); const t = await v(); assert.deepEqual(t.map(Math.round), [s[0] - 40, s[1] - 30, s[2]].map(Math.round));
    await m.wheel({ deltaX: 30, deltaY: 10 }); await a.wait(40); assert.deepEqual((await v()).map(Math.round), [t[0] - 30, t[1] - 10, t[2]].map(Math.round)); await a.wait(600);
  });
  await step('two fingers zoom, one finger moves a state', async () => {
    const cdp = await a.page.createCDPSession(), touch = (type, ...l) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
    await a.button('Fit'); const e = await a.empty(), z0 = await zoom(), was = await doc();
    await touch('touchStart', e); await touch('touchStart', e, [e[0] + 40, e[1]]); for (let i = 1; i <= 5; i++) await touch('touchMove', [e[0] - i * 6, e[1]], [e[0] + 40 + i * 6, e[1]]); await touch('touchEnd'); await a.wait(60);
    assert.ok(await zoom() > z0 * 1.8, `${z0} ${await zoom()}`); assert.equal(await doc(), was); await a.button('Fit');
    const s = await a.at(state('eve')); await touch('touchStart', s); for (let i = 1; i <= 5; i++) await touch('touchMove', [s[0], s[1] + i * 8]); await touch('touchEnd'); await a.wait(80);
    assert.ok(await a.project(p => p.root.nodes.logic.machine.states.eve.at[1]) > JSON.parse(was).root.nodes.logic.machine.states.eve.at[1] + 20); await a.key(z, 'Control'); assert.equal(await doc(), was); await cdp.detach();
  });
  await step('the view goes on at its edge', async () => {
    await a.button('Fit'); const c = await rect('.cv'), v = await view(), x0 = await a.project(p => p.root.nodes.quiz.at[0]); await hold(head('quiz'), [c[0] + c[2] - 6, c[1] + c[3] / 2]); await a.wait(500); assert.notEqual(await view(), v);
    const n = await rect(node('quiz')); assert.ok(n[0] < c[0] + c[2] && n[0] + n[2] > c[0] + c[2] - 40, 'the node stays under the hand'); await m.up(); await a.wait(80); assert.ok(await a.project(p => p.root.nodes.quiz.at[0]) > x0 + 500); await a.key(z, 'Control'); await a.button('Fit');
  });
  await step('the window changes its size during a drag', async () => {
    const q = await a.at(head('quiz')), to = [q[0] + 30, q[1] + 50]; await hold(q, to); const before = await rect(node('quiz')); await a.page.setViewport({ width: w - 120, height: h - 60 }); await a.wait(150); assert.deepEqual(await rect(node('quiz')), before);
    await m.up(); await a.wait(80); const after = await rect(node('quiz')); assert.ok(Math.abs(after[0] - before[0]) < 9 && Math.abs(after[1] - before[1]) < 9); await a.key(z, 'Control'); await a.page.setViewport({ width: w, height: h }); await a.wait(150); await a.button('Fit');
  });
  await step('one step to undo for each thing', async () => {
    const n = await past(), nudge = async id => { await a.click(head(id)); await a.key('ArrowDown'); await a.key('ArrowDown'); }; await nudge('water'); await nudge('quiz'); assert.equal(await past(), n + 2);
    await a.wait(1100); await a.key('ArrowDown'); assert.equal(await past(), n + 3); for (let i = 0; i < 3; i++) await a.key(z, 'Control'); assert.equal(await past(), n);
  });
  await step('two colours, two steps', async () => {
    // The picker of the system cannot be driven: what it tells the page is played instead.
    const tint = hex => a.page.$eval(field('First value'), (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, hex), start = () => a.project(p => Object.values(p.channels).find(c => c.name === 'new/value 1').start), n = await past();
    await a.rail('Channels'); await a.button('+ New channel'); await a.choose(field('Kind'), 'colour'); const id = await a.page.evaluate(() => document.querySelector('.chr.sel').dataset.channel), k = await past();
    await tint('#ff0000'); await tint('#ff8800'); await a.wait(40); assert.equal(await past(), k + 1, 'one pick, however long the hand looks for it');
    await a.click('.chr[data-channel="speed"] .name'); await a.click(`.chr[data-channel="${id}"] .name`); await tint('#0000ff'); await a.wait(40); assert.equal(await past(), k + 2); assert.equal((await start()).b, 1);
    // The first value of two channels, with the keys.
    for (const c of ['speed', 'score']) { await a.click(`.chr[data-channel="${c}"] .name`); await a.page.focus(field('First value')); await a.key('ArrowUp'); await a.key('ArrowUp'); } assert.equal(await past(), k + 4);
    while (await past() > n) await a.key(z, 'Control'); await a.click('.rail button', 0);
  });
  await step('a film dropped on a block goes into it', async () => {
    const n = await a.project(p => p.blocks.quiz.inputs.length), was = await doc(), at = await a.project(p => p.root.nodes.sea.at); await all();
    await a.drag(head('sea'), head('quiz'), () => look('over-a-block')); assert.equal(await a.project(p => p.blocks.quiz.inputs.length), n + 1, await toast()); assert.ok(await a.project(p => p.root.wires.some(w => w.from[0] === 'sea' && w.to[0] === 'quiz'))); assert.deepEqual(await a.project(p => p.root.nodes.sea.at), at);
    await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('a screen takes a free output and its name', async () => {
    const was = await past(); await a.click(head('side')); await a.key('Delete'); await a.twice(await a.empty()); await a.page.keyboard.type('screen'); await a.wait(80); await a.page.keyboard.press('Enter'); await a.wait(100);
    assert.equal(await a.text('.n.sel .nm'), 'SideScreen'); await a.choose(field('Output'), await a.project(p => p.root.nodes.wall.set.Output)); assert.equal(await a.text('.n.sel .nm'), 'Wall'); while (await past() > was) await a.key(z, 'Control');
  });
  await step('a block used once has one name', async () => {
    await a.button('Fit'); await a.click(head('quiz')); await a.type(field('Name'), 'Questions'); assert.equal(await a.project(p => p.blocks.quiz.name), 'Questions'); assert.equal(await a.text(head('quiz')), 'Questions'); await a.key(z, 'Control');
    await a.click(head('day')); await a.type(field('Name'), 'Morning'); assert.equal(await a.project(p => p.blocks.stones.name), 'Stones'); assert.equal(await a.text(head('day')), 'Morning'); await a.key(z, 'Control');
  });
  await step('a new channel where one is chosen', async () => {
    const was = await doc(), n = await a.project(p => Object.keys(p.channels).length); await a.click(state('quiz')); await a.button('+ Set a channel', '.insp'); await a.choose('.insp .line [aria-label="Channel"]', '+');
    assert.equal(await a.project(p => Object.keys(p.channels).length), n + 1); assert.match(await a.text(state('quiz')), /value 1 = 0.5/); await look('new-channel-in-a-state'); await a.key(z, 'Control'); assert.equal(await a.project(p => Object.keys(p.channels).length), n); await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('an event lights its wire, also outside its part', async () => { await a.click('.table .go', 0); await until('the wire at the project', () => a.has('path.fl[data-from="puck.Start"]'), 600); await until('when it was', async () => /now|ago/.test(await a.text(`${node('puck')}`) + await a.text('.insp')) || a.has('path.fl'), 700); });
  await step('the second puck fits on the table', async () => {
    await a.click('.sim .puck', 1); await a.wait(500); const t = await rect('.sim .table'), l = await a.page.evaluate(() => [...document.querySelectorAll('.table .go')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })); assert.ok(l.length > 2);
    for (const r of l) assert.ok(r[0] >= t[0] && r[1] >= t[1] && r[2] <= t[0] + t[2] && r[3] <= t[1] + t[3], `cut: ${r} in ${t}`);
  });
  // ── the second review ──
  const cut = () => a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(); return [...document.querySelectorAll('.cv .world > .n')].filter(e => { const r = e.getBoundingClientRect(); return r.left < c.left || r.right > c.right || r.top < c.top || r.bottom > c.bottom; }).length; });
  /** The smallest text one sees on the canvas, in pixels of the screen. */
  const smallest = () => a.page.evaluate(() => { const z = new DOMMatrix(getComputedStyle(document.querySelector('.world')).transform).a; return Math.min(...[...document.querySelectorAll('.world :is(.nm, .k, .v, em, .num, .kd, small, b, .sec, .lb, .lb i, .go, .pl button, .sign)')].filter(e => { const s = getComputedStyle(e); return e.textContent && !e.matches('.sign') && e.getClientRects().length && s.visibility !== 'hidden'; }).map(e => parseFloat(getComputedStyle(e).fontSize) * z)); });
  await step('Fit shows everything, again: it can be read', async () => {
    const e = await a.empty(); await a.drag(e, [e[0] + 90, e[1] - 60]); await a.button('Fit'); assert.equal(await cut(), 0); assert.ok(await smallest() >= 9.9, `${await smallest()}`); await look('names');
    await a.button('Fit'); assert.ok(await zoom() >= 0.769, 'to read'); assert.ok(await smallest() >= 9.9, `${await smallest()}`); await a.button('Fit'); assert.equal(await cut(), 0);
    // A message, or a wire under the hand, between the two: it is still the second time.
    await a.click(head('switch')); await a.button('Fit'); await a.page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'x'); document.querySelector('.ixc').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await a.wait(80); assert.ok(await toast()); await a.button('Fit'); assert.ok(await zoom() >= 0.769, 'to read, with a message in between'); await a.button('Fit'); await a.key('Escape');
    // A panel in between: all is shown again, not less.
    await a.key('c'); await a.wait(120); await a.button('Fit'); assert.equal(await cut(), 0); await a.key('c'); await a.wait(120); await a.button('Fit'); assert.equal(await cut(), 0);
  });
  await step('a film that is moved does not feed its block again', async () => {
    const f = () => a.project(p => JSON.stringify([p.root.wires, p.blocks.stones.inputs])), was = await f(), at = await a.project(p => p.root.nodes.dunes.at), n = await past(); await all();
    await a.drag(head('dunes'), head('day')); assert.equal(await f(), was); assert.notDeepEqual(await a.project(p => p.root.nodes.dunes.at), at); assert.equal(await past(), n + 1); await a.key(z, 'Control');
    const said = await a.drag(head('forest'), head('day'), async () => { await look('over-stones'); return a.text('.hint'); }); assert.equal(said, 'Stones will have a new input: Film'); assert.equal(await toast(), 'Stones has a new input: Film, also on StonesEvening'); await look('over-told'); await a.key(z, 'Control'); assert.equal(await f(), was);
  });
  await step('a wire pulled off and let go on a node is removed', async () => {
    const was = await doc(), blocks = await a.project(p => JSON.stringify(p.blocks)), n = await a.project(p => p.root.wires.length); assert.equal(await a.drag(into(['wall', 'Picture']), head('quiz'), () => a.text('.hint')), 'Let go: the wire is removed');
    assert.equal(await a.project(p => p.root.wires.length), n - 1); assert.equal(await a.project(p => JSON.stringify(p.blocks)), blocks); await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('several wires into one input: each is added, once, and taken away alone', async () => {
    const n = await past(), there = () => a.project(p => p.root.wires.filter(w => w.to[0] === 'table' && w.to[1] === 'Puck UI').map(w => w.from.join('.')).sort()), was = await there(), pin = into(['table', 'Puck UI']); await a.button('Fit'); await a.wait(100); assert.equal(was.length, 1);
    await a.drag(out(['logic', 'Wall']), pin); assert.deepEqual(await there(), [...was, 'logic.Wall'].sort(), await toast()); assert.equal(await past(), n + 1); await a.drag(out(['logic', 'Wall']), pin); assert.equal((await there()).length, 2); assert.equal(await past(), n + 1, 'the same again is nothing');
    assert.equal(await a.page.evaluate(() => [...document.querySelectorAll('[data-wire]')].filter(e => JSON.parse(e.dataset.wire)[1].join() === 'table,Puck UI').length >= 2), true); const e = await a.empty(); await a.drag(pin, e); assert.deepEqual(await there(), was, 'only that one'); assert.equal(await past(), n + 2); await a.key('z', 'Control'); await a.key('z', 'Control');
  });
  await step('a wire let go outside says so', async () => {
    const was = await doc(); await a.drag(out(['switch', 'Left']), [w - 100, 300]); assert.match(await toast(), /outside the canvas: no wire/); await a.drag(into(['wall', 'Picture']), [w - 100, 300]); assert.match(await toast(), /stays where it was/); assert.equal(await doc(), was); await a.click('.toast');
  });
  await step('a film finds a Timeline, also before a screen', async () => {
    const was = await doc(), n = await nodes(), k = await past(); await a.drag(out(['sea', 'Film']), await a.empty()); assert.match(await a.text('.found button'), /^Timeline/); await look('film-offers'); await a.key('Escape');
    const said = await a.drag(out(['sea', 'Film']), into(['wall', 'Picture']), async () => { await look('over-a-screen'); return a.text('.hint'); }); assert.match(said, /needs a Timeline before a screen/);
    assert.equal(await nodes(), n + 1); assert.equal(await past(), k + 1); assert.match(await toast(), /Timeline/); assert.ok(await a.project(p => { const w = p.root.wires.find(w => w.to[0] === 'wall'); return p.root.nodes[w.from[0]].use === 'artlux/timeline@1' && p.root.wires.some(x => x.from[0] === 'sea' && x.to[0] === w.from[0]); }));
    await a.key(z, 'Control'); assert.equal(await doc(), was); await all(); await a.drag(head('sea'), head('side')); assert.equal(await nodes(), n + 1); await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('somebody edits during a number drag: one step, and Escape leaves theirs', async () => {
    await a.twice(head('eve')); const len = () => a.project(p => p.blocks.stones.graph.nodes.tl.set.Length), other = name => a.page.evaluate(name => window.demo.edit([{ do: 'renameNode', graph: 'root', id: 'sea', name }]), name), l0 = await len(), n = await past(), p = await a.at(`${node('tl')} .num`);
    for (const [how, name] of [['Escape', 'One'], ['up', 'Two']]) {
      await m.move(...p); await m.down(); await m.move(p[0] + 40, p[1], { steps: 3 }); await other(name); await a.wait(40); await m.move(p[0] + 80, p[1], { steps: 3 }); if (how === 'Escape') await a.page.keyboard.press('Escape'); await m.up(); await a.wait(80);
      assert.equal(await a.project(p => p.root.nodes.sea.name), name); if (how === 'Escape') { assert.equal(await len(), l0); assert.equal(await past(), n + 1); }
    }
    assert.notEqual(await len(), l0); assert.equal(await past(), n + 3); await a.key(z, 'Control'); assert.equal(await len(), l0); assert.equal(await a.project(p => p.root.nodes.sea.name), 'Two'); await a.key(z, 'Control'); await a.key(z, 'Control'); await a.key('Escape');
  });
  await step('a panel moves nothing', async () => {
    await all(); const at = async () => [await zoom(), ...await rect(node('switch'))], was = await at(); for (const k of ['t', 't', 'c', 'c', 'i', 'i']) { await a.key(k); await a.wait(120); assert.deepEqual(await at(), was, k); }
  });
  await step('a block that is replaced has room, and one is told', async () => {
    const was = await doc(); await all(); await a.drag(head('quiz'), state('day'), async () => { assert.ok(Number(await a.page.evaluate(() => getComputedStyle(document.querySelector('[data-n=quiz]')).opacity)) < 0.5); assert.match(await a.text('.hint'), /will play Quiz/); await look('over-see-through'); });
    assert.equal(await toast(), 'Stones is not played by any state any more'); await look('replaced'); await a.key(z, 'Control'); assert.equal(await doc(), was);
  });
  await step('a problem is on its thing', async () => {
    await a.button('Fit');
    // A wall without output is the simplest mistake the document accepts.
    await a.twice(await a.empty()); await a.page.keyboard.type('screen'); await a.wait(80); await a.page.keyboard.press('Enter'); await a.wait(120);
    assert.ok(await a.count('.world > .n .sign') > 0, JSON.stringify(await a.project((p, d) => d.problems.map(x => x.text))));
    assert.ok(await a.has('.insp .problems')); await a.key('Escape'); assert.ok(await a.has('.insp .problem')); await a.click('.insp .problem'); assert.ok(await a.has('.insp .problems'));
  });
  await step('back to the beginning', async () => {
    for (let i = await past(); i > 0; i--) await a.key(z, 'Control');
    assert.equal(await past(), 0); assert.equal(await nodes(), 14); assert.ok(await a.page.evaluate(() => [...document.querySelectorAll('.top button')].find(b => b.textContent === 'Undo').disabled));
  });
  await step('the order is told only between rivals', async () => {
    assert.equal(await a.text(`${arrow('a2')} i`), '2'); assert.match(await a.page.$eval(arrow('a1'), e => e.title), /looked at first/); assert.equal(await a.has(`${arrow('a3')} i`), false);
    await a.click(arrow('a2')); assert.match(await a.text('.insp'), /Order2 of 2/); await a.type(field('Word'), 'other'); await a.wait(80);
    assert.equal(await a.count(`${node('logic')} .lb i`), 0); assert.doesNotMatch(await a.text('.insp'), /Order/); await a.key(z, 'Control'); await a.key('Escape');
  });
  await step('a new arrow fades, and its fade is one step', async () => {
    const last = () => a.project(p => p.root.nodes.logic.machine.arrows.at(-1)); await a.drag(`${state('day')} .tr`, state('rest'));
    {
      assert.equal((await last()).fade, 500); assert.equal(await a.text(field('Fade')), '0.50 s'); const n = await past(), q = await a.at(field('Fade'));
      await a.drag(q, [q[0] + 60, q[1]]); assert.ok((await last()).fade > 700); assert.equal(await past(), n + 1); await look('fade');
      await a.twice(field('Fade')); await a.page.keyboard.type('0'); await a.page.keyboard.press('Enter'); await a.wait(80); assert.ok(!(await last()).fade); assert.match(await a.text('.insp'), /a cut/); await a.key(z, 'Control'); await a.key(z, 'Control');
    }
    await a.key(z, 'Control'); await a.key('Escape');
  });
  await step('a button on no page is on every page', async () => {
    const id = await a.project(p => Object.keys(p.pucks)[0]); assert.ok(id); await a.key('f'); await a.twice(head('puck')); await a.click(head('start'));
    await a.choose(field('On Page'), ''); assert.equal(await a.page.$eval(field('On Page'), e => e.selectedOptions[0].textContent), 'every page'); await look('every-page');
    await a.key(z, 'Control'); await a.key('Escape'); await a.key('Escape'); await a.key('Escape');
  });
  await step('the view: wheel and hand', async () => {
    await m.move(...await a.empty()); await m.wheel({ deltaY: 200 }); await a.wait(60); await a.button('Fit'); const p = await a.empty(), z0 = await zoom(); await a.move(p); await a.page.mouse.wheel({ deltaY: -400 }); await a.wait(60); assert.ok(await zoom() > z0 * 1.2);
    await a.button('Fit'); assert.ok(Math.abs(await zoom() - z0) < 0.01); assert.equal(await past(), 0);
  });
  await a.page.close();
  return steps.length;
}

/** A new project: how to begin. */
async function begin(b, w, h) {
  const a = await open(b, w, h, '?empty'), past = () => a.project((p, d) => d.history.past.length), ids = () => a.project(p => Object.keys(p.root.nodes).sort().join()), said = () => a.text('.empty');
  const start = i => `[data-start="${i}"]`, view = () => a.page.evaluate(() => getComputedStyle(document.querySelector('.world')).transform), shot = async n => { assert.deepEqual(await a.page.evaluate(looks), [], n); if (shots) await a.shot(path.join(shots, `${w}-empty-${n}.png`)); };
  const middle = () => a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(), l = [...document.querySelectorAll('.empty > *')].map(e => e.getBoundingClientRect()); return Math.abs((l[0].top + l.at(-1).bottom) / 2 - (c.top + c.bottom) / 2); });
  assert.equal(await said(), 'Nothing here yet. Start with:A film on the wallAn empty blockor double-click to add a node'); assert.ok(await middle() < 3); await shot('starts');
  // The words let everything through, and a drag that begins on a button moves the view.
  const word = await a.at('.empty p'); assert.ok(await a.page.evaluate(([x, y]) => document.elementFromPoint(x, y).matches('.cv'), word));
  const v = await view(), p = await a.at(start(0)); await a.drag(p, [p[0] + 12, p[1] + 5]); assert.notEqual(await view(), v); assert.equal(await past(), 0, 'a drag starts nothing');
  await a.click(start(0)); assert.equal(await ids(), 'film,timeline,wall'); assert.equal(await past(), 1, 'one step'); assert.equal(await said(), null);
  assert.ok(await a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(); return [...document.querySelectorAll('.world > .n')].every(e => { const r = e.getBoundingClientRect(); return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom; }); }), 'all is seen'); await shot('begun');
  await a.key('z', 'Control'); assert.equal(await ids(), ''); assert.match(await said(), /^Nothing here yet/); assert.equal(await past(), 0); await a.button('Redo'); assert.equal(await ids(), 'film,timeline,wall'); await a.key('z', 'Control');
  // Twice by mistake, then by the keyboard, and again when only its nodes were removed.
  await a.twice(start(1)); assert.equal(await ids(), 'one'); assert.equal(await past(), 1); assert.equal(await a.has('.add'), false); assert.equal(await a.text('.crumbs'), 'Empty');
  await a.click(head('one')); await a.key('Delete'); assert.equal(await ids(), ''); await a.page.focus(start(1)); await a.key('Enter'); assert.equal(await ids(), 'one');
  await a.wait(700); await a.twice(head('one')); assert.equal(await said(), 'Double-click to add a node'); assert.equal(await a.count('.empty button'), 0); assert.ok(await middle() < 3); await shot('block');
  // A wire let go on the words is let go on the canvas.
  await a.drag('.r.new[data-node="in"] .s', '.empty p'); assert.match(await a.text('.toast'), /Let it go on a pin/); await a.click('.toast');
  await a.twice(await a.at('.empty p')); assert.ok(await a.has('.add')); await a.page.keyboard.type('smooth'); await a.wait(80); await a.page.keyboard.press('Enter'); await a.wait(120); assert.equal(await said(), null, 'a node is there');
  assert.deepEqual(a.errors, []); await a.page.close();
  const q = await open(b, w, h, '?empty=plain'); assert.equal(await q.text('.empty'), 'Double-click to add a node');
  assert.deepEqual(q.errors, []); await q.page.close();
}

/** The outputs: the page, one output in the inspector, the dock, and the real room that answers. */
async function outputs(b, w, h) {
  const a = await open(b, w, h), steps = [], z = 'z', past = () => a.project((p, d) => d.history.past.length), outs = () => a.project(p => p.room.outputs), toast = () => a.text('.toast');
  const card = id => `[data-output="${id}"]`, st = id => a.text(`${card(id)} .state`), place = id => a.page.evaluate(id => window.room.side.places[id], id), asked = k => a.page.evaluate(k => window.room.asked.filter(x => x[0] === k), k), put = (f, v) => a.page.evaluate(([f, v]) => window.room[f](v), [f, v]);
  const go = name => a.page.evaluate(n => [...document.querySelectorAll('.rail button')].find(x => x.textContent === n).click(), name).then(() => a.wait(120));
  const step = async (name, f) => {
    try { await f(); const bad = await a.page.evaluate(looks); assert.deepEqual(bad, []); assert.deepEqual(a.errors, []); } catch (e) { if (shots) await a.shot(path.join(shots, `${w}-outputs-FAILED.png`)); e.message = `${w}x${h}, outputs, ${name}: ${e.message}`; throw e; }
    steps.push(name); if (shots) await a.shot(path.join(shots, `${w}-outputs-${String(steps.length).padStart(2, '0')}-${name.replace(/[^a-z]+/gi, '-')}.png`));
  };
  const pick = id => a.click(`${card(id)} .name`), own = id => a.click(`${card(id)} .t-out`), full = (id, n) => a.click(`${card(id)} .t-full`).then(() => a.click(`${card(id)} .menu button:nth-child(${n})`));

  await step('at rest', async () => {
    await go('Outputs');
    assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.rail button')].map(e => e.textContent)), ['Canvas', 'Tree', 'Controls', 'Logic', 'Channels', 'Table', 'Outputs', 'Timeline', 'Learn']);
    const [words, controls] = await a.page.evaluate(() => { const p = document.querySelector('.outs'), seen = [...p.querySelectorAll('button, select, input')].filter(e => !e.closest('.ixp') && e.getClientRects().length); return [[...p.querySelectorAll('.does, .bar')].filter(e => !e.closest('.ixp')).map(e => e.innerText).join(' ').split(/\s+/).filter(x => /\w/.test(x)).length, seen.length]; });
    assert.ok(words <= 20 && controls <= 18, `${words} words, ${controls} controls`);
    assert.deepEqual([await st('wall'), await st('side'), await st('strip'), await st('table')], [null, null, null, null]); assert.equal(await a.has('.sw.on'), false); assert.equal(await past(), 0);
    // The colours of the strip are those of the piece.
    const same = () => a.page.evaluate(() => { const c = document.querySelector('canvas.lights'), x = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), d = (x.drawImage(c, 0, 0), [...x.getImageData(0, 0, 1, 1).data]).slice(0, 3), s = window.demo.sim.out.room.strips.strip.slice(0, 3); return c.width === 120 && d.every((v, i) => Math.abs(v - s[i]) < 12); });
    let n = 0; for (let i = 0; i < 20; i++) { if (await same()) n++; await a.wait(30); } assert.ok(n > 10, `${n} of 20`);
  });
  await step('a film is named once, on the screen it plays on', async () => {
    await a.page.evaluate(() => window.demo.sim.hands.push({ t: performance.now() - window.demo.sim.from, kind: 'go', machine: '0/logic', state: 'day' }));
    for (let i = 0; i < 40 && !/mp4/.test(await a.text(`${card('wall')} .says`) ?? ''); i++) await a.wait(50);
    assert.match(await a.text(`${card('wall')} .says`), /\.mp4/);
  });
  await step('a window opens, and what the hand of the author does to it is shown', async () => {
    await a.click(`${card('wall')} .name`); assert.equal(await a.page.evaluate(() => document.querySelector('.insp [aria-label="Name"]').value), 'Wall');
    await own('wall'); assert.equal(await st('wall'), 'window'); assert.equal(await a.text('.insp .now'), '960 × 540'); assert.equal((await asked('live')).length, 0, 'nobody is asked for a window');
    await put('setPlaces', { wall: { open: true, as: 'window', x: 10, y: 20, width: 1280, height: 720 } }); await a.wait(80); assert.equal(await a.text('.insp .now'), '1280 × 720');
    await a.button('Half', '.insp'); assert.deepEqual(await place('wall'), { open: true, as: 'window', x: 10, y: 20, width: 960, height: 540 }, 'it stays where it is');
    await a.button('Real size', '.insp'); assert.equal((await place('wall')).width, 1920);
    await a.button('To front', '.insp'); assert.deepEqual(await asked('front'), [['front', 'wall']]); await a.button('Identify', '.insp'); assert.deepEqual(await asked('identify'), [['identify', 'wall']]);
    // Closed from its own title bar.
    await put('setPlaces', { wall: { open: false, as: 'window', x: 10, y: 20, width: 1920, height: 1080 } }); await a.wait(80); assert.equal(await st('wall'), null); assert.equal(await a.has('.win > .bar .sign'), false); assert.doesNotMatch(await a.text('.insp'), /Real size|Half|Identify/, 'closed, it has no size');
    await own('wall'); assert.deepEqual(await place('wall'), { open: true, as: 'window', x: 10, y: 20, width: 1920, height: 1080 }, 'as it was'); assert.equal(await past(), 0, 'nothing of it is in the project');
  });
  await step('full screen on a display, which waits for a yes', async () => {
    await a.click(`${card('side')} .t-full`); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.menu button')].map(e => e.firstChild.data)), ['Dell', 'Epson'], 'the table is not offered'); await a.key('Escape'); assert.equal(await a.has('.menu'), false); await full('side', 2); assert.deepEqual(await place('side'), { open: true, as: 'full', display: 'd2' }); assert.equal(await st('side'), 'not sent yet · Epson'); assert.match(await toast(), /Send to the room/); await a.click('.toast');
    await a.click(`${card('side')} .name`); assert.doesNotMatch(await a.text('.insp'), /To front/, 'only a window has others over it'); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.insp [aria-label="Display"] option')].map(o => o.textContent)), ['Dell (this app)', 'Epson'], 'the table is not offered');
    await a.button('Make it 1920 × 1200', '.insp'); assert.equal((await outs()).side.height, 1200); assert.equal(await past(), 1); await a.key(z, 'Control');
  });
  await step('one display shows one screen', async () => {
    await a.click(`${card('wall')} .name`); await full('wall', 2); assert.deepEqual(await place('wall'), { open: true, as: 'full', display: 'd2' });
    assert.deepEqual(await place('side'), { open: false, as: 'full', display: 'd2' }); assert.match(await toast(), /SideScreen is closed.*Send to the room/); await a.click('.toast');
  });
  await step('over the app: it asks, and it says how to come back', async () => {
    const ask = () => a.choose(field('Display'), 'd1'); await ask(); assert.equal((await place('wall')).display, 'd2', 'not yet'); assert.match(await a.text('.over-app'), /Escape/);
    assert.equal(await a.page.evaluate(() => document.activeElement.textContent), 'Not now'); await a.key('Escape'); assert.equal(await a.has('.over-app'), false); assert.match(await a.text('.crumbs'), /Outputs/, 'still here'); assert.equal((await place('wall')).display, 'd2');
    await ask(); await a.button('Cover it', '.insp'); assert.equal(await st('wall'), 'full screen · Dell'); assert.equal(await a.page.evaluate(() => window.room.shown('wall')), true, 'without the switch');
    await own('wall'); assert.equal(await st('wall'), 'window');
    await full('wall', 1); assert.match(await a.text(`${card('wall')} .ask`), /Escape/); await a.key('Escape'); assert.equal(await a.has('.ask'), false); assert.equal(await st('wall'), 'window');
  });
  await step('a display that is gone', async () => {
    await put('setPlaces', { wall: { open: true, as: 'full', display: 'd9' } }); await a.wait(80); assert.equal(await st('wall'), 'missing'); assert.equal(await a.page.evaluate(() => document.querySelector('.insp [aria-label="Display"]').selectedOptions[0].textContent), 'not there'); await a.button('Identify', '.insp'); assert.match(await toast(), /display is not there/); await a.click('.toast');
    await put('setPlaces', { wall: { open: true, as: 'full', display: 'd3' } }); await a.wait(80); assert.equal(await st('wall'), 'not possible · Touch table'); await a.button('Identify', '.insp'); assert.match(await toast(), /the one of the table/); await a.click('.toast');
    await put('setPlaces', { side: { open: true, as: 'full', display: 'd2' } }); await a.wait(80);
  });
  await step('send to the room is asked, blackout is not', async () => {
    await a.click('.send .sw'); assert.match(await a.text('.ask'), /SideScreen Epson.*Strip 127\.0\.0\.1/); assert.equal((await asked('live')).length, 0);
    await a.click(`${card('table')} .name`); assert.equal(await a.has('.ask'), false, 'a click elsewhere is a no'); await a.page.focus('.send .sw'); await a.key('Enter'); assert.equal(await a.has('.ask'), true); await a.key('Escape'); assert.equal(await a.has('.ask'), false); assert.match(await a.text('.crumbs'), /Outputs/); assert.equal(await a.page.evaluate(() => document.activeElement.textContent), 'Send to the room', 'the keys are back'); assert.equal((await asked('live')).length, 0);
    await a.click('.send .sw'); await a.button('Not now', '.ask'); assert.equal((await asked('live')).length, 0); await a.click('.send .sw'); await a.button('Send', '.ask'); assert.deepEqual(await asked('live'), [['live', true]]);
    assert.equal(await st('side'), 'full screen · Epson'); assert.equal(await st('strip'), 'sending');
    await a.button('Blackout'); assert.equal(await st('side'), 'dark · Epson'); assert.equal(await st('strip'), 'dark'); await a.button('Blackout'); assert.equal(await st('strip'), 'sending');
  });
  await step('the colour test finds the order', async () => {
    await a.click(`${card('strip')} .name`); await a.button('Test the colours'); assert.deepEqual((await asked('light')).at(-1), ['light', 'strip', [1, 0, 0]]);
    await a.button('Green', '.test'); assert.deepEqual((await asked('light')).at(-1), ['light', 'strip', [0, 1, 0]]); await a.button('Red', '.test');
    assert.equal((await outs()).strip.order, 'grb'); assert.equal(await past(), 1); assert.match(await a.text('.test'), /right/); assert.deepEqual((await asked('light')).at(-1), ['light', 'strip', null], 'the piece has it back');
    await a.button('Test the colours'); await a.button('Red', '.test'); await a.button('Blue', '.test'); assert.match(await a.text('.test'), /right/); assert.equal((await outs()).strip.order, 'brg'); await a.button('Test the colours'); await a.button('Red', '.test'); await a.button('Red', '.test'); assert.match(await a.text('.test'), /Twice/); assert.equal((await outs()).strip.order, 'brg');
    await a.button('Test the colours'); await a.click(`${card('table')} .name`); assert.deepEqual((await asked('light')).at(-1), ['light', 'strip', null], 'leaving ends it'); await a.key(z, 'Control'); await a.key(z, 'Control'); assert.equal((await outs()).strip.order, 'rgb');
  });
  await step('a strip: address, channels, and more', async () => {
    await a.click(`${card('strip')} .name`); await a.type(field('Address'), 'box'); assert.match(await a.text('.insp'), /four numbers/); await a.key(z, 'Control');
    await a.click('.insp summary'); assert.equal(await a.page.evaluate(() => document.querySelector('.insp [aria-label="Order of the colours"]').value), 'rgb');
    await a.choose(field('Protocol'), 'sacn'); assert.deepEqual([(await outs()).strip.protocol, (await outs()).strip.universe], ['sacn', 1]); await a.key(z, 'Control'); assert.equal(await past(), 0);
  });
  await step('the row of lights has its real colours, in every order', async () => {
    await a.page.evaluate(() => { const o = window.demo.project.room.outputs.strip; window.demo.edit([{ do: 'disconnect', graph: 'root', from: ['logic', 'Strip'], to: ['strip', 'Colour'] }, { do: 'setInput', graph: 'root', id: 'strip', name: 'Colour', input: { value: { r: 1, g: 0.5, b: 0 } } }, { do: 'setOutput', id: 'strip', output: { ...o, order: 'bgr' } }]); }); await a.wait(250);
    const [r, g, b] = await a.page.evaluate(() => { const x = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }); x.drawImage(document.querySelector('canvas.lights'), 0, 0); return [...x.getImageData(0, 0, 1, 1).data]; }); assert.ok(r === 255 && g > 30 && g < 200 && b === 0, `${[r, g, b]}`);
    await a.key(z, 'Control'); assert.equal(await past(), 0);
  });
  await step('a new strip comes with its node, after the last one', async () => {
    await a.button('+ Strip'); const o = await outs(); assert.deepEqual([o.strip1?.name ?? Object.values(o).at(-1).name, Object.keys(o).length], ['LEDStrip', 5]);
    const id = Object.keys(o).find(k => !['table', 'wall', 'side', 'strip'].includes(k)), s = o[id]; assert.deepEqual([s.host, s.universe, s.channel, s.count], ['127.0.0.1', 0, 361, 60]);
    assert.equal(await past(), 1, 'one step'); assert.match(await toast(), /on the canvas/); await a.click('.toast'); assert.equal(await a.text(`${card(id)} .quiet`), 'not wired'); assert.equal(await a.has('.win > .bar .sign'), false, 'no error');
    await a.click(`${card(id)} .quiet`); assert.ok(await a.has('.cv')); assert.equal(await a.page.evaluate(() => document.querySelectorAll('.world > .n.sel').length), 1); assert.match(await a.text('.insp'), /In the room/);
    await a.key(z, 'Control'); assert.equal(Object.keys(await outs()).length, 4); assert.equal(await past(), 0); await go('Outputs');
  });
  await step('a name goes to its node too, a size is one step', async () => {
    await a.button('+ Screen'); await a.click('.toast'); await a.type(field('Name'), 'Back'); const p = await a.project(p => [Object.values(p.room.outputs).map(o => o.name), Object.values(p.root.nodes).map(n => n.name)]); assert.ok(p[0].includes('Back') && p[1].includes('Back')); assert.equal(await past(), 2);
    const q = await a.at(field('Width')); await a.drag(q, [q[0] + 30, q[1]]); assert.equal(await past(), 3); assert.ok(Object.values(await outs()).find(o => o.name === 'Back').width > 1920);
  });
  await step('an output that a node uses goes with it, after a question', async () => {
    await a.button('Remove', '.insp'); assert.match(await a.text('.insp'), /Back on the canvas uses it/); await a.button('Keep', '.insp'); assert.equal(Object.keys(await outs()).length, 5);
    await a.button('Remove', '.insp'); await a.button('Remove both', '.insp'); assert.equal(Object.keys(await outs()).length, 4); assert.ok(!(await a.project(p => Object.values(p.root.nodes).map(n => n.name))).includes('Back')); assert.equal(await past(), 4);
    for (let i = 0; i < 4; i++) await a.key(z, 'Control'); assert.equal(await past(), 0);
    await a.click(`${card('wall')} .name`); await a.key('Delete'); assert.equal(Object.keys(await outs()).length, 4); assert.ok(await toast(), 'refused, and says why'); await a.click('.toast');
  });
  await step('docked in the canvas, with the channels', async () => {
    await a.button('Dock in the canvas'); assert.ok(await a.has('.cv')); assert.ok(await a.has(`.dock ${card('wall')}`)); await a.button('Channels', '.dock header'); assert.ok(await a.has('.dock .chc')); await a.key('o'); assert.ok(await a.has(`.dock ${card('wall')}`)); await a.key('o'); assert.equal(await a.has('.dock'), false);
    await a.key('c'); assert.ok(await a.has('.dock .chc')); await a.key('o'); assert.ok(await a.has(`.dock ${card('wall')}`));
  });
  await step('the same on its node, and a new output from there', async () => {
    await a.click(head('side')); await a.button('Close', '.insp'); assert.equal((await place('side')).open, false); assert.match(await a.text('.insp .state'), /closed/);
    await a.choose(field('Output'), '+'); assert.equal(Object.keys(await outs()).length, 5); assert.equal(await past(), 1); const n = await a.project(p => p.root.nodes.side); assert.equal(n.set.Output in (await outs()), true); assert.equal((await outs())[n.set.Output].name, n.name); await a.key(z, 'Control'); await a.key('o');
  });
  await step('a transform is three rows', async () => {
    await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 't', node: { use: 'artlux/transform-3d@1', at: [0, 640] } }, { do: 'addNode', graph: 'root', id: 'u', node: { use: 'artlux/transform-2d@1', at: [216, 640] } }])); await a.wait(100); await a.button('Fit'); await a.wait(200); await a.click(head('t'));
    assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.axes')].map(r => [r.querySelector('.k').textContent, r.querySelectorAll('.num').length])), [['Rotate °', 3], ['Scale', 3], ['Translate mm', 3]]);
    const k = await past(), q = await a.at(field('Translate X')); await a.drag(q, [q[0] + 50, q[1]]); const v = () => a.project(p => p.root.nodes.t.in); assert.deepEqual((await v())['Translate X'], { value: 50 }, 'a millimetre for a pixel'); assert.equal(await past(), k + 1);
    await a.type(field('Rotate Y'), '90'); assert.equal((await v())['Rotate Y'].value, 90);
    await a.button('Scale', '.insp .axes'); assert.equal(await a.count('.each .row'), 3); const id = await a.project(p => Object.keys(p.channels)[0]); await a.choose(field('Scale X: a value or a channel'), id); assert.deepEqual((await v())['Scale X'], { channel: id }); assert.equal(await a.count('.axes .num.follows'), 1);
    await a.drag(out(['u', 'Transform']), into(['t', 'Transform In'])); assert.ok(await a.has('path.w.tf')); assert.match(await a.text(`.insp .row:has([title="From Transform"]) .now`), /0, 0/);
  });
  await a.page.close();
  const l = await open(b, w, h, '?look'); a.errors.push(...l.errors);
  const same = () => l.project((p, d) => d.history.past.length);
  assert.deepEqual(await l.page.evaluate(() => [...document.querySelectorAll('.n.proposed')].map(e => e.dataset.n ?? e.dataset.state).sort()), ['logic', 'rest', 'switch']); assert.equal(await l.count('.st.proposed'), 1); assert.equal(await l.count('.lb.proposed'), 1); assert.equal(await l.count('.w.proposed'), 1); if (shots) await l.shot(path.join(shots, `${w}-look.png`));
  const p = await l.at(head('quiz')); await l.drag(p, [p[0] + 90, p[1] + 60]); assert.notDeepEqual(await l.at(head('quiz')), p, 'the view goes with the hand'); await l.click(head('switch')); assert.ok(await l.has('.n.sel')); await l.key('Delete'); assert.match(await l.text('.toast'), /only to look at/); await l.twice(await l.empty()); assert.equal(await l.has('.add'), false); assert.equal(await same(), 0);
  await l.key('c'); assert.equal(await l.count('.chc.proposed'), 1); await l.key('o'); assert.equal(await l.count('.win.proposed'), 1); assert.doesNotMatch(await l.text('.does'), /\+/);
  assert.deepEqual(l.errors, []); await l.page.close();
  return steps.length + 1;
}

/** What came with the puck UI: the designer beside its graph, *Details*, a wire from there, the table in the dock; the line of a strip; and somebody else who changes the same thing. */
async function details(b, w, h) {
  const a = await open(b, w, h, '?pictures'), z = 'z', past = () => a.project((p, d) => d.history.past.length), toast = () => a.text('.toast'), card = id => `[data-output="${id}"]`, edit = l => a.page.evaluate(l => window.demo.edit(l), l).then(r => a.wait(100).then(() => r));
  let steps = 0;
  const step = async (name, f) => {
    try { await f(); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { if (shots) await a.shot(path.join(shots, `${w}-details-FAILED.png`)); e.message = `${w}x${h}, details, ${name}: ${e.message}`; throw e; }
    steps++; if (shots) await a.shot(path.join(shots, `${w}-details-${String(steps).padStart(2, '0')}-${name.replace(/[^a-z]+/gi, '-')}.png`));
  };
  const undo = async to => { while (await past() > to) await a.key(z, 'Control'); };

  await step('the designer and the inspector have one selection', async () => {
    await a.rail('Controls'); assert.ok(await a.has('.ixp-design')); await a.click('.ixp-design [data-thing="start"]'); assert.equal(await a.page.evaluate(() => document.querySelector('.insp [aria-label="Name"]').value), 'Start');
    assert.deepEqual((await a.page.evaluate(() => [...document.querySelectorAll('.insp > h4')].map(e => e.textContent))).slice(0, 2), ['Slot', 'Look']);
    const n = await past(); await a.type(field('Name'), 'Go'); assert.match(await a.text('.ixp-design'), /Go/); await undo(n);
  });
  await step('+ beside an event: a wire in the hand, in the graph', async () => {
    const n = await past(); await a.click('.insp .plus'); await a.wait(200); assert.equal(await a.has('.ixp-design'), false); assert.ok(await a.has('.cv.wiring')); await a.move(await a.empty()); assert.match(await a.text('.hint'), /Click a pin/);
    await a.key('Escape'); assert.equal(await a.has('.cv.wiring'), false); assert.equal(await past(), n, 'given up, nothing is left');
    await a.click('.insp .plus'); await a.wait(200); const p = await a.empty(); await a.page.mouse.move(...p, { steps: 4 }); await a.page.mouse.click(...p); await a.wait(120); assert.ok(await a.has('.add'), 'the search for a new node'); await a.key('Escape');
    await a.button('Designer'); assert.ok(await a.has('.ixp-design'));
  });
  await step('a value is bound: a new channel, a channel, a new input', async () => {
    await a.rail('Canvas'); const n = await past(); await edit([{ do: 'addNode', graph: 'block:stones', id: 'th', node: { use: 'artlux/threshold@1', at: [0, 640] } }]); await a.click('[data-n="day"] .h .x'); await a.wait(150); await a.click(head('th'));
    const bind = `${field('Limit: a value or a channel')}`, set = () => a.project(p => p.blocks.stones.graph.nodes.th.in?.Limit), k = await past(); assert.ok(await a.has(bind));
    await a.choose(bind, '+'); const c = (await set()).channel; assert.ok(await a.project(new Function('p', `return !!p.channels['${c}']`))); assert.equal(await past(), k + 1, 'one step'); await a.key(z, 'Control'); await a.click(head('th'));
    await a.choose(bind, 'hour'); assert.deepEqual(await set(), { channel: 'hour' }); await a.key(z, 'Control');
    await a.choose(bind, 'pin'); assert.ok(await a.project(p => p.blocks.stones.inputs.some(i => i.name === 'Limit') && p.blocks.stones.graph.wires.some(w => w.to[0] === 'th' && w.to[1] === 'Limit'))); assert.equal(await past(), k + 1); await undo(n); await a.key('Escape');
  });
  await step('the table in the dock, beside the nodes', async () => { await a.rail('Table'); assert.ok(await a.has('.hosts .ixp')); await a.button('Dock in the canvas'); await a.wait(150); assert.ok(await a.has('.dock .hosts .ixp')); assert.ok(await a.has('.cv')); await a.key('e'); assert.equal(await a.has('.dock'), false); });

  await step('a thing on the table: made in the node, named and sized there, put down, and kept while a node looks for it', async () => {
    await a.rail('Canvas'); const n = await past(), all = () => a.project(p => p.room.objects); await edit([{ do: 'addNode', graph: 'root', id: 'look', node: { use: 'artlux/table-object@1', at: [0, 900] } }]); await a.key('Escape'); await a.button('Fit'); await a.click(head('look'));
    const k = await past(); await a.choose(field('Object'), '+'); assert.equal(await past(), k + 1, 'one step'); const id = Object.keys(await all())[0]; assert.equal(await a.project(p => p.root.nodes.look.set.Object), id);
    await a.type(field('Name of the object'), 'Stone'); assert.equal((await all())[id].name, 'Stone'); assert.match(await a.text(node('look')), /Stone/);
    await a.rail('Outputs'); await a.click(`${card('table')} .name`); assert.match(await a.text('.insp .objects'), /Stone\s*80 × 80/); assert.equal(await a.has('.insp .objects .x'), false, 'a node looks for it'); await a.click('.insp .objects .one'); assert.ok(await a.has('.insp .objects .chip')); if (shots) await a.shot(path.join(shots, `${w}-details-objects.png`));
    await a.rail('Table'); await a.click('.ixp-table .objects .bt'); await a.wait(120); assert.ok(await a.has('.ixp-table [data-thing]')); if (shots) await a.shot(path.join(shots, `${w}-details-object-on-table.png`));
    const at = () => a.page.evaluate(() => { const r = document.querySelector('.ixp-table .object .body').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), was = await a.page.evaluate(() => document.querySelector('.ixp-table .object').style.transform), from = await at(); await a.drag(from, [from[0] + 60, from[1] + 30]); await a.wait(400); const to = await at(), where = await a.page.evaluate(() => document.querySelector('.ixp-table .object').style.transform); assert.match(where, /translate\(/); assert.notEqual(where, was);
    await a.page.mouse.move(...to); await a.page.mouse.wheel({ deltaY: 100 }); await a.wait(80); assert.match(await a.page.evaluate(() => document.querySelector('.ixp-table .object').style.transform), /rotate\((?!0deg)/); await a.page.mouse.click(...to, { count: 2 }); await a.wait(120); assert.equal(await a.has('.ixp-table [data-thing]'), false);
    await undo(n); assert.equal(await all(), undefined); assert.equal(await a.has('.ixp-table .objects'), false);
  });

  await step('a strip reads a picture: its line, by the hand and by the usual ones', async () => {
    const n = await past(), set = () => a.project(p => p.root.nodes.strip.set); await edit([{ do: 'connect', graph: 'root', from: ['logic', 'Wall'], to: ['strip', 'Picture'] }]); await a.rail('Outputs'); await a.click(`${card('strip')} .name`);
    await a.click(field('Left edge')); assert.deepEqual([(await set()).From, (await set()).To], [{ x: 0, y: 1 }, { x: 0, y: 0 }]); assert.equal(await a.page.evaluate(() => document.querySelector('.insp [aria-label="Left edge"]').getAttribute('aria-pressed')), 'true');
    const r = await a.at('.insp .reads'), k = await past(); await a.drag('.insp .end.to', [r[0] + 40, r[1] - 20]); assert.equal(await past(), k + 1, 'one step'); assert.ok((await set()).To.x > 0.55);
    await a.click(field('Turn round')); assert.deepEqual((await set()).To, { x: 0, y: 1 }); await a.click(`${card('strip')} .t-line`); await a.page.focus(`${card('strip')} .end.from`); await a.key('ArrowRight'); await a.key('ArrowRight'); assert.equal(await past(), k + 3); await undo(n);
    assert.equal(await a.has(`${card('strip')} .t-line`), false, 'nothing is read any more');
  });
  await step('somebody else changes the same output during a drag, and while one writes', async () => {
    const n = await past(), theirs = more => edit([{ do: 'setOutput', id: 'wall', output: { ...more } }]), wall = () => a.project(p => p.room.outputs.wall), was = await wall(); await a.click(`${card('wall')} .name`); const q = await a.at(field('Width'));
    await a.drag(q, [q[0] + 30, q[1]], async () => { await theirs({ ...was, name: 'Back' }); assert.match(await a.text(`${card('wall')} .name`), /Back/, 'seen at once'); }); const o = await wall(); assert.equal(o.name, 'Back'); assert.ok(o.width > 1920);
    // Given up: theirs stays.
    const m = a.page.mouse; await m.move(...q); await m.down(); await m.move(q[0] + 40, q[1], { steps: 4 }); await theirs({ ...o, height: 1200 }); await a.key('Escape'); await m.up(); await a.wait(80); assert.deepEqual(await wall(), { ...o, height: 1200 }); await undo(n);
    // Removed meanwhile: it does not come back.
    await edit([{ do: 'setOutput', id: 'x', output: { ...was, name: 'X' } }]); await a.click(`${card('x')} .name`); const p = await a.at(field('Width')); await a.drag(p, [p[0] + 30, p[1]], () => edit([{ do: 'removeOutput', id: 'x' }])); assert.equal(await a.has(card('x')), false); await undo(n);
  });
  await step('numbers as people write them', async () => {
    await a.click(`${card('wall')} .name`); const n = await past(), width = () => a.project(p => p.room.outputs.wall.width); for (const [t, v] of [['1,280', 1280], ['1.920', 1920], ['1 024', 1024], ['800px', 800]]) { await a.twice(field('Width')); await a.page.keyboard.type(t); await a.key('Enter'); assert.equal(await width(), v, t); }
    await a.twice(field('Width')); await a.page.keyboard.type('wide'); await a.key('Enter'); assert.equal(await width(), 800); assert.match(await toast(), /"wide" is no number/); await a.click('.toast'); await undo(n);
  });
  await step('a new screen does not open where a removed one was; an undo brings it back there', async () => {
    const n = await past(), added = () => a.project(p => Object.keys(p.room.outputs).find(k => !['table', 'wall', 'side', 'strip'].includes(k))), places = f => a.page.evaluate(`window.room.setPlaces(${f})`).then(() => a.wait(80));
    await a.button('+ Screen'); const id = await added(); await a.click(`${card(id)} .t-out`); await a.click('.toast').catch(() => {}); await a.button('Remove', '.insp'); await a.button('Remove both', '.insp'); await a.button('+ Screen'); const next = await added(); assert.notEqual(next, id); assert.equal(await a.text(`${card(next)} .state`), null); await a.key(z, 'Control');
    // The app forgets the place of what was removed.
    await places(`o => { const { ${id}: _, ...l } = o; return l; }`); await a.key(z, 'Control'); await a.wait(80); assert.equal(await a.text(`${card(id)} .state`), 'window', 'as it was'); await undo(n); await places('{}');
  });
  await step('a screen that lights two objects shows both', async () => {
    const n = await past(), was = await a.project(p => p.room.outputs.wall); await edit([{ do: 'disconnect', graph: 'root', from: ['switch', 'Left'], to: ['wall', 'Picture'] }, { do: 'setOutput', id: 'wall', output: { ...was, pieces: ['Door', 'Shelf'].map((name, i) => ({ name, cornerPin: { tl: [i / 2, 0], tr: [(i + 1) / 2, 0], br: [(i + 1) / 2, 1], bl: [i / 2, 1] } })) } }, { do: 'connect', graph: 'root', from: ['switch', 'Left'], to: ['wall', 'Shelf'] }]);
    await a.page.evaluate(() => window.demo.sim.hands.push({ t: performance.now() - window.demo.sim.from, kind: 'go', machine: '0/logic', state: 'day' })); await a.wait(500); assert.deepEqual(await a.page.evaluate(() => { const r = window.demo.sim.out.room; return [r.screens.wall, Object.keys(r.pieces.wall)]; }), [[], ['Door', 'Shelf']]);
    assert.ok(await a.page.evaluate(() => [...document.querySelectorAll('[data-output="wall"] .layers i')].some(e => /url/.test(e.style.background))), 'its film is seen'); await undo(n);
  });
  await step('NDI: one tick, its name, and what is missing until it goes out', async () => {
    const n = await past(), says = () => a.text('.insp .ndi .mute'); await a.click(`${card('wall')} .name`); assert.equal(await says(), null); await a.click('.insp .ndi .check input'); assert.equal((await a.project(p => p.room.outputs.wall)).ndi, true);
    assert.match(await says(), /^Open its window/); await a.page.evaluate(() => window.room.setPlaces(o => ({ ...o, wall: { open: true, as: 'window' } }))); await a.wait(100); assert.match(await says(), /switch on "Send to the room"/);
    await a.page.evaluate(() => [...document.querySelectorAll('.send .sw')][0].click()); await a.wait(100); assert.match(await a.text('.send .ask'), /Everybody in this network can see these \(NDI\):\s*Wall/); if (shots) await a.shot(path.join(shots, `${w}-ndi-asks.png`));
    await a.button('Send', '.ask'); await a.wait(100); assert.match(await says(), /as ArtLux Interactive - Wall, 1920 × 1080/); if (shots) await a.shot(path.join(shots, `${w}-ndi-on.png`));
    await a.page.evaluate(() => [...document.querySelectorAll('.send .sw')][0].click()); await a.page.evaluate(() => window.room.setPlaces({})); await a.click('.insp .ndi .check input'); assert.equal('ndi' in (await a.project(p => p.room.outputs.wall)), false); await undo(n);
  });
  await step('a name is given once', async () => { await a.click(`${card('side')} .name`); const n = await past(); await a.type(field('Name'), 'Wall'); assert.equal(await a.project(p => p.room.outputs.side.name), 'Wall 2'); await undo(n); });
  await a.page.close();
  const l = await open(b, w, h, '?look'); await l.rail('Outputs'); await l.click(`${card('wall')} .name`); const off = await l.page.evaluate(() => [...document.querySelectorAll('.insp input, .insp select')].every(e => e.disabled || e.readOnly)); assert.ok(off, 'fields only show'); const q = await l.at(field('Width')); await l.drag(q, [q[0] + 30, q[1]]); assert.equal(await l.text(field('Width')), '1920');
  assert.equal(await l.page.evaluate(() => [...document.querySelectorAll('.ixc button')].some(e => /^(Undo|Redo|Remove|\+ .*)$/.test(e.textContent))), false); if (shots) await l.shot(path.join(shots, `${w}-details-look.png`)); assert.deepEqual(l.errors, []); await l.page.close();
  return steps + 1;
}

/** The outputs as windows: the hand, the keys, what is kept, and that nobody draws what nobody sees. */
async function windows(b, w, h) {
  const a = await open(b, w, h, '?moving&pictures&map'), past = () => a.project((p, d) => d.history.past.length), card = id => `[data-output="${id}"]`, title = id => `${card(id)} > .bar .name`, look = async name => { if (shots) await a.shot(path.join(shots, `${w}-windows-${name}.png`)); };
  const rects = () => a.page.evaluate(() => { const o = document.querySelector('.desk').getBoundingClientRect(); return Object.fromEntries([...document.querySelectorAll('.win')].map(e => { const r = e.getBoundingClientRect(); return [e.dataset.output, { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height, z: +e.style.zIndex, out: r.right > o.right + 1 || r.bottom > o.bottom + 1 }]; })); }), at = async id => (await rects())[id], frames = async (ms = 400) => { const f = () => a.page.evaluate(() => ({ ...window.room.drawn })), x = await f(); await a.wait(ms); const y = await f(); return Object.fromEntries(Object.keys(y).map(k => [k, y[k] - (x[k] ?? 0)])); };
  const near = (x, y, by = 1.5) => assert.ok(Math.abs(x - y) <= by, `${x} is not ${y}`), shape = id => a.page.evaluate(id => { const e = document.querySelector(`[data-output="${id}"] .live`); return e.clientWidth / e.clientHeight; }, id), hit = (p, q) => Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 1 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > 1, edit = l => a.page.evaluate(l => window.demo.edit(l), l).then(() => a.wait(120));
  let steps = 0;
  const step = async (name, f) => {
    try { await f(); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); assert.equal(await past(), 0, 'windows are nothing of the project'); } catch (e) { if (shots) await a.shot(path.join(shots, `${w}-windows-FAILED.png`)); e.message = `${w}x${h}, windows, ${name}: ${e.message}`; throw e; }
    steps++; await look(`${String(steps).padStart(2, '0')}-${name.replace(/[^a-z]+/gi, '-')}`);
  };
  await a.rail('Outputs'); await a.key('i'); await a.wait(200);
  let first;
  await step('arranged by itself: the table is the largest, nothing covers another', async () => {
    const l = first = await rects(), v = Object.values(l); assert.deepEqual(Object.keys(l).sort(), ['side', 'strip', 'table', 'wall']); v.forEach((p, i) => { assert.equal(p.out, false); v.slice(i + 1).forEach(q => assert.ok(!hit(p, q))); }); assert.ok(l.table.w > l.wall.w * 1.2);
    near(await shape('wall'), 16 / 9, 0.03); assert.equal(await a.has('.side .sim'), false, 'one table, not two'); assert.equal(await a.count('.win .ixp-table .bar button'), 3); assert.equal(await a.page.evaluate(() => document.querySelector('.win .ixp-table .bar').getBoundingClientRect().height), 40);
    const f = await frames(); for (const id of ['wall', 'side', 'strip']) assert.ok(f[id] > 12, JSON.stringify(f));
  });
  await step('by the title: moved, caught by an edge, in front', async () => {
    const p = await a.at(title('side')), q = await at('side'), t = await at('table'); await a.drag(p, [p[0] - 200, p[1] + 60], () => a.page.evaluate(() => { window.sameWin = document.querySelector('[data-output="side"] canvas'); })); const r = await at('side'); near(r.x, q.x - 200, 9.5); near(r.w, q.w); assert.ok(r.z > (await at('table')).z); assert.deepEqual(await at('table'), { ...t, z: (await at('table')).z });
    assert.equal(await a.page.evaluate(() => window.sameWin === document.querySelector('[data-output="side"] canvas')), true, 'the picture is not made again');
    await a.drag(title('side'), [w + 300, h + 300]); const c = await at('side'); assert.equal(c.out, false); const m = await a.at(title('side')); await a.page.mouse.move(...m); await a.page.mouse.down(); await a.page.mouse.move(m[0] - 90, m[1] - 90, { steps: 4 }); await a.key('Escape'); await a.page.mouse.up(); await a.wait(80); near((await at('side')).x, c.x);
    await a.click(`${card('table')} > .bar .name`); assert.ok((await at('table')).z > (await at('side')).z);
  });
  await step('by every edge and corner it keeps its proportions', async () => {
    await a.click(title('side')); for (const [g, dx, dy] of [['nw', -60, 0], ['w', 80, 0], ['n', 0, 30], ['se', -40, -40], ['e', -30, 0], ['s', 0, 20], ['sw', 30, 0], ['ne', -30, 0]]) { const p = await a.at(`${card('side')} > .grip-${g}`), q = await at('side'); await a.drag(p, [p[0] + dx, p[1] + dy]); const r = await at('side'); assert.ok(Math.abs(r.w - q.w) > 5, `${g} did nothing`); near(await shape('side'), 16 / 9, 0.03); if (g.includes('w')) near(r.x + r.w, q.x + q.w); if (g.includes('n')) near(r.y + r.h, q.y + q.h); }
  });
  await step('large and back, small and back: the others stay', async () => {
    await a.button('Arrange'); const s = await a.at(title('side')); await a.drag(s, [s[0] - 100, s[1]]); const all = await rects(), rest = async but => { const n = await rects(); for (const k of Object.keys(all)) if (k !== but) for (const d of ['x', 'y', 'w', 'h']) near(n[k][d], all[k][d]); };
    await a.twice(title('wall')); assert.ok((await at('wall')).w > all.wall.w * 1.5); const f = await frames(); assert.equal(f.side, 0, `covered, and drawn: ${JSON.stringify(f)}`); await rest('wall'); await a.twice(title('wall')); await rest('');
    await a.click(`${card('side')} .t-small`); assert.equal(await a.has(card('side')), false); assert.equal((await frames()).side, 0); delete all.side; await rest(''); await look('small'); await a.click('[data-small="side"]'); assert.equal(await a.has(card('side')), true); await rest('');
  });
  await step('the keys', async () => {
    await a.page.focus(card('table')); await a.key('Tab'); for (let i = 0; i < 30 && !await a.page.evaluate(() => document.activeElement.matches('.win')); i++) await a.key('Tab'); assert.ok(await a.page.evaluate(() => document.activeElement.matches('.win') && document.activeElement.dataset.output !== 'table'), 'from window to window');
    await a.page.focus(card('side')); const q = await at('side'); await a.key('ArrowLeft'); near((await at('side')).x, q.x - 16); await a.key('ArrowLeft', 'Shift'); near((await at('side')).w, q.w - 16); await a.key('Enter'); assert.ok((await at('side')).w > q.w); await a.key('Escape'); near((await at('side')).w, q.w - 16); assert.match(await a.text('.crumbs'), /Outputs/);
    assert.equal(await a.page.evaluate(() => document.querySelector('[data-output="wall"]').getAttribute('aria-label')), 'Wall, screen');
  });
  await step('the rest by a right-click', async () => {
    const p = await a.at(title('wall')); await a.page.mouse.click(...p, { button: 'right' }); await a.wait(100); await look('menu'); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.menu button')].map(e => e.textContent)), ['Settings', 'Identify', 'Full screen', 'A window of its own', 'Slices and mapping', 'Remove…']);
    await a.button('Identify', '.menu'); assert.match(await a.text('.toast'), /open it first/); await a.click('.toast'); await a.click(`${card('wall')} .t-out`); await a.page.mouse.click(...p, { button: 'right' }); await a.wait(80); assert.match(await a.text('.menu'), /Real size.*Half.*To front/); await a.button('Identify', '.menu'); await a.click(`${card('wall')} .t-out`); await a.page.evaluate(() => window.room.asked.pop()); assert.deepEqual(await a.page.evaluate(() => window.room.asked.at(-1)), ['identify', 'wall']); assert.equal(await a.has('.menu'), false); await a.page.mouse.click(...p, { button: 'right' }); await a.wait(80); await a.button('Settings', '.menu'); assert.equal(await a.has('.insp'), true); assert.equal(await a.page.evaluate(() => document.querySelector('.insp [aria-label="Name"]').value), 'Wall'); await a.key('i');
  });
  await step('the table: its view in the menu, its tools in the inspector', async () => {
    const p = await a.at(title('table')); await a.page.mouse.click(...p, { button: 'right' }); await a.wait(80); assert.equal(await a.text('.menu .on'), 'Whole table'); await a.button('Follow the puck', '.menu'); await a.page.mouse.click(...p, { button: 'right' }); await a.wait(80); assert.equal(await a.text('.menu .on'), 'Follow the puck'); await a.button('Whole table', '.menu');
    await a.click(title('table')); await a.key('i'); await a.wait(100); assert.match(await a.text('.insp'), /Record/); await look('table'); await a.key('i');
    await a.button('Puck 1', card('table')); assert.equal(await a.page.evaluate(() => window.demo.table.pucks[1].on), true); await a.button('Puck 1', card('table'));
  });
  await step('the ways to Mapping: the sign, a double-click on the picture, the menu, the inspector; Escape goes back, and the windows are as they were', async () => {
    const was = await rects(), there = async () => { await a.wait(80); assert.equal(await a.text('.map-page'), 'map of wall'); assert.equal(await a.text('.rail .on'), 'Mapping'); assert.equal(await a.has('.win'), false); }, back = async () => { await a.key('Escape'); await a.wait(80); const now = await rects(); for (const k in was) for (const d of ['x', 'y', 'w', 'h']) near(now[k][d], was[k][d]); };
    await a.click(`${card('wall')} .t-map`); await there(); await look('mapping'); await back(); const [x, y] = await a.at(`${card('wall')} > .body`); await a.page.mouse.click(x, y, { count: 2 }); await there(); await back();
    await a.page.mouse.click(...await a.at(title('wall')), { button: 'right' }); await a.wait(80); await a.button('Slices and mapping', '.menu'); await there(); await back(); assert.equal(await a.has(`${card('strip')} .t-map, ${card('table')} .t-map`), false);
    await a.page.mouse.click(x, y); await a.key('i'); await a.wait(80); await look('inspector'); await a.button('Slices and mapping', '.insp'); await there(); await a.key('i'); await back();
  });
  await step('Arrange', async () => { await a.button('Arrange'); const n = await rects(); for (const k of Object.keys(first)) for (const d of ['x', 'y', 'w', 'h']) near(n[k][d], first[k][d]);
    await a.click(`${card('side')} .t-small`); const m = await rects(); for (const k of ['table', 'wall', 'strip']) for (const d of ['x', 'y', 'w', 'h']) near(m[k][d], first[k][d]); await a.click('[data-small="side"]'); near((await at('side')).x, first.side.x); await a.button('Arrange');
  });
  await step('left and seen again: they stand where they were, and in the dock on their own', async () => {
    const p = await a.at(title('wall')); await a.drag(p, [p[0] - 120, p[1] - 70]); const q = await rects(); await a.rail('Canvas'); await a.rail('Outputs'); await a.wait(100); const n = await rects(); for (const k of Object.keys(q)) near(n[k].x, q[k].x);
    await a.button('Dock in the canvas'); await a.wait(250); const d = await rects(); assert.equal(Object.values(d).some(r => r.out), false); assert.ok(d.table.w > 120); assert.equal(await a.has('.desk.in-dock .ixp-table'), true); assert.equal(await a.has('.desk.in-dock .ixp-table .bar'), false); await look('dock');
    await a.rail('Outputs'); await a.wait(150); near((await at('wall')).x, q.wall.x); await a.button('Arrange');
  });
  await step('a picture that the strip reads: the ends of its line are whole', async () => {
    await edit([{ do: 'connect', graph: 'root', from: ['logic', 'Wall'], to: ['strip', 'Picture'] }]); const q = await rects(); await a.click(`${card('strip')} .t-line`); const n = await rects(); near(n.wall.x, q.wall.x); assert.ok(n.strip.h > q.strip.h * 2); await look('line');
    assert.deepEqual(await a.page.evaluate(() => { const o = document.querySelector('[data-output="strip"] > .body').getBoundingClientRect(); return [...document.querySelectorAll('[data-output="strip"] .end')].map(e => { const r = e.getBoundingClientRect(); return r.left >= o.left - 2 && r.right <= o.right + 2; }); }), [true, true]);
    await a.click(`${card('strip')} .t-line`); near((await at('strip')).h, q.strip.h); await a.key('z', 'Control'); await a.button('Arrange');
  });
  await step('eight outputs, other shapes, a long name', async () => {
    const n = [['tall', 1080, 1920], ['old', 1600, 1200], ['desk', 1920, 1200], ['far', 3840, 1080]]; await edit(n.map(([id, width, height]) => ({ do: 'setOutput', id, output: { name: id === 'old' ? 'A Very Long Name Of A Screen Behind The Second Door On The Left' : id, kind: 'screen', width, height } }))); await a.wait(150);
    const v = Object.values(await rects()); assert.equal(v.length, 8); v.forEach((p, i) => { assert.equal(p.out, false); v.slice(i + 1).forEach(q => assert.ok(!hit(p, q))); }); for (const [id, x, y] of n) near(await shape(id), x / y, 0.06); assert.deepEqual(await a.page.evaluate(looks), []); await look('eight'); await a.key('z', 'Control');
  });
  await step('what opens over a window is whole, and its last entry can be clicked', async () => {
    const whole = sel => a.page.evaluate(sel => { const o = document.querySelector('.desk').getBoundingClientRect(), e = document.querySelector(sel), r = e.getBoundingClientRect(); return r.left >= o.left && r.right <= o.right && r.top >= o.top && r.bottom <= o.bottom && [...e.querySelectorAll('button')].every(b => { const q = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)); }); }, sel);
    await a.button('Arrange'); const t = await a.at(title('strip')); await a.drag(t, [t[0], h - 60]); for (const id of ['strip', 'side']) { await a.page.mouse.click(...await a.at(title(id)), { button: 'right' }); await a.wait(80); assert.equal(await whole('.menu'), true, id); if (id === 'strip') await look('menu-low'); await a.key('Escape'); }
    // Used on the canvas: it asks, and nothing is gone before the yes.
    await a.page.mouse.click(...await a.at(title('strip')), { button: 'right' }); await a.wait(80); await a.button('Remove…', '.menu'); assert.match(await a.text('.win .ask'), /on the canvas uses it/); assert.equal(await whole('.win .ask'), true); assert.equal(await a.project(p => 'strip' in p.room.outputs), true); await a.button('Keep', '.win .ask'); assert.equal(await a.has('.win .ask'), false);
    // Over the app: a narrow window at the left edge.
    const p = await a.at(title('side')); await a.drag(p, [p[0] - w, p[1]]); await a.drag(`${card('side')} > .grip-se`, [0, 0]); await a.click(title('side')); await a.page.mouse.click(...await a.at(title('side')), { button: 'right' }); await a.wait(80); await a.button('Full screen', '.menu'); await a.click('.menu button'); assert.match(await a.text('.win .ask'), /covers this app/); assert.equal(await whole('.win .ask'), true); await look('ask'); await a.button('Not now', '.win .ask'); await a.button('Arrange');
  });
  await step('new or chosen: in front, and never behind a large one', async () => {
    const top = async id => { const n = await rects(), z = Math.max(...Object.values(n).map(r => r.z)); return n[id]?.z === z; }; await a.twice(title('wall')); assert.ok(await top('wall'), 'the large one is in front'); await a.page.focus(card('side')); await a.wait(60); assert.ok(await top('wall'), 'also when the keys go to another one'); await a.page.focus(card('wall')); assert.ok((await at('wall')).w > first.wall.w * 1.5);
    await a.button('+ Screen'); const id = await a.project(p => Object.keys(p.room.outputs).find(k => !['wall', 'side', 'strip', 'table'].includes(k))); await a.wait(100); assert.ok(await top(id)); assert.ok((await at('wall')).w <= first.wall.w); await a.key('i'); await a.key('z', 'Control'); assert.equal(await a.has(card(id)), false); await a.button('Arrange');
    // Two ways back that one sees or knows: the sign in its title, and Escape wherever the hand was last.
    await a.twice(title('wall')); await a.click(`${card('wall')} .t-back`); near((await at('wall')).w, first.wall.w); assert.equal(await a.has('.t-back'), false); await a.twice(title('wall')); await a.button('Blackout', '.does'); await a.button('Blackout', '.does'); await a.key('Escape'); near((await at('wall')).w, first.wall.w); assert.match(await a.text('.crumbs'), /Outputs/);
    // Chosen in the list of what is wrong, while it is minimised.
    const was = await a.project(p => p.room.outputs.strip); await edit([{ do: 'setOutput', id: 'again', output: { ...was, name: 'Again' } }]); const { text: said, output: wrong } = await a.project((p, d) => d.problems.find(x => x.output)); await a.click(`${card(wrong)} .t-small`); await a.rail('Canvas'); await a.rail('Outputs'); await a.key('i'); assert.equal(await a.has(card(wrong)), false);
    await a.page.evaluate(t => [...document.querySelectorAll('.insp .problem')].find(e => e.textContent.includes(t)).click(), said); await a.wait(120); assert.ok(await top(wrong)); await a.key('z', 'Control'); await a.key('i'); await a.button('Arrange');
  });
  await step('minimised: in the bar above, over no window, and the area stays as it is', async () => {
    const area = () => a.page.evaluate(() => { const r = document.querySelector('.desk').getBoundingClientRect(); return [r.y, r.height]; }), was = await area(); for (const id of ['side', 'wall', 'strip']) await a.click(`${card(id)} .t-small`); assert.equal(await a.count('.does [data-small]'), 3); assert.deepEqual(await area(), was); await look('bar'); for (const id of ['side', 'wall', 'strip']) await a.click(`[data-small="${id}"]`); await a.button('Arrange');
  });
  await step('a trouble in the room: in words, once, and at its output', async () => {
    const text = 'The engine has stopped: the graphics card is gone'; await a.key('i'); await a.click(title('wall')); await a.page.evaluate(t => window.room.setTrouble({ wall: { state: 'problem', text: t } }), text); await a.wait(120); assert.equal(await a.text('.toast'), text); assert.ok((await a.text('.insp')).includes(text)); assert.equal(await a.text(`${card('wall')} .state`), 'problem'); await look('trouble');
    await a.click('.toast'); await a.page.evaluate(t => window.room.setTrouble({ wall: { state: 'problem', text: t }, side: { state: 'problem', text: t } }), text); await a.wait(120); assert.equal(await a.has('.toast'), false, 'said once'); await a.page.evaluate(() => window.room.setTrouble({})); await a.key('i');
  });
  await step('60 images a second with all of them', async () => { const f = await a.page.evaluate(() => new Promise(done => { const t = []; const g = n => { t.push(n); if (t.length < 150) requestAnimationFrame(g); else done((t.at(-1) - t[0]) / (t.length - 1)); }; requestAnimationFrame(g); })); console.log(`  ${w}: table, 2 screens and a strip: ${(1000 / f).toFixed(1)} images/s`); assert.ok(f < 17.5, `${f} ms`); });
  await a.page.close();
  // The strip's line on the live picture of the app, in the shape of the film; and without the app the lights are cut out of it in that shape, the first light first.
  for (const wide of [9 / 16, 4 / 3]) {
    const c = await open(b, w, h, `?reads&map&pictures=${wide}`), send = l => c.page.evaluate(l => window.demo.edit(l), l), line = [['From', { x: 0.2, y: 0.1 }], ['To', { x: 0.7, y: 0.9 }]]; await send([{ do: 'connect', graph: 'root', from: ['logic', 'Wall'], to: ['strip', 'Picture'] }, ...line.map(([name, value]) => ({ do: 'setSetting', graph: 'root', id: 'strip', name, value }))]);
    await c.page.evaluate(() => window.demo.sim.hands.push({ t: performance.now() - window.demo.sim.from, kind: 'go', machine: '0/logic', state: 'day' })); await c.rail('Outputs'); await c.click(card('strip') + ' .t-line'); await c.wait(500);
    const [ratio, live, ends, cut] = await c.page.evaluate(line => { const e = document.querySelector('.win .reads'), cut = document.querySelector('.win .cut'), i = [...cut.children].find(x => x.style.transform), m = new DOMMatrix(getComputedStyle(i).transform), at = p => { const q = m.transformPoint({ x: p.x * i.offsetWidth, y: p.y * i.offsetHeight }); return [q.x / cut.clientWidth, q.y / cut.clientHeight]; }; return [e.clientWidth / e.clientHeight, !!e.querySelector('.live-in img'), line.map(l => at(l[1])), i.offsetWidth / i.offsetHeight]; }, line);
    if (shots) await c.shot(path.join(shots, `${w}-windows-reads-${wide.toFixed(2)}.png`)); near(ratio, wide, 0.02); near(cut, wide, 0.02); assert.equal(live, true); near(ends[0][0], 0, 0.02); near(ends[0][1], 0.5, 0.05); near(ends[1][0], 1, 0.02); near(ends[1][1], 0.5, 0.05); assert.deepEqual(c.errors, []); await c.page.close(); steps++;
  }
  const d = await open(b, w, h, '?damaged&moving'); await d.rail('Outputs'); assert.equal(await d.count('.win'), 4); assert.deepEqual(d.errors, []); await d.page.close();
  return steps + 1;
}

/** The node browser, the notes, the help patches and the lessons. */
/** The files of a piece are chosen, and those of this PC are brought. */
async function files(b, w, h) {
  const a = await open(b, w, h, '?files&bring'), file = '.insp button.file', node = f => a.project(`p => (${f})(Object.entries(p.root.nodes).find(([, n]) => n.use === 'artlux/video-file@1'))`), id = await node('e => e[0]'), at = `.n[data-n="${id}"] > .h .nm`, on = () => a.page.evaluate(() => document.activeElement.dataset.file ?? document.activeElement.getAttribute('aria-label'));
  await a.button('Fit'); await a.click(at); await a.click(file); await a.wait(80); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.files [data-file]')].map(e => e.dataset.file)), ['assets/sea.mp4', 'assets/waves.mp4'], 'only films'); assert.equal(await on(), 'assets/sea.mp4');
  if (shots) await a.shot(path.join(shots, `${w}-files.png`));
  const other = await a.page.evaluate(() => document.activeElement.classList.contains('on')) ? 'assets/waves.mp4' : 'assets/sea.mp4'; if (other === 'assets/waves.mp4') await a.key('ArrowDown'); await a.key('Enter'); assert.equal(await node('e => e[1].set.File'), other); assert.equal(await a.has('.files'), false);
  assert.equal(await on(), 'File', 'the keys go back'); await a.page.evaluate(id => window.demo.edit([{ do: 'renameNode', graph: 'root', id, name: '' }]), id); await a.wait(80); assert.equal(await a.text(at), other.replace('assets/', ''), 'called as its file');
  await a.click(file); await a.click('.files [data-bring]'); assert.ok(await a.has('.files [role=progressbar]')); await a.key('Escape'); assert.equal(await a.has('.files'), false); await a.wait(600); assert.equal(await node('e => e[1].set.File'), other, 'given up');
  await a.click(file); await a.click('.files [data-bring]'); await a.wait(700); assert.equal(await node('e => e[1].set.File'), 'assets/new.mp4'); assert.equal(await a.text(at), 'new.mp4', 'the title follows'); assert.equal(await a.has('.insp .of-file .problem'), false);
  await a.page.evaluate(id => window.demo.edit([{ do: 'setSetting', graph: 'root', id, name: 'File', value: 'assets/lost.mp4' }]), id); await a.wait(120); assert.match(await a.text('.insp .of-file .problem'), /lost.mp4 is not in this project/); const bad = await a.page.evaluate(looks); assert.deepEqual(bad, []);
  assert.deepEqual(a.errors, []); await a.page.close();
}
/** Every patch and lesson, looked at; and one of them taken into the piece. */
async function helped(b, w, h) {
  const c = await open(b, w, h, '?help=all'); await c.click('.rail .learn'); await c.wait(150); const keys = await c.page.evaluate(() => [[...document.querySelectorAll('[data-lesson]')].map(e => `[data-lesson="${e.dataset.lesson}"]`), [...document.querySelectorAll('[data-help]')].map(e => `[data-help="${e.dataset.help}"]`)].flat()), bad = [];
  if (shots) await c.shot(path.join(shots, `${w}-learn-all.png`));
  for (const s of keys) {
    await c.page.evaluate(s => document.querySelector(s).click(), s); await c.wait(350); bad.push(...(await c.page.evaluate(looks)).map(x => `${s}: ${x}`)); bad.push(...(await c.page.evaluate(() => { const v = document.querySelector('.helpbox .cv').getBoundingClientRect(), l = [...document.querySelectorAll('.helpbox .world > .n')].filter(e => { const r = e.getBoundingClientRect(); return r.left < v.left - 1 || r.right > v.right + 1 || r.top < v.top - 1 || r.bottom > v.bottom + 1; }).map(e => e.dataset.n); return l.length ? [`out of view: ${l}`] : []; })).map(x => `${s}: ${x}`), ...c.errors.splice(0).map(x => `${s}: ${x}`));
    if (!await c.has('.helpbox .insp')) bad.push(`${s}: no inspector`); if (s.includes('"channel"') && !await c.has('.helpbox .dock')) bad.push(`${s}: no channels`); if (s.includes('/touch-2d@') && !await c.has('.helpbox .viewer.docked canvas')) bad.push(`${s}: no picture beside it`);
    if (shots) await c.shot(path.join(shots, `${w}-help-${s.replace(/\W+/g, '-')}.png`)); await c.button('All help', '.helpbox');
  }
  assert.deepEqual(bad, [], 'the help patches');
  // All of a lesson goes into the piece: the film it names is not there, and one step takes it all away.
  await c.click('[data-lesson="start"]'); await c.wait(300); await c.button('Copy', '.helpbox'); await c.click('.help-head .x'); await c.wait(100); const piece = () => c.project(p => JSON.stringify(p)), was = await piece(), puck = await c.project(p => JSON.stringify(p.pucks)); await c.move(await c.empty()); await c.clip('paste'); await c.wait(150);
  assert.notEqual(await piece(), was); assert.match(await c.text('.toast'), /Your Table stays.*for puck 2.*count\.mp4/); assert.equal(await c.project(p => JSON.stringify({ menu: p.pucks.menu })), puck); if (shots) await c.shot(path.join(shots, `${w}-pasted.png`)); await c.key('z', 'Control'); assert.equal(await piece(), was, 'one undo');
  await c.page.close();
  return keys.length;
}
/** Patches about a node of one's own: a group in the list, and a row that goes from one to the next. */
async function ownNode(b, w, h) {
  const c = await open(b, w, h, '?help=own'), title = () => c.text('.help-head b'), row = () => c.page.evaluate(() => [...document.querySelectorAll('.help-own button')].map(e => e.textContent)), here = () => c.text('.help-own [aria-current]'), all = ['ThreeJS', 'A drawing', 'Touch', 'A film', 'Many', 'A block'], to = async name => { await c.button(name, '.help-own'); await c.wait(300); };
  try {
    await c.click('.rail .learn'); await c.wait(100); assert.deepEqual(await c.page.evaluate(() => { const d = [...document.querySelectorAll('.by-shelf > div')].find(d => d.querySelector('h4').textContent === 'Your own node'); return [...d.querySelectorAll('button')].map(e => e.textContent); }), all.slice(1)); if (shots) await c.shot(path.join(shots, `${w}-own-list.png`));
    await c.click('[data-help="own:film"]'); await c.wait(300); assert.equal(await title(), 'Help: A film'); assert.deepEqual(await row(), all); assert.equal(await here(), 'A film'); assert.deepEqual(await c.page.evaluate(looks), []); if (shots) await c.shot(path.join(shots, `${w}-own-row.png`));
    await to('ThreeJS'); assert.equal(await title(), 'Help: ThreeJS'); assert.equal(await here(), 'ThreeJS'); await to('A block'); assert.equal(await title(), 'Help: A block'); await c.click('.help-head [aria-label="Before"]'); await c.wait(250); assert.equal(await title(), 'Help: Many', 'the arrows go the same way');
    await to('ThreeJS'); await c.click('.helpbox .n[data-n="mine"] > .h .nm'); await c.key('F1'); await c.wait(250); assert.equal(await title(), 'Help: ThreeJS'); assert.deepEqual(await row(), all);
    await c.button('All help', '.helpbox'); await c.click('[data-help="artlux/lfo@1"]'); await c.wait(250); assert.equal(await c.has('.help-own'), false, 'not on another node');
    // Any node may have more patches: they stand behind it, and its screen can be mapped here.
    await c.button('All help', '.helpbox'); assert.equal(await c.page.evaluate(() => document.querySelector('[data-help="artlux/screen@1"]').nextElementSibling?.dataset.help), 'screen:slices'); await c.click('[data-help="artlux/screen@1"]'); await c.wait(300); assert.deepEqual(await row(), ['Screen', 'Slices']); assert.equal(await c.text('.help-own > span'), 'More on Screen:'); await to('Slices'); assert.equal(await title(), 'Help: Slices'); assert.equal(await here(), 'Slices');
    await c.wait(150); assert.equal(await c.text('.helpbox .help-map'), 'The corners of wall'); assert.deepEqual(await c.page.evaluate(looks), []); if (shots) await c.shot(path.join(shots, `${w}-own-map.png`)); assert.deepEqual(c.errors, []);
  } catch (e) { if (shots) await c.shot(path.join(shots, `${w}-own-FAILED.png`)); e.message = `${w}x${h}, your own node: ${e.message}`; throw e; }
  await c.page.close();
}
async function learn(b, w, h) {
  const a = await open(b, w, h), k = a.page.keyboard; let n = 0;
  const step = async (name, f) => {
    try { await f(); } catch (e) { if (shots) await a.shot(path.join(shots, `${w}-learn-FAILED.png`)); e.message = `${w}x${h}, learn, ${name}: ${e.message}`; throw e; }
    if (shots) await a.shot(path.join(shots, `${w}-learn-${String(++n).padStart(2, '0')}-${name.replace(/[^a-z]+/gi, '-')}.png`)); else n++;
    assert.deepEqual(a.errors, [], name);
  };
  const doc = () => a.project(p => JSON.stringify(p)), past = () => a.project((p, d) => d.history.past.length), nodes = () => a.project(p => Object.keys(p.root.nodes).length), shelf = () => a.text('.names .on'), chosen = () => a.text('.found .on b');
  const pick = async name => { await a.page.evaluate(s => [...document.querySelectorAll('.names button')].find(e => e.textContent === s).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })), name); await a.wait(50); };
  const looksAt = async name => { const bad = await a.page.evaluate(looks); if (shots) await a.shot(path.join(shots, `${w}-learn-at-${name}.png`)); assert.deepEqual(bad, [], name); };
  /** The nodes of the help stand in the same page: only those of the frame count. */
  const inHelp = s => `.helpbox ${s}`, title = () => a.text('.help-head b'), helps = () => a.page.evaluate(() => window.helps ?? 0);
  const until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  await a.button('Fit');

  await step('the shelves, with the keys alone', async () => {
    await a.twice(await a.empty()); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.names button:not(.sub)')].map(e => e.textContent)), ['Patch', 'Logic', 'Time', 'Numbers', 'Input', 'Interface', 'Pictures', 'Sound', '2D', '3D', 'SDF', 'Outputs']);
    assert.equal(await shelf(), 'Patch'); await a.key('ArrowDown'); await a.key('ArrowDown'); assert.equal(await shelf(), 'Time'); assert.equal(await chosen(), null);
    await a.key('ArrowRight'); assert.equal(await chosen(), 'Timeline'); await a.key('ArrowDown'); await a.key('ArrowDown'); assert.equal(await chosen(), 'Glide'); await a.key('ArrowLeft'); assert.equal(await chosen(), null); await a.key('ArrowRight'); await looksAt('keys');
    const was = await nodes(); await a.key('Enter'); assert.equal(await nodes(), was + 1); assert.equal(await a.has('.add'), false);
  });
  await step('from group to group with the keys alone', async () => {
    await a.twice(await a.empty()); await pick('3D'); const here = () => a.text('.names .here'), first = () => chosen();
    await a.key('PageDown'); assert.equal(await here(), 'Renderer'); await a.key('ArrowDown', 'Control'); assert.equal(await here(), 'Shapes'); assert.equal(await first(), 'Box'); await a.key('PageUp'); assert.equal(await here(), 'Renderer');
    for (let i = 0; i < 20; i++) await a.key('PageDown'); assert.equal(await here(), 'Your own'); await a.wait(40);
    assert.ok(await a.page.evaluate(() => ['.names .here', '.found .on'].every(q => { const e = document.querySelector(q), r = e.getBoundingClientRect(), o = e.closest(q.split(' ')[0]).getBoundingClientRect(); return r.top >= o.top - 1 && r.bottom <= o.bottom + 1; })), 'both are in sight'); await looksAt('group'); await a.key('Escape');
  });
  await step('the last used stand on top', async () => {
    await a.twice(await a.empty()); assert.equal(await shelf(), 'Last used'); assert.equal(await chosen(), 'Timeline'); await a.key('Escape'); assert.equal(await a.has('.add'), false); await a.key('z', 'Control');
  });
  await step('a shelf with the mouse, in groups; brackets only for two of a name', async () => {
    await a.twice(await a.empty()); await pick('Interface'); assert.ok(await a.count('.found h4') >= 3); const names = Object.values((await import('@artlux/ix-contracts')).LIBRARY).map(n => n.name), twice = async () => { const r = await a.page.evaluate(() => [...document.querySelectorAll('.found .item')].map(e => [e.querySelector('b').textContent, !!e.querySelector('.kd')])); assert.ok(r.length); for (const [n, kd] of r) assert.equal(kd, names.filter(x => x === n).length > 1, n); }; await twice(); await looksAt('groups');
    const all = await a.page.evaluate(() => [...document.querySelectorAll('.found .item > button')].every(e => e.scrollWidth <= e.clientWidth + 1)); assert.ok(all); await pick('3D'); await twice();
    await a.key('Escape');
  });
  await step('what cannot stand here says why', async () => {
    await a.twice(head('eve')); await a.twice(await a.empty()); await k.type('videofile'); await a.wait(80); assert.match(await a.text('.found .item small'), /^Not here: .*outside/); const was = await doc(); await a.key('Enter'); await a.click('.found .item b'); assert.equal(await doc(), was); await looksAt('not-here');
    await a.key('Escape'); while ((await a.text('.crumbs')).includes('›')) await a.key('Escape');
  });
  await step('a wire that waits', async () => {
    const wires = () => a.project(p => p.root.wires.length), n = await wires(); await a.drag(out(['logic', 'Strip']), await a.empty()); const l = await a.page.evaluate(() => [...document.querySelectorAll('.names button')].map(e => e.textContent)); assert.ok(l.includes('Numbers'), l.join()); assert.equal(await a.count('.found button:disabled'), 0); await looksAt('wire');
    // A wire may write into a channel and into an IOBox, and into a block that has an input for a number: *Stones* has Time Of Day. A new channel and a Note take none, so they are not offered.
    const offered = async n => { await pick(n); return a.page.evaluate(() => [...document.querySelectorAll('.found .item b')].map(e => e.textContent)); }; assert.deepEqual(await offered('Patch'), ['Stones', 'Channel', 'IOBox']);
    await pick('Numbers'); await a.click('.found .item b'); assert.equal(await wires(), n + 1); await a.key('z', 'Control'); assert.equal(await wires(), n);
  });
  await step('a node is pulled out onto the canvas', async () => {
    const n = await nodes(), m = a.page.mouse, to = await a.empty(); await a.twice(to); await pick('Time'); const p = await a.at('.found [data-key="artlux/damper@1"] b'), q = [Math.round(w * 0.6), 130]; await m.move(...p); await m.down(); await m.move(p[0] + 30, p[1] - 30, { steps: 4 }); await m.move(...q, { steps: 6 }); await a.wait(40); assert.equal(await a.text('.ghost-node'), 'Damper'); assert.equal(await a.has('.ghost-node.no'), false);
    if (shots) await a.shot(path.join(shots, `${w}-learn-at-pulled.png`)); await m.up(); await a.wait(100); assert.equal(await nodes(), n + 1); const r = await a.page.evaluate(() => { const r = document.querySelector('.n.sel').getBoundingClientRect(); return [r.x, r.y]; }); assert.ok(Math.hypot(r[0] - q[0], r[1] - q[1]) < 14, `${r} for ${q}`); await a.key('z', 'Control');
    // Let go beside the canvas: nothing, and the browser is there again.
    await a.twice(to); await pick('Time'); const s = await a.at('.found [data-key="artlux/damper@1"] b'); await m.move(...s); await m.down(); await m.move(w - 60, 300, { steps: 6 }); await a.wait(30); assert.ok(await a.has('.ghost-node.no')); await m.up(); await a.wait(60); assert.equal(await nodes(), n); assert.equal(await a.has('.add:not(.gone)'), true); await a.key('Escape');
  });
  await step('a note: words on the canvas', async () => {
    const n = await past(), id = () => a.page.evaluate(() => document.querySelector('.n.note')?.dataset.n), text = () => a.project(p => Object.values(p.root.nodes).find(x => x.use === 'artlux/note@1')?.set?.Text), width = () => a.project(p => Object.values(p.root.nodes).find(x => x.use === 'artlux/note@1')?.set?.Width ?? 260);
    await a.twice([Math.round(w * 0.5), 110]); await k.type('note'); await a.wait(80); await a.key('Enter'); await a.wait(100); await k.type('The evening begins here'); await a.key('Enter', 'Control'); assert.equal(await text(), 'The evening begins here'); const note = `.n[data-n="${await id()}"]`;
    await a.twice(note); await k.type(' and more'); await a.key('Escape'); assert.equal(await text(), 'The evening begins here', 'given up'); assert.ok(await a.has(note), 'still there');
    await a.twice(note); await a.key('End'); await k.type('.'); const at = await a.empty(); await a.page.mouse.click(...at); await a.wait(80); assert.equal(await text(), 'The evening begins here.'); const p = await past();
    const g = await a.at(`${note} .wide`); await a.drag(g, [g[0] + 80, g[1]]); assert.ok(await width() > 300); assert.equal(await past(), p + 1, 'one step'); assert.equal(await a.count(`${note} .r`), 0, 'no pins');
    while (await past() > n) await a.key('z', 'Control');
  });
  await step('F1 on a chosen node: its help, over the work', async () => {
    await a.twice(await a.empty()); await k.type('damper'); await a.wait(80); await a.key('Enter'); await a.page.mouse.move(w / 2, 20); const was = await doc(), n = await past(); assert.ok(await a.has('.insp .ask-help')); await a.key('F1'); await until('it plays', () => a.has(inHelp('.n'))); assert.equal(await title(), 'Help: Damper'); await a.wait(300); await looksAt('help');
    await closer(a, inHelp('.n[data-n="lfo"]'), inHelp('.cv.less'));
    const now = () => a.text(inHelp('.n [data-pin="Wave"] .v')), first = await now(); await until('its values move', async () => (await now()) !== first); assert.equal(await a.has(inHelp('.rail')), false);
    // Everything can be changed in it: the piece never hears of it.
    const c = await a.count(inHelp('.world > .n')); await a.click(inHelp('.n[data-n="lfo"] > .h .nm')); await a.key('Delete'); assert.equal(await a.count(inHelp('.world > .n')), c - 1); await a.key('z', 'Control'); assert.equal(await a.count(inHelp('.world > .n')), c); await a.key('Delete'); await a.button('Start again', '.helpbox'); await a.wait(200); assert.equal(await a.count(inHelp('.world > .n')), c);
    assert.equal(await doc(), was); assert.equal(await past(), n); assert.equal(await helps(), 1, 'one piece of help plays');
  });
  await step('Read: the words of the page beside the patch', async () => {
    const size = () => a.page.evaluate(() => document.querySelector('.helpbox .ixc.inside').getBoundingClientRect().width), full = await size(); assert.equal(await a.has('.help-read'), false, 'folded at first'); await a.button('Read', '.help-head'); await a.wait(150); await looksAt('read');
    const { nodeSheet } = await import('@artlux/ix-contracts'), s = nodeSheet('artlux/damper@1'); assert.equal(await a.text('.help-read p'), s.about); assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('.help-read dt')].map(e => e.textContent)), [...s.in, ...s.set, ...s.out].map(p => p.name)); assert.ok(await size() < full && await size() > 700, 'the patch has room');
    await a.click('.help-head [aria-label="Before"]'); await a.wait(200); assert.match(await a.text('.help-read p'), /^(?!.*undefined).{8}/); assert.notEqual(await a.text('.help-read p'), s.about, 'it stays open, and tells of the next'); await a.click('.help-head [aria-label="Next"]'); await a.wait(200); await a.button('Read', '.help-head'); await a.wait(60); assert.equal(await a.has('.help-read'), false); assert.equal(await size(), full);
  });
  await step('the piece goes on under it', async () => { const t = () => a.page.evaluate(() => window.demo.sim.play.visit.now); const x = await t(); await a.wait(300); assert.ok(await t() > x + 200); });
  await step('F1 in the help changes the patch, and the shelf goes on', async () => {
    await a.click(inHelp('.n[data-n="lfo"] > .h .nm')); await a.key('F1'); await a.wait(200); assert.equal(await title(), 'Help: LFO'); assert.equal(await a.count('.helpbox'), 1); await a.click('.help-head [aria-label="Next"]'); await a.wait(200); assert.equal(await title(), 'Help: Damper'); await a.click('.help-head [aria-label="Before"]'); await a.wait(200); assert.equal(await title(), 'Help: LFO'); assert.equal(await helps(), 1);
  });
  await step('nodes of the help are copied into the piece', async () => {
    await a.click('.help-head [aria-label="Next"]'); await until('Damper', () => a.has(inHelp('.n[data-n="damper"]'))); const n = await nodes(); await a.click(inHelp('.n[data-n="lfo"] > .h .nm')); await a.clip('copy'); await a.click('.help-head .x'); assert.equal(await a.has('.helpbox'), false); assert.equal(await helps(), 0, 'and it has stopped');
    await a.move(await a.empty()); await a.clip('paste'); assert.equal(await nodes(), n + 1); await a.key('z', 'Control');
    await a.click(head('damper')); await a.key('F1'); await until('again', () => a.has(inHelp('.n[data-n="damper"]'))); await a.click(inHelp('.n[data-n="lfo"] > .h .nm')); await a.key('Escape'); assert.ok(await a.has('.helpbox'), 'the first Escape lets the node go'); await a.key('Escape'); assert.equal(await a.has('.helpbox'), false, 'the next one closes');
  });
  await step('all of it with the button', async () => {
    await a.click(head('damper')); await a.key('F1'); await until('again', () => a.has(inHelp('.n[data-n="damper"]'))); const n = await nodes(), wires = await a.project(p => p.root.wires.length); await a.button('Copy', '.helpbox'); assert.match(await a.text(inHelp('.toast')), /Ctrl\+V/); await a.click('.help-head .x'); await a.move(await a.empty()); await a.clip('paste'); assert.equal(await nodes(), n + 3); assert.equal(await a.project(p => p.root.wires.length), wires + 1); await a.key('z', 'Control');
  });
  await step('Learn: the lessons, and all help', async () => {
    const was = await doc(); await a.click('.rail .learn'); assert.equal(await title(), 'Learn'); assert.equal(await a.count('[data-lesson]'), 2); assert.equal(await a.count('[data-help]'), 3); await looksAt('list');
    await a.click('[data-lesson="soft"]'); await until('it plays', () => a.has(inHelp('.n'))); assert.equal(await a.count('.steps li'), 3); await a.click('.steps input', 0); await a.click('.steps input', 1); await looksAt('lesson'); await a.click('.steps input', 1); await a.click('.steps .bt'); await a.wait(200); assert.match(await title(), /^Lesson 2: Two states/); await a.click('.steps input', 0);
    await a.button('All help', '.helpbox'); assert.equal(await a.text('[data-lesson="soft"] .kd'), '1 of 3'); assert.equal(await a.text('[data-lesson="states"] .kd'), '✓'); await a.key('Escape'); assert.equal(await a.has('.helpbox'), false); assert.equal(await doc(), was);
  });
  await step('the ? in the browser, and F1 with no help', async () => {
    await a.twice(await a.empty()); await k.type('lfo'); await a.wait(80); await a.key('F1'); await a.wait(200); assert.equal(await title(), 'Help: LFO'); await a.click('.help-head .x'); await a.twice(await a.empty()); await k.type('damper'); await a.wait(80); await a.click('.found .ask-help'); await a.wait(200); assert.equal(await title(), 'Help: Damper'); await a.click('.help-head .x');
    await a.click(head('switch')); await a.page.mouse.move(w / 2, 20); await a.key('F1'); assert.equal(await a.has('.helpbox'), false); assert.match(await a.text('.toast'), /no help for Route/);
    await a.click(head('switch')); await a.move(head('logic')); await a.key('F1'); await a.wait(200); assert.equal(await title(), 'Help: Automata', 'the one under the pointer'); await a.key('Escape'); await a.key('Escape'); assert.equal(await a.has('.helpbox'), false); await a.key('ArrowRight'); assert.ok(await a.page.evaluate(() => !!document.activeElement.closest('.ixc')), 'the keys are back');
  });
  await step('Escape goes to the patch first, and what was changed in it is kept', async () => {
    await a.click('.rail .learn'); await a.click('[data-lesson="states"]'); await until('it plays', () => a.has(inHelp('.n'))); assert.ok(await a.page.evaluate(() => document.activeElement.matches('.ixc.inside')), 'the keys are in the patch');
    await a.click(inHelp('.n[data-n="logic"] > .h .nm')); await a.key('Enter'); assert.ok((await a.text(inHelp('.crumbs'))).includes('›')); await a.key('Escape'); await a.key('Escape'); assert.equal((await a.text(inHelp('.crumbs'))).includes('›'), false, 'one level up'); assert.ok(await a.has('.helpbox'));
    await a.click(inHelp('.n[data-n="logic"] > .h .nm')); await a.type(inHelp('.insp [aria-label="Name"]'), 'Mine'); await a.click(inHelp('.insp [aria-label="Name"]')); await a.key('Escape'); assert.ok(await a.has('.helpbox'), 'a field gives up first'); const name = () => a.text(inHelp('.n[data-n="logic"] > .h .nm')); assert.equal(await name(), 'Mine');
    await a.click(inHelp('.n[data-n="logic"] > .h .nm')); await a.page.focus('.help-head [aria-label="Close"]'); await a.key('Escape'); assert.ok(await a.has('.helpbox'), 'from the bar over it too'); await a.key('Escape'); assert.equal(await a.has('.helpbox'), false);
    await a.click('.rail .learn'); await a.click('[data-lesson="states"]'); await until('it plays', () => a.has(inHelp('.n'))); assert.equal(await name(), 'Mine', 'kept'); await a.button('Undo', '.helpbox'); assert.equal(await name(), 'Logic'); await a.button('Redo', '.helpbox');
    await a.button('Start again', '.helpbox'); await a.wait(200); assert.equal(await name(), 'Logic', 'as it was'); assert.equal(await helps(), 1);
  });
  await step('F1 in a lesson, and back to it', async () => {
    await a.click(inHelp('.n[data-n="logic"] > .h .nm')); await a.key('Delete'); await a.key('F1'); await a.wait(150); assert.equal(await title(), 'Learn'); await a.click('[data-help="artlux/lfo@1"]'); await a.wait(200); await a.click('.help-head [aria-label="Next"]'); await a.wait(200); assert.equal(await title(), 'Help: Damper');
    await a.button('Back to lesson 2', '.helpbox'); await a.wait(250); assert.match(await title(), /^Lesson 2/); assert.equal(await a.has(inHelp('.n[data-n="logic"]')), false, 'as one left it'); await a.button('Start again', '.helpbox'); await a.wait(200);
    assert.equal(await a.page.evaluate(() => document.querySelector('.helpbox').getAttribute('aria-modal')), 'true');
  });
  await step('after a tick the keys are in the patch', async () => { await a.click('.steps input', 0); assert.ok(await a.page.evaluate(() => document.activeElement.matches('.ixc.inside'))); await a.click('.steps input', 0); await a.key('i'); assert.equal(await a.has(inHelp('.insp')), false); assert.ok(await a.has('.steps li'), 'the steps stay'); await a.key('i'); await a.key('Escape'); assert.equal(await a.has('.helpbox'), false); });
  await step('nothing of the room in the help', async () => {
    await a.click(head('damper')); await a.key('F1'); await until('it plays', () => a.has(inHelp('.n'))); const l = await a.page.evaluate(() => [...document.querySelectorAll('.helpbox button')].map(e => `${e.textContent} ${e.getAttribute('aria-label') ?? ''}`)); assert.deepEqual(l.filter(t => /Send to|Blackout|Identify|Full screen|own window/i.test(t)), []); await a.key('Escape'); while (await a.has('.helpbox')) await a.key('Escape');
  });
  await step('the browser goes away with what it was opened for', async () => {
    await a.click(head('damper')); await a.page.evaluate(() => window.demo.edit([{ do: 'addNode', graph: 'root', id: 'gone', node: { use: 'artlux/lfo@1', at: [-400, -400] } }])); await a.wait(100); await a.button('Fit'); await a.wait(100); await a.drag(out(['gone', 'Wave']), await a.empty()); assert.ok(await a.has('.add'));
    assert.match(await a.text('.found .item .to') ?? '', /^→ /); const p = await a.page.evaluate(() => { const i = document.querySelector('.add input'); return [i.getAttribute('role'), !!document.getElementById(i.getAttribute('aria-controls')), i.getAttribute('aria-activedescendant') && !!document.getElementById(i.getAttribute('aria-activedescendant'))]; }); assert.deepEqual(p, ['combobox', true, true]);
    await a.page.evaluate(() => window.demo.edit([{ do: 'removeNode', graph: 'root', id: 'gone' }])); await a.wait(150); assert.equal(await a.has('.add'), false); assert.match(await a.text('.toast'), /is gone/);
  });
  await a.page.close();
  await ownNode(b, w, h); await files(b, w, h);
  return `${n} steps, ${await helped(b, w, h)} patches`;
}

/** 300 nodes that all move, at rest and under the hand: how long our own work takes in each image. */
async function speed(b) {
  const a = await open(b, 1440, 900, '?nodes=300'), at = async (name, f, ms = 2500) => {
    await a.page.evaluate(() => { const o = window.measured = { gaps: [], long: 0, last: 0, on: true }; o.seen = new PerformanceObserver(l => { o.long += l.getEntries().length; }); o.seen.observe({ entryTypes: ['longtask'] }); const f = t => { if (o.last) o.gaps.push(t - o.last); o.last = t; if (o.on) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const m0 = await a.page.metrics(); await f(ms); const m1 = await a.page.metrics();
    const r = await a.page.evaluate(() => { const o = window.measured; o.on = false; o.seen.disconnect(); const g = o.gaps.sort((x, y) => x - y); return { images: g.length, mean: g.reduce((x, y) => x + y, 0) / g.length, p99: g[Math.floor(g.length * 0.99)], worst: g.at(-1), long: o.long }; });
    const per = k => +(((m1[k] - m0[k]) * 1000) / r.images).toFixed(2);
    console.log(`  ${name}: ${(1000 / r.mean).toFixed(1)} images/s, 99 % under ${r.p99.toFixed(1)} ms, worst ${r.worst.toFixed(1)} ms, ${r.long} long tasks; script ${per('ScriptDuration')} + style ${per('RecalcStyleDuration')} + layout ${per('LayoutDuration')} ms an image`);
    return r;
  };
  const rest = await at('300 nodes at rest', ms => a.wait(ms));
  await a.button('Fit');
  await at('everything in view', ms => a.wait(ms));
  const p = await a.at(`${node('n152')} > .h`), sweep = async () => { for (let i = 0; i < 120; i++) { await a.page.mouse.move(p[0] + i * 2, p[1] + 40 * Math.sin(i / 9)); await a.wait(12); } };
  await at('a node under the hand', async () => { await a.page.mouse.move(...p); await a.page.mouse.down(); await sweep(); await a.page.mouse.up(); });
  const e = await a.empty();
  await at('the view under the hand', async () => { await a.page.mouse.move(...e); await a.page.mouse.down(); for (let i = 0; i < 120; i++) { await a.page.mouse.move(e[0] - i * 3, e[1] - i); await a.wait(12); } await a.page.mouse.up(); });
  const edit = await a.page.evaluate(async () => { const t = []; for (let i = 0; i < 20; i++) { const n = document.querySelector('.n .num'), s = performance.now(); n.focus(); n.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await new Promise(r => queueMicrotask(r)); t.push(performance.now() - s); await new Promise(r => requestAnimationFrame(r)); } return t.sort((x, y) => x - y); });
  console.log(`  an edit, from the key to the page: median ${edit[10].toFixed(1)} ms, worst ${edit.at(-1).toFixed(1)} ms`);
  const opens = [];
  for (let i = 0; i < 6; i++) { opens.push(await a.page.evaluate(() => { const e = document.querySelector('.ixc'), s = performance.now(); e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); return new Promise(r => { const f = () => { if (document.querySelector('.add')) { document.querySelector('.add').getBoundingClientRect(); r(performance.now() - s); } else setTimeout(f, 0); }; f(); }); })); await a.key('Escape'); }
  console.log(`  the node browser opens: ${opens.map(x => x.toFixed(0)).join(', ')} ms`);
  await a.click('.rail .learn'); await a.click('[data-help="artlux/damper@1"]'); await a.wait(400); const help = await at('300 nodes with a help patch over them', ms => a.wait(ms));
  assert.deepEqual(a.errors, []); assert.ok(rest.mean < 17.5, 'less than 60 images a second'); assert.ok(help.mean < 17.5, 'the help slows the piece'); assert.ok(Math.max(...opens) < 50, 'the browser opens slowly');
}

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const b = await start();
  try {
    if (process.argv.includes('first')) { for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await walk(b, w, h)} steps`); return; }
    if (process.argv.includes('content')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await content(b, w, h, looks, shots)} steps on the content`); return; }
    if (process.argv.includes('controls')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await controls(b, w, h, looks, shots)} steps on the controls`); return; }
    if (process.argv.includes('show')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await show(b, w, h, looks, shots)} steps on the show`); return; }
    if (process.argv.includes('frames')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await frames(b, w, h, looks, shots)} steps on ForEach and Repeat`); await framesSpeed(b); return; }
    if (process.argv.includes('cables')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await cables(b, w, h, looks, shots)} steps on the cables`); await cablesSpeed(b); return; }
    if (process.argv.includes('code')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await code(b, w, h, looks, shots)} steps on the code`); return; }
    if (process.argv.includes('library')) { for (const [w, h] of [[1280, 720], [1440, 900]]) console.log(`ok  ${w}x${h}: ${await library(b, w, h, looks, shots)} steps on the Library`); return; }
    if (process.argv.includes('scenes')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await scenes(b, w, h, looks, shots)} steps on the scenes`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await whiles(b, w, h, looks, shots)} steps on While`); return; }
    if (process.argv.includes('looks')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await pictures(b, w, h, looks, shots)} steps on the live pictures`); await many(b); return; }
    if (process.argv.includes('crowded')) { await crowded(b); return; }
    if (process.argv.includes('timeline')) { for (const [w, h] of [...SIZES, [1280, 720]].filter(s => !process.env.IX_SIZE || String(s[0]) === process.env.IX_SIZE)) console.log(`ok  ${w}x${h}: ${await timeline(b, w, h, looks, shots)} steps on the timeline`); return; }
    if (process.argv.includes('while')) { for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await whiles(b, w, h, looks, shots)} steps on While`); return; }
    if (process.argv.includes('details')) { for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await details(b, w, h)} steps on the details`); return; }
    if (process.argv.includes('windows')) { for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await windows(b, w, h)} steps on the windows`); return; }
    if (process.argv.includes('learn')) { for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await learn(b, w, h)} of the browser and the help`); console.log(`ok  1280x720: ${await helped(b, 1280, 720)} patches of the help`); return; }
    if (process.argv.includes('outputs')) { for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await outputs(b, w, h)} steps on the outputs`); return; }
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await walk(b, w, h)} steps`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await outputs(b, w, h)} steps on the outputs`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await windows(b, w, h)} steps on the windows`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await details(b, w, h)} steps on the details`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) { for (const [w, h] of SIZES) console.log(`ok  ${w}x${h}: ${await learn(b, w, h)} of the browser and the help`); console.log(`ok  1280x720: ${await helped(b, 1280, 720)} patches of the help`); }
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await timeline(b, w, h, looks, shots)} steps on the timeline`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await content(b, w, h, looks, shots)} steps on the content`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await controls(b, w, h, looks, shots)} steps on the controls`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await pictures(b, w, h, looks, shots)} steps on the live pictures`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await show(b, w, h, looks, shots)} steps on the show`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await code(b, w, h, looks, shots)} steps on the code`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await frames(b, w, h, looks, shots)} steps on ForEach and Repeat`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await cables(b, w, h, looks, shots)} steps on the cables`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [...SIZES, [1280, 720]]) console.log(`ok  ${w}x${h}: ${await scenes(b, w, h, looks, shots)} steps on the scenes`);
    if (!process.argv.includes('speed') && !process.argv.includes('empty')) for (const [w, h] of [[1280, 720], [1440, 900]]) console.log(`ok  ${w}x${h}: ${await library(b, w, h, looks, shots)} steps on the Library`);
    if (!process.argv.includes('speed')) for (const [w, h] of SIZES) { await begin(b, w, h); console.log(`ok  ${w}x${h}: an empty project`); }
    if (!process.argv.includes('empty')) { await speed(b); await framesSpeed(b); await cablesSpeed(b); await crowded(b); await many(b); }
    console.log(`ok  ${((Date.now() - began) / 1000).toFixed(0)} s`);
  } finally { await b.stop(); }
})().catch(e => { console.error(process.argv.includes("empty") ? e.stack : e.message); process.exitCode = 1; });
