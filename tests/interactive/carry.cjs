// A project is one folder: carried to another place, and opened by somebody whose PC knows nothing of it, all of it is there. In the real app, hidden.
// node tests/interactive/carry.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-carry-'))), at = (...p) => path.join(tmp, ...p), first = at('Here', 'Pièce'), log = at('engine.log'), HELP = path.join(root, 'packages/ix-help/assets');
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
/** Shows the picture only when its font has come too. */
const CODE = `export default async function make({ THREE, assets }) {
  const font = new FontFace('Mine', await assets.bytes('fonts/mine.woff2')); await font.load();
  const map = await assets.texture('pictures/green.png');
  return { layer() {
    const group = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, toneMapped: false })), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10); camera.position.z = 2;
    return { group, camera, update() {} };
  } };
}
`;
const KITE_PINS = JSON.stringify({ inputs: [{ name: 'Size', kind: 'number', value: 1, min: 0, max: 3 }, { name: 'Glow', kind: 'number', value: 0, min: 0, max: 1 }], events: ['Tapped'] }), /** A slice of a shape of its own, bent: it goes along as it is. */ SHAPED = [{ name: 'Slice 1', input: 'Picture', part: [0.1, 0.1, 0.8, 0.8], cornerPin: { tl: [0.05, 0.1], tr: [0.95, 0.05], br: [0.9, 0.95], bl: [0.1, 0.9] }, projMask: { polys: [[[0, 0.3], [0.5, 0], [1, 0.4], [0.8, 1], [0.1, 0.9]]], keep: true } }], SCREENS = ['wall', 'side', 'mill', 'code', 'block', 'text'];
const win = o => `[data-output="${o}"]`, word = () => a.text('.saved'), json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const pixel = o => a.page.evaluate(s => { const c = document.querySelector(`${s} canvas.preview`); if (!c?.width) return null; const g = new OffscreenCanvas(64, 36).getContext('2d'); g.drawImage(c, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; return { lit, middle: [...g.getImageData(32, 18, 1, 1).data].slice(0, 3) }; }, win(o));
const said = o => a.page.evaluate(s => { const e = document.querySelector(`${s} .preview-says`); return e && !e.hidden ? e.textContent : ''; }, win(o));
const near = (c, want) => want.every((v, i) => Math.abs(v - c[i]) < 14);
/** What one sees of the table, in points: orange as the kite, green as the picture of the puck. */
const table = async () => {
  const box = await a.page.evaluate(s => { const r = document.querySelector(`${s} .glass`).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 }; }, win('table')), c = await a.page.createCDPSession(), { data } = await c.send('Page.captureScreenshot', { format: 'png', clip: box }); await c.detach();
  return a.page.evaluate(async d => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const g = new OffscreenCanvas(i.width, i.height).getContext('2d'); g.drawImage(i, 0, 0); const p = g.getImageData(0, 0, i.width, i.height).data; let orange = 0, green = 0; for (let k = 0; k < p.length; k += 4) if (p[k] > 120 && p[k + 1] > 40 && p[k] > p[k + 2] * 1.8 && p[k + 1] < p[k]) orange++; else if (p[k + 1] > 150 && p[k] < 90 && p[k + 2] < 90) green++; return { orange, green }; }, data);
};
const mapped = async () => { if (!await a.has('.ixm')) { if (!await a.has(win('wall'))) await a.button('Outputs'); await a.page.click(`${win('wall')} [aria-label="Slices and mapping"]`); } await a.see('.ixm'); return (await a.text('.ixm .m-file')) ?? ''; };
const choose = async () => { await a.see('.ixm'); await a.page.evaluate(() => document.querySelector('.ixm .m-now .m-bt[title="Calibration file…"]').click()); };
/** Saves how the screens lie now, on the page Mapping. */
const keep = async name => { if (await a.text('.kept button') !== 'Save mapping…') { await a.page.click('.kept button'); await a.see('.saved-maps'); } await a.button('Save mapping…'); await a.see('.saved-maps input'); await a.page.keyboard.type(name); await a.page.keyboard.press('Enter'); await until(`"${name}" kept`, async () => !await a.has('.saved-maps') && await a.text('.kept button') === name); };
/** Both are there, and going back to the one that has the calibration file says that nothing else would change. */
const kept = async dir => {
  assert.deepEqual(json(path.join(dir, 'room.json')).outputs.side.pieces, SHAPED); assert.deepEqual(saved.museum.screens.side.pieces, SHAPED);
  for (const m of ['museum', 'studio']) assert.deepEqual(json(path.join(dir, `mappings/${m}.json`)), saved[m]); await mapped(); await a.page.click('.kept button'); await a.see('.saved-maps'); const t = await a.text('.saved-maps'); assert.match(t, /Museum/); assert.match(t, /StudioIn use/);
  await a.page.click('.saved-maps [data-mapping="museum"]'); await a.button('Use…'); await a.see('.saved-maps table'); await a.button('Use'); await until('Museum in use', async () => await a.text('.kept button') === 'Museum'); assert.match(await mapped(), /North\.mpcdi/); await a.menu('undo'); await until('Studio again', async () => await a.text('.kept button') === 'Studio'); assert.equal(await word(), 'Saved');
};
const start = async (profile, dir) => { a = await launch(at(profile), [dir]); await a.titled(new RegExp(`^${path.basename(dir)} - `)); await a.see('.rail'); if (!await a.has(win('wall'))) await a.button('Outputs'); await a.see(win('wall')); };
let written = null, saved = null;
const letters = () => a.page.evaluate(s => { const c = document.querySelector(`${s} canvas.preview`), g = new OffscreenCanvas(48, 27).getContext('2d'); g.drawImage(c, 0, 0, 48, 27); const d = g.getImageData(0, 0, 48, 27).data; let t = ''; for (let i = 0; i < d.length; i += 4) t += d[i] > 110 ? '#' : '.'; return t; }, win('text'));
/** Everything shows, and nobody says that something is missing. */
async function whole() {
  await until('the image on the wall', async () => { const p = await pixel('wall'); return p && near(p.middle, RED); }, 20000);
  await until('the picture that the code reads, with its font', async () => { const p = await pixel('code'); return p && near(p.middle, GREEN); }, 20000);
  for (const [o, least] of [['side', 400], ['mill', 60], ['block', 400], ['text', 150]]) await until(`something on ${o}`, async () => { const p = await pixel(o); return p && p.lit > least; }, 20000).catch(async e => { throw new Error(`${e.message} (${JSON.stringify(await pixel(o))}, "${await said(o)}")`); });
  // Back from another page, the films are opened again.
  for (const o of SCREENS) await until(`nothing to say about ${o}`, async () => (await said(o)) === '').catch(async e => { throw new Error(`${e.message}: ${await said(o)}`); });
  let t; await until('the kite on the table', async () => { t = await table(); return t.orange > 800; }, 20000).catch(e => { throw new Error(`${e.message} ${JSON.stringify(t)}`); });
  await a.button('Puck 1');
  await until('the picture of the puck', async () => (await table()).green > 50);
  // A font that cannot be read is said at the side, and the words stand there in ours.
  assert.doesNotMatch(await a.page.evaluate(() => document.body.innerText), /typed\.woff2|This is no font/i);
  if (written === null) { await wait(1500); written = await letters(); } else await until('the words in their own font', async () => (await letters()) === written);
  // The page of the files knows it as well.
  await a.button('Content'); await a.see('.ixf .f-list [data-key^="file:"]'); await wait(400); assert.equal(await a.page.evaluate(() => [...document.querySelectorAll('[data-key^="gone:"]')].map(e => e.dataset.key).join()), ''); await a.button('Outputs'); await a.see(win('wall'));
}
/** Every file of the project, also what the app put there: none may say where it lay. */
function noPlace(dir) {
  const all = fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(e.parentPath, e.name)), names = [tmp, os.homedir(), root].flatMap(p => [p, p.replaceAll('\\', '/'), p.replaceAll('\\', '\\\\')]); assert.ok(all.length > 12);
  for (const f of all) {
    const b = fs.readFileSync(f); for (const n of names) for (const code of ['utf8', 'utf16le']) assert.equal(b.includes(Buffer.from(n, code)), false, `${f} says ${n}`);
    if (/\.(json|js|txt)$/i.test(f)) assert.doesNotMatch(b.toString('utf8'), /(?<![A-Za-z])[A-Za-z]:[\\/]|\\\\\\\\|file:\/\/|\/(Users|home|tmp)\//, f);
  }
  return all.length;
}
const calibration = () => { try { const b = fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(m => m.type === 'doc').at(-1).doc.projectors.find(p => p.id === 'wall').baked, read = f => fs.readFileSync(f).toString('base64'); return { ...b, uv: read(b.uv), alpha: { ...b.alpha, file: read(b.alpha.file) } }; } catch { return null; } };
/** The wall in a window, as an engine would be told of it. The engine is a pretended one: nothing opens. */
const played = async () => { fs.rmSync(log, { force: true }); assert.equal((await a.text(`${win('wall')} .state`)) ?? 'closed', 'closed', 'where a screen stands belongs to the other PC'); await a.page.click(`${win('wall')} [aria-label="A window of its own"]`); return until('the calibration, as the engine gets it', calibration); };

