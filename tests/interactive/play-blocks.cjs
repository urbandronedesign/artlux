// The games of the library as an author takes them, in the real app, hidden: a double click on the card, a table or a folder chosen in the Inspector, and then played with presses on the table, to the end.
//   node tests/interactive/play-blocks.cjs [--no-build] [quiz pairs place scores]. IX_SHOTS=<folder> keeps pictures. IX_CARD=1: on the card; else the processor draws, and the times are not those of a real show.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-play-'))), only = process.argv.slice(2).filter(x => !x.startsWith('--')), WIDE = 1000 * 16 / 9;
let a = null, dir = '', it = '', gives = '', done = 0;
const shot = async name => { if (process.env.IX_SHOTS) { fs.mkdirSync(process.env.IX_SHOTS, { recursive: true }); await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); } };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log().slice(-1500)); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** What the Inspector says of a pin, now. */
const now = pin => a.page.evaluate(p => [...document.querySelectorAll('.insp .row')].filter(r => r.querySelector('.k')?.textContent === p && r.querySelector('.now')).at(-1)?.querySelector('.now').textContent ?? null, pin);
/** All that the page of the drawings was told: it says what is drawn, and where. */
const seen = () => a.page.evaluate(() => Object.values(JSON.parse(JSON.stringify(window.seen))));
const texts = async () => (await seen()).flatMap(x => [x.Text].flat()).filter(x => typeof x === 'string');
/** A place in the picture, in units from its middle, on the table in the app. */
const onGlass = async ([x, y]) => { const r = await a.page.evaluate(() => { const r = document.querySelector('[data-output="table"] .glass').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); return [r[0] + (x / WIDE + 0.5) * r[2], r[1] + (y / 1000 + 0.5) * r[3]]; };
const tap = async p => { const [x, y] = await onGlass(p), m = a.page.mouse; await m.move(x, y); await m.down(); await wait(120); await m.up(); };
/** The colour there, as the window of the screen shows it. */
const colour = ([x, y]) => a.page.evaluate((x, y) => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(1, 1).getContext('2d'); g.drawImage(c, Math.round((x + 0.5) * c.width), Math.round((y + 0.5) * c.height), 1, 1, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); }, x / WIDE, y / 1000);
/** Images in a row: how long between two of them, in the app and where it is drawn. */
const frames = async () => { const all = [['app', a.page]]; for (const p of await a.browser.pages()) if (p.url().startsWith('app://studio/')) all.push(['drawing', p]);
  for (const [, p] of all) await p.evaluate(() => { cancelAnimationFrame(window.ticking); const l = window.ticks = []; let was = performance.now(); const f = t => { l.push(t - was); was = t; window.ticking = requestAnimationFrame(f); }; window.ticking = requestAnimationFrame(f); });
  return async () => { const said = []; for (const [name, p] of all) { const l = (await p.evaluate(() => { cancelAnimationFrame(window.ticking); return window.ticks.slice(1); })).sort((x, y) => x - y), at = k => (l[Math.min(l.length - 1, Math.floor(l.length * k))] ?? 0).toFixed(1); said.push(`${name}: ${l.length} images, middle ${at(0.5)} ms, 99 of 100 below ${at(0.99)}, longest ${at(1)}`); } return said.join('; '); }; };

