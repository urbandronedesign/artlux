// node packages/ix-scene/preview.cjs <folder>: the scene in your browser, with a control for each input. It is loaded again at each save.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { build, serve } = require('./test/browser.cjs'), { notScene } = require('./test/scene-check.cjs');

/** Opens nothing: gives the address, and `close`. */
async function preview(folder) {
  const full = fs.realpathSync.native(path.resolve(folder)), name = path.basename(full), built = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-scene-preview-')), open = new Set();
  await build(built, 'preview.html');
  const server = await serve(built, { [name]: full }, (q, a) => {
    if (q.url !== '/changes') return false;
    a.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); a.write(':\n\n');
    open.add(a); a.on('close', () => open.delete(a));
    return true;
  });
  // An editor writes a file in several steps: one message, when it is quiet.
  let soon = null;
  const watch = fs.watch(full, { recursive: true }, () => { clearTimeout(soon); soon = setTimeout(() => { for (const a of open) a.write('data: saved\n\n'); }, 120); });
  return { url: `${server.url}preview.html?scene=${encodeURIComponent(name)}`, close: () => { clearTimeout(soon); watch.close(); server.close(); fs.rmSync(built, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } };
}
module.exports = { preview };

if (require.main === module) (async () => {
  const args = process.argv.slice(2), folder = args.find(a => !a.startsWith('-')), wrong = folder ? notScene(folder) : null;
  if (!folder || wrong || args.includes('--help')) { (wrong ? console.error : console.log)(wrong ?? 'node packages/ix-scene/preview.cjs <folder of a scene> [--no-open]\nShows the scene in your browser and loads it again at each save. --no-open: only prints the address.'); process.exit(wrong ? 2 : 0); }
  const p = await preview(folder);
  console.log(`${p.url}\nSave a file of ${path.resolve(folder)} and look. Ctrl+C ends it.`);
  if (!args.includes('--no-open')) { const [c, a] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', p.url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [p.url]]; spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
  const end = () => { p.close(); process.exit(0); };
  process.on('SIGINT', end); process.on('SIGTERM', end);
})().catch(e => { console.error(e.message); process.exit(1); });
