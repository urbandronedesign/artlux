// Makes the two icons of the page from the icon of the app. `node test/icons.cjs`, only when that one changes. A corner that is cut away is the work of the phone, so the ground goes to the edge.
const fs = require('node:fs'), path = require('node:path'), { chrome } = require('./browser.cjs');
(async () => {
  const b = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true }), svg = fs.readFileSync(path.join(__dirname, '../../../src/interactive/main/icon.svg'), 'utf8').replace('rx="224"', 'rx="0"');
  try { for (const n of [180, 512]) { const p = await b.newPage(); await p.setViewport({ width: n, height: n }); await p.setContent(`<style>body{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>${svg}`); await p.screenshot({ path: path.join(__dirname, `../src/page/public/icon-${n}.png`) }); } } finally { await b.close(); }
})();
