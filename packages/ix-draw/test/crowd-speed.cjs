// Many copies on the real graphics card, in a window that nobody sees: `IX_ANGLE=default node packages/ix-draw/test/crowd-speed.cjs <file.json> [runs] [count,count]`.
// It writes every time that it took, and a table of the middle and the spread (the 10th and the 90th of 100). It never says the name of the card in the file.
const fs = require('node:fs'), os = require('node:os'), [out, runs = '3', counts = '1000,10000,100000', only = ''] = process.argv.slice(2);
const WAYS = ['the camera moves', 'the source moves', 'all copies change', 'a list changes', 'they move', '1 place pushes', '12 places push'];
/** The test may ask for more than the app allows. */
const at = (l, q) => { const s = l.slice().sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(2) : NaN; }, wait = ms => new Promise(q => setTimeout(q, ms));
/** How busy the processor of this PC is by itself. */
const load = async () => { const t = () => os.cpus().reduce((n, c) => { const s = Object.values(c.times).reduce((a, b) => a + b); return [n[0] + s, n[1] + c.times.idle]; }, [0, 0]), a = t(); await wait(400); const b = t(); return Math.round(100 - (b[1] - a[1]) / (b[0] - a[0]) * 100); };
(async () => {
  const w = await require('./window.cjs').open('crowd.html'), all = [];
  try {
    await w.run('(async () => { for (let i = 0; i < 500 && !window.crowd; i++) await new Promise(q => setTimeout(q, 20)); })()'); const card = await w.run('document.title'); console.log(new Date().toISOString(), card);
    if (/basic render|warp|swiftshader|llvmpipe/i.test(card)) console.log('NOT a real card');
    for (let run = 0; run < +runs; run++) for (const count of counts.split(',').map(Number)) for (const thing of ['boxes', 'trees']) for (const height of [1080, 2160]) for (const shadow of [true, false]) for (const way of WAYS) for (const card of [true, false]) {
      if (only && !new RegExp(only).test(`${count} ${thing} ${height} ${shadow ? 'shadow' : 'bare'} ${way} ${card ? 'card' : 'processor'}`)) continue;
      const busy = await load(), r = { count, thing, way, height, shadow, card, way2: card ? 'card' : 'processor' }, t = await w.run(`window.crowd.row(${JSON.stringify({ ...r, frames: count > 50000 ? 24 : 40 })})`);
      all.push({ ...r, run, busy, ...t }); console.log(run, count, thing, height, shadow ? 'shadow' : 'bare', way, card ? 'CARD' : 'processor', '| js', at(t.js, 0.5), 'gpu', at(t.gpu, 0.5), 'all', at(t.all, 0.5), 'points', at(t.points, 0.5), 'placing', at(t.placing, 0.5), 'hang', at(t.hang, 0.5), 'sending', at(t.sending, 0.5), `${(t.sent / 1e6).toFixed(2)} MB`, 'calls', t.calls, 'tris', t.triangles, 'busy', busy, t.said.join()); fs.writeFileSync(out, JSON.stringify(all));
    }
    if (w.errors.length) console.log([...new Set(w.errors)].join('\n').slice(0, 3000));
  } finally { await w.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
