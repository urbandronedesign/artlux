// The editor with a real mouse and real keys, in a browser that nobody sees. `node test/walk.cjs [folder for pictures] [several]`.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const { start, open, wait } = require('./browser.cjs');
const out = process.argv[2], part = process.argv[3]; if (out) fs.mkdirSync(out, { recursive: true });
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

(async () => {
  const b = await start(); let n = 0;
  const step = async (name, f) => { await f(); console.log(`ok  ${++n} ${name}`); };
  try {
    if (part !== 'several') for (const [w, h] of [[1440, 900], [1920, 1080]]) {
      const p = await open(b, w, h, '?still'), shot = name => out && p.shot(path.join(out, `map-${w}-${name}.png`));
      const m = () => p.demo('d => d.mapping'), light = () => p.page.evaluate(() => { const r = document.querySelector('.ixm .m-light').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
      const on = async (u, v) => { const r = await light(); return [r.x + u * r.w, r.y + v * r.h]; };
      const pt = i => `.ixm .m-pt:nth-of-type(${i + 1})`, tab = t => p.click(`.ixm .m-tabs button[aria-label=${t}]`), tool = t => p.click(`.ixm .m-now .m-bt[title="${t}"]`);
      await step(`${w}: untouched, nothing is written`, async () => { assert.equal(await m(), undefined ?? null ?? undefined); assert.equal(await p.count('.m-pt'), 4); await shot('0-flat'); });
      await step('a drag of a corner: seen at each step, one undo', async () => {
        const mid = await p.drag(pt(0), await on(0.12, 0.09), async () => ({ calls: await p.demo('d => d.calls'), m: await m() }));
        assert.ok(mid.calls > 4, 'it goes out while the button is down'); near(mid.m.cornerPin.tl[0], 0.12, 0.004, 'x'); near(mid.m.cornerPin.tl[1], 0.09, 0.004, 'y');
        assert.equal(await p.demo('d => d.steps.length'), 1);
        await p.key('z', 'Control'); assert.ok(!(await m()));
        await p.drag(pt(0), await on(0.12, 0.09)); await p.drag(pt(1), await on(0.93, 0.03)); await p.drag(pt(2), await on(0.97, 0.94)); await p.drag(pt(3), await on(0.04, 0.86)); assert.equal(await p.demo('d => d.steps.length'), 4);
        await shot('1-corners');
      });
      await step('arrows: 1 px, 10 px, a tenth; together one undo', async () => {
        const was = (await m()).cornerPin.bl, steps = await p.demo('d => d.steps.length'); await p.click(pt(3));
        const now = (await m()).cornerPin.bl; near(now[0], was[0], 1e-9, 'a click moves nothing');
        await p.key('ArrowRight'); await p.key('ArrowRight', 'Shift'); await p.key('ArrowRight', 'Alt'); near(((await m()).cornerPin.bl[0] - was[0]) * 1920, 11.1, 1e-6, 'right'); await p.key('ArrowUp'); near(((await m()).cornerPin.bl[1] - was[1]) * 1080, -1, 1e-6, 'up');
        assert.equal(await p.demo('d => d.steps.length'), steps + 1); assert.deepEqual(await p.demo('d => d.keys.filter(k => k.startsWith("Arrow"))'), [], 'the page hears no arrow');
      });
      await step('Escape in a drag brings the point back', async () => {
        const was = await m(), [x, y] = await p.at(pt(1)); await p.page.mouse.move(x, y); await p.page.mouse.down(); await p.page.mouse.move(x - 80, y + 60, { steps: 4 }); assert.notDeepEqual((await m()).cornerPin, was.cornerPin); await p.page.keyboard.press('Escape'); await p.page.mouse.move(x - 120, y + 90); await p.page.mouse.up(); await wait(60); assert.deepEqual(await m(), was);
      });
      await step('a number written', async () => { await p.click(pt(0)); await p.type('.m-now .m-num:nth-of-type(1) input', '200'); near((await m()).cornerPin.tl[0], 200 / 1920, 1e-9, 'X'); await p.type('.m-now .m-num:nth-of-type(1) input', 'nonsense'); near((await m()).cornerPin.tl[0], 200 / 1920, 1e-9, 'X stays'); });
      await step('a curve: 16 points, nothing jumps', async () => {
        const was = await m(); await tool('Curve'); assert.equal(await p.count('.m-pt'), 16); near((await m()).warp.points[0][0], was.cornerPin.tl[0], 1e-9, 'first point');
        await p.drag(pt(5), await on(0.42, 0.52)); await p.drag(pt(2), await on(0.66, 0.16)); await shot('2-curve');
      });
      await step('overlap: the edge follows the hand', async () => {
        await tab('Overlap'); const from = await p.at('.m-pull', 2); await p.drag('.m-pull[aria-label="right edge"]', [from[0] - (await light()).w * 0.2, from[1]]); const e = (await m()).softEdge; assert.ok(e.right > 0.15 && e.right < 0.3, String(e.right)); await p.type('.m-now .m-num:nth-of-type(1) input', '10'); near((await m()).softEdge.left, 0.1, 1e-9, 'left'); await tool('Show the overlap on the projector'); await p.page.waitForFunction(() => window.demo.test, { timeout: 15000 }); await wait(500); assert.equal(await p.demo('d => d.test.over'), 0.9); assert.equal(await p.count('.m-pull'), 4, 'the edges can still be taken'); await tool('Show the overlap on the projector'); await wait(100); await shot('3-overlap');
      });
      await step('a test picture that follows, and one that stands alone', async () => {
        await tab('Aim'); await tool('Grid'); await p.page.waitForFunction(() => window.demo.test, { timeout: 15000 }); await wait(400); let t = await p.demo('d => d.test && { over: d.test.over ?? null, png: d.test.png.length }'); assert.equal(t.over, null); assert.ok(t.png > 1000); assert.equal(await p.count('.m-pt'), 0); await shot('4-grid');
        assert.deepEqual(await p.page.evaluate(async () => { const i = await createImageBitmap(new Blob([window.demo.test.png])); return [i.width, i.height]; }), [1920, 1080], 'one pixel of it is one of the projector');
        await p.click('.ixm .m-tick input'); await wait(400); t = await p.demo('d => d.test && d.test.over'); assert.equal(t, 0.9); await shot('5-grid-follows');
        await tool('Identify'); assert.equal(await p.demo('d => d.blinks'), 1, 'the app lets it blink, as in its list'); assert.equal(await p.demo('d => d.test && d.test.over'), 0.9, 'the test picture stays');
        for (const t of ['Shape', 'Mask', 'Overlap', 'Match', 'Aim']) { await tab(t); assert.equal(await p.count('.m-lit'), 1, `one sees in ${t} that it is on`); }
        await tool('1:1'); await p.page.waitForFunction(() => window.demo.test, { timeout: 15000 }); await wait(300); assert.deepEqual(await p.page.evaluate(async () => { const i = await createImageBitmap(new Blob([window.demo.test.png])), c = new OffscreenCanvas(4, 2), x = c.getContext('2d'); x.drawImage(i, 0, 0); return [...x.getImageData(0, 0, 4, 2).data].filter((_, k) => k % 4 === 0); }), [255, 0, 255, 0, 0, 255, 0, 255], 'each pixel for itself');
        await tab('Shape'); await wait(80); assert.equal(await p.count('.m-pt'), 16, 'one came to change the shape'); await tab('Aim'); await tool('Greys'); await wait(300);
        await p.key('Escape'); await wait(80); assert.equal(await p.demo('d => d.test'), null, 'Escape takes it away'); await tool('Bars'); await wait(300); await shot('6-sign'); await p.click('.m-lit'); assert.equal(await p.demo('d => d.test'), null, 'and its sign too');
        await tool('White'); await wait(200); await p.demo('d => d.close()'); await wait(80); assert.equal(await p.demo('d => d.test'), null, 'and so does closing'); await p.demo('d => d.open()'); await p.page.waitForSelector('.ixm .m-pt'); await wait(100);
      });
      await step('match: gamma and colours', async () => { await tab('Match'); await p.type('.m-now .m-num:nth-of-type(1) input', '1.4'); await p.type('.m-now .m-three .m-num input', '80'); assert.equal((await m()).gamma, 1.4); near((await m()).colorGain[0], 0.8, 1e-9, 'red'); await shot('7-match'); await tool('Reset'); assert.equal((await m()).gamma, undefined); });
      await step('a calibration file', async () => { await tab('Shape'); await tool('Calibration file…'); await wait(80); assert.equal(await p.count('.m-pt'), 0); assert.match(await p.text('.m-now'), /Hall north/); await shot('8-file'); await tool('Remove'); await wait(80); assert.equal(await p.count('.m-pt'), 16); });
      await step('Reset, corners: nothing is left', async () => { await tool('Corners'); assert.equal(await p.count('.m-pt'), 4); const was = await m(); await tool('Reset'); assert.notDeepEqual(await m(), was); await p.key('z', 'Control'); assert.deepEqual(await m(), was, 'Reset can be undone'); await tool('Reset'); await tab('Overlap'); await tool('Reset'); assert.ok(!(await m()), JSON.stringify(await m())); });
      await step('a number that is half written, and another corner dragged: both stay', async () => {
        await tab('Shape'); await p.click(pt(0)); const n = await p.demo('d => d.steps.length'); await p.click('.m-now .m-num:nth-of-type(1) input'); await p.page.keyboard.down('Control'); await p.page.keyboard.press('a'); await p.page.keyboard.up('Control'); await p.page.keyboard.type('300'); await p.drag(pt(2), await on(0.9, 0.9));
        const c = (await m()).cornerPin; near(c.tl[0], 300 / 1920, 1e-9, 'the number'); near(c.br[0], 0.9, 0.004, 'the corner'); assert.equal(await p.demo('d => d.steps.length'), n + 2);
      });
      await step('Ctrl+Z after a number takes the mapping back; in the middle of writing only the text', async () => {
        await p.click(pt(0)); const was = await m(); await p.type('.m-now .m-num:nth-of-type(1) input', '500'); near((await m()).cornerPin.tl[0], 500 / 1920, 1e-9, 'written'); await p.key('z', 'Control'); assert.deepEqual(await m(), was); assert.equal(await p.page.evaluate(() => document.querySelector('.m-now .m-num input').value), '300');
        await p.click('.m-now .m-num:nth-of-type(1) input'); await p.page.keyboard.type('77'); await p.key('z', 'Control'); assert.deepEqual(await m(), was, 'half written: the document stays'); await p.key('Escape');
      });
      await step('a name pulled sideways, with a rest: one step; Escape takes it back', async () => {
        const n = await p.demo('d => d.steps.length'), was = await m(), [x, y] = await p.at('.m-now .m-num:nth-of-type(1) span'), M = p.page.mouse; await M.move(x, y); await M.down(); await M.move(x + 40, y, { steps: 4 }); await wait(1100); await M.move(x + 80, y, { steps: 4 }); await M.up(); await wait(80); assert.equal(await p.demo('d => d.steps.length'), n + 1); assert.ok((await m()).cornerPin.tl[0] > was.cornerPin.tl[0] + 0.01); await p.key('z', 'Control'); assert.deepEqual(await m(), was);
        await M.move(x, y); await M.down(); await M.move(x + 60, y, { steps: 4 }); assert.notDeepEqual(await m(), was); await p.page.keyboard.press('Escape'); await M.move(x + 90, y); await M.up(); await wait(80); assert.deepEqual(await m(), was);
      });
      await step('locked in the middle of a drag: it ends there', async () => {
        const [x, y] = await p.at(pt(1)), M = p.page.mouse; await M.move(x, y); await M.down(); await M.move(x - 60, y + 30, { steps: 4 }); await p.demo('d => d.lock(true)'); await wait(60); const then = await m(), calls = await p.demo('d => d.calls'); await M.move(x - 160, y + 90, { steps: 4 }); await M.up(); assert.deepEqual(await m(), then); assert.equal(await p.demo('d => d.calls'), calls); await p.demo('d => d.lock(false)'); await wait(60); await M.move(x - 200, y + 90); assert.deepEqual(await m(), then, 'and does not go on when it is free again');
      });
      await step('the picture is that of the projector: bend, edge, gamma, light', async () => {
        const see = async (u, v) => { await tab('Match'); const r = await light(), b = await p.page.screenshot({ clip: { x: Math.round(r.x + u * r.w), y: Math.round(r.y + v * r.h), width: 2, height: 2 }, encoding: 'base64' }); return p.page.evaluate(async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas').getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, 1, 1).data[0]; }, b); }, put = x => p.page.evaluate(x => window.demo.set(x), x), F = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] };
        await put({ cornerPin: F }); await wait(80); const plain = await see(0.95, 0.5); assert.ok(plain > 120); await put({ cornerPin: F, softEdge: { left: 0, right: 0.4, top: 0, bottom: 0, gamma: 2.2 } }); await wait(80); assert.ok(await see(0.95, 0.5) < plain * 0.6, 'edge'); await put({ cornerPin: F, gamma: 2 }); await wait(80); assert.ok(await see(0.95, 0.5) > plain * 1.15, 'gamma'); await put({ cornerPin: F, colorGain: [0.5, 1, 1] }); await wait(80); near(await see(0.95, 0.5), plain / 2, 3, 'light');
        const pts = Array.from({ length: 16 }, (_, i) => [i % 4 / 3 * 0.6, Math.floor(i / 4) / 3]); await put({ cornerPin: F, warp: { points: pts } }); await wait(80); assert.equal(await see(0.95, 0.5), 0, 'curve'); await put({ cornerPin: F });
      });
      await step('the graphics card is taken away: the picture comes back', async () => {
        const lum = () => p.page.evaluate(() => new Promise(r => requestAnimationFrame(() => { const e = document.querySelector('.m-light canvas'), c = document.createElement('canvas').getContext('2d'); c.drawImage(e, 0, 0, 4, 4); r(c.getImageData(3, 1, 1, 1).data[0]); }))), lose = () => p.page.evaluate(() => { document.querySelector('.m-light canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
        await p.page.evaluate(() => { window.first = document.querySelector('.m-light canvas'); }); await lose(); await wait(400); assert.ok(await p.page.evaluate(() => window.first !== document.querySelector('.m-light canvas')), 'a new canvas'); assert.equal(await p.count('.m-none'), 0); await shot('k-again');
        for (let i = 0; i < 6; i++) { await lose().catch(() => {}); await wait(250); } assert.equal(await p.count('.m-none'), 1, 'when it goes on, it is said'); p.errors.length = 0;
      });
      assert.deepEqual(p.errors, []); await p.page.close();
    }
    for (const [i, c] of [[0, 'red'], [1, 'green'], [2, 'blue']]) await step(`projector ${i + 1}: its test picture is ${c}`, async () => {
      const p = await open(b, 1000, 700, `?only&still&i=${i}`); await p.click('.m-tabs button[aria-label=Aim]'); await p.click('.m-now .m-bt[title=Grid]'); await p.page.waitForFunction(() => window.demo.test?.png, { timeout: 15000 }); const sum = await p.page.evaluate(async () => { const i = await createImageBitmap(new Blob([window.demo.test.png])), c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, i.width, i.height).data, s = [0, 0, 0]; for (let k = 0; k < d.length; k++) if (k % 4 < 3) s[k % 4] += d[k]; return s; }); assert.equal(sum.indexOf(Math.max(...sum)), i, String(sum)); await p.page.close();
    });
    for (const [w, h, q] of [[1440, 900, '?still'], [1920, 1080, '?still'], [800, 600, '?only&still&w=360&h=300']]) {
      const p = await open(b, w, h, q), small = w === 800, shot = async name => { if (!out) return; const f = path.join(out, `map-${small ? 360 : w}-${name}.png`); if (small) await (await p.page.$('.win')).screenshot({ path: f }); else await p.shot(f); };
      const lay = () => p.demo('d => ({ mapping: d.mapping, pieces: d.pieces })'), names = async () => ((await lay()).pieces ?? []).map(x => x.name), of = async n => (await lay()).pieces.find(x => x.name === n), row = n => `.m-row[data-name="${n}"]`, taken = () => p.page.evaluate(() => document.querySelector('.m-row[aria-selected=true]')?.dataset.name);
      const light = () => p.page.evaluate(() => { const r = document.querySelector('.ixm .m-light').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }), on = async (u, v) => { const r = await light(); return [r.x + u * r.w, r.y + v * r.h]; };
      const tab = t => p.click(`.ixm ${t === 'Another object' ? '' : '.m-tabs '}button[aria-label="${t}"]`), tool = t => p.click(`.ixm .m-now .m-bt[title="${t}"]`), steps = () => p.demo('d => d.steps.length');
      /** The colour of the drawn light at a place, from a picture of the page. */
      const colour = async (u, v) => { const [x, y] = await on(u, v), s = await p.page.screenshot({ clip: { x: Math.round(x) - 1, y: Math.round(y) - 1, width: 3, height: 3 }, encoding: 'base64' }); return p.page.evaluate(async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = document.createElement('canvas').getContext('2d'); c.drawImage(i, 0, 0); return [...c.getImageData(1, 1, 1, 1).data].slice(0, 3); }, s); };
      const like = (a, b, by, what) => assert.ok(a.every((x, i) => Math.abs(x - b[i]) <= by), `${what}: ${a}, not ${b}`);
      await step(`${small ? 360 : w}: +, an object in front, seen though it has no picture; one undo`, async () => {
        assert.equal(await p.count('.m-list'), 0); const before = await colour(0.1, 0.56); await tab('Another object'); await wait(500);
        assert.deepEqual(await names(), ['Picture', 'Picture 2']); assert.equal(await taken(), 'Picture 2'); assert.equal(await steps(), 1); await p.page.waitForFunction(() => window.demo.test, { timeout: 15000 }); assert.deepEqual(await p.demo('d => d.test && [d.test.piece, d.test.over]'), ['Picture 2', 0.9]); like(await colour(0.1, 0.56), before, 6, 'the other one is as before'); await shot('a-added');
        await p.key('Escape'); assert.equal(await p.demo('d => d.test'), null); assert.equal(await p.count('.m-pt'), 4); 
        await p.key('z', 'Control'); assert.ok(!(await lay()).pieces); assert.equal(await p.count('.m-list'), 0); await tab('Another object'); await p.demo('d => d.close()'); await wait(80); assert.equal(await p.demo('d => d.test'), null, 'the grid goes with the editor'); await p.demo('d => d.open()'); await p.page.waitForSelector('.m-row'); await wait(150); assert.equal(await p.demo('d => d.test'), null, 'and does not come back by itself'); await p.click(row('Picture 2'));
      });
      await step('its picture; moved as a whole, over the edge it keeps its shape; its corners', async () => {
        await p.page.evaluate(() => { window.demo.wired.push('Picture 2'); }); await wait(100); like(await colour(0.52, 0.46), [184, 100, 58], 3, 'the round thing'); const n = await steps(), was = (await of('Picture 2')).cornerPin;
        await p.drag(await on(0.5, 0.5), await on(0.6, 0.55)); let now = (await of('Picture 2')).cornerPin; near(now.tl[0] - was.tl[0], 0.1, 0.01, 'x'); near(now.br[0] - now.tl[0], was.br[0] - was.tl[0], 1e-9, 'as wide'); assert.equal(await steps(), n + 1);
        await p.drag(await on(0.6, 0.55), await on(0.99, 0.55)); now = (await of('Picture 2')).cornerPin; near(now.tr[0], 1, 1e-9, 'at the edge'); near(now.br[0] - now.tl[0], was.br[0] - was.tl[0], 1e-9, 'still as wide'); await p.drag(await on(0.9, 0.55), await on(0.6, 0.5));
        await p.drag('.m-pt', await on(0.3, 0.2)); near((await of('Picture 2')).cornerPin.tl[0], 0.3, 0.01, 'corner'); await shot('b-two');
      });
      await step('a click takes the one in front; the one behind can be taken and moved', async () => {
        await p.click(await on(0.05, 0.9)); assert.equal(await taken(), 'Picture'); await p.click(await on(0.55, 0.45)); assert.equal(await taken(), 'Picture 2'); await p.click(row('Picture')); assert.equal(await taken(), 'Picture');
        const front = await of('Picture 2'); await p.drag('.m-pt:nth-of-type(2)', await on(0.8, 0.1)); await p.drag('.m-pt:nth-of-type(3)', await on(0.8, 0.8)); await p.drag(await on(0.6, 0.6), await on(0.65, 0.65)); assert.deepEqual(await of('Picture 2'), front); near((await of('Picture')).cornerPin.tl[0], 0.05, 0.01, 'the one that was taken');
      });
      await step('names: written, refused with a word, Escape', async () => {
        await p.twice(`${row('Picture 2')} .m-name`); await p.page.keyboard.type('Picture'); await p.key('Enter'); assert.match(await p.text('.m-why'), /already/); await shot('c-refused'); await p.page.keyboard.down('Control'); await p.page.keyboard.press('a'); await p.page.keyboard.up('Control'); await p.page.keyboard.type('Column'); await p.key('Enter'); assert.deepEqual(await names(), ['Picture', 'Column']); assert.equal(await taken(), 'Column'); assert.deepEqual(await p.demo('d => d.wired'), ['Picture', 'Column']);
        await p.key('F2'); await p.page.keyboard.type('nothing'); await p.key('Escape'); assert.deepEqual(await names(), ['Picture', 'Column']); assert.equal(await p.page.evaluate(() => document.activeElement.dataset.name), 'Column');
      });
      await step('order with keys and by hand; the eye', async () => {
        await p.key('ArrowDown', 'Alt'); assert.deepEqual(await names(), ['Column', 'Picture']); await p.key('ArrowUp', 'Alt'); assert.deepEqual(await names(), ['Picture', 'Column']);
        const n = await steps(), r = await p.page.evaluate(() => { const r = [...document.querySelectorAll('.m-row')].map(e => e.getBoundingClientRect()); return [r[0].x + 50, r[0].y + 14, r[1].x + r[1].width - 4, r[1].y + 27]; }); await p.drag([r[0], r[1]], [r[2], r[3]]); assert.deepEqual(await names(), ['Column', 'Picture']); assert.equal(await steps(), n + 1); await p.key('z', 'Control');
        const lit = await colour(0.52, 0.46); await p.click(`${row('Column')} .m-eye`); await wait(80); assert.equal((await of('Column')).hidden, true); const off = await colour(0.52, 0.46); assert.ok(lit.some((x, i) => Math.abs(x - off[i]) > 20), `${lit} ${off}`); await shot('d-hidden'); await p.click(`${row('Column')} .m-eye`); assert.ok(!('hidden' in await of('Column')));
      });
      await step('a mask of one object: click by click, closed by the first point', async () => {
        await p.click(row('Column')); await tab('Mask'); const n = await steps(), c = async (u, v) => p.click(await on(u, v)); await c(0.45, 0.32); await c(0.62, 0.32); assert.ok(!(await of('Column')).projMask, 'two points are no shape'); assert.equal(await p.count('.m-dot'), 2); await c(0.62, 0.55); assert.equal((await of('Column')).projMask.polys[0].length, 3); assert.equal((await of('Column')).projMask.keep, true); await c(0.42, 0.58); assert.equal(await steps(), n + 2); await shot('e-mask');
        await p.click('.m-first'); assert.equal(await p.count('.m-first'), 0); assert.equal((await of('Column')).projMask.polys[0].length, 4); await p.move(await on(0.02, 0.02)); const inside = await colour(0.52, 0.45);
        await tool('What is inside the shapes stays dark'); await wait(80); assert.ok(!('keep' in (await of('Column')).projMask)); const out = await colour(0.52, 0.45); assert.ok(inside.some((x, i) => Math.abs(x - out[i]) > 15), `${inside} ${out}`); await shot('f-cut'); await tool('Only what is inside the shapes is lit');
        const q = (await of('Column')).projMask.polys[0][1]; await p.drag('.m-pt:nth-of-type(2)', await on(0.6, 0.25)); assert.notDeepEqual((await of('Column')).projMask.polys[0][1], q); await p.key('Delete'); assert.equal((await of('Column')).projMask.polys[0].length, 3); assert.deepEqual(await names(), ['Picture', 'Column'], 'the point, not the object'); await tool('Reset'); assert.ok(!(await of('Column')).projMask); await p.key('z', 'Control');
      });
      await step('a third one; the overlap and a curve of one of them', async () => { assert.equal(await p.count('.m-add'), 0, 'one + only'); await tab('Another object'); await p.key('Escape'); await p.page.evaluate(() => { window.demo.wired.push('Picture 3'); }); await tool('Curve'); assert.equal(await p.count('.m-pt'), 16); await p.drag('.m-pt:nth-of-type(6)', await on(0.4, 0.5)); await tab('Overlap'); await p.type('.m-now .m-num:nth-of-type(1) input', '40'); near((await of('Picture 3')).softEdge.left, 0.4, 1e-9, 'left'); await tab('Shape'); await wait(100); await shot('g-three'); });
      await step('gamma is that of the machine; removed one by one, the plain form is back', async () => {
        await tab('Match'); await p.type('.m-now .m-num:nth-of-type(1) input', '1.5'); assert.equal((await lay()).mapping.gamma, 1.5); assert.equal(await p.count('.m-dim'), 1); await shot('j-match'); await tool('Reset'); await p.click(row('Picture 3')); await p.key('Delete'); assert.deepEqual(await names(), ['Picture', 'Column']); await tab('Shape'); assert.equal(await p.count('.m-bt[title="Calibration file…"]'), 0, 'a file is for one picture'); await p.click(row('Column')); await p.click(`${row('Column')} .m-away`); assert.ok(!(await lay()).pieces); assert.equal(await p.count('.m-list'), 0); assert.ok((await lay()).mapping.cornerPin.br[0] < 0.9);
        await tab('Shape'); await tool('Reset'); await wait(80); assert.ok(!(await lay()).mapping); await shot('h-again');
      });
      await step('a mask of the one picture', async () => { await tab('Mask'); for (const [u, v] of [[0.3, 0.2], [0.7, 0.2], [0.5, 0.8]]) await p.click(await on(u, v)); await p.key('Escape'); assert.equal((await lay()).mapping.projMask.polys[0].length, 3); await p.move(await on(0.99, 0.99)); await wait(80); like(await colour(0.15, 0.5), [0, 0, 0], 1, 'dark outside'); await shot('i-one-mask'); });
      assert.deepEqual(p.errors, []); await p.page.close();
    }
    for (const [w, h] of [[360, 260], [280, 200], [200, 120], [90, 60]]) await step(`a window of ${w} × ${h}`, async () => {
      const p = await open(b, 800, 600, `?only&still&w=${w}&h=${h}`); const r = await p.page.evaluate(() => { const e = document.querySelector('.ixm'), l = e.querySelector('.m-light').getBoundingClientRect(), s = e.querySelector('.m-stage').getBoundingClientRect(); return { wide: e.scrollWidth - e.clientWidth, high: e.scrollHeight - e.clientHeight, w: l.width, tabs: [...e.querySelectorAll('.m-tabs button')].every(b => b.scrollWidth <= b.clientWidth + 1), inside: l.right <= s.right && l.bottom <= s.bottom }; });
      if (out) await (await p.page.$('.win')).screenshot({ path: path.join(out, `map-small-${w}.png`) }); assert.ok(r.wide <= 0 && r.high <= 0 && r.inside && r.tabs, JSON.stringify(r)); assert.deepEqual(p.errors, []); await p.page.close();
    });
    await step('360 × 300: the test buttons have words, and all of them can be seen', async () => {
      const p = await open(b, 800, 600, '?only&still&w=360&h=300'); await p.click('.m-tabs button[aria-label=Aim]'); await p.click('.m-now .m-bt[title=Grid]'); await wait(300); if (out) await (await p.page.$('.win')).screenshot({ path: path.join(out, 'map-360-k-aim.png') });
      const r = await p.page.evaluate(() => { const n = document.querySelector('.m-now'), b = [...n.querySelectorAll('.m-bt')]; return { words: b.every(x => x.querySelector('.m-w').getBoundingClientRect().width > 5), all: n.scrollHeight <= n.clientHeight, tabs: [...document.querySelectorAll('.m-tabs button')].every(x => x.getBoundingClientRect().right <= 361), n: b.length }; }); assert.deepEqual(r, { words: true, all: true, tabs: true, n: 9 }); await p.page.close();
    });
    await step('360 × 260: two corners on one spot, and one outside: each can be taken', async () => {
      const p = await open(b, 800, 600, '?only&still&w=360&h=260'); await p.page.evaluate(() => window.demo.set({ cornerPin: { tl: [0.5, 0.5], tr: [0.5, 0.5], br: [1.4, 1.3], bl: [0, 1] } })); await wait(80);
      const [x, y] = await p.at('.m-pt'), on = () => p.page.evaluate(() => document.activeElement.title); await p.page.mouse.click(x, y); const a = await on(); await p.page.mouse.click(x, y); const c = await on(); assert.deepEqual([a, c].sort(), ['Top left', 'Top right']);
      await p.drag([x, y], [x + 60, y - 40]); const m = await p.demo('d => d.mapping.cornerPin'); assert.equal([m.tl, m.tr].filter(v => v[0] === 0.5).length, 1, 'only one went'); const q = await p.at('.m-pt:nth-of-type(3)'); assert.ok(q[0] < 360 && q[1] < 200); await p.drag(q, [q[0] - 30, q[1] - 20]); { const r = await p.page.evaluate(() => { const b = document.querySelector('.m-light').getBoundingClientRect(); return [b.x, b.width]; }), br = await p.demo('d => d.mapping.cornerPin.br'); near(br[0], Math.min(1.4, (q[0] - 30 - r[0]) / r[1]), 0.01, 'it waits at the rim, and comes in under the hand'); } assert.deepEqual(p.errors, []); await p.page.close();
    });
    await step('read only: nothing moves', async () => { const p = await open(b, 1000, 700, '?only&still&read'); await p.drag([500, 300], [600, 400]); const [x, y] = await p.at('.m-pt'); await p.drag([x, y], [x + 90, y + 60]); assert.equal(await p.demo('d => d.calls'), 0); await p.page.close(); });
    await step('damaged and crossed corners: the editor lives', async () => { const p = await open(b, 1000, 700, '?only&still'); for (const c of [{ tl: [0, 0], tr: [0, 0], br: [0, 0], bl: [0, 0] }, { tl: [1, 0], tr: [0, 0], br: [1, 1], bl: [0, 1] }, { tl: [0, 0], tr: [0.5, 0], br: [1, 0], bl: [0.2, 0] }]) { await p.page.evaluate(c => window.demo.set({ cornerPin: c }), c); await wait(120); assert.equal(await p.count('.m-pt'), 4); } await p.click('.m-now .m-bt[title=Reset]'); assert.ok(!(await p.demo('d => d.mapping'))); assert.deepEqual(p.errors, []); });
  } finally { await b.stop(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
