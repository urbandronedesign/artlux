// How long one image takes here with 16 slices of one picture that moves. `node test/cut-speed.cjs`; IX_ANGLE=d3d11: the real card, for a few seconds.
const { start, open, wait } = require('./browser.cjs');
(async () => {
  const b = await start(), t = new Date().toLocaleTimeString('en-GB');
  try {
    const p = await open(b, 1440, 900, '?only');
    const measure = async () => p.page.evaluate(() => new Promise(done => {
      const own = window.requestAnimationFrame, begin = performance.now(), gaps = []; let last = begin, js = [], stop = false;
      window.requestAnimationFrame = f => own.call(window, now => { const a = performance.now(); f(now); js.push(performance.now() - a); });
      const tick = () => { const n = performance.now(); gaps.push(n - last); last = n; if (n - begin > 4000) { window.requestAnimationFrame = own; const s = a => [...a].sort((x, y) => x - y), d = js.filter(x => x > 0.3); done({ images: Math.round(gaps.length / 4), gap99: +s(gaps)[Math.floor(gaps.length * 0.99)].toFixed(1), drawn: Math.round(d.length / 4), ms: +(d.reduce((a, x) => a + x, 0) / Math.max(1, d.length)).toFixed(1), most: +Math.max(0, ...d).toFixed(1) }); } else own.call(window, tick); }; own.call(window, tick);
    }));
    const card = await p.page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; });
    console.log(t, card); console.log('one picture ', JSON.stringify(await measure()));
    await p.page.evaluate(() => { const s = (c, r) => Array.from({ length: c * r }, (_, k) => { const x = k % c / c, y = Math.floor(k / c) / r, w = 1 / c, h = 1 / r; return { name: `Slice ${k + 1}`, input: 'Picture', part: [x, y, w, h], cornerPin: { tl: [x, y], tr: [x + w, y], br: [x + w, y + h], bl: [x, y + h] } }; }); window.demo.set(undefined, s(4, 4)); }); await wait(500);
    console.log('16 slices   ', JSON.stringify(await measure()));
    await p.page.evaluate(() => window.demo.set(undefined, window.demo.pieces.map((x, k) => ({ ...x, ...k % 2 && { softEdge: { left: 0.2, right: 0.2, top: 0, bottom: 0, gamma: 2.2 } }, ...k % 3 === 0 && { projMask: { keep: true, polys: [[[0.1, 0.1], [0.9, 0.2], [0.5, 0.9]]] } } })))); await wait(500);
    console.log('edges, masks', JSON.stringify(await measure()));
    await p.page.evaluate(() => { const round = Array.from({ length: 96 }, (_, i) => [0.5 + 0.5 * Math.cos(i / 48 * Math.PI), 0.5 + 0.5 * Math.sin(i / 48 * Math.PI)]); window.demo.set(undefined, window.demo.pieces.map(({ softEdge, ...x }) => ({ ...x, projMask: { keep: true, polys: [round] } }))); }); await wait(500);
    console.log('16 ellipses ', JSON.stringify(await measure())); await p.page.close();
  } finally { await b.stop(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
