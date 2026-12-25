// node packages/ix-draw/test/look.cjs [three-d|two-d|shaders] [--only <part of a name>] [--out <file.png>] [--wide 480] [--across 4]
// Draws the cases of test/page/cases-<part>.ts in a hidden window, and writes one contact sheet. Look at it.
const os = require('node:os'), path = require('node:path'), a = process.argv.slice(2), opt = (n, or) => { const i = a.indexOf(`--${n}`); return i < 0 ? or : a.splice(i, 2)[1]; };
(async () => {
  const only = opt('only', ''), wide = Number(opt('wide', 480)), across = Number(opt('across', 4)), out = path.resolve(opt('out', path.join(os.tmpdir(), 'ix-draw-sheet.png'))), w = await require('./window.cjs').open('index.html');
  try { const r = await w.run((o, p, w, x) => window.ix.sheet(o, p, w, x), only, a[0] ?? '', wide, across); w.save(out, r.url); console.log(`${r.many} pictures: ${out}`); for (const l of [...r.problems, ...new Set(w.errors)]) console.log(`  ${l}`); } finally { await w.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
