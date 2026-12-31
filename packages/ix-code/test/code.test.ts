import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CompletionContext } from '@codemirror/autocomplete';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import { EditorState } from '@codemirror/state';
import { layerPins, SHADER_STARTERS, shaderPins } from '@artlux/ix-contracts';
import { codeSettings, settingEdits } from '../src/edits.ts';
import { completions, shaderWords } from '../src/words.ts';
import { asShader, readShader, renameWord, shaderSet, withPins } from '../src/glsl.ts';
import { addPin, changePin, freeName, listText, movePin, readList, readPins, removePin, renamePin, valueText, writePins } from '../src/pins.ts';
import type { PinSet } from '../src/pins.ts';
import { missing, read, renameUses } from '../src/read.ts';
import { STARTS, untouched } from '../src/starters.ts';
import { Burst, change, drafts, Sync } from '../src/sync.ts';
import { THREE_NAMES } from '../src/three-names.ts';
import { fit, web } from '../src/web.ts';

const names = (code: string) => read(code).uses.map(u => `${u.side} ${u.name}`), NONE = { input: [], output: [], event: [] };
const kind = (code: string) => { const m = missing(code, read(code), NONE)[0]!; return m.choices ? `${m.kind} ${m.choices.join('|')}` : m.kind; };
const got = (c: ReturnType<typeof addPin>): PinSet => { assert.ok(c.ok, c.ok ? '' : c.wrong); return c.pins; };