(async () => {
  if (!process.argv.includes('--no-build')) build();
  Object.assign(process.env, { ARTLUX_IX_ENGINE: path.join(__dirname, 'app-engine.cjs'), IX_ENGINE_LOG: log });
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), { buildMpcdi } = await import(pathToFileURL(path.join(root, 'src/main/mpcdi.ts')));
  const measure = at('Mes mesures', 'North.mpcdi'); fs.mkdirSync(path.dirname(measure));
  { const w = 64, h = 36, xyz = Float32Array.from({ length: w * h * 3 }, (_, i) => { const p = Math.floor(i / 3), x = p % w, y = Math.floor(p / w); return [(x + 0.5) / w, (y + 0.5) / h, 0][i % 3]; }); fs.writeFileSync(measure, buildMpcdi([{ id: 'P1', projW: 1920, projH: 1080, geo: { w, h, xyz, kind: 'uv' }, alpha: { w: 16, h: 9, data: new Uint8Array(144).fill(255) } }])); }
  const put = (to, from) => { const f = path.join(first, 'assets', to); fs.mkdirSync(path.dirname(f), { recursive: true }); if (Buffer.isBuffer(from)) fs.writeFileSync(f, from); else fs.cpSync(from, f, { recursive: true }); };
  put('pictures/red.png', png(RED)); put('pictures/green.png', png(GREEN)); put('pictures/puck.png', png(GREEN)); put('films/waves.mp4', path.join(HELP, 'waves.mp4')); put('films/embers.mp4', path.join(HELP, 'embers.mp4')); put('mill.glb', path.join(HELP, 'mill.glb')); put('scenes/kite', path.join(HELP, 'scenes/kite')); put('fonts/typed.woff2', path.join(root, 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2')); put('fonts/mine.woff2', path.join(root, 'node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2'));
  const n = (use, x, y, set, more) => ({ use: `artlux/${use}@1`, at: [x, y], ...set && { set }, ...more }), screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 }), wire = s => { const [f, t] = s.split(' > ').map(p => [p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1)]); return { from: f, to: t }; };
  const files = saveProject({ format: 1, name: 'Pièce', channels: {}, blocks: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: screen('Wall'), side: { ...screen('Side'), pieces: SHAPED }, mill: screen('Mill'), code: screen('Code'), block: screen('Block'), text: screen('Text') } },
    pucks: { menu: { format: 1, id: 'menu', name: 'Menu', inputs: [], outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: { photo: n('picture', 0, 0, { File: 'assets/pictures/puck.png', 'On Page': 'Start' }), page: n('puck-page', 300, 0, undefined, { in: { Page: { value: 'Start' } } }), out: { use: 'out', at: [600, 0] } }, wires: [wire('page.Puck UI > out.Puck UI')] } } },
    root: { nodes: {
      red: n('image-file', 0, 0, { File: 'assets/pictures/red.png' }), wall: n('screen', 700, 0, { Output: 'wall' }),
      line: n('timeline', 0, 160, { Length: 4000, Loop: true }, { in: { 'Film 1': { value: 'assets/films/waves.mp4' } } }), side: n('screen', 700, 160, { Output: 'side' }),
      model: n('model-file', 0, 480, { File: 'assets/mill.glb' }, { in: { Size: { value: 800 } } }), eye: n('camera', 0, 700, undefined, { in: { X: { value: 400 }, Y: { value: 500 }, Z: { value: 1250 }, 'Target Y': { value: 400 } } }), draw: n('renderer-3d', 300, 480), mill: n('screen', 700, 480, { Output: 'mill' }),
      three: n('three', 0, 960, { Space: '3D', Code: CODE, Pins: JSON.stringify({ inputs: [], outputs: [], events: [] }) }), code: n('screen', 700, 960, { Output: 'code' }),
      kite: n('scene-file', 0, 1200, { File: 'assets/scenes/kite' }), layer: n('layer', 300, 1200, { Pins: KITE_PINS }, { in: { Size: { value: 3 } } }), menu: { use: 'puck:menu', at: [300, 1500] }, words: n('text-2d', 0, 1700, { Font: 'assets/fonts/typed.woff2' }, { in: { Text: { value: 'Pièce' }, Size: { value: 500 } } }), sheet: n('renderer-2d', 300, 1700), text: n('screen', 700, 1700, { Output: 'text' }), table: n('table', 700, 1200, { Output: 'table' }), block: n('screen', 1300, 160, { Output: 'block' }) },
    wires: ['red.Picture > wall.Picture', 'line.Picture > side.Picture', 'model.Entity > draw.Scene', 'eye.Camera > draw.Camera', 'draw.Picture > mill.Picture', 'three.Picture > code.Picture', 'words.Layer > sheet.Layers', 'sheet.Picture > text.Picture', 'kite.Scene > layer.Scene', 'layer.3D Scene > table.3D Scene', 'menu.Puck UI > table.Puck UI'].map(wire) } });
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(first, f)), { recursive: true }); fs.writeFileSync(path.join(first, f), text); }

  await step('a block of the Library is taken, and gets a film', async () => {
    await start('mine', first); if (!await a.has('.lib')) { await a.page.click('.cv'); await a.page.keyboard.press('b'); } await a.see('.lib .card[data-key$="/film"]'); await a.page.click('.lib .card[data-key$="/film"]', { count: 2 });
    await until('not saved', async () => (await word()) === 'Not saved'); await a.menu('save'); await until('Saved', async () => (await word()) === 'Saved'); await a.close(); await a.end(); assert.deepEqual(a.errors, []);
    // It stands in a state of the piece, wired to the screen that had nothing.
    assert.ok(fs.readdirSync(path.join(first, 'blocks')).length > 3, 'with the blocks inside it'); const f = path.join(first, 'project.json'), p = json(f), state = Object.values(p.root.nodes).flatMap(n => Object.values(n.machine?.states ?? {})).find(s => s.name === 'Film');
    assert.ok(state); Object.assign(p.root.nodes[state.play].in ??= {}, { Film: { value: 'assets/films/embers.mp4' }, Seconds: { value: 3600 }, Title: { value: 'The embers' } }); fs.writeFileSync(f, JSON.stringify(p));
  });
  let was;
  await step('a calibration file is chosen in Mapping: it lies in the project, one step back takes it off, and the original stays', async () => {
    await start('mine', first); await mapped(); await a.folder(null); await choose(); await wait(300); assert.equal(await word(), 'Saved'); await a.folder(measure); await choose(); await until('its name', async () => /North\.mpcdi/.test((await a.text('.ixm .m-file')) ?? '')); await shot('y1-map');
    assert.ok(fs.readFileSync(path.join(first, 'assets/calibration/North.mpcdi')).equals(fs.readFileSync(measure))); assert.equal(await word(), 'Not saved'); assert.doesNotMatch(fs.readFileSync(path.join(first, 'room.json'), 'utf8'), /calibrated/);
    await a.menu('undo'); await until('off', async () => !/North/.test((await a.text('.ixm .m-file')) ?? '')); assert.equal(await word(), 'Saved'); await a.menu('redo'); await until('on again', async () => /North/.test((await a.text('.ixm .m-file')) ?? ''));
    await a.menu('save'); await until('Saved', async () => (await word()) === 'Saved'); assert.deepEqual(json(path.join(first, 'room.json')).outputs.wall.calibrated, { file: 'assets/calibration/North.mpcdi', region: 'P1' });
    await keep('Museum'); await keep('Studio'); await a.menu('save'); await until('Saved', async () => (await word()) === 'Saved'); saved = { museum: json(path.join(first, 'mappings/museum.json')), studio: json(path.join(first, 'mappings/studio.json')) }; assert.deepEqual(saved.museum.screens.wall.calibrated, { file: 'assets/calibration/North.mpcdi', region: 'P1' });
    await a.button('Outputs'); was = await played(); await whole(); await shot('y2-here');
  });
  const second = at('Là-bas', 'Pièce'), copy = at('Encore', 'Copie');
  await step('its folder is carried away: another place, a PC that knows nothing of it, and nothing of the first one is left', async () => {
    await a.close(); await a.end(); assert.deepEqual(a.errors, []); fs.cpSync(first, second, { recursive: true }); fs.renameSync(at('Here'), at('Away')); fs.renameSync(path.dirname(measure), at('Gone')); fs.renameSync(at('mine'), at('old profile'));
    const files = noPlace(second); await start('there', second); assert.equal(await word(), 'Saved'); await whole(); assert.match(await mapped(), /North\.mpcdi/); await kept(second); await a.button('Outputs'); assert.deepEqual(await played(), was, 'the engine gets the same map'); assert.equal(await word(), 'Saved'); await shot('y3-there'); console.log(`    ${files} files, none names a place`);
  });
  await step('the same after Save As', async () => {
    fs.mkdirSync(path.dirname(copy)); await a.folder(copy); await a.menu('saveAs'); await a.titled(/^Copie - /); await until('Saved', async () => (await word()) === 'Saved'); assert.match(await mapped(), /North\.mpcdi/); await a.close(); await a.end(); assert.deepEqual(a.errors, []);
    fs.renameSync(at('Là-bas'), at('Away too')); noPlace(copy); const last = at('Fin', 'Copie'); fs.cpSync(copy, last, { recursive: true }); fs.renameSync(at('Encore'), at('Away three'));
    await start('third', last); await whole(); assert.deepEqual(await played(), was); await kept(last); await shot('y4-copy'); await a.close(); await a.end(); assert.deepEqual(a.errors, []); noPlace(last);
  });
  await step('an older project, whose file only this PC knows: opened it is as it was, saved it has its file', async () => {
    const old = at('Ancien'), from = at('Gone', 'North.mpcdi'); fs.cpSync(at('Fin', 'Copie'), old, { recursive: true }); fs.rmSync(path.join(old, 'assets/calibration'), { recursive: true }); const room = path.join(old, 'room.json'), r = json(room); r.outputs.wall.calibrated = true; fs.writeFileSync(room, JSON.stringify(r));
    const text = fs.readFileSync(room, 'utf8'); fs.mkdirSync(at('older')); fs.writeFileSync(at('older', 'state.json'), JSON.stringify({ lines: { [old]: { wall: { file: from, region: 'P1' } } } }));
    a = await launch(at('older'), [old]); await a.titled(/ - /); await a.see('.rail'); if (!await a.has(win('wall'))) await a.button('Outputs'); assert.match(await mapped(), /North\.mpcdi/); await wait(500); assert.equal(await word(), 'Saved'); assert.equal(fs.readFileSync(room, 'utf8'), text); assert.equal(fs.existsSync(path.join(old, 'assets/calibration')), false);
    await a.menu('save'); await until('its file', () => fs.existsSync(path.join(old, 'assets/calibration/North.mpcdi'))); await until('named', () => json(room).outputs.wall.calibrated?.file === 'assets/calibration/North.mpcdi'); await until('Saved', async () => (await word()) === 'Saved'); assert.match(await mapped(), /North\.mpcdi/); assert.ok(fs.existsSync(from)); noPlace(old);
    // Taken away by hand: it is said on the screen that is in the room, and comes back with the file.
    await a.button('Outputs'); assert.deepEqual(await played(), was); fs.renameSync(path.join(old, 'assets/calibration/North.mpcdi'), at('kept.mpcdi')); await until('it is said', async () => /North\.mpcdi is not in the folder/.test(await a.page.evaluate(() => document.body.innerText + [...document.querySelectorAll('[title]')].map(e => e.title).join()))); await shot('y5-missing');
    fs.renameSync(at('kept.mpcdi'), path.join(old, 'assets/calibration/North.mpcdi')); await until('and not any more', async () => !/North\.mpcdi is not in the folder/.test(await a.page.evaluate(() => document.body.innerText + [...document.querySelectorAll('[title]')].map(e => e.title).join())));
    await a.close(); await a.end(); assert.deepEqual(a.errors, []);
  });
  a = null; console.log(`${done} steps, all true, in ${((Date.now() - began) / 1000).toFixed(1)} s`);
})().then(() => 0, e => { console.error(`NOT TRUE: ${e.stack}`); return 1; }).then(async code => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(code); });
