// node test/host.cjs [folder for pictures]: the host itself, on the real graphics card: life, faults, fingers, camera, loss of the
// card, reload, and its cost at 3840 × 2160. The scene files are written here, or come from examples/ and test/bad/.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { start, chrome } = require('./browser.cjs'), { check } = require('./scene-check.cjs');
const out = process.argv[2], ex = path.join(__dirname, '../examples'), bad = path.join(__dirname, 'bad'), began = Date.now();
const EXAMPLES = ['water', 'stones', 'cards', 'template', 'pucks'];
const WANT = { loop: /endless loop.*in update\(\) \(loop\/scene\.js, line 5\)/i, typo: /inputs\.wind is not in scene\.json\. Did you mean "Wind"/, 'puck-field': /at\.x and at\.y/, 'text-fade': /Season = summer arrived/, untouchable: /nothing can be touched/, 'made-once': /made in make\(\)/, 'chance-in-make': /Math\.random in scene\.js, line 2/, chance: /same picture/, 'adds-up': /same picture/, 'leaves-behind': /200 times/, 'not-a-number': /not a number/, throws: /line 7/, unannounced: /"Opened"/, slow: /4 ms/, network: /network/, mistake: /line 4/, 'own-three': /Take THREE/, shader: /refuses a shader/ };

// A layer of one box, with what the test wants to see from outside in window.log.
const box = (body, about = {}) => ({ 'scene.json': JSON.stringify({ scene: 1, name: 'x', inputs: [{ name: 'V', kind: 'number', value: 0 }], events: ['Go'], ...about }),
  'scene.js': `export default ({ THREE, table }) => ({ layer({ seed }) {\nconst group = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 'red' }), o = new THREE.Mesh(new THREE.BoxGeometry(100, 20, 100), m);\no.position.set(400, 10, 400); o.userData.touch = true; group.add(o); const log = window.log;\n${body}\n} });` });

