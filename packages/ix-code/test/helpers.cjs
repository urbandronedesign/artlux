// Fingers in the pictures of a ThreeJS, colours that work as they are, noise as in the shaders, and the helpers: in the real page that draws, on the software renderer. `--out=folder`: the pictures. A word: only the steps with it.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { closed, onTable } = require('./closed.cjs'), J = JSON.stringify, args = process.argv.slice(2), only = args.find(a => !a.startsWith('--')) ?? '', out = args.find(a => a.startsWith('--out='))?.slice(6);
const files = path.join(__dirname, '../../../node_modules/@fontsource/ibm-plex-sans/files');
const pins = (inputs = [], outputs = [], events = []) => ({ inputs, outputs, events }), num = (name, value = 0) => ({ name, kind: 'number', value });
const colour = (name, r, g, b) => ({ name, kind: 'colour', value: { r, g, b } }), wait = ms => new Promise(q => setTimeout(q, ms));
(async () => {
  const { noise, clouds, cells } = await import('../../ix-scene/src/noise.ts');
  const c = await closed({ 'own.woff': fs.readFileSync(path.join(files, 'ibm-plex-sans-latin-600-normal.woff')), 'own.woff2': fs.readFileSync(path.join(files, 'ibm-plex-sans-latin-600-normal.woff2')) }), { run } = c; let bad = 0;
  const step = async (name, f) => { if (!name.includes(only)) return; c.errors.length = 0; try { const r = await f(); assert.deepEqual(c.errors, []); console.log(`ok  ${name}${r ? `: ${r}` : ''}`); } catch (e) { bad++; console.log(`BAD ${name}\n    ${e.stack.split('\n').slice(0, 7).join('\n    ')}`); } };
  /** Nodes: `[space, code, pins]` for a ThreeJS, `[use, settings]` for others. */
  const open = async (nodes, wires, eyes, ready = true) => {
    await run((app, nodes, wires, eyes) => { app.fresh(); app.run = true; app.open(Object.fromEntries(Object.entries(nodes).map(([k, x]) => [k, x.length === 2 ? app.node(...x) : app.code(x[0], { Width: 960, Height: 540 }, { code: x[1], pins: x[2] })])), wires); app.eyes = Object.fromEntries(eyes.map(e => [e, 960])); }, nodes, wires, eyes);
    if (ready) await run((app, eyes) => app.wait(() => eyes.every(e => app.look(e, 960).image) && !app.drawn.waiting.length), eyes);
    await wait(200);
  };
  const tap = (key, x, y, kind, id = 1) => run((app, ...a) => app.link.tap(0, ...a), key, { x, y }, kind, id), values = () => run(app => app.values['0/a']), says = () => run(app => app.problems.map(p => `${p.line ? `line ${p.line}: ` : ''}${p.text}`)), hands = () => run(app => app.hands.splice(0).filter(h => h.kind === 'press').map(h => [h.pin, h.data ?? null]));
  const pixel = (l, x, y) => run((app, l, x, y) => app.pixel(app.look(l, 960), x, y), l, x, y), shot = async (l, name) => { const s = await run((app, l) => app.png(app.look(l, 960)), l); if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(s.split(',')[1], 'base64')); } };
  const near = (a, b, by = 2) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) <= by), `${J(a)} is not ${J(b)}`);
  const solid = body => `export default function make({ THREE, stage }) { return { layer() { const group = new THREE.Group(), m = new THREE.MeshBasicMaterial(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), m); group.add(mesh); return { group, update({ inputs }) { ${body} } }; } }; }`;
  try {
    await step('colours: the short form is the old form, in 3D and on a sheet, half seen through, and out of a list', async () => {
      const p = pins([colour('Colour', 0.2, 0.6, 1), { name: 'All', kind: 'list', value: [{ r: 1, g: 0.5, b: 0 }, { r: 0, g: 1, b: 0.5 }] }]), at = [];
      for (const body of ['m.color.setRGB(inputs.Colour.r, inputs.Colour.g, inputs.Colour.b, THREE.SRGBColorSpace);', 'm.color.set(inputs.Colour);', 'm.color.copy(inputs.Colour);', 'm.color = inputs.Colour;', 'm.color.set(inputs.All[0]);']) { await open({ a: ['3D', solid(body), p] }, [], ['a']); at.push(await pixel('a', 0.5, 0.5)); assert.deepEqual(await says(), []); }
      for (const x of at.slice(0, 4)) near(x, [51, 153, 255, 255], 1); near(at[4], [255, 128, 0, 255], 1);
      await open({ a: ['2D', `export default ({ stage }) => ({ layer() { const paper = stage.paper(), { ctx, width: w, height: h } = paper; return { group: paper.mesh, update({ inputs }) { ctx.clearRect(0, 0, w, h); ctx.fillStyle = inputs.Colour; ctx.fillRect(0, 0, w / 4, h); ctx.fillStyle = inputs.Colour.alpha(0.5); ctx.fillRect(w / 4, 0, w / 4, h); const g = ctx.createLinearGradient(0, 0, 1, 0); g.addColorStop(0, inputs.All[1]); g.addColorStop(1, inputs.All[1]); ctx.fillStyle = g; ctx.fillRect(w / 2, 0, w / 4, h); const { r, g: gg, b } = inputs.Colour; ctx.fillStyle = \`rgb(\${r * 255} \${gg * 255} \${b * 255})\`; ctx.fillRect(w * 0.75, 0, w / 4, h); paper.changed(); } }; } });`, p] }, [], ['a']);
      near(await pixel('a', 0.1, 0.5), [51, 153, 255, 255]); near(await pixel('a', 0.9, 0.5), [51, 153, 255, 255]); near(await pixel('a', 0.6, 0.5), [0, 255, 128, 255]); near(await pixel('a', 0.35, 0.5), [51, 153, 255, 128], 3); assert.deepEqual(await says(), []);
    });
    const BALL = `export default ({ THREE }) => ({ layer() {
  const group = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16), new THREE.MeshBasicMaterial({ color: '#ff8800' }));
  ball.position.x = 1; ball.userData.touch = true; group.add(ball); let last = {}, n = 0;
  return { group, tap(hit, emit) { emit('Tapped', [Math.round(hit.x), Math.round(hit.y), hit.object === ball]); }, /*F*/ update({ out }) { out('X', last.x ?? -1); out('Y', last.y ?? -1); out('PX', last.point?.x ?? 0); out('PZ', last.point?.z ?? 0); out('Hit', last.hit ? 1 : 0); out('N', n); out('Under', last.under2 ?? ''); } };
} });`, FINGER = `finger(f, emit) { n++; last = { x: f.x, y: f.y, point: f.point, hit: f.hit, under2: f.under()?.object === ball ? 'ball' : 'nothing' }; if (f.kind !== 'move') emit('Finger', [f.kind, f.id]); if (f.kind !== 'cancel' && f.hit) ball.position.copy(f.point); },`;
    const P = pins([], [num('X'), num('Y'), num('PX'), num('PZ'), num('Hit'), num('N'), { name: 'Under', kind: 'text', value: '' }], ['Tapped', 'Finger']);
    // The ball stands at x = 1, 5 away from a camera of 45°: 1 / (2 · 5 · tan 22.5°) of the height, in units.
    const X = 1000 / (2 * 5 * Math.tan(Math.PI / 8)), px = v => v * 0.54;
    await step('tap in 3D: on the thing yes, beside it no, a pull is none, and what lies under gets the rest', async () => {
      await open({ a: ['3D', BALL, P] }, [], ['a']); assert.equal(await run(app => app.link.touchable(0, 'a')), true);
      await tap('a', X, 0, 'down'); await tap('a', X + 5, 0, 'up'); await wait(100); const [[pin, at]] = await hands(); assert.equal(pin, 'Tapped'); near(at.slice(0, 2), [480 + px(X), 270], 4); assert.equal(at[2], true);
      await tap('a', -X, 0, 'down'); await tap('a', -X, 0, 'up'); await tap('a', X, 0, 'down'); await tap('a', X + 40, 0, 'move'); await tap('a', X, 0, 'up'); await wait(100); assert.deepEqual(await hands(), []);
      await open({ a: ['3D', BALL.replace('tap(hit, emit) {', 'off(hit, emit) {'), P] }, [], ['a']); assert.equal(await run(app => app.link.touchable(0, 'a')), false, 'a code without them takes no finger');
      // Two pictures on each other: the one on top has the ball elsewhere, so the finger goes through.
      await open({ a: ['3D', BALL, P], b: ['3D', BALL.replace('ball.position.x = 1', 'ball.position.x = -1'), P] }, [], ['a', 'b']);
      await run((app, X) => { for (const k of ['down', 'up']) app.link.press(7, k, [{ run: 0, node: 'b', at: { x: X, y: 0 } }, { run: 0, node: 'a', at: { x: X, y: 0 } }]); }, X); await wait(100); assert.deepEqual(await run(app => app.hands.filter(h => h.kind === 'press').map(h => [h.node, h.pin])), [['a', 'Tapped']]);
    });
    await step('finger in 3D: where it is, what it holds, several at once, and its end when the code is another one', async () => {
      await open({ a: ['3D', BALL.replace('/*F*/', FINGER), P] }, [], ['a']);
      await tap('a', X, 0, 'down'); await wait(100); let v = await values(); near([v.X, v.Y], [480 + px(X), 270], 0.1); assert.equal(v.Hit, 1); assert.equal(v.Under, 'ball'); assert.ok(v.PZ > 0.3 && v.PZ <= 0.5, `${v.PZ}`); const deep = v.PZ;
      await tap('a', X + 100, 50, 'move'); await wait(100); v = await values(); near([v.X, v.Y], [480 + px(X + 100), 297], 0.1); assert.ok(v.PX > 1 && Math.abs(v.PZ - deep) < 1e-6);
      await tap('a', -300, 0, 'down', 2); await tap('a', -300, 0, 'up', 2); await wait(100); assert.deepEqual((await hands()).filter(h => h[0] === 'Finger'), [['Finger', ['down', 1]], ['Finger', ['down', 2]], ['Finger', ['up', 2]]]);
      await run((app, code) => app.setTo('a', 'Code', code), `// New\n${BALL.replace('/*F*/', FINGER)}`); await wait(1500); await hands();
      await tap('a', 0, 0, 'move'); await tap('a', 0, 0, 'up'); await wait(100); assert.deepEqual(await hands(), [], 'it belongs to nobody until it lifts'); assert.deepEqual(await says(), []);
    });
    await step('through a crop that is turned, and a card in a Renderer: always the pixels of its own picture', async () => {
      const code = BALL.replace('/*F*/', FINGER);
      await open({ a: ['3D', code, P], f: ['transform-fx', { X: 100, Zoom: 2, Turn: 90 }] }, ['a.Picture > f.Picture'], ['f']);
      await tap('f', 0, 0, 'down'); await wait(100); let v = await values(); near([v.X, v.Y], [480 + px(100), 270], 0.6); await tap('f', 100, 0, 'move'); await wait(100); v = await values(); near([v.X, Math.abs(v.Y - 270)], [480 + px(100), px(50)], 0.6); await tap('f', 100, 0, 'up');
      await open({ a: ['3D', code, P], q: ['quad', { Size: 500 }], cam: ['orbit-camera', { Yaw: 0, Pitch: 0, Distance: 1000 }], r: ['renderer-3d', { Width: 960, Height: 540 }] }, ['a.Picture > q.Picture', 'q.Entity > r.Scene', 'cam.Camera > r.Camera'], ['r']);
      await shot('r', 'card'); await tap('r', 0, 0, 'down'); await wait(150); v = await values(); assert.equal(v.N, 1, J([v, await says()])); near([v.X, v.Y], [480, 270], 1);
      // Beside the card it is still its finger: 1000 away with 45° up and down, and 500 high.
      const u = 500 * 2 * Math.tan(Math.PI / 8) * 1000 / 500; await tap('r', 100, 50, 'move'); await wait(150); v = await values(); near([v.X, v.Y], [480 + px(100 * u / 500 * 1), 270 + px(50 * u / 500 * 1)], 20); await tap('r', -900, 0, 'move'); await wait(150); assert.ok((await values()).X < 0); await tap('r', 0, 0, 'up'); await wait(150); assert.equal((await hands()).filter(h => h[0] === 'Finger').at(-1)[1][0], 'up');
      // Lying down and seen from above; and a code that wants no finger leaves it to the Touchable around the card.
      await open({ a: ['3D', code, P], q: ['quad', { Size: 500, Facing: 'Up' }], cam: ['orbit-camera', { Yaw: 0, Pitch: 0.2, Distance: 1000 }], r: ['renderer-3d', { Width: 960, Height: 540 }] }, ['a.Picture > q.Picture', 'q.Entity > r.Scene', 'cam.Camera > r.Camera'], ['r']);
      await tap('r', 0, 0, 'down'); await tap('r', 0, 60, 'move'); await wait(150); v = await values(); near([v.X], [480], 1); assert.ok(v.Y > 290, `${v.Y}`); await tap('r', 0, 0, 'up'); await wait(150); await hands();
      for (const [own, heard] of [[BALL.replace('tap(hit, emit) {', 'off(hit, emit) {'), true], [code, false]]) {
        await open({ a: ['3D', own, P], q: ['quad', { Size: 500 }], t: ['touch-3d', {}], cam: ['orbit-camera', { Yaw: 0, Pitch: 0, Distance: 1000 }], r: ['renderer-3d', { Width: 960, Height: 540 }] }, ['a.Picture > q.Picture', 'q.Entity > t.Entities', 't.Entity > r.Scene', 'cam.Camera > r.Camera'], ['r']); await run(app => app.hands.splice(0));
        await tap('r', 0, 0, 'down'); await tap('r', 0, 0, 'up'); await wait(150); assert.equal(await run(app => app.hands.some(h => h.kind === 'press' && h.node === 't' && h.pin === 'Tapped')), heard, 'the Touchable around it');
      }
    });
    await step('a drawing in 2D: a tap on the sheet in its pixels, and every finger', async () => {
      const code = `export default ({ stage }) => ({ layer() { const paper = stage.paper(), { ctx } = paper, all = new Map(); return { group: paper.mesh, tap(hit, emit) { emit('Tapped', [Math.round(hit.x), Math.round(hit.y)]); }, finger(f) { if (f.kind === 'up' || f.kind === 'cancel') all.delete(f.id); else all.set(f.id, f); }, update({ out }) { ctx.clearRect(0, 0, 960, 540); ctx.fillStyle = 'red'; for (const f of all.values()) ctx.fillRect(f.x - 20, f.y - 20, 40, 40); paper.changed(); out('N', all.size); } }; } });`;
      await open({ a: ['2D', code, P] }, [], ['a']); for (let i = 0; i < 10; i++) await tap('a', -450 + i * 100, 100, 'down', i); await wait(700); assert.equal((await values()).N, 10); near(await pixel('a', (480 + px(-450)) / 960, (270 + px(100)) / 540), [255, 0, 0, 255]); await shot('a', 'ten-fingers');
      for (let i = 0; i < 10; i++) await tap('a', -450 + i * 100, 100, 'up', i); await wait(100); assert.equal((await values()).N, 0); assert.equal((await hands()).filter(h => h[0] === 'Tapped').length, 0, 'ten slow fingers are no tap'); await tap('a', 0, 0, 'down'); await tap('a', 0, 0, 'up'); await wait(100); assert.deepEqual(await hands(), [['Tapped', [480, 270]]]);
    });
    await step('orbit turns the picture, a thing with a finger stays with the finger, and a tap is still a tap', async () => {
      const code = f => `export default ({ THREE, orbit }) => ({ layer() { const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshNormalMaterial()), camera = orbit({ distance: 5 }); box.userData.touch = true; group.add(box); return { group, camera, tap(h, emit) { emit('Tapped'); }, ${f} update({ out }) { out('X', camera.position.x); out('PZ', camera.position.length()); } }; } });`;
      const pull = async () => { await tap('a', 0, 0, 'down'); for (let i = 1; i < 20; i++) { await tap('a', i * 15, 0, 'move'); await wait(20); } await wait(300); };
      await open({ a: ['3D', code(''), P] }, [], ['a']); await pull(); const x = (await values()).X; assert.ok(Math.abs(x) > 1, `${x}`); await tap('a', 285, 0, 'up'); await shot('a', 'orbit');
      await tap('a', -50, 0, 'down', 1); await tap('a', 50, 0, 'down', 2); await wait(120); for (let i = 1; i < 20; i++) { await tap('a', -50 - i * 8, 0, 'move', 1); await tap('a', 50 + i * 8, 0, 'move', 2); await wait(20); } await wait(300); assert.ok((await values()).PZ < 3.5, 'two zoom'); await tap('a', -200, 0, 'up', 1); await tap('a', 200, 0, 'up', 2); await hands();
      await tap('a', 0, 0, 'down'); await tap('a', 0, 0, 'up'); await wait(100); assert.deepEqual(await hands(), [['Tapped', null]]);
      await open({ a: ['3D', code('finger() {},'), P] }, [], ['a']); const was = (await values()).X; await pull(); assert.equal((await values()).X, was, 'it pulls the box, not the camera'); await tap('a', 285, 0, 'up'); assert.deepEqual(await says(), []);
    });
    await step('noise, clouds and cells are those of the shaders', async () => {
      const at = (i, j) => [(i - 32) * 0.37 + 0.013, (j - 18) * 0.29 + 0.007, (i * 0.11 + j * 0.07) % 5], worst = {};
      for (const [name, glsl, own] of [['noise 2', 'noise(p.xy)', p => noise(p[0], p[1])], ['noise 3', 'noise(p)', p => noise(...p)], ['clouds 2', 'clouds(p.xy)', p => clouds(p[0], p[1])], ['clouds 3', 'clouds(p)', p => clouds(...p)], ['cells x', 'cells(p).x * 0.7', p => cells(...p).x * 0.7], ['cells y', 'cells(p.xy).y', p => cells(p[0], p[1]).y], ['cells z', 'cells(p).z', p => cells(...p).z]]) {
        await open({ s: ['shader', { Width: 64, Height: 36, Code: `void main() { vec2 q = floor(uv * resolution); vec3 p = vec3((q.x - 32.0) * 0.37 + 0.013, (q.y - 18.0) * 0.29 + 0.007, mod(q.x * 0.11 + q.y * 0.07, 5.0)); float v = clamp(${glsl}, 0.0, 1.0) * 255.0; fragColour = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0); }` }] }, [], ['s']);
        const got = await run(app => { const l = app.look('s', 64), c = new OffscreenCanvas(64, 36), g = c.getContext('2d'); g.drawImage(l.image, l.x, l.y, l.w, l.h, 0, 0, 64, 36); return { w: l.w, d: [...g.getImageData(0, 0, 64, 36).data] }; }); assert.equal(got.w, 64);
        let far = 0; for (let j = 0; j < 36; j++) for (let i = 0; i < 64; i++) { const k = ((35 - j) * 64 + i) * 4, v = (got.d[k] + got.d[k + 1] / 255) / 255; far = Math.max(far, Math.abs(v - Math.min(1, own(at(i, j))))); } worst[name] = +far.toFixed(6); assert.ok(far < 1 / 255, `${name} ${far}`);
      }
      return `the farthest of 2304 places each ${J(worst)}`;
    });
    await step('glow shines around, also into nothing, and leaves the size and what is dark as they are', async () => {
      const code = g => `export default ({ THREE }) => ({ layer() { const group = new THREE.Group(); const a = new THREE.Mesh(new THREE.CircleGeometry(0.4, 48), new THREE.MeshBasicMaterial({ color: '#ffffff' })), b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#336699' })); b.position.x = -2.2; group.add(a, b); return { group, ${g} update() {} }; } });`;
      const wall = 0.5 - 2.2 / (10 * Math.tan(Math.PI / 8) * 16 / 9); await open({ a: ['3D', code(''), P] }, [], ['a']); const x = 0.5 + 0.075, dark = await pixel('a', x, 0.5), blue = await pixel('a', wall, 0.5); await shot('a', 'glow-off'); assert.equal(dark[3], 0);
      await open({ a: ['3D', code('glow: 0.8,'), P] }, [], ['a']); const lit = await pixel('a', x, 0.5); await shot('a', 'glow-on'); assert.ok(lit[3] > 8 && lit[3] < 250, J(lit)); near(await pixel('a', wall, 0.5), blue, 12); assert.deepEqual(await run(app => { const l = app.look('a', 960); return [l.w, l.h]; }), [960, 540]); assert.deepEqual(await says(), []);
      await open({ a: ['3D', code("glow: { strength: 'much' },"), P] }, [], ['a']); assert.match((await says()).join(), /"glow" of layer\(\) is a number/); return `${J(lit)} beside the disc`;
    });
    await step('letters that stand in the scene: ours, those of a file, and one that a font has not', async () => {
      const code = (set, text = 'Größe', head = '', given = '') => `export default ${given} ({ THREE, textShape, roundedBox, mergeShapes, assets }) => { ${head} return { layer() { const group = new THREE.Group(), mesh = new THREE.Mesh(textShape('${text}', { size: 1, round: 0.03${set} }), new THREE.MeshNormalMaterial()), box = new THREE.Mesh(roundedBox(4, 0.4, 0.4, 0.15), new THREE.MeshNormalMaterial()); mesh.position.y = 0.4; box.position.y = -1; group.add(mesh, box); return { group, update({ t }) { mesh.rotation.y = 0.4; } }; } }; }`;
      const covered = () => run(app => { const l = app.look('a', 960), c = new OffscreenCanvas(l.w, l.h).getContext('2d'); c.drawImage(l.image, l.x, l.y, l.w, l.h, 0, 0, l.w, l.h); const d = c.getImageData(0, 0, l.w, l.h).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; });
      await open({ a: ['3D', code(''), P] }, [], ['a']); await shot('a', 'letters'); assert.deepEqual(await says(), []); assert.ok(await covered() > 20000);
      await open({ a: ['3D', code(', font', 'Own', "const font = await assets.font('own.woff');", 'async'), P] }, [], ['a']); assert.deepEqual(await says(), []); await shot('a', 'letters-own'); assert.ok(await covered() > 20000);
      await open({ a: ['3D', code('', 'Ж?'), P] }, [], ['a']); assert.match((await says()).join(), /has no letter "Ж"/);
      await open({ a: ['3D', code(', font', 'Own', "const font = await assets.font('own.woff2');", 'async'), P] }, [], ['a'], false); await run(app => app.wait(() => app.problems.length)); assert.match((await says()).join(), /WOFF2 does not/);
    });
    await step('what does nothing here says so: fetch, alert, a timer, a word that was not asked for, an old addon', async () => {
      const one = async (code, re) => { await open({ a: ['3D', code, P] }, [], ['a'], false); await run(app => app.wait(() => app.problems.length)); await wait(400); const s = (await says()).join('\n'); assert.match(s, re); c.errors.length = 0; return s; }, layer = (body, given = 'THREE') => `export default ({ ${given} }) => ({ layer() { const group = new THREE.Group(); ${body} return { group, update() {} }; } });`;
      await one(layer("fetch('https://example.org/a.json').catch(() => {});"), /calls fetch\(\), and there is no network/); await one(layer("alert('hello');"), /calls alert\(\)/); await one(layer('setTimeout(() => {}, 100);'), /uses setTimeout\(\)/);
      await one(layer('noise(1, 2);'), /make\(\{ …, noise \}\)/); await one(layer('new THREE.OrbitControls();'), /orbit\(\{ distance: 5 \}\)/); await one(layer("noise('a', 2);", 'THREE, noise'), /noise\(x, y\).*wants numbers/); await one(layer('orbit({ distanc: 3 });', 'THREE, orbit'), /Did you mean "distance"/);
      await one(`export default ({ THREE, orbit }) => { const camera = orbit(); return { layer() { return { group: new THREE.Group(), camera, update() {} }; } }; }`, /orbit\(\) was called in make\(\)/);
    });
    await step('a very large sheet covers its picture, and says that it has fewer pixels', async () => {
      await open({ a: ['2D', "export default ({ stage }) => ({ layer() { const p = stage.paper(8000, 4500); p.ctx.fillStyle = '#00ff00'; p.ctx.fillRect(0, 0, p.width, p.height); p.changed(); return { group: p.mesh, update() {} }; } });", P] }, [], ['a']); near(await pixel('a', 0.99, 0.5), [0, 255, 0, 255]); assert.match((await says()).join(), /at most 4096 pixels/);
    });
    await step('on the table: a colour, noise, what is under a finger; orbit and glow say that they are not for it', async () => {
      const code = more => `export default ({ THREE, noise, orbit, roundedBox }) => ({ layer() { const group = new THREE.Group(), mesh = new THREE.Mesh(roundedBox(200, 40, 200, 15), new THREE.MeshStandardMaterial()); mesh.userData.touch = true; group.add(mesh); return { group, ${more} finger(f) { if (f.kind === 'down' && f.under(mesh)?.object !== mesh) throw new Error('nothing under it'); f.point.toArray(); }, tap(hit) { if (!Number.isFinite(hit.x + hit.y)) throw new Error('no place'); }, update({ t, inputs }) { mesh.material.color.set(inputs.Colour); mesh.position.set(400 + noise(t / 1000, 1) * 100, 20, 400); } }; } });`, p = pins([colour('Colour', 1, 0.3, 0)]);
      const [a, b] = await onTable([{ name: 'plain', code: code(''), pins: p }, { name: 'wrong', code: code('glow: 1, camera: orbit(),'), pins: p }]);
      assert.ok(a.ok, J(a.lines.filter(l => !l.ok))); const s = b.lines.map(l => l.text).join('\n'); assert.match(s, /one camera for all/); assert.match(s, /Bloom of the node Effects/);
    });
  } finally { await c.stop(); }
  console.log(bad ? `${bad} BAD` : 'all hold'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
