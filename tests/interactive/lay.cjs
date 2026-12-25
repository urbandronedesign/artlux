// The slices in the small windows of *Outputs* lie as in *Map*: both drawings side by side, in a browser that nobody sees. node tests/interactive/lay.cjs [--out=<folder for the pictures>] [--card]
// By the processor, not the graphics card (`--card`: on the card, one test at a time). It says how long 16 curved slices take.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { build, serve, chrome, card } = require('../../packages/ix-scene/test/browser.cjs');
const to = process.argv.find(a => a.startsWith('--out='))?.slice(6), F = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, slice = (name, more) => ({ name, input: 'Picture', part: [0.1, 0.2, 0.6, 0.7], cornerPin: F, ...more });
/** A curve over x, y, w, h: its sides bulge. */
const net = (x, y, w, h, by) => ({ points: Array.from({ length: 16 }, (_, i) => { const u = i % 4 / 3, v = (i >> 2) / 3; return [x + w * (u + by * Math.sin(v * Math.PI) * (u - 0.3)), y + h * (v + by * Math.sin(u * Math.PI) * (v - 0.7))]; }) });
const wall = by => Array.from({ length: 16 }, (_, k) => { const x = k % 4 / 4, y = (k >> 2) / 4; return slice(`S${k}`, { part: [x, y, 0.25, 0.25], warp: net(x + 0.02, y + 0.02, 0.2, 0.2, by) }); });
const SETS = { rectangle: [slice('A', { cornerPin: { tl: [0.1, 0.1], tr: [0.8, 0.1], br: [0.8, 0.9], bl: [0.1, 0.9] } })], leaning: [slice('A', { cornerPin: { tl: [0.2, 0.1], tr: [0.9, 0.2], br: [0.7, 0.9], bl: [0, 0.8] } })],
  corners: [slice('A', { cornerPin: { tl: [0.3, 0.1], tr: [0.6, 0.2], br: [0.95, 0.9], bl: [0.05, 0.8] } })], curve: [slice('A', { warp: net(0.15, 0.15, 0.65, 0.65, 0.35) })], mirrored: [slice('A', { cornerPin: { tl: [0.9, 0.1], tr: [0.2, 0.2], br: [0.15, 0.95], bl: [0.8, 0.8] } })], sixteen: wall(0.3) };
// Slices of any shape: the outline counts in the small window too.
const round = Array.from({ length: 64 }, (_, i) => [0.5 + 0.5 * Math.cos(i / 32 * Math.PI), 0.5 + 0.5 * Math.sin(i / 32 * Math.PI)]), kite = [[0.5, 0], [1, 0.4], [0.7, 1], [0, 0.6]], hole = [[0.4, 0.4], [0.6, 0.45], [0.5, 0.7]], keep = polys => ({ projMask: { polys, keep: true } }), round16 = wall(0.3).map((p, k) => ({ ...p, ...keep([k % 2 ? round : kite]) }));
Object.assign(SETS, { kite: [{ ...SETS.corners[0], ...keep([kite]) }], round: [{ ...SETS.curve[0], ...keep([round]) }], hole: [{ ...SETS.corners[0], ...keep([[...kite, kite[0], ...hole, hole[0], kite[0]]]) }], 'two masks': [{ ...SETS.leaning[0], ...keep([kite, hole.map(([x, y]) => [x - 0.38, y - 0.38])]) }], 'cut out': [{ ...SETS.leaning[0], projMask: { polys: [hole, kite.map(([x, y]) => [x * 0.3, y * 0.3])] } }], 'sixteen shapes': round16 });
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-lay-')); let browser = null, server = null;
  try {
    await build(path.join(dir, 'page'), 'index.html', path.join(__dirname, 'lay-page')); server = await serve(path.join(dir, 'page'), {});
    browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), defaultViewport: { width: 980, height: 1100 }, args: ['--no-first-run', ...card()] });
    const p = await browser.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.goto(server.url + 'index.html'); await p.waitForFunction('window.ready === true');
    for (const [name, set] of Object.entries(SETS)) {
      const r = await p.evaluate(s => window.compare(s), set); if (to) { fs.mkdirSync(to, { recursive: true }); await p.screenshot({ path: path.join(to, `lay-${name}.png`) }); } console.log(`     ${name}: ${JSON.stringify({ ...r, cells: [...new Set(r.cells)].join(' ') })}`);
      if (SETS[name].length === 1 && !SETS[name][0].warp && ['rectangle', 'leaning', 'two masks', 'cut out'].includes(name)) assert.deepEqual(r.cells, [1], `${name}: one plain draw`); else assert.ok(r.cells.every(n => n > 1), name);
      assert.ok(r.inside > 30000, `${name}: ${r.inside}`); assert.equal(r.holes, 0, `${name}: a line between the cells`); assert.ok(r.over <= r.inside * 0.002, `${name}: ${r.over} points have another colour than in Map`); assert.ok(r.edge < 30, `${name}: its outline is another one, ${r.edge} points`); console.log(`ok   ${name}`);
    }
    const half = await p.evaluate(() => window.fading()); assert.ok(half[3] === 255 && Math.abs(half[0] - 128) < 3, `a picture that fades in is half as bright and hides what is behind, as in the engine: ${half}`); console.log('ok   fading in');
    console.log(`     ${new Date().toLocaleTimeString('en-GB')} 16 curved slices, 960 × 540: ${JSON.stringify(await p.evaluate(s => window.speed(s, 65), SETS.sixteen))} ms; 16 curved shapes: ${JSON.stringify(await p.evaluate(s => window.speed(s, 65), SETS['sixteen shapes']))}; 16 straight ones: ${JSON.stringify(await p.evaluate(s => window.speed(s, 65), wall(0).map(({ warp: _, ...x }) => x)))}; one: ${JSON.stringify(await p.evaluate(s => window.speed(s, 65), SETS.rectangle))}`); assert.deepEqual(errors, []);
  } finally { await browser?.close().catch(() => {}); server?.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
})().catch(e => { console.error(e); process.exit(1); });