async function tests(b, ok) {
  // Runs in the page. `L`: a layer that is alive; `D`: one image.
  const run = (f, ...a) => b.page.evaluate(`(async (...a) => { const w = window, L = (run, file, o = {}) => ({ run, node: 'layer', file, since: 0, inputs: {}, ...o }), D = o => w.host.draw({ ...w.base(), ...o }), tap = (x, y, id = 1) => ['down', 'up'].map(phase => ({ kind: 'finger', id, phase, at: { x, y } })); return (${f})(w, L, D, tap, ...a); })(...${JSON.stringify(a)})`);
  const write = files => b.page.evaluate(f => { Object.assign(window.written, f); window.log = []; }, files);

  await write({ a: box(`return { group, update({ inputs, dt, since, t }) { log.push(['a', inputs.V, dt, since]); if (inputs.V === 9) throw new Error('nine'); m.color.setHSL(inputs.V / 10, 1, 0.5); }, finger(f, emit) { log.push([f.kind, Math.round(f.x), !!f.hit]); if (f.kind === 'cancel') emit('Go', 'late'); }, tap(h, emit) { emit('Go', [1]); emit('Go', h.object); log.emit = emit; }, dispose() { log.push('gone'); } };`), b: box(`o.position.x = 900; return { group };`) });
  await run(async (w) => w.host.load(['a', 'b', 'stones', 'water']));

  let r = await run((w, L, D) => { const k = []; for (let i = 0; i < 70; i++) { const p = D({ t: i * 10, scene: { kind: 'mix', a: w.pic(1), b: w.pic(2), amount: 0.5 }, layers: [L(1, 'a', { inputs: { V: 9 } }), L(2, 'b')] }); k.push([p.problems.map(x => [x.run, x.text]), w.inner().live.size]); } const good = D({ t: 800, scene: w.pic(1), layers: [L(1, 'a')] }); for (let i = 0; i < 60; i++) D({ t: 810 + i, scene: w.pic(1), layers: [L(1, 'a')] }); return { first: k[1], last: k[69], good: good.problems.length, end: D({ t: 900, scene: w.pic(1), layers: [L(1, 'a')] }).problems.length }; });
  ok('an update that throws hurts only its layer, and comes back when it is repaired', () => { assert.deepEqual(r.first[0].map(x => x[0]), [1]); assert.match(r.first[0][0][1], /nine \(a\/scene\.js, line 4\)/); assert.match(r.last[0][0][1], /hidden/); assert.equal(r.end, 0); });

  r = await run((w, L, D, tap) => { D({ layers: [] }); w.log.length = 0; const one = { scene: w.pic(3), layers: [L(3, 'a')] }; D(one); const t = D({ ...one, t: 20, touches: tap(400, 400) }); const go = D({ ...one, t: 30, touches: tap(100, 100) }), down = D({ ...one, t: 40, touches: [tap(400, 400)[0]] }); const end = D({ t: 50, layers: [] }); w.log.emit('Go'); const after = D({ t: 60, layers: [] }); return { t, go: go.events, end: end.events, after: after.events, log: w.log.filter(x => typeof x === 'string' || typeof x[0] === 'string' && x[0] !== 'a') }; });
  ok('fingers: a tap goes out, what is not plain does not; a layer that goes cancels its finger, then is silent', () => { assert.deepEqual(r.t.events, [{ run: 3, node: 'layer', pin: 'Go', data: [1] }]); assert.match(r.t.problems.map(p => p.text).join(), /cannot travel/); assert.equal(r.go.length, 0); assert.deepEqual(r.log.map(x => x[0]).slice(-2), ['cancel', 'g']); assert.deepEqual(r.end, []); assert.deepEqual(r.after, []); });

  r = await run((w, L, D) => { const n = [], p = (weight, since = 0) => { D({ t: 5, background: w.at(w.pic(0), weight), layers: [L(0, 'a', { since })] }); return w.inner().live.size; }; w.log.length = 0; n.push(p(0)); n.push(D({ t: 6, layers: [L(0, 'a')] }) && w.inner().live.size); const kept = w.log.filter(x => x[0] === 'a').length; p(1, 700); return { n, kept, gone: w.log.filter(x => x === 'gone').length, since: w.log.at(-1)[3] }; });
  ok('weight 0, or out of every picture: kept and updated. A new visit of run 0: made again', () => { assert.deepEqual(r.n, [1, 1]); assert.equal(r.kept, 2); assert.equal(r.gone, 1); assert.equal(r.since, 700); });

  r = await run((w, L, D, tap) => {
    D({ layers: [] }); w.log.length = 0; const l = L(3, 'a', { inputs: { V: 4 }, since: 5 }), f = (t, amount, layers, touches = []) => D({ t, touches, scene: { kind: 'mix', a: w.pic(3), b: w.pic(4), amount }, layers });
    f(10, 0, [l]); f(20, 0, [l], [tap(400, 400)[0]]); const out = [];
    for (const [t, k] of [[30, 0.1], [40, 0.3], [50, 0.45]]) out.push(f(t, k, [L(4, 'b')], tap(400, 400, 2)));
    const p = w.pixels(), log = [...w.log], ending = out[2].ending;
    // A reload: another host, which only knows what the app gives it.
    D({ layers: [] }); const again = f(50, 0.45, [L(4, 'b'), ...ending]), d = w.differ(p, w.pixels()), next = f(60, 0.5, [L(4, 'b')]).ending.length; const left = D({ t: 70, scene: w.pic(4), layers: [L(4, 'b')] });
    return { log, ending, d, next, events: out.flatMap(o => o.events), left: left.ending.length, live: w.inner().live.size, seen: again.ending.length };
  });
  ok('a block that has ended fades out: last inputs, its time runs, no finger, no event; the same after a reload', () => { assert.deepEqual(r.ending, [{ run: 3, node: 'layer', file: 'a', since: 5, inputs: { V: 4 }, ended: true }]); assert.equal(r.events.length, 0); assert.equal(r.log.filter(x => x[0] === 'cancel').length, 1); assert.equal(r.log.filter(x => x[0] === 'down').length, 1); assert.deepEqual(r.log.filter(x => x[0] === 'a').slice(-3), [['a', 4, 10, 5], ['a', 4, 10, 5], ['a', 4, 10, 5]]); assert.ok(!r.log.includes('gone')); assert.equal(r.d, 0); assert.deepEqual([r.seen, r.next, r.left, r.live], [1, 1, 0, 1]); });

  await write({ zoom: box(`o.position.set(1500, 10, 800); return { group, view: { x: 1500, y: 800, width: 166 }, update({ pucks }) { log.push(pucks.map(p => Math.round(p.at.x))); }, tap(h, emit) { emit('Go'); } };`) });
  await run(w => w.host.load(['a', 'b', 'stones', 'water', 'zoom']));
  r = await run((w, L, D, tap) => { const l = { scene: w.pic(5), layers: [L(5, 'zoom')], pucks: [{ puck: 1, at: { x: 0, y: 467 }, angle: 0, turned: 0, state: 'here' }] }; D(l); const v = D({ ...l, t: 10, touches: tap(830 - 400, 467) }), half = D({ ...l, scene: w.at(w.pic(5), 0.5) }).view; return { v: v.view, e: v.events.length, p: w.log.at(-2), half, back: D({ layers: [] }).view }; });
  ok('camera: a layer zooms, fingers and pucks follow, and it comes back', () => { assert.ok(Math.abs(r.v.width - 166) < 1e-6); assert.equal(r.e, 1); assert.deepEqual(r.p, [1417]); assert.ok(r.half.width > 500 && r.half.width < 540); assert.equal(r.back.width, 1660); });

  await write({ lamp: box(`group.add(new THREE.PointLight('white', 1e6)); return { group };`) });
  r = await run(async (w, L, D) => { await w.host.load(['a', 'b', 'stones', 'water', 'lamp']); const bg = { background: w.pic(0), layers: [L(0, 'water')] }; for (let i = 0; i < 3; i++) D(bg); const before = w.host.renderer.info.programs.length, cost = []; const o = p => cost.push(p.measure.render); for (let i = 0; i < 20; i++) o(D({ ...bg, t: i })); const usual = w.med(cost); const first = D({ ...bg, scene: w.at(w.pic(6), 0.5), layers: [L(0, 'water'), L(6, 'stones')] }), lamp = D({ ...bg, scene: w.pic(7), layers: [L(0, 'water'), L(7, 'lamp')] }); return { more: w.host.renderer.info.programs.length - before, usual, first: first.measure.render, lamp: lamp.problems.map(p => p.text) }; });
  ok(`a block that comes makes no new shader (its first image: ${r.first.toFixed(1)} ms, usual worst ${r.usual.worst} ms); a light in a layer is off, and said`, () => { assert.equal(r.more, 0); assert.match(r.lamp.join(), /brings a light/); });

  // Files: cut in pieces, a model with its file beside it, a picture, and nothing outside.
  await write({ parts: { 'scene.json': '{ "scene": 1, "name": "Parts" }', 'scene.js': `import { side } from './lib/side.js';\nexport default async function make({ THREE, assets }) { const g = await assets.gltf('models/tri.gltf'), t = await assets.texture('dot.png'), no = []; for (const p of ['../a/scene.js', 'https://192.0.2.1/x', 'none.txt']) await assets.text(p).catch(e => no.push(e.message)); window.log.push(no); return { layer() { const group = new THREE.Group(), o = assets.copy(g.scene); o.traverse(x => { if (x.isMesh) x.material = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); }); o.scale.setScalar(side()); group.add(o); return { group }; } }; }`, 'lib/side.js': `import { K } from '../k.js';\nexport const side = () => K;`, 'k.js': 'export const K = 500;' } });
  r = await run(async (w, L, D) => {
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]), c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#0f0'; g.fillRect(0, 0, 4, 4); const png = new Uint8Array(await (await new Promise(q => c.toBlob(q))).arrayBuffer());
    Object.assign(w.written.parts, { 'dot.png': png, 'models/tri.bin': new Uint8Array(pos.buffer), 'models/tri.gltf': JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 0, 1] }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ uri: 'tri.bin', byteLength: 36 }] }) });
    w.log.length = 0; await w.host.load(['a', 'b', 'stones', 'water', 'parts']); const p = D({ scene: w.pic(8), layers: [L(8, 'parts')] }), px = w.pixels(); let green = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 1] > 200 && px[i] < 20) green++; return { problems: p.problems, green: green / (px.length / 4), no: w.log[0] };
  });
  ok('files: code in pieces, a model, a texture; nothing outside the folder', () => { assert.deepEqual(r.problems, []); assert.ok(Math.abs(r.green - 500 * 500 / 2 / (1660 * 934)) < 0.005, String(r.green)); assert.equal(r.no.length, 3); });

  r = await run(async (w, L, D) => { const one = { t: 77, scene: w.pic(9), layers: [L(9, 'b')] }, red = p => { let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] > 100 && p[i + 2] < 60) n++; return n; }, blue = p => { let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i + 2] > 100 && p[i] < 60) n++; return n; }; D(one); const n1 = red(w.pixels()), js = w.written.b['scene.js']; w.written.b['scene.js'] = js.replace("'red'", "'blue'"); await w.host.reload('b'); D(one); const n2 = blue(w.pixels()); w.written.b['scene.js'] = js.replace('return {', 'return {{'); await w.host.reload('b'); const p = D(one); return { n1, n2, n3: blue(w.pixels()), p: p.problems.map(x => [x.run, x.text]) }; });
  ok('the author saves: the new version is shown; a wrong one is said with its line, and the last good one plays on', () => { assert.ok(r.n1 > 500 && r.n2 === r.n1 && r.n3 === r.n1, JSON.stringify(r)); assert.equal(r.p[0][0], 9); assert.match(r.p[0][1], /line 4\)/); });

  const whole = async () => run(async (w, L, D) => { await w.host.load(['stones', 'water']); const f = { t: 123456, seed: 42, background: w.pic(0), scene: { kind: 'mix', a: w.pic(3), b: w.pic(4), amount: 0.3 }, layers: [L(0, 'water', { inputs: { Hour: 17 } }), L(3, 'stones', { since: 100 }), L(4, 'stones', { since: 90000, inputs: { Glow: 1 } })] }; for (let t = 1000; t < 1200; t += 20) if (w.long) D({ ...f, t }); D(f); return { f, p: Array.from(w.pixels()).length && w.canvas && (D(f), w.hash = w.pixels(), 0) }; });
  await b.page.evaluate(() => { window.long = true; }); await whole();
  r = await run(async (w, L, D) => { const gl = w.host.renderer.getContext(), x = gl.getExtension('WEBGL_lose_context'), wait = n => new Promise(q => setTimeout(q, n)); x.loseContext(); await wait(50); const lost = D({}).problems.map(p => p.text); x.restoreContext(); await wait(600); return { lost, was: gl.isContextLost() }; });
  const before = await b.page.evaluate(() => { let s = ''; const p = window.hash; for (let i = 0; i < p.length; i += 32768) s += String.fromCharCode(...p.subarray(i, i + 32768)); return btoa(s); });
  await whole();
  const same = () => b.page.evaluate(s => { const t = atob(s), p = new Uint8Array(t.length); for (let i = 0; i < p.length; i++) p[i] = t.charCodeAt(i); return window.differ(p, window.hash); }, before);
  const card = await same();
  ok(`the graphics card is lost: said, and the same picture when it is back (${card} pixels in 1000 differ)`, () => { assert.match(r.lost.join(), /lost/); assert.equal(r.was, false); assert.ok(card < 0.2); });
  const t0 = Date.now(); await b.reload(); await whole(); const ms = Date.now() - t0, page = await same();
  ok(`the page is loaded again in the middle of a change: the same picture after ${ms} ms (${page} pixels in 1000 differ)`, () => { assert.ok(page < 0.2); assert.ok(ms < 2000); });

  // ── What an author gets wrong while it is drawn ──
  const red = "new THREE.MeshBasicMaterial({ color: 'red' })", V = { inputs: { V: 1 } };
  const wrongs = { word: ["o.material = 'red';", /"Mesh" is the text "red"/], hole: ['o.material = [undefined];', /undefined, not a material/], wait: ["m.map = Promise.resolve(); m.needsUpdate = true;", /"map".*still being loaded/], throwing: ["o.material = new THREE.MeshBasicMaterial(); o.material.onBeforeCompile = () => { throw new Error('mine'); };", /mine \(throwing\/scene\.js, line 4\)/], uniform: ["o.material = new THREE.ShaderMaterial({ uniforms: { u: { value: undefined } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 u;void main(){gl_FragColor=vec4(u,1.);}' });", /"u".*has no value/], between: ["o.onBeforeRender = () => { throw new Error('between'); };", /between/] };
  await write({ good: box(`o.material = ${red}; o.position.x = 1200; return { group };`), glass: box(`o.material = new THREE.MeshPhysicalMaterial({ transmission: 1 }); o.position.set(800, 10, 800); return { group };`), ...Object.fromEntries(Object.entries(wrongs).map(([k, [code]]) => [k, box(`${code} return { group };`)])) });
  await run((w, _, __, ___, names) => w.host.load(['water', 'good', 'glass', ...names]), Object.keys(wrongs));
  r = await run((w, L, D, _, names) => { const px = (x, y) => { const p = w.pixels(), k = ((539 - Math.round(y / 934 * 540)) * 960 + Math.round(x / 1660 * 960)) * 4; return [...p.subarray(k, k + 3)]; }, mix = (a, b, amount) => ({ kind: 'mix', a, b, amount }), i = w.host.renderer.info.memory, all = {};
    const good = t => D({ t, background: w.pic(0), scene: mix(w.pic(1), w.pic(2), 0), layers: [L(0, 'water'), L(1, 'good'), L(2, 'glass')] }); good(1); const before = w.pixels();
    for (const n of names) { let o; const textures = []; for (let k = 0; k < 130; k++) { o = D({ t: 1, background: w.pic(0), scene: mix(mix(w.pic(1), w.pic(2), 0.3), w.pic(3), 0.01), layers: [L(0, 'water'), L(1, 'good'), L(2, 'glass'), L(3, n)] }); textures.push(i.textures); } all[n] = { said: o.problems.map(p => [p.run, p.file, p.text]), red: px(1200, 400), grew: textures.at(-1) - textures[2] }; good(1); all[n].after = w.differ(before, w.pixels()); }
    return all; }, Object.keys(wrongs));
  for (const [n, [, want]] of Object.entries(wrongs)) ok(`a fault while drawing (${n}): only its layer is hidden, named; the others are drawn, nothing is left`, () => { const x = r[n]; assert.ok(x.said.length && x.said.every(p => p[0] === 3 && p[1] === n), JSON.stringify(x.said)); assert.match(x.said.map(p => p[2]).join(), want); assert.equal(x.grew, 0); assert.equal(x.after, 0); });

  // ── Transform ──
  const T = (x, y, z, sx = 1, sy = 1, sz = 1, turn = 0) => { const c = Math.cos(turn), q = Math.sin(turn); return { kind: 'transform', m: [c * sx, 0, -q * sx, 0, 0, sy, 0, 0, q * sz, 0, c * sz, 0, x, y, z, 1] }; };
  await write({ b: box('o.position.x = 900; return { group };'), moved: box(`o.material = ${red}; const seen = []; return { group, update({ pucks }) { log.at = pucks.map(p => [Math.round(p.at.x), Math.round(p.at.y), Math.round(p.angle)]); }, tap(h, emit) { emit('Go', [Math.round(h.point.x), Math.round(h.point.z)]); }, finger(f) { log.finger = [Math.round(f.x), Math.round(f.y)]; } };`), lit: box("o.material = new THREE.MeshStandardMaterial({ color: 'white' }); return { group };"), eye: box(`o.material = ${red}; return { group, view: { x: 400, y: 400, width: 332 } };`),
    ground: box("const s = new THREE.DirectionalLight('white', 3); s.position.set(400, 900, 400); s.target.position.set(400, 0, 400); s.castShadow = true; o.material = new THREE.MeshStandardMaterial({ color: 'white' }); o.scale.set(20, 1, 20); group.add(s, s.target); return { group };") });
  await run(w => w.host.load(['moved', 'lit', 'eye', 'ground', 'b']));
  r = await run((w, L, D, tap, t) => {
    const px = (x, y) => { const p = w.pixels(), k = ((539 - Math.round(y / 934 * 540)) * 960 + Math.round(x / 1660 * 960)) * 4; return [...p.subarray(k, k + 3)]; }, one = (file, Transform, o = {}) => D({ scene: w.pic(1), layers: [L(1, file, { inputs: { Transform } })], pucks: [{ puck: 1, at: { x: 700, y: 500 }, angle: 30, turned: 30, state: 'here' }], ...o }), res = {};
    for (const k of ['move', 'mirror', 'flat', 'turn']) { const [x, y] = t[k].at; one('moved', t[k].m); const seen = px(x, y), old = px(400, 400), e = one('moved', t[k].m, { touches: tap(x, y) }), half = one('moved', t[k].m, { scene: w.at(w.pic(1), 0.5) }), n = (() => { const p = w.pixels(); let c = 0; for (let i = 0; i < p.length; i += 4) if (p[i] > 200) c++; return c; })(); res[k] = { seen, old, events: e.events.map(x => x.data), at: w.log.at, finger: w.log.finger, n, p: e.problems }; }
    one('moved', null); res.none = px(400, 400); res.bad = one('moved', { kind: 'transform', m: [1] }).problems.map(p => p.text); res.point = [one('moved', t.point).problems.length, px(400, 400), w.log.at]; D({});
    one('lit', null); const a = px(400, 400); one('lit', t.flat.m); res.lit = [a, px(400, 400)]; one('lit', t.mirror.m); res.litMirror = px(1200, 400); D({});
    const back = m => { D({ background: w.pic(0), layers: [L(0, 'ground', { inputs: m ? { Transform: m } : {} })] }); return px(400, 400); }; res.ground = [back(null), back(t.flat.m), back(t.flat.m), back(null)]; D({});
    res.view = one('eye', t.move.m).view; res.middle = px(830, 467); D({});
    // It ends: it fades out where it stood, and there again after a reload.
    const f = l => D({ t: 9, scene: { kind: 'mix', a: w.pic(1), b: w.pic(2), amount: 0.4 }, layers: l }); f([L(1, 'moved', { inputs: { Transform: t.move.m } }), L(2, 'b')]); const o = f([L(2, 'b')]), p = w.pixels(); D({}); f([L(2, 'b'), ...o.ending]); res.ending = [w.differ(p, w.pixels()), o.ending[0].inputs.Transform.m[12]];
    return res; }, { move: { m: T(300, 0, 100), at: [700, 500] }, mirror: { m: T(1600, 0, 0, -1), at: [1200, 400] }, flat: { m: T(0, 0, 0, 1, 0, 1), at: [400, 400] }, turn: { m: T(0, 0, 800, 1, 1, 1, Math.PI / 2), at: [400, 400] }, point: T(0, 0, 0, 0, 0, 0) });
  ok('Transform: a layer is moved, mirrored, pressed flat, turned; taps, fingers and pucks reach it in its own space; it fades', () => {
    for (const k of ['move', 'mirror', 'flat', 'turn']) { assert.deepEqual(r[k].seen, [255, 0, 0], k); assert.deepEqual(r[k].p, []); assert.equal(r[k].events.length, 1, k); assert.ok(r[k].events[0].every(v => Math.abs(v - 400) <= 4), `${k} ${r[k].events}`); assert.ok(r[k].finger.every(v => Math.abs(v - 400) <= 1), `${k} ${r[k].finger}`); assert.ok(r[k].n > 1500 && r[k].n < 1850, `${k} ${r[k].n}`); }
    assert.deepEqual(r.move.old, [0, 0, 0]); assert.deepEqual([r.move.at, r.mirror.at, r.flat.at, r.turn.at], [[[400, 400, 30]], [[900, 500, 330]], [[700, 500, 30]], [[300, 700, 120]]]);
    assert.deepEqual(r.none, [255, 0, 0]); assert.match(r.bad.join(), /not a transform/); assert.deepEqual(r.point, [0, [0, 0, 0], []]);
  });
  ok(`Transform: flat and mirrored things keep their light (${JSON.stringify([r.lit, r.litMirror, r.ground])}); a background too; the camera goes with it; a block that ends stays there`, () => { for (const [a, b] of [r.lit, [r.lit[0], r.litMirror], r.ground, r.ground.slice(1), r.ground.slice(2)]) assert.ok(a[0] > 60 && Math.abs(a[0] - b[0]) <= 12, `${a} ${b}`); assert.deepEqual([r.view.x, r.view.y, r.view.width].map(Math.round), [700, 500, 332]); assert.deepEqual(r.middle, [255, 0, 0]); assert.deepEqual(r.ending, [0, 300]); });

  await write({ rest: box("const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; m.map = keep; o.geometry = big; return { group };") });
  await b.page.evaluate(() => { window.written.rest['scene.js'] = window.written.rest['scene.js'].replace('=> ({ layer', "=> { const c = document.createElement('canvas'); c.width = c.height = 64; const keep = new THREE.CanvasTexture(c), big = new THREE.SphereGeometry(50); const unused = [1, 2, 3].map(() => new THREE.CanvasTexture(c)); return { layer").replace(/\}\);$/, '}; };'); });
  r = await run(async (w, L, D) => { const i = w.host.renderer.info, n = () => [i.memory.geometries, i.memory.textures, i.programs.length], one = () => D({ scene: w.pic(1), layers: [L(1, 'rest')] }), all = []; await w.host.load(['rest']); const p = one().problems; for (let k = 0; k < 8; k++) { await w.host.reload('rest'); one(); all.push(n()); } return { p, all }; });
  ok(`a file saved 8 times leaves nothing of make() on the card, also without dispose (${r.all.at(-1)})`, () => { assert.deepEqual(r.p, []); assert.deepEqual(r.all.at(-1), r.all[0]); });
  await run(w => w.host.load(['stones', 'water']));

  await write({ never: { 'scene.json': '{ "scene": 1, "name": "Never" }', 'scene.js': 'export default () => new Promise(() => {});' } });
  const slow = Date.now(); await b.page.evaluate(() => { window.never = window.host.load(['never', 'stones', 'water']); });
  r = await run((w, L, D) => D({ scene: { kind: 'mix', a: w.pic(1), b: w.pic(2), amount: 0.5 }, layers: [L(1, 'never'), L(2, 'stones')] }));
  ok('a file that is not ready is waited for; the others play', () => { assert.ok(r.waiting.includes('never')); });
  return { slow, run };
}

