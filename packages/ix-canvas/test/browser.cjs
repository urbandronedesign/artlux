// The demo, built, in an installed Chrome or Edge that nobody sees, moved with real mouse and keyboard events.
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path'), { spawnSync } = require('node:child_process');
const puppeteer = require('puppeteer-core');
const here = path.join(__dirname, '..'), root = path.join(here, '../..');
/** Built in a folder of its own: two walks at once must not take the pages from each other. */
const built = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-canvas-demo-'));

const wait = ms => new Promise(r => setTimeout(r, ms));
const chrome = () => [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
function build() {
  const r = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'warn', '--outDir', built, '--emptyOutDir'], { cwd: here, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`the demo does not build\n${r.stdout}${r.stderr}`);
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
/** Its own small server on a free port: a demo that is open on 5199 is not disturbed. */
const serve = () => new Promise(res => {
  const s = http.createServer((q, a) => { const f = path.join(built, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!f.startsWith(built) || !fs.existsSync(f)) { a.writeHead(404).end(); return; } a.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
  s.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }));
});

/** Opens the browser with a profile of its own, and closes only this one. */
async function start() {
  build();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-canvas-')), server = await serve();
  const browser = await puppeteer.launch({ executablePath: chrome(), headless: true, userDataDir: profile, args: ['--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--hide-scrollbars=false'] });
  return { browser, url: server.url, stop: async () => { await browser.close().catch(() => {}); server.close(); await wait(200); for (const d of [profile, built]) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}
async function open(b, w, h, query = '') {
  const page = await b.browser.newPage(), errors = [];
  page.on('console', m => { if (['error', 'warn'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`thrown: ${e.message}`));
  await page.setViewport({ width: w, height: h });
  await page.goto(b.url + query, { waitUntil: 'load' });
  await page.waitForSelector(query.includes('alone') ? '.show-alone .shw' : query.includes('empty') ? '.ixc .cv' : '.ixc .n');
  await page.evaluate(() => document.fonts.ready);
  await wait(250);
  return hands(page, errors);
}
/** What an author does, by the names they see. */
function hands(page, errors) {
  const m = page.mouse, k = page.keyboard;
  const at = async (sel, i = 0) => {
    if (Array.isArray(sel)) return sel;
    const r = await page.evaluate((s, i) => { const e = [...document.querySelectorAll(s)].at(i); if (!e) return null; if (e.closest('.insp,.found,.rows,.page,.cards')) e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, i);
    if (!r) throw new Error(`there is no ${sel}`);
    return r;
  };
  const me = {
    page, errors, at, wait,
    has: sel => page.evaluate(s => !!document.querySelector(s), sel), count: sel => page.evaluate(s => document.querySelectorAll(s).length, sel),
    text: (sel, i = 0) => page.evaluate((s, i) => [...document.querySelectorAll(s)].at(i)?.textContent ?? null, sel, i),
    project: f => page.evaluate(`(${f})(window.demo.project, window.demo)`),
    move: async sel => { const p = await at(sel); await m.move(p[0], p[1], { steps: 3 }); await wait(60); },
    click: async (sel, i) => { const p = await at(sel, i); await m.click(...p); await wait(70); },
    twice: async (sel, i) => { const p = await at(sel, i); await m.click(p[0], p[1], { count: 2 }); await wait(110); },
    /** `mid`: what to look at while the button is still down. */
    drag: async (a, b, mid) => { const p = await at(a), q = await at(b); await m.move(...p); await m.down(); await m.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 5 }); await m.move(...q, { steps: 5 }); await wait(30); const r = mid && await mid(); await m.up(); await wait(110); return r; },
    key: async (name, ...mods) => { for (const x of mods) await k.down(x); await k.press(name); for (const x of [...mods].reverse()) await k.up(x); await wait(80); },
    /** The browser only copies when the keys come with their command, as from a real keyboard. */
    clip: async what => { await k.down('Control'); await k.press(what === 'copy' ? 'c' : what === 'cut' ? 'x' : 'v', { commands: [what] }); await k.up('Control'); await wait(110); },
    type: async (sel, text) => { const p = await at(sel); await m.click(p[0], p[1], { count: 3 }); await k.type(text); await k.press('Enter'); await wait(90); },
    rail: async name => { await page.evaluate(n => [...document.querySelectorAll('.rail button')].find(x => x.textContent === n).click(), name); await wait(120); },
    /** The hand rests long enough for the other pins of a node to open. */
    rest: () => wait(360),
    choose: async (sel, value) => { await page.select(sel, value); await wait(90); },
    button: async (text, inside = '.ixc') => { const p = await page.evaluate((t, s) => { const e = [...document.querySelectorAll(`${s} button`)].find(b => b.textContent.trim() === t && b.getClientRects().length); if (!e) return null; if (e.closest('.insp,.page')) e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, text, inside); if (!p) throw new Error(`there is no button "${text}"`); await m.click(...p); await wait(100); },
    /** An empty place of the canvas, for a pan, a frame or a new node. */
    empty: async (pane = 0) => { const p = await page.evaluate(n => { const c = document.querySelectorAll('.cv')[n], r = c.getBoundingClientRect(); for (let y = r.bottom - 40; y > r.top + 30; y -= 18) for (let x = r.left + 40; x < r.right - 40; x += 18) if ([[0, 0], [14, 0], [0, 14], [-14, 0], [0, -14]].every(([a, b]) => document.elementFromPoint(x + a, y + b) === c)) return [x, y]; return null; }, pane); if (!p) throw new Error('no empty place'); return p; },
    shot: file => page.screenshot({ path: file }),
  };
  return me;
}
module.exports = { start, open, wait };
