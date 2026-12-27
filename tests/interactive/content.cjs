// The Content page in the real app, hidden: names, other versions, undo and saving. node tests/interactive/content.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-content-'))), at = (...p) => path.join(tmp, ...p), profile = at('profile'), dir = at('Pièce'), file = f => path.join(dir, ...f.split('/')), is = f => fs.existsSync(file(f));
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** One colour, 64 × 36. */
function png([r, g, b]) {
  const part = (kind, d) => { const x = Buffer.concat([Buffer.from(kind, 'latin1'), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13);
  head.writeUInt32BE(64, 0); head.writeUInt32BE(36, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: 36 }, () => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 64 }, () => [r, g, b]).flat())]))))), part('IEND', Buffer.alloc(0))]);
}
const RED = [220, 30, 30], GREEN = [30, 200, 30];
const pixel = (output = 'wall') => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(c.width, c.height).getContext('2d'); g.drawImage(c, 0, 0); return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3); }, output);
const shows = (what, rgb) => until(what, async () => { const c = await pixel(); return c && rgb.every((v, i) => Math.abs(v - c[i]) < 12); });
/** Everything that is saved, as one text. */
const docs = () => fs.readdirSync(dir, { recursive: true }).map(String).filter(f => f.endsWith('.json') && !/^(assets|\.artlux)/.test(f)), saved = () => docs().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const card = f => `.ixf .f-list [data-key="file:${f}"]`, said = () => a.text('.ixf .f-say');
const rename = async (f, to) => { await a.see(card(f)); await a.page.click(card(f)); await a.page.keyboard.press('F2'); await a.see('.f-naming input'); await a.page.keyboard.down('Control'); await a.page.keyboard.press('a'); await a.page.keyboard.up('Control'); await a.page.keyboard.type(to); await a.page.keyboard.press('Enter'); };
const word = () => a.text('.saved'), node = () => a.text('[data-n="sun"]'), place = () => a.page.evaluate(() => document.querySelector('[data-n="sun"]').getAttribute('style'));