test('names are found where the code says them, and not in words or comments', () => {
  assert.deepEqual(names(`const { Size, 'Two Words': two, ...rest } = inputs; inputs.A; inputs?.B; inputs['C d']; f.inputs.D; out('E', 1); f.out("F", 1); emit(\`G\`); // inputs.No\n const s = "inputs.No"; other.X; inputs[name]; out(name, 1);`), ['input Size', 'input Two Words', 'input A', 'input B', 'input C d', 'input D', 'output E', 'output F', 'event G']);
  assert.deepEqual(names('const o = { update({ t, inputs: { Size, Colour: { r } } }) {} }'), ['input Size', 'input Colour']);
  assert.equal(read('inputs[name]').any, true); assert.equal(read('inputs.A').any, false);
});
test('the kind is guessed from what the code does with it', () => {
  for (const [code, k] of [['x = inputs.A * 2', 'number'], ['inputs.A.r', 'colour'], ['const { r, g, b } = inputs.A', 'colour'], ['inputs.A.x', 'point'], ['if (inputs.A) f()', 'switch'], ['f(!inputs.A)', 'switch'], ['inputs.A ? 1 : 2', 'switch'], ["if (inputs.A === 'Left') f(); else if (inputs.A === 'Right') f()", 'choice Left|Right'], ['for (const p of inputs.A) f(p)', 'list'], ['inputs.A.length', 'list'], ['material.map = inputs.A', 'picture'], ["ctx.fillText(inputs.A, 0, 0)", 'text'], ['mesh.visible = inputs.A', 'switch'], ['inputs.Tint', 'colour'], ["out('A', x > 3)", 'switch'], ["out('A', 'word')", 'text'], ["out('A', { x: 1, y: 2 })", 'point'], ["out('A', [1])", 'list'], ["out('A', y)", 'number'], ["switch (inputs.A) { case 'One': break; case 'Two': break; }", 'choice One|Two']] as const) assert.equal(kind(code), k, code);
  assert.equal(missing('inputs.A ?? 40', read('inputs.A ?? 40'), NONE)[0]!.start, 40);
  assert.equal(missing('inputs.A; inputs.A.r', read('inputs.A; inputs.A.r'), NONE)[0]!.kind, 'colour', 'the place that tells more wins');
  const near = (n: string) => missing(`inputs.${n}`, read(`inputs.${n}`), { ...NONE, input: ['Size', 'My Colour'] })[0]?.near; assert.equal(near('size'), 'Size'); assert.equal(near('Sise'), 'Size'); assert.equal(near('Szie'), 'Size'); assert.equal(near('MyColour'), 'My Colour'); assert.equal(near('Speed'), null); assert.equal(near('Size'), undefined);
});
test('a rename reaches every place, keeps the rest, and still reads', () => {
  const code = `const { Size } = inputs; inputs.Size; inputs?.Size; inputs["Size"]; out('Size', inputs.Size); // Size\nother.Size; const { Size: s } = inputs;`;
  assert.equal(renameUses(code, 'input', 'Size', 'Large'), `const { Large: Size } = inputs; inputs.Large; inputs?.Large; inputs["Large"]; out('Size', inputs.Large); // Size\nother.Size; const { Large: s } = inputs;`);
  const two = renameUses(code, 'input', 'Size', "It's large"); assert.equal(two, `const { 'It\\'s large': Size } = inputs; inputs['It\\'s large']; inputs?.['It\\'s large']; inputs["It's large"]; out('Size', inputs['It\\'s large']); // Size\nother.Size; const { 'It\\'s large': s } = inputs;`);
  assert.equal(read(two).fault, null); assert.equal(renameUses(two, 'input', "It's large", 'Size').replace('Size: Size', 'Size'), code.replace('inputs?.Size', "inputs?.['Size']").replace("'Size', inputs.Size", "'Size', inputs['Size']").replace('inputs.Size;', "inputs['Size'];"));
  assert.equal(renameUses("emit('A'); out('A', 1)", 'event', 'A', 'B'), "emit('B'); out('A', 1)");
  assert.equal(renameUses('inputs.Size + (', 'input', 'Size', 'Big'), 'inputs.Big + (', 'a draft with a fault too');
});
test('a fault says its line, and a missing bracket where it was opened', () => {
  const f = (s: string) => { const x = read(s).fault; return x && `${x.line} ${x.text}`; };
  for (const s of STARTS) assert.equal(f(s.code), null, s.name);
  assert.equal(f('a = 1;\nfunction f() {\n  if (x) { y();\n}\n'), '2 This { is never closed'); assert.equal(f('f(1, 2;\n'), '1 This ( is never closed'); assert.match(f('a = [1, 2);')!, /^1 This \[ is not closed before the \)/); assert.equal(f('a();\n}\n'), '2 This } closes nothing');
  assert.equal(f("a = 'open;\nb = 2;"), "1 This text has no ' at its end"); assert.equal(f('a = `open;\nb = 2;'), '1 This text has no ` at its end'); assert.match(f('let 3x = 1')!, /^1 /); assert.match(f('a = 1 +;')!, /^1 /); assert.equal(f('const a = `x ${b} y`; label: for (const x of y) { if (/[)}]/.test(x)) continue label; } async () => { for await (const q of z) q?.a ?? 1n; }; class A { #x = 1; static { } get y() { return this.#x; } }'), null);
});
test('pins: added, changed, moved, renamed, in the words of layerPins', () => {
  let p = readPins(STARTS[0]!.pins).pins;
  p = got(addPin(p, 'input', { name: 'Way', kind: 'choice', choices: ['Up', 'Down'] })); assert.deepEqual(p.inputs.at(-1), { name: 'Way', kind: 'choice', value: 'Up', choices: ['Up', 'Down'] });
  p = got(changePin(p, 'input', 2, { choices: ['Down', 'Left'] })); assert.equal(p.inputs[2]!.value, 'Down', 'a word that is gone cannot stay the start'); p = got(changePin(p, 'input', 2, { kind: 'colour' })); assert.deepEqual(p.inputs[2], { name: 'Way', kind: 'colour', value: { r: 1, g: 1, b: 1 } });
  p = got(changePin(p, 'input', 1, { min: 2 })); assert.equal(p.inputs[1]!.value, 2, 'never outside its limits'); p = got(changePin(p, 'input', 1, { min: undefined })); assert.ok(!('min' in p.inputs[1]!));
  p = got(movePin(p, 'input', 0, 3)); assert.deepEqual(p.inputs.map(x => x.name), ['Size', 'Way', 'Colour']); p = got(movePin(p, 'input', 2, 0)); assert.deepEqual(p.inputs.map(x => x.name), ['Colour', 'Size', 'Way']);
  for (const k of ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list', 'picture'] as const) got(addPin(p, 'input', { name: 'New', kind: k }));
  for (const [c, why] of [[renamePin(p, 'input', 0, 'Size'), /^"Size" is there twice/], [renamePin(p, 'output', 0, 'Picture'), /^"Picture" is there twice/], [renamePin(p, 'input', 0, '  '), /^an input has no name/]] as const) assert.match(c.ok ? '' : c.wrong, why);
  assert.equal(freeName(got(addPin(p, 'event', { name: 'Output1' })), 'output'), 'Output2', 'events and outputs share their names'); assert.equal(got(removePin(p, 'output', 0)).outputs.length, 0); assert.equal(layerPins(writePins(p)).wrong, null);
  assert.equal(readPins('{').broken, true); const half = readPins('{"inputs":[{"name":"A","kind":"number"},{"name":"A","kind":"number"}]}'); assert.equal(half.pins.inputs.length, 2, 'a fault can be put right here'); assert.match(half.wrong!, /^"A" is there twice/);
});
test('lists and values as text', () => { assert.deepEqual(readList('1, 2.5, red'), [1, 2.5, 'red']); assert.deepEqual(readList('[[1,2],"a"]'), [[1, 2], 'a']); assert.equal(readList('[1,'), null); for (const v of [[1, 2], ['a', 'b c'], ['1'], [[1]], [], ['a,b']]) assert.deepEqual(readList(listText(v)), v); assert.equal(valueText(0.123456), '0.12'); assert.equal(valueText({ r: 1, g: 0, b: 0 }), '#ff0000'); });

test('the text of the author is never replaced without a yes, and an echo is never put in twice', () => {
  const s = new Sync('A'); s.text = 'AB'; s.give(); s.text = 'ABC'; assert.equal(s.came('AB'), 'same'); assert.equal(s.text, 'ABC'); assert.equal(s.draft, true);
  s.give(); assert.equal(s.came('ABC'), 'same'); assert.equal(s.came('A'), 'take', 'undo'); assert.equal(s.text, 'A');
  s.text = 'mine'; assert.equal(s.came('theirs'), 'clash'); assert.equal(s.text, 'mine'); assert.equal(s.other, 'theirs'); assert.equal(s.takeOther(), 'theirs'); assert.deepEqual(s.aside, ['mine']); assert.equal(s.draft, false);
  s.text = 'more'; const was = s.give(); s.refused(was); assert.equal(s.draft, true); assert.equal(s.came('theirs'), 'same');
  // Three given before one came back, then undo to the middle one: that is no echo.
  const t = new Sync('0'); for (const x of ['1', '2', '1']) { t.text = x; t.give(); } assert.equal(t.came('1'), 'same'); assert.equal(t.came('2'), 'take'); assert.equal(t.text, '2');
});
test('by chance, ten thousand times: what stands in the editor is what was written or what was taken', () => {
  let n = 7; const rnd = (k: number) => (n = (n * 48271) % 2147483647) % k;
  for (let round = 0; round < 200; round++) {
    const s = new Sync('start'); let project = 'start', echo: string[] = [], id = 0;
    for (let i = 0; i < 50; i++) {
      const was = s.text;
      switch (rnd(5)) {
        case 0: s.text = `w${round} ${id++}`; break;
        case 1: if (s.draft && s.other === null) { s.give(); project = s.text; echo.push(project); } break;
        case 2: { const c = echo.at(-1); echo = []; if (c !== undefined && c === project) { s.came(c); assert.equal(s.text, was, 'an echo changes nothing'); } break; }
        case 3: { echo = []; project = `o${id++}`; const draft = s.draft, r = s.came(project); assert.equal(r, draft ? 'clash' : 'take'); assert.equal(s.text, draft ? was : project); break; }
        default: if (s.other !== null) { if (rnd(2)) s.keepMine(); else assert.equal(s.takeOther(), project); }
      }
      assert.equal(s.known, project);
    }
  }
});
test('one stretch of change, never through the middle of a sign', () => { for (const [a, b] of [['abc', 'abXc'], ['aaa', 'aa'], ['', 'x'], ['x', ''], ['a😀b', 'a😁b'], ['1212', '121212']] as const) { const c = change(a, b)!; assert.equal(a.slice(0, c.from) + c.insert + a.slice(c.to), b); assert.ok(!/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(c.insert)); } assert.equal(change('a', 'a'), null); });
test('typing is one step until a rest, or another place', () => { const b = new Burst('x'), a = b.key(0, 10); assert.equal(b.key(1500, 11), a); assert.equal(b.key(3000, 12), a); assert.notEqual(b.key(5100, 12), a); const c = b.key(5200, 12); assert.notEqual(b.key(5300, 40), c); b.end(); assert.notEqual(b.key(5400, 40), b.key(9000, 40)); });
test('drafts outlive the window, the newest first when there is no room', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > 5000) throw new Error('full'); m.set(k, v); } }, d = drafts(store);
  d.put('a', { text: 'half (', base: '1', at: 1 }); assert.equal(drafts(store).get('a')!.text, 'half ('); d.put('a', null); assert.equal(drafts(store).get('a'), null);
  for (let i = 0; i < 20; i++) d.put(`n${i}`, { text: 'x'.repeat(600), base: '', at: i }); assert.equal(d.get('n0')!.text.length, 600, 'in this window all are there'); const later = drafts(store); assert.ok(later.get('n19')); assert.equal(later.get('n0'), null);
  m.set('artlux.ix.code.drafts', '{bad'); assert.equal(drafts(store).get('a'), null); assert.equal(drafts(null).get('a'), null);
});

