// One author's day in the real ArtLux Interactive, with real mouse and keyboard: node tests/interactive/author.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Hidden, with a profile and projects in a temporary folder; it builds into dist/interactive-author, never where the app of the owner runs.
// What the author expects is written here from plans/artlux-interactive/build.md (§3, §5, §7, wave 5), not from the code.
if (process.argv.includes('--no-build')) process.env.IX_OUT ??= 'dist/interactive-author';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { spawnSync } = require('node:child_process');
const { build, glass, launch, killAll, until, wait } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-author-'))), at = (...p) => path.join(tmp, ...p);
const profile = at('profile'), recovery = n => path.join(profile, 'recovery', n);
const read = f => fs.readFileSync(f, 'utf8'), json = f => JSON.parse(read(f));
const all = dir => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replace(/\\/g, '/'), read(f)]; }).sort());
const root = dir => json(path.join(dir, 'project.json')).root ?? json(path.join(dir, 'project.json'));
let a = null, done = 0;
const faults = [], denied = [];
async function step(name, f) {
  const t = Date.now();
  try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; }
  done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
const shot = name => a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, `${name}.png`));

/** The app, with every native dialog answered before anything can open one: nothing may ever appear on the screen. */
async function start(args) {
  a = await launch(profile, args);
  await a.folder(null);
  await a.main.run('(electron.dialog.showMessageBox = async () => ({ response: 1 }), electron.dialog.showErrorBox = () => {}, true)');
}
const nodes = () => a.page.evaluate(() => [...document.querySelectorAll('.cv .n[data-n]')].map(e => e.dataset.n).sort());
/** Where a node stands, as the canvas places it (not the screen: a view does not count). */
const spot = id => a.page.evaluate(i => { const e = document.querySelector(`.cv .n[data-n="${i}"]`); return `${e.style.left} ${e.style.top} ${e.style.translate}`; }, id);
const picture = async () => JSON.stringify(await a.page.evaluate(() => [...document.querySelectorAll('.cv .n[data-n]')].map(e => [e.dataset.n, e.style.left, e.style.top, e.querySelector('.h .nm')?.textContent]).sort()));
const click = async (sel, count = 1) => { await a.see(sel); const [x, y] = await a.center(sel); await a.page.mouse.click(x, y, { count }); await wait(60); };
const key = async (k, ...mods) => { for (const m of mods) await a.page.keyboard.down(m); await a.page.keyboard.press(k); for (const m of [...mods].reverse()) await a.page.keyboard.up(m); await wait(60); };
const drag = async (from, to) => { await a.see(from); const [x, y] = await a.center(from), [u, v] = typeof to === 'string' ? await a.center(to) : to, m = a.page.mouse; await m.move(x, y); await m.down(); await m.move((x + u) / 2, (y + v) / 2, { steps: 5 }); await m.move(u, v, { steps: 5 }); await wait(40); await m.up(); await wait(120); };
/** A free place of the canvas, as a share of its size. */
const place = (fx, fy) => a.page.evaluate((x, y) => { const r = document.querySelector('.cv').getBoundingClientRect(); return [r.x + r.width * x, r.y + r.height * y]; }, fx, fy);
/** Double click on an empty place, write, Enter: the id of what appeared. */
async function add(word, fx, fy) {
  const before = await nodes(), [x, y] = await place(fx, fy);
  await a.page.mouse.click(x, y, { count: 2 }); await a.see('.add input');
  await a.page.keyboard.type(word); await wait(80); await a.page.keyboard.press('Enter');
  return until(`a node for "${word}"`, async () => (await nodes()).find(n => !before.includes(n)));
}
const head = id => `.cv .n[data-n="${id}"] > .h .nm`, out = (n, p) => `.r.o[data-node="${n}"][data-pin="${p}"] .s`, into = (n, p) => `.r.i[data-node="${n}"][data-pin="${p}"] .s`;
const wired = (graph, from, to) => graph.wires.some(w => w.from.join('.') === from && w.to.join('.') === to);
const save = async () => { await a.menu('save'); await until('it says so', async () => (await a.text('.saved')) === 'Saved'); await until('no mark in the title', async () => !(await a.title()).startsWith('●')); };
const active = () => a.page.evaluate(() => [...document.querySelectorAll('[data-state].act')].map(e => e.dataset.state).join());
const view = () => a.page.evaluate(() => ({ world: document.querySelector('.world')?.style.transform, tree: !!document.querySelector('.tree'), table: !!document.querySelector('.ixp-table') }));
const answer = async (says, button) => { await a.see('dialog[open]'); const t = await a.text('dialog[open]'); assert.match(t, says); if (button) { await a.button(button); await until('the question is gone', async () => !(await a.has('dialog[open]'))); } return t; };

