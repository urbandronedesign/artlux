// The libraries of building blocks in the real app, hidden: ArtLux, Mine and Team; keep, take, try, remove. node tests/interactive/library.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { glass, build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-library-'))), at = (...p) => path.join(tmp, ...p), dir = at('Piece'), team = at('Our blocks'), profile = at('profile');
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
const card = (lib, block) => `.lib .card[data-key="${lib}/${block}"]`, tab = async name => { await a.page.evaluate(t => [...document.querySelectorAll('.lib [role=tab]')].find(b => b.textContent === t).click(), name); await wait(100); }, lib = () => a.text('.lib');
const views = () => a.page.evaluate(() => window.ix.library.look(true)), idOf = async kind => (await views()).find(v => v.kind === kind)?.id;
/** What an address answers, asked by the main process: a page could not even ask. */
const status = async url => { await a.main.run(`(globalThis.answer = 0, electron.net.fetch(${JSON.stringify(url)}).then(r => { globalThis.answer = r.status; }, () => { globalThis.answer = -1; }), true)`); return until('an answer', () => a.main.run('globalThis.answer')); };
const folders = d => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name) : []);
/** The picture of the trial: how much of it is not black, and all of it. */
const trying = () => a.page.evaluate(() => { const c = document.querySelector('.lib .trying canvas'); if (!c?.width) return null; const g = new OffscreenCanvas(64, 36).getContext('2d'); g.drawImage(c, 0, 0, 64, 36); return [...g.getImageData(0, 0, 64, 36).data]; });
const lit = d => d ? d.reduce((n, v, i) => n + (i % 4 < 3 && v > 24), 0) : 0;

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), { STARTERS } = await import(pathToFileURL(path.join(root, 'packages/ix-contracts/src/three.ts')));
  for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Piece', blocks: { mine: { format: 1, id: 'mine', name: 'Glow', inputs: [{ name: 'Size', kind: 'number', value: 1 }], outputs: [{ name: 'Size', kind: 'number' }], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [300, 0] } }, wires: [{ from: ['in', 'Size'], to: ['out', 'Size'] }] } } }, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes: { glow: { use: 'block:mine', at: [600, 200] }, wall: { use: 'artlux/screen@1', at: [600, 0], set: { Output: 'wall' } } }, wires: [] } }))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  const open = async () => { a = await launch(profile, [dir]); await a.titled(/Piece - /); await a.see('.rail'); if (!await a.has('.lib')) { await a.page.click('.cv'); await a.page.keyboard.press('b'); } await a.see('.lib'); };
  await open(); let own, art;
  await step('the blocks of ArtLux are there, with their pictures', async () => {
    await a.see('.lib .card[data-key$="/film"]'); art = await idOf('artlux'); await until('their pictures', () => a.page.evaluate(() => { const l = [...document.querySelectorAll('.lib .card img.face')]; return l.length > 3 && l.slice(0, 3).every(i => i.complete && i.naturalWidth > 0); })); await shot('l1-artlux');
    const v = (await views()).find(v => v.kind === 'artlux'); assert.equal(v.canWrite, false); assert.deepEqual(v.broken, []); own = await idOf('mine'); assert.match(own, /^mine-/);
  });
  await step('only the moving picture of a block has an address, and nothing else of its folder', async () => {
    const look = (await views()).find(v => v.kind === 'artlux').blocks.find(b => b.card.id === 'film').look; assert.match(look, /^app:\/\/library\//); assert.equal(await status(look), 200); const base = look.split('?')[0];
    for (const bad of [`${base}/block.json`, `${base}/look.webp`, `${base}/patches/film.json`, `${base}/examples/waves.mp4`, 'app://library/artlux', 'app://library/artlux/library.json', 'app://library/artlux/%2e%2e/index.html', 'app://library/artlux/..%5Cmain%5Cindex.js', 'app://library/mine/film', 'app://library/'])
      assert.equal(await status(bad), 404, bad);
  });
  await step('Try: its film plays in the panel, with a table and pictures of its own; its examples have an address only until it stops', async () => {
    await a.page.click(card(art, 'film')); await a.button('Try'); await until('its picture', async () => lit(await trying()) > 800, 25000); const one = await trying(); await until('it moves', async () => { const d = await trying(); return d && d.reduce((n, v, i) => n + (Math.abs(v - one[i]) > 8), 0) > 200; }); await shot('l2-try');
    const url = 'app://project/1000000001/assets/'; assert.equal(await status(`${url}waves.mp4`), 200); for (const bad of ['', 'block.json', '../block.json', '%2e%2e/block.json', '..%5Cblock.json', 'patches/film.json']) assert.equal(await status(url + bad), 404, bad);
    const long = await a.page.evaluate(() => window.ix.content.list(1000000001)); assert.equal(long.items.length, 1); assert.ok(long.items[0].ms > 1000); assert.equal(long.items[0].file, 'assets/waves.mp4');
    await a.button('Stop'); await until('gone', async () => (await status(`${url}waves.mp4`)) === 404); assert.equal(await a.has('.lib .trying'), false); assert.equal(await a.text('.saved'), 'Saved');
  });
  await step('taken with two clicks: a copy in the piece', async () => {
    await a.page.click(card(art, 'film'), { count: 2 }); await until('its node', () => a.page.evaluate(() => [...document.querySelectorAll('.cv [data-n]')].some(n => /Film/.test(n.textContent)))); await a.button('Save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved');
    const all = fs.readdirSync(dir, { recursive: true }).map(String).filter(f => f.endsWith('.json')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'); assert.match(all, /"block": "film"/); await shot('l3-taken');
  });
  const node = async () => { await a.button('Fit'); await wait(400); await a.page.click('.cv [data-n="glow"] > .h'); await until('its words', async () => /Where it comes from/.test(await a.page.evaluate(() => document.body.innerText.replace(/WHERE IT COMES FROM/, 'Where it comes from')))); };
  const keep = async (name, where) => { await node(); await wait(300); await a.button('Keep in the Library…'); await a.see('form.keeper'); await a.page.click('form.keeper input', { count: 3 }); await a.page.keyboard.type(name); if (where) await a.page.evaluate(w => { const s = [...document.querySelectorAll('form.keeper select')].at(-1), all = [...document.querySelectorAll('form.keeper select')].find(s => [...s.options].some(o => o.value === w)) ?? s; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(all, w); all.dispatchEvent(new Event('change', { bubbles: true })); }, where); await shot(`l4-keep-${name}`); await a.button('Keep'); await until('kept', async () => !await a.has('form.keeper')); };
  await step('kept in Mine: it is on the disk of this PC, and there again after a start', async () => {
    await keep('My film', own); await tab('Mine'); await until('its card', async () => /My film/.test(await lib())); const d = path.join(profile, 'library'); assert.equal(folders(d).length, 1); const c = JSON.parse(fs.readFileSync(path.join(d, folders(d)[0], 'block.json'), 'utf8')); assert.equal(c.name, 'My film'); assert.equal(c.version, 1);
    await a.button('Save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); await a.close(); await a.end(); await open(); await tab('Mine'); await until('its card', async () => /My film/.test(await lib()));
  });
  await step('a second version of it; the first one can be had again; and a version that is not the last one is refused', async () => {
    await keep('My film', own); const v = (await views()).find(v => v.kind === 'mine'); assert.deepEqual(v.blocks.map(b => b.card.version), [2]); const id = v.blocks[0].card.id;
    const r = await a.page.evaluate(async (l, b) => { const L = window.ix.library, v = (await L.look(true)).find(v => v.id === l); return { old: await L.old(l, b, 1), none: await L.old(l, b, 7), late: await L.keep(l, v.blocks[0], 1) }; }, own, id);
    assert.equal(r.old.ok && r.old.block.card.version, 1); assert.equal(r.none.ok, false); assert.equal(r.late.ok, false); console.log(`    ${r.none.why} | ${r.late.why}`); assert.ok(r.none.why.length < 140 && r.late.why.length < 140);
    const no = await a.page.evaluate(async (l, m) => { const L = window.ix.library, v = await L.look(true), b = v.find(v => v.id === m).blocks[0]; return [await L.keep(l, b, null), await L.remove(l, 'film'), await L.keep('nowhere', b, null), await L.keep(m, { card: { id: '../out', name: 'x', version: 1, main: { as: 'block', id: 'x' }, sheet: {}, format: 1 }, patches: { blocks: {}, pucks: {} } }, null)]; }, art, own);
    assert.ok(no.every(r => r.ok === false && r.why), JSON.stringify(no)); assert.ok(fs.existsSync(path.join(root, process.env.IX_EXE ? 'packages/ix-blocks/library/film/block.json' : 'packages/ix-blocks/library/film/block.json'))); assert.deepEqual(folders(path.dirname(profile)).filter(f => f === 'out'), []);
  });
  let us;
  await step('the folder of the team: chosen, and made into a library; a block is kept for everybody', async () => {
    fs.mkdirSync(team); await tab('Team'); await shot('l4-no-team'); await a.folder(null); await a.button('Choose the folder…'); await wait(300); assert.match(await lib(), /A folder that all of you reach/);
    await a.folder(path.join(profile, 'library')); await a.button('Choose the folder…'); await wait(400); assert.match(await lib(), /A folder that all of you reach/, 'Mine is not for the team');
    await a.folder(team); await a.button('Choose the folder…'); await until('it is there', async () => /Forget this folder/.test(await lib())); assert.ok(fs.existsSync(path.join(team, 'library.json'))); us = await idOf('team'); await keep('Our film', us); await until('its card', async () => /Our film/.test(await lib())); assert.equal(folders(team).length, 1);
  });
  await step('another person puts a block there: it comes by itself, and its code is said before it is taken', async () => {
    const from = path.join(root, 'packages/ix-blocks/library/object'); fs.cpSync(from, path.join(team, 'their-object'), { recursive: true }); const f = path.join(team, 'their-object/block.json'); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), id: 'their-object', name: 'Their object', by: 'Somebody' }));
    const g = path.join(team, 'their-object/patches/rings.json'), p = JSON.parse(fs.readFileSync(g, 'utf8')); p.graph.nodes.own = { use: 'artlux/three@1', at: [0, 900], set: { Space: '3D', Code: STARTERS['3D'].code, Pins: STARTERS['3D'].pins } }; fs.writeFileSync(g, JSON.stringify(p));
    await a.see(card(us, 'their-object')); await a.page.click(card(us, 'their-object')); await until('said', async () => /It brings code of its own, from Somebody/.test(await lib())); await shot('l5-code');
  });
  await step('the folder is away: that is said, its blocks are still named, nothing is written; it comes back by itself', async () => {
    fs.renameSync(team, `${team} away`); await until('said', async () => /is not there/.test(await lib())); await shot('l6-away'); const v = (await views()).find(v => v.kind === 'team'); assert.ok(v.away); assert.equal(v.id, us);
    const r = await a.page.evaluate(async (l, m) => { const L = window.ix.library, b = (await L.look(true)).find(v => v.id === m).blocks[0]; return L.keep(l, { ...b, card: { ...b.card, id: 'lost' } }, null); }, us, own); assert.equal(r.ok, false); assert.equal(fs.existsSync(team), false);
    fs.renameSync(`${team} away`, team); await until('there again', async () => /Our film/.test(await lib()) && !/is not there/.test(await lib()));
  });
  await step('started while the folder is away: Mine and ArtLux are there, and Team when it is back', async () => {
    if (await a.text('.saved') !== 'Saved') { await a.button('Save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); } await a.close(); await a.end(); fs.renameSync(team, `${team} away`); await open(); await tab('Team'); await until('said', async () => /is not there/.test(await lib())); assert.equal(await idOf('team'), us); await tab('Mine'); assert.match(await lib(), /My film/);
    fs.renameSync(`${team} away`, team); await tab('Team'); await until('there again', async () => /Our film/.test(await lib()));
  });
  await step('taken out of Mine, after a question; the piece keeps its copy', async () => {
    await tab('Mine'); const v = (await views()).find(v => v.kind === 'mine'); await a.page.click(card(own, v.blocks[0].card.id)); await a.button('Remove…'); await a.button('Remove'); await until('gone', async () => /Nothing is kept here yet/.test(await lib())); assert.ok(await a.page.evaluate(() => [...document.querySelectorAll('.cv [data-n]')].some(n => /Film/i.test(n.textContent))));
    await tab('Team'); await a.button('Forget this folder'); await until('no folder', async () => /A folder that all of you reach/.test(await lib())); assert.equal(folders(team).length, 2, 'its files stay');
  });
  await step('nobody looks: the folders are not read any more', async () => {
    await a.main.run(`(() => { const w = electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html')).webContents, was = w.send.bind(w); globalThis.told = 0; w.send = (c, ...r) => { if (c === 'ix:library') globalThis.told++; was(c, ...r); }; return true; })()`);
    const put = n => { fs.mkdirSync(path.join(profile, 'library', n)); fs.writeFileSync(path.join(profile, 'library', n, 'block.json'), '{ damaged'); }, told = () => a.main.run('globalThis.told'); put('one'); await until('told while the panel is there', async () => await told() > 0);
    // Details of a block looks too: it says when a newer version is there.
    await a.page.click('.lib header .x'); await until('closed', async () => !await a.has('.lib')); await a.page.mouse.click(520, 700); await until('nothing chosen', async () => !/comes from/i.test(await a.page.evaluate(() => document.body.innerText))); await wait(500); const n = await told(); put('two'); await wait(4000); assert.equal(await a.main.run('globalThis.told'), n);
  });
  const left = async () => { const asks = await a.text('.saved') !== 'Saved'; await a.close(); if (asks) await a.button('Do not save'); await a.end(); }; await left();
  await step('a visit made of four blocks: Attract, Menu, a film to its own end, the Quiz, and back', async () => {
    const d = at('Visit'), mm = { format: 1, name: 'Visit', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes: { movie: { use: 'artlux/video-file@1', at: [-300, 200], set: { File: 'assets/waves.mp4' } } }, wires: [] } };
    for (const [f, text] of Object.entries(saveProject(mm))) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), text); } fs.mkdirSync(path.join(d, 'assets'), { recursive: true }); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/waves.mp4'), path.join(d, 'assets/waves.mp4'));
    a = await launch(profile, [d]); await a.titled(/Visit - /); await a.see('.rail'); if (!await a.has('.lib')) { await a.page.click('.cv'); await a.page.keyboard.press('b'); } await tab('ArtLux');
    for (const b of ['attract', 'film', 'quiz', 'menu']) { await a.see(card(art, b)); await a.page.click(card(art, b), { count: 2 }); await a.see(`.cv [data-n="${b}"]`); await wait(200); }
    await a.lean(); await a.button('Fit'); await wait(400); const pin = (n, p, s) => `.r.${s}[data-node="${n}"][data-pin="${p}"] .s`, [x, y] = await a.center(pin('movie', 'Film', 'o')), [u, v] = await a.center(pin('film', 'Film', 'i')); await a.drag(pin('movie', 'Film', 'o'), u - x, v - y); await shot('l7-visit');
    await a.button('Save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); assert.ok(fs.readdirSync(d, { recursive: true }).map(String).filter(f => f.endsWith('.json')).some(f => /"from": \[\s*"movie",\s*"Film"\s*\],\s*"to": \[\s*"film",\s*"Film"/.test(fs.readFileSync(path.join(d, f), 'utf8'))), 'the film goes to its block');
    await a.button('Outputs'); await a.see('[data-output="table"] .glass'); await a.button('Puck 1'); const g = glass(a.page), page = () => g.inside(() => document.querySelector('.ixp-puckpage')?.dataset.page ?? null), on = (name, ms = 8000) => until(`the page ${name}`, async () => (await page()) === name, ms), press = async n => { await wait(1300); await g.press(`[data-node="${n}"]`); };
    const watch = () => g.inside(() => { window.__hits = []; const name = e => e?.closest?.('[data-node]')?.dataset.node ?? e?.tagName ?? null; for (const t of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(t, e => window.__hits.push(`${t} at ${Math.round(e.clientX)},${Math.round(e.clientY)} on ${name(e.target)}, there lies ${name(document.elementFromPoint(e.clientX, e.clientY))}, ${Math.round(performance.now())} ms`), true); });
    const lost = async node => {
      const seen = await g.inside(n => ({ now: Math.round(performance.now()), hits: window.__hits, pages: [...document.querySelectorAll('.ixp-puckpage')].map(p => `${p.dataset.page ?? '(leaving)'}: ${[...p.querySelectorAll('[data-node]')].map(x => x.dataset.node).join(' ')}`), now2: [...document.querySelectorAll(`.ixp-puckpage [data-node="${n}"] .button`)].map(b => { const r = b.getBoundingClientRect(), x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2), t = document.elementFromPoint(x, y); return `${n} is at ${x},${y}, there lies ${t?.closest('[data-node]')?.dataset.node ?? t?.tagName}`; }) }), node);
      const app = await a.page.evaluate(() => ({ said: [...document.querySelectorAll('.problem')].map(p => p.textContent) }));
      console.error(`the table page: ${JSON.stringify(seen, null, 1)}\nthe app: ${JSON.stringify(app, null, 1)}\nits log, the end of it:\n${a.log().split('\n').slice(-25).join('\n')}`);
    };
    await on('Attract'); await press('start'); await on('Menu'); await press('choice1'); await on('Film'); const t = Date.now(); await wait(2500); await shot('l8-film'); await until('the film is over', async () => !['Film', null].includes(await page()), 15000); const took = (Date.now() - t) / 1000; console.log(`    the film of 8 s took ${took.toFixed(1)} s, then ${await page()}`); assert.ok(took > 6.5 && took < 10.5, `the film: ${took} s`);
    await on('Menu');
    // This press was lost twice on a busy PC and never since: the next time it says where the finger went.
    await watch(); await press('choice2'); await on('Quiz').catch(async e => { await lost('choice2'); throw e; }); for (const right of [2, 1, 3]) { await press('quizNext'); await wait(300); await press(`answers"] [data-part="${right}`); await press('quizNext'); if (right === 1) await shot('l9-quiz'); }
    await wait(1500); await shot('l10-result'); await on('Menu', 20000); /* From here the Logic goes to Attract after 60 s alone: that wait is in the tests of the blocks. */ await a.button('New visit'); await on('Attract'); assert.deepEqual(a.errors, []);
  });
  await left(); assert.deepEqual(a.errors.filter(e => !/404/.test(e)), []);
  console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