/** As an author wires it: pulled from pin to pin. */
const wire = async (from, gives, to, takes) => { const pin = (side, n, p) => `.r.${side}[data-node="${n}"][data-pin="${p}"] .s`, p = await a.center(pin('o', from, gives)), q = await a.center(pin('i', to, takes)); await a.drag(pin('o', from, gives), q[0] - p[0], q[1] - p[1]); };
/** A project with a screen and a table, and the block out of the Library: by a double click, with its Wall also on the table. */
async function take(id, files = {}, also = {}) {
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts')));
  dir = path.join(tmp, id); fs.mkdirSync(path.join(dir, 'assets'), { recursive: true }); for (const [f, d] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'assets', f), d);
  for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Games', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 934 } } }, root: { nodes: { wall: { use: 'artlux/screen@1', at: [700, 0], set: { Output: 'wall' } }, table: { use: 'artlux/table@1', at: [700, 300], set: { Output: 'table' } }, ...also }, wires: [] } }))) fs.writeFileSync(path.join(dir, f), text);
  a = await launch(path.join(tmp, `profile-${id}`), [dir]); await a.titled(/Games - /); await a.see('.rail');
  await a.page.evaluate(() => { const seen = window.seen = {}, post = MessagePort.prototype.postMessage; MessagePort.prototype.postMessage = function (m, ...r) { if (m?.kind === 'image' && m.changed) for (const c of m.changed) Object.assign(seen[String(c.key ?? `${c.run}/${c.node}`)] ??= { use: c.use }, c.in); return post.call(this, m, ...r); }; });
  // It may open by itself, a moment later: the key would then close it.
  await wait(600); if (!await a.has('.lib')) { await a.page.click('.cv'); await a.page.keyboard.press('b'); } await a.see('.lib'); await a.page.evaluate(() => [...document.querySelectorAll('.lib [role=tab]')].find(b => b.textContent === 'ArtLux').click());
  const nodes = () => a.page.evaluate(() => [...document.querySelectorAll('.cv .n[data-n]')].map(n => n.dataset.n)), card = await until(`the card of ${id}`, () => a.page.evaluate(id => [...document.querySelectorAll('.lib .card')].find(c => c.dataset.key.endsWith(`/${id}`))?.dataset.key, id)), had = await nodes();
  await a.page.evaluate(k => document.querySelector(`.lib .card[data-key="${k}"]`).scrollIntoView({ block: 'center' }), card); await wait(200); await a.page.click(`.lib .card[data-key="${card}"]`, { count: 2 }); await until('its node', async () => (await nodes()).length > had.length); await wait(300);
  // The Library puts a Logic beside it: the Wall comes out of there.
  it = await a.page.evaluate(had => [...document.querySelectorAll('.cv .n[data-n]')].find(n => !had.includes(n.dataset.n) && !n.querySelector('[data-state]')).dataset.n, had);
  await a.lean(); await a.button('Outputs'); await a.page.click('.to-dock').catch(() => {}); await a.see('[data-output="table"] .glass'); await a.see('[data-output="wall"] canvas.preview'); await a.button('Fit'); await wait(400);
  gives = await a.page.evaluate(() => [...document.querySelectorAll('.cv .r.o[data-pin="Wall"]')].at(-1).dataset.node); await wire(gives, 'Wall', 'table', 'Background');
  await a.page.click(`.cv .n[data-n="${it}"] > .h .nm`); await a.see('.insp');
}
/** The Logic says what the block in its state gives. */
const logic = async () => { await a.page.click(`.cv .n[data-n="${gives}"] > .h .nm`); await until('its outputs', async () => (await now('State')) !== null); };
const choose = async (label, file) => { await a.page.click(`.insp button.file[aria-label="${label}"]`); await a.see(`.files [data-file="${file}"]`); await shot(`choose-${label.toLowerCase()}`); await a.page.click(`.files [data-file="${file}"]`); };
const leave = async () => { assert.deepEqual(a.errors, []); assert.equal(await a.main.run('electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length'), 0); a.child.kill(); await a.ended; a = null; };

