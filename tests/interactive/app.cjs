// The real app, hidden, from the first start to a crash: node tests/interactive/app.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
// Its profile and its projects are in a temporary folder; the ArtLux apps of this PC are never touched.
const fs = require('node:fs'), { spawn } = require('node:child_process'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), { syncBuiltinESMExports } = require('node:module');
const { build, glass, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-app-'))), at = (...p) => path.join(tmp, ...p);
const shot = (a, name) => a.shot(process.env.IX_SHOTS && path.join(process.env.IX_SHOTS, `${name}.png`));
const read = f => fs.readFileSync(f, 'utf8'), json = f => JSON.parse(read(f)), profile = at('profile'), recovery = n => path.join(profile, 'recovery', n);
/** Every file of a folder, with its text and the time it was written. */
const all = (dir, times = false) => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f).replace(/\\/g, '/'), times ? `${fs.statSync(f).mtimeMs} ${read(f)}` : read(f)]; }).sort());
const real = process.env.APPDATA ? path.join(process.env.APPDATA, 'ArtLux Interactive') : null, had = real && fs.existsSync(real);

/** The visit that is kept: a text of the window inside a file of the app. */
const kept = () => JSON.parse(json(recovery('visit.json')).visit);
let done = 0, a = null;
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot(a, 'FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const head = id => `[data-n="${id}"] > .h .nm`;

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { openProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), files = await import(pathToFileURL(path.join(root, 'src/interactive/main/files.ts')));
  const project = dir => { const r = openProject(all(dir)); assert.ok(r.ok, r.reason); return r.project; };
  const one = at('First & only'), two = at('Second');

  await step('folders are written safely', async () => {
    const dir = at('raw'), a = { 'project.json': '1', 'channels.json': '2', 'room.json': '3', 'blocks/Quiz.json': '4', 'pucks/old.json': '5' };
    fs.mkdirSync(at('raw/blocks'), { recursive: true }); fs.writeFileSync(at('raw/blocks/mine.txt'), 'x'); fs.writeFileSync(at('raw/notes.json'), 'y');
    await files.writeFolder(dir, a, {}, false);
    const { 'blocks/Quiz.json': _q, 'pucks/old.json': _o, ...rest } = a, b = { ...rest, 'blocks/quiz.json': '6' };
    assert.deepEqual(await files.writeFolder(dir, b, a, false), { changed: [] });
    assert.deepEqual(all(dir), { ...b, 'blocks/mine.txt': 'x', 'notes.json': 'y' }, 'a part that is gone, a name with other capitals, and the files of others');
    fs.writeFileSync(at('raw/room.json'), 'theirs');
    assert.deepEqual(await files.writeFolder(dir, { ...b, 'room.json': 'ours' }, b, false), { changed: ['room.json'] }); assert.equal(read(at('raw/room.json')), 'theirs');
    fs.writeFileSync(at('raw/room.json'), '3'); await assert.rejects(files.newFolder(dir, a, null), /not empty/);
    fs.rmSync(at('raw/blocks/quiz.json')); assert.deepEqual(await files.writeFolder(dir, b, b, false), { changed: ['blocks/quiz.json (removed)'] }); assert.equal(fs.existsSync(at('raw/blocks/quiz.json')), false, 'removed by somebody: not brought back without a question');
    await files.writeFolder(dir, b, b, true);
  });
  await step('a save that fails half way leaves no rubbish, and the next one goes on', async () => {
    const dir = at('raw'), was = await files.readFolder(dir), base = { ...was }, next = { 'pucks/held.json': 'n', ...was, 'room.json': 'n' }, real = fs.promises.rename;
    delete next['blocks/quiz.json'];
    fs.promises.rename = async (x, y) => { if (String(y).endsWith('held.json')) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); return real(x, y); }; syncBuiltinESMExports();
    try { await assert.rejects(files.writeFolder(dir, next, base, false), { code: 'ENOSPC' }); } finally { fs.promises.rename = real; syncBuiltinESMExports(); }
    assert.deepEqual(Object.keys(all(dir)).filter(f => f.endsWith('.tmp')), []); assert.deepEqual(await files.readFolder(dir), was, 'all is put back'); assert.deepEqual(base, was);
    assert.deepEqual(await files.writeFolder(dir, next, base, false), { changed: [] }, 'and the next one works'); assert.deepEqual(await files.readFolder(dir), next);
  });
  await step('nothing is written outside of the format, whatever the window asks', async () => {
    const dir = at('raw'), before = all(dir), now = await files.readFolder(dir);
    for (const p of ['blocks/../../evil.json', '../evil.json', 'blocks/a/b.json', 'assets/x.json', 'blocks\\..\\..\\evil.json', 'C:/evil.json', 'package.json']) { await assert.rejects(files.writeFolder(dir, { ...now, [p]: 'x' }, now, true), /not the name/, p); await assert.rejects(files.writeFolder(dir, now, { ...now, [p]: 'x' }, true), /not the name/, p); await assert.rejects(files.newFolder(at('fresh'), { [p]: 'x' }, null), /not the name/); }
    assert.deepEqual(all(dir), before); assert.equal(fs.existsSync(at('fresh')), false);
  });
  await step('Save As never makes a copy that only looks complete', async () => {
    const dir = at('raw'), f = await files.readFolder(dir);
    await assert.rejects(files.newFolder(at('copy'), f, at('pulled out')), /not there any more.*cannot be copied/); assert.equal(fs.existsSync(at('copy')), false);
    await assert.rejects(files.newFolder(path.join(dir, 'assets/copy'), f, dir), /inside the project/);
    fs.mkdirSync(at('media')); fs.writeFileSync(at('media/film'), 'x'); fs.symlinkSync(at('media'), at('raw/assets'), 'junction'); fs.mkdirSync(at('empty'));
    await assert.rejects(files.newFolder(at('empty'), f, dir), /"assets" is not a real folder.*link/); assert.deepEqual(fs.readdirSync(at('empty')), []); assert.deepEqual(fs.readdirSync(at('media')), ['film']);
    fs.unlinkSync(at('raw/assets')); fs.writeFileSync(at('raw/blocks/film.json'), Buffer.alloc(33e6, 32)); await assert.rejects(files.readFolder(dir), /film\.json has 33 MB/);
  });

  a = await launch(profile);
  await step('it starts hidden, as itself, in its own profile', async () => {
    await a.see('.start'); await shot(a, '1-start'); assert.equal(await a.text('.start .big.main'), 'Open the example', 'who has never been here sees a piece that runs first'); assert.match(await a.text('.start .for'), /touch table/);
    assert.deepEqual(await a.main.run('[electron.app.getName(), electron.app.getPath("userData").toLowerCase(), electron.BrowserWindow.getAllWindows().map(w => w.isVisible())]'), ['ArtLux Interactive', profile.toLowerCase(), [false]]);
    assert.deepEqual(await a.page.evaluate(() => [typeof window.require, typeof window.process, typeof window.ix.save]), ['undefined', 'undefined', 'function']);
    assert.equal(await a.enabled('save'), false);
  });
  await step('the page can only read itself', async () => {
    fs.writeFileSync(at('evil.js'), 'window.EVIL = 1');
    assert.deepEqual(await a.page.evaluate(async evil => {
      const add = (tag, p) => new Promise(r => { const e = Object.assign(document.createElement(tag), p); e.onload = () => r('loaded'); e.onerror = () => r('no'); document.body.append(e); setTimeout(() => r('no'), 400); }), get = u => fetch(u).then(() => 'yes', () => 'no'), here = location.href;
      const s = document.createElement('script'); s.textContent = 'window.INLINE = 1'; document.body.append(s);
      const r = [here, await add('script', { src: evil }), await get(evil), await get('https://127.0.0.1:1/'), window.INLINE ?? 'no', String(window.open('https://127.0.0.1:1/')), await get('app://interactive/%2e%2e/main/index.js'), await add('script', { src: 'app://interactive/..%2fmain%2findex.js' })];
      location.href = evil; await new Promise(x => setTimeout(x, 200)); r.push(location.href === here); return r;
    }, pathToFileURL(at('evil.js')).href), ['app://interactive/index.html', 'no', 'no', 'no', 'no', 'null', 'no', 'no', true]);
    a.errors.length = 0;
  });
  await step('new, edit, save, open again: the same', async () => {
    await a.button('New project'); await a.button('With a table'); await a.see('.ixc'); await a.titled(/^Untitled - ArtLux Interactive$/);
    const [x, y] = await a.center('.cv');
    await a.page.mouse.click(x, y + 200, { count: 2 }); await until('the search', () => a.page.evaluate(() => document.activeElement.matches('.ixc input'))); await a.page.keyboard.type('LFO', { delay: 15 }); await wait(150); await a.page.keyboard.press('Enter');
    await a.see('.cv .n'); await a.titled(/^● Untitled/); await until('Save is possible', () => a.enabled('save'));
    await a.folder(one); await a.menu('save'); await a.titled(/^First & only - /); await shot(a, '2-saved');
    const p = project(one); assert.equal(p.name, 'First & only'); assert.deepEqual(Object.values(p.root.nodes).map(n => n.use), ['artlux/lfo@1']);
    fs.writeFileSync(path.join(one, 'notes.txt'), 'mine'); fs.writeFileSync(path.join(one, 'assets/film.bin'), 'film');
    const before = all(one, true);
    await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/); await a.menu('open'); await a.titled(/^First & only - /); await a.see('.cv .n');
    await a.menu('save'); await until('it says so', async () => (await a.text('.saved')) === 'Saved');
    assert.deepEqual(all(one, true), before, 'nothing changed, so nothing is written');
  });
  await step('Save As takes the assets, and never a folder that has something in it', async () => {
    await a.folder(two); await a.menu('saveAs'); await a.titled(/^Second - /);
    assert.equal(read(path.join(two, 'assets/film.bin')), 'film'); assert.equal(project(two).name, 'Second'); assert.equal(project(one).name, 'First & only');
    const before = all(one); await a.folder(one); await a.menu('saveAs'); await a.see('dialog[open]'); assert.match(await a.text('dialog p'), /not empty/); await a.button('OK');
    assert.deepEqual(all(one), before); await a.titled(/^Second - /);
  });
  const example = at('Autumn');
  await step('the example, undo, and the mark in the title', async () => {
    await a.menu('example'); await a.titled(/^Autumn table - /); await a.see(head('quiz'));
    await a.folder(example); await a.menu('save'); await a.titled(/^Autumn - /); assert.equal(Object.keys(project(example).blocks).length > 0, true);
    await a.drag(head('quiz'), 8, 64); await a.titled(/^● Autumn/);
    await a.menu('undo'); await a.titled(/^Autumn - /); await a.menu('redo'); await a.titled(/^● Autumn/);
    await a.page.keyboard.down('Control'); await a.page.keyboard.press('z'); await a.page.keyboard.up('Control'); await a.titled(/^Autumn - /); await wait(150); assert.equal(await a.enabled('undo'), false, 'one key, one step'); await a.menu('redo'); await a.titled(/^● Autumn/);
  });
  await step('the simulated table plays, and can be closed', async () => {
    await a.see('.glass'); await a.lean(); await shot(a, '3-pucks-off'); assert.equal(await glass(a.page).button(), null); await a.button('Puck 1'); await glass(a.page).there(); await shot(a, '3-table');
    // A finger beside the pucks, also when the table goes away under it.
    const [tx, ty] = await a.center('.ixp-table .room'), press = async () => { await a.page.mouse.move(tx + 60, ty + 50); await a.page.mouse.down(); await a.see('.finger'); };
    await press(); await a.page.mouse.move(tx + 80, ty + 50); await a.page.mouse.up(); await until('it is lifted', async () => !(await a.has('.finger')));
    // Its key takes it away and brings it back, beside the nodes; the rail shows it as large as the window.
    await press(); await a.page.keyboard.press('e'); await until('closed', async () => !(await a.has('.ixp-table'))); await a.page.mouse.up(); await a.page.keyboard.press('e'); await glass(a.page).there(); await wait(150); assert.equal(await a.has('.finger'), false, 'nobody holds it');
    const wide = () => a.page.evaluate(() => document.querySelector('.ixp-table').getBoundingClientRect().width), beside = await wide(), edge = await a.center('.divide-dock');
    await a.page.mouse.move(...edge); await a.page.mouse.down(); await a.page.mouse.move(edge[0] + 150, edge[1], { steps: 4 }); await a.page.mouse.up(); assert.ok(await wide() < beside - 60, 'its edge moves'); await shot(a, '4-narrower');
    await a.button('Table'); await until('the whole middle', async () => await wide() > 1000); await glass(a.page).there(); await shot(a, '4-rail'); await a.button('Canvas'); await glass(a.page).there();
  });
  await step('a visit is kept and played again', async () => {
    // Of the page the main process opens nothing.
    assert.equal(await a.page.evaluate(() => window.open('about:blank', 'table')), null);
    // Which printed puck is which is kept on this PC, for the next project too.
    await a.page.select('[aria-label="Number printed on puck 1"]', '4'); await until('kept', () => { const s = json(path.join(profile, 'state.json')); return s.printed?.join() === '4,2' && s.tables[example].pucks[1].on; });
    await a.button('Record'); await glass(a.page).there(); const run = kept().play.visit.visit; await wait(400); await glass(a.page).press(); await wait(500); await a.button('Stop'); const text = () => a.page.evaluate(() => [...document.querySelectorAll('[data-state].act')].map(e => e.dataset.state).join()), after = await text(); assert.ok(after);
    await a.button('New visit'); await until('from the beginning', async () => (await text()) !== after); await a.button('Replay'); await until('it ends as it did', async () => (await a.has('.glass:not(.replays)')) && (await text()) === after); await until('another visit', () => kept().play.visit.visit !== run); assert.deepEqual(a.errors, []);
    await a.button('New visit'); await glass(a.page).there();
  });
  await step('a number under the hand is tried by the running piece only', async () => {
    // In Water the number times a wave is the light of the strip: at zero and below it is dark.
    const B = '.insp [role="spinbutton"][aria-label="B"]', light = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="strip"] canvas'); return Math.max(...c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 4 < 3)); }), dark = async () => (await light()) === 0, m = a.page.mouse;
    const waiting = () => fs.existsSync(recovery('document.json')), saved = await a.menu('save').then(() => a.titled(/^Autumn - /)), before = all(example); assert.ok(saved); await until('nothing waits', () => !waiting());
    await a.button('New visit'); await a.page.evaluate(() => [...document.querySelectorAll('.dock .tab')].find(b => b.textContent === 'Outputs').click()); await a.page.click(head('water'), { count: 2 }); await a.see(head('mul')); await a.page.click(head('mul')); await a.see(B); await until('there is light', async () => !(await dark()));
    const down = async () => { const [x, y] = await a.center(B); await m.move(x, y); await m.down(); await m.move(x - 150, y, { steps: 8 }); await until('the light follows', dark); };
    await down(); await wait(500); assert.match(await a.title(), /^Autumn - /, 'not in the document'); assert.equal(waiting(), false, 'nor in the recovery'); assert.equal(await a.enabled('redo'), false);
    await a.page.keyboard.press('Escape'); await until('the light is back', async () => !(await dark())); await m.up(); await wait(200); assert.match(await a.title(), /^Autumn - /); assert.equal(await dark(), false);
    await down(); await m.up(); await a.titled(/^● Autumn/); await wait(200); assert.equal(await dark(), true, 'let go, it stays');
    await a.menu('undo'); await a.titled(/^Autumn - /); await until('one step back', async () => !(await dark())); assert.deepEqual(all(example), before); await a.button('↑ Back'); await a.see(head('quiz')); await a.page.evaluate(() => [...document.querySelectorAll('.dock .tab')].find(b => b.textContent === 'Table').click()); await a.see('.ixp-table');
  });
  await step('what is still being typed is saved too', async () => {
    const name = '.insp input[aria-label="Name"]', type = async t => { await a.page.click(head('quiz')); await a.see(name); await a.page.click(name, { count: 3 }); await a.page.keyboard.type(t); };
    const disk = () => { try { return project(example).blocks.quiz.name; } catch { return null; /* in the middle of the save */ } };
    await type('Riddles'); await a.menu('save'); await until('it is on the disk', () => disk() === 'Riddles'); await a.titled(/^Autumn - /);
    await type('Questions'); await a.close(); await a.see('dialog[open]'); await a.button('Cancel'); assert.equal(disk(), 'Riddles'); await a.menu('save'); await until('it is on the disk', () => disk() === 'Questions'); await a.titled(/^Autumn - /);
  });
  await step('Ctrl+S is heard by the window itself, once for each press, and from a text field', async () => {
    const name = '.insp input[aria-label="Name"]', disk = () => { try { return project(example).blocks.quiz.name; } catch { return null; } }, saves = () => a.main.run('globalThis.saves');
    const press = async (k, more = []) => { for (const m of ['Control', ...more]) await a.page.keyboard.down(m); await a.page.keyboard.press(k); for (const m of [...more, 'Control']) await a.page.keyboard.up(m); };
    // The menu must not hear it as well.
    await a.main.run(`(() => { globalThis.saves = 0; const all = electron.ipcMain._invokeHandlers, f = all.get('ix:save'); all.set('ix:save', (...x) => { globalThis.saves++; return f(...x); }); return true; })()`);
    assert.deepEqual(await a.main.run(`['save', 'saveAs'].map(i => electron.Menu.getApplicationMenu().getMenuItemById(i).registerAccelerator)`), [false, false]);
    assert.equal(await a.text('.saved'), 'Saved'); await a.drag(head('quiz'), 8, 40); await a.titled(/^● Autumn/); assert.equal(await a.text('.saved'), 'Not saved'); await shot(a, '9-not-saved');
    await press('s'); await a.titled(/^Autumn - /); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); await wait(150); assert.equal(await saves(), 1);
    // With Caps Lock the letter is a large one.
    await a.drag(head('quiz'), 8, -40); await a.titled(/^● Autumn/); await press('S'); await a.titled(/^Autumn - /); assert.equal(await saves(), 2);
    await a.page.click(head('quiz')); await a.see(name); await a.page.click(name, { count: 3 }); await a.page.keyboard.type('Puzzles'); await press('s'); await until('it is on the disk', () => disk() === 'Puzzles'); await a.titled(/^Autumn - /);
    // They write on: the next Backspace is for the word, and not for the chosen node.
    const written = () => a.page.evaluate(() => document.activeElement.value); assert.equal(await written(), 'Puzzles'); await a.page.keyboard.press('Backspace'); await wait(150); assert.equal(await written(), 'Puzzle'); assert.ok(await a.has(head('quiz')));
    await a.page.click(name, { count: 3 }); await a.page.keyboard.type('Questions'); await a.button('Save'); await until('the button too', () => disk() === 'Questions'); await a.titled(/^Autumn - /); assert.equal(await saves(), 4);
    // *Save As* with Shift; the author gives up. In a question the key does nothing.
    await a.folder(null); await press('S', ['Shift']); await until('asked', async () => (await saves()) === 5); await a.drag(head('quiz'), 8, 40); await a.titled(/^● Autumn/); await a.menu('new'); await a.see('dialog[open]'); await press('s'); await wait(200); assert.equal(await saves(), 5); await a.button('Cancel'); await a.menu('save'); await a.titled(/^Autumn - /);
  });
  await step('after Ctrl+S one writes on, in a Note and in a number', async () => {
    const press = async k => { await a.page.keyboard.down('Control'); await a.page.keyboard.press(k); await a.page.keyboard.up('Control'); }, written = () => a.page.evaluate(() => document.activeElement.value), nodes = () => a.page.evaluate(() => document.querySelectorAll('.cv .n').length);
    /** Writes, saves, and takes one letter back: it must be a letter that goes, and no node. */
    const on = async (field, text) => { await a.see(field); await a.page.keyboard.type(text); const was = await written(), many = await nodes(); await press('s'); await a.titled(/^Autumn - /); await wait(150); assert.equal(await written(), was); await a.page.keyboard.press('Backspace'); await wait(150); assert.equal((await written()).length, was.length - 1); assert.equal(await nodes(), many); await a.page.keyboard.press('Escape'); await a.menu('undo'); await a.menu('save'); await a.titled(/^Autumn - /); };
    // A Note, at a free place of the canvas.
    const free = await a.page.evaluate(() => { const r = document.querySelector('.cv').getBoundingClientRect(); for (let y = r.bottom - 60; y > r.top + 40; y -= 40) for (let x = r.left + 40; x < r.right - 200; x += 60) if (document.elementFromPoint(x, y)?.classList.contains('cv')) return [x, y]; return null; });
    await a.page.mouse.click(...free, { count: 2 }); await a.page.keyboard.type('Note'); await a.page.keyboard.press('Enter'); await a.see('.cv .note');
    if (!(await a.has('.note textarea'))) await a.page.click('.cv .note', { count: 2 });
    await on('.note textarea', 'xy'); await a.menu('undo'); await a.menu('save'); await a.titled(/^Autumn - /);
    await a.page.click(head('water'), { count: 2 }); await a.see(head('mul')); await a.page.click(head('mul'));
    const B = '.insp [role="spinbutton"][aria-label="B"]'; await a.see(B); await a.page.click(B, { count: 2 }); await on('input.num.typing', '12');
    await a.button('↑ Back'); await a.see(head('quiz'));
  });
  await step('a name that a save closes: the next Backspace deletes nothing', async () => {
    const press = async k => { await a.page.keyboard.down('Control'); await a.page.keyboard.press(k); await a.page.keyboard.up('Control'); }, rows = () => a.page.evaluate(() => document.querySelectorAll('[role=treeitem]').length);
    await a.button('Controls'); await a.see('[role=treeitem]'); const many = await rows();
    await a.page.click('[role=treeitem] .nm', { count: 2 }); await a.see('input.words'); await a.page.keyboard.type('Hello'); await press('s'); await a.titled(/^Autumn - /); await wait(150);
    for (const k of ['Backspace', 'Backspace', 'Delete']) await a.page.keyboard.press(k); await wait(200); assert.equal(await rows(), many);
    // After a click the keys are what they were.
    await a.page.click('[role=treeitem] .nm'); await a.page.keyboard.press('Delete'); await until('gone', async () => (await rows()) === many - 1);
    await a.menu('undo'); await a.menu('undo'); await a.menu('save'); await a.titled(/^Autumn - /); await a.button('Canvas'); await a.see(head('quiz'));
  });
  await step('what is typed is not lost by a click beside, by scrolling, or by another window in front', async () => {
    const assets = path.join(example, 'assets'), pic = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), many = Array.from({ length: 150 }, (_, i) => `p${String(i).padStart(3, '0')}.png`), m = a.page.mouse;
    // A click beside the dialog closes it, but not once something is written.
    const beside = () => m.click(5, 300), open = async () => { await a.page.click(head('quiz')); await a.button('Keep in the Library…'); await a.see('.keeper'); };
    await open(); await beside(); await until('closed', async () => !(await a.has('.keeper')));
    await open(); await a.page.type('.keeper textarea', 'A long sentence'); await beside(); await wait(150); assert.equal(await a.page.evaluate(() => document.querySelector('.keeper textarea')?.value), 'A long sentence');
    await a.page.keyboard.press('Escape'); await until('Escape closes it', async () => !(await a.has('.keeper')));
    // The same for the name of a saved mapping.
    await a.button('Mapping'); await a.button('Save mapping…'); await a.see('dialog.saved-maps input'); await a.page.keyboard.type('Hall'); await beside(); await wait(150); assert.equal(await a.page.evaluate(() => document.querySelector('dialog.saved-maps input')?.value), 'Hall');
    await a.page.keyboard.press('Escape'); await until('Escape closes it', async () => !(await a.has('dialog.saved-maps'))); await a.button('Canvas'); await a.see(head('quiz'));
    // The list of a puck page, in the hand while another window comes in front: nothing moves at the next click.
    await a.button('Controls'); await a.see('[role=treeitem]');
    const rows = () => a.page.evaluate(() => [...document.querySelectorAll('[role=treeitem]')].map(r => r.dataset.row).join()), was = await rows(), [first, last] = await a.page.evaluate(() => [...document.querySelectorAll('[role=treeitem]')].map(r => { const b = r.getBoundingClientRect(); return [b.x + 40, b.y + b.height / 2]; }));
    await m.move(...first); await m.down(); await m.move(last[0], last[1] + 8, { steps: 4 }); await a.page.evaluate(() => dispatchEvent(new Event('blur'))); await m.up(); await wait(200); assert.equal(await rows(), was);
    // The puck of the little table *Place* lets go as well, when nobody saw the button come up.
    await a.see('.mini svg'); assert.equal(await a.page.evaluate(async () => {
      const svg = document.querySelector('.mini svg'), b = svg.getBoundingClientRect(), x = () => svg.querySelector('.first').getAttribute('cx'), rest = () => new Promise(r => setTimeout(r, 100));
      const at = (type, on, dx, buttons) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, buttons, clientX: b.x + dx, clientY: b.y + b.height / 2 }));
      at('pointerdown', svg, b.width / 2, 1); await rest(); const was = x(); at('pointermove', window, b.width * 0.8, 0); await rest(); const is = x(); at('pointerup', window, b.width * 0.8, 0); return is === was;
    }), true); await a.button('Done');
    await a.button('Canvas'); await a.see(head('quiz'));
    // A name of a file is being written, and one scrolls.
    for (const f of many) fs.writeFileSync(path.join(assets, f), pic);
    await a.button('Content'); const tile = '[data-key="file:assets/p000.png"]'; await a.see(tile); await a.page.click(tile); await a.page.keyboard.press('F2'); await a.see('.f-naming input'); await a.page.keyboard.type('mine');
    const scroll = async y => { await a.page.evaluate(y => { document.querySelector('.f-list').scrollTop = y; }, y); await wait(300); };
    await scroll(1e6); await scroll(0); assert.equal(await a.page.evaluate(() => document.activeElement.value), 'mine'); await a.page.keyboard.press('Escape');
    // A picture of a sketch that is read after its page was left is not kept in memory.
    await a.main.run(`(() => { const all = electron.ipcMain._invokeHandlers, f = all.get('ix:reference-picture'); all.set('ix:reference-picture', async (...x) => { await new Promise(r => setTimeout(r, 900)); return f(...x); }); return true; })()`);
    await a.page.evaluate(() => { const made = URL.createObjectURL, freed = URL.revokeObjectURL; window.sketches = new Set(); URL.createObjectURL = b => { const u = made.call(URL, b); if (b.type === '') window.sketches.add(u); return u; }; URL.revokeObjectURL = u => { window.sketches.delete(u); freed.call(URL, u); }; });
    fs.writeFileSync(at('sketch.png'), pic); await a.folder(at('sketch.png')); await a.button('Add a sketch…'); await until('it is shown', () => a.has('.f-sketches img'));
    await a.button('Canvas'); await a.see(head('quiz')); await a.button('Content'); await wait(300); await a.button('Canvas'); await wait(1500); assert.equal(await a.page.evaluate(() => window.sketches.size), 0);
    for (const f of many) fs.rmSync(path.join(assets, f)); fs.rmSync(path.join(example, '.artlux-cache'), { recursive: true, force: true });
    await a.menu('save'); await a.titled(/^Autumn - /);
  });
  await step('what one did not want to save can be brought back', async () => {
    const name = '.insp input[aria-label="Name"]', disk = () => project(example).blocks.quiz.name, seen = () => a.page.evaluate(s => document.querySelector(s).textContent, head('quiz'));
    assert.equal(await a.enabled('back'), false); await a.page.click(head('quiz')); await a.see(name); await a.page.click(name, { count: 3 }); await a.page.keyboard.type('Secrets'); await a.page.keyboard.press('Enter'); await a.titled(/^● Autumn/);
    await a.menu('new'); await a.see('dialog[open]'); assert.match(await a.text('dialog p'), /bring them back from the File menu/); await a.button('Do not save'); await a.button('With a table'); await a.titled(/^Untitled/); assert.equal(disk(), 'Questions'); assert.equal(await a.enabled('back'), false, 'it is of another project');
    await a.folder(example); await a.menu('open'); await a.titled(/^Autumn - /); await until('offered', () => a.enabled('back')); assert.doesNotMatch(await seen(), /Secrets/);
    await a.menu('back'); await a.titled(/^● Autumn/); await until('it is back', async () => /Secrets/.test(await seen())); await a.menu('undo'); await a.titled(/^Autumn - /); assert.equal(await a.enabled('undo'), false, 'one step'); await a.menu('redo'); await a.titled(/^● Autumn/);
    await a.menu('save'); await until('it is on the disk', () => { try { return disk() === 'Secrets'; } catch { return false; } }); await until('not offered any more', async () => !(await a.enabled('back')));
    await a.page.click(head('quiz')); await a.see(name); await a.page.click(name, { count: 3 }); await a.page.keyboard.type('Questions'); await a.menu('save'); await a.titled(/^Autumn - /); await until('as before', () => { try { return disk() === 'Questions'; } catch { return false; } });
  });
  await step('without an image to draw the visit runs as fast', async () => {
    // Each image of the visit writes its list of problems once.
    const rate = () => a.page.evaluate(() => new Promise(r => { const real = JSON.stringify, t = performance.now(); let n = 0; JSON.stringify = (...x) => { if (Array.isArray(x[0]) && typeof x[0][0] !== 'string') n++; return real(...x); }; setTimeout(() => { JSON.stringify = real; r(n * 1000 / (performance.now() - t)); }, 1200); }));
    const shown = await rate(); // As Chromium does with a minimised window: the images are asked for, and do not come.
    await a.page.evaluate(() => { window.held = []; window.real = window.requestAnimationFrame; window.requestAnimationFrame = f => { window.held.push(f); return 0; }; }); await wait(150);
    const hidden = await rate(); await a.page.evaluate(() => { window.requestAnimationFrame = window.real; window.held.forEach(f => window.real(f)); });
    console.log(`    ${shown.toFixed(0)} images a second, ${hidden.toFixed(0)} without drawing`); const least = process.env.IX_CARD === '1' ? 50 : 20; assert.ok(shown > least && hidden > least);
  });
  await step('how it is looked at stays on this PC, for each project', async () => {
    const [x, y] = await a.center('.cv'); await a.page.mouse.move(x, y); await a.page.mouse.wheel({ deltaY: 240 }); await a.button('Tree');
    const view = () => Object.entries(json(path.join(profile, 'state.json')).views).find(([k]) => k === example)?.[1];
    await until('it is kept', () => view()?.tree === true && !!view().cams); assert.doesNotMatch(Object.values(all(example)).join(), /"panes"|"cams"/); assert.match(await a.title(), /^Autumn/);
    await a.folder(one); await a.menu('open'); await a.titled(/^First/); assert.equal(await a.has('.tree'), false); await a.folder(example); await a.menu('open'); await a.titled(/^Autumn - /); await a.see('.tree');
    await a.button('Tree'); await a.button('Fit'); await a.see(head('quiz'));
  });
  await step('when the recovery cannot be written it is said, and nobody waits for it', async () => {
    const block = n => fs.mkdirSync(`${recovery(n)}.tmp`), free = n => fs.rmdirSync(`${recovery(n)}.tmp`), three = ['base.json', 'document.json', 'visit.json'];
    three.forEach(block); await a.folder(one); await a.menu('open'); await a.titled(/^First/); await a.see('.trouble'); await shot(a, '12-trouble');
    await a.drag('.cv .n > .h .nm', 8, 40); await a.titled(/^● /); await wait(500);
    // Project One is open, but the disk still has the base of Autumn: nothing of One may lie beside it.
    assert.equal(json(recovery('base.json')).path, example); assert.equal(fs.existsSync(recovery('document.json')), false);
    const t = Date.now(); await a.menu('save'); await a.titled(/^First & only - /); assert.ok(Date.now() - t < 1000, `a save waited ${Date.now() - t} ms`);
    await a.drag('.cv .n > .h .nm', 8, 40); three.forEach(free); await until('it goes on', async () => !(await a.has('.trouble')) && fs.existsSync(recovery('document.json')));
    const [b, d] = [json(recovery('base.json')), json(recovery('document.json'))]; assert.deepEqual([b.path, d.path, d.token], [one, one, b.token]);
    await a.menu('save'); await a.titled(/^First/); await a.folder(example); await a.menu('open'); await a.titled(/^Autumn - /);
  });
  await step('a file changed by another program is not written over without a question', async () => {
    await a.drag(head('quiz'), 8, 40); await a.titled(/^● /);
    const f = path.join(example, 'project.json'), theirs = `${read(f)}\n\n`; fs.writeFileSync(f, theirs);
    await a.menu('save'); await a.see('dialog[open]'); assert.match(await a.text('dialog p'), /project\.json/); await shot(a, '5-changed'); await a.button('Cancel'); await wait(100); assert.equal(read(f), theirs); await a.titled(/^● Autumn/);
    await a.menu('save'); await a.button('Save anyway'); await a.titled(/^Autumn - /); assert.notEqual(read(f), theirs);
  });
  await step('a file that is only new is not called lost', async () => {
    const f = path.join(example, 'blocks/theirs.json'), text = read(path.join(example, 'blocks/quiz.json')).replace('"id": "quiz"', '"id": "theirs"'); assert.match(text, /theirs/); await a.drag(head('quiz'), 8, 40); await a.titled(/^● /);
    await a.main.run(`(() => { const p = process.mainModule.require('fs/promises'), real = p.open; p.open = async (...x) => { if (String(x[0]).includes('Autumn') && String(x[0]).endsWith('.tmp')) { p.open = real; process.mainModule.require('fs').writeFileSync(${JSON.stringify(f)}, ${JSON.stringify(text)}); } return real(...x); }; })()`);
    await a.menu('save'); await a.see('dialog[open]'); const said = await a.text('dialog p'); assert.match(said, /They stay.*theirs\.json/); assert.doesNotMatch(said, /lost/); await a.button('Save anyway'); await a.titled(/^Autumn - /); assert.equal(read(f), text); fs.rmSync(f);
  });
  await step('a save that was cut off is finished at the next opening, and said', async () => {
    const f = 'project.json', { [f]: main, 'room.json': room } = await files.readFolder(example), now = { [f]: main, 'room.json': room }, next = { ...now, 'room.json': `${now['room.json']}\n`, [f]: `${now[f]}\n` };
    require('node:child_process').spawnSync(process.execPath, [path.join(root, 'packages/ix-files/test/dies.ts'), example, JSON.stringify(next), JSON.stringify(now), '2'], { windowsHide: true }); assert.notEqual(read(path.join(example, 'room.json')), now['room.json']); assert.equal(read(path.join(example, f)), now[f], 'half');
    await a.folder(example); await a.menu('open'); await until('it is said', async () => (await a.text('.note')) === 'A save was cut off. It is finished now.'); assert.equal(read(path.join(example, f)), next[f]);
    await a.menu('open'); await until('said once', async () => (await a.text('.note')) === ''); assert.deepEqual(fs.readdirSync(example).filter(n => /tmp|artlux/.test(n)), []);
  });
  await step('a file that is read-only is named, and "Saved" does not stand beside it', async () => {
    const f = path.join(example, 'project.json'); await a.drag(head('quiz'), 8, 40); await a.titled(/^● /); await a.menu('save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved');
    await a.drag(head('quiz'), 8, -40); await a.titled(/^● /); fs.chmodSync(f, 0o444); await a.menu('save'); await a.see('dialog[open]'); assert.match(await a.text('dialog p'), /"project\.json" is read-only/); assert.equal(await a.text('.saved'), 'Not saved'); await shot(a, '17-read-only'); await a.button('OK');
    fs.chmodSync(f, 0o666); await a.menu('save'); await a.titled(/^Autumn - /);
  });
  await step('a project that cannot be opened says why, and nothing else changes', async () => {
    const bad = (name, change) => { const d = at(name); fs.cpSync(example, d, { recursive: true }); change(d); return d; };
    const put = (d, f, t) => fs.writeFileSync(path.join(d, f), t);
    for (const [dir, says] of [[bad('Broken', d => put(d, 'room.json', '{ "format": 1, ')), /"Broken".*room\.json.*damaged/], [bad('Newer', d => put(d, 'channels.json', read(path.join(d, 'channels.json')).replace(/"format": 1/, '"format": 99'))), /newer version/], [bad('NoRoom', d => fs.rmSync(path.join(d, 'room.json'))), /room\.json.*missing/], [tmp, /not a project/], [at('nowhere'), /not there any more/]]) {
      const before = fs.existsSync(dir) && dir !== tmp ? all(dir) : null;
      await a.folder(dir); await a.menu('open'); await a.see('dialog[open]'); assert.match(await a.text('dialog p'), says); if (/Broken/.test(dir)) await shot(a, '6-broken'); await a.button('OK');
      await until('the message is gone', async () => !(await a.has('dialog[open]'))); if (before) assert.deepEqual(all(dir), before);
      await a.titled(/^Autumn - /);
    }
  });
  await step('a second start gives its project to the first, and ends', async () => {
    const b = await launch(profile, [one], true); assert.equal(await Promise.race([b.ended, wait(8000).then(() => 'still there')]), 0);
    await a.titled(/^First & only - /); assert.deepEqual(await a.main.run('electron.BrowserWindow.getAllWindows().map(w => w.isVisible())'), [false]);
    await a.main.run(`electron.Menu.getApplicationMenu().getMenuItemById('recent').submenu.items.find(i => i.label.startsWith('Autumn')).click()`); await a.titled(/^Autumn - /);
  });
  await step('nothing is lost at the end without a question', async () => {
    const before = all(example);
    await a.drag(head('quiz'), 8, 40); await a.titled(/^● /);
    await a.close(); await a.see('dialog[open]'); await a.close(); await shot(a, '7-unsaved'); await a.page.keyboard.press('Escape'); await until('no question', async () => !await a.has('dialog[open]')); await wait(200); assert.equal(await a.has('dialog[open]'), false, 'asked once'); await a.titled(/^● /);
    await a.menu('new'); await a.button('Cancel'); await a.titled(/^● Autumn/); assert.deepEqual(all(example), before);
    await a.main.run('electron.BrowserWindow.getAllWindows()[0].setBounds({ x: 60, y: 70, width: 1200, height: 760 })');
    await a.close(); await a.see('dialog[open]'); await a.button('Save'); assert.equal(await a.end(), 0); assert.notDeepEqual(all(example), before); assert.equal(fs.existsSync(path.join(profile, 'recovery')), false);
    assert.deepEqual(a.errors, []);
  });

  a = await launch(profile, [example]);
  let visit;
  await step('it comes back where it was, and opens what it is given', async () => {
    await a.titled(/^Autumn - /); await a.see(head('quiz'));
    assert.deepEqual(await a.main.run('electron.BrowserWindow.getAllWindows()[0].getBounds()'), { x: 60, y: 70, width: 1200, height: 760 }); await shot(a, '8-small');
  });
  await step('when only the window dies, the work comes back by itself', async () => {
    await a.button('Fit'); await wait(300);
    await a.drag(head('quiz'), 8, -40); await a.titled(/^● /); await a.button('Puck 2');
    await until('the recovery is written', () => fs.existsSync(recovery('document.json')) && fs.existsSync(recovery('visit.json')) && kept().sim?.pucks[2].on);
    await a.main.run('void electron.BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer()'); await wait(300); await a.titled(/^● Autumn/);
    // Through the main process: the page of puppeteer has died with the old window.
    await until('the piece is there, without a question', async () => { await a.main.run(`void electron.BrowserWindow.getAllWindows()[0].webContents.executeJavaScript('!!document.querySelector(".ixc .n") && !document.querySelector(".lost")').then(v => { globalThis.seen = v; }, () => {})`); await wait(50); return a.main.run('globalThis.seen === true'); });
    visit = kept(); await until('the visit is kept again', () => kept().play.visit.now > visit.play.visit.now); visit = kept();
  });
  await step('after a crash the changes and the visit go on', async () => {
    const before = all(example); await a.kill(); assert.deepEqual(all(example), before, 'the project itself is never touched');
    a = await launch(profile); await a.see('.lost'); assert.match(await a.text('.lost'), /Autumn was open today .*not saved/s); await shot(a, '9-lost');
    await a.menu('new'); await wait(200); assert.equal(await a.has('.lost'), true, 'it is answered first');
    await a.button('Recover it'); await a.titled(/^● Autumn/); await a.see(head('quiz')); await shot(a, '10-recovered');
    await until('the visit is kept again', () => kept().play.visit.now > visit.play.visit.now);
    const now = kept().play.visit; assert.equal(now.visit, visit.play.visit.visit); assert.equal(now.pucks[2].run, visit.play.visit.pucks[2].run, 'the same run of the puck'); assert.equal(now.pucks[2].here, true); assert.ok(now.now < visit.play.visit.now + 60_000);
    await a.menu('undo'); await a.titled(/^Autumn - /); await a.menu('redo'); await a.titled(/^● /);
    await a.menu('save'); await a.titled(/^Autumn - /); assert.notDeepEqual(all(example), before); assert.deepEqual(a.errors, []);
  });
  await step('a question left open is asked again at the next start', async () => {
    await a.drag(head('quiz'), 8, -40); await a.titled(/^● /); await until('kept', () => fs.existsSync(recovery('document.json'))); await a.kill();
    a = await launch(profile); await a.see('.lost'); await a.close(); assert.equal(await a.end(), 0); assert.equal(fs.existsSync(recovery('document.json')), true);
    a = await launch(profile); await a.button('Do not recover it'); await a.button('Throw the changes away'); await a.see('.start ul'); await shot(a, '11-recent'); assert.equal(fs.existsSync(path.join(profile, 'recovery')), false);
  });
  const left = async () => { a = await launch(profile, [example]); await a.titled(/^Autumn - /); };
  await step('what is damaged is said, and kept', async () => {
    await a.close(); await a.end(); await left(); await a.drag(head('quiz'), 8, -40); await a.titled(/^● /); await until('kept', () => fs.existsSync(recovery('document.json'))); await a.kill(); fs.writeFileSync(recovery('document.json'), '{"token": "');
    a = await launch(profile); await a.see('.lost'); const card = await a.text('.lost'); assert.match(card, /cannot be read.*damaged/s); assert.doesNotMatch(card, /No unsaved changes were found/); await shot(a, '13-damaged');
    await a.button('Open what was saved'); await a.titled(/^Autumn - /); await a.close(); await a.end();
    const kept = fs.readdirSync(profile).filter(n => n.startsWith('recovery-damaged-')); assert.equal(kept.length, 1); assert.equal(read(path.join(profile, kept[0], 'document.json')), '{"token": "');
  });
  await step('with nothing unsaved, the folder counts and not our memory of it', async () => {
    await left(); await until('kept', () => fs.existsSync(recovery('visit.json'))); await a.kill(); const f = path.join(example, 'project.json'); fs.writeFileSync(f, read(f).replace('"name": "Autumn"', '"name": "Pulled"'));
    a = await launch(profile); await a.see('.lost'); assert.match(await a.text('.lost'), /No unsaved changes were found/); await a.button('Open it again'); await a.titled(/^Pulled - /);
  });
  await step('a recovery of another project is not taken', async () => {
    await a.drag(head('quiz'), 8, 40); await a.titled(/^● /); await until('kept', () => fs.existsSync(recovery('document.json'))); await a.kill();
    const d = json(recovery('document.json')); fs.writeFileSync(recovery('document.json'), JSON.stringify({ ...d, token: 'other' })); a = await launch(profile); await a.see('.lost'); assert.match(await a.text('.lost'), /No unsaved changes were found/); await a.button('Close it'); await a.see('.start ul');
  });
  const gone = at('Gone');
  await step('what the first version left is read too', async () => {
    const three = ['base.json', 'document.json', 'visit.json'], copies = () => fs.readdirSync(profile).filter(n => n.startsWith('recovery-damaged-')).length, before = copies();
    const old = () => { const [b, d, v] = three.map(n => json(recovery(n))); fs.writeFileSync(recovery('base.json'), JSON.stringify({ path: b.path, files: b.files })); fs.writeFileSync(recovery('document.json'), JSON.stringify(d.files)); const { sim, ...o } = JSON.parse(v.visit); fs.writeFileSync(recovery('visit.json'), JSON.stringify({ ...o, pucks: { 1: { on: true, x: 500, y: 400 }, 2: { on: false, x: 900, y: 400 } } })); };
    for (const saved of [true, false]) {
      await a.menu('example'); await a.titled(/^Autumn table - /); if (saved) { await a.folder(gone); await a.menu('saveAs'); await a.titled(/^Gone - /); }
      await a.drag(head('quiz'), 8, 60); await a.titled(/^● /); await until('all is kept', () => three.every(n => fs.existsSync(recovery(n)))); await wait(100); await a.kill(); old(); const { now } = json(recovery('visit.json')).play.visit;
      a = await launch(profile); await a.see('.lost'); assert.match(await a.text('.lost'), saved ? /not saved/ : /never saved/); assert.doesNotMatch(await a.text('.lost'), /damaged/); await a.button('Recover it'); await a.titled(saved ? /^● Gone/ : /^● Autumn table/);
      await until('the visit goes on', () => { const v = json(recovery('visit.json')); return v.token && JSON.parse(v.visit).play.visit.now > now; });
      if (saved) { await a.menu('save'); await a.titled(/^Gone - /); } else { await a.menu('new'); await a.button('Do not save'); await a.button('With a table'); await a.titled(/^Untitled/); }
    }
    assert.equal(copies(), before, 'nothing was called damaged');
  });
  await step('the folder is gone for good: the work can still be saved, each way', async () => {
    const parts = Object.keys(all(gone)), asks = async () => { await until('the question', async () => (await a.text('dialog[open] p')) === 'Its films and pictures cannot be copied. Save without them?'); };
    const lose = async () => { await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/); await a.folder(gone); await a.menu('open'); await a.titled(/^(Gone|Rescue 1) - /); await a.see(head('quiz')); await a.drag(head('quiz'), 8, 60); await a.titled(/^● /); fs.rmSync(gone, { recursive: true }); }, again = () => fs.cpSync(at('Rescue 1'), gone, { recursive: true });
    await lose(); await a.menu('save'); await asks(); await shot(a, '14-gone'); await a.button('Cancel'); await a.titled(/^● Gone/);
    await a.folder(at('Rescue 1')); await a.menu('save'); await asks(); await a.button('Save without them'); await a.titled(/^Rescue 1 - /); assert.deepEqual(Object.keys(all(at('Rescue 1'))), parts); assert.equal(project(at('Rescue 1')).name, 'Rescue 1');
    again(); await lose(); await a.folder(at('Rescue 2')); await a.menu('saveAs'); await asks(); await a.button('Save without them'); await a.titled(/^Rescue 2 - /);
    again(); await lose(); await until('kept', () => fs.existsSync(recovery('document.json'))); await wait(100); await a.kill(); a = await launch(profile); await a.button('Recover it'); await a.titled(/^● /);
    await a.folder(at('Rescue 3')); await a.close(); await a.see('dialog[open]'); await a.button('Save'); await asks(); await a.button('Save without them'); await a.end(); assert.equal(project(at('Rescue 3')).name, 'Rescue 3');
  });
  await step('damaged, and the folder is gone: what was saved can still be opened', async () => {
    fs.cpSync(at('Rescue 1'), gone, { recursive: true }); a = await launch(profile, [gone]); await a.titled(/^Rescue 1 - /); await a.see(head('quiz')); await a.drag(head('quiz'), 8, 60); await a.titled(/^● /); await until('kept', () => fs.existsSync(recovery('document.json'))); await wait(100); await a.kill(); fs.writeFileSync(recovery('document.json'), '{"to'); fs.rmSync(gone, { recursive: true });
    a = await launch(profile); await a.see('.lost'); assert.match(await a.text('.lost'), /damaged.*copy of it as it was last saved/s); await shot(a, '15-copy'); await a.button('Open the copy'); await a.titled(/^● Rescue 1/); await a.see(head('quiz'));
    await a.menu('new'); await a.button('Do not save'); await a.button('With a table'); await a.titled(/^Untitled/);
  });
  await step('the last second before the end of the session is kept', async () => {
    await a.folder(example); await a.menu('open'); await a.titled(/^Pulled - /); const name = '.insp input[aria-label="Name"]'; await a.see(head('quiz')); await a.page.click(head('quiz')); await a.see(name); await a.page.click(name, { count: 3 }); await a.page.keyboard.type('LAST WORDS');
    await a.main.run(`void electron.BrowserWindow.getAllWindows()[0].emit('session-end')`); await a.end(); assert.match(read(recovery('document.json')), /LAST WORDS/);
    a = await launch(profile); await a.see('.lost'); assert.match(await a.text('.lost'), /not saved/); await a.button('Do not recover it'); await a.button('Throw the changes away'); await a.see('.start ul');
  });
  await step('a view that shows nothing is not taken', async () => {
    await a.folder(example); await a.menu('open'); await a.titled(/^Pulled - /); const [x, y] = await a.center('.cv'); await a.page.mouse.move(x, y); await a.page.mouse.wheel({ deltaY: -200 }); await wait(900); await a.close(); await a.end();
    const f = path.join(profile, 'state.json'), s = json(f), v = s.views[example], ids = Object.keys(v.cams); assert.ok(ids.length);
    for (const cam of [{ x: -90000, y: -90000, z: 1 }, { x: 1 }, null]) {
      s.views[example] = { ...v, cams: Object.fromEntries(ids.map(k => [k, cam])) }; fs.writeFileSync(f, JSON.stringify(s)); a = await launch(profile, [example]); await a.titled(/^Pulled - /); await a.see('.cv .n'); await wait(150);
      assert.ok(await a.page.evaluate(() => { const c = document.querySelector('.cv').getBoundingClientRect(); return [...document.querySelectorAll('.cv .n')].some(n => { const r = n.getBoundingClientRect(); return r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom; }); }), JSON.stringify(cam)); assert.deepEqual(a.errors, []); await a.close(); await a.end();
    }
  });
  await step('the reason in the bar is in plain words', async () => {
    const p = at('profile2'); fs.mkdirSync(p); fs.writeFileSync(path.join(p, 'recovery'), 'x'); a = await launch(p, [example]); await a.see('.trouble');
    assert.doesNotMatch(await a.page.evaluate(() => { const e = document.querySelector('.trouble'); return e.textContent + e.title; }), /[A-Z]{4,}|[A-Z]:\\|mkdir/); await a.close(); await a.end(); a = await launch(profile);
  });
  await step('the first things for an empty piece fit in one', async () => {
    const at_ = f => import(pathToFileURL(path.join(root, f))), { startsFor } = await at_('src/interactive/renderer/starts.ts'), { applyEdits, checkProject } = await at_('packages/ix-project/src/index.ts'), { libraryPins } = await at_('packages/ix-contracts/src/index.ts');
    await a.button('New project'); await a.button('With a table'); await a.titled(/^Untitled/); await shot(a, '16-empty'); 
    const [cx, cy] = await a.center('.cv .empty'), [vx, vy] = await a.center('.cv'); assert.ok(Math.hypot(cx - vx, cy - vy) < 60, 'in the middle');
    // One click, and the simulated table has a puck with a button; one step back, and it is empty again.
    await a.button('A puck with a button'); await a.see(head('puck')); await a.button('Puck 1'); await until('its button', async () => (await glass(a.page).button()) === 'Start'); await shot(a, '18-begun');
    await a.menu('undo'); await a.see('.cv .empty'); await until('nothing more to undo', async () => !(await a.enabled('undo'))); await a.titled(/^Untitled - /);
    await a.folder(at('Blank')); await a.menu('save'); await a.titled(/^Blank - /); const blank = project(at('Blank'));
    for (const s of startsFor(blank)) { const r = applyEdits(blank, s.edits, libraryPins); assert.ok(r.ok, `${s.name}: ${r.reason}`); assert.deepEqual(checkProject(r.project, libraryPins).filter(x => x.level === 'error'), []); }
    await a.close(); await a.end(); a = await launch(profile);
  });
  await step('the outputs of this PC: a window, the switch, and the engine outlives the window', async () => {
    const log = at('engine.log'), dir = at('Room'), heard = () => (fs.existsSync(log) ? read(log).split('\n').filter(Boolean).map(l => JSON.parse(l)) : []), born = () => heard().filter(m => m.type === 'born'), doc = () => heard().filter(m => m.type === 'doc').at(-1)?.doc, open_ = () => (doc()?.projectors ?? []).map(p => p.id), runs = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
    const word = async () => (await a.text('[data-output="wall"] .state')) ?? 'closed', rooms = () => json(path.join(profile, 'state.json')).rooms?.[dir]?.wall, start = async () => { a = await launch(profile, [dir]); await a.titled(/^Autumn table - |^Room - /); await a.see('.rail'); if (!await a.has('[data-output="wall"]')) await a.button('Outputs'); await a.see('[data-output="wall"]'); };
    fs.cpSync(example, dir, { recursive: true }); { const f = path.join(dir, 'project.json'); fs.writeFileSync(f, read(f).replace(/"name": "[^"]*"/, '"name": "Room"')); }
    await a.close(); await a.end(); Object.assign(process.env, { ARTLUX_IX_ENGINE: path.join(__dirname, 'app-engine.cjs'), IX_ENGINE_LOG: log }); const files_ = all(dir);
    await start(); await wait(300); assert.deepEqual(heard(), [], 'nothing is open: no engine'); assert.equal(await word(), 'closed'); await shot(a, '19-outputs');
    const click = (sel, text) => a.page.evaluate((s, t) => { const b = [...document.querySelectorAll(`${s} button`)].find(x => x.textContent.trim() === t || x.ariaLabel === t); if (!b) throw new Error(`no ${t}`); b.click(); }, sel, text), card = '[data-output="wall"]';
    await click(card, 'A window of its own'); await until('its window', () => open_().join() === 'wall'); await until('window', async () => (await word()) === 'window'); const w = doc().projectors[0]; assert.ok(w.window.width > 0 && w.title); assert.deepEqual(doc().fixtures, [], 'no lamp yet'); await shot(a, '20-window');
    fs.writeFileSync(`${log}.say`, JSON.stringify({ type: 'outputPlace', id: 'wall', x: w.window.x + 7, y: w.window.y + 9, w: w.window.width, h: w.window.height })); await until('the new place is kept', () => { try { return rooms()?.x === w.window.x + 7; } catch { return false; } });
    await a.page.click('[data-output="wall"] .name'); await a.button('To front'); await until('in front', () => heard().some(m => m.type === 'outputFront' && m.id === 'wall')); await shot(a, '22-front');
    await a.button('Send to the room'); await a.see('.does .ask'); await shot(a, '21-send'); await a.button('Send'); await until('the lamps', () => doc().fixtures.length > 0);
    // Only the window of the app dies.
    await wait(500); await a.main.run('void electron.BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer()'); await wait(800); await a.titled(/^Room/); assert.equal(born().length, 1); assert.ok(runs(born()[0].pid)); assert.ok(doc().fixtures.length > 0, 'the lamps stay on');
    const e = born()[0].pid; await a.close(); await a.end(); assert.equal(heard().at(-1).type, 'quit'); assert.doesNotMatch(heard().at(-1).last, /[1-9]\d*\.?\d*(,|\])/, 'dark first'); assert.equal(runs(e), false); assert.deepEqual(all(dir), files_, 'nothing of it is in the project');
    // The next day its window comes back where it was, and the lamps wait.
    fs.rmSync(log); await start(); await until('its window again', () => open_().join() === 'wall'); assert.equal(doc().projectors[0].window.x, w.window.x + 7); assert.deepEqual(doc().fixtures, []); assert.equal(await a.page.evaluate(() => document.querySelector('.does [role="switch"]').getAttribute('aria-checked')), 'false');
    const f = born()[0].pid; fs.writeFileSync(`${log}.say`, JSON.stringify({ type: 'outputClosed', id: 'wall' })); await until('closed', async () => (await word()) === 'closed'); await until('no engine', () => !runs(f)); assert.deepEqual(a.errors, []);
    await a.close(); await a.end(); fs.rmSync(log);
    // The window dies with a project that has nothing to recover: the start page has no switch, so the room must not stay on.
    a = await launch(profile); await a.button('Open the example'); await a.titled(/^Autumn table - /); await a.see('.rail'); if (!await a.has('[data-output="wall"]')) await a.button('Outputs'); await a.see('[data-output="wall"]'); await click(card, 'A window of its own'); await a.button('Send to the room'); await a.see('.does .ask'); await a.button('Send'); await until('the lamps', () => doc()?.fixtures.length > 0);
    const g = born()[0].pid; await a.main.run('void electron.BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer()'); await until('the room is off', () => !runs(g)); assert.equal(heard().at(-1).type, 'quit'); assert.equal(born().length, 1);
    await a.kill();
    // An engine of an app that was killed lives on: it is ended, and only that one.
    const exe = require('electron'), sleeper = () => spawn(exe, ['-e', 'setInterval(() => {}, 1000)'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'ignore', windowsHide: true }), note = (app, c) => fs.writeFileSync(path.join(profile, 'engine.json'), JSON.stringify({ app, pid: c.pid, exe })), mine = sleeper(), other = sleeper();
    try {
      note(process.pid, mine); a = await launch(profile); /* The window does not wait for it. */ if (process.platform === 'win32') await until('the old engine is ended', () => !runs(mine.pid)); await a.close(); await a.end();
      note(process.pid + 1, other); a = await launch(profile); assert.equal(runs(other.pid), true, 'of another program'); await a.close(); await a.end();
    } finally { mine.kill(); other.kill(); }
    delete process.env.ARTLUX_IX_ENGINE; a = await launch(profile);
  });
  await step('a 3D scene stands under the pages of the pucks, hears a finger, and is made again when its file changes', async () => {
    const dir = at('Scenes'), scene = path.join(dir, 'assets/scenes/own'), file = path.join(scene, 'scene.js');
    fs.cpSync(example, dir, { recursive: true }); fs.mkdirSync(scene, { recursive: true });
    fs.writeFileSync(path.join(scene, 'scene.json'), JSON.stringify({ scene: 1, name: 'Own', inputs: [], events: ['Tapped'] }));
    const code = colour => `export default function make({ THREE, table }) { return { layer() { const m = new THREE.Mesh(new THREE.BoxGeometry(table.width, 10, table.height), new THREE.MeshBasicMaterial({ color: '${colour}' })); m.position.set(table.width / 2, 0, table.height / 2); m.userData.touch = true; return { group: m, tap(_hit, emit) { m.material.color.set('#00ff00'); emit('Tapped'); }, update() {} }; } }; }`;
    fs.writeFileSync(file, code('#ff0000'));
    { const f = path.join(dir, 'project.json'), p = json(f), g = p.root, [t] = Object.entries(g.nodes).find(([, n]) => n.use === 'artlux/table@1'); p.name = 'Scenes';
      g.nodes.own = { use: 'artlux/scene-file@1', at: [0, 900], set: { File: 'assets/scenes/own' } }; g.nodes.ownlayer = { use: 'artlux/layer@1', at: [240, 900], set: { Pins: JSON.stringify({ inputs: [], events: ['Tapped'] }) } };
      g.wires = [...g.wires.filter(w => !(w.to[0] === t && w.to[1] === 'Background')), { from: ['own', 'Scene'], to: ['ownlayer', 'Scene'] }, { from: ['ownlayer', '3D Scene'], to: [t, 'Background'] }]; fs.writeFileSync(f, JSON.stringify(p)); }
    await a.see('.start ul'); await a.folder(dir); await a.menu('open'); await a.titled(/^Scenes - /);
    // What one sees, in the middle between two pucks: the picture of the window, and not what the page believes.
    const colour = async () => { const [x, y] = await a.center('.ixp-table iframe'), c = await a.page.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png' }); await c.detach(); return a.page.evaluate(async (d, x, y) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const e = document.createElement('canvas'); e.width = i.width; e.height = i.height; const g = e.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(x, y, 1, 1).data].slice(0, 3); }, data, Math.round(x), Math.round(y)); };
    await a.page.click('.ixp-table [aria-label="Whole table"]'); await until('it is red', async () => { const [r, g, b] = await colour(); return r > 150 && g < 80 && b < 80; }, 15000); await shot(a, '24-scene');
    fs.writeFileSync(file, code('#0000ff')); await until('it is blue', async () => { const [r, g, b] = await colour(); return b > 150 && r < 80 && g < 80; }, 15000);
    { const [x, y] = await a.center('.ixp-table iframe'); await a.page.mouse.move(x, y); await a.page.mouse.down(); await wait(120); await a.page.mouse.up(); } await until('the finger makes it green', async () => { const [r, g, b] = await colour(); return g > 150 && r < 80 && b < 80; });
    fs.writeFileSync(file, 'export default function make() { return {'); await until('a mistake in it is said', async () => a.page.evaluate(() => !!document.querySelector('[data-n="ownlayer"].bad, [data-n="ownlayer"] .bad, [data-n="ownlayer"] .fault, [data-n="ownlayer"][title]') || document.body.innerText.includes('scene.js'))); await a.see('.glass-says.bad'); await shot(a, '25-fault');
    // Nothing outside of the assets, and nothing of another project.
    const ask = (w, n, f) => a.page.evaluate((w, n, f) => window.ix.asset(w, n, f), w, n, f), n = await a.page.evaluate(async () => { for (let i = 0; i < 50; i++) if ((await window.ix.asset('list', i, 'assets/scenes/own')).ok) return i; }); assert.deepEqual((await ask('list', n, 'assets/scenes/own')).is, ['scene.js', 'scene.json']);
    for (const f of ['project.json', 'assets/../project.json', 'assets/..\\project.json', 'C:/Windows/win.ini', 'assets/x.png']) assert.equal((await ask('read', n, f)).ok, false, f); assert.equal((await ask('read', n - 1, 'assets/scenes/own/scene.js')).ok, false);
    // While it is open its folder can be renamed.
    fs.renameSync(dir, `${dir}2`); fs.renameSync(`${dir}2`, dir);
    a.errors.length = 0;
  });
  await step('each output shows its live picture in its window', async () => {
    const dir = at('Pictures'), films = path.join(dir, 'assets/films'), data = path.join(root, 'engine/testdata');
    fs.cpSync(example, dir, { recursive: true }); fs.mkdirSync(films, { recursive: true }); fs.copyFileSync(path.join(data, 'loop-avc-640x360.mp4'), path.join(films, 'a.mp4')); fs.copyFileSync(path.join(data, 'hap-64x64-24f.mov'), path.join(films, 'h.mov'));
    { const f = path.join(dir, 'project.json'), p = json(f), g = p.root, id = out => Object.entries(g.nodes).find(([, n]) => n.set?.Output === out)[0]; p.name = 'Pictures';
      const film = (n, file, to) => { g.nodes[n] = { use: 'artlux/video-file@1', at: [0, 900], set: { File: `assets/films/${file}` } }; g.nodes[`${n}t`] = { use: 'artlux/timeline@1', at: [240, 900], set: { Length: 60000 } }; g.wires = [...g.wires.filter(w => !to.includes(w.to[0]) || w.to[1] !== 'Picture'), { from: [n, 'Film'], to: [`${n}t`, 'Film 1'] }, ...to.map(t => ({ from: [`${n}t`, 'Picture'], to: [t, 'Picture'] }))]; };
      film('fa', 'a.mp4', [id('wall'), id('strip')]); film('fh', 'h.mov', [id('side')]); fs.writeFileSync(f, JSON.stringify(p)); }
    await a.folder(dir); await a.menu('open'); await a.titled(/^Pictures - /); await a.button('Outputs');
    const lit = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2]; return n / (d.length / 4); }, o), says = o => a.page.evaluate(o => { const e = document.querySelector(`[data-output="${o}"] .preview-says`); return e?.hidden ? '' : e?.textContent; }, o);
    await until('the film is seen', async () => (await lit('wall')) > 20, 15000); assert.equal(await says('wall'), ''); await until('the strip reads it', async () => (await lit('strip')) > 5);
    await until('a HAP film too, that Chrome cannot play', async () => (await lit('side')) > 5); assert.equal(await says('side'), ''); await shot(a, '26-pictures');
    // The line of the strip is drawn on the live picture, in the shape of the film.
    const pic = '[data-output="strip"] canvas.reading'; await a.page.click('[data-output="strip"] [aria-label="The line on the picture"]'); await a.see(pic);
    await until('the picture under the line, 16 to 9', () => a.page.evaluate(s => { const c = document.querySelector(s), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return d.some((v, i) => i % 4 !== 3 && v > 60) && Math.abs(c.clientWidth / c.clientHeight - 16 / 9) < 0.05; }, pic)); await shot(a, '26b-line'); await a.page.click('[data-output="strip"] [aria-label="The line on the picture"]');
    // Where a projector lays it: the page Mapping, a corner is moved, and one step of undo takes it back.
    await a.page.click('[data-output="wall"] [aria-label="Slices and mapping"]'); const corner = '.map-page .m-wall [aria-label="Top left"]'; await a.see(corner); await shot(a, '27-map');
    await a.page.focus(corner); await a.page.keyboard.press('ArrowRight'); await a.titled(/^● Pictures/); await a.menu('save'); await a.titled(/^Pictures - /); assert.ok(json(path.join(dir, 'room.json')).outputs.wall.mapping, 'it is in the project'); await a.menu('undo'); await a.titled(/^● Pictures/); await a.menu('save'); await a.titled(/^Pictures - /); assert.equal(json(path.join(dir, 'room.json')).outputs.wall.mapping, undefined);
    // A second object lies in front, dark until something is wired to it; the first keeps its picture and its wire.
    await a.page.click('.map-page .m-plus [title^="Another picture"]'); await a.titled(/^● Pictures/); await wait(300); await shot(a, '28-objects');
    await a.button('Outputs'); await until('with two objects', async () => (await lit('wall')) > 20); await shot(a, '29-two'); await a.menu('undo'); await a.page.click('[data-output="wall"] [aria-label="Slices and mapping"]'); await a.see(corner);
    await a.button('Outputs'); await until('the picture again', async () => (await lit('wall')) > 20);
    // Blackout is black here too. Minimised, nothing is drawn; opened again it is there again.
    await a.button('Blackout'); await until('dark', async () => (await lit('wall')) === 0 && (await lit('strip')) === 0); await a.button('Blackout'); await until('light', async () => (await lit('wall')) > 20);
    await a.page.click('[data-output="wall"] [aria-label="Minimise"]'); await until('away', async () => (await lit('wall')) === null); await a.page.click('[data-small="wall"]'); await until('there again', async () => (await lit('wall')) > 20);
    assert.deepEqual(a.errors, []);
  });
  await step('a window that hangs can still be closed', async () => {
    await a.menu('new'); await a.button('With a table'); await a.titled(/^Untitled/); void a.page.evaluate(() => { for (;;); }).catch(() => {}); await wait(200);
    await a.close(); await a.end();
  });
  if (real) assert.equal(fs.existsSync(real), had, 'the real profile was made by a test');
  console.log(`all ${done} steps in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`BAD ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