/** test/films/count.mp4: 25 images a second, 20 s; image N shows N in ten stripes, light for 1, the smallest on the left. (Made with ffmpeg: geq, bitand(N, 2^floor(X/32)).) */
async function films(b, ok, run) {
  const setup = () => b.page.evaluate(() => { window.written.film = { 'scene.json': '{ "scene": 1, "name": "Film" }', 'scene.js': `export default async ({ THREE, assets }) => { const f = await assets.film('count.mp4'); return { layer() { const s = f.screen(), group = new THREE.Group(), o = new THREE.Mesh(new THREE.PlaneGeometry(1600, 200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: s.texture })); const seen = new THREE.Mesh(new THREE.PlaneGeometry(30, 200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); group.add(o, seen); return { group, update({ t, since }) { const z = 117 + 233 * Math.floor(since / 100000); o.position.set(845, 0, z); seen.position.set(15, 0, z); s.at((t - since % 100000) / 1000); } }; } }; };` };
    // `since`: row × 100 s, plus when the film started.
    window.row = (r, since) => ({ run: r + 1, node: 'layer', file: 'film', since: r * 100000 + since, inputs: {} });
    window.image = r => { const p = window.pixels(), W = 960, y = 539 - Math.round((117 + 233 * r) / 934 * 540); let n = 0; if (p[(y * W + 8) * 4] < 200) return -9999; /* The layer is not seen: not the same as image 0. */ for (let k = 0; k < 10; k++) { const x = Math.round((45 + 160 * (k + 0.5)) / 1660 * W), v = p[(y * W + x) * 4]; if (v > 125) n += 2 ** k; } return n; }; });
  const load = () => run(async w => { w.written.film['count.mp4'] = new Uint8Array(await (await fetch('/files/films/count.mp4')).arrayBuffer()); await w.host.load(['film']); });
  await b.reload(); await setup(); await load();
  // Four at once, each at another moment, side by side: every image compared with the moment asked. Fades would hide the stripes, so each is looked at in turn, whole.
  let r = await run(async (w, L, D) => {
    const next = () => new Promise(requestAnimationFrame), began = performance.now(), from = [0, 400, 5000, 9000], off = [], lateStart = [], took = [], begin = []; let jump = 0;
    for (let k = 0; ; k++) { const t = performance.now() - began + 10000 + jump, one = k % 4; if (t > 18000) break; const layers = from.map((f, i) => w.row(i, f)), a = performance.now(), o = D({ t, scene: { kind: 'mix', a: w.pic(one + 1), b: { kind: 'mix', a: { kind: 'mix', a: w.pic(1), b: w.pic(2), amount: 0.5 }, b: { kind: 'mix', a: w.pic(3), b: w.pic(4), amount: 0.5 }, amount: 0.5 }, amount: 0 }, layers }); took.push(performance.now() - a); if (k < 12) begin.push(+(performance.now() - a).toFixed(1));
      if (!o.waiting.length) { const d = w.image(one) - Math.floor((t - from[one]) / 40); (t < 10800 ? lateStart : off).push(d); } await next(); }
    const c = a => { const m = {}; for (const x of a) m[x] = (m[x] ?? 0) + 1; return m; }; return { off: c(off), start: c(lateStart), n: off.length, worst: Math.max(...off.map(Math.abs)), took: w.med(took.slice(12)), begin };
  });
  ok(`four films at once for 8 s: never more than 2 images from the moment asked (${JSON.stringify(r.off)}; first 0.8 s ${JSON.stringify(r.start)}; an image of the table takes ${JSON.stringify(r.took)} ms, the first ones ${r.begin})`, () => { assert.ok(r.n > 100, String(r.n)); assert.ok(r.worst <= 2); });

  r = await run(async (w, L, D) => {
    const wait = n => new Promise(q => setTimeout(q, n)), t0 = 50000, first = [], cost = []; D({ layers: [] }); await wait(500);
    const video = () => w.inner().slots.get('film').now.assets.films[0].all.size, i = w.host.renderer.info.memory;
    const go = async (k, first) => { const s = t0 + k * 100, a = performance.now(), o = D({ t: s, scene: w.pic(1), layers: [w.row(0, s % 100000)] }); cost.push(performance.now() - a); if (first) first.push(o.waiting.length ? -1 : w.image(0)); for (let j = 1; j < 3; j++) { await wait(8); D({ t: s + j * 16, scene: w.pic(1), layers: [w.row(0, s % 100000)] }); } D({ t: s + 60, layers: [] }); };
    for (let k = 0; k < 5; k++) { await go(k, first); await wait(200); } const before = [video(), i.geometries, i.textures], heap = () => { gc?.(); return performance.memory.usedJSHeapSize; }, h = heap(); for (let k = 5; k < 105; k++) await go(k); return { cost: w.med(cost), first, before, after: [video(), i.geometries, i.textures], mb: (heap() - h) / 1e6 };
  });
  ok(`a film shows its first image at once; 100 starts and stops: the same players, shapes, textures (${r.after}), ${r.mb.toFixed(1)} MB; the image where it starts takes ${JSON.stringify(r.cost)} ms`, () => { assert.deepEqual(r.first, [0, 0, 0, 0, 0]); assert.deepEqual(r.after, r.before); assert.ok(r.after[0] <= 6); /* Four were open at once before, one is ready, one more while another comes back. */ });

  await b.reload(); await setup(); await load();
  r = await run(async (w, L, D) => {
    // The page comes back when the film is at 7.3 s; then the clock stops, then goes back.
    const began = performance.now(), layers = [w.row(0, 0)], next = () => new Promise(requestAnimationFrame); let blind = 0, first = null, ms = 0;
    for (;;) { const t = 7300 + performance.now() - began, o = D({ t, scene: w.pic(1), layers }); if (!o.waiting.length) { first = w.image(0) - Math.floor(t / 40); ms = performance.now() - began; break; } blind++; await next(); }
    const later = []; for (let k = 0; k < 60; k++) { const t = 7300 + performance.now() - began; D({ t, scene: w.pic(1), layers }); later.push(w.image(0) - Math.floor(t / 40)); await next(); }
    const stand = async t => { let o; for (let k = 0; k < 120; k++) { o = D({ t, scene: w.pic(1), layers }); if (k > 4 && o.measure.films.still) break; await next(); } D({ t, scene: w.pic(1), layers }); return w.image(0); };
    return { first, ms, later: [Math.min(...later), Math.max(...later)], stand: [await stand(4010), await stand(4010), await stand(12345), await stand(60000)] };
  });
  ok(`a reload in the middle of a film: nothing wrong is shown, right after ${r.ms.toFixed(0)} ms (${r.first} images off, then ${r.later}); a clock that stands gives the exact image`, () => { assert.ok(Math.abs(r.first) <= 2 && r.later.every(x => Math.abs(x) <= 2)); assert.deepEqual(r.stand.slice(0, 3), [100, 100, 308]); assert.equal(r.stand[3], 499); });
}

