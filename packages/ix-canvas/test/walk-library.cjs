// The Library: the way of the first five minutes, and what one does with a block: `node test/walk.cjs library`.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
const node = id => `[data-n="${id}"]`, card = k => `.lib .card[data-key="${k}"]`, tile = f => `[data-key="file:assets/${f}"]`, z = 'z', field = n => `.insp [aria-label="${n}"]`;
exports.library = async (b, w, h, looks, shots) => {
  let a = await open(b, w, h, '?blocks&empty=plain'), count = 0;
  const shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-library-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; try { await f(); await shot(`${String(count).padStart(2, '0')}-${name}`); assert.deepEqual(await a.page.evaluate(looks), []); assert.deepEqual(a.errors, []); } catch (e) { await shot(`FAILED-${count}-${name}`); e.message = `${w}x${h}, ${name}: ${e.message}`; if (!process.env.IX_ALL) throw e; console.error(e.message); process.exitCode = 1; for (let i = 0; i < 3; i++) await a.key('Escape'); a.errors.length = 0; } };
  const past = () => a.project((p, d) => d.history.past.length), until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  const root = () => a.project(p => p.root), machine = async () => { const g = await root(); return Object.values(g.nodes).find(n => n.machine).machine; }, undo = async n => { while (await past() > n) await a.key(z, 'Control'); };
  const stateOf = async name => { const m = await machine(), id = Object.keys(m.states).find(s => m.states[s].name === name); assert.ok(id, `no state ${name}: ${Object.values(m.states).map(s => s.name)}`); return id; }, open_ = async s => { if (!await a.page.evaluate(s => [...document.querySelectorAll('.lib h4 button')].find(e => e.textContent.slice(1) === s)?.getAttribute('aria-expanded') === 'true', s)) await a.page.evaluate(s => [...document.querySelectorAll('.lib h4 button')].find(e => e.textContent.slice(1) === s).click(), s); await a.wait(60); };
  const see = async k => { await a.page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), card(k)); await a.wait(40); };
  const carry = async (from, to) => { const p = await a.at(to); await a.page.evaluate((from, p) => { const d = new DataTransfer(), e = document.querySelector(from), t = document.elementFromPoint(...p), ev = k => new DragEvent(k, { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], dataTransfer: d }); e.dispatchEvent(ev('dragstart')); t.dispatchEvent(ev('dragenter')); t.dispatchEvent(ev('dragover')); document.elementFromPoint(...p).dispatchEvent(ev('drop')); e.dispatchEvent(ev('dragend')); }, from, p); await a.wait(150); };

  await step('an empty piece: blocks first, nodes folded', async () => {
    const heads = await a.page.evaluate(() => [...document.querySelectorAll('.lib h4 button')].map(e => [e.textContent.slice(1), e.getAttribute('aria-expanded')])); assert.deepEqual(heads.slice(0, 2), [['Welcome', 'true'], ['Tell', 'true']]); assert.ok(heads.some(([n, o]) => n === 'Patches' && o === 'false'), JSON.stringify(heads)); assert.ok(await a.has(card('artlux/film'))); assert.equal(await past(), 0);
    // The categories of nodes are shut at first: one is opened to read its groups, and shut again.
    await open_('3D'); assert.ok((await a.page.evaluate(() => [...document.querySelectorAll('.cards-of .group')].map(e => e.textContent))).includes('Shapes'), 'the categories of nodes have their groups'); await a.page.evaluate(() => [...document.querySelectorAll('.lib h4 button')].find(e => e.textContent.slice(1) === '3D').click()); await a.wait(60);
  });
  await step('Enter on the first block: a Logic and a screen come along', async () => {
    await a.click(card('artlux/attract')); assert.ok(await a.has('.chosen')); await shot('chosen'); await a.key('Enter'); await a.wait(300);
    const g = await root(), m = await machine(); assert.equal(await past(), 1); assert.deepEqual(Object.values(m.states).map(s => s.name), ['Attract']); assert.ok(g.wires.some(x => x.from[1] === 'Wall' && g.nodes[x.to[0]].use === 'artlux/screen@1')); await a.button('Fit');
    await undo(0); assert.equal(Object.keys((await root()).nodes).length, 0); await a.key('y', 'Control'); assert.equal(await past(), 1); await a.button('Fit');
  });
  await step('dragged onto the Logic: a state more', async () => {
    const n = await past(), to = await a.page.evaluate(() => { const r = document.querySelector('.ab').getBoundingClientRect(); return [r.right - 12, r.bottom - 8]; }); await see('artlux/film');
    const said = await a.drag(card('artlux/film'), to, async () => { await shot('over-the-logic'); assert.ok(await a.has('.ab.drop')); return a.text('.ghost-node'); }); assert.equal(said, 'A new state will play Film'); assert.equal(await past(), n + 1); await stateOf('Film'); await undo(n); await a.key('y', 'Control');
    await see('artlux/quiz'); await a.twice(card('artlux/quiz')); await a.wait(100); assert.equal(await past(), n + 2); await stateOf('Quiz'); await a.wait(100); assert.ok(await a.page.evaluate(() => { const r = document.querySelector('.cv').getBoundingClientRect(); return ['.n[data-n="quiz"]', '.n[data-n="logic"]'].every(q => { const b = document.querySelector(q).getBoundingClientRect(); return b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom; }); }), 'what was put is seen'); await a.button('Fit'); await a.wait(100);
  });
  await step('what lacks is said, and leads there', async () => { await until('the line', () => a.has('.lacking')); if (await a.has('.lacking .rest')) await a.click('.lacking .rest'); await shot('things'); assert.match(await a.text('.lacking'), /Film needs a film/); await a.page.evaluate(() => [...document.querySelectorAll('.lacking button')].find(e => /Film needs/.test(e.textContent)).click()); await a.wait(150); assert.ok(await a.has(`${node('film')}.sel`)); });
  await step('a film onto the block Film', async () => {
    const n = await past(); await a.key('a'); await until('the files', () => a.has(tile('waves.mp4'))); await a.button('Fit'); await a.wait(150); await carry(tile('waves.mp4'), `${node('film')} > .h .nm`); assert.equal(await past(), n + 1); const g = await root(), x = g.wires.find(x => x.to[0] === 'film' && x.to[1] === 'Film'); assert.equal(g.nodes[x.from[0]].set.File, 'assets/waves.mp4'); await a.key('a'); await a.button('Fit'); await a.wait(100); await until('nothing lacks for it', async () => !/needs a film/.test(await a.text('.lacking') ?? ''));
  });
  await step('three arrows, and each waits for the right thing', async () => {
    const n = await past(), ids = { a: await stateOf('Attract'), f: await stateOf('Film'), q: await stateOf('Quiz') }, pull = async (x, y) => { await a.key('Escape'); const p = await a.page.evaluate(s => { const r = document.querySelector(`[data-state="${s}"] .tr`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, x); await a.drag(p, `[data-state="${y}"] b`); };
    await pull(ids.a, ids.f); await pull(ids.f, ids.q); await pull(ids.q, ids.a); const m = await machine(); assert.equal(await past(), n + 3);
    assert.deepEqual(m.arrows.map(x => x.when), [{ word: 'Start' }, { block: 'finished' }, { block: 'finished' }]); assert.ok((await root()).wires.some(x => x.from[0] === x.to[0] && x.from[1] === 'Start' && x.to[1] === 'Start')); await a.button('Fit'); await a.wait(100);
  });
  await step('it plays: a touch, the film, the quiz', async () => {
    const at = () => a.page.evaluate(() => document.querySelector('[data-state].act b')?.firstChild.textContent); await until('Attract plays', async () => await at() === 'Attract');
    await a.click(`[data-state="${await stateOf('Quiz')}"] b`); await a.button('▶ Go to this state now'); await until('Quiz plays', async () => await at() === 'Quiz'); assert.equal(await a.has('.lacking'), !!(await a.text('.lacking')));
  });
  await step('Details of a block: a sentence for each input, and where it comes from', async () => {
    await a.click(`${node('film')} > .h .nm`); assert.match(await a.text('.origin'), /ArtLux, version \d+\. Not changed\./); const n = await past(); await shot('details');
    await a.type(field('Title'), 'The night sea'); assert.equal((await root()).nodes.film.in.Title.value, 'The night sea'); await undo(n);
    await a.click(`${node('quiz')} > .h .nm`); await a.click('.insp summary'); await a.wait(60); assert.ok(await a.count('.insp .row.begins') >= 3); await a.page.evaluate(() => document.querySelector('.insp .row.begins').scrollIntoView({ block: 'start' })); await shot('questions'); await a.page.evaluate(() => document.querySelector('.origin').scrollIntoView({ block: 'end' }));
  });
  await step('Try plays beside the piece, and stops', async () => {
    const n = await past(); await a.page.evaluate(() => { document.querySelector('.cards-of').scrollTop = 0; }); await see('artlux/film'); await a.click(card('artlux/film')); await a.button('Try', '.lib'); await until('a picture', () => a.has('.trying .stage img')); assert.equal(await a.page.evaluate(() => window.helps), 1); await shot('try'); await a.button('Next', '.lib');
    await see('artlux/menu'); await a.click(card('artlux/menu')); await until('it stopped', () => a.page.evaluate(() => window.helps === 0)); await a.button('Try', '.lib'); await until('the table', () => a.has('.trying .ixp')); await a.wait(500); await shot('try-puck'); await a.button('Stop', '.lib'); assert.equal(await a.page.evaluate(() => window.helps), 0);
    await open_('Patches'); await see('artlux/soft-follow'); await a.click(card('artlux/soft-follow')); await a.button('Try', '.lib'); await a.wait(400); await shot('try-values'); assert.ok(await a.has('.reading')); await a.button('Stop', '.lib'); assert.equal(await past(), n);
  });
  await step('search finds blocks and nodes', async () => {
    const n = await past(); await a.click('.lib header input'); await a.page.keyboard.type('film'); await a.wait(100); const l = await a.page.evaluate(() => [...document.querySelectorAll('.lib .card')].map(e => e.dataset.key)); assert.equal(l[0], 'artlux/film'); assert.ok(l.includes('artlux/video-file@1')); await a.key('ArrowDown'); assert.ok(await a.has(`${card('artlux/film')}.on`)); await a.key('Escape'); assert.equal(await a.page.evaluate(() => document.querySelector('.lib input').value), ''); await a.key('Escape'); assert.equal(await past(), n);
  });
  await step('click, then click: it is in the hand', async () => {
    const n = await past(); await see('artlux/slides'); await a.click(card('artlux/slides')); await a.button('Place', '.lib'); const p = await a.empty(); await a.page.mouse.move(p[0] - 20, p[1] - 20); await a.page.mouse.move(...p, { steps: 4 }); await a.wait(60); assert.equal(await a.text('.ghost-node'), 'Slides'); await a.page.mouse.down(); await a.page.mouse.up(); await a.wait(150); assert.equal(await past(), n + 1); assert.ok(await a.has(node('slides'))); assert.equal(await a.has('.ghost-node'), false); await undo(n);
    await a.button('Place', '.lib'); await a.page.mouse.move(...p); await a.key('Escape'); assert.equal(await past(), n); assert.equal(await a.has('.ghost-node'), false);
  });
  await step('onto a state that is there: it plays it', async () => {
    const n = await past(), f = await stateOf('Quiz'), was = Object.keys((await machine()).states).length; await see('artlux/slides'); const said = await a.drag(card('artlux/slides'), `[data-state="${f}"] b`, () => a.text('.ghost-node')); assert.equal(said, 'Quiz will play Slides'); const m = await machine(); assert.equal(Object.keys(m.states).length, was); assert.equal(m.states[f].play, 'slides'); await undo(n);
  });
  await step('the same block twice is two; Ctrl+D stays one', async () => {
    const n = await past(); await see('artlux/film'); await a.twice(card('artlux/film')); await a.wait(100); const m = await machine(); assert.ok(Object.values(m.states).some(s => s.name === 'Film 2'), JSON.stringify(Object.values(m.states).map(s => s.name))); assert.equal(await a.project(p => Object.values(p.blocks).filter(b => b.from).length), 4); await undo(n);
    await a.click(`${node('film')} > .h .nm`); await a.key('d', 'Control'); await a.wait(120); const uses = await a.project(p => Object.values(p.root.nodes).filter(x => x.use === 'block:film').length); assert.equal(uses, 2);
    await a.button('Make it its own', '.insp'); await a.wait(120); assert.equal(await a.project(p => Object.values(p.root.nodes).filter(x => x.use === 'block:film').length), 1); await undo(n);
  });
  await step('keep it: what is missing is said, and it stands under Mine', async () => {
    const n = await past(); await a.click(`${node('quiz')} > .h .nm`); await a.button('Keep in the Library…', '.insp'); assert.ok(await a.has('.keeper')); await a.page.evaluate(() => { document.activeElement.select(); }); await a.page.keyboard.type('Our quiz'); await shot('keep'); assert.deepEqual(await a.page.evaluate(looks), []);
    await a.page.click('.keeper textarea', { count: 3 }); await a.key('Backspace'); await a.wait(60); assert.match(await a.text('.keeper ul'), /A sentence that says what one sees/); await shot('keep-missing'); await a.page.keyboard.type('Three questions about us.'); await a.button('Keep', '.keeper'); await until('it is kept', async () => !(await a.has('.keeper'))); assert.equal(await past(), n + 1);
    assert.match(await a.text('.origin'), /Mine, version 1\. Not changed\./); await a.click('.lib .tabs button', 1); assert.ok(await a.has(card('mine/our-quiz'))); assert.equal(await a.project(p => p.blocks.quiz.from.library), 'mine');
  });
  await step('changed inside: it says so, and can be put back', async () => {
    const n = await past(); await a.button('Enter', '.insp'); await a.wait(200); await a.button('Fit'); await a.click('.lib .tabs button', 0); assert.equal(await a.page.evaluate(() => document.querySelector('.lib h4 button').textContent.slice(1)), 'Patches'); await shot('inside');
    await see('artlux/soft-follow'); await a.twice(card('artlux/soft-follow')); await a.wait(120); assert.equal(await past(), n + 1); await a.button('↑ Back'); await a.wait(150); await a.click(`${node('quiz')} > .h .nm`); assert.match(await a.text('.origin'), /Changed here/); await a.button('Put it back…', '.insp'); await a.wait(120); await shot('put-back'); await a.button('Put it back', '.sure'); await a.wait(150); assert.match(await a.text('.origin'), /Not changed/); assert.equal(await past(), n + 2); await a.key(z, 'Control'); assert.match(await a.text('.origin'), /Changed here/); await undo(n);
  });
  await step('a new version: seen, kept away, taken, undone', async () => {
    const n = await past(); await a.click(`${node('film')} > .h .nm`); await a.type(field('Title'), 'Waves'); const before = await root(); await a.page.evaluate(() => window.blocks.next('artlux', 'film', 'Seconds')); await a.wait(100); assert.match(await a.text('.origin'), /Version \d+ is there/);
    await a.button('See what changes', '.insp'); await a.wait(60); assert.match(await a.text('.origin .sure'), /New input: Speed/); assert.match(await a.text('.origin .sure'), /Input that goes: Seconds/); await a.page.evaluate(() => document.querySelector('.origin .sure').scrollIntoView({ block: 'end' })); await shot('update'); await a.button('Keep mine', '.insp'); assert.match(await a.text('.origin'), /you keep yours/); assert.equal(await past(), n + 1);
    await a.button('See what changes', '.insp'); await a.button('Update', '.insp'); await a.wait(120); const g = await root(); assert.equal(await past(), n + 2); assert.equal(g.nodes.film.in.Title.value, 'Waves'); assert.equal(g.wires.length, before.wires.length); assert.ok(await a.has(field('Speed'))); await a.key(z, 'Control'); assert.deepEqual(await root(), before); await undo(n);
  });
  await step('a file chosen inside, with no place in the new version, is named', async () => {
    const n = await past(); await a.project((p, d) => d.edit([{ do: 'addNode', graph: 'block:film', id: 'own', node: { use: 'artlux/video-file@1', at: [0, 900], set: { File: 'assets/waves.mp4' } } }])); await a.click(`${node('film')} > .h .nm`); await a.button('See what changes', '.insp'); await a.wait(60); assert.match(await a.text('.origin .sure'), /Goes: The file "waves\.mp4" in/); assert.doesNotMatch(await a.text('.origin .sure'), /values stay/); await undo(n);
  });
  await step('Keep does not go over the version of somebody else', async () => {
    const n = await past(), off = () => a.page.evaluate(() => document.querySelector('.keeper [type=submit]').disabled), dialog = () => a.button('Keep in the Library…', '.insp');
    await a.click(`${node('quiz')} > .h .nm`);
    await a.page.evaluate(() => window.blocks.next('mine', 'our-quiz', 'Nothing')); await dialog(); assert.match(await a.text('.keeper .newer'), /Version 2 is in the Library.*You began from version 1/); assert.ok(await off()); await a.key('Enter'); assert.ok(await a.has('.keeper')); await shot('keep-newer');
    await a.button('Update first', '.keeper'); await a.wait(120); assert.equal(await a.has('.keeper'), false); assert.match(await a.text('.origin .sure'), /version 2/); assert.equal(await past(), n); await shot('update-first');
    await dialog(); await a.button('Keep as a new block', '.keeper'); await a.wait(60); assert.equal(await a.has('.keeper .newer'), false); assert.equal(await off(), false); await a.key('Escape');
    await dialog(); await a.button('Keep over it…', '.keeper'); await a.wait(60); assert.match(await a.text('.keeper .newer'), /Yours will be version 3/); assert.equal(await off(), false);
    // Once more somebody was faster: the yes was for the version before.
    await a.page.evaluate(() => window.blocks.next('mine', 'our-quiz', 'Nothing')); await a.wait(80); assert.ok(await off()); await a.button('Keep over it…', '.keeper'); await a.wait(60); await a.button('Keep over it', '.keeper'); await until('it is kept', async () => !(await a.has('.keeper'))); assert.equal(await past(), n + 1); assert.match(await a.text('.origin'), /Mine, version 4\. Not changed/);
  });
  await step('the pins say more', async () => {
    const n = await past(); await a.twice(`${node('film')} > .h .nm`); await a.wait(200); await a.button('Fit'); await a.click(`${node('in')} > .h .nm`); await a.click('.insp [aria-label="More about Seconds"]'); await shot('pins'); await a.type(field('Most Seconds'), '30'); await a.type(field('What Seconds does'), 'How long it lasts'); const pin = await a.project(p => p.blocks.film.inputs.find(i => i.name === 'Seconds')); assert.equal(pin.max, 30); assert.equal(pin.about, 'How long it lasts'); await a.choose('.insp [aria-label="Kind of Seconds"]', 'text'); await a.wait(80); assert.match(await a.page.evaluate(() => document.body.textContent), /A wire hangs on "Seconds"/); assert.equal(await a.project(p => p.blocks.film.inputs.find(i => i.name === 'Seconds').kind), 'number'); await undo(n); await a.button('↑ Back');
  });
  await step('Team: a folder is chosen; B closes and opens; the tree takes its place', async () => {
    await a.click('.lib .tabs button', 2); await shot('team'); await a.button('Choose the folder…', '.lib'); await until('the folder', async () => /Nothing is kept here yet/.test(await a.text('.cards-of'))); await a.button('Open the folder', '.lib'); assert.deepEqual(await a.page.evaluate(() => window.blocks.asked.at(-1)), 'open team');
    await a.click(await a.empty()); await a.key('b'); assert.equal(await a.has('.lib'), false); await a.key('b'); assert.ok(await a.has('.lib')); await a.key('t'); assert.ok(await a.has('.tree') && !await a.has('.lib')); await a.key('b'); assert.ok(await a.has('.lib') && !await a.has('.tree')); await a.key('b'); await a.key('b'); await a.click('.lib .tabs button', 0);
  });
  await step('Try goes on when a library is read again', async () => {
    await see('artlux/film'); await a.click(card('artlux/film')); await a.button('Try', '.lib'); await until('a picture', () => a.has('.trying .stage img')); const n = await a.page.evaluate(() => window.blocks.asked.length);
    await a.page.evaluate(() => { const b = window.blocks; b.set('artlux', { blocks: structuredClone(b.views()[0].blocks) }); b.set('mine', { blocks: [...b.views()[1].blocks] }); }); await a.wait(200); assert.equal(await a.page.evaluate(() => window.blocks.asked.length), n); await a.button('Stop', '.lib');
  });
  await step('a library that is slow, away, or has a damaged block', async () => {
    const list = () => a.text('.cards-of'), set = (l, c) => a.page.evaluate((l, c) => window.blocks.set(l, c), l, c); await a.click('.lib .tabs button', 2);
    await set('team', { reading: { done: 0, all: 0 } }); await a.wait(60); assert.match(await list(), /^Reading(?!:)/); assert.doesNotMatch(await list(), /Nothing is kept/); await a.click('.lib .tabs button', 1);
    await set('mine', { reading: { done: 34, all: 100 } }); await a.wait(60); assert.match(await list(), /Reading: 34 of 100/); assert.ok(await a.has(card('mine/our-quiz'))); await shot('reading');
    await a.page.evaluate(() => { const b = window.blocks, v = b.views()[1]; window.kept = v.blocks; b.set('mine', { blocks: [] }); }); await a.click(`${node('quiz')} > .h .nm`); await a.wait(60); assert.match(await a.text('.origin'), /still being read/); assert.doesNotMatch(await a.text('.origin'), /not in the Library/);
    await a.page.evaluate(() => window.blocks.set('mine', { reading: undefined, away: 'The folder cannot be reached. Here is what was there last.', canWrite: false, blocks: window.kept })); await a.wait(60); assert.match(await list(), /cannot be reached/); assert.ok(await a.has(card('mine/our-quiz'))); await shot('away');
    await a.page.evaluate(() => window.blocks.set('mine', { away: undefined, canWrite: true, blocks: [], broken: [{ folder: 'our-quiz', why: 'A file is cut off in the middle', back: { block: 'our-quiz', name: 'Our quiz', versions: [2, 1] } }, { folder: 'other', why: 'It is no block' }] })); await a.wait(60); assert.match(await a.text('.origin'), /damaged in the Library/); await a.click('.lib .bad summary'); assert.match(await a.text('.lib .bad'), /Our quiz is damaged\. A file is cut off/); await shot('damaged');
    await a.button('Take back version 2', '.lib'); await until('it is back', () => a.has(card('mine/our-quiz'))); assert.equal(await a.page.evaluate(() => window.blocks.asked.at(-1)), 'back our-quiz 2'); await a.click('.lib .tabs button', 0);
  });
  await step('the Menu wires itself, in one step, and the puck turns the Object', async () => {
    await see('artlux/object'); await a.twice(card('artlux/object')); await a.wait(150);
    const n = await past(), before = await root(); await see('artlux/menu'); await a.twice(card('artlux/menu')); await a.wait(200); assert.equal(await past(), n + 1); const g = await root(), m = await machine(), wire = (x, y) => g.wires.some(w => w.from.join('.') === x && w.to.join('.') === y), id = Object.keys(g.nodes).find(k => g.nodes[k].use === 'puck:menu');
    assert.ok(g.wires.some(w => w.from[0] === id && g.nodes[w.to[0]].use === 'artlux/table@1'), 'on the table'); assert.ok(wire('logic.State', `${id}.Page`)); assert.ok(Object.values(m.states).some(s => s.name === 'Menu')); const puck = Object.keys(g.nodes).find(k => g.nodes[k].use === 'artlux/puck@1'); assert.ok(wire(`${puck}.Turns`, 'object.Turn')); for (const w of before.wires) assert.ok(wire(w.from.join('.'), w.to.join('.')), 'no wire goes'); await a.button('Fit'); await a.wait(150); await shot('the-menu-lies-free');
    for (const one of [id, puck]) assert.ok(await a.page.evaluate(id => { const q = document.querySelector(`.n[data-n="${id}"]`).getBoundingClientRect(); return [...document.querySelectorAll('.n[data-n]')].every(e => { const r = e.getBoundingClientRect(); return e.dataset.n === id || r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom; }); }, one), `${one} lies on nothing`);
    await a.key(z, 'Control'); assert.deepEqual(await root(), before);
  });
  await a.page.close(); return count;
};