const GAMES = {
  async quiz() {
    const rows = [['Which one is a colour?', 'Stone', 'Blue', 'Rain', 'B'], ['Which one can fly?', 'Swift', 'Mole', 'Trout', 'Swift'], ['Which one is a number?', 'Leaf', 'Road', 'Seven', '3']], csv = `\uFEFFQuestion,A,B,C,Right,Why\r\n${rows.map(r => `${r.join(',')},Because.`).join('\r\n')}\r\n`;
    await step('Quiz from a table: from the Library, and it says what it needs', async () => { await take('quiz-from-table', { 'our questions.csv': csv }); await until('it asks for a table', async () => (await texts()).some(t => /No questions yet/.test(t)), 15000); await shot('quiz-1-no-table'); });
    await step('the table is chosen, and all its questions are answered with a finger on the table', async () => {
      await choose('Table', 'assets/our questions.csv'); await logic(); const had = [];
      for (let i = 0; i < 3; i++) {
        const row = await until(`question ${i + 1}`, async () => { const all = await texts(); return rows.find(r => all.includes(r[0]) && !had.includes(r[0])); }, 20000); had.push(row[0]); await wait(1500);
        const right = row.indexOf(row[4], 1) >= 1 && row.indexOf(row[4], 1) < 4 ? row.indexOf(row[4], 1) : { B: 2, 3: 3 }[row[4]], at = (await seen()).find(x => Array.isArray(x.At) && x.At.length === 3 && x.Width !== undefined).At;
        // In the middle, so on the letters. The second one wrongly: then the score is 2.
        if (process.env.IX_SAY) console.log(row, right, JSON.stringify((await seen()).filter(x => Array.isArray(x.At)).map(x => [x.use, x.At, x.Width, x.Text])));
        const p = at[(i === 1 ? right % 3 : right - 1)]; await tap([p.x, p.y]); const score = [1, 1, 2][i]; await until(`the score ${score}`, async () => Number(await now('Score')) === score); await wait(700); if (i < 2) await shot(`quiz-${i + 2}-answered`);
      }
      await until('the result', async () => (await texts()).includes('Thank you for playing'), 20000); await wait(1500); await shot('quiz-4-result'); assert.equal(Number(await now('Score')), 2);
    });
  },
  async pairs() {
    const COLOURS = [[200, 40, 40], [40, 170, 60], [50, 80, 210], [210, 180, 40], [160, 60, 180], [40, 170, 190]], near = c => COLOURS.findIndex(k => k.every((v, i) => Math.abs(v - c[i]) < 34)); let cards = [];
    await step('Pairs: from the Library, with cards of its own', async () => { await take('pairs'); cards = await until('12 cards', async () => (await seen()).find(x => Array.isArray(x.At) && x.At.length === 12)?.At, 15000); await wait(1000); await shot('pairs-1-own'); });
    await step('a folder of photos, four of them 4800 by 3200', async () => {
      // Real JPEG with a grain, as from a camera: a flat colour would be read in no time.
      const at = path.join(dir, 'assets/photos'); fs.mkdirSync(at); let bytes = 0;
      for (const [i, c] of COLOURS.entries()) { const [w, h] = i < 4 ? [4800, 3200] : [1200, 800], b64 = await a.page.evaluate(async (c, w, h) => {
        const v = new OffscreenCanvas(w, h), g = v.getContext('2d'), s = new OffscreenCanvas(512, 512), q = s.getContext('2d'), d = q.createImageData(512, 512); for (let i = 0; i < d.data.length; i += 4) { const r = (Math.random() - 0.5) * 24; for (const k of [0, 1, 2]) d.data[i + k] = c[k] + r; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); g.fillStyle = g.createPattern(s, 'repeat'); g.fillRect(0, 0, w, h);
        const u = new Uint8Array(await (await v.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 30000) t += String.fromCharCode(...u.subarray(i, i + 30000)); return btoa(t); }, c, w, h); const b = Buffer.from(b64, 'base64'); bytes += b.length; fs.writeFileSync(path.join(at, `photo ${i + 1}.jpg`), b); }
      const stop = await frames(); await wait(2000); console.log(`    before, 2 s: ${await stop()}`); const load = await frames(); await choose('Folder', 'assets/photos'); await wait(6000); await logic(); console.log(`    the folder is chosen and read (${(bytes / 1e6).toFixed(0)} MB), 6 s: ${await load()}`);
    });
    await step('all pairs are found with a finger on the table, by looking at the photos', async () => {
      const know = cards.map(() => -1), gone = new Set(), stop = await frames(), found = async () => Number(await now('Found')); let turns = 0;
      const turn = async k => { const p = [cards[k].x, cards[k].y]; await tap(p); know[k] = await until(`the photo of card ${k + 1}`, async () => { const c = await colour(p), n = c ? near(c) : -1; return n >= 0 && [n]; }, 6000).then(x => x[0]); return know[k]; };
      while (gone.size < cards.length) {
        assert.ok(++turns < 40, 'too many turns'); const free = cards.map((_, k) => k).filter(k => !gone.has(k)), two = free.flatMap(k => free.filter(j => j > k && know[k] >= 0 && know[k] === know[j]).map(j => [k, j]))[0];
        const first = two?.[0] ?? free.find(k => know[k] < 0), one = await turn(first), second = two?.[1] ?? free.find(k => k !== first && know[k] === one) ?? free.find(k => k !== first && know[k] < 0), other = await turn(second);
        if (turns === 1) await shot('pairs-2-two-open');
        if (one === other) { gone.add(first); gone.add(second); await until(`${gone.size / 2} pairs`, async () => await found() === gone.size / 2); /* For so long no third card opens. */ await wait(1000); if (gone.size === 6) { await wait(500); await shot('pairs-3-middle'); } } else await until('both are closed', async () => near(await colour([cards[first].x, cards[first].y])) < 0 && near(await colour([cards[second].x, cards[second].y])) < 0, 8000);
        await wait(300);
      }
      console.log(`    played in ${turns} turns: ${await stop()}`); await wait(2500); await shot('pairs-4-end'); assert.equal(await found(), 6);
    });
  },
  async place() {
    await step('Into the right place: from the Library', async () => { await take('into-place'); await until('its things', async () => (await texts()).includes('Whale'), 15000); await wait(1200); await logic(); await shot('place-1-start'); });
    await step('nine things are pulled to their places, two of them at the same time', async () => {
      const THERE = [['Whale', 'Crab', 'Shark'], ['Fox', 'Snail', 'Deer'], ['Owl', 'Bee', 'Bat']], all = await seen(), names = THERE.flat(), things = Object.fromEntries(names.map(t => { const x = all.find(x => [x.Text].flat().includes(t)), i = [x.Text].flat().indexOf(t), p = [x.At].flat()[[x.At].flat().length > 1 ? i : 0]; return [t, [p.x, p.y]]; }));
      const places = all.find(x => [x.Text].flat().includes('Water')), titles = [places.At].flat(), c = await a.page.createCDPSession(), send = async (type, l) => { const touchPoints = []; for (const [id, p] of l) { const [x, y] = await onGlass(p); touchPoints.push({ id, x, y }); } await c.send('Input.dispatchTouchEvent', { type, touchPoints }); };
      if (process.env.IX_SAY) console.log(JSON.stringify({ things, titles }));
      const to = t => { const k = THERE.findIndex(l => l.includes(t)); return [titles[k].x, [-310, -190, -70][THERE[k].indexOf(t)]]; }, way = (t, k) => things[t].map((v, i) => v + (to(t)[i] - v) * k);
      await send('touchStart', [[1, things.Whale], [2, things.Owl]]); for (let k = 1; k <= 20; k++) { await send('touchMove', [[1, way('Whale', k / 20)], [2, way('Owl', k / 20)]]); await wait(16); } await wait(150); await send('touchEnd', []); await until('two are right', async () => Number(await now('Right')) === 2); await shot('place-2-two');
      // One into the wrong place first: it does not count.
      const drag = async (p, q) => { const [x, y] = await onGlass(p), [u, v] = await onGlass(q), m = a.page.mouse; await m.move(x, y); await m.down(); await wait(80); await m.move(u, v, { steps: 15 }); await wait(120); await m.up(); await wait(200); };
      await drag(things.Fox, to('Crab')); await wait(400); assert.equal(Number(await now('Right')), 2); await drag(to('Crab'), to('Fox')); await until('three', async () => Number(await now('Right')) === 3); let n = 3;
      for (const t of names.filter(t => !['Whale', 'Owl', 'Fox'].includes(t))) { await drag(things[t], to(t)); n++; if (n < 9) await until(`${n} are right`, async () => Number(await now('Right')) === n); if (n === 6) await shot('place-3-middle'); }
      await until('the end', async () => (await texts()).includes('All in place'), 10000); await wait(1500); await shot('place-4-end');
    });
  },
  async scores() {
    await step('Scores: from the Library, and each tap on the table is a point for Team B', async () => {
      await take('scores', {}, { taps: { use: 'artlux/touches@1', at: [-400, 0] } }); await wire('taps', 'Tapped', it, 'Point 2'); await until('two teams', async () => (await texts()).includes('Team B'), 15000); await logic(); for (let i = 1; i <= 3; i++) { await tap([-400 + 300 * i, 300]); await until(`${i} points`, async () => (await texts()).includes(String(i))); await wait(300); }
      assert.equal(await now('Leader'), 'Team B'); await wait(1200); await shot('scores-1-three');
    });
  },
};
(async () => {
  if (!process.argv.includes('--no-build')) build();
  for (const [id, play] of Object.entries(GAMES)) if (!only.length || only.includes(id)) { await play(); await leave(); }
  console.log(`${done} steps`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(process.exitCode ?? 0); });
