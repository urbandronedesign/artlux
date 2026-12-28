// The Sea [3D] in a window that nobody sees: `node packages/ix-draw/test/sea-real.cjs [line|dry|kinds|dive|repeat|foam|cost]`. `cost` only when asked, with IX_ANGLE=default. It ends with 1 when something is not as it has to be.
const assert = require('node:assert/strict'), all = ['line', 'dry', 'kinds', 'dive', 'repeat', 'foam'], want = process.argv.slice(2);
/** Runs in the page. Black is what a broken sum on the card leaves, so it is counted. */
const TOOLS = `window.black = i => { let n = 0; for (let k = 0; k < i.data.length; k += 4) if (i.data[k + 3] > 250 && i.data[k] + i.data[k + 1] + i.data[k + 2] < 6) n++; return n / (i.data.length / 4); };
window.apart = (a, b, from = 0, to = 1) => { let m = 0; const w = a.width * 4; for (let k = Math.floor(from * a.height) * w; k < Math.floor(to * a.height) * w; k++) m = Math.max(m, Math.abs(a.data[k] - b.data[k])); return m; };0`;
const CHECK = {
  /** With and without the water that climbs on the glass: the middle of the rows that change is the line. */
  line: [async () => {
    const out = {}, H = 540, look = (o, wide) => window.sea.look({ t: 5.5, width: 960, height: H, only: true, ...o, camera: { Y: -60, 'Target Y': -60, 'Shift Y': 0 }, more: { 'Line Width': wide, Bend: 0, Specks: 0, Foam: 0 } });
    for (const [name, o] of Object.entries({ drawn: {}, real: { photo: true }, quiet: { photo: true, rich: 0 } })) {
      const a = await look(o, 0), b = await look(o, 6), all = [];
      for (const x of [60, 200, 333, 480, 620, 700]) { let y = 0, sum = 0; for (let v = 0; v < H; v++) { const k = (v * 960 + x) * 4, d = [0, 1, 2].reduce((q, c) => q + Math.abs(a.data[k + c] - b.data[k + c]), 0); if (d > 2) { y += d * (v + 0.5); sum += d; } } y /= sum; const one = 2 * 1744 * Math.tan(16 * Math.PI / 180) / H; all.push([y, H / 2 - (window.sea.place((x + 0.5 - 480) * one, 0, 5.5) + 60) / one]); }
      out[name] = all;
    }
    return out;
  }, r => { for (const [k, l] of Object.entries(r)) for (const [is, has] of l) assert.ok(Number.isFinite(is) && Math.abs(is - has) < 1.6, `${k}: the line is at row ${is?.toFixed(1)}, the wave at ${has.toFixed(1)}`); assert.ok(new Set(r.real.map(x => Math.round(x[0]))).size > 2, 'it is a wave'); }],
  dry: [async () => { const o = { photo: true, t: 3, width: 960, height: 540 }, wet = await window.sea.look(o), dry = await window.sea.look({ ...o, water: false }), again = await window.sea.look(o); return { front: window.apart(wet, dry, 0.86, 1), sea: window.apart(wet, dry, 0.6, 0.75), again: window.apart(wet, again) }; },
    r => { assert.ok(r.front <= 1, `what stands before the cut is not coloured: ${r.front}`); assert.ok(r.sea > 40); assert.equal(r.again, 0, 'the same time is the same picture'); }],
  kinds: [async () => {
    const out = {}, s = { width: 640, height: 360, t: 2 }, kinds = { best: { edges: 'Best' }, fast: { edges: 'Fast' }, flat: { camera: { Flat: true } }, 'clear ground': { opacity: 0 }, 'a month': { t: 86400 * 30 }, 'no line': { more: { 'Line Width': 0 } }, 'all off': { more: { Rays: 0, 'Light Net': 0, Foam: 0, Specks: 0, Ripples: 0, Bend: 0 } }, 'all on': { more: { Rays: 1, 'Light Net': 1, Foam: 1, Specks: 1, Ripples: 1, Bend: 4, Drops: 1 } }, 'no wave': { more: { 'Wave Height': 0 } }, 'film, glow, focus': { effects: { Tone: 'Film', Bloom: 0.5, Focus: 1700, Blur: 0.4 } }, fog: { fog: { Near: 1500, Far: 9000 }, only: true } };
    for (const photo of [false, true]) for (const [k, o] of Object.entries(kinds)) { const r = await window.sea.see({ ...s, photo, ...o }), i = await window.sea.look({ ...s, photo, ...o }); out[`${photo ? 'real' : 'drawn'}, ${k}`] = [window.black(i), r.said.join('|')]; }
    return out;
  }, r => { for (const [k, [black, said]] of Object.entries(r)) { assert.ok(black < 0.001, `${k}: black ${black}`); assert.equal(said, '', k); } }],
  dive: [async () => {
    const out = {};
    for (const photo of [false, true]) for (const Y of [400, 60, -40, -60, -67, -74, -100, -180, -260]) for (const [k, Cut] of [['before the glass', 0], ['in the water', 2000]]) out[`${photo ? 'real' : 'drawn'}, ${k}, ${Y}`] = window.black(await window.sea.look({ photo, t: 4, width: 480, height: 270, camera: { Y, Z: 700, 'Target Y': Y, 'Shift Y': 0 }, more: { Cut } }));
    for (const Y of [2500, 18000, 35000]) out[`straight down, ${Y}`] = window.black(await window.sea.look({ photo: true, only: true, t: 7, width: 1920, height: 1080, camera: { X: 0, Y, Z: 0, 'Target X': 0, 'Target Y': 0, 'Target Z': -1, 'Shift Y': 0 }, more: { Cut: 30000, Right: 100000 } }));
    return out;
  }, r => { for (const [k, black] of Object.entries(r)) assert.ok(/straight/.test(k) ? black === 0 : black < 0.001, `${k}: black ${black}`); }],
  /** A middle piece of the sea from above, laid over the picture at other places: nowhere farther than three waves does it fit again. */
  repeat: [async () => {
    const out = {}, N = 720, P = 220;
    for (const Y of [9000, 16000]) {
      const i = await window.sea.look({ photo: true, only: true, t: 7, width: N, height: N, camera: { X: 0, Y, Z: 0, 'Target X': 0, 'Target Y': 0, 'Target Z': -1, 'Shift Y': 0 }, more: { 'Wave Height': 26, Cut: 30000, Right: 100000 } }), unit = 2 * Y * Math.tan(16 * Math.PI / 180) / N;
      const g = new Float32Array(N * N), f = new Float32Array(N * N), sum = new Float64Array((N + 1) * (N + 1)); for (let k = 0; k < N * N; k++) g[k] = i.data[k * 4 + 1];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) sum[(y + 1) * (N + 1) + x + 1] = g[y * N + x] + sum[y * (N + 1) + x + 1] + sum[(y + 1) * (N + 1) + x] - sum[y * (N + 1) + x];
      // Without the large soft differences of light: only the waves are compared.
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = Math.max(0, x - 12), b = Math.min(N, x + 13), c = Math.max(0, y - 12), d = Math.min(N, y + 13); f[y * N + x] = Math.max(-30, Math.min(30, g[y * N + x] - (sum[d * (N + 1) + b] - sum[c * (N + 1) + b] - sum[d * (N + 1) + a] + sum[c * (N + 1) + a]) / ((b - a) * (d - c)))); }
      const s = (N - P) / 2, most = s - 1, least = 270 * 3 / unit; let best = 0, own = 0; for (let y = 0; y < P; y += 2) for (let x = 0; x < P; x += 2) own += f[(s + y) * N + s + x] ** 2;
      for (let v = 0; v <= most; v++) for (let u = -most; u <= most; u++) { if (Math.hypot(u, v) < least) continue; let q = 0, e = 0; for (let y = 0; y < P; y += 2) for (let x = 0; x < P; x += 2) { const a = f[(s + y) * N + s + x], b = f[(s + y + v) * N + s + x + u]; q += a * b; e += b * b; } best = Math.max(best, q / Math.sqrt(own * e)); }
      out[Y] = best;
    }
    return out;
  }, r => { console.log('  fits again by', JSON.stringify(r)); for (const [k, v] of Object.entries(r)) assert.ok(v < 0.2, `${k} high: the sea repeats itself, ${v}`); }],
  /** FoamRing, Wake and FoamPatch: white where they are and nowhere else, from above and from the side, in both looks. More rings than before must not stop the picture: a list on the card cannot grow. */
  foam: [async () => {
    const out = {}, o = { photo: true, only: true, t: 7, width: 960, height: 540, camera: { X: 0, Y: 3200, Z: -500, 'Target X': 0, 'Target Y': 0, 'Target Z': -501, 'Shift Y': 0 }, more: { Cut: 30000, Right: 100000, Scale: 180, 'Wave Height': 10, Foam: 0 } }, side = { ...o, camera: { X: 0, Y: 700, Z: 1100, 'Target X': 0, 'Target Y': -67, 'Target Z': -200, 'Shift Y': 0 } };
    // Where a place on the water is from above, in pixels.
    const at = (x, z) => { const one = 2 * 3267 * Math.tan(16 * Math.PI / 180) / 540; return [480 + x / one, 270 + (z + 500) / one]; }, whiter = (a, b, x, y, r) => { let n = 0; for (let v = Math.round(y - r); v <= y + r; v++) for (let u = Math.round(x - r); u <= x + r; u++) { const k = (v * 960 + u) * 4; if (b.data[k] - a.data[k] > 40) n++; } return n; };
    const bare = await window.sea.look({ ...o, farm: 'bare' }), foam = await window.sea.look({ ...o, farm: 'foam' }), told = [];
    out.pile = whiter(bare, foam, ...at(0, 0), 12); out.wake = whiter(bare, foam, ...at(-560, 310), 12); out.patch = whiter(bare, foam, ...at(380, 220), 12); out.open = whiter(bare, foam, ...at(0, -700), 40);
    for (const rings of [10, 100, 30]) { const r = await window.sea.see({ ...o, farm: 'foam', rings }), i = await window.sea.look({ ...o, farm: 'foam', rings }); told.push(...r.said); out[`rings ${rings}`] = [0, 9, rings - 1].map(k => whiter(bare, i, ...at((k % 10 - 4.5) * 200, (Math.floor(k / 10) - 4.5) * 80), 9)); }
    out.side = window.apart(await window.sea.look({ ...side, farm: 'bare' }), await window.sea.look({ ...side, farm: 'foam' })); const drawn = { ...o, more: { ...o.more, Look: 'Drawn' } }; out.drawn = window.apart(await window.sea.look({ ...drawn, farm: 'bare' }), await window.sea.look({ ...drawn, farm: 'foam' }));
    out.dry = (await window.sea.see({ ...o, farm: 'foam', water: false })).said; out.told = told; return out;
  }, r => { console.log('  whiter pixels', JSON.stringify(r)); assert.ok(r.pile > 8 && r.wake > 8 && r.patch > 30, 'each is there'); assert.equal(r.open, 0, 'and nowhere else'); for (const k of [10, 100, 30]) assert.ok(r[`rings ${k}`].every(n => n > 6), `${k} rings`); assert.ok(r.side > 60 && r.drawn > 60); assert.deepEqual(r.told, []); }],
  cost: [() => window.sea.cost(8), r => console.log(r)],
};
(async () => {
  const w = await require('./window.cjs').open('sea.html'); let bad = 0;
  try {
    await w.run('(async () => { for (let i = 0; i < 1000 && !window.sea; i++) await new Promise(q => setTimeout(q, 20)); })()'); await w.run(TOOLS);
    for (const k of want.length ? want : all) { const s = Date.now(); try { CHECK[k][1](await w.run(CHECK[k][0])); console.log(`ok   ${k} ${Date.now() - s} ms`); } catch (e) { bad++; console.log(`BAD  ${k}: ${e.message}`); } }
    const said = w.errors.filter(x => !/X4122|X4000/.test(x) && /rror/.test(x)); if (said.length) { bad++; console.log(said.join('\n').slice(0, 3000)); }
  } finally { await w.stop(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