/** The button of a page that is open already goes back to the canvas. */
const page = async name => { if ((await a.has('.ixf')) !== (name === 'Content')) await a.button(name); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  fs.mkdirSync(file('assets/pictures'), { recursive: true }); fs.mkdirSync(file('assets/media/films'), { recursive: true }); fs.mkdirSync(at('from'));
  fs.writeFileSync(file('assets/pictures/sun.png'), png(RED)); fs.writeFileSync(at('from/green.png'), png(GREEN)); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/hills.jpg'), at('from/hills.jpg')); fs.copyFileSync(path.join(__dirname, 'data/grey.mp4'), file('assets/media/films/grey.mp4')); fs.copyFileSync(path.join(root, 'packages/ix-help/assets/mill.glb'), file('assets/mill.glb'));
  const files = saveProject({ format: 1, name: 'Pièce', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'Side', width: 1920, height: 1080 } } },
    root: { nodes: { mill: { use: 'artlux/model-file@1', at: [0, 400], set: { File: 'assets/mill.glb' } }, sun: { use: 'artlux/image-file@1', at: [0, 0], set: { File: 'assets/pictures/sun.png' } }, wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } }, line: { use: 'artlux/timeline@1', at: [0, 200], set: { Length: 4000, Loop: true }, in: { 'Film 1': { value: 'assets/media/films/grey.mp4' } } }, side: { use: 'artlux/screen@1', at: [400, 200], set: { Output: 'side' } } }, wires: [{ from: ['line', 'Picture'], to: ['side', 'Picture'] }, { from: ['sun', 'Picture'], to: ['wall', 'Picture'] }] } });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
  const open = async () => { a = await launch(profile, [dir]); await a.titled(/Pièce - /); await a.see('.rail'); };
  // The wall stands in the dock, so the page of the files and the wall are both in sight.
  await open(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await shows('the red one', RED);

  await step('the page shows what is in the folder, with pictures', async () => {
    await page('Content'); await a.see(card('assets/pictures/sun.png')); await a.see(card('assets/media/films/grey.mp4'));
    await until('their pictures', () => a.page.evaluate(l => l.every(s => { const i = document.querySelector(`${s} img`); return i?.complete && i.naturalHeight > 30; }), [card('assets/pictures/sun.png'), card('assets/media/films/grey.mp4')]));
    await until('they are kept', async () => is('.artlux-cache/pictures') && fs.readdirSync(file('.artlux-cache/pictures')).length === 2); await shot('c1-page');
  });
  await step('a 3D model is there, with what stands inside; its node follows a new name; another one comes by Import', async () => {
    await a.see(card('assets/mill.glb')); assert.equal(await a.has('[data-key^="gone:"]'), false); assert.equal(await a.has(`${card('assets/mill.glb')} img`), false); await a.page.click(card('assets/mill.glb')); await until('its facts', async () => /GLB, 176 triangles.*0:04/.test(await a.text('.f-facts'))); assert.match(await a.text('.f-uses'), /mill/); await shot('c1-model');
    await rename('assets/mill.glb', 'wind'); await until('its card', () => a.has(card('assets/wind.glb'))); assert.ok(is('assets/wind.glb') && !is('assets/mill.glb')); await until('written', () => saved().includes('assets/wind.glb') && !saved().includes('mill.glb'));
    const glb = fs.readFileSync(file('assets/wind.glb')), at2 = at('from/two.glb'); glb[glb.length - 1] ^= 1; fs.writeFileSync(at2, glb); await a.folder(at2); await a.page.click('.f-import'); await until('the second', () => a.has(card('assets/two.glb')));
    fs.writeFileSync(at('from/parts.gltf'), '{"asset":{"version":"2.0"},"buffers":[{"uri":"parts.bin"}]}'); await a.folder(at('from/parts.gltf')); await a.page.click('.f-import'); await until('it is said', async () => /needs other files beside it/.test((await said()) ?? '')); assert.ok(!is('assets/parts.gltf'));
  });
  await step('a new name while something is unsaved: the disk gets the name and nothing else, and no undo leads back', async () => {
    await page('Canvas'); const was = await place(); await a.drag('[data-n="sun"] > .h', 0, 90); await until('not saved', async () => (await word()) === 'Not saved'); const before = saved(), moved = await place(); assert.notEqual(moved, was);
    await page('Content'); await rename('assets/pictures/sun.png', 'sea'); await until('its card', () => a.has(card('assets/pictures/sea.png')));
    assert.ok(is('assets/pictures/sea.png') && !is('assets/pictures/sun.png')); assert.equal(saved(), before.replaceAll('pictures/sun.png', 'pictures/sea.png')); await shows('still red', RED); assert.equal(await word(), 'Not saved');
    await page('Canvas'); await a.menu('undo'); await until('the node is back', async () => (await place()) === was); await until('Saved', async () => (await word()) === 'Saved'); assert.match(await node(), /sea/); await wait(300); await shows('red', RED);
    await a.menu('redo'); await until('and there again', async () => (await place()) === moved); assert.match(await node(), /sea/); await shows('red after redo', RED);
  });
  await step('closed without saving: the project names what is there, and what was not saved comes back with the new name', async () => {
    await page('Content'); await a.close(); await a.button('Do not save'); await a.end(); assert.deepEqual(a.errors, []); assert.ok(saved().includes('pictures/sea.png') && !saved().includes('sun.png'));
    await open(); await shows('red', RED); await page('Content'); await rename('assets/pictures/sea.png', 'lake'); await until('its card', () => a.has(card('assets/pictures/lake.png')));
    await a.menu('back'); await until('not saved', async () => (await word()) === 'Not saved'); await shows('red, of what came back', RED); await page('Canvas'); assert.match(await node(), /lake/);
    await a.button('Save'); await until('Saved', async () => (await word()) === 'Saved'); assert.ok(saved().includes('pictures/lake.png'));
  });
  await step('the project on the disk cannot be changed: the file has its old name again, and it is said', async () => {
    const f = path.join(dir, docs().find(f => fs.readFileSync(path.join(dir, f), 'utf8').includes('lake.png'))), text = fs.readFileSync(f, 'utf8');
    fs.writeFileSync(f, `${text}\n`); await page('Content'); await rename('assets/pictures/lake.png', 'pond'); await until('it is said', async () => /another program has changed/.test((await said()) ?? '')); await shot('c2-refused');
    assert.ok(is('assets/pictures/lake.png') && !is('assets/pictures/pond.png')); await shows('red', RED); assert.equal(await word(), 'Saved'); fs.writeFileSync(f, text);
    if (await a.has('.f-naming input')) await a.page.keyboard.press('Escape');
  });
  await step('another version: the same name at once on the screen; another ending: another name everywhere', async () => {
    await a.folder(at('from/green.png')); await a.page.click(card('assets/pictures/lake.png')); await a.button('Replace…'); await shows('green', GREEN); assert.deepEqual(fs.readFileSync(file('assets/pictures/lake.png')), png(GREEN)); assert.equal(await word(), 'Saved');
    await a.folder(at('from/hills.jpg')); await a.page.click(card('assets/pictures/lake.png')); await a.button('Replace…'); await until('its card', () => a.has(card('assets/pictures/lake.jpg'))); assert.ok(!is('assets/pictures/lake.png')); await until('written', () => saved().includes('pictures/lake.jpg') && !saved().includes('lake.png'));
    await until('the hills', async () => { const c = await pixel(); return c && c[2] > c[0]; }); assert.equal(await word(), 'Saved');
  });
  await step('a folder gets a new name while its film plays: the film goes on', async () => {
    const plays = what => until(what, async () => { const c = await pixel('side'); await wait(200); const d = await pixel('side'); return c && d && c[0] > 0 && d[0] > c[0]; });
    await a.page.select('.f-where', 'assets/media'); await plays('it plays'); const f = '.ixf .f-list [data-key="folder:assets/media/films"]'; await a.see(f); await a.page.click(f); await a.page.keyboard.press('F2'); await a.see('.f-naming input');
    await a.page.keyboard.down('Control'); await a.page.keyboard.press('a'); await a.page.keyboard.up('Control'); await a.page.keyboard.type('Été'); await a.page.keyboard.press('Enter');
    await until('the folder', () => is('assets/media/Été/grey.mp4') && !is('assets/media/films')); await plays('it goes on'); assert.ok(saved().includes('assets/media/Été/grey.mp4') && !saved().includes('assets/media/films')); assert.equal(await word(), 'Saved'); await shot('c4-folder'); await a.page.select('.f-where', 'assets');
  });
  await step('a file put into the folder by hand is there at once; one that goes to the bin is said on the screen', async () => {
    fs.writeFileSync(file('assets/new.png'), png(GREEN)); await until('its card', () => a.has(card('assets/new.png')));
    await a.page.click(card('assets/pictures/lake.jpg')); await a.button('Delete'); await a.button(`To the ${{ win32: 'recycle bin', darwin: 'Trash' }[process.platform] ?? 'trash'}`); await until('gone', () => !is('assets/pictures/lake.jpg'));
    await until('said on the wall', async () => /lake\.jpg/.test(await a.page.evaluate(() => { const e = document.querySelector('[data-output="wall"] .preview-says'); return e && !e.hidden ? e.textContent : ''; }))); await a.see('[data-key="gone:assets/pictures/lake.jpg"]'); await shot('c3-gone');
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors.filter(e => !/404/.test(e)), []);
  await step('how long the films are, without the Content page: MP4 and HAP, a film that comes later, another version, another name', async () => {
    const d = at('Lengths'), files = (n, f) => ({ [n]: { use: 'artlux/film-info@1', at: [0, 150 * 'abc'.indexOf(n)], in: { Film: { value: `assets/${f}` } } } }), film = (f, to) => fs.copyFileSync(path.join(root, f), path.join(d, 'assets', to)); fs.mkdirSync(path.join(d, 'assets/Sea'), { recursive: true });
    for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Lengths', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, root: { nodes: { ...files('a', 'Sea/Waves.mp4'), ...files('b', 'hap.mov'), ...files('c', 'later.mp4') }, wires: [] } }))) fs.writeFileSync(path.join(d, f), text);
    film('packages/ix-help/assets/waves.mp4', 'Sea/Waves.mp4'); film('engine/testdata/hap-64x64-24f.mov', 'hap.mov'); a = await launch(at('profile2'), [d]); await a.titled(/Lengths - /);
    const read = n => a.page.evaluate(n => { const m = /^\s*([\d.]+)\s*$/m.exec(document.querySelector(`[data-n="${n}"]`)?.innerText ?? ''); return m ? +m[1] : null; }, n), is = async (n, what, f) => { let v; await until(`the length of ${n}, ${what}`, async () => { v = await read(n); return v !== null && f(v); }); return v; };
    const sea = await is('a', 'known', v => v > 0), hap = await is('b', 'known', v => v > 0); assert.equal(await read('c'), 0); console.log(`    ${sea} s, HAP ${hap} s`); await shot('c9-lengths');
    film('packages/ix-help/assets/count.mp4', 'later.mp4'); const count = await is('c', 'that came later', v => v > 0); film('tests/interactive/data/grey.mp4', 'later.mp4'); await is('c', 'of another version', v => v > 0 && v !== count);
    fs.rmSync(path.join(d, 'assets/later.mp4')); await is('c', 'that is gone', v => v === 0); assert.equal(await read('a'), sea); assert.equal(await a.has('.ixf'), false, 'nobody opened the Content page');
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []); a = null;
  await step('fonts: a file of the project is drawn; one of this PC comes in with one click, is drawn the same, and Save As takes it along', async () => {
    const d = at('Letters'), copy = at('Letters 2'), mono = at('from/plex-mono.woff2'), text = (y, set) => ({ use: 'artlux/text-2d@1', at: [0, y], set, in: { Text: { value: 'mW gQ' }, Size: { value: 300 } } }), draw = y => ({ use: 'artlux/renderer-2d@1', at: [240, y] }), wall = (y, o) => ({ use: 'artlux/screen@1', at: [500, y], set: { Output: o } });
    fs.copyFileSync(path.join(root, 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'), mono); fs.mkdirSync(path.join(d, 'assets'), { recursive: true }); const nodes = { a: text(0, {}), b: text(300, { Font: 'Georgia', Bold: true }), ra: draw(0), rb: draw(300), sa: wall(0, 'wall'), sb: wall(300, 'side') }, wires = ['a', 'b'].flatMap(k => [{ from: [k, 'Layer'], to: [`r${k}`, 'Layers'] }, { from: [`r${k}`, 'Picture'], to: [`s${k}`, 'Picture'] }]);
    for (const [f, t] of Object.entries(saveProject({ format: 1, name: 'Letters', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'Side', width: 1920, height: 1080 } } }, root: { nodes, wires } }))) fs.writeFileSync(path.join(d, f), t);
    a = await launch(at('profile3'), [d]); await a.titled(/Letters - /); await a.see('.rail'); await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview');
    /** The picture of the words, as light and dark. */
    const ink = o => a.page.evaluate(o => { const c = document.querySelector(`[data-output="${o}"] canvas.preview`); if (!c?.width) return ''; const g = new OffscreenCanvas(96, 54).getContext('2d'); g.drawImage(c, 0, 0, 96, 54); const p = g.getImageData(0, 0, 96, 54).data; let s = ''; for (let i = 0; i < p.length; i += 4) s += p[i] > 90 ? '#' : '.'; return s; }, o), off = (x, y) => [...x].filter((c, i) => c !== y[i]).length, on = s => [...s].filter(c => c === '#').length;
    const still = async (o, what) => { let was = '', n = 0; return until(what, async () => { const s = await ink(o); n = s === was && on(s) > 20 ? n + 1 : 0; was = s; await wait(120); return n > 4 && s; }, 15000); };
    const usual = await still('wall', 'the usual letters'), georgia = await still('side', 'the letters of this PC'); if (process.platform === 'win32') assert.ok(off(usual, georgia) > 60, 'they are not our own');
    await page('Content'); await a.see('.ixf'); await a.folder(mono); await a.page.click('.f-import'); await until('the font', () => a.has(card('assets/fonts/plex-mono.woff2'))); await a.page.click(card('assets/fonts/plex-mono.woff2')); await until('its facts', async () => /WOFF2/.test(await a.text('.f-facts'))); await until('its sample', () => a.has(`${card('assets/fonts/plex-mono.woff2')} img`));
    // This one looks whole, and the browser refuses it.
    await a.folder(path.join(root, 'node_modules/three/examples/fonts/ttf/kenpixel.ttf')); await a.page.click('.f-import'); await until('it is said', async () => /This is no font/.test((await said()) ?? '')); assert.deepEqual(fs.readdirSync(path.join(d, 'assets/fonts')), ['plex-mono.woff2']); await shot('f1-page'); await a.page.click('.ixf .f-say .f-ic');
    const fits = process.platform === 'win32';
    if (fits) {
      assert.match(await a.text('.f-pc'), /Only on this PC: Georgia/); await page('Canvas'); await a.button('Fit'); await a.page.click('[data-n="b"] > .h'); await a.see('.font-note button'); await shot('f2-note'); await a.page.click('.font-note button');
      await until('the file', () => fs.existsSync(path.join(d, 'assets/fonts/Georgia Bold.ttf'))); await until('no word of this PC', async () => !(await a.has('.font-note'))); await wait(500);
      const now = await still('side', 'the letters of the file'); assert.ok(off(now, georgia) < 25, `the same letters: ${off(now, georgia)} of ${now.length} differ`); console.log(`    Georgia by name and as a file: ${off(now, georgia)} of ${now.length} points differ`);
      assert.deepEqual(fs.readdirSync(path.join(d, 'assets/fonts')).sort(), ['Georgia Bold.ttf', 'plex-mono.woff2']);
    } else await page('Canvas');
    // The other text takes the file that was imported.
    await a.button('Fit'); await a.page.click('[data-n="a"] > .h'); await a.see('.of-font .file'); await a.page.click('.of-font .file'); await a.see('.files [data-file="assets/fonts/plex-mono.woff2"]'); await shot('f3-list'); await a.page.click('.files [data-file="assets/fonts/plex-mono.woff2"]'); await until('other letters', async () => off(await still('wall', 'letters'), usual) > 60, 15000); await shot('f4-drawn');
    await a.folder(copy); await a.menu('saveAs'); await until('the copy', () => fs.existsSync(path.join(copy, 'assets/fonts/plex-mono.woff2')) && fs.readdirSync(copy).some(f => f.endsWith('.json'))); await until('saved', async () => (await word()) === 'Saved');
    const all = fs.readdirSync(copy, { recursive: true }).map(String).filter(f => f.endsWith('.json')).map(f => fs.readFileSync(path.join(copy, f), 'utf8')).join(''); assert.ok(all.includes('assets/fonts/plex-mono.woff2')); if (fits) { assert.ok(all.includes('assets/fonts/Georgia Bold.ttf') && !/"Georgia"/.test(all)); assert.ok(fs.existsSync(path.join(copy, 'assets/fonts/Georgia Bold.ttf'))); }
    assert.deepEqual(a.errors, []);
  });
  await a.kill(); a = null;
  await step('Make it fit: a picture and a model get a light one beside them, the wall shows the same, and the way back', async () => {
    const d = at('Light'), { glb } = await import(pathToFileURL(path.join(root, 'packages/ix-files/test/heavy.ts'))), { weighFile } = await import(pathToFileURL(path.join(root, 'packages/ix-files/src/index.ts')));
    const real = (n, rgb) => { const part = (kind, d) => { const x = Buffer.concat([Buffer.from(kind, 'latin1'), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(x)); return Buffer.concat([l, x, c]); }, head = Buffer.alloc(13), row = Buffer.alloc(1 + 4 * n); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 6; for (let x = 0; x < n; x++) row.set(x < n / 8 ? [0, 0, 0, 0] : [...rgb, 255], 1 + 4 * x); return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array(n).fill(row)))), part('IEND', Buffer.alloc(0))]); };
    const put = (f, b) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), b); }, big = real(4096, GREEN), wood = real(2048, RED); put('assets/pictures/hill.png', big); put('assets/kite.glb', glb(12, [wood, wood, real(2048, GREEN)]));
    for (const [f, t] of Object.entries(saveProject({ format: 1, name: 'Light', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes: { hill: { use: 'artlux/image-file@1', at: [0, 0], set: { File: 'assets/pictures/hill.png' } }, wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } }, kite: { use: 'artlux/model-file@1', at: [0, 400], set: { File: 'assets/kite.glb' } } }, wires: [{ from: ['hill', 'Picture'], to: ['wall', 'Picture'] }] } }))) put(f, t);
    a = await launch(at('profile4'), [d]); await a.titled(/Light - /); await a.see('.rail'); await a.button('Outputs'); await a.page.click('.to-dock'); await a.see('[data-output="wall"] canvas.preview'); await shows('the picture', GREEN);
    const act = name => a.page.evaluate(n => { const b = [...document.querySelectorAll('.f-acts button, .f-ask button')].filter(b => b.textContent === n).at(-1); b?.click(); return !!b; }, name), light = async (file, size) => { await page('Content'); await a.see(card(file)); await a.page.click(card(file)); await until('the button', () => act('Make it fit…')); await a.see('.f-size select'); await a.page.select('.f-size select', String(size)); };
    await light('assets/pictures/hill.png', 512); assert.match(await a.text('.f-cost'), /^89 MB → 1\.4 MB/); await shot('g1-ask'); assert.ok(await act('Make it fit')); const small = path.join(d, 'assets/pictures/hill (512).png'); await until('the light one', () => fs.existsSync(small), 30000); await until('it takes the place', async () => /takes its place/.test((await said()) ?? '')); await shot('g2-done');
    assert.deepEqual((await weighFile(small)).pictures.map(x => [x.width, x.height]), [[512, 512]]); assert.ok(fs.readFileSync(path.join(d, 'assets/pictures/hill.png')).equals(big), 'the original is as it was'); await shows('the light one', GREEN);
    await a.menu('save'); const text = () => fs.readdirSync(d, { recursive: true }).map(String).filter(f => f.endsWith('.json') && !/^(assets|\.artlux)/.test(f)).map(f => fs.readFileSync(path.join(d, f), 'utf8')).join(''); await until('saved with the light one', () => text().includes('hill (512).png'));
    assert.ok(await act('Use the original')); await until('the original again', async () => /^hill\.png takes its place/.test((await said()) ?? '')); await a.menu('save'); await until('saved with the original', () => !text().includes('hill (512).png'));
    await light('assets/kite.glb', 256); await act('Make it fit'); const kite = path.join(d, 'assets/kite (256).glb'); await until('the light model', () => fs.existsSync(kite), 30000); const w = await weighFile(kite), was = await weighFile(path.join(d, 'assets/kite.glb')); assert.ok(w.pictures.length && w.pictures.every(x => x.width === 256)); assert.deepEqual([w.triangles, w.pictures.length], [was.triangles, was.pictures.length]);
    assert.deepEqual(a.errors, []);
  });
  await a.kill(); a = null;
  console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
