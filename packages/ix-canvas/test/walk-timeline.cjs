// The Timeline editor, as an author uses it: `node test/walk.cjs timeline`. The films and the senders of `demo/reel.ts` do not exist.
const path = require('node:path'), assert = require('node:assert/strict'), { open } = require('./browser.cjs');
const clip = id => `.clip[data-i="${id}"]`, key = id => `.key[data-i="${id}"]`, lane = id => `.lane[data-t="${id}"]`, node = id => `[data-n="${id}"]`, field = name => `.insp [aria-label="${name}"]`, z = 'z';

/** Of the editor itself: nothing lies on something else, nothing is cut. */
const looksHere = () => {
  const bad = [], seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' ? r : null; }, hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
  if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) bad.push('the page scrolls');
  for (const row of document.querySelectorAll('.tl-bar, .lane-h')) { const c = row.getBoundingClientRect(), l = [...row.children].map(e => [e, seen(e)]).filter(x => x[1]); l.forEach(([a, ra], i) => { if (ra.right > c.right + 1 || ra.left < c.left - 1) bad.push(`outside ${row.className}: "${a.getAttribute('aria-label') ?? a.textContent}"`); l.slice(i + 1).forEach(([b, rb]) => { if (hit(ra, rb)) bad.push(`"${a.getAttribute('aria-label') ?? a.textContent}" on "${b.getAttribute('aria-label') ?? b.className}" in ${row.className} ${Math.round(ra.left)}-${Math.round(ra.right)} ${Math.round(rb.left)}-${Math.round(rb.right)}`); }); }); }
  for (const p of document.querySelectorAll('.pop')) { const r = seen(p); if (r && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) bad.push(`the box "${p.getAttribute('aria-label')}" leaves the window`); if (p.scrollWidth > p.clientWidth + 1) bad.push(`the box "${p.getAttribute('aria-label')}" is wider than its place`); }
  return [...new Set(bad)];
};