// Accents, spaces, signs that trouble file addresses, and then a path past the old limit of Windows (260 characters).
const NAME = 'Été à Nantes — nº2 (brouillon) #1 & 50%';
const piece = at('Mes pièces', NAME), long = at('a'.repeat(90), 'é '.repeat(45).trim(), 'b'.repeat(60), 'Très loin');
let ids = {}, states = {};

(async () => {
  if (!process.argv.includes('--no-build')) build();
  fs.mkdirSync(at('Mes pièces'));
  await start([]);

  await step('a new project: nodes, a block, an Automata, a puck UI', async () => {
    await a.button('New project'); await a.button('With a table'); await a.see('.cv'); await a.titled(/^Untitled - /); await a.lean();
    ids.lfo = await add('lfo', 0.14, 0.12); ids.mul = await add('multiply', 0.5, 0.12); ids.puck = await add('new puck', 0.14, 0.42); ids.auto = await add('automata', 0.45, 0.42); ids.block = await add('new block', 0.14, 0.72);
    assert.equal((await nodes()).length, 5); await a.titled(/^● Untitled/);
    assert.deepEqual(await a.main.run(`['new','open','save','saveAs','undo','redo','quit'].map(i => electron.Menu.getApplicationMenu().getMenuItemById(i).accelerator)`), ['CmdOrCtrl+N', 'CmdOrCtrl+O', 'CmdOrCtrl+S', 'CmdOrCtrl+Shift+S', 'CmdOrCtrl+Z', 'Ctrl+Y', 'Ctrl+Q'], 'the keys an author expects');
  });
  await step('wires: a value, and the puck to the logic', async () => {
    await drag(out(ids.lfo, 'Wave'), into(ids.mul, 'A'));
    await drag(out(ids.puck, 'Start'), into(ids.auto, 'go'));
    // Inside the puck UI: a button, the page that shows it, and both to the way out.
    await a.page.click(head(ids.puck), { count: 2 }); await a.see('.cv .n[data-n="out"]');
    ids.button = await add('button', 0.35, 0.2); ids.page = await add('puckpage', 0.45, 0.75);
    await a.button('Fit'); await wait(200);
    await drag(out(ids.button, 'Pressed'), into('out', 'Start'));
    await drag(out(ids.page, 'Puck UI'), into('out', 'Puck UI'));
    await shot('a1-puck-ui');
    await a.button('↑ Back'); await a.see(head(ids.auto));
  });
  await step('a third state, and an arrow with a time', async () => {
    await a.button('Fit'); await wait(200);
    const box = `.n[data-n="${ids.auto}"]`, st = i => `${box} [data-state="${i}"]`;
    const listed = () => a.page.evaluate(s => [...document.querySelectorAll(`${s} [data-state]`)].map(e => e.dataset.state).sort(), box);
    assert.deepEqual(await listed(), ['s1', 's2']);
    // From the handle of State 2 to an empty place inside the Automata: a new state and its arrow.
    const [x, y] = await a.center(st('s2'));
    await drag(`${st('s2')} .tr`, [x + 30, y + 110]);
    states = await until('a third state', async () => (await listed()).length === 3 && listed());
    await a.see('.insp .opts'); await a.button('a time'); await a.see('.insp [aria-label="Seconds"]');
    await click('.insp [aria-label="Seconds"]', 2); await a.see('.insp input[aria-label="Seconds"]'); await a.page.keyboard.type('1'); await a.page.keyboard.press('Enter'); await wait(150);
    await shot('a2-canvas');
  });
  await step('it runs in the simulated table: the puck, its button, the states, the time', async () => {
    await a.see('.glass');
    await until('it starts in State 1', async () => (await active()) === 's1');
    await a.button('Puck 1');
    assert.equal((await glass(a.page).there()).text, 'Button', 'no page is named yet: it is on every page, with its own name'); await shot('a3-table');
    const t = Date.now(); await glass(a.page).press();
    await until('the press leads to State 2', async () => (await active()) === 's2');
    await until('the time leads to the third state', async () => (await active()) === states.find(s => !['s1', 's2'].includes(s)), 4000);
    const took = Date.now() - t; assert.ok(took > 800 && took < 2500, `the arrow of 1 s took ${took} ms`);
    const wave = () => a.text(`.r.o[data-node="${ids.lfo}"][data-pin="Wave"]`), one = await wave();
    await until('the LFO shows its value as it goes', async () => (await wave()) !== one, 1500);
    await shot('a4-running');
    await a.button('New visit');
    await until('for the next visitor the logic starts again', async () => (await active()) === 's1', 2000);
  });
  await step('saved in a folder with accents and spaces: the files say what was done', async () => {
    await a.folder(piece); await a.menu('save'); await a.titled(new RegExp(`^${NAME.replace(/[()#&%]/g, '\\$&')} - `));
    const p = root(piece);
    assert.deepEqual(Object.keys(p.nodes).sort(), [ids.lfo, ids.mul, ids.puck, ids.auto, ids.block].sort());
    assert.ok(wired(p, `${ids.lfo}.Wave`, `${ids.mul}.A`), 'the value wire'); assert.ok(wired(p, `${ids.puck}.Start`, `${ids.auto}.go`), 'the event wire');
    const m = p.nodes[ids.auto].machine, third = states.find(s => !['s1', 's2'].includes(s));
    assert.equal(Object.keys(m.states).length, 3); assert.deepEqual(m.arrows.find(x => x.from === 's2' && x.to === third).when, { after: 1000 });
    assert.equal(fs.readdirSync(path.join(piece, 'blocks')).length, 1); assert.equal(fs.readdirSync(path.join(piece, 'pucks')).length, 1);
    assert.doesNotMatch(Object.values(all(piece)).join(), /"visit"|"sel"|"cams"/, 'nothing of the visit or the view in the document');
  });
  let seen;
  await step('closed and opened again: everything is back, also the view', async () => {
    await a.button('Fit'); await a.button('Tree'); await a.see('.tree');
    const [x, y] = await place(0.6, 0.9); await a.page.mouse.move(x, y); await a.page.mouse.wheel({ deltaY: 180 }); await wait(150);
    await a.page.mouse.down({ button: 'middle' }); await a.page.mouse.move(x + 60, y - 40, { steps: 4 }); await a.page.mouse.up({ button: 'middle' }); await wait(600);
    seen = await view(); const before = await picture(), files = all(piece);
    await shot('a5-before-closing');
    await a.close(); assert.equal(await a.end(), 0, 'saved: no question');
    await start([piece]); await a.see(head(ids.auto)); await wait(300);
    assert.equal(await picture(), before); assert.deepEqual(await view(), seen); assert.deepEqual(all(piece), files);
    await shot('a6-reopened');
  });
  await step('F1 on a node: its help plays over the work, with its films, and the work is as it was', async () => {
    const files = all(piece), before = await picture(), stood = await view(), title = () => a.text('.help-head b'), undone = await a.enabled('undo'), frames = () => a.page.frames().filter(f => f.url() === 'app://table/').length;
    const lit = () => a.page.evaluate(() => [...document.querySelectorAll('.helpbox canvas.preview')].some(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 90) return true; return false; })), wrong = () => a.page.evaluate(() => [...document.querySelectorAll('.helpbox .preview-says, .helpbox .broken, .glass-says.bad')].filter(e => !e.hidden && e.textContent && e.getClientRects().length).map(e => e.textContent).join(' ')); const fine = async what => { let said = ''; await until(`${what} says nothing wrong`, async () => !(said = await wrong()), 15000).catch(e => { e.message += `: ${said}`; throw e; }); };
    const open = async sel => { if (await a.has('.help-head .bt')) await a.button('All help'); await a.see(sel); await a.page.evaluate(s => document.querySelector(s).click(), sel); await until(`the help of ${sel}`, () => a.page.evaluate(() => !!document.querySelector('.helpbox .world .n'))); };
    await a.see('.ixp-table'); await until('the table of the piece', async () => frames() === 1); await click(head(ids.mul)); await key('F1'); await until('its help', async () => (await title()) === 'Help: *'); assert.equal(await a.has('.helpbox .broken'), false); await shot('a7-help');
    // A change in it is a change of the help: neither the keys nor the menu reach the piece under it.
    await a.menu('undo'); await wait(150); assert.equal(await a.enabled('undo'), undone);
    await click('.help-head .x'); await until('closed', async () => !(await a.has('.helpbox'))); assert.equal(await picture(), before); assert.deepEqual(await view(), stood); assert.doesNotMatch(await a.title(), /^●/);
    await click('.rail .learn'); await a.see('[data-lesson]');
    for (const [use, what] of [['artlux/video-file@1', 'the film'], ['artlux/image-file@1', 'the image'], ['artlux/led-strip@1', 'the film that a strip reads']]) { await open(`[data-help="${use}"]`); await until(what, lit, 15000); await fine(use); if (use.includes('video')) await shot('a8-help-film'); }
    await open('[data-help="artlux/carousel@1"]'); await until('the pictures on a page', () => a.page.evaluate(async () => { const all = [...document.querySelectorAll('.helpbox svg image')]; return all.length > 0 && (await Promise.all(all.map(async e => { const i = new Image(); i.src = e.href.baseVal; await i.decode(); return i.naturalWidth > 0; }))).every(Boolean); }).catch(() => false), 15000); await shot('a8-help-puck');
    await open('[data-help="artlux/layer@1"]'); await until('its table', async () => frames() === 2, 15000); await wait(1500); await fine('the 3D scene'); await shot('a8-help-scene');
    await a.button('All help'); const lessons = await a.page.evaluate(() => [...document.querySelectorAll('[data-lesson]')].map(e => e.dataset.lesson)); assert.deepEqual(lessons, (await import('../../packages/ix-help/src/index.ts')).LESSONS.map(l => l.id));
    for (const l of lessons) { await open(`[data-lesson="${l}"]`); await wait(500); await fine(l); assert.match(await title(), /^Lesson /); }
    await a.page.click('.helpbox .steps input'); await click('.help-head .x'); await until('its table is gone', async () => frames() === 1);
    assert.equal(await picture(), before); assert.deepEqual(await view(), stood); assert.doesNotMatch(await a.title(), /^●/); assert.equal(await a.enabled('undo'), undone); assert.deepEqual(all(piece), files, 'nothing is written into the project'); assert.deepEqual(a.errors, []);
    // Its files come with the app, and only from the folder of the help; the project cannot take them for its own.
    const ask = (n, f) => a.page.evaluate((n, f) => window.ix.asset('read', n, f).then(r => r.ok), n, f); assert.equal(await ask(0, 'assets/hills.jpg'), true); assert.equal(await ask(0, 'assets/../../main/index.js'), false); assert.equal(await ask(1, 'assets/hills.jpg'), false);
    // The tick of a lesson stays on this PC.
    await a.close(); assert.equal(await a.end(), 0, 'nothing to save'); await start([piece]); await a.see(head(ids.auto)); await click('.rail .learn'); assert.match(await a.text(`[data-lesson="${lessons.at(-1)}"]`), /1 of \d|✓/); await click('.help-head .x'); await wait(300); assert.deepEqual(await view(), stood);
  });
  await step('a film of this PC comes into the project; and the ticks of the lessons stay, whatever project is open', async () => {
    const last = (await import('../../packages/ix-help/src/index.ts')).LESSONS.at(-1).id, FIELD = '.insp button.file[aria-label="File"]', own = at('Mes pièces', 'Choix'), film = at('Vagues été.mp4'), help = path.join(__dirname, '../../packages/ix-help/assets'), marks = async () => { await click('.rail .learn'); await a.see('[data-lesson]'); const l = await a.page.evaluate(() => [...document.querySelectorAll('[data-lesson]')].filter(e => /1 of \d|✓/.test(e.textContent)).map(e => e.dataset.lesson)); await click('.help-head .x'); await wait(100); return l; };
    fs.copyFileSync(path.join(help, 'waves.mp4'), film);
    await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/); assert.deepEqual(await marks(), [last]); await click('.rail .learn'); await a.see('[data-lesson="colour"]'); await a.page.click('[data-lesson="colour"]'); await a.see('.helpbox .steps input'); await a.page.click('.helpbox .steps input'); await click('.help-head .x'); assert.deepEqual(await marks(), ['colour', last]);
    const id = await add('VideoFile', 0.3, 0.3); await click(head(id)); await a.see(FIELD); await a.folder(film); await click(FIELD); await click('.files [data-bring="film"]'); await until('where to?', async () => /Save it first/.test(await a.text('.files')));
    await a.page.keyboard.press('Escape'); await a.folder(own); await a.menu('save'); await a.titled(/^Choix - /);
    const name = () => json(path.join(own, 'project.json')).root?.nodes?.[id]?.set?.File ?? json(path.join(own, 'project.json')).nodes?.[id]?.set?.File;
    // The author gives up in the dialog: nothing is said, nothing is there.
    await a.folder(null); await click(FIELD); await click('.files [data-bring="film"]'); await wait(200); assert.equal(await a.has('.files .problem'), false); assert.equal(fs.readdirSync(path.join(own, 'assets')).length, 0);
    await a.folder(film); await a.page.click('.files [data-bring="film"]'); await until('it is in the pin', async () => (await a.text(FIELD)) === 'Vagues été.mp4'); assert.ok(fs.existsSync(film), 'the original stays'); assert.ok(fs.readFileSync(path.join(own, 'assets/Vagues été.mp4')).equals(fs.readFileSync(film))); await save(); assert.equal(name(), 'assets/Vagues été.mp4');
    // Another film with that name, by the same way; and one that nobody can play.
    fs.copyFileSync(path.join(help, 'embers.mp4'), film); await click(FIELD); await a.see('.files [data-file="assets/Vagues été.mp4"]'); await shot('a9-files'); await click('.files [data-bring="film"]'); await until('a name of its own', async () => (await a.text(FIELD)) === 'Vagues été-2.mp4');
    fs.writeFileSync(film, 'no film at all, only some words'); await click(FIELD); await a.see('.files [data-file="assets/Vagues été-2.mp4"]'); await click('.files [data-bring="film"]'); await until('why not', async () => /is not/.test(await a.text('.files .problem'))); await a.page.click('.files [data-file="assets/Vagues été.mp4"]'); await until('the first again', async () => (await a.text(FIELD)) === 'Vagues été.mp4'); assert.deepEqual(fs.readdirSync(own).filter(n => n.startsWith('.') && n !== '.artlux-cache'), [], 'no half file');
    // In the help: its own files, and nothing to bring.
    await click('.rail .learn'); await a.see('[data-help="artlux/video-file@1"]'); await a.page.click('[data-help="artlux/video-file@1"]'); await until('its nodes', () => a.has('.helpbox .world .n')); const node = await a.page.evaluate(() => [...document.querySelectorAll('.helpbox .n[data-n]')].find(e => e.textContent.includes('VideoFile')).dataset.n); await a.page.click(`.helpbox .n[data-n="${node}"] > .h .nm`); await wait(200); if (!await a.has('.helpbox button.file')) await a.page.evaluate(() => [...document.querySelectorAll('.helpbox button')].find(b => b.textContent === 'Inspector').click()); await a.see('.helpbox button.file'); await a.page.click('.helpbox button.file'); await a.see('.files [data-file="assets/embers.mp4"]'); assert.equal(await a.has('.files [data-bring]'), false); await a.page.keyboard.press('Escape'); await click('.help-head .x');
    await save(); await a.close(); assert.equal(await a.end(), 0); await start([piece]); await a.see(head(ids.auto)); assert.deepEqual(await marks(), ['colour', last]);
  });
  await step('undo and redo, as far as one likes', async () => {
    // The tree is open too: without the table all nodes are in sight.
    await key('e'); await a.button('Fit'); await wait(300);
    const was = await picture(), where = await spot(ids.lfo);
    await drag(head(ids.lfo), [(await a.center(head(ids.lfo)))[0] + 40, (await a.center(head(ids.lfo)))[1] - 30]);
    assert.notEqual(await spot(ids.lfo), where);
    await click(head(ids.mul)); await key('Delete'); assert.equal((await nodes()).includes(ids.mul), false);
    ids.extra = await add('lfo', 0.8, 0.85);
    const now = await picture();
    await key('z', 'Control'); await key('z', 'Control'); await key('z', 'Control');
    assert.equal(await picture(), was, 'three steps back'); await a.titled(/^(?!●)/); assert.equal(await a.enabled('undo'), false);
    await key('y', 'Control'); await key('y', 'Control'); await key('y', 'Control');
    assert.equal(await picture(), now, 'and forward again'); await a.titled(/^●/); assert.equal(await a.enabled('redo'), false);
    await save();
    // Saved, the history is still there.
    await key('z', 'Control'); await a.titled(/^●/); await key('y', 'Control'); await a.titled(/^(?!●)/);
    await key('e'); await a.see('.ixp-table');
  });
  await step('closing a new project: giving up the folder dialog keeps the work', async () => {
    await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/); ids.n = await add('lfo', 0.2, 0.2); await a.titled(/^●/);
    await a.folder(null); await a.close(); await answer(/Save the changes/, 'Save'); await wait(400);
    assert.equal(await a.has(head(ids.n)), true, 'still open, nothing lost'); await a.titled(/^● Untitled/);
  });
  await step('what is done while the disk is still busy is not taken for saved', async () => {
    // The folder dialog answers late, and one more node is made meanwhile.
    await a.main.run(`(electron.dialog.showSaveDialog = () => new Promise(r => { globalThis.choose = () => r({ canceled: false, filePath: ${JSON.stringify(at('Busy'))} }); }), true)`);
    await a.menu('save'); await until('the dialog is asked', () => a.main.run('!!globalThis.choose'));
    ids.late = await add('lfo', 0.8, 0.8); await a.main.run('(globalThis.choose(), true)');
    await a.titled(/^● Busy/); await wait(200); assert.equal(await a.text('.saved'), 'Not saved');
    assert.match(await a.title(), /^● Busy/); assert.equal(ids.late in root(at('Busy')).nodes, false);
    await a.folder(null); await save(); assert.ok(ids.late in root(at('Busy')).nodes);
    await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/); ids.n = await add('lfo', 0.2, 0.2); await a.titled(/^●/);
  });
  await step('a crash in the middle of work, on a project that was never saved', async () => {
    ids.m = await add('automata', 0.5, 0.5);
    await a.button('Puck 1');
    await until('the recovery is written', () => fs.existsSync(recovery('document.json')) && read(recovery('document.json')).includes('automata'));
    await wait(2200);
    const before = await picture();
    // In the middle of a drag.
    const [x, y] = await a.center(head(ids.n)); await a.page.mouse.move(x, y); await a.page.mouse.down(); await a.page.mouse.move(x + 80, y + 60, { steps: 4 });
    await a.kill();
    await start([]); await a.see('.lost'); const card = await a.text('.lost'); assert.match(card, /never saved/); await shot('a7-lost');
    await a.button('Recover it'); await a.see(head(ids.n)); await a.titled(/^● Untitled/);
    assert.equal(await picture(), before, 'as it was before the drag that was not let go');
    await a.see('.ixp-table'); assert.equal(await a.has('[data-disc="1"].off'), false, 'the puck is still on the table');
    await a.folder(at('Recovered')); await a.menu('save'); await a.titled(/^Recovered - /);
    assert.deepEqual(Object.keys(root(at('Recovered')).nodes).sort(), [ids.n, ids.m].sort());
  });
  await step('another program changes the folder', async () => {
    const dir = at('Recovered'), room = path.join(dir, 'room.json');
    const theirs = () => { const r = json(room), o = r.outputs ?? r.room.outputs; o.wall.name = 'Their wall'; fs.writeFileSync(room, JSON.stringify(r)); };
    theirs(); ids.mine = await add('multiply', 0.8, 0.2);
    const disk = all(dir);
    await a.menu('save'); await answer(/room\.json/, 'Cancel'); assert.deepEqual(all(dir), disk); await a.titled(/^●/);
    // Opening it again takes theirs, after a question about mine.
    await a.folder(dir); await a.menu('open'); await answer(/Save the changes/, 'Do not save'); await a.titled(/^(?!●)/); await wait(200);
    await a.button('Outputs'); await until('their wall', async () => (await a.text('[data-output="wall"]'))?.includes('Their wall')); await a.button('Canvas'); assert.equal((await nodes()).includes(ids.mine), false);
    // A file they delete is named too.
    ids.mine = await add('multiply', 0.8, 0.2); fs.rmSync(path.join(dir, 'channels.json'));
    await a.menu('save'); await answer(/channels\.json \(removed\)/, 'Save anyway'); await a.titled(/^Recovered/); assert.ok(fs.existsSync(path.join(dir, 'channels.json')));
  });
  await step('a project that is read-only: said, nothing damaged, and saved once it may be', async () => {
    const dir = at('Recovered'), files = () => fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, f)).filter(f => fs.statSync(f).isFile());
    const before = all(dir);
    files().forEach(f => fs.chmodSync(f, 0o444));
    ids.ro = await add('lfo', 0.2, 0.85); await a.menu('save');
    const said = await answer(/cannot be saved/i); await shot('a8-read-only'); await a.button('OK');
    assert.match(said, /Windows does not allow|write-protected|read-only/i);
    assert.deepEqual(all(dir), before, 'not one file changed, no .tmp left'); await a.titled(/^●/);
    files().forEach(f => fs.chmodSync(f, 0o666)); await save(); assert.ok(ids.ro in root(dir).nodes);
  });
  await step('Save As into a folder where one may not write', async () => {
    const no = at('locked'); fs.mkdirSync(no);
    if (process.platform !== 'win32') fs.chmodSync(no, 0o555);
    else { const who = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`, r = spawnSync('icacls', [no, '/deny', `${who}:(OI)(CI)(WD,AD)`], { windowsHide: true }); assert.equal(r.status, 0); denied.push([no, who]); }
    await a.folder(path.join(no, 'New one')); await a.menu('saveAs'); await answer(/cannot be saved/i, 'OK');
    assert.deepEqual(fs.readdirSync(no), []); await a.titled(/^Recovered - /);
    // Nor over a project that is there already.
    const theirs = all(piece);
    await a.folder(piece); await a.menu('saveAs'); await answer(/not empty/, 'OK');
    assert.deepEqual(all(piece), theirs); await a.titled(/^Recovered - /);
  });
  await step('a path longer than 260 characters, with accents: saved, closed, opened again', async () => {
    fs.mkdirSync(path.dirname(long), { recursive: true }); assert.ok(long.length > 260, `${long.length}`);
    fs.writeFileSync(path.join(at('Recovered'), 'assets', 'film é.bin'), 'film');
    await a.folder(long); await a.menu('saveAs'); await a.titled(/^Très loin - /);
    assert.equal(read(path.join(long, 'assets', 'film é.bin')), 'film');
    // A step back after Save As must not bring the old name back.
    await key('z', 'Control'); await a.titled(/^● Très loin - /); await key('y', 'Control'); await a.titled(/^Très loin - /);
    const before = await picture(); await a.close(); await a.end();
    await start([path.join(long, 'project.json')]); await a.titled(/^Très loin - /); assert.equal(await picture(), before);
    await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/);
    await a.main.run(`electron.Menu.getApplicationMenu().getMenuItemById('recent').submenu.items.find(i => i.label.startsWith('Très')).click()`); await a.titled(/^Très loin - /);
  });
  await step('a file that is not a project', async () => {
    fs.mkdirSync(at('other')); fs.writeFileSync(at('other', 'project.json'), '{ "name": "a package of something else", "version": "1.0.0" }');
    fs.mkdirSync(at('text')); fs.writeFileSync(at('text', 'project.json'), 'these are my notes\n'); fs.writeFileSync(at('a film.mp4'), 'x'.repeat(100));
    for (const dir of [at('other'), at('text'), at('a film.mp4')]) {
      const before = fs.statSync(dir).isDirectory() ? all(dir) : read(dir);
      await a.folder(dir); await a.menu('open'); const said = await answer(/cannot be opened/); await a.button('OK'); await until('gone', async () => !(await a.has('dialog[open]')));
      console.log(`    "${said.replace(/OK$/, '').slice(0, 170)}"`);
      assert.deepEqual(fs.statSync(dir).isDirectory() ? all(dir) : read(dir), before); await a.titled(/^Très loin - /);
    }
    await a.close(); await a.end();
    await start([at('a film.mp4')]); await answer(/"a film\.mp4" cannot be opened: this is a file, not a project folder/, 'OK'); await a.see('.start'); await shot('a9-start-after-a-film');
    const listed = () => a.page.evaluate(() => [...document.querySelectorAll('.start li .go b')].map(b => b.textContent));
    const was = await listed(); assert.deepEqual(was, [...new Set(was)], 'each project once'); assert.equal(was[0], 'Très loin', 'the last one first');
    await click('.start li .x'); await until('it leaves the list', async () => !(await listed()).includes('Très loin'));
    assert.ok(fs.existsSync(path.join(long, 'project.json')), 'the project stays on the disk');
    await a.close(); await a.end(); await start([]); await a.see('.start'); assert.deepEqual(await listed(), was.slice(1), 'also at the next start');
  });
  await step('the folder of the open project goes away: the work can still be saved', async () => {
    await a.folder(at('Recovered')); await a.button('Open…'); await a.titled(/^Recovered - /);
    await a.see('.cv .n'); await wait(200); ids.last = await add('lfo', 0.1, 0.95);
    fs.renameSync(at('Recovered'), at('Gone'));
    await a.menu('save'); await answer(/not there any more.*without them/, 'Cancel'); await a.titled(/^●/);
    await a.folder(at('Rescue')); await a.menu('saveAs'); await answer(/films and pictures cannot be copied/, 'Save without them'); await a.titled(/^Rescue - /);
    assert.ok(ids.last in root(at('Rescue')).nodes);
    await a.close(); await a.end(); assert.deepEqual(a.errors, []);
  });
  for (const f of faults) console.log(`FAULT ${f}`);
  console.log(`all ${done} steps in ${((Date.now() - began) / 1000).toFixed(1)} s${faults.length ? `, ${faults.length} fault(s)` : ''}`);
})().then(() => 0, e => { console.error(`BAD ${e.stack}`); return 1; }).then(async code => {
  await killAll();
  for (const [dir, who] of denied) spawnSync('icacls', [dir, '/remove:d', who], { windowsHide: true });
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code);
});