/** The page for authors, without a window: its controls, a puck, a tap, a save, a mistake and its repair. */
async function live(ok) {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ix-scene-live-')), folder = path.join(dir, 'My scene'); fs.cpSync(path.join(ex, 'template'), folder, { recursive: true });
  const { preview } = require('../preview.cjs'), p = await preview(folder), browser = await require('puppeteer-core').launch({ executablePath: chrome(), headless: true, userDataDir: path.join(dir, 'profile'), args: ['--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewport({ width: 1200, height: 700 }); await page.goto(p.url); await page.waitForFunction('window.ready === true');
    const look = () => page.evaluate(() => ({ name: document.title, size: document.querySelector('[name=Size]').value, values: window.values, problems: document.getElementById('problems').textContent, events: document.getElementById('events').textContent, saves: window.saves })), one = await look(), at = await page.evaluate(() => { const r = document.getElementById('table').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.left + r.width * 0.35]; });
    if (out) await page.screenshot({ path: path.join(out, 'preview.png') });
    await page.mouse.click(at[0], at[1]); await page.click('#puck1'); await page.mouse.move(at[2], at[1]); await page.mouse.down(); await page.mouse.move(at[2] - 60, at[1] + 80, { steps: 4 }); await page.mouse.up();
    await page.evaluate(() => { const e = document.querySelector('[name=Size]'); e.value = '1.5'; e.dispatchEvent(new Event('input')); }); await page.waitForFunction("document.getElementById('events').textContent !== ''");
    const two = await look(), puck = await page.evaluate(() => document.getElementById('ring1').style.left), file = path.join(folder, 'scene.js'), js = fs.readFileSync(file, 'utf8');
    const save = async (text, n) => { fs.writeFileSync(file, text); await page.waitForFunction(`window.saves >= ${n}`, { timeout: 5000 }); await new Promise(q => setTimeout(q, 150)); return look(); };
    const bad = await save(js.replace('inputs.Size)', 'inputs.size)'), 1), good = await save(js, bad.saves + 1);
    ok('the live preview: controls, a tap, a puck, a save; a mistake with its line, gone when it is repaired', () => { assert.deepEqual([one.name, one.size, one.problems], ['Template', '1', '']); assert.match(two.events, /Tapped: "box"/); assert.equal(two.values.Size, 1.5); assert.ok(parseFloat(puck) < 34, puck); assert.match(bad.problems, /Did you mean "Size"\? \(My scene\/scene\.js, line 24\)/); assert.equal(good.problems, ''); assert.equal(good.values.Size, 1.5); assert.deepEqual(errors, []); });
  } finally { await browser.close().catch(() => {}); p.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
}

async function cost(b, run) {
  // Three layers of 100 things, each with its own material; one in four is glass. The background is examples/water.
  await b.page.evaluate(() => { window.written.hundred = { 'scene.json': '{ "scene": 1, "name": "Hundred" }', 'scene.js': `export default ({ THREE, table }) => { const S = [new THREE.TorusKnotGeometry(16, 6, 96, 12), new THREE.IcosahedronGeometry(24, 3), new THREE.BoxGeometry(34, 60, 34), new THREE.ConeGeometry(22, 60, 24)]; return { layer({ random }) { const group = new THREE.Group(), hue = random(); for (let i = 0; i < 100; i++) { const glass = i % 4 === 3, o = new THREE.Mesh(S[i % 4], new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL((hue + random() * 0.06) % 1, 0.6, 0.55), roughness: 0.6, transparent: glass, opacity: glass ? 0.45 : 1 })); o.position.set(60 + random() * (table.width - 120), 30 + i % 3 * 25, 60 + random() * (table.height - 120)); o.rotation.set(random() * 3, random() * 3, 0); o.castShadow = !glass; o.receiveShadow = true; o.userData.touch = true; group.add(o); } return { group, update({ t }) { group.children.forEach((o, i) => { o.rotation.y = t / 1000 + i; }); } }; } }; };` }; });
  return run(async (w, L, D) => {
    await Promise.race([w.host.load(['hundred', 'water', 'never']), new Promise(q => setTimeout(q, 1500))]);
    w.host.resize(3840, 2160); const gl = w.host.renderer.getContext(), px = new Uint8Array(4), res = {}, layers = [L(0, 'water'), L(1, 'hundred'), L(2, 'hundred'), L(3, 'hundred')], mix = (a, b, amount) => ({ kind: 'mix', a, b, amount });
    const shot = (scene, x = 0, y = 0, cw = 3840, zoom = 0.4) => { D({ t: 5000, background: w.pic(0), scene, layers }); const c = document.createElement('canvas'), ch = cw * 9 / 16; c.width = cw * zoom; c.height = ch * zoom; const g = c.getContext('2d'); g.imageSmoothingEnabled = zoom < 1; g.imageSmoothingQuality = 'high'; g.drawImage(w.canvas, x, y, cw, ch, 0, 0, c.width, c.height); return c.toDataURL('image/png'); };
    for (const [name, scene] of [['only the background', () => null], ['three layers, all fading', k => mix(mix(w.pic(1), w.pic(2), 0.05 + 0.9 * (k % 60) / 60), w.pic(3), 1 / 3)]]) {
      const update = [], render = [], whole = [], gpu = [];
      for (let k = 0; k < 200; k++) { const a = performance.now(), r = D({ t: k * 16.7, background: w.pic(0), scene: scene(k), layers }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const z = performance.now(); if (k % 2) await new Promise(q => setTimeout(q, 0)); if (k > 20) { update.push(r.measure.update); render.push(r.measure.render); whole.push(z - a); if (r.measure.gpu !== null) gpu.push(r.measure.gpu); } }
      res[name] = { update: w.med(update), render: w.med(render), card: w.med(gpu), 'until the picture is done': w.med(whole) };
    }
    const pick = []; for (let k = 0; k < 40; k++) { const a = performance.now(); D({ t: 9000 + k, background: w.pic(0), scene: w.pic(1), layers, touches: [{ kind: 'finger', id: 1, phase: 'down', at: { x: 40 * k, y: 400 } }, { kind: 'finger', id: 1, phase: 'cancel', at: { x: 40 * k, y: 400 } }] }); pick.push(performance.now() - a); }
    res['an image with a finger that lands'] = w.med(pick);
    const shots = { 'fade-0': shot(w.at(w.pic(1), 0)), 'fade-0.5': shot(w.at(w.pic(1), 0.5)), 'fade-1': shot(w.pic(1)), change: shot(mix(w.pic(1), w.pic(2), 0.5)), 'fade-0.5-close': shot(w.at(w.pic(1), 0.5), 1200, 700, 640, 2), 'fade-1-close': shot(w.pic(1), 1200, 700, 640, 2) };
    return { res, shots };
  });
}

/** What a table page must go through without a stop, and mistakes that must hurt one layer only. */
async function hard(b, ok, run) {
  const red = "new THREE.MeshBasicMaterial({ color: '#f00' })", file = (body, make = '', inputs = [{ name: 'V', kind: 'number', value: 0 }], events = []) => ({ 'scene.json': JSON.stringify({ scene: 1, name: 'x', inputs, events }), 'scene.js': `export default ({ THREE, assets }) => { ${make}\nreturn { layer({ random }) { const group = new THREE.Group(), log = window.log, box = (x, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(100, 20, 100), mat); m.position.set(x, 10, z); group.add(m); return m; };\n${body} } }; };` });
  // Another number each time: the driver keeps shaders on the disk, and would have them ready.
  const own = Date.now() % 100000, heavy = i => file(`for (let k = 0; k < 20; k++) { const m = new THREE.MeshPhysicalMaterial({ clearcoat: 0.5, transmission: k === 0 && ${i} === 9 ? 1 : 0 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\\ndiffuseColor.r *= ${i + 1}.${own};'); }; m.customProgramCacheKey = () => 'own${i}'; const o = box(100 + k * 70, 100 + ${i} * 80, m); o.castShadow = o.receiveShadow = true; } return { group };`, '', [...Array(8)].map((_, n) => ({ name: `I${n}`, kind: 'number', value: 0, min: 0, max: 1 })));
  const spots = z => file(`for (let i = 0; i < 4; i++) { const s = new THREE.SpotLight('white', 2e6); s.position.set(200 + i * 400, 900, ${z}); s.target.position.set(200 + i * 400, 0, 467); s.castShadow = true; group.add(s, s.target); } box(830, 467, new THREE.MeshStandardMaterial()); return { group };`);
  await b.reload(); await b.page.evaluate(f => { Object.assign(window.written, f); window.log = []; }, { ...Object.fromEntries([...Array(10)].map((_, i) => [`h${i}`, heavy(i)])),
    good: file(`const o = box(400, 400, ${red}); return { group, update({ t }) { o.position.x = 300 + t; } };`),
    depth: file(`const o = box(900, 400, new THREE.MeshStandardMaterial()); o.castShadow = true; return { group, update({ inputs }) { if (inputs.V) o.customDepthMaterial = 'x'; } };`),
    nogroup: file(`const l = { group, update({ inputs }) { if (inputs.V) l.group = undefined; } }; box(900, 400, ${red}); return l;`),
    each: file(`const o = box(400, 400, new THREE.MeshBasicMaterial()); return { group, update() { const c = document.createElement('canvas'); c.width = c.height = 8; o.material.map = new THREE.CanvasTexture(c); } };`),
    lazy: file(`keep ??= new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(100, 20, 100), ${red})); return { group: keep };`, 'let keep;'),
    star: file('return { group, update() { group.add(star); } };', `const star = new THREE.Mesh(new THREE.BoxGeometry(100, 20, 100), ${red});`),
    pass: file(`window.first ??= box(400, 400, ${red}); return { group, update({ inputs }) { if (inputs.V) group.add(window.first); } };`),
    copy: file(`const m = base.clone(); m.onBeforeCompile = base.onBeforeCompile; m.userData.c = new THREE.Color('#0f0'); box(400, 400, base); box(800, 400, m); return { group };`, `const base = new THREE.MeshBasicMaterial(); base.userData.c = new THREE.Color('#f00'); base.onBeforeCompile = function (s) { s.uniforms.uC = { value: this.userData.c }; s.fragmentShader = 'uniform vec3 uC;\\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = uC;'); };`),
    label: file(`const o = box(400, 400, new THREE.MeshBasicMaterial()); const get = n => cache[n] ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 16; return new THREE.CanvasTexture(c); })(); return { group, update({ inputs }) { o.material.map = get(inputs.V); } };`, 'const cache = {};'),
    turn: file(`box(400, 300, ${red}).userData.touch = true; return { group, update({ pucks }) { window.puck = pucks[0]; }, finger(f) { log.push(f.kind); } };`),
    four: spots(300), four2: spots(600),
    sky: file(`const s = new THREE.Scene(); s.background = new THREE.Color('red'); return { group: s };`),
    addon: { 'scene.json': '{ "scene": 1, "name": "x" }', 'scene.js': `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; export default () => ({});` },
    taken: file('return { group };', '', [{ name: '3D Scene', kind: 'number', value: 0 }]) });

  const longest = await run(async (w, L, D) => {
    const names = [...Array(10)].map((_, i) => `h${i}`), gl = w.host.renderer.getContext(), px = new Uint8Array(4), scene = { background: w.pic(0), scene: w.pic(1), layers: [L(0, 'water'), L(1, 'good')] };
    const during = async p => { let on = true, last = performance.now(), n = 0; const gaps = [], waiting = new Set(); p.finally(() => { on = false; }); while (on) { await new Promise(q => setTimeout(q, 12)); const now = performance.now(); gaps.push(now - last); last = now; for (const f of D({ ...scene, t: n++ }).waiting) waiting.add(f); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return { ...w.med(gaps), images: n, waiting: [...waiting] }; };
    const first = await during(w.host.load(['water', 'good', ...names]));
    w.written.lamp = { 'scene.json': '{ "scene": 1, "name": "x" }', 'scene.js': "export default ({ THREE }) => ({ layer() { const group = new THREE.Group(); group.add(new THREE.PointLight('white', 1)); return { group }; } })" };
    const saved = await during(w.host.load(['water', 'good', ...names, 'lamp']));
    const programs = w.host.renderer.info.programs.length, a = performance.now(); D({ background: w.pic(0), scene: w.pic(1), layers: [L(0, 'water'), ...names.map(n => L(1, n, { node: n }))] }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { first, saved, then: performance.now() - a, more: w.host.renderer.info.programs.length - programs };
  });
  ok(`ten heavy files are loaded, then a saved one needs all shaders again: the page goes on (from image to image ${JSON.stringify(longest.first.median)}, worst ${longest.first.worst} and ${longest.saved.worst} ms; all ten at once: ${longest.then.toFixed(0)} ms)`, () => { if (!b.soft) for (const x of [longest.first, longest.saved]) assert.ok(x.worst < 200, JSON.stringify(longest)); assert.ok(longest.first.waiting.includes('water')); assert.deepEqual(longest.saved.waiting, []); assert.equal(longest.more, 0); });

  for (const [name, text] of [['depth', /customDepthMaterial of "Mesh" is the text "x"/], ['nogroup', /exchanges its "group"/]]) {
    const r = await run(async (w, L, D, _, name) => { await w.host.load(['good', name]); const g = (t, V) => D({ t, scene: { kind: 'mix', a: w.pic(1), b: w.pic(2), amount: 0.5 }, layers: [L(1, 'good'), L(2, name, { inputs: { V } })] }); g(0, 0); const a = w.pixels(); let o; for (let k = 0; k < 3; k++) o = g(300, 1); return { moved: w.differ(a, w.pixels()), said: o.problems.map(p => `${p.run} ${p.text}`) }; }, name);
    ok(`a strange layer (${name}) is named, and the others move on`, () => { assert.ok(r.moved > 1, `${r.moved}`); assert.match(r.said.join('\n'), text); assert.match(r.said.join('\n'), new RegExp(`2 ${name}: `)); });
  }
  const each = await run(async (w, L, D) => { await w.host.load(['each']); const ms = []; let o; for (let k = 0; k < 2500; k++) { const a = performance.now(); o = D({ t: k, scene: w.pic(1), layers: [L(1, 'each')] }); if (k >= 1000) ms.push(performance.now() - a); if (k % 100 === 0) await new Promise(q => setTimeout(q, 0)); } return { ...w.med(ms), said: o.problems.map(p => p.text).join() }; });
  ok(`a new texture in each image, 2500 times: said, and our own counting costs nothing (${each.median} ms, worst ${each.worst})`, () => { assert.match(each.said, /in each update\(\)/); assert.ok(each.median < 3, `${each.median}`); });

  const large = await run(async (w, L, D) => { w.written.large = { 'scene.json': '{ "scene": 1, "name": "x" }', 'scene.js': "export default ({ THREE }) => ({ layer() { const group = new THREE.Group(), o = new THREE.Mesh(new THREE.PlaneGeometry()); group.add(o); return { group, update() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3e6), 3)); o.geometry = g; } }; } })" }; await w.host.load(['large']); let o; for (let k = 0; k < 40; k++) o = D({ t: k, scene: w.pic(1), layers: [L(1, 'large')] }); const said = o.problems.map(p => p.text).join(); D({}); return said; });
  ok('40 shapes of 12 MB, a new one in each image: said before the card is full', () => assert.match(large, /in each update\(\)/));
  const r = await run(async (w, L, D) => {
    await w.host.load(['lazy', 'star', 'pass', 'copy', 'label', 'turn', 'sky', 'addon', 'taken']); const text = o => o.problems.map(p => p.text).join('\n'), out = {}, px = (x, y) => { const p = w.pixels(), W = w.canvas.width, H = w.canvas.height, k = ((H - 1 - Math.round(y / 934 * H)) * W + Math.round(x / 1660 * W)) * 4; return [...p.subarray(k, k + 3)].join(); };
    for (const n of ['lazy', 'star', 'sky', 'addon', 'taken']) { out[n] = text(D({ scene: w.pic(1), layers: [L(1, n)] })); D({}); }
    out.pass = text(D({ scene: { kind: 'mix', a: w.pic(1), b: w.pic(2), amount: 0.5 }, layers: [L(1, 'pass'), L(2, 'pass', { inputs: { V: 1 } })] })); D({});
    out.copy = [1, 2, 3].map(k => { D({ scene: w.pic(k), layers: [L(k, 'copy')] }); const c = [px(400, 400), px(800, 400)].join(' '); D({}); return c; });
    for (let k = 1; k < 8; k++) { for (let i = 0; i < 3; i++) D({ scene: w.pic(k), layers: [L(k, 'label', { inputs: { V: k * 3 + i } })] }); D({}); }
    out.label = text(D({ scene: w.pic(50), layers: [L(50, 'label')] })); D({});
    const M = (x, sx, s = 1) => ({ Transform: { kind: 'transform', m: [sx, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, 0, 0, 1] } }), g = (inputs, touches = []) => D({ scene: w.pic(1), touches, pucks: [{ puck: 1, at: { x: 700, y: 500 }, angle: 30, turned: 400, state: 'here' }], layers: [L(1, 'turn', { inputs })] }), F = (phase, x) => ({ kind: 'finger', id: 1, phase, at: { x, y: 300 } });
    g(M(1200, -1)); out.mirror = [w.puck.angle, w.puck.turned].map(Math.round);
    w.log.length = 0; g(M(0, 1)); g(M(0, 1), [F('down', 400)]); g(M(0, 0, 0)); out.none = text(g(M(0, 0, 0), [F('move', 405)])) + text(g(M(0, 0, 0), [F('up', 405)])); out.fingers = w.log.join();
    return out;
  });
  ok('a group kept for all, a thing of make() or of another layer in update(): said', () => { assert.match(r.lazy, /gives back a group that another layer already has/); assert.match(r.star, /was made in make\(\)/); assert.match(r.pass, /also hangs in another layer/); });
  ok('a material copied with its onBeforeCompile speaks for itself, in each layer', () => assert.deepEqual(r.copy, Array(3).fill('255,0,0 0,255,0')));
  ok('labels kept in make() are not called left behind', () => assert.equal(r.label, ''));
  ok('a mirrored layer: a puck turns the other way round; size 0 under a finger: cancel, and nothing more', () => { assert.deepEqual(r.mirror, [330, -400]); assert.equal(r.fingers, 'down,cancel'); assert.equal(r.none, ''); });
  ok('said: the background of a THREE.Scene, addons of three.js, a pin name that is taken', () => { assert.match(r.sky, /THREE\.Scene: its background/); assert.match(r.addon, /no addons of three\.js/); assert.match(r.taken, /"3D Scene" is already a pin/); });
  const four = await run(async (w, L, D) => { await w.host.load(['four', 'four2']); return D({ background: { kind: 'mix', a: w.pic(5), b: w.pic(6), amount: 0.5 }, layers: [L(5, 'four'), L(6, 'four2')] }).problems.map(p => p.text).join(); });
  ok('two backgrounds with four shadows each: over the budget, said', () => assert.match(four, /There are 8 lights "SpotLight with a shadow".*only 4 are prepared, because two backgrounds change/));
}

/** What scene-check says, word for word: an author has nothing else to go by. */
async function said(b, ok) {
  const scene = (body, more = '', inputs = []) => ({ 'scene.json': JSON.stringify({ scene: 1, name: 'x', inputs, events: more ? ['Go'] : [] }), 'scene.js': `export default ({ THREE, table }) => ({ layer() { const group = new THREE.Group(), add = (name, x, z, size = 60, y = 10) => { const o = new THREE.Mesh(new THREE.BoxGeometry(size, 10, size), new THREE.MeshBasicMaterial({ color: 'red' })); o.name = name; o.position.set(x, y, z); o.userData.touch = true; group.add(o); return o; };\n${body} }${more} }; } });` });
  const ask = async (name, files, as = null) => { await b.page.evaluate(f => { Object.assign(window.written, f); }, { [name]: files }); return b.page.evaluate(async (n, as) => { const r = await window.check(n, as); window.fresh(); return r.lines.map(l => `${l.warn ? '?' : l.ok ? 'ok' : 'BAD'} ${l.name}: ${l.text}`); }, name, as); };
  const tap = ", tap(h, emit) { emit('Go'); }";
  let r = await ask('small', scene(`const o = add('pointer', 0, 0, 20); return { group, update({ pucks }) { o.visible = pucks.length > 0; if (pucks[0]) o.position.set(pucks[0].at.x, 10, pucks[0].at.y - 110);`, tap));
  ok('scene-check: a small thing that is only there with a puck is tapped', () => { assert.ok(!r.some(l => /^(BAD|\?)/.test(l)), r.join('\n')); assert.match(r.join('\n'), /on the thing marked "touch": sent: Go/); });
  r = await ask('missed', scene(`add('free', 300, 300); add('under', 800, 400, 60); add('lid', 800, 400, 200, 60); add('away', 3000, 400); add('gone', 1200, 400).visible = false; const f = add('flat', 1200, 700); f.geometry = new THREE.PlaneGeometry(60, 60).rotateX(Math.PI / 2); return { group, update() {`, tap));
  ok('scene-check: why a thing cannot be touched', () => { const t = r.join('\n'); for (const w of [/"under": "lid" lies over it/, /"away": it stands outside the table, near x = 3\d\d\d/, /"gone": it is hidden/, /"flat": it shows its back to the camera/]) assert.match(t, w); assert.ok(!/cannot be touched: "(free|lid)"/.test(t), t); });
  r = await ask('silent', scene(`add('box', 300, 300); return { group, update() {`, ', tap() {}'));
  ok('scene-check: touched, but nothing is sent', () => assert.match(r.join('\n'), /never sent: Go\. The finger did reach "box": does tap\(\) call emit\('Go'\)/));
  r = await ask('drift', scene(`const o = add('boat', 300, 300); o.userData = {}; return { group, update({ inputs }) { if (inputs.V > 0) o.position.x = 700; o.scale.z = 1 + inputs.V;`, '', [{ name: 'V', kind: 'number', value: 0, min: 0, max: 1 }]));
  ok('scene-check: which thing, and what of it, is not as in a new layer', () => assert.match(r.join('\n'), /BAD after another past.*"boat": position\.x is 700, and 300 in a new layer\./));
  r = await ask('pale', scene(`const o = add('sea', 800, 400, 300); o.userData = {}; o.receiveShadow = true; o.material = new THREE.ShaderMaterial(); return { group, update() {`));
  ok('scene-check: a material that never shows a shadow', () => assert.match(r.join('\n'), /\? shadow: "sea" has receiveShadow = true, but a ShaderMaterial never/));

  r = [...await ask('kept', { 'scene.json': '{ "scene": 1, "name": "x" }', 'scene.js': 'export default ({ THREE }) => { let g; return { layer: () => ({ group: g ??= new THREE.Group().add(new THREE.Mesh()) }) }; }' }), ...await ask('late', { 'scene.json': '{ "scene": 1, "name": "x" }', 'scene.js': 'export default ({ THREE }) => { const o = new THREE.Mesh(); return { layer() { const group = new THREE.Group(); return { group, update() { group.add(o); } }; } }; }' })];
  ok('scene-check: one group for all, and a thing of make() added in update()', () => { assert.match(r.join('\n'), /BAD .*another layer already has/); assert.match(r.join('\n'), /BAD .*was made in make\(\)/); });

  // The recipes of the README, as they stand there: an author copies them.
  const md = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8').replace(/\r/g, ''), block = title => { const m = new RegExp(`\\*\\*\\d\\. ${title}\\.\\*\\*[\\s\\S]*?\`\`\`js\\n([\\s\\S]*?)\`\`\``).exec(md); return m[1]; };
  const water = block('Water with shadows'), time = /in update\(\): (time\.value = [^;]+;)/.exec(water)[1], [make, update] = block('A text').split('// in update()');
  const recipe = { 'scene.json': '{ "scene": 1, "name": "R", "inputs": [{ "name": "Title", "kind": "text", "value": "Hello" }, { "name": "Shade", "kind": "switch", "value": true }] }', 'scene.js': `export default ({ THREE, table }) => ({ layer() { const group = new THREE.Group();\n${water}\n${make}\nconst sun = new THREE.DirectionalLight('white', 3), stone = new THREE.Mesh(new THREE.BoxGeometry(200, 100, 200), new THREE.MeshStandardMaterial()); sun.position.set(-400, 1200, 467); sun.target.position.set(830, 0, 467); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -1000, right: 1000, top: 1000, bottom: -1000, far: 4000 }); stone.position.set(830, 50, 467); group.add(sun, sun.target, stone, water, title);\nreturn { group, update({ t, inputs }) { stone.castShadow = inputs.Shade; ${time}\n${update}\n} }; } });` };
  r = await ask('recipe', recipe, 'background');
  const seen = await b.page.evaluate(async () => { const w = window; await w.host.load(['recipe'], w.table); const p = Shade => { w.host.draw({ ...w.base(), t: 500, background: w.pic(1), layers: [{ run: 1, node: 'layer', file: 'recipe', since: 0, inputs: { Shade } }] }); return w.pixels(); }; p(true); const a = p(true), b = p(false); w.fresh(); return w.differ(a, b); });
  ok('README: water with shadows, and a text, work as they are written', () => { assert.ok(!r.some(l => /^(BAD|\?)/.test(l)), r.join('\n')); assert.ok(seen > 5, `a shadow changes ${seen} pixels in 1000`); });
}

(async () => {
  let failed = 0; const ok = (name, f) => { try { f(); console.log(`ok  ${name}`); } catch (e) { failed++; console.log(`BAD ${name}\n    ${e.message.split('\n').slice(0, 12).join('\n    ')}`); } };
  const names = Object.keys(WANT), both = check([...names.map(n => path.join(bad, n)), ...EXAMPLES.map(n => path.join(ex, n))], { out: out && path.join(out, 'sheets') });
  // Beside each other, in two browsers: nothing here is a measurement.
  const words = (async () => { const b = await start('scene.html'); try { await said(b, ok); } finally { await b.stop(); } })();
  const [r] = await Promise.all([both, words]);
  for (const s of r.all) { const n = path.basename(s.folder), text = s.lines.filter(l => !l.ok).map(l => `${l.name}: ${l.text}`).join('\n'); if (WANT[n]) ok(`the bad scene file "${n}" is found`, () => { assert.equal(s.ok, false); assert.match(text, WANT[n]); }); else ok(`the example "${n}" passes`, () => assert.equal(text, '')); }
  const b = await start('scene.html', { water: path.join(ex, 'water'), stones: path.join(ex, 'stones'), cards: path.join(ex, 'cards'), films: path.join(__dirname, 'films') });
  try {
    console.log(`Graphics card: ${b.gpu}${b.soft ? ' — SOFTWARE: the times mean nothing' : ''}`);
    const { slow, run } = await tests(b, ok);
    const c = await cost(b, run);
    for (const [k, v] of Object.entries(c.res)) console.log(`    ${k}: ${JSON.stringify(v)}`);
    if (out) { fs.mkdirSync(out, { recursive: true }); for (const [k, v] of Object.entries(c.shots)) b.save(path.join(out, `${k}.png`), v); }
    await new Promise(q => setTimeout(q, Math.max(0, 21000 - (Date.now() - slow))));
    const last = await run((w, L, D) => D({ scene: w.pic(1), layers: [L(1, 'never')] }).problems.map(p => p.text));
    ok('a file that is never ready is given up after 20 s, and said', () => assert.match(last.join(), /not ready after 20 s/));
    await films(b, ok, run);
    await hard(b, ok, run);
    await live(ok);
    // Of the lost card, three.js still tries to give things back.
    const rest = b.errors.filter(e => !/does not belong to this context|CONTEXT_LOST|Context Lost|context lost|Context Restored|GPU stall/i.test(e));
    ok('nothing else in the console', () => assert.deepEqual(rest, []));
  } finally { await b.stop(); }
  console.log(`${failed ? `${failed} BAD` : 'all good'}, ${((Date.now() - began) / 1000).toFixed(0)} s`); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
