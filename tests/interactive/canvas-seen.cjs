// The canvas writes values only where they can be read (ix-canvas live.ts). The danger is an old value on a node that comes back, so after each way back
// every value in view is compared with what the piece computes. And that nothing is written elsewhere is counted, not timed. node tests/interactive/canvas-seen.cjs [--no-build]
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const { build, launch, killAll, wait, until, root } = require('./app-driver.cjs');
const from = f => import(pathToFileURL(path.join(root, 'packages', f)));
const ok = text => console.log(`ok  ${text}`);

/** Chains that rest, so each value is known, and one that moves. Far wider and higher than a window. */
const ROWS = 8, LONG = 10;
async function piece() {
  const { change, empty, place } = await from('ix-blocks/test/stage.ts'), { n } = await from('ix-blocks/src/make.ts'), edits = [];
  for (let c = 0; c <= ROWS; c++) {
    let last = null;
    for (let k = 0; k < LONG; k++) {
      const id = `c${c}_${k}`, node = k === 0 && c === ROWS ? n('lfo', { Speed: 1 }) : n('add', k === 0 ? { A: 10 * c + 1, B: 1 } : { B: k });
      edits.push({ do: 'addNode', graph: 'root', id, node: { ...node, at: [k * 420, c * 260] } });
      if (last) edits.push({ do: 'connect', graph: 'root', from: last, to: [id, 'A'] });
      last = [id, k === 0 && c === ROWS ? 'Wave' : 'Result'];
    }
  }
  // A block of the library, far to the right: opened, its nodes are new on the page.
  return place(change({ ...empty(), root: { nodes: {}, wires: [] } }, edits), 'attract', 'x99_0', [LONG * 420 + 200, 0]);
}

