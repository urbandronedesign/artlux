// Opens own-page with the pages of the studio and of the table in it, built and closed in as in the app, each in a process of its own. Nobody sees a window.
const path = require('node:path');
const root = path.join(__dirname, '../../..'), scene = path.join(root, 'packages/ix-scene'), { build, card, serve, chrome } = require(path.join(scene, 'test/browser.cjs'));

/** `dir`: an empty folder of the caller, who also closes the `servers` and the browser. `assets`: of the project. */
exports.open = async function open(dir, servers, assets = path.join(root, 'packages/ix-help/assets'), size = { width: 1280, height: 720 }) {
  for (const [out, page, from] of [['app', 'index.html', __dirname], ['studio', 'index.html', path.join(scene, 'src/studio-page')], ['table', 'index.html', path.join(scene, 'src/table-page')]]) await build(path.join(dir, out), page, from);
  const { studioPolicy } = await import('../../../packages/ix-scene/src/studio-page/link.ts'), { tablePolicy } = await import('../../../packages/ix-scene/src/table-page/link.ts');
  const app = await serve(path.join(dir, 'app'), { assets }); servers.push(app);
  const closed = async (name, policy, at) => { let rules = ''; const s = await serve(path.join(dir, name), {}, (_, a) => { a.setHeader('content-security-policy', rules); return false; }, at); servers.push(s); rules = policy(s.url.slice(0, -1), app.url.slice(0, -1)); return `${s.url}index.html`; };
  const studio = await closed('studio', studioPolicy, '127.0.0.2'), table = await closed('table', tablePolicy, '127.0.0.3');
  const browser = await require(require.resolve('puppeteer-core', { paths: [scene, root] })).launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), protocolTimeout: 120000, defaultViewport: size, args: ['--no-first-run', ...card(), '--site-per-process', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  try {
    const p = await browser.newPage(), errors = [];
    p.on('console', m => { if (['error', 'warn'].includes(m.type()) && !/Program Info Log[^]*warning X|GPU stall/.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); }); p.on('pageerror', e => errors.push(`thrown: ${e.message}`));
    await p.setRequestInterception(true); p.on('request', r => { if (/^(blob|data):/.test(r.url()) || servers.some(s => r.url().startsWith(s.url))) void r.continue(); else { errors.push(`it asks the network for ${r.url()}`); void r.abort(); } });
    await p.goto(`${app.url}index.html?studio=${encodeURIComponent(studio)}&table=${encodeURIComponent(table)}`); await p.waitForFunction("window.ready === true").catch(e => { throw new Error([e.message, ...errors].join("\n")); });
    return { p, errors, browser };
  } catch (e) { await browser.close().catch(() => {}); throw e; }
};