// ── code from the web ──
const WEB = {
  modern: `import * as THREE from 'three';\nimport { OrbitControls } from 'three/addons/controls/OrbitControls.js';\n\nconst scene = new THREE.Scene();\nscene.background = new THREE.Color(0x202030);\nconst camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);\nconst renderer = new THREE.WebGLRenderer({ antialias: true });\nrenderer.setPixelRatio(window.devicePixelRatio);\nrenderer.setSize(window.innerWidth, window.innerHeight);\ndocument.body.appendChild(renderer.domElement);\nconst controls = new OrbitControls(camera, renderer.domElement);\ncontrols.enableDamping = true;\nconst cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x00ff00 }));\nscene.add(cube);\ncamera.position.z = 5;\nwindow.addEventListener('resize', onWindowResize, false);\nfunction onWindowResize() {\n  camera.aspect = window.innerWidth / window.innerHeight;\n  renderer.setSize(window.innerWidth, window.innerHeight);\n}\nfunction animate() {\n  requestAnimationFrame(animate);\n  cube.rotation.x += 0.01;\n  cube.rotation.y -= 0.02;\n  controls.update();\n  renderer.render(scene, camera);\n}\nanimate();\n`,
  page: `<!DOCTYPE html><html><body><canvas id="c"></canvas><script type="importmap">{"imports":{}}</script><script type="module">\nimport * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160/build/three.module.js';\nfunction main() {\n  const canvas = document.querySelector('#c');\n  const renderer = new THREE.WebGLRenderer({ antialias: true, canvas });\n  const camera = new THREE.PerspectiveCamera(75, 2, 0.1, 5);\n  camera.position.z = 2;\n  const scene = new THREE.Scene();\n  const cube = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshPhongMaterial({ color: 0x44aa88 }));\n  scene.add(cube);\n  for (let i = 0; i < 3; i++) cube.position.x = Math.random();\n  function render(time) {\n    time *= 0.001; // to seconds\n    cube.rotation.x = time;\n    renderer.render(scene, camera);\n    requestAnimationFrame(render);\n  }\n  requestAnimationFrame(render);\n}\nmain();\n</script></body></html>`,
  init: `let camera, scene, renderer, mesh, t = 0;\ninit();\nfunction init() {\n  camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 1, 1000);\n  scene = new THREE.Scene();\n  mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshNormalMaterial());\n  scene.add(mesh);\n  renderer = new THREE.WebGLRenderer();\n  renderer.setAnimationLoop(animate);\n  document.body.appendChild(renderer.domElement);\n}\nfunction animate() { t += 0.02; mesh.position.y = t; mesh.position.x += 0.001; renderer.render(scene, camera); }\n`,
  named: `import { Scene, PerspectiveCamera, WebGLRenderer, Mesh as M, BoxGeometry, MeshBasicMaterial, Clock } from 'three';\nconst scene = new Scene(), camera = new PerspectiveCamera(50, 1, 0.1, 10), renderer = new WebGLRenderer();\nconst clock = new Clock();\nconst text = \`one\n  two\`;\nconst box = new M(new BoxGeometry(), new MeshBasicMaterial());\nscene.add(box);\nbox.name = text;\nconst seconds = 3;\nconst tick = () => {\n  box.position.y = clock.getElapsedTime() * seconds;\n  box.position.x += clock.getDelta();\n  renderer.render(scene, camera);\n  window.requestAnimationFrame(tick);\n};\ntick();\n`,
};
/** Really runs the code, without a picture. */
async function run(code: string) {
  const m = await import(`data:text/javascript,${encodeURIComponent(code)}`) as { default: (g: object) => { layer(g: object): { group: THREE.Object3D; camera?: THREE.Camera; update(g: object): void } } }, out: Record<string, unknown> = {};
  const l = m.default({ THREE, stage: { width: 200, height: 100 }, table: { width: 1660, height: 934 } }).layer({ seed: 1, random: () => 0.25 }), at = (t: number, inputs = {}) => { l.update({ t: 1000 + t, since: 1000, dt: 500, inputs, out: (n: string, v: unknown) => { out[n] = v; } }); };
  return { l, at, out };
}
const turn = (n: number) => +n.toFixed(6);
test('a page of its own is recognised, code that fits is not', () => { for (const [k, c] of Object.entries(WEB)) assert.match(web(c)!, /whole web page/, k); for (const s of STARTS) assert.equal(web(s.code), null, s.name); assert.equal(web(''), null); assert.equal(web('const a = 1;'), null); });
test('made to fit: it runs, stands where it should, and counts from the time', async () => {
  const f = (c: string) => { const r = fit(c); assert.ok(r.ok, r.ok ? '' : r.change.join('\n')); assert.equal(read(r.code).fault, null); assert.doesNotMatch(r.code, /renderer|document|window|requestAnimationFrame|import|Clock/); assert.equal(web(r.code), null); return r; };
  let r = f(WEB.modern), x = await run(r.code), cube = x.l.group.children[0]!; x.at(1000); assert.equal(turn(cube.rotation.x), 0.6); assert.equal(turn(cube.rotation.y), -1.2); x.at(0); assert.equal(turn(cube.rotation.x), 0, 'the same time, the same picture'); assert.equal((x.l.camera as THREE.PerspectiveCamera).aspect, 2); assert.equal(x.l.group.children.length, 2, 'the colour behind it'); assert.deepEqual(r.said.length, 1);
  r = f(WEB.page); x = await run(r.code); cube = x.l.group.children[0]!; x.at(2000); assert.equal(turn(cube.rotation.x), 2); assert.equal(cube.position.x, 0.25, 'chance of the layer');
  r = f(WEB.init); x = await run(r.code); x.at(1000); assert.equal(turn(x.l.group.children[0]!.position.y), 1.2); assert.equal(x.l.group.children[0]!.position.x, 0.001); assert.ok(r.said.some(s => /adds a little/.test(s)));
  r = f(WEB.named); x = await run(r.code); x.at(2000); assert.equal(x.l.group.children[0]!.position.y, 6, 'its own "seconds" stays its own'); assert.equal(x.l.group.children[0]!.position.x, 0.5); assert.equal(x.l.group.children[0]!.name, 'one\n  two', 'a text of several lines is not moved');
});
test('in doubt nothing is rewritten, and it says what to change', () => {
  const no = (c: string, why: RegExp) => { const r = fit(c); assert.equal(r.ok, false, String(why)); assert.match(r.ok ? '' : r.change.join('\n'), why); };
  const add = (s: string) => WEB.modern.replace('scene.add(cube);', `scene.add(cube);\n${s}`);
  no(add("const map = new THREE.TextureLoader().load('a.jpg');"), /Line 15: it loads a file/); no(add("document.addEventListener('mousemove', e => { cube.position.x = e.x; });"), /mouse/); no(add('setTimeout(() => {}, 100);'), /timer/); no(add('const other = new THREE.Scene();'), /more than one scene/); no(add('renderer.render(other, camera);'), /several steps/); no(add('const max = renderer.capabilities.getMaxAnisotropy(); cube.scale.x = max;'), /needs its renderer/); no(add('await load();'), /waits/); no(add('const now = new Date();'), /clock/);
  no(WEB.modern.replace("'three/addons/controls/OrbitControls.js';", "'three/addons/controls/OrbitControls.js';\nimport { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';"), /EffectComposer/); no(WEB.modern.replace('scene.add(cube);', 'scene.add(cube;'), /Line 14: This \( is never closed/); no('new THREE.WebGLRenderer();', /No single scene/);
  // A turn that has another start cannot be counted from zero: it is left as it is, and said.
  const r = fit(add('cube.rotation.x = 1;')); assert.ok(r.ok); assert.match(r.code, /cube\.rotation\.x \+= 0\.01/); assert.ok(r.said.some(s => /adds a little/.test(s)));
});

test('the starters: their pins are right, all are used, and the same time gives the same things', async () => {
  for (const s of STARTS) {
    const pins = layerPins(s.pins), r = read(s.code); assert.equal(pins.wrong, null, s.name); assert.deepEqual(missing(s.code, r, { input: pins.in.map(p => p.name), output: pins.out.map(p => p.name), event: pins.events }), [], s.name);
    for (const p of [...pins.in, ...pins.out].map(p => p.name).concat(pins.events)) assert.ok(r.uses.some(u => u.name === p), `${s.name}: ${p} is not used`);
    assert.ok(pins.in.length && pins.out.length, s.name); assert.doesNotMatch(s.code.replace(/\/\/.*/g, ''), /Math\.random|Date|performance/); assert.equal(untouched(s.code, s.pins), true);
    if (/stage\.paper/.test(s.code)) continue;
    const inputs = Object.fromEntries(pins.in.map(p => [p.name, p.value])), all = async (times: number[]) => { const x = await run(s.code); for (const t of times) x.at(t, inputs); x.l.group.updateMatrixWorld(); const seen: unknown[] = [x.out]; x.l.group.traverse(o => { seen.push(o.matrixWorld.toArray()); if (o instanceof THREE.InstancedMesh) seen.push([...o.instanceMatrix.array.slice(0, 1600)]); }); return JSON.stringify(seen); };
    assert.equal(await all([10, 5000, 1234]), await all([1234]), `${s.name}: what came before must not count`); assert.notEqual(await all([1234]), await all([2345]), `${s.name}: it moves at once`);
  }
  assert.equal(untouched(`${STARTS[0]!.code} `, STARTS[0]!.pins), false); assert.equal(untouched(STARTS[0]!.code, '{}'), false); assert.equal(untouched(' \n', '{}'), true);
});
test('what fits at the cursor', async () => {
  const p = got(addPin(readPins(STARTS[2]!.pins).pins, 'input', { name: 'Two Words', kind: 'text' })), at = (code: string) => { const i = code.indexOf('|'), doc = code.replace('|', ''), state = EditorState.create({ doc, extensions: [javascriptLanguage] }), r = completions({ pins: () => p, three: () => THREE_NAMES, words: () => [] })(new CompletionContext(state, i, false)); return r && r.options.map(o => o.label); };
  assert.deepEqual(at('x = inputs.|'), ['Colour', 'Size', 'Two Words']); assert.deepEqual(at("inputs['|']"), ['Colour', 'Size', 'Two Words']); assert.deepEqual(at("out('|')"), ['Taps']); assert.deepEqual(at("emit('Ta|')"), ['Tapped']); assert.ok(at('new THREE.Me|')!.includes('Mesh')); assert.deepEqual(at('stage.|'), ['width', 'height', 'space', 'paper']); assert.deepEqual(at('table.|'), ['width', 'height']); assert.ok(at('assets.|')!.includes('texture')); assert.ok(at('THREE.MathUtils.|')!.includes('lerp')); assert.equal(at('box.|'), null); assert.equal(at("'word|'"), null);
  assert.deepEqual(THREE_NAMES, Object.keys(THREE).filter(n => /^[A-Z]/.test(n)).sort(), 'three has another version: make three-names.ts again');
});
test('settings to edits: only what is different, the pins before the code', () => {
  const was = codeSettings({ Code: 'a', Width: 99999 }); assert.deepEqual(was, { Code: 'a', Pins: '', Space: '3D', Width: 4096, Height: 1080 });
  assert.deepEqual(settingEdits('root', 'n', was, { ...was, Code: 'b', Pins: '{}' }), [{ do: 'setSetting', graph: 'root', id: 'n', name: 'Pins', value: '{}' }, { do: 'setSetting', graph: 'root', id: 'n', name: 'Code', value: 'b' }]);
});

// ── shaders: the pins are lines of the text ──
const S = SHADER_STARTERS.shader, same = (a: string, b: string) => { const x = a.split('\n'), y = b.split('\n'); return x.filter((l, i) => l !== y[i]).length; };
test('a change of a pin changes its line, and nothing else', () => {
  const p = shaderSet(S); assert.deepEqual(p.inputs, shaderPins(S)); assert.equal(withPins(S, p), S);
  let c = withPins(S, got(changePin(p, 'input', 0, { value: 5 }, asShader))); assert.match(c, /^uniform float Zoom; \/\/ 5, 1 to 12$/m); assert.equal(same(S, c), 1);
  c = withPins(S, got(changePin(p, 'input', 2, { value: { r: 1, g: 0, b: 0.5 } }, asShader))); assert.match(c, /^uniform vec3 Colour; \/\/ colour 1 0 0\.5$/m);
  c = withPins(S, got(changePin(p, 'input', 0, { kind: 'switch' }, asShader))); assert.match(c, /^uniform bool Zoom; \/\/ off$/m);
  const note = 'uniform int Many; // 3, 1 to 9, how many\nuniform vec2 At; // 0.5 0.5 where\nvoid main() {}\n'; c = withPins(note, got(changePin(shaderSet(note), 'input', 0, { value: 4 }, asShader))); assert.match(c, /^uniform int Many; \/\/ 4, 1 to 9, how many$/m, 'the words of the author stay'); c = withPins(note, got(changePin(shaderSet(note), 'input', 1, { value: { x: 0, y: 1 } }, asShader))); assert.match(c, /\/\/ 0 1, where$/m); assert.deepEqual(shaderPins(c)[1]!.value, { x: 0, y: 1 });
});
test('uniforms are added after the last, moved, taken away; each kind comes back as it was written', () => {
  const p = shaderSet(S);
  for (const [kind, value] of [['number', -0.25], ['switch', true], ['colour', { r: 0.1, g: 0.2, b: 0.3 }], ['point', { x: -1, y: 0.5 }], ['picture', null]] as const) { const c = withPins(S, got(addPin(p, 'input', { name: 'My New', kind, value }, undefined, asShader))); assert.match(c.split('\n')[5]!, /^uniform \w+ My_New;/); assert.deepEqual(shaderPins(c)[3], { name: 'My New', kind, value }); assert.equal(c.split('\n').toSpliced(5, 1).join('\n'), S); }
  const m = withPins(S, got(movePin(p, 'input', 2, 0, asShader))); assert.deepEqual(shaderPins(m).map(x => x.name), ['Colour', 'Zoom', 'Swirl']); assert.equal(m.length, S.length); const d = withPins(S, got(removePin(p, 'input', 1, asShader))); assert.deepEqual(shaderPins(d).map(x => x.name), ['Zoom', 'Colour']); assert.equal(d.split('\n').length, S.split('\n').length - 1);
  const none = got(addPin(shaderSet(''), 'input', { name: 'A' }, undefined, asShader)); assert.equal(withPins('', none), 'uniform float A; // 0\n'); assert.equal(withPins('// note\nvoid main() {}\n', none), '// note\nuniform float A; // 0\n\nvoid main() {}\n'); assert.equal(withPins('// note\n\nvoid main() {}\n', none), '// note\nuniform float A; // 0\n\nvoid main() {}\n');
  assert.deepEqual(got(changePin(none, 'input', 0, { max: 5 }, asShader)).inputs[0], { name: 'A', kind: 'number', value: 0, min: 0, max: 5 }, 'one limit alone cannot be written');
  for (const n of ['3a', 'Été', 'time', 'main', 'vec3', 'a__b', 'Swirl', '']) assert.equal(renamePin(p, 'input', 0, n, asShader).ok, false, n); assert.equal(renamePin(p, 'input', 0, 'How large', asShader).ok, true);
});
test('names in a shader: renamed as words, and a missing one is found with its kind', () => {
  const c = renameWord(S, 'Zoom', 'How large'); assert.match(c, /uniform float How_large; \/\/ 3, 1 to 12/); assert.match(c, /middle\(uv\) \* How_large;/); assert.equal(renameWord('a.Size + Size + Sizes', 'Size', 'B'), 'a.Size + B + Sizes');
  for (const s of Object.values(SHADER_STARTERS)) { const r = readShader(s); assert.equal(r.fault, null); assert.deepEqual(missing(s, r, { input: shaderPins(s).map(p => p.name), output: [], event: [] }), []); for (const p of shaderPins(s)) assert.ok(r.uses.some(u => u.name === p.name), p.name); }
  const code = '#define PI 3.14\n#define Two 2.0\nstruct Ray { vec3 o; };\nfloat Own(float A) { return A; }\nvoid main() { float Mine = 1.0, Next = Two; Ray q; fragColour = texture(Film, uv) * Tint.r + Mine + Next + PI + Own(1.0) + At_me.x + Much; if (Open) discard; /* Not_this */ }';
  assert.deepEqual(missing(code, readShader(code), NONE).map(m => `${m.name} ${m.kind}`), ['Film picture', 'Tint colour', 'At me point', 'Much number', 'Open switch']);
  assert.match(readShader('void main() {\n  a = (1.0; // )\n}').fault!.text, /This \( is not closed/); assert.equal(readShader('void main() {\n').fault!.line, 1);
  const at = (doc: string) => shaderWords({ pins: () => shaderSet(S), three: () => [], shader: 'shader', words: () => [{ name: 'noise', sign: 'float noise(vec3 p)', about: '' }] })(new CompletionContext(EditorState.create({ doc }), doc.length, false))?.options.map(o => o.label); assert.ok(['Zoom', 'noise', 'uv', 'smoothstep'].every(w => at('x = Z')!.includes(w))); assert.equal(at('// Z'), undefined); assert.equal(at('p.x'), undefined);
});
test('a quote that a text program has made round is told', () => { for (const s of ['f(‘#fff’);', 'const a = “b”;']) assert.match(read(s).fault!.text, /straight one/, s); for (const s of ["const a = '“b”';", "// it’s\na;", "f(`‘${a}’`);", "/“/.test(a);"]) assert.equal(read(s).fault, null, s); });
test('TypeScript is told by its name, and JavaScript that looks like it is not', () => {
  const f = (s: string) => { const x = read(s).fault; return x && `${x.line} ${x.text}`; };
  for (const [s, what] of [['let a;\nconst speed: number = 2;', '2 ": number"'], ['const a = b as number;', '1 "as"'], ['function f(x: number) {}', '1 ": number"'], ['function f(y?) {}', '1 "?"'], ['const a = b!;', '1 "!"'], ['a.b!.c = 1;', '1 "!"'], ['\ninterface A { x: number }', '2 "interface"'], ['type A = number;', '1 "type"'], ['enum A { B }', '1 "enum"'], ['class A { private x = 1 }', '1 "private"'], ['const m = new Map<string, number>();', '1 "<string, number>"']] as const) assert.ok(f(s)?.startsWith(`${what} is TypeScript`), `${s} → ${f(s)}`);
  for (const s of ['const o = { a: 1, b: c ? d : e };', 'here: for (;;) break here;', 'switch (a) { case 1: b; default: c }', 'const as = 1; f(as); x = as + 1;', 'a?.b; a ? b : c;', 'if ((a < b) && (c > d)) e;', 'const type = 1, f = new Map(a < b, c > (d));', 'type = 3; readonly.x = 1;', 'a !== b; !a; !!a', 'const { a: b = 1 } = c;', 'x = `${a!=b}`']) assert.equal(f(s), null, s);
});

test('a list in a shader: the editor keeps its size and words, renames its count with it, and it stays a list', () => {
  const code = 'uniform vec2 People[12]; // Points of People\nuniform int PeopleCount;\nuniform float Size; // 1, 0 to 5\nvoid main() { if (PeopleCount > 0) fragColour = vec4(People[0], Size, 1.0); }\n', p = shaderSet(code);
  assert.deepEqual(p.inputs.map(x => [x.name, x.kind, x.many]), [['People', 'point', true], ['Size', 'number', undefined]]); assert.equal(withPins(code, p), code); assert.equal(got(asShader(p)).inputs.length, 2);
  const renamed = renameWord(code, 'People', 'My Hands'); assert.match(renamed, /uniform vec2 My_Hands\[12\];[^]*uniform int My_HandsCount;[^]*My_HandsCount > 0/); assert.deepEqual(shaderPins(renamed).map(x => x.name), ['My Hands', 'Size']);
  // A word that only begins as a list is left alone.
  assert.match(renameWord(code, 'Size', 'Much'), /PeopleCount/);
  const moved = withPins(code, got(movePin(p, 'input', 1, 0, asShader))); assert.match(moved, /^uniform float Size;[^\n]*\nuniform int PeopleCount;\nuniform vec2 People\[12\]; \/\/ Points of People$/m);
  assert.match(withPins(code, got(changePin(p, 'input', 0, { kind: 'number' }, asShader))), /^uniform float People\[12\];/m);
  assert.equal(asShader({ inputs: [{ name: 'A', kind: 'switch', many: true }], outputs: [], events: [] }).ok, false);
  const r = readShader(code); assert.equal(r.fault, null); assert.deepEqual(missing(code, r, { input: ['People', 'Size'], output: [], event: [] }), []);
});
test('a count without its line is not offered as an input', () => {
  const code = 'uniform vec2 People[8];\nvoid main() { if (PeopleCount > 0) fragColour = vec4(People[0], 0.0, 1.0); }';
  assert.deepEqual(missing(code, readShader(code), { input: ['People'], output: [], event: [] }), []);
});
