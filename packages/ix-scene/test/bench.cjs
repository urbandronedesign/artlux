// node test/bench.cjs [folder for the pictures]: what the fades cost and how they look, at 3840 × 2160.
const fs = require('node:fs'), path = require('node:path'), { start } = require('./browser.cjs');
const out = process.argv[2];
(async () => {
  const b = await start('bench.html'), run = (f, ...a) => b.page.evaluate((f, a) => window.bench[f](...a), f, a);
  try {
    console.log('graphics card:', b.gpu, b.soft ? '— SOFTWARE, the times mean nothing' : '');
    for (const [name, way, w] of [['only the background', 'grain', [0, 0, 0]], ['three layers, no fade', 'grain', [1, 1, 1]], ['fade: see-through copies', 'copies', 'moving'], ['fade: alphaHash', 'hash', 'moving'], ['fade: grain', 'grain', 'moving']]) console.log(name.padEnd(28), JSON.stringify(await run('measure', way, w)));
    for (const way of ['copies', 'hash', 'grain']) console.log('far from the truth, 0 to 255:', way.padEnd(7), 'half gone', JSON.stringify(await run('truth', way, [0.5, 0, 0])), 'one to another', JSON.stringify(await run('truth', way, [0.5, 0.5, 0])));
    if (out) {
      fs.mkdirSync(out, { recursive: true });
      for (const way of ['copies', 'hash', 'grain']) {
        for (const w of [0, 0.5, 1]) b.save(path.join(out, `${way}-${w}.png`), await run('shot', way, [w, 0, 0]));
        b.save(path.join(out, `${way}-change.png`), await run('shot', way, [0.5, 0.5, 0]));
        b.save(path.join(out, `${way}-change-close.png`), await run('shot', way, [0.5, 0.5, 0], 1500, 800, 640, 420, 2));
      }
    }
    if (b.errors.length) console.log(b.errors.join('\n'));
  } finally { await b.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
