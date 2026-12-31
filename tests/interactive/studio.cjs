// The studio in the real app, hidden: nodes that draw make their pictures in a page of their own. node tests/interactive/studio.cjs [--no-build]. IX_SHOTS=<folder> keeps pictures.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, until, wait, root } = require('./app-driver.cjs');
const began = Date.now(), tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-studio-'))), at = (...p) => path.join(tmp, ...p), dir = at('Piece');
let a = null, done = 0;
const shot = async name => { if (process.env.IX_SHOTS) await a.shot(path.join(process.env.IX_SHOTS, `${name}.png`)); };
async function step(name, f) { const t = Date.now(); try { await f(); } catch (e) { e.message = `${name}: ${e.message}`; if (a) { await Promise.race([shot('FAILED').catch(() => {}), wait(2000)]); console.error(a.errors, a.log()); } throw e; } done++; console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
/** The picture of the wall in the app: how much of it is blue, and where the middle of the blue is. */
const blue = () => a.page.evaluate(() => { const c = document.querySelector('[data-output="wall"] canvas.preview'); if (!c?.width) return null; const g = new OffscreenCanvas(160, 90).getContext('2d'); g.drawImage(c, 0, 0, 160, 90); const d = g.getImageData(0, 0, 160, 90).data; let n = 0, y = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 60 && d[i + 2] > d[i] * 1.5) { n++; y += (i >> 2) / 160; } return { n, y: n ? y / n : 0 }; });
const drawn = what => until(what, async () => { const b = await blue(); return b && b.n > 100 && b; }, 15000);
/* Without a table Outputs is docked from the start: it is asked for only when it is not there. */
const outputs = async () => { await wait(300); if (!await a.has('[data-output]')) await a.button('Outputs'); };
const moves = async what => { const one = await drawn(what); await until(`${what}, and it moves`, async () => { const b = await blue(); return b && b.n > 100 && (Math.abs(b.y - one.y) > 1.5 || Math.abs(b.n - one.n) > 40); }); };
const page = () => a.browser.targets().find(t => t.url() === 'app://studio/'), pid = () => a.main.run(`electron.webContents.getAllWebContents().find(c => c.getURL() === 'app://studio/')?.getOSProcessId() ?? 0`);

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const { saveProject } = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), { STARTERS } = await import(pathToFileURL(path.join(root, 'packages/ix-contracts/src/three.ts')));
  const write = (code, d = dir, more = {}) => { fs.mkdirSync(d, { recursive: true }); for (const [f, text] of Object.entries(saveProject({ format: 1, name: 'Piece', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, ...more } },
    root: { nodes: { ...(code && { box: { use: 'artlux/three@1', at: [0, 0], set: { Space: '3D', Code: code, Pins: STARTERS['3D'].pins, Width: 1280, Height: 720 } } }), wall: { use: 'artlux/screen@1', at: [400, 0], set: { Output: 'wall' } } }, wires: code ? [{ from: ['box', 'Picture'], to: ['wall', 'Picture'] }] : [] } }))) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), text); } };
  write(STARTERS['3D'].code); write(null, at('Empty')); write(STARTERS['3D'].code.replace('const seconds', 'for (;;);\n          const seconds'), at('Endless'), /* A table keeps the docked page on the table, so the wall is not in view when the project opens. */ { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } });
  const saved = () => fs.readdirSync(dir, { recursive: true }).map(String).filter(f => /\.(json|js)$/.test(f)).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  /** The caret behind this text. */
  const find = async text => { await a.page.evaluate(t => { const w = document.createTreeWalker(document.querySelector('.cm-content'), NodeFilter.SHOW_TEXT), l = [...document.querySelectorAll('.cm-line')].find(x => x.textContent.includes(t)); let left = l.textContent.indexOf(t) + t.length; w.currentNode = l; for (let n = w.nextNode(); n; n = w.nextNode()) { if (left <= n.length) { document.querySelector('.cm-content').focus(); getSelection().collapse(n, left); return; } left -= n.length; } }, text); await wait(80); };
  const log = at('engine.log'); Object.assign(process.env, { ARTLUX_IX_ENGINE: path.join(__dirname, 'app-engine.cjs'), IX_ENGINE_LOG: log });
  a = await launch(at('profile'), [dir]); await a.titled(/Piece - /); await a.see('.rail'); await outputs(); await a.see('[data-output="wall"] canvas.preview');

  await step('code that draws a box: its picture is on the wall, and it moves', async () => { await moves('the box'); await shot('s1-box'); assert.equal(a.main && await a.main.run(`electron.BrowserWindow.getAllWindows().filter(w => w.isVisible()).length`), 0); });
  await step('its page has a process of its own, and no way out: no Node, no network, no other page', async () => {
    const own = await pid(), app = await a.main.run(`electron.webContents.getAllWebContents().find(c => c.getURL().includes('index.html')).getOSProcessId()`); assert.ok(own > 0 && own !== app);
    const p = await page().page(), r = await p.evaluate(async () => { const no = async f => { try { await f(); return 'open'; } catch { return 'shut'; } }; return { node: typeof process + typeof require + typeof window.ix, net: await no(() => fetch('http://127.0.0.1:9229/')), app: await no(() => fetch('app://interactive/index.html')), project: await no(() => fetch('app://project/1/assets/x.png')), other: String(window.open('app://interactive/index.html')) }; });
    assert.deepEqual(r, { node: 'undefinedundefinedundefined', net: 'shut', app: 'shut', project: 'shut', other: 'null' });
  });
  await step('on a screen of the room: each paint goes to the engine as a texture, and none without a screen', async () => {
    const heard = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []), images = () => heard().filter(m => m.type === 'scene' && m.n);
    await a.page.click('[data-output="wall"] .t-window, [data-output="wall"] [aria-label="A window of its own"]');
    const some = await until('images', () => images().length > 40 && images(), 20000), x = some.at(-1); assert.deepEqual(x.of.map(({ key, w, h }) => [/^0\/box$/.test(key), w, h]), [[true, 1280, 720]]); assert.match(x.handle, /^0x[0-9a-f]+$/); assert.equal(x.pid, a.pid);
    const size = await a.main.run(`electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === 'app://studio/').getContentSize()`); assert.ok(size[0] >= 1280 && size[1] >= 720, String(size));
    const n = images().length, t = Date.now(); await wait(2000); const rate = ((images().length - n) * 1000) / (Date.now() - t); console.log(`    ${rate.toFixed(0)} images/s to the engine`); assert.ok(rate > 25);
    await a.page.click('[data-output="wall"] [aria-pressed="true"]'); await until('no picture any more', async () => { const k = images().length; await wait(400); return images().length === k; }, 20000);
  });
  await step('its code is opened: the picture stands beside it, a fault is said at its line, and the last good one goes on', async () => {
    await a.button('Canvas'); const node = '.cv .n[data-n="box"]'; await a.see(node); await a.page.click(`${node} > .h .nm`, { count: 2 }); await a.see('.cm-content'); await until('the picture beside the code', () => a.has('.code-look canvas'));
    await a.page.click('.cm-content'); await a.page.keyboard.down('Control'); await a.page.keyboard.press('End'); await a.page.keyboard.up('Control'); await a.page.keyboard.type('\n}} oops('); await until('said', async () => /Line \d+/.test(await a.text('.code-area'))); await wait(300); await shot('c1-bad');
    assert.equal(await a.page.evaluate(() => getComputedStyle(document.querySelector('.code-area')).overflow !== '' && document.documentElement.scrollWidth <= innerWidth), true, 'the page keeps to its place');
    // Back to a good one, with another size: seen at once.
    for (let i = 0; i < 9; i++) await a.page.keyboard.press('Backspace'); await a.page.keyboard.press('Delete'); await until('good again', async () => !/Line \d+/.test(await a.text('.code-area')));
    await outputs(); await moves('the box after its code was wrong');
  });
  await step('its code: a number is changed, and the picture beside it changes', async () => {
    await a.button('Canvas'); if (!await a.has('.cm-content')) { const node = '.cv .n[data-n="box"]'; await a.see(node); await a.page.click(`${node} > .h .nm`, { count: 2 }); await a.see('.cm-content'); }
    const wide = () => a.page.evaluate(() => { const c = document.querySelector('.code-look canvas'); if (!c?.width) return 0; const g = new OffscreenCanvas(160, 90).getContext('2d'); g.drawImage(c, 0, 0, 160, 90); const d = g.getImageData(0, 0, 160, 90).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 60) n++; return n; });
    const before = await until('the picture', wide, 15000); await find('BoxGeometry(1'); await a.page.keyboard.press('Backspace'); await a.page.keyboard.type('4');
    await until('a wide box', async () => await wide() > before * 2, 15000); await until('it is in use', async () => /In use/.test(await a.text('.k-state'))); await shot('c2-wide'); await a.menu('save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); assert.ok(saved().includes('BoxGeometry(4,'));
  });
  await step('closed with code that cannot run: the piece keeps the last good one, and the text is there again', async () => {
    await find('BoxGeometry(4,'); await a.page.keyboard.press('ArrowRight'); await a.page.keyboard.type(' unfinished ('); await until('not in use', async () => /Not in use yet/.test(await a.text('.k-state'))); await a.menu('save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved'); assert.ok(!saved().includes('unfinished'));
    // Another project in between: then what the window itself keeps is gone.
    await a.folder(at('Empty')); await a.menu('open'); await until('the other one', async () => !page() && !await a.has('.cm-content') && await a.has('[data-n="wall"]') && !await a.has('[data-n="box"]'), 15000); await wait(500); await a.folder(dir); await a.menu('open'); await until('back', () => !!page(), 15000); const again = async () => { await a.button('Canvas'); const node = '.cv .n[data-n="box"]'; await until('the node or its code', async () => await a.has(node) || await a.has('.cm-content')); if (!await a.has('.cm-content')) await a.page.click(`${node} > .h .nm`, { count: 2 }); await until('the text', async () => /unfinished \(/.test(await a.text('.cm-content') ?? '')); };
    await again(); await shot('c3-draft'); await a.close(); await a.end(); a = await launch(at('profile'), [dir]); await a.titled(/Piece - /); await a.see('.rail'); await again(); assert.match(await a.text('.code-area'), /is not in use yet/i); await a.button('Show what is in use'); await until('the good one', async () => !/unfinished/.test(await a.text('.cm-content')));
    await outputs(); await a.see('[data-output="wall"] canvas.preview'); await moves('the box, wide'); await a.menu('save'); await wait(300);
  });
  await step('its process dies: the picture comes back by itself', async () => { const was = await pid(); process.kill(was); await until('another process', async () => { const p = await pid().catch(() => 0); return p > 0 && p !== was; }); await wait(1600); await moves('the box again'); });
  /** Its process ends, once it has drawn something. */
  const kills = async () => { const p = await until('a page', pid, 8000); await wait(1200); process.kill(p); await until('it is gone', async () => (await pid().catch(() => p)) !== p); };
  await step('it dies again and again: the only code that runs is set aside and that is said, and another text brings the picture back', async () => {
    const said = async () => /stopped each time while this code ran/.test(await a.page.evaluate(() => document.body.innerText)); for (let k = 0; k < 8 && !await said(); k++) { await kills(); await wait(300); }
    await until('said', said); await shot('s3-aside'); assert.equal(await a.has('.trouble'), false); await a.see('.cm-content'); await find('The camera is yours.'); await a.page.keyboard.type(' Again.'); await moves('the box, with another text'); await a.menu('save'); await until('Saved', async () => (await a.text('.saved')) === 'Saved');
  });
  await step('a project that draws nothing has no such page', async () => { await a.button('Canvas'); await a.folder(at('Empty')); await a.menu('open'); await until('no page', async () => !page() && await a.has('[data-n="wall"]') && !await a.has('[data-n="box"]'), 15000); await wait(1000); assert.ok(!page()); });
  await step('a loop without an end: the page is ended, the app goes on, and it is said', async () => {
    await a.folder(at('Endless')); await a.menu('open'); await until('the page', () => page(), 15000); assert.equal((await a.page.$$('[data-output]')).length, 0); await wait(1000); assert.ok(!/died: crashed/.test(a.log()), 'what nobody sees does not run'); await a.button('Outputs'); const first = await pid(); await until('ended and begun again', async () => { const p = await pid().catch(() => 0); return p > 0 && p !== first; }, 15000);
    const t = Date.now(); assert.equal(await a.page.evaluate(() => 1 + 1), 2); { const ms = Date.now() - t; assert.ok(ms < (process.env.IX_CARD === '1' ? 500 : 2500), `${ms} ms`); }
    await until('it is set aside and said', async () => /never ends|set aside|stopped/i.test(await a.page.evaluate(() => document.body.innerText)), 20000); await shot('s2-endless');
  });
  await a.close(); await a.end(); const bad = a.errors.filter(e => !/studio/.test(e)); assert.deepEqual(bad, []);
  // From the start page. What a renderer shows stands on its node, although there is no screen.
  a = await launch(at('fresh')); await a.see('.templates');
  for (const [name, id] of [['2D poster', 'renderer'], ['Shader chain', 'glow'], ['3D scene', 'renderer']]) await step(`the template ${name} moves at once, and its last node shows it`, async () => {
    if (await a.has('.rail')) { await a.close(); await a.button('Do not save'); await a.end(); a = await launch(at(`fresh${id}${done}`)); await a.see('.templates'); }
    await a.page.evaluate(t => [...document.querySelectorAll('.templates button')].find(b => b.textContent.startsWith(t)).click(), name); await a.titled(/Untitled/); await a.see(`[data-n="${id}"]`);
    const look = () => a.page.evaluate(i => { const c = document.querySelector('.viewer canvas') ?? document.querySelector(`[data-n="${i}"] canvas`); if (!c?.width) return null; const g = new OffscreenCanvas(64, 64).getContext('2d'); g.drawImage(c, 0, 0, 64, 64); return [...g.getImageData(0, 0, 64, 64).data]; }, id);
    const one = await until('a picture', async () => { const d = await look(); return d && new Set(d).size > 40 && d; }, 20000);
    await until('it moves', async () => { const d = await look(); return d.reduce((n, v, i) => n + (Math.abs(v - one[i]) > 12), 0) > 200; }); await shot(`t-${name.slice(0, 2)}`);
    if (name === '3D scene') { // With the camera of the patch: the lines of the ground are the only thing that changes in the dark above the horizon.
      const top = async () => (await look()).slice(64 * 4 * 9, 64 * 4 * 14).reduce((s, v, i) => s + (i % 4 < 3 ? v : 0), 0), before = await top();
      await a.page.evaluate(() => document.querySelector('.viewer [aria-label^="Axis and grid"], .viewer [title^="Axis and grid"]')?.click()); await until('the grid is seen, with the camera of the patch', async () => await top() > before * 1.05); await shot('t-grid');
    }
    assert.deepEqual(a.errors, []); assert.doesNotMatch(await a.page.evaluate(() => document.body.innerText), /To look at/);
  });
  await step('no code of anybody runs, and it dies three times in a minute: it waits for a hand, the work stays, and one click brings it back', async () => {
    const look = () => a.page.evaluate(() => { const c = document.querySelector('.viewer canvas'); if (!c?.width) return ''; const g = new OffscreenCanvas(32, 32).getContext('2d'); g.drawImage(c, 0, 0, 32, 32); return g.getImageData(0, 0, 32, 32).data.join(); });
    for (let k = 0; k < 8 && !await a.has('.trouble'); k++) await kills();
    await a.see('.trouble'); assert.match(await a.text('.trouble'), /Nothing is drawn now/); await shot('s3-rests'); await wait(6000); const p = await pid(); await wait(1000); assert.equal(await pid(), p); assert.ok(await a.has('.trouble'), 'it does not begin by itself');
    await a.button('Start again'); await until('it is begun', async () => !await a.has('.trouble')); const one = await look(); await until('it moves', async () => (await look()) !== one);
  });
  await step('a tap in the large picture is a finger there', async () => {
    await a.button('Learn'); const sel = '[data-help="artlux/touch-2d@1"]'; await a.see(sel); await a.page.evaluate(s => document.querySelector(s).click(), sel); await a.see('.helpbox .viewer canvas');
    const middle = () => a.page.evaluate(() => { const c = document.querySelector('.helpbox .viewer canvas'); if (!c?.width) return null; const g = new OffscreenCanvas(3, 3).getContext('2d'); g.drawImage(c, 0, 0, 3, 3); return [...g.getImageData(1, 1, 1, 1).data]; });
    const cold = await until('a cold card', async () => { const m = await middle(); return m && m[2] > m[0] + 20 && m; }, 15000); await wait(500); assert.deepEqual(await middle(), cold, 'nobody has touched it'); const [x, y] = await a.center('.helpbox .viewer canvas');
    await a.page.mouse.click(x, y); await until('warm', async () => { const m = await middle(); return m[0] > cold[0] + 40; }); await shot('t-tap'); await until('cold again', async () => { const m = await middle(); return Math.abs(m[0] - cold[0]) < 6; });
    // A hand that moves the picture is no finger.
    await a.page.mouse.move(x, y); await a.page.mouse.down(); await a.page.mouse.move(x + 60, y, { steps: 4 }); await a.page.mouse.up(); await wait(700); const m = await middle(); assert.ok(m[0] < cold[0] + 40, String(m));
  });
  await step('the help has Mapping too: a corner bends its picture, one step back, and nothing goes to a real screen', async () => {
    await a.page.evaluate(() => { document.querySelector('.helpbox .help-head [aria-label="Close"], .helpbox [title="Close"]')?.click(); }); await wait(200); if (!await a.has('.help-list')) await a.button('Learn'); await a.see('.help-list');
    await a.page.evaluate(() => { [...document.querySelectorAll('.help-list .lessons button')].find(b => /A film on a screen/.test(b.textContent)).click(); }); const door = '.helpbox [data-output] [aria-label="Slices and mapping"]', wall = '.helpbox .map-page'; await a.see(door); await a.page.click(door); await a.see(wall); const corner = `${wall} .m-wall [aria-label="Top left"]`;
    // `null`: no such button. The test pictures are there, and off: they are for a projector.
    const off = t => a.page.evaluate((w, t) => [...document.querySelectorAll(`${w} button`)].find(b => b.textContent.trim() === t)?.disabled ?? null, wall, t), tab = t => a.page.evaluate((w, t) => { [...document.querySelectorAll(`${w} [role=tab]`)].find(b => b.textContent.trim() === t).click(); }, wall, t);
    await tab('Shape'); await a.see(corner); assert.equal(await off('Identify'), null); await tab('Aim'); await until('no test goes out', async () => await off('Grid') === true); await tab('Shape'); await a.see(corner); await wait(200);
    const [x, y] = await a.center(corner), at = async () => (await a.center(corner))[0]; await a.page.mouse.move(x, y); await a.page.mouse.down(); await a.page.mouse.move(x + 40, y + 25, { steps: 5 }); await a.page.mouse.up(); await until('the corner is where the hand left it', async () => Math.abs(await at() - x - 40) < 3); await wait(200); await shot('u-help-map');
    await a.page.keyboard.down('Control'); await a.page.keyboard.press('z'); await a.page.keyboard.up('Control'); await until('one step back', async () => Math.abs(await at() - x) < 2);
  });
  await a.kill(); a = null;
  console.log(`${done} steps, ${((Date.now() - began) / 1000).toFixed(0)} s`);
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
