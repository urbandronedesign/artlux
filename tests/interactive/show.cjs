// The show control in the real app, hidden: projects change without a restart, the windows and the engine stay, and nobody sees the picture of another project.
// node tests/interactive/show.cjs [--no-build] [--only=changes,work] [--n=50]. Its parts run three at a time, each with a profile and a show of its own. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), { spawn, spawnSync } = require('node:child_process');
const { build, launch, killAll, until, wait, root, out } = require('./app-driver.cjs');
const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3), PART = arg('part'), HELP = path.join(root, 'packages/ix-help/assets');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-show-'))), at = (...p) => path.join(tmp, ...p), log = at('engine.log');
let a = null, done = 0;
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { if (process.env.IX_SHOTS) await Promise.race([a.shot(path.join(process.env.IX_SHOTS, `show-${PART}-FAILED.png`)).catch(() => {}), wait(3000)]); console.error(a.errors, a.log().slice(-6000), await Promise.race([a.ended, wait(3000)])); } throw e; } done++; console.log(`ok  ${PART}: ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }

/** One colour. */
function png([r, g, b]) {
  const part = (kind, d) => { const x = Buffer.concat([Buffer.from(kind, 'latin1'), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13);
  head.writeUInt32BE(64, 0); head.writeUInt32BE(36, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: 36 }, () => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: 64 }, () => [r, g, b]).flat())]))))), part('IEND', Buffer.alloc(0))]);
}
const ROWS = [{ id: 'row1', name: 'Red', colour: [220, 30, 30], film: 'waves.mp4' }, { id: 'row2', name: 'Green', colour: [30, 200, 30], film: 'embers.mp4' }, { id: 'row3', name: 'Blue', colour: [30, 60, 220], film: 'count.mp4' }];
const n = (use, set, more) => ({ use: `artlux/${use}@1`, at: [0, 0], ...set && { set }, ...more }), wire = s => { const [f, t] = s.split(' > ').map(p => [p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1)]); return { from: f, to: t }; }, screen = name => ({ kind: 'screen', name, width: 1920, height: 1080 });
/** A film on the wall and on a strip, a colour on the table; the second one has a 3D model too, and the first one a screen that the others lack. */
async function make(dir, { stays = [], ends = false } = {}) {
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  ROWS.forEach((r, i) => {
    const to = path.join(dir, 'projects', r.name), put = (f, x) => { const p = path.join(to, f); fs.mkdirSync(path.dirname(p), { recursive: true }); if (typeof x === 'string' && fs.existsSync(x)) fs.cpSync(x, p); else fs.writeFileSync(p, x); };
    put('assets/ground.png', png(r.colour)); put('assets/scenes/own/scene.json', JSON.stringify({ scene: 1, name: 'Own', inputs: [], events: [] }));
    put('assets/scenes/own/scene.js', `export default function make({ THREE, table }) { return { layer() { const m = new THREE.Mesh(new THREE.BoxGeometry(table.width, 10, table.height), new THREE.MeshBasicMaterial({ color: 'rgb(${r.colour})' })); m.position.set(table.width / 2, 0, table.height / 2); return { group: m, update() {} }; } }; }`); put(`assets/${r.film}`, path.join(HELP, r.film)); if (i === 1) put('assets/mill.glb', path.join(HELP, 'mill.glb'));
    const files = saveProject({ format: 1, name: `${r.name} table`, channels: {}, blocks: {}, pucks: {}, room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: screen('Wall'), ...i === 0 && { side: screen('Side') }, strip: { kind: 'strip', name: 'Strip', count: 10, order: 'rgb', protocol: 'artnet', host: '127.0.0.1', universe: i, channel: 1 } } },
      root: { nodes: { ground: n('image-file', { File: 'assets/ground.png' }), film: n('timeline', ends && i === 0 ? { Length: 2500 } : { Length: 8000, Loop: true }, { in: { 'Film 1': { value: `assets/${r.film}` } } }), own: n('scene-file', { File: 'assets/scenes/own' }), layer: n('layer', { Pins: JSON.stringify({ inputs: [], events: [] }) }), table: n('table', { Output: 'table' }), wall: n('screen', { Output: 'wall' }), strip: n('led-strip', { Output: 'strip' }),
        ...i === 0 && { side: n('screen', { Output: 'side' }) }, ...ends && i === 0 && { show: n('show') }, ...i === 1 && { model: n('model-file', { File: 'assets/mill.glb' }, { in: { Size: { value: 500 } } }), eye: n('camera', undefined, { in: { Z: { value: 1250 } } }), draw: n('renderer-3d') } },
        wires: ['own.Scene > layer.Scene', 'layer.3D Scene > table.Background', `${i === 1 ? 'draw' : 'film'}.Picture > wall.Picture`, 'film.Picture > strip.Picture', ...i === 0 ? ['ground.Picture > side.Picture'] : [], ...ends && i === 0 ? ['film.Finished > show.Next'] : [], ...i === 1 ? ['model.Entity > draw.Scene', 'eye.Camera > draw.Camera', 'model.Entity > table.3D Scene'] : []].map(wire) } });
    for (const [f, text] of Object.entries(files)) put(f, text);
  });
  fs.writeFileSync(path.join(dir, 'show.json'), `${JSON.stringify({ format: 1, name: 'Room', rows: ROWS.map((r, i) => ({ id: r.id, project: `projects/${r.name}`, stays: stays[i] ?? { for: 'hand' } })), hours: [], after: 'again', polite: 0, fade: 0.1 }, null, 2)}\n`);
}
/** Where the outputs of each project stand on this PC, and which show is open. */
function profile(name, dir) {
  const place = (x, y) => ({ open: true, as: 'window', x, y, width: 480, height: 270 }), rooms = Object.fromEntries(ROWS.map((r, i) => [path.join(dir, 'projects', r.name), { table: place(40, 40), wall: place(560, 40), ...i === 0 && { side: place(40, 360) } }]));
  fs.mkdirSync(at(name)); fs.writeFileSync(at(name, 'state.json'), JSON.stringify({ rooms })); fs.writeFileSync(at(name, 'show.json'), JSON.stringify({ dir }));
}
const show = act => a.page.evaluate(x => window.ix.show(x), act), ask = async x => { const r = await show({ do: 'ask', ask: x }); assert.deepEqual(r, { ok: true }, JSON.stringify([x, r])); };
/** What the app wrote about each change, in order. */
const changes = () => [...a.log().matchAll(/^\[show\] projects\/(\w+): (?:ready after (\d+) ms, black for (\d+) ms(.*)|(.*))$/gm)].map(m => ({ name: m[1], ready: Number(m[2]), black: Number(m[3]), left: m[4] ?? '', no: m[5] }));
const go = async (x, ms = 40000) => { const was = changes().length; await ask(x); await until(`a change after ${JSON.stringify(x)}`, () => changes().length > was, ms); return changes().at(-1); };
/** The windows of the table, by their number: one that closes and comes again has another one. */
const windows = () => a.main.run(`electron.BrowserWindow.getAllWindows().map(w => w.id + ' ' + (w.webContents.getURL().includes('studio') ? 'studio' : w.webContents.getURL().includes('interactive') ? 'app' : 'table') )`);
const TABLE = `electron.BrowserWindow.getAllWindows().find(w => w.getTitle().startsWith('Table') || w.contentView.children.some(v => v.webContents && v.webContents.getURL().startsWith('app://table')))`;
/** A fault in here would open the box of Electron, and the app would stand still behind it. The middle of the table as a visitor sees it now: of the page that lies on top. Hidden windows are drawn beside the screen, so each page keeps its last image here: that is what the visitor sees when the other page comes on top, also when it is not drawn again. */
const watch = () => a.main.run(`(() => { const w = ${TABLE}; globalThis.__seen = []; const last = [null, null]; let shown = null; const above = () => { const top = w.contentView.children.at(-1); return top && top.getVisible() && top.webContents !== w.webContents ? 1 : 0; }; const pick = (c, side) => c.on('paint', (_e, _d, i) => { if (w.isDestroyed() || c.isDestroyed()) return; const s = i.getSize(); if (!s.width) return; const b = i.crop({ x: Math.floor(s.width * 0.1), y: Math.floor(s.height * 0.1), width: 1, height: 1 }).toBitmap(); last[side] = [b[2], b[1], b[0]]; if (side === above()) globalThis.__seen.push([Date.now(), side, ...last[side]]); }); pick(w.webContents, 0); const more = () => { if (w.isDestroyed()) return; const s = above(); if (s !== shown) { shown = s; if (last[s]) globalThis.__seen.push([Date.now(), s, ...last[s]]); } const v = w.contentView.children.at(-1); if (v && v.webContents && v.webContents !== w.webContents && !v.__seen) { v.__seen = true; pick(v.webContents, 1); } }; more(); globalThis.__more = setInterval(more, 5); return w.id; })()`);
const seen = () => a.main.run('globalThis.__seen.splice(0)');
const docs = () => fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l));
const ofDoc = d => [...new Set(Object.values(d.sources ?? {}).filter(s => s.path).map(s => /projects[\\/](\w+)/.exec(s.path)?.[1] ?? s.path))];
/** Of the app and all it has started, by the system. */
/** What each has for itself: the graphics of the processor (WARP) also keep what they share with windows that are gone, in a bare Electron too. */
const MEM = process.platform === 'win32' ? 'privateBytes' : 'workingSetSize';
const load = async () => { const m = await a.main.run(`electron.app.getAppMetrics().map(p => [p.type, p.memory.${MEM}, p.pid])`); let handles = 0, held = []; if (process.platform === 'win32') { const r = spawnSync('powershell', ['-NoProfile', '-Command', `Get-Process -Id ${m.map(p => p[2]).join(',')} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $($_.Handles)" }`], { encoding: 'utf8', windowsHide: true }); held = r.stdout.trim().split(/\s*\n/).map(l => l.split(' ').map(Number)).map(([id, n]) => [m.find(p => p[2] === id)[0], n]); handles = held.reduce((s, x) => s + x[1], 0); } const by = await a.main.run(`(() => { const all = electron.webContents.getAllWebContents(), at = pid => all.filter(c => !c.isDestroyed() && c.getOSProcessId() === pid).map(c => c.getURL().slice(6, 40)).join('+'); return Object.fromEntries(electron.app.getAppMetrics().map(p => [p.type + ' ' + (at(p.pid) || p.name || ''), Math.round(p.memory.${MEM} / 1024)])); })()`); return { by, held: held.map(x => x.join(' ')).join(', '), processes: m.length, mb: Math.round(m.reduce((s, p) => s + p[1], 0) / 1024), app: Math.round(m.filter(p => p[0] === 'Browser').reduce((s, p) => s + p[1], 0) / 1024), handles }; };
/** Each colour the table has shown, in order: the project that plays, until it is black; then the next one, once it was asked for; and never the old one again. */
let place = 0, dark = 0;
function coloursOf(list, turns) {
  let lit = null;
  for (const [t, side, r, g, b] of list) {
    const top = Math.max(r, g, b); dark = Math.min(dark, top); if (top < 12) continue;
    assert.ok(Math.min(r, g, b) < 100, `white on the table: ${[r, g, b]}`);
    const who = ROWS.find(x => x.colour.every((v, i) => Math.abs([r, g, b][i] - v * top / Math.max(...x.colour)) < 22));
    assert.ok(who, `a colour of no project: ${[r, g, b]}`);
    if (who.name !== turns[place].name) { const n = turns[place + 1]; assert.ok(n && n.name === who.name && t >= n.at, `${who.name} on the table at the turn of ${turns[place].name}, side ${side}`); assert.ok(dark < 80, `${who.name} came before it was black: ${dark}`); place++; dark = 255; }
    dark = Math.min(dark, top);
    if (top > 0.9 * Math.max(...who.colour)) lit = who.name;
  }
  return lit;
}

const PARTS = {
  async changes() {
    const dir = at('Room'), N = Number(arg('n') ?? 50); await make(dir); profile('pc', dir);
    let first, had, turns = [];
    await step('the show begins from the start page', async () => {
      a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok));
      const c = await go({ do: 'start' }); assert.equal(c.name, 'Red'); assert.equal(c.left, ''); await a.see('.showing'); console.log(`    ${JSON.stringify(c)}`);
      turns.push({ at: 0, name: 'Red' }); await watch(); if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'show-plays.png'));
      await until('Red on the table', async () => coloursOf([...await seen()], turns) === 'Red' || (await a.main.run(`(${TABLE}.webContents.invalidate(), 1)`), false)); // A round, so that all pages were there once.
      for (let i = 0; i < 4; i++) { const at = Date.now(), c = await go({ do: 'next' }); turns.push({ at, name: c.name }); }
      had = (await windows()).filter(w => !w.includes('studio'));
    });
    const all = []; let looked = 0;
    await step(`${N} changes: no window closes, never another picture, never white`, async () => {
      for (let i = 0; i < N; i++) {
        const at = Date.now(), c = await go({ do: 'next' }); all.push(c); turns.push({ at, name: c.name }); assert.equal(c.no, undefined); assert.equal(c.name, ROWS[(turns.length - 1) % 3].name);
        { let lit = null; await until(`${c.name} on the table`, async () => { const s = await seen(); looked += s.length; lit = coloursOf(s, turns) ?? lit; return lit === c.name; }, 4000); } assert.deepEqual((await windows()).filter(w => !w.includes('studio')), had);
        if (process.env.IX_LOG && i % 10 === 9) console.log(`    ${i + 1}: ${JSON.stringify((({ by, held }) => ({ by, held }))(await load()))}`);
        if (i === 2) { await a.main.run('typeof gc === "function" && gc()'); first = await load(); }
      }
      const left = all.filter(c => c.left); console.log(`    ${looked} images of the table looked at; ready ${stats(all.map(c => c.ready))}, black ${stats(all.map(c => c.black))}${left.length ? `; ${left.length} came without: ${left[0].left}` : ''}`);
      const d = docs(); assert.equal(d.filter(m => m.type === 'born').length, 1, 'one engine for all of it'); for (const m of d.filter(m => m.type === 'doc')) assert.ok(ofDoc(m.doc).length <= 1, `two projects in one image: ${ofDoc(m.doc)}`);
    });
    await step('nothing has grown', async () => { await wait(1500); const now = await load(); if (process.env.IX_LOG) console.log(a.log()); console.log(`    after 3: ${JSON.stringify(first)}, after ${N}: ${JSON.stringify(now)}`); assert.ok(now.processes <= first.processes + 1, 'processes'); assert.ok(now.handles < first.handles * 1.15 + 100, 'handles'); assert.ok(now.mb < first.mb * 1.25 + 100, 'memory'); });
    await step('Stop gives the start page back', async () => { await a.main.run('clearInterval(globalThis.__more)'); await ask({ do: 'stop' }); await a.see('.start'); await a.close(); await a.end(); assert.deepEqual(a.errors, []); });
  },
};
/** Again and again: what the windows leave behind when they go must not take the app along. */
PARTS.stop = async () => {
  const dir = at('Room'); await make(dir); profile('pc', dir); a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok));
  await step('started and stopped 8 times', async () => { for (let i = 0; i < 8; i++) { await go({ do: 'start' }); for (let k = 0; k < i % 3; k++) await go({ do: 'next' }); await ask({ do: 'stop' }); await a.see('.start'); await wait(300); } });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []);
};
/** The engine that plays now, and what it was told last. */
const born = () => docs().filter(m => m.type === 'born'), doc = () => docs().filter(m => m.type === 'doc').at(-1)?.doc;
/** What main tells the page about the show, heard on its way: the page itself has one listener only. */
const hear = () => a.main.run(`(() => { const c = electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html')).webContents, send = c.send; c.send = function (ch, x) { if (ch === 'ix:show') globalThis.__show = x; return send.apply(this, arguments); }; })()`), now = () => a.main.run('globalThis.__show');
const appPage = async () => { await wait(300); a.page = await until('the window of the app', async () => (await a.browser.pages()).find(p => p.url().includes('index.html')), 15000); a.page.on('pageerror', e => a.errors.push(`thrown: ${e.message}`)); };
const crash = () => a.main.run('void electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).webContents.forcefullyCrashRenderer()');
const all = dir => Object.fromEntries(fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, f)).filter(f => fs.statSync(f).isFile()).map(f => [path.relative(dir, f), fs.readFileSync(f).toString('base64')]));
/** Its page may just be loading again. */
const plays = () => until('the page of the show', () => a.has('.showing').catch(() => false), 15000), HEAD = '[data-n="film"] > .h .nm', red = dir => path.join(dir, 'projects', 'Red');
const start = async () => { await a.see('.rail'); await wait(200); if (!await a.has('.show-main')) { await a.page.click('.cv'); await a.page.keyboard.press('w'); await a.see('.show-main'); } await a.button('Start the show'); };
/** What an author has open and has not saved waits, whatever happens to the show. */
PARTS.work = async () => {
  const dir = at('Room'); await make(dir); profile('pc', dir); const was = all(dir), recovery = f => at('pc', 'recovery', f);
  await step('a project with unsaved work: asked before', async () => {
    a = await launch(at('pc'), [red(dir)]); await a.titled(/^Red( table)? - /); await a.see(HEAD); await a.lean(); await a.drag(HEAD, 8, 60); await a.titled(/^● Red( table)? - /);
    await start(); await a.see('dialog[open]'); assert.match(await a.text('dialog[open]'), /Save the changes in "Red table"\?.*plays what is saved/s); await a.button('Cancel'); await wait(200); assert.equal(changes().length, 0); assert.equal(await a.has('.showing'), false);
  });
  await step('without saving: it plays what is saved', async () => { await a.button('Start the show'); await a.button('Start without saving'); await plays(); await until('it plays', () => changes().length === 1, 20000); await go({ do: 'next' }); if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'show-work.png')); });
  await step('nothing of the editor works meanwhile', async () => { for (const c of ['save', 'new']) { await a.menu(c); await a.see('dialog[open]'); assert.match(await a.text('dialog[open]'), /Stop the show first/); await a.button('OK'); await wait(100); } await plays(); assert.deepEqual(all(dir), was); });
  await step('Stop: the work is there, with its undo', async () => {
    await a.button('Stop the show'); await a.button('Stop it'); await a.see('.rail'); await a.titled(/^● Red( table)? - /); await a.see(HEAD); await until('undo', () => a.enabled('undo')); await a.menu('undo'); await a.titled(/^Red( table)? - /); await a.menu('redo'); await a.titled(/^● Red( table)? - /);
    await until('its own pictures', () => (ofDoc(doc() ?? {}).every(n => n === 'Red'))); assert.deepEqual(all(dir), was);
  });
  await step('the page dies while the show plays: the show goes on, and Stop gives the work back', async () => {
    await start(); await a.button('Start without saving'); await plays(); await go({ do: 'next' }); await crash(); await appPage(); await plays(); const c = await go({ do: 'next' }); assert.equal(c.no, undefined); assert.equal(c.left, '');
    await a.button('Stop the show'); await a.button('Stop it'); await until('the work', async () => /^● Red( table)? - /.test(await a.title()) || a.has('.lost'), 15000); if (await a.has('.lost')) await a.button('Recover it'); await a.titled(/^● Red( table)? - /); assert.deepEqual(all(dir), was);
  });
  await step('the power goes while the show plays: the work is offered at the next start', async () => {
    await start(); await a.button('Start without saving'); await plays(); await until('it plays', async () => changes().length > 0); assert.ok(fs.existsSync(recovery('document.json'))); await a.kill(); a = await launch(at('pc')); await a.see('.lost'); await a.see('.show-comes'); if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'show-goes-on.png')); await a.button('Do not start'); assert.match(await a.text('.lost'), /Red table.*changes that are not saved/s); await a.button('Recover it'); await a.titled(/^● Red( table)? - /);
    assert.deepEqual(all(dir), was);
  });
  await step('closed in the middle of a show: nothing is asked, and the work is offered', async () => { await start(); await a.button('Start without saving'); await plays(); await until('it plays', async () => changes().length > 0); await a.close(); await a.end(); a = await launch(at('pc')); await a.see('.lost'); await a.button('Recover it'); await a.titled(/^● Red( table)? - /); await a.menu('save'); await a.titled(/^Red( table)? - /); await a.close(); await a.end(); assert.deepEqual(a.errors, []); });
};
/** Something dies in the middle of a change, or cannot be opened. */
PARTS.faults = async () => {
  const dir = at('Room'); await make(dir); profile('pc', dir);
  await step('it plays', async () => { a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await hear(); await go({ do: 'start' }); });
  await step('an output that the next project lacks stays, and is black', async () => { const ids = () => (doc().projectors ?? []).map(p => p.id).length, was = ids(); await go({ do: 'next' }); assert.equal(ids(), was, 'the same windows'); assert.deepEqual(ofDoc(doc()), ['Green']); await go({ do: 'back' }); assert.deepEqual(ofDoc(doc()), ['Red']); });
  for (const [ms, when] of [[0, 'at once'], [60, 'while the next one gets ready'], [250, 'in the black']]) await step(`the page dies ${when}: the change is made`, async () => {
    const n = changes().length; await show({ do: 'ask', ask: { do: 'next' } }); await wait(ms); await crash(); await appPage(); await until('the change', () => changes().length > n, 40000); const c = changes().at(-1); assert.equal(c.no, undefined); await plays(); assert.equal(born().length, 1); const was = c.name; await until('its films', () => ofDoc(doc()).every(x => x === was)); assert.equal((await go({ do: 'next' })).left, '');
  });
  await step('the engine dies in the middle of a change: another one, with the right project', async () => { const pid = born().at(-1).pid, n = changes().length; await ask({ do: 'next' }); await wait(100); process.kill(pid); await until('the change', () => changes().length > n, 40000); await until('a new engine', () => born().length === 2, 15000); const { name } = changes().at(-1); await until('its films', () => ofDoc(doc()).length > 0 && ofDoc(doc()).every(x => x === name), 15000); assert.equal((await go({ do: 'next' })).left, ''); });
  await step('the page of the table dies in the middle of a change', async () => { /* The window has died three times by now, and the third death of one project skips it. A new start forgets that. */ await ask({ do: 'stop' }); await go({ do: 'start' }); const n = changes().length; await ask({ do: 'next' }); await wait(120); await a.main.run(`electron.webContents.getAllWebContents().filter(c => c.getURL().startsWith('app://table')).slice(0, 1).forEach(c => c.forcefullyCrashRenderer())`); await until('the change', () => changes().length > n, 40000); assert.equal((await go({ do: 'next' })).left, ''); });
  await step('a project that cannot be opened: what plays goes on, and the reason is told', async () => {
    const x = await now(), i = ROWS.findIndex(r => r.id === x.now.row), bad = ROWS[(i + 1) % 3], after = ROWS[(i + 2) % 3], f = path.join(dir, 'projects', bad.name, 'project.json'), good = fs.readFileSync(f); fs.writeFileSync(f, '{ not a project');
    const n = changes().length; await ask({ do: 'next' }); await until('the one after it', () => changes().slice(n).some(c => c.name === after.name && c.no === undefined), 40000); console.log(`    ${changes().slice(n).map(c => `${c.name}: ${c.no ?? 'plays'}`).join(' | ')}`);
    const y = await now(); assert.ok(y.now.bad[bad.id], 'the reason stands in the list'); assert.equal(y.now.row, after.id); await a.see('.show-wrong'); fs.writeFileSync(f, good);
  });
  await step('blackout, and light again', async () => {
    const lit = () => ofDoc(doc()).length > 0, night = async () => (await now()).now.dark;
    assert.ok(lit()); await ask({ do: 'dark', on: true }); await until('black', async () => await night() && !lit()); await go({ do: 'next' }); await wait(400); assert.equal(await night(), true, 'also after a change'); assert.equal(lit(), false, 'nothing of the new one is seen'); await ask({ do: 'dark', on: false }); await until('light', () => lit()); assert.deepEqual(ofDoc(doc()), [changes().at(-1).name]);
  });
  await step('closed while it plays', async () => { await a.close(); await a.end(); assert.deepEqual(a.errors.filter(e => !/net::|Failed to load/.test(e)), []); });
};
/** Nobody presses: the node Show, the minutes, and a visitor. */
PARTS.itself = async () => {
  const dir = at('Room'); await make(dir, { ends: true, stays: [{ for: 'signal' }, { for: 'minutes', n: 0.25 }, { for: 'visits', n: 1 }] }); profile('pc', dir);
  await step('the node Show of the first project says Next', async () => { a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await go({ do: 'start' }); await until('Green', () => changes().at(-1)?.name === 'Green', 15000); });
  await step('the minutes of the second one: the next one stands ready', async () => { const t = Date.now(); await until('Blue', () => changes().at(-1)?.name === 'Blue', 25000); const c = changes().at(-1); console.log(`    after ${((Date.now() - t) / 1000).toFixed(1)} s, ready after ${c.ready} ms, black for ${c.black} ms`); assert.ok(c.ready < 200, 'it was ready before its turn'); });
  await step('a visitor comes to the third one, and goes: the first one again', async () => {
    const touch = t => a.main.run(`Promise.all(electron.webContents.getAllWebContents().filter(c => c.getURL().startsWith('app://table')).map(c => c.executeJavaScript(${JSON.stringify(`document.getElementById('glass').dispatchEvent(new PointerEvent('${t}', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', button: 0, buttons: ${t === 'pointerup' ? 0 : 1}, clientX: innerWidth / 2, clientY: innerHeight / 2 }))`)}))).then(() => 1), 0`);
    await wait(500); await touch('pointerdown'); await wait(300); await touch('pointerup'); const t = Date.now(); await until('Red', () => changes().at(-1)?.name === 'Red', 45000); console.log(`    ${((Date.now() - t) / 1000).toFixed(1)} s after the last touch`);
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []);
};
/** A room without staff: what stops by accident comes back, and what stops again and again does not hold it up. */
PARTS.back = async () => {
  const dir = at('Room'); await make(dir); profile('pc', dir); const says = () => JSON.parse(fs.readFileSync(at('pc', 'show.json'), 'utf8')), picture = async n => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `show-${n}.png`)); };
  await step('it plays the second project, and the app is ended from outside', async () => { a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await go({ do: 'start' }); await go({ do: 'next' }); await until('it is written', () => says().plays && says().mark.row === 'row2'); await a.kill(); });
  await step('started again: it says so, and goes on there by itself', async () => { a = await launch(at('pc')); await a.see('.show-comes'); assert.equal(changes().length, 0); await picture('goes-on-start'); const t = Date.now(); await until('Green', () => changes()[0]?.name === 'Green', 30000); assert.equal(changes()[0].no, undefined); console.log(`    ${((Date.now() - t) / 1000).toFixed(1)} s after it was said`); await plays(); await until('its films', () => ofDoc(doc()).length > 0 && ofDoc(doc()).every(x => x === 'Green'), 15000); assert.equal(await a.has('.show-comes'), false); });
  await step('stopped by a person: it stays stopped', async () => { await a.kill(); a = await launch(at('pc')); await a.see('.show-comes'); await a.button('Do not start'); await wait(300); assert.equal(await a.has('.show-comes'), false); await until('it is written', () => !says().plays); await a.kill(); a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await wait(500); assert.equal(await a.has('.show-comes'), false); assert.equal(changes().length, 0); });
  await step('it stopped three times in ten minutes: the room is dark, and it says why', async () => {
    await a.kill(); const t = Date.now(); fs.writeFileSync(at('pc', 'show.json'), JSON.stringify({ ...says(), plays: true, mark: { row: 'row2', dark: false, at: t - 5000 }, again: [t - 200000, t - 100000, t - 9000] })); a = await launch(at('pc')); await a.see('.show-gave'); assert.match(await a.text('.show-gave'), /stopped 3 times in 10 minutes/); await picture('gave-up');
    await until('the windows of the project, and nothing in them', () => (doc()?.projectors ?? []).length > 0 && ofDoc(doc()).length === 0, 15000); await wait(1500); assert.deepEqual(ofDoc(doc()), []); assert.equal(changes().length, 0); assert.equal(await a.main.run(`!!${TABLE}`), true, 'the table too, black');
  });
  await step('back to the projects, and started by hand it plays', async () => { await a.button('Back to the projects'); await a.see('.start'); await until('it is written', () => !says().plays); await go({ do: 'start' }); await plays(); await until('its films', () => ofDoc(doc()).length > 0, 15000); });
  await step('the folder of the show comes late, as on a stick: it says so, and then goes on', async () => {
    await until('it is written', () => says().plays); await a.kill(); fs.writeFileSync(at('pc', 'show.json'), JSON.stringify({ ...says(), again: [] })); const away = at('Away'); fs.renameSync(dir, away); a = await launch(at('pc')); await a.see('.show-comes'); assert.match(await a.text('.show-comes'), /cannot go on yet/); await picture('waits'); fs.renameSync(away, dir);
    await a.see('.show-comes [role=timer]'); await a.button('Start now'); await plays(); await until('its films', () => ofDoc(doc()).length > 0, 15000);
  });
  await a.close(); await a.end(); assert.equal(says().plays, false, 'closed by a person'); assert.deepEqual(a.errors, []);
};
PARTS.dies = async () => {
  const dir = at('Room'); await make(dir); profile('pc', dir);
  await step('it plays', async () => { a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await hear(); await go({ do: 'start' }); });
  /** By its process: `forcefullyCrashRenderer` does nothing to a page that answers. */
  const kill = async what => { const l = await a.main.run(`electron.webContents.getAllWebContents().filter(c => c.getURL().startsWith('app://${what}') && !c.isCrashed()).map(c => c.getOSProcessId()).filter(Boolean)`); for (const p of l) try { process.kill(p); } catch { /* It has gone by itself. */ } return l.length; };
  await step('the page of its table dies again and again: the next project comes, and the reason is in the list', async () => {
    for (let i = 0; i < 3; i++) { await until('a page of the table', () => kill('table'), 15000); await wait(i === 2 ? 0 : 1500); }
    await until('Green', () => changes().at(-1)?.name === 'Green', 45000); const x = (await now()).now; assert.match(x.bad.row1, /stopped again and again/); assert.equal(x.next, 'row3'); await a.see('.show-wrong'); assert.match(await a.text('.show-wrong'), /It is skipped: Its page stopped/); if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'show-dies.png'));
  });
  await step('it is saved anew: it can play again', async () => { const f = path.join(dir, 'projects', 'Red', 'project.json'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('Red table', 'Red table 2')); await until('good again', async () => (await now()).now.bad.row1 === undefined, 75000); });
  await step('the window itself dies again and again while it plays: another one comes', async () => {
    const was = changes().length; for (let i = 0; i < 4 && changes().length === was; i++) { await crash(); await appPage(); await wait(2500); }
    await until('another one', () => changes().slice(was).some(c => c.no === undefined && c.name !== 'Green'), 45000); const c = changes().at(-1); assert.notEqual(c.name, 'Green'); assert.equal(c.no, undefined); await plays(); assert.equal((await now()).now.row, ROWS.find(r => r.name === c.name).id);
  });
  await a.close(); await a.end();
};
/** A phone starts the show while the author is in the middle of something: nothing of that may reach the room, and nothing of the work is lost. */
PARTS.gate = async () => {
  const dir = at('Room'); await make(dir); profile('pc', dir); const was = all(dir), dirty = /^● Red( table)? - /, film = n => until(`the films of ${n}`, () => ofDoc(doc() ?? {}).length > 0 && ofDoc(doc()).every(x => x === n), 15000);
  const begins = async () => { const n = changes().length; await ask({ do: 'start' }); await until('it plays', () => changes().length > n, 20000); assert.equal(changes().at(-1).name, 'Red'); await film('Red'); }, stop = async title => { await ask({ do: 'stop' }); await a.titled(title); };
  const ok = async () => { await a.see('dialog[open]'); const t = await a.text('dialog[open]'); await a.button('OK'); await until('closed', async () => !await a.has('dialog[open]')); return t; };
  const box = (kind, folder) => a.main.run(`(delete globalThis.__pick, electron.dialog.${kind} = () => new Promise(r => { globalThis.__pick = () => r({ canceled: false, filePath: ${JSON.stringify(folder)}, filePaths: [${JSON.stringify(folder)}] }); }), 1)`), open = () => until('the box of the system', () => a.main.run('typeof globalThis.__pick === "function"')), pick = () => a.main.run('(globalThis.__pick(), 1)');
  await step('File > New asks for the unsaved work, and the show starts: the question goes, and says so', async () => {
    a = await launch(at('pc'), [red(dir)]); await a.titled(/^Red( table)? - /); await a.see(HEAD); await a.lean(); await a.drag(HEAD, 8, 60); await a.titled(dirty); await a.menu('new'); await a.see('dialog[open]'); assert.match(await a.text('dialog[open]'), /Save the changes/);
    await begins(); assert.match(await ok(), /A show has started/); await wait(500); assert.deepEqual(ofDoc(doc()), ['Red']); await go({ do: 'next' }); await film('Green'); await stop(dirty); await a.see(HEAD);
  });
  await step('Open, with the box of the system: the folder that is chosen then opens nothing', async () => {
    await a.menu('undo'); await a.titled(/^Red( table)? - /); await a.menu('redo'); await a.titled(dirty); await box('showOpenDialog', path.join(dir, 'projects', 'Blue')); await a.menu('open'); await a.button('Do not save'); await open(); await begins(); await pick(); assert.match(await ok(), /A show has started/); await wait(500); assert.deepEqual(ofDoc(doc()), ['Red']); await go({ do: 'next' }); await film('Green'); await stop(dirty);
  });
  await step('Save as, the same: nothing is written, and the work waits', async () => { await box('showSaveDialog', at('Elsewhere')); await a.menu('saveAs'); await open(); await begins(); await pick(); assert.match(await ok(), /A show has started/); assert.equal(fs.existsSync(at('Elsewhere')), false); await stop(dirty); });
  await step('asked straight, with no page in between: each one is refused, and the room goes on', async () => {
    await begins(); const r = await a.page.evaluate(async p => [await window.ix.start('new'), await window.ix.open(p), await window.ix.recover(false), await window.ix.discard()], path.join(dir, 'projects', 'Blue')); for (const x of r.slice(0, 3)) { assert.equal(x.ok, false); assert.match(x.reason, /A show has started/); } await wait(300); assert.deepEqual(ofDoc(doc()), ['Red']);
  });
  await step('the power goes: the work is offered', async () => { await a.kill(); a = await launch(at('pc')); await a.see('.lost'); assert.match(await a.text('.lost'), /Red table.*changes that are not saved/s); });
  await step('the show starts before that is answered: afterwards it is offered again', async () => { if (await a.has('.show-comes')) await a.button('Do not start'); await begins(); await plays(); await ask({ do: 'stop' }); await a.see('.lost'); await a.button('Recover it'); await a.titled(dirty); assert.deepEqual(all(dir), was); });
  await step('Stop, and Start at once: it plays', async () => { await begins(); await ask({ do: 'stop' }); await wait(150); await begins(); await until('its pages', () => plays()); assert.equal((await go({ do: 'next' })).left, ''); await film('Green'); });
  await step('Stop, Start and Stop at once: it is stopped', async () => { await ask({ do: 'stop' }); const n = changes().length; await Promise.all([ask({ do: 'start' }), ask({ do: 'stop' })]); await wait(1500); assert.equal(changes().length, n); await a.titled(dirty); });
  await step('a project that was never saved keeps the places of its outputs', async () => {
    await a.main.run(`(() => { const c = electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html')).webContents, send = c.send; c.send = function (ch, x) { if (ch === 'ix:outputs') globalThis.__outs = x; return send.apply(this, arguments); }; })()`);
    await a.menu('new'); await a.button('Do not save'); await a.button('With a table'); await a.titled(/^Untitled - /); const places = () => a.main.run('globalThis.__outs?.places'), put = () => a.page.evaluate(() => { for (let n = 1; n < 20; n++) window.ix.output(n, { do: 'place', output: 'wall', place: { open: true, as: 'window', x: 60, y: 60, width: 640, height: 360 } }); }); await until('its window', async () => { await put(); await wait(100); return (await places())?.wall?.open; });
    await begins(); await stop(/^Untitled - /); await until('its window again', async () => { const p = (await places())?.wall; return p?.open && p.width === 640; });
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []);
};
// 200 changes: 50 in each of four apps.
for (const k of [2, 3, 4]) PARTS[`changes${k}`] = PARTS.changes;
/** What a phone does, over a real connection on this PC. */
function phone(state) {
  const port = Number(new URL(state.ways[0].address).port), me = { port, cookie: '' }, http = require('node:http');
  me.call = (method, p, body) => new Promise((yes, no) => { const q = http.request({ host: '127.0.0.1', port, path: p, method, agent: false, headers: { ...method === 'POST' && { Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json' }, ...me.cookie && { Cookie: me.cookie } } }, r => { let text = ''; r.on('data', d => { text += d; }); r.on('end', () => { let json = null; try { json = JSON.parse(text); } catch { /* a page */ } yes({ code: r.statusCode, head: r.headers, text, json }); }); }); q.on('error', no); q.setTimeout(8000, () => q.destroy(new Error('no answer'))); q.end(body && JSON.stringify(body)); });
  me.pair = async pin => { const r = await me.call('POST', '/pair', { pin, name: 'Test phone' }); me.cookie = String(r.head['set-cookie'] ?? '').split(';')[0]; return r; };
  me.ask = x => me.call('POST', '/ask', { ask: x, clock: Date.now(), run: me.run ?? '' });
  /** The stream of what is. */
  me.listen = () => { const s = { now: null, out: false, closed: false }, q = http.request({ host: '127.0.0.1', port, path: '/events', agent: false, headers: { Cookie: me.cookie } }, r => { let rest = ''; r.on('data', d => { const all = (rest + d).split('\n\n'); rest = all.pop(); for (const e of all) { const [, name, data] = /^event: (\w+)\ndata: (.*)$/s.exec(e) ?? []; if (name === 'state') ({ now: s.now, run: me.run } = JSON.parse(data)); if (name === 'out') s.out = true; } }); r.on('close', () => { s.closed = true; }); }); q.on('error', () => { s.closed = true; }); q.end(); return s; };
  return me;
}
PARTS.remote = async () => {
  const dir = at('Room'), file = () => JSON.parse(fs.readFileSync(path.join(dir, 'show.json'), 'utf8')); await make(dir); profile('pc', dir); let p, seen_, was;
  const does = async what => { const r = await show({ do: 'remote', what }); assert.deepEqual(r, { ok: true }); }, side = async () => (await now()).remote;
  await step('off at first; then its page comes', async () => {
    a = await launch(at('pc')); await a.see('.start'); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await hear(); await does({ do: 'pin' }); assert.equal((await side()).on, false);
    await does({ do: 'on', on: true }); await until('on', async () => (await side()).on); p = phone(await side()); const page = await p.call('GET', '/'); assert.equal(page.code, 200); assert.match(page.text, /<!doctype html>/i); for (const [, f] of page.text.matchAll(/(?:src|href)="\.?(\/[^"]+)"/g)) assert.equal((await p.call('GET', f)).code, 200, f);
  });
  await step('without a PIN nothing; with it Start, Next and Blackout', async () => {
    assert.equal((await p.ask({ do: 'next' })).code, 401); assert.equal((await p.pair('0000' === (await side()).pin ? '0001' : '0000')).code, 403); assert.equal((await p.pair((await side()).pin)).code, 200); seen_ = p.listen(); await until('it hears', () => seen_.now); assert.equal(seen_.now.plays, false);
    await p.ask({ do: 'start' }); await until('it plays', () => changes().length === 1, 20000); await plays(); assert.equal((await p.ask({ do: 'next' })).json.ok, true); await until('Green', () => changes().at(-1).name === 'Green', 20000); await until('the phone sees it', () => seen_.now.row === 'row2' && !seen_.now.changes);
    assert.equal((await p.ask({ do: 'dark', on: true })).json.ok, true); await until('black', () => seen_.now.dark && ofDoc(doc()).length === 0); await p.ask({ do: 'dark', on: false }); await until('light', () => !seen_.now.dark && ofDoc(doc()).length > 0);
  });
  await step('the hours, by the phone: they stand in the folder of the show', async () => {
    const f = structuredClone(seen_.now.file); f.hours = [{ id: 'h1', time: '09:00', repeat: 'daily', do: { start: 'row1' } }]; const r = await p.ask({ do: 'edit', rev: seen_.now.rev, file: f }); assert.equal(r.json.ok, true, r.text); assert.deepEqual(file().hours.map(h => h.time), ['09:00']); await until('all see it', () => seen_.now.file.hours.length === 1); assert.equal((await now()).now.file.hours.length, 1);
    const g = structuredClone(seen_.now.file); g.rows.push({ id: 'x', project: 'projects/Other', stays: { for: 'hand' } }); const no = await p.ask({ do: 'edit', rev: seen_.now.rev, file: g }); assert.equal(no.json.ok, false); console.log(`    a new project from a phone: ${no.code} ${no.json.reason}`); assert.equal(file().rows.length, 3); assert.equal((await p.call('GET', '/show.json')).code, 404);
  });
  await step('locked: it looks, and does not press', async () => { await does({ do: 'lock', on: true }); assert.equal((await p.ask({ do: 'next' })).code, 423); await does({ do: 'lock', on: false }); });
  await step('sent away: out at once', async () => { const d = (await side()).devices[0]; assert.equal(d.name, 'Test phone'); await does({ do: 'kick', device: d.id }); await until('out', () => seen_.out); assert.equal((await p.ask({ do: 'next' })).code, 401); assert.equal((await p.pair((await side()).pin)).code, 200); seen_ = p.listen(); await until('again', () => seen_.now); was = { pin: (await side()).pin, port: p.port }; });
  await step('the app is closed while it plays: the server goes at once', async () => { const t = Date.now(); await a.close(); await until('cut', () => seen_.closed, 5000); console.log(`    after ${Date.now() - t} ms`); await a.end(); await assert.rejects(p.call('GET', '/')); assert.deepEqual(a.errors, []); });
  await step('started again: the same PIN, and the phone need not pair again', async () => {
    a = await launch(at('pc')); await a.see('.start'); await hear(); await until('the show of last time', () => show({ do: 'where', row: 'row1' }).then(r => r.ok)); await does({ do: 'lock', on: true }); await does({ do: 'lock', on: false }); const s = await until('on by itself', async () => { const x = await side(); return x?.on && x; }), { cookie } = p; assert.equal(s.pin, was.pin); assert.equal((await now()).now.plays, false, 'the show does not begin by itself');
    // A port that is free is another one each time, only here; the cookie has the port in its name.
    p = phone(s); p.cookie = cookie.replace(/^ix_remote_\d+/, `ix_remote_${p.port}`); seen_ = p.listen(); await until('it hears', () => seen_.now); assert.equal(seen_.now.file.hours.length, 1); await p.ask({ do: 'start' }); await until('it plays', () => changes().length > 0, 20000);
    await does({ do: 'on', on: false }); await until('off', () => seen_.closed); await assert.rejects(p.call('GET', '/'));
  });
  await a.close(); await a.end(); assert.deepEqual(a.errors, []);
};
/** The page of the phones against the real app: as somebody sees it who opens it in the browser of this PC. A phone and a tablet with real fingers, in a browser that nobody sees. */
PARTS.page = async () => {
  const { chrome } = require('../../packages/ix-remote/test/browser.cjs'), browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: at('browser'), args: ['--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const dir = at('Room'), SIZES = { phone: [390, 844], 'phone-lying': [844, 390], tablet: [820, 1180], 'tablet-lying': [1180, 820] }, UA = { phone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', tablet: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' }, wrong = [];
  const size = (p, s) => p.setViewport({ width: SIZES[s][0], height: SIZES[s][1], isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const device = async (kind, url) => {
    const c = await browser.createBrowserContext(), p = await c.newPage(); await p.setUserAgent({ userAgent: UA[kind] }); await size(p, kind); p.on('pageerror', e => wrong.push(`${kind}: ${e.message}`)); await p.goto(url);
    const at_ = t => until(`"${t}" on the ${kind}`, () => p.evaluate(t => { const e = [...(document.querySelector('dialog') ?? document).querySelectorAll('button')].find(e => (e.getAttribute('aria-label') ?? e.textContent).trim() === t && e.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, t)), text = () => p.evaluate(() => document.body.innerText);
    return { p, text, now: () => p.evaluate(() => document.querySelector('.now h1')?.textContent ?? null), says: t => until(`"${t}" on the ${kind}`, async () => (await text()).includes(t), 12000), gone: t => until(`no "${t}" on the ${kind}`, async () => !(await text()).includes(t), 12000),
      tap: async t => { await p.touchscreen.tap(...await at_(t)); await wait(60); }, hold: async t => { const f = await p.touchscreen.touchStart(...await at_(t)); await wait(1100); await f.end(); await wait(60); },
      pin: async t => { await p.tap('.pin input'); await p.keyboard.type(t); }, shot: n => process.env.IX_SHOTS && p.screenshot({ path: path.join(process.env.IX_SHOTS, `remote-${n}.png`) }),
      /** The middle of the picture of what plays. */ picture: () => p.evaluate(() => { const i = document.querySelector('.now img'); if (!i?.naturalWidth) return null; const c = new OffscreenCanvas(1, 1).getContext('2d'); c.drawImage(i, 0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]; }) };
  };
  try {
    await make(dir); profile('pc', dir);
    // As the page Content keeps them.
    { const { keepPicture, keptPicture } = await import(pathToFileURL(path.join(root, 'src/interactive/main/content.ts'))), p = await browser.newPage(); for (const r of ROWS) { const x = await p.evaluate(c => { const e = document.createElement('canvas'); e.width = 320; e.height = 180; const g = e.getContext('2d'); g.fillStyle = `rgb(${c})`; g.fillRect(0, 0, 320, 180); return e.toDataURL('image/webp', 1).split(',')[1]; }, r.colour), to = path.join(dir, 'projects', r.name); for (const f of ['assets/ground.png', `assets/${r.film}`]) await keepPicture(to, f, (await keptPicture(to, f)).stamp, Buffer.from(x, 'base64')); } await p.close(); }
    let m, t, url, port, slow = 0; const PIN = () => now().then(x => x.remote.pin), like = async (d, row) => { const c = ROWS.find(r => r.name === row).colour; await until(`the picture of ${row}`, async () => (await d.picture())?.every((v, i) => Math.abs(v - c[i]) < 25)); };
    const both = async (what, name) => { const from = Date.now(); await what(); await until(`${name} in the app`, () => changes().at(-1)?.name === name, 20000); const at = Date.now(); for (const d of [m, t]) await until(`${name} on both`, async () => await d.now() === `${name} table`); slow = Math.max(slow, Date.now() - at); await until('it has come', async () => !(await now()).now.changes); assert.deepEqual([(await now()).now.row, ofDoc(doc())], [ROWS.find(r => r.name === name).id, [name]], 'really, in the app'); return Date.now() - from; };
    await step('"Open on this computer": the page, only for this PC', async () => {
      a = await launch(at('pc')); await hear(); await a.button('Show…'); await a.button('Remote'); await a.button('Open on this computer'); url = await until('its address', () => /\[show\] opens (\S+)/.exec(a.log())?.[1]); assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/#pin=\d{4}$/); port = Number(new URL(url).port);
      const s = (await now()).remote; assert.deepEqual([s.on, s.here, s.ways.length], [false, `http://127.0.0.1:${port}/`, 0]); assert.equal(JSON.parse(fs.readFileSync(at('pc', 'show.json'), 'utf8')).on, false, 'the network stays off');
      if (process.platform === 'win32') { const r = spawnSync('powershell', ['-NoProfile', '-Command', `(Get-NetTCPConnection -State Listen -LocalPort ${port}).LocalAddress`], { encoding: 'utf8', windowsHide: true }); assert.deepEqual(r.stdout.trim().split(/\s+/), ['127.0.0.1'], 'nobody else can come'); }
      if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, 'remote-in-the-app.png'));
    });
    await step('the phone pairs with the code of that address, the tablet writes the PIN; a wrong one is refused', async () => {
      m = await device('phone', url); await m.says('The show is stopped'); assert.equal(m.p.url(), `http://127.0.0.1:${port}/`, 'the PIN is out of the address');
      t = await device('tablet', `http://127.0.0.1:${port}/`); await t.says('PIN'); await t.shot('tablet-pin'); const pin = await PIN(); await t.pin(pin === '0000' ? '0001' : '0000'); await t.says('This is not the PIN. 4 tries left.'); assert.equal((await now()).remote.devices.length, 1); await t.pin(pin); await t.says('The show is stopped'); assert.deepEqual((await now()).remote.devices.map(d => [d.name, d.here]), [['iPhone', true], ['iPad', true]]);
    });
    await step('Start, Next, Back, any project: the app changes, and both show it, with its picture', async () => {
      await both(() => m.tap('Start the show'), 'Red'); await like(m, 'Red'); await like(t, 'Red'); await m.shot('phone-plays'); await both(() => m.tap('Next'), 'Green'); await like(m, 'Green'); await both(() => t.tap('Next'), 'Blue'); await like(t, 'Blue'); await both(() => t.tap('Back'), 'Green'); await m.tap('List'); await m.tap('Start Red table'); await m.tap('Now'); await both(async () => {}, 'Red');
      console.log(`    after the app has changed, both showed it within ${slow} ms`);
    });
    await step('pause and go on', async () => { await m.tap('Pause'); await t.says('Paused'); assert.equal((await now()).now.paused, true); await t.tap('Go on'); await m.gone('Paused'); assert.equal((await now()).now.paused, false); });
    await step('Blackout needs a long press: screens and lamps are black, the table stays on; and back', async () => {
      const red = async () => { await a.main.run(`(() => { const w = ${TABLE}, top = w.contentView.children.at(-1), c = top?.webContents && top.getVisible() ? top.webContents : w.webContents; globalThis.__shot = null; void c.capturePage().then(i => { const s = i.getSize(), b = i.crop({ x: Math.floor(s.width * 0.1), y: Math.floor(s.height * 0.1), width: 1, height: 1 }).toBitmap(); globalThis.__shot = [b[2], b[1]]; }, e => { globalThis.__shot = [0, 0]; console.error(e); }); return 1; })()`); const [r, g] = await until('its picture', () => a.main.run('globalThis.__shot')); return r > 150 && g < 90; }; await until('the table is red', red);
      await m.tap('Blackout'); assert.equal((await now()).now.dark, false, 'a tap is not enough'); await m.hold('Blackout'); await t.says('Blackout'); await until('dark', () => ofDoc(doc()).length === 0); assert.ok(await red(), 'the table stays on'); await m.shot('phone-blackout'); await t.hold('End blackout'); await until('light', () => ofDoc(doc()).length > 0); await m.gone('Blackout: the'); assert.ok(await red());
    });
    await step('the pictures of all four sizes, and nothing sticks out', async () => {
      for (const [d, s] of [[m, 'phone'], [m, 'phone-lying'], [t, 'tablet'], [t, 'tablet-lying']]) { await size(d.p, s); await wait(300); for (const tab of s.startsWith('phone') ? ['Now', 'List', 'Hours'] : ['List', 'Hours']) { await d.tap(tab); await wait(200); assert.deepEqual(await d.p.evaluate(() => [document.documentElement.scrollWidth > innerWidth ? 'too wide' : '', ...[...document.querySelectorAll('button, select')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 47.9 || r.left < -0.5 || r.right > innerWidth + 0.5); }).map(e => e.textContent)].filter(Boolean)), [], `${s} ${tab}`); await d.shot(`${s}-${tab.toLowerCase()}`); } if (s === 'phone-lying') await size(d.p, 'phone'); }
      await m.tap('Now');
    });
    await step('the server stops, and comes back: both connect again by themselves', async () => { await a.button('Close it'); await m.says('No connection'); await t.says('No connection'); await m.shot('phone-no-connection'); await a.button('Open on this computer'); const from = Date.now(); await m.gone('No connection'); await t.gone('No connection'); console.log(`    again after ${Date.now() - from} ms`); await both(() => m.tap('Next'), 'Green'); });
    await step('one is removed in the app: it is really out, and the other one goes on', async () => {
      const [{ value, name }] = await m.p.browserContext().cookies(); await a.page.evaluate(() => [...document.querySelectorAll('.show-devices li')].find(l => l.textContent.includes('iPhone')).querySelector('button').click()); await m.says('It is on the PC'); const p = phone({ ways: [{ address: `http://127.0.0.1:${port}/` }] }); p.cookie = `${name}=${value}`; assert.equal((await p.ask({ do: 'next' })).code, 401, 'its old key opens nothing'); await m.p.reload(); await m.says('It is on the PC'); await m.shot('phone-removed'); assert.equal(changes().at(-1).name, 'Green');
      await t.tap('Next'); await until('Blue', () => changes().at(-1).name === 'Blue', 20000); await until('on the tablet', async () => await t.now() === 'Blue table');
    });
    await step('the app is closed: nothing listens any more', async () => { await a.close(); await a.end(); await t.says('No connection'); await assert.rejects(phone({ ways: [{ address: `http://127.0.0.1:${port}/` }] }).call('GET', '/'), /ECONNREFUSED/); if (process.platform === 'win32') assert.equal(spawnSync('powershell', ['-NoProfile', '-Command', `@(Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue).Count`], { encoding: 'utf8', windowsHide: true }).stdout.trim(), '0'); });
    await step('at the next start it is shut', async () => { const n = JSON.parse(fs.readFileSync(at('pc', 'show.json'), 'utf8')); assert.equal(n.on, false); assert.equal(n.kept.devices.length, 1); a = await launch(at('pc')); await hear(); await a.button('Show…'); await wait(500); await assert.rejects(phone({ ways: [{ address: `http://127.0.0.1:${port}/` }] }).call('GET', '/')); await a.close(); await a.end(); assert.deepEqual([...a.errors, ...wrong], []); });
  } finally { await browser.close().catch(() => {}); }
};
const stats = l => { const s = [...l].sort((x, y) => x - y); return `${s[0]} to ${s.at(-1)} ms, half below ${s[s.length >> 1]}`; };

(async () => {
  if (PART) { Object.assign(process.env, { ARTLUX_IX_ENGINE: path.join(__dirname, 'app-engine.cjs'), IX_ENGINE_LOG: log, IX_ENGINE_FILMS: '80' }); try { await PARTS[PART](); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); console.log(`    ${PART}: ${done} steps, all true`); process.exit(0); } catch (e) { console.error(e); await killAll(); process.exit(1); } }
  const t = Date.now(); if (!process.argv.includes('--no-build')) build();
  // The parts have this build: one that goes with its walk would be gone for the others.
  const env = { ...process.env, IX_OUT: out }, only = arg('only')?.split(',') ?? Object.keys(PARTS), codes = [], next = [...only];
  const one = p => new Promise(res => { const c = spawn(process.execPath, [__filename, `--part=${p}`, '--no-build', ...process.argv.slice(2).filter(x => x.startsWith('--n='))], { env, stdio: 'inherit', windowsHide: true }); c.on('exit', code => res(code ?? 1)); });
  // Three at a time: with all of them at once the processor draws so slowly that the waits run out.
  await Promise.all([0, 1, 2].map(async () => { while (next.length) codes.push(await one(next.shift())); }));
  await killAll(); console.log(`\n${only.length} parts in ${((Date.now() - t) / 1000).toFixed(1)} s${codes.some(Boolean) ? ', NOT all true' : ', all true'}`); process.exit(codes.some(Boolean) ? 1 : 0);
})();