exports.timeline = async (b, w, h, looks, shots) => {
  let a = await open(b, w, h, '?line'), count = 0;
  const check = async name => { assert.deepEqual([...await a.page.evaluate(looks), ...await a.page.evaluate(looksHere)], [], `${w}x${h}, ${name}`); }, shot = async name => { if (shots) await a.shot(path.join(shots, `${w}-timeline-${name.replace(/[^a-z0-9]+/gi, '-')}.png`)); };
  const step = async (name, f) => { count++; const n = `${String(count).padStart(2, '0')}-${name}`; try { await f(); } catch (e) { await shot(`FAILED-${n}`); e.message = `${w}x${h}, ${name}: ${e.message}`; if (!process.env.IX_ALL) throw e; console.error(e.message); process.exitCode = 1; await a.page.mouse.up().catch(() => {}); for (let i = 0; i < 4; i++) await a.key('Escape'); return; } await shot(n); try { await check(name); assert.deepEqual(a.errors, [], `${name}: console`); } catch (e) { if (!process.env.IX_ALL) throw e; console.error(e.message); process.exitCode = 1; a.errors.length = 0; } };
  const past = () => a.project((p, d) => d.history.past.length), until = async (what, f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return; await a.wait(50); } throw new Error(`it never happens: ${what}`); };
  const tracks = (id = 'reel', block) => a.page.evaluate((id, block) => { const p = window.demo.project, s = (block ? p.blocks[block].graph : p.root).nodes[id].set?.Tracks; return s === undefined ? null : JSON.parse(s); }, id, block);
  const thing = async (id, node, block) => { for (const t of (await tracks(node, block)).tracks) for (const x of [...(t.clips ?? []), ...(t.keys ?? []), ...(t.marks ?? [])]) if (x.id === id) return x; return null; };
  const near = (x, y, by = 120) => assert.ok(Math.abs(x - y) <= by, `${x} is not ${y}`);
  /** Where a time stands, on a track or on the ruler. */
  const at = (t, on = '.tl-ruler', y = 0.5) => a.page.evaluate((t, on, y) => { const r = document.querySelector('.tl-ruler').getBoundingClientRect(), L = Number(document.querySelector('.tl').dataset.length), e = document.querySelector(on); if (!e) throw new Error(`there is no ${on}`); const q = e.getBoundingClientRect(); return [r.left + (t / L) * (document.querySelector('.tl-len').offsetLeft + 6), q.top + q.height * y]; }, t, on, y);
  const back = async (n, was) => { assert.equal(await past(), n + 1, 'one step to undo'); await a.key(z, 'Control'); assert.deepEqual(await tracks(), was, 'as before'); assert.equal(await past(), n); };
  const nodes = () => a.project(p => Object.keys(p.root.nodes).length), clock = () => a.text('.tl .clock'), seconds = async () => { const [m, s] = (await clock()).split(':'); return Number(m) * 60 + Number(s); };
  const focus = () => a.page.evaluate(() => document.querySelector('.tl').focus());
  const start = await tracks();

  await step('a double-click on the node opens it below, and nothing changes', async () => {
    await a.button('Fit'); assert.ok(await a.has(`${node('reel')} svg.mini`), 'the closed node shows its tracks'); await shot('node'); await a.twice(`${node('reel')} > .h .nm`); await a.wait(500);
    assert.ok(await a.has('.dock.bottom .tl')); assert.equal(await a.count('.lane-h'), 5); assert.equal(await past(), 0); assert.match(await a.text(clip('cam')), /LIVE.*STAGE \(Camera 1\)/); assert.match(await a.text(clip('later')), /Choose a content/); assert.ok((await a.page.evaluate(() => window.reel.asked.length)) > 5, 'pictures of the film');
  });
  await step('from Details, and the page of its own', async () => {
    await a.click('.dock header [title="Close"]'); assert.equal(await a.has('.tl'), false); await a.click(`${node('reel')} > .h .nm`); await a.button('Open the timeline'); assert.ok(await a.has('.dock .tl'));
    await a.rail('Timeline'); assert.ok(await a.has('.page .tl, .tl')); assert.equal(await a.has('.dock .tl'), false); await shot('page'); await a.rail('Canvas'); assert.equal(await past(), 0);
  });
  await step('one of several', async () => {
    const list = await a.page.evaluate(() => [...document.querySelector('.tl [aria-label="Which Timeline"]').options].map(o => [o.value, o.text])); assert.equal(list.length, 2); await a.choose('.tl [aria-label="Which Timeline"]', list.find(x => /Stones/.test(x[1]))[0]); await a.wait(200);
    assert.ok(await a.has('.tl[data-line="block:stones tl"]')); assert.match(await a.text('.tl .off-now'), /Not playing now/); await shot('not-playing'); assert.equal(await a.count('.clip'), 2, 'the simple node: two films'); assert.equal(await past(), 0, 'looking writes nothing'); assert.equal(await tracks('tl', 'stones'), null);
    await a.button('Start it'); await until('it plays', async () => !await a.has('.tl .off-now')); const t = await seconds(); await until('its head moves', async () => (await seconds()) > t + 0.2);
    await a.choose('.tl [aria-label="Which Timeline"]', 'root reel'); await a.wait(200);
  });
  await step('the head: drag on the ruler, Space, Home, End', async () => {
    await a.click(await at(9000)); await until('the head is there', async () => Math.abs((await seconds()) - 9) < 0.8); await focus();
    await a.key(' '); await a.wait(200); const t = await seconds(); await a.wait(300); near(await seconds(), t, 0.02);
    await a.drag(await at(9000), await at(4000), async () => { await a.wait(100); near(await seconds(), 4, 0.15); }); near(await seconds(), 4, 0.15);
    await a.key('Home'); await a.wait(100); near(await seconds(), 0, 0.05); await a.key('End'); await a.wait(100); near(await seconds(), 20, 0.1); assert.equal(await past(), 0);
    await a.key(' '); await until('from the end it begins again', async () => { const s = await seconds(); return s > 0.1 && s < 5; }); await a.key(' '); await a.wait(100); await a.click(await at(5000)); await a.wait(150);
  });
  await step('a clip is moved, and snaps to the end of another', async () => {
    const n = await past(), p = await at(13500, clip('hill'), 0.75), q = await at(14500, clip('hill'), 0.75); await a.drag(p, q); near((await thing('hill')).start, 13000); await back(n, start);
    // Its start comes near the end of the live one: 8 s.
    const from = await at(16000, clip('later'), 0.8), to = await at(9080, clip('later'), 0.8); await a.drag(from, to, async () => { assert.ok(await a.page.evaluate(() => getComputedStyle(document.querySelector('.tl-guide')).display !== 'none' && getComputedStyle(document.querySelector('.tl-guide')).visibility !== 'hidden'), 'a guide'); await shot('over-snap'); }); assert.equal((await thing('later')).start, 8000); await back(n, start);
  });
  await step('trims, and fades by the corners', async () => {
    const n = await past(), s = await at(12000, clip('hill'), 0.6); s[0] += 2; await a.drag(s, await at(13000, clip('hill'), 0.6)); const c = await thing('hill'); near(c.start, 13000); near(c.start + c.length, 16000, 2); await back(n, start);
    const e = await at(16000, clip('hill'), 0.6); e[0] -= 2; await a.drag(e, await at(15000, clip('hill'), 0.6)); near((await thing('hill')).length, 3000); await back(n, start);
    await a.click(clip('sea')); await a.drag(`${clip('sea')} [data-h="in"]`, await at(2000, clip('sea'), 0.1)); near((await thing('sea')).fadeIn, 1700, 400); await back(n, start);
  });
  await step('Details of a clip', async () => {
    await a.click(clip('sea')); const n = await past(); assert.ok(await a.has(field('Begins at'))); await a.type(field('Length'), '9'); assert.equal((await thing('sea')).length, 9000); await back(n, start);
    await a.page.evaluate(() => [...document.querySelectorAll('.insp label')].find(x => /Again/.test(x.textContent)).querySelector('input').click()); await a.wait(100); const c = await thing('sea'); assert.equal(c.again, true); assert.equal(c.span, 8000, 'the length of the file'); assert.ok(await a.has(`${clip('sea')} u.again`)); await back(n, start);
  });
  await step('blade and split', async () => {
    await focus(); const n = await past(); await a.key('b'); await a.click(await at(7000, clip('sea'), 0.7)); let l = (await tracks()).tracks[1].clips; assert.equal(l.length, 3); near(l[1].start, 7000); near(l[1].from, 8000); await back(n, start); await a.key('v');
    await a.click(await at(5000)); await a.click(clip('sea')); await focus(); await a.key('c'); l = (await tracks()).tracks[1].clips; assert.equal(l.length, 3); near(l[1].start, 5000, 200); await back(n, start);
  });
  await step('several: Delete, copy, paste, duplicate, and never a node', async () => {
    const n = await past(), many = await nodes(); await a.click(clip('hill')); await a.page.keyboard.down('Control'); await a.click(await at(5200, clip('cam'), 0.8)); await a.page.keyboard.up('Control'); assert.equal(await a.count('.clip.sel'), 2); await shot('several');
    await a.key('Delete'); assert.equal(await thing('hill'), null); assert.equal(await thing('cam'), null); assert.equal(await nodes(), many); await a.key('Delete'); assert.equal(await nodes(), many, 'nothing chosen: nothing goes'); await back(n, start);
    await a.click(clip('hill')); await focus(); await a.clip('copy'); await a.click(await at(17000)); await a.clip('paste'); assert.equal((await tracks()).tracks.flatMap(t => t.clips ?? []).length, 5); assert.equal(await nodes(), many); await back(n, start);
    await a.click(clip('hill')); await focus(); await a.key('d', 'Control'); assert.equal((await tracks()).tracks[1].clips.length, 3); await back(n, start);
    await a.drag([(await at(12100))[0], (await at(0, lane('over'), 0.05))[1]], await at(17500, lane('films'), 0.5)); assert.equal(await a.count('.clip.sel'), 2, 'a frame over two'); assert.equal(await past(), n); await a.key('Escape');
  });
  await step('+ Clip: a film, one undo: the file, its wire, the input, the clip', async () => {
    const n = await past(), many = await nodes(); await a.click(await at(17000)); await a.button('+ Clip'); await a.wait(200); await shot('menu'); await check('the menu'); await a.click('.pop [data-file="assets/waves.mp4"]'); await until('the clip', async () => (await tracks()).inputs.length === 5); await a.wait(150);
    assert.equal(await nodes(), many + 1); const wired = await a.project(p => p.root.wires.some(w => w.to[0] === 'reel' && p.root.nodes[w.from[0]].set?.File === 'assets/waves.mp4')); assert.ok(wired); assert.equal(await a.count('.clip.sel'), 1); const c = (await tracks()).tracks.flatMap(t => t.clips ?? []).find(c => c.in === (JSON.parse(JSON.stringify(c.in)) && c.in) && !['sea', 'hill', 'cam', 'later'].includes(c.id)); near(c.start, 17000, 200); assert.equal(c.length, 3000); await shot('film-added'); await back(n, start); assert.equal(await nodes(), many);
  });
  await step('the same content again uses its input; NDI makes a receiver; Spout says why not', async () => {
    const n = await past(), many = await nodes(); await a.button('+ Clip'); await a.wait(150); await a.click('.pop [data-file="assets/sea.mp4"]'); await until('the clip', async () => await past() === n + 1); assert.equal(await nodes(), many); assert.equal((await tracks()).inputs.length, 4); await back(n, start);
    await a.button('+ Clip'); await a.button('NDI', '.pop'); await a.wait(150); await shot('menu-ndi'); await a.click('.pop [data-sender="STAGE (Camera 2)"]'); await until('the clip', async () => await past() === n + 1); assert.ok(await a.project(p => Object.values(p.root.nodes).some(x => x.use === 'artlux/ndi-receiver@1' && x.set.Source === 'STAGE (Camera 2)'))); await back(n, start);
    await a.button('+ Clip'); await a.button('Spout', '.pop'); await a.wait(150); assert.match(await a.text('.pop'), /not on this PC/); await a.key('Escape'); assert.equal(await a.has('.pop'), false);
  });
  await step('a clip without a content is given one', async () => {
    const n = await past(); await a.click(`${clip('later')} .choose`); await a.wait(200); await a.button('Image', '.pop'); await a.wait(150); await a.click('.pop [data-file="assets/hill.png"]'); await until('it has', async () => await past() === n + 1); assert.equal((await tracks()).tracks[0].clips.length, 2); assert.equal(await a.has(`${clip('later')} .choose`), false); await back(n, start);
  });
  await step('a file dropped from the computer', async () => {
    const n = await past(), p = await at(16800, lane('films')); const drop = names => a.page.evaluate((p, names) => { const d = new DataTransfer(); for (const x of names) d.items.add(new File(['x'], x)); const e = document.elementFromPoint(...p); for (const k of ['dragenter', 'dragover', 'drop']) e.dispatchEvent(new DragEvent(k, { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], dataTransfer: d })); }, p, names);
    await drop(['drop.mp4', 'leaf.png']); await until('two clips', async () => await past() === n + 1); const l = (await tracks()).tracks[1].clips; assert.equal(l.length, 4); near(l[2].start, 16800, 200); assert.equal(l[2].length, 6000); near(l[3].start, l[2].start + 6000, 1); await shot('dropped'); await back(n, start);
    await drop(['words.txt']); await a.wait(300); assert.equal(await past(), n); assert.match(await a.text('.toast'), /no film and no image/); await a.click('.toast');
  });
  await step('keys: add, drag, value, time and ease', async () => {
    const n = await past(); await a.page.keyboard.down('Control'); await a.click(await at(3000, lane('wind'), 0.5)); await a.page.keyboard.up('Control'); assert.equal((await tracks()).tracks[2].keys.length, 5); near((await tracks()).tracks[2].keys[1].t, 3000); await back(n, start);
    await a.drag(key('k3'), await at(12000, lane('wind'), 0.2)); let k = await thing('k3'); near(k.t, 12000); assert.ok(k.v > 60, `${k.v}`); await back(n, start);
    await a.click(key('k2')); await focus(); await a.key('e'); assert.ok(await a.has('.pop.keybox')); await shot('key'); await check('the key'); await a.type('.pop [aria-label="Value"]', '55'); assert.equal((await thing('k2')).v, 55); await a.click('.pop [data-ease="easeOutBounce"], .pop [title*="ounce"]'); assert.match((await thing('k2')).ease, /ounce/); await a.key('Escape'); assert.equal(await past(), n + 2); await a.key(z, 'Control'); await a.key(z, 'Control'); assert.deepEqual(await tracks(), start);
    await a.page.evaluate(() => { document.querySelector('.tl-view').scrollTop = 999; }); await a.wait(80); await a.twice(await at(12000, lane('cues'), 0.5)); assert.equal((await tracks()).tracks[4].marks.length, 3); await a.key('Escape'); await back(n, start); await a.page.evaluate(() => { document.querySelector('.tl-view').scrollTop = 0; });
  });
  await step('tracks: new, renamed, hidden, locked, in another order', async () => {
    const n = await past(); await a.button('+ Track'); await shot('new-track'); await a.click('.pop [data-kind="colour"]'); assert.equal((await tracks()).tracks.length, 6); await a.key('Escape'); await back(n, start);
    await a.twice('.lane-h[data-i="films"] > b'); await a.page.keyboard.type('Front'); await a.page.keyboard.press('Enter'); await a.wait(100); assert.equal((await tracks()).tracks[1].name, 'Front'); await focus(); await back(n, start);
    await a.click('.lane-h[data-i="films"] button', 0); assert.equal((await tracks()).tracks[1].hidden, true); await shot('hidden'); await focus(); await back(n, start);
    await a.click('.lane-h[data-i="films"] button', 1); assert.equal((await tracks()).tracks[1].locked, true); await a.drag(await at(13500, clip('hill'), 0.75), await at(14500, clip('hill'), 0.75)); assert.equal((await thing('hill')).start, 12000, 'a locked one stays'); await focus(); await back(n, start);
    const p = await a.at('.lane-h[data-i="films"]'), q = await a.at('.lane-h[data-i="over"]'); await a.drag([p[0] - 60, p[1]], [q[0] - 60, q[1] - 16], () => shot('over-order')); assert.deepEqual((await tracks()).tracks.map(t => t.id).slice(0, 2), ['films', 'over']); await focus(); await back(n, start);
  });
  await step('a wire of a renamed track stays', async () => {
    const n = await past(); await a.page.evaluate(() => { const v = document.querySelector('.tl-view'); v.scrollTop = 0; }); await a.twice('.lane-h[data-i="wind"] > b'); await a.page.keyboard.type('Breeze'); await a.page.keyboard.press('Enter'); await a.wait(100); assert.ok(await a.project(p => p.root.wires.some(w => w.from[0] === 'reel' && w.from[1] === 'Breeze'))); await focus(); await back(n, start);
  });
  await step('Length by its handle, Loop, zoom at the cursor', async () => {
    const n = await past(); await a.drag('.tl-len', await at(18000)); near(await a.project(p => p.root.nodes.reel.set.Length), 18000, 200); await a.key(z, 'Control'); assert.equal(await past(), n);
    assert.equal(await a.has('.tl-more'), false); await a.drag(await at(16500, clip('later'), 0.8), await at(19000, clip('later'), 0.8)); await a.wait(100); assert.equal(await a.project(p => p.root.nodes.reel.set.Length), 20000, 'a clip never changes Length'); await shot('beyond'); await check('beyond Length'); await a.click('.tl-more'); near(await a.project(p => p.root.nodes.reel.set.Length), 21000, 200); assert.equal(await a.has('.tl-more'), false); assert.equal(await past(), n + 2); await a.key(z, 'Control'); await a.key(z, 'Control'); assert.deepEqual(await tracks(), start);
    await a.click('.tl [aria-label="Loop"]'); assert.equal(await a.project(p => !!p.root.nodes.reel.set.Loop), false); await a.key(z, 'Control'); assert.equal(await past(), n);
    const p = await at(8000), wide = () => a.page.evaluate(() => document.querySelector('.tl-len').offsetLeft), w0 = await wide(); await a.page.mouse.move(p[0], p[1] + 60); for (let i = 0; i < 5; i++) { await a.page.mouse.wheel({ deltaY: -120 }); await a.wait(40); } await a.wait(150); assert.ok(await wide() > w0 * 1.5); near((await at(8000))[0], p[0], 4); await shot('zoomed'); await focus(); await a.key('f'); await a.wait(120); near(await wide(), w0, 40); assert.equal(await past(), n);
  });
  await step('the end follows Ends After: typed it drags, by a wire it does not', async () => {
    const n = await past(), L = () => a.page.evaluate(() => Number(document.querySelector('.tl').dataset.length)), edit = async l => { assert.equal(await a.page.evaluate(l => window.demo.edit(l), l), true); await a.wait(250); }, reel = () => a.project(p => p.root.nodes.reel), note = 'The end comes from Ends After';
    await edit([{ do: 'setInput', graph: 'root', id: 'reel', name: 'Ends After', input: { value: 14 } }]); assert.equal(await L(), 14000); await shot('ends-typed'); await check('Ends After typed');
    await a.drag('.tl-len', await at(11000)); near((await reel()).in['Ends After'].value, 11, 0.2); assert.equal((await reel()).set.Length, 20000, 'Length is left alone'); assert.equal(await past(), n + 2);
    await edit([{ do: 'addNode', graph: 'root', id: 'howlong', node: { use: 'artlux/map-range@1', at: [0, 1200], in: { 'Out Min': { value: 13 }, 'Out Max': { value: 13 } } } }, { do: 'connect', graph: 'root', from: ['howlong', 'Output'], to: ['reel', 'Ends After'] }]);
    await until('the live value', async () => await L() === 13000); assert.equal(await a.text('.tl .tl-note'), note); assert.ok(await a.page.evaluate(() => { const [x, y] = ['.tl-end', '.tl-note'].map(q => document.querySelector(q).getBoundingClientRect()), b = document.querySelector('.tl-bar').getBoundingClientRect(); return x.right <= y.left && x.top > b.top && x.bottom < b.bottom; }), 'the end and its note stand beside each other'); assert.equal(await a.has('.tl-len.dim'), false); await shot('ends-by-wire'); await check('Ends After by a wire');
    const m = await past(), was = await reel(); await a.drag('.tl-len', await at(6000)); assert.equal(await past(), m, 'it does not drag'); assert.deepEqual(await reel(), was); assert.equal(await L(), 13000);
    await edit([0, 1].map(i => ({ do: 'setInput', graph: 'root', id: 'howlong', name: ['Out Min', 'Out Max'][i], input: { value: 0 } }))); await until('not known: Length', async () => await L() === 20000); assert.ok(await a.has('.tl-len.dim')); await shot('ends-not-known'); await check('Ends After not known');
    await focus(); while (await past() > n) await a.key(z, 'Control'); await a.wait(150); assert.equal(await L(), 20000); assert.equal(await a.has('.tl-len.dim'), false); assert.deepEqual(await tracks(), start);
  });
  await step('by keyboard alone', async () => {
    const n = await past(); await a.click('.lane-h[data-i="over"] > b'); await focus(); await a.key('Escape'); await a.key('ArrowRight'); assert.equal(await a.count('.tl .sel'), 1, 'arrows choose'); await a.click(clip('hill')); await focus(); await a.key('ArrowRight', 'Shift'); assert.ok((await thing('hill')).start > 12000); assert.equal(await past(), n + 1); await a.key(z, 'Control'); assert.deepEqual(await tracks(), start);
    await a.key('a', 'Control'); assert.ok(await a.count('.tl .sel') > 8); await a.key('Escape'); assert.equal(await a.count('.tl .sel'), 0);
  });
  await step('beside another part of the canvas', async () => { await a.button('Split'); await a.wait(200); assert.ok(await a.has('.dock .tl')); await a.button('Split'); await a.wait(100); });
  await step('at the side', async () => { const m = await a.at('.panes'); await a.drag('.dock header b', [w - 330, m[1] - 60]); assert.ok(await a.has('.dock.right .tl')); await a.wait(200); await shot('side'); await check('at the side'); await a.drag('.dock header b', [m[0], h - 40]); assert.ok(await a.has('.dock.bottom .tl')); });
  await a.page.close();

  a = await open(b, w, h, '?line'); await a.button('Fit'); await a.wait(200);
  await step('a sender is chosen from the list, or its name is written', async () => {
    const source = () => a.project(p => p.root.nodes.camera.set.Source), box = '.insp select[aria-label="Source"]', options = () => a.page.$$eval(`${box} option`, l => l.map(o => o.textContent)); await a.click(`${node('camera')} > .h .nm`); await until('the list', async () => (await options()).includes('STAGE (Camera 2)'));
    assert.deepEqual(await options(), ['choose…', 'STAGE (Camera 1)', 'STAGE (Camera 2)', 'Write a name…']); await a.choose(box, 'STAGE (Camera 2)'); assert.equal(await source(), 'STAGE (Camera 2)');
    await a.page.select(box, '\n'); await a.wait(80); await a.key('a', 'Control'); await a.page.keyboard.type('LATER (Cam)'); await a.key('Enter'); await a.wait(80); assert.equal(await source(), 'LATER (Cam)'); assert.match(await a.text('.insp .font-note'), /does not send now/); await shot('sender');
  });
  await a.page.close();

  a = await open(b, w, h, '?line=plain');
  await step('the simple node: the first change writes its tracks', async () => {
    await a.button('Fit'); await a.twice(`${node('reel')} > .h .nm`); await a.wait(200); assert.equal(await a.count('.clip'), 1); assert.equal(await tracks(), null); assert.equal(await past(), 0); const x = await a.page.evaluate(() => { const r = document.querySelector('.clip').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.7]; }); await a.click(x); await focus(); await a.key('d', 'Control');
    assert.equal((await tracks()).tracks[0].clips.length, 2); assert.ok(await a.project(p => p.root.wires.some(w => w.to[0] === 'reel')), 'its wire stays'); assert.equal(await past(), 1); await a.key(z, 'Control'); assert.equal(await tracks(), null);
  });
  await step('the first clip of a Timeline makes it as long as itself, the next one does not', async () => {
    await a.click('.clip'); await focus(); await a.key('Delete'); assert.equal(await a.count('.clip'), 0); await a.click(await at(0)); await a.wait(150); const n = await past(), len = () => a.project(p => p.root.nodes.reel.set?.Length); await a.key('Home'); await a.button('+ Clip'); await a.wait(150); await a.click('.pop [data-file="assets/waves.mp4"]'); await until('the clip', async () => await past() === n + 1); const c = (await tracks()).tracks.flatMap(t => t.clips ?? [])[0], first = Math.round(c.start + c.length); assert.equal(await len(), first, 'it ends with its first clip, which begins at the head'); await a.button('+ Clip'); await a.wait(150); await a.click('.pop [data-file="assets/sea.mp4"]'); await until('the next', async () => await past() === n + 2); assert.equal(await len(), first); await a.wait(100); assert.ok(await a.has('.tl-more')); await shot('first-clips'); while (await past()) await a.key(z, 'Control');
  });
  await step('inside a block: the file stands outside, beside each use', async () => {
    await a.choose('.tl [aria-label="Which Timeline"]', 'block:stones tl'); await a.wait(200); const many = await nodes(); await a.button('+ Clip'); await a.wait(150); await a.click('.pop [data-file="assets/waves.mp4"]'); await until('the clip', async () => await past() === 1); await a.wait(100);
    const r = await a.project(p => ({ outside: Object.entries(p.root.nodes).filter(([, x]) => x.set?.File === 'assets/waves.mp4').map(([id]) => id), wires: p.root.wires.filter(w => p.root.nodes[w.from[0]]?.set?.File === 'assets/waves.mp4').map(w => w.to[0]).sort(), inside: Object.values(p.blocks.stones.graph.nodes).filter(x => x.set?.File === 'assets/waves.mp4').length }));
    assert.deepEqual(r.wires, ['day', 'eve']); assert.equal(r.inside, 0); assert.match(await a.text('.toast') ?? '', /2|both|each/i); await shot('in-block'); await a.key(z, 'Control'); assert.equal(await nodes(), many); assert.equal(await past(), 0); assert.equal(await tracks('tl', 'stones'), null);
  });
  await a.page.close();

  a = await open(b, w, h, '?line&look');
  await step('only to look at', async () => { await a.button('Fit'); await a.twice(`${node('reel')} > .h .nm`); await a.wait(300); assert.ok(await a.has('.tl')); assert.equal(await a.has('.tl-corner button'), false); await a.drag(await at(13500, clip('hill'), 0.75), await at(14500, clip('hill'), 0.75)); await a.click(clip('hill')); await focus(); await a.key('Delete'); assert.deepEqual(await tracks(), start); assert.equal(await past(), 0); });
  await a.page.close();
  return count;
};

