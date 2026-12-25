// The built page in an installed Chrome or Edge that nobody sees. The name 192.168.0.10 leads to this PC: so the page stands on plain http as on a phone, where a browser gives it less than on 127.0.0.1.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const here = path.join(__dirname, '..'), wait = ms => new Promise(r => setTimeout(r, ms));
const chrome = () => [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
async function build(to) { const { build } = await import('vite'); await build({ configFile: path.join(here, 'vite.config.ts'), logLevel: 'warn', build: { outDir: to } }); return to; }
async function start() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-remote-')), page = await build(path.join(tmp, 'page'));
  const browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(tmp, 'profile'), args: ['--no-first-run', '--host-resolver-rules=MAP 192.168.0.10 127.0.0.1', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=HttpsUpgrades'] });
  return { browser, page, stop: async () => { await browser.close().catch(() => {}); await wait(200); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
}
module.exports = { start, build, chrome, wait };
