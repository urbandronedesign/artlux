// Drawn by the processor, so code that hangs cannot stop the graphics card; `--card`: on the real one.
// Code in the real page that draws (ix-scene), in a frame from another address with its rules: no network, no files. For the examples of the skills, and for code that somebody else wrote.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const scene = path.join(__dirname, '../../ix-scene'), { build, card, serve, chrome } = require(path.join(scene, 'test/browser.cjs'));
const wait = ms => new Promise(q => setTimeout(q, ms)), J = JSON.stringify;

/** `files`: what the project has, by name. */
async function closed(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-code-closed-')), servers = []; let browser = null;
  const stop = async () => { await browser?.close().catch(() => {}); for (const s of servers) s.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); };
  try {
    fs.mkdirSync(path.join(dir, 'assets')); for (const [n, b] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'assets', n), b);
    await Promise.all([build(path.join(dir, 'app'), 'studio.html'), build(path.join(dir, 'studio'), 'index.html', path.join(scene, 'src/studio-page'))]);
    const { studioPolicy } = await import('../../ix-scene/src/studio-page/link.ts');
    const app = await serve(path.join(dir, 'app'), { assets: path.join(dir, 'assets') }); servers.push(app);
    let rules = ''; const page = await serve(path.join(dir, 'studio'), {}, (q, a) => { a.setHeader('content-security-policy', rules); return false; }, '127.0.0.2'); servers.push(page);
    rules = studioPolicy(page.url.slice(0, -1), app.url.slice(0, -1));
    browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), protocolTimeout: 120000, defaultViewport: { width: 1280, height: 720 }, args: ['--no-first-run', ...card(), '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--site-per-process', '--disable-domain-blocking-for-3d-apis'] });
    const info = await browser.target().createCDPSession(), load = async () => new Map((await info.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer').map(x => [x.id, x.cpuTime]));
    const p = await browser.newPage(), errors = [];
    p.on('console', m => { if (['error', 'warn'].includes(m.type()) && !/Program Info Log[^]*warning X/.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
    await p.setRequestInterception(true);
    p.on('request', r => { if (/^(blob|data):/.test(r.url()) || servers.some(s => r.url().startsWith(s.url))) void r.continue(); else { errors.push(`it asks the network for ${r.url()}`); void r.abort(); } });
    // Only a process of this browser, and only one that works without a break: code that never ends.
    await p.exposeFunction('endPage', async () => { const a = await load(); await wait(500); const [pid, busy] = [...await load()].map(([id, t]) => [id, t - (a.get(id) ?? t)]).sort((x, y) => y[1] - x[1])[0]; if (busy > 0.4) { process.kill(pid); await wait(300); } });
    await p.goto(`${app.url}studio.html?page=${encodeURIComponent(page.url + 'index.html')}`); await p.waitForFunction('window.ready === true');
    return { p, errors, stop, run: (f, ...a) => p.evaluate(`(${f})(window.app, ...${J(a)})`) };
  } catch (e) { await stop(); throw e; }
}

const ends = i => i.kind === 'number' ? [i.min ?? -1000, i.max ?? 1000] : i.kind === 'switch' ? [false, true] : i.kind === 'choice' ? i.choices : i.kind === 'colour' ? [{ r: 0, g: 0, b: 0 }, { r: 1, g: 1, b: 1 }] : i.kind === 'text' ? ['', 'Ünïcode, and quite a long text that somebody might write'] : i.kind === 'point' ? [{ x: -500, y: -500 }, { x: 500, y: 500 }] : i.kind === 'list' ? [[], [1, 2, 3]] : [];
/** One code: `use` three, shader or shader-material; at rest, at both ends of each input, with and without a film. */
async function tryOnce(c, x) {
  const { run } = c, table = x.space === 'Table', pins = { inputs: [], outputs: [], events: [], ...x.pins }, film = pins.inputs.filter(i => i.kind === 'picture'), three = x.use === 'three', solid = x.use === 'shader-material', look = table || solid ? 'r' : 'a'; c.errors.length = 0;
  await run((app, o) => {
    const { x, film, three, table, solid, look } = o; app.fresh(); app.run = true;
    const a = three ? app.code(x.space, { Width: 960, Height: 540 }, { code: x.code, pins: x.pins }) : app.node(x.use, { Code: x.code, ...(!solid && { Width: 960, Height: 540 }) });
    const film0 = app.node('shader', { Width: 640, Height: 360, Code: 'void main() { fragColour = vec4(uv, 0.3 + 0.2 * sin(time) + 0.5 * step(0.5, fract(uv.x * 8.0)), 1.0); }' });
    app.open({ a, film: film0, ...((table || solid) && { r: app.node('renderer-3d', { Width: 960, Height: 540 }) }), ...(solid && { ball: app.node('sphere') }) }, [...film.map(f => `film.Picture > a.${f.name}`), ...(table ? ['a.Entity > r.Scene'] : []), ...(solid ? ['a.Material > ball.Material', 'ball.Entity > r.Scene'] : [])]);
    app.eyes = { [look]: 960 };
  }, { x, film, three, table, solid, look });
  const all = new Set(), hear = async (at = '') => { for (const q of await run(app => app.problems.map(q => `${q.line ? `line ${q.line}: ` : ''}${q.text}`))) if (![...all].some(a => a.endsWith(q))) all.add(at + q); }, still = async () => { const a = await run((app, l) => app.png(app.look(l, 960)), look); return a; };
  const ready = await run((app, l) => app.wait(() => app.look(l).image && !app.drawn.waiting.length, 12000).then(() => true, () => false), look);
  await wait(500); await hear();
  if (!ready) return { ok: false, problems: [...all, ...c.errors.slice(0, 3)].length ? [...all, ...c.errors.slice(0, 3)] : ['no picture came'], ends: 0, out: {} };
  const one = await still(); await wait(700); const two = await still(), times = await run(async app => { const l = []; for (let i = 0; i < 40; i++) { await new Promise(q => setTimeout(q, 25)); if (app.measure) l.push(app.measure.image); } l.sort((a, b) => a - b); return l[l.length >> 1]; });
  let n = 0; const same = [];
  for (const i of pins.inputs) for (const v of ends(i)) {
    n++; await run((app, name, v) => app.edit(k => { k.a = { ...k.a, in: { [name]: { value: v } } }; }), i.name, v); await wait(220); await hear(`${i.name} = ${J(v)}: `);
    // Frozen in time, a wire that does nothing would show the same picture.
    if (x.sees) { await run(app => { app.run = false; }); await wait(150); same.push([i.name, v, await still()]); await run(app => { app.run = true; }); }
  }
  if (film.length) { await run(app => app.edit(() => {}) ?? (app.now = { ...app.now, root: { ...app.now.root, wires: app.now.root.wires.filter(w => w.from[0] !== 'film') } })); await wait(300); await hear('without a film: '); }
  const out = await run(app => Object.fromEntries(Object.entries(app.values['0/a'] ?? {}).filter(([k, v]) => typeof v !== 'object'))), fired = await run(app => app.hands.filter(h => h.kind === 'press').length);
  return { ok: !all.size && !c.errors.length, problems: [...all, ...c.errors.slice(0, 3)], ends: n, moves: one !== two, ms: times, out, fired, png: Buffer.from(two.split(',')[1], 'base64'), same };
}
/** Other programs use this graphics card too: a first picture that came late is asked for once more, and `again` says so. */
async function tryIt(c, x) {
  const a = await tryOnce(c, x), late = a.problems.find(p => /^Too heavy|^no picture came/.test(p));
  return late ? { ...await tryOnce(c, x), again: late } : a;
}
/** On the real table: taps, pucks, fades, both ends, as for a scene file. */
async function onTable(list) {
  const { check } = require(path.join(scene, 'test/scene-check.cjs')), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-code-table-'));
  try {
    const folders = list.map(x => { const d = path.join(dir, x.name.replace(/\W+/g, '-')); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'scene.js'), x.code); fs.writeFileSync(path.join(d, 'scene.json'), J({ scene: 1, name: x.name, ...x.pins })); return d; });
    const r = await check(folders, { as: 'layer', out: dir });
    return r.all.map((a, i) => ({ name: list[i].name, ok: a.ok, lines: a.lines, sheet: a.sheet && fs.readFileSync(a.sheet) }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
module.exports = { closed, tryIt, onTable };