/** 32 tracks with 200 things each: 6400. Images a second while it rests, plays, is zoomed, is moved. */
exports.crowded = async b => {
  const a = await open(b, 1440, 900, '?line=many'); await a.button('Fit');
  const measure = async (name, f) => {
    await a.page.evaluate(() => { const t = []; let on = true; window.__t = () => { on = false; return t; }; const s = l => { if (!on) return; t.push(l); requestAnimationFrame(s); }; requestAnimationFrame(s); });
    await f(); const d = await a.page.evaluate(() => { const t = window.__t(), d = t.slice(1).map((x, i) => x - t[i]).sort((p, q) => p - q); return { mean: d.reduce((x, y) => x + y, 0) / d.length, p99: d[Math.floor(d.length * 0.99)], worst: d.at(-1) }; });
    console.log(`  ${name}: mean ${d.mean.toFixed(1)} ms, p99 ${d.p99.toFixed(1)}, worst ${d.worst.toFixed(1)}`); return d;
  };
  const box = () => a.page.evaluate(() => { const r = document.querySelector('.tl-view').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const closed = await measure('6400 things, the editor closed', () => a.wait(1500));
  await a.twice(node('reel') + ' > .h .nm'); await a.wait(600); await a.rail('Timeline'); await a.wait(600);
  const plays = await measure('as a page, all of it in sight, playing', () => a.wait(2000)), [x, y, wide, high] = await box(), mid = [x + wide * 0.55, y + high * 0.5];
  const zooms = await measure('zoomed in and out', async () => { await a.page.mouse.move(...mid); for (let i = 0; i < 60; i++) { await a.page.mouse.wheel({ deltaY: i % 40 < 20 ? -120 : 120 }); await a.wait(16); } });
  await a.page.evaluate(() => document.querySelector('.tl').focus()); await a.key('f'); await a.wait(300); await a.page.mouse.move(...mid);
  for (let i = 0; i < 5; i++) { await a.page.mouse.wheel({ deltaY: -240 }); await a.wait(30); } await a.wait(400);
  const close = await measure('near, playing', () => a.wait(1500));
  const id = await a.page.evaluate(() => { const e = [...document.querySelectorAll('.clip:not(.thin)')].find(e => { const r = e.getBoundingClientRect(); return r.left > 300 && r.right < 1100; }); return e?.dataset.i ?? null; }); assert.ok(id, 'a clip to move'); const p = await a.at(clip(id));
  const drags = await measure('a clip under the hand', async () => { await a.page.mouse.move(p[0], p[1] + 8); await a.page.mouse.down(); for (let i = 0; i < 90; i++) { await a.page.mouse.move(p[0] + 60 * Math.sin(i / 8), p[1] + 8); await a.wait(14); } });
  await measure('let go, and written', async () => { await a.page.mouse.up(); await a.wait(500); }); await a.page.evaluate(() => document.querySelector('.tl').focus()); await a.key('a', 'Control'); await a.wait(200);
  await measure('all of them chosen, moved by a key, and undone', async () => { await a.key('ArrowRight', 'Shift'); await a.wait(200); await a.key(z, 'Control'); await a.wait(400); });
  if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'timeline-crowded.png'));
  assert.deepEqual(a.errors, []); for (const [n, d] of Object.entries({ closed, plays, close })) assert.ok(d.mean < 17.5, `${n}: less than 60 images a second`); assert.ok(drags.mean < 25, 'the hand waits'); assert.ok(zooms.mean < 34, 'the zoom waits'); await a.page.close();
};