(async () => {
  if (!process.argv.includes('--no-build')) build();
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'ix-seen-'))), dir = path.join(tmp, 'Piece');
  const { saveProject } = await from('ix-project/src/index.ts'), { startPlay, playFrame, TEST_TABLE } = await from('ix-play/src/index.ts'), { textOf, numberText } = await from('ix-canvas/src/values.ts');
  let project = await piece();
  for (const [f, text] of Object.entries(saveProject(project))) { const q = path.join(dir, f); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, text); }
  const computed = () => { const s = startPlay(project, 0, { table: TEST_TABLE }); return playFrame(s.play, { t: 16, touch: [], hands: [] }).out.values; };
  const a = await launch(path.join(tmp, 'profile'), [dir]);
  try {
    await a.lean(); await wait(1000);
    const page = a.page;
    /** The rows of the resting nodes in view, with what they show. */
    const shown = () => page.evaluate(rows => {
      const cv = document.querySelector('.cv'), r = cv.getBoundingClientRect(), l = [];
      for (const n of cv.querySelectorAll('.n')) {
        const q = n.getBoundingClientRect(), [c] = n.dataset.n.slice(1).split('_').map(Number);
        if (c >= rows || !(q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom)) continue;
        for (const e of n.querySelectorAll('.v[data-v]')) { const row = e.closest('.r'); l.push({ node: n.dataset.n, pin: row.dataset.pin, side: row.dataset.side, text: e.textContent }); }
        for (const e of n.querySelectorAll('.num')) l.push({ node: n.dataset.n, num: Number(e.getAttribute('aria-valuenow')), text: e.textContent });
      }
      return { less: cv.classList.contains('less'), rows: l };
    }, ROWS);
    const right = async what => {
      const values = computed();
      let last = [];
      await until(`the values are right ${what}: ${JSON.stringify(last.slice(0, 4))}`, async () => {
        const s = await shown();
        assert.equal(s.less, false, `${what}: the zoom hides the values`);
        last = s.rows.filter(x => {
          if (x.num !== undefined) return x.text !== numberText(x.num);
          const [c, k] = x.node.slice(1).split('_').map(Number), v = x.side === 'out' ? values[`0/${x.node}`][x.pin] : x.pin === 'A' && k > 0 ? values[`0/c${c}_${k - 1}`].Result : values[`0/${x.node}`].Result - 0;
          return !(x.side === 'in' && !(x.pin === 'A' && k > 0)) && x.text !== textOf(v);
        });
        return s.rows.length > 0 && !last.length;
      }, 3000).catch(e => { throw new Error(`${e.message} ${JSON.stringify(last.slice(0, 4))}`); });
      ok(`right ${what} (${(await shown()).rows.length} values in view)`);
    };
    /** Texts of values that change in `css` in 1.5 s. */
    const writes = css => page.evaluate(async css => {
      let n = 0;
      const seen = new MutationObserver(l => { for (const m of l) if ((m.target.nodeType === 3 ? m.target.parentElement : m.target).closest('.v[data-v], .num')) n++; });
      for (const e of document.querySelectorAll(css)) seen.observe(e, { subtree: true, childList: true, characterData: true });
      await new Promise(r => setTimeout(r, 1500)); seen.disconnect(); return n;
    }, css);
    const box = () => page.evaluate(() => { const r = document.querySelector('.cv').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    /** As a trackpad: it moves sideways, so the canvas takes it for a pan. */
    const pan = async (x, y) => { await page.mouse.move(...await box()); await page.mouse.wheel({ deltaX: x || 0.01, deltaY: y }); await wait(300); };
    const zoom = async by => { await page.mouse.move(...await box()); await wait(600); await page.mouse.wheel({ deltaY: by }); await wait(300); };
    const home = async () => { await a.button('Fit'); await wait(200); await a.button('Fit'); await wait(400); };

    await home(); await right('at the start');
    // A moving one: a value that rests is not written again in any case.
    assert.equal(await writes(`[data-n="c${ROWS}_9"]`), 0, 'a node far outside its view was written');
    ok('nothing is written into a node outside the view');
    for (const [x, y, what] of [[-900, 0, 'panned left'], [-900, 0, 'panned further'], [0, -500, 'panned up'], [1800, 500, 'panned back']]) { await pan(x, y); await right(what); }

    await zoom(500); assert.equal((await shown()).less, true, 'zoomed out');
    assert.equal(await writes('.cv .world'), 0, 'hidden values were written');
    ok('nothing is written while the zoom hides the values');
    await zoom(-500); await right('zoomed back');
    await home(); await right('after all was fitted, and back to reading');

    // Edited while it is outside: chosen, moved out of the view, and changed in the inspector.
    // One with its whole header in view, and another node after it in its chain.
    const [one, away] = await page.evaluate(rows => { const r = document.querySelector('.cv').getBoundingClientRect(), n = [...document.querySelectorAll('.cv .n')].find(n => { const [c, k] = n.dataset.n.slice(1).split('_').map(Number), q = n.querySelector(':scope > .h').getBoundingClientRect(); return c < rows && k > 0 && k < 9 && q.left > r.left && q.right < r.right && q.top > r.top && q.bottom < r.bottom; }); return n ? [n.dataset.n, n.getBoundingClientRect().right - r.left + 260] : []; }, ROWS);
    assert.ok(one, 'no node in view to choose');
    await page.click(`[data-n="${one}"] > .h`); await pan(away, 0);
    assert.equal(await writes(`[data-n="${one}"]`), 0);
    const field = '.insp [aria-label="B"]';
    await a.see(field); await page.click(field, { count: 2 }); await page.keyboard.type('500'); await page.keyboard.press('Enter'); await wait(400);
    project = { ...project, root: { ...project.root, nodes: { ...project.root.nodes, [one]: { ...project.root.nodes[one], in: { ...project.root.nodes[one].in, B: { value: 500 } } } } } };
    await right('downstream of what was changed, outside the view of the node');
    await pan(-away, 0); await right('back on the node that was changed outside the view');

    await a.main.run('(electron.BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes("index.html")).setContentSize(2400, 1300), true)'); await wait(800); await right('after the window grew');
    const down = await page.evaluate(s => { const r = document.querySelector('.cv').getBoundingClientRect(), q = document.querySelector(s).getBoundingClientRect(); return [q.left + q.width / 2 - r.left - r.width / 2, q.top + q.height / 2 - r.top - r.height / 2]; }, `[data-n="c${ROWS}_1"]`);
    await pan(...down);
    assert.ok(await writes(`[data-n="c${ROWS}_1"]`) > 0, 'the moving chain stands still: the counts above say nothing');
    ok('and a moving node in view is written');
    await home();
    const to = await page.evaluate(() => { const r = document.querySelector('.cv').getBoundingClientRect(), q = document.querySelector('[data-n="x99_0"] > .h').getBoundingClientRect(); return [q.left + q.width / 2 - r.left - r.width / 2, q.top - r.top - r.height / 4]; });
    await pan(...to);
    await page.click('[data-n="x99_0"] > .h button[title="Enter"]'); await wait(1500);
    let bare = [];
    await until(`the values inside the block: ${bare}`, async () => {
      const s = await page.evaluate(() => { const cv = document.querySelector('.cv'), r = cv.getBoundingClientRect(), l = []; if (cv.classList.contains('less')) return null; for (const n of cv.querySelectorAll('.n')) { const q = n.getBoundingClientRect(); if (!(q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom)) continue; for (const e of n.querySelectorAll('.v[data-v], .num')) if (!e.closest('.r')?.querySelector('.s.ev')) l.push([n.dataset.n, e.textContent]); } return l; });
      if (!s) { await home(); return false; }
      bare = s.filter(x => !x[1]);
      return s.length > 0 && !bare.length;
    }, 5000);
    ok('values are there in a block that was just opened');
    assert.deepEqual(a.errors, []);
  } catch (e) { console.error(`BAD ${e.message}`, a.errors); process.exitCode = 1; } finally { await a.close().catch(() => {}); await a.end().catch(() => {}); await killAll(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
})().catch(e => { console.error(`BAD ${e.stack}`); process.exitCode = 1; killAll(); });
