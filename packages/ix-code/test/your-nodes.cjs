// The page docs/INTERACTIVE-YOUR-NODES.md in the real page that draws: every code of it as it stands there, and every message of its two tables provoked by the mistake it is about.
// `node test/your-nodes.cjs [folder for pictures] [only: a word]`. The quick half, without a browser, is tests/interactive/your-nodes.test.ts.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { closed, tryIt, onTable } = require('./closed.cjs');
const page = fs.readFileSync(path.join(__dirname, '../../../docs/INTERACTIVE-YOUR-NODES.md'), 'utf8').replace(/\r\n/g, '\n'), out = process.argv[2], only = process.argv[3] ?? '';
if (out) fs.mkdirSync(out, { recursive: true });
const codes = [...page.matchAll(/^### (.*)\n|^## (.*)\n|^```(js|glsl)\n([^]*?)^```$/gm)].reduce((o, m) => { if (m[4]) o.all.push({ head: o.head, lang: m[3], code: m[4] }); else o.head = m[1] ?? m[2]; return o; }, { head: '', all: [] }).all;
const says = head => { const t = page.slice(page.indexOf(head)).split('\n| --- | --- |\n')[1].split('\n\n')[0]; return t.split('\n').map(l => /^\| `(.*?)` \|/.exec(l)[1]); };

const make = (layer, update = '', o = {}) => ({ use: 'three', space: '3D', ...o, code: o.code ?? `export default ${o.async ?? ''}function make({ THREE${o.has ?? ''} }) { ${o.before ?? ''} return { layer() { const group = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); ${layer} return { group, update({ t, inputs, out, emit, pucks }) { ${update} } }; } }; }` });
const add = 'group.add(mesh);', pins = { inputs: [{ name: 'Size', kind: 'number', value: 1 }] };
/** By the first cell of the table: the code with that mistake. */
const WRONG = {
  'inputs.size is not one of its inputs': make(add, 'mesh.scale.setScalar(inputs.size);', { pins }),
  'It sets "High", which is not one of its outputs': make(add, "out('High', 1);"),
  'It sends "Top", which is not one of its events': make(add, "emit('Top');"),
  'stage is not defined': make(add, 'mesh.position.x = stage.width;'),
  'make() must give back an object with a function layer()': make('', '', { code: 'export default function make({ THREE }) { return new THREE.Group(); }' }),
  'must begin with: export default function make': make('', '', { code: 'const wheel = 1;' }),
  'Take THREE from make({ THREE })': make('', '', { code: "import * as THREE from 'three';\nexport default function make() { return { layer() { return { group: new THREE.Group() }; } }; }" }),
  'There are no addons of three.js here': make('', '', { code: "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nexport default function make({ THREE }) { return { layer() { return { group: new THREE.Group() }; } }; }" }),
  'It makes new shapes, textures or materials in each update()': make(add, 'for (let i = 0; i < 10; i++) { mesh.geometry = new THREE.BoxGeometry(); group.add(mesh.clone()); }'),
  'There is no file "wood.jpg"': make(add, '', { async: 'async ', has: ', assets', before: "const wood = await assets.texture('wood.jpg');" }),
  'is still being loaded': make(`mesh.material.map = wood; ${add}`, '', { has: ', assets', before: "const wood = assets.texture('wood.jpg');" }),
  'This code never came to an end': make(add, 'while (t > 0) {}'),
  'A puck has no "x"': make(add, 'for (const p of pucks) mesh.position.x = p.x;', { space: 'Table' }),
  'Only the background lights the table': make(`${add} group.add(new THREE.PointLight());`, '', { space: 'Table' }),
  'There is no THREE.': make(add, 'mesh.position.x = THREE.Math.degToRad(t);'),
  'finds no file here': make(`mesh.material.map = new THREE.TextureLoader().load('wood.jpg'); ${add}`),
  'Ask for it: make({ …, noise })': make(add, 'mesh.position.x = noise(t, 1);'),
  'calls fetch(), and there is no network here': make(`fetch('https://example.org/a.json').catch(() => {}); ${add}`),
  'calls alert(), which shows nothing here': make(`alert('Hello'); ${add}`),
  'It uses setTimeout()': make(`setTimeout(() => {}, 100); ${add}`),
  'The font has no letter': make(`mesh.geometry = textShape('Ж'); ${add}`, '', { has: ', textShape' }),
  'orbit() is a camera, and on the table there is one camera for all': make('', '', { space: 'Table', code: 'export default ({ THREE, orbit }) => ({ layer() { return { group: new THREE.Group(), camera: orbit(), update() {} }; } })' }),
  '"glow" of layer() is a number': make('', '', { code: "export default ({ THREE }) => ({ layer() { return { group: new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), glow: 'much', update() {} }; } })" }),
  'It cannot be exchanged, only changed': make(add, 'mesh.position = new THREE.Vector3(1, 0, 0);'),
  'Is it "await"?': make(add, '', { has: ', assets', before: "const wood = await assets.texture('wood.jpg');" }),
  'only JavaScript runs here': make(add, 'const speed: number = 2; mesh.position.x = speed;'),
  'that is not a number, so nobody sees it': make(add, 'mesh.position.x = mesh.position.w * 2;'),
  'Its update() takes': make(add, 'for (const e = performance.now() + 40; performance.now() < e;);', { pins }),
  'The group is a sheet of stage.paper()': make('', '', { code: 'export default function make({ stage }) { return { layer() { const paper = stage.paper(); return { group: paper, update() {} }; } }; }' }),
};
const glsl = code => ({ use: 'shader', code });
const WRONG_GLSL = {
  'is not known here': glsl('void main() { fragColour = vec4(vec3(Size), 1.0); }'),
  'A whole number stands where one with a point is needed': glsl('void main() { float a = 1; fragColour = vec4(a); }'),
  'There is no ; at the end of this line': glsl('void main() {\n  float a = 1.0\n  fragColour = vec4(a);\n}'),
  'This loop never ends': glsl('void main() { float a = 0.0; for (int i = 0; i >= 0; ) { a += 0.1; } fragColour = vec4(a); }'),
  'One uniform on each line': glsl('uniform float A, B;\nvoid main() { fragColour = vec4(A, B, 0.0, 1.0); }'),
  // Made on purpose it would stop the card of whoever runs this: the quick half looks for its words in the source.
  'Too heavy': null,
};
(async () => {
  const { pinsIn, isBad } = await import('../src/note.ts'), { shaderPins } = await import('../../ix-contracts/src/index.ts');
  assert.deepEqual(says('### What the app says').sort(), Object.keys(WRONG).sort()); assert.deepEqual(says('### What a shader says').sort(), Object.keys(WRONG_GLSL).sort());
  const right = codes.map(({ head, lang, code }) => {
    if (lang === 'glsl') return { name: `${head} ${code.includes('Film') ? 'filter' : ''}`.trim(), use: code.includes('fragColour') ? 'shader' : 'shader-material', code, pins: { inputs: shaderPins(code), outputs: [], events: [] }, still: code.includes('Film') };
    const b = pinsIn(code); assert.ok(b && !isBad(b), head); return { name: `${head} ${code.includes('assets.') ? 'file' : ''}`.trim(), use: 'three', space: b.space, code: b.code, pins: JSON.parse(b.pins), still: b.space === 'Table' };
  }).filter(x => x.name.includes(only));
  let bad = 0; const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok ' : 'BAD'} ${text}`); }, png = (x, p) => { if (out && p) fs.writeFileSync(path.join(out, `${x.name.replace(/\W+/g, '-')}.png`), p); };
  const c = await closed({ 'wood.jpg': fs.readFileSync(path.join(__dirname, '../../ix-help/assets', fs.readdirSync(path.join(__dirname, '../../ix-help/assets')).find(f => /\.jpe?g$/.test(f)))) });
  try { for (const x of right) { const r = await tryIt(c, x); say(r.ok && (r.moves || x.still), `${x.name}: ${r.ends} ends, ${r.moves ? 'moves' : 'stands still'}, ${JSON.stringify(r.out)}, ${r.fired} events, ${r.ms?.toFixed(1)} ms${r.problems.map(p => `\n      ${p}`).join('')}`); png(x, r.png); } } finally { await c.stop(); }
  const table = [...right, ...Object.entries(WRONG).filter(([n]) => n.includes(only)).map(([name, x]) => ({ name, ...x, pins: { inputs: [], outputs: [], events: [], ...x.pins }, wrong: name }))].filter(x => x.space === 'Table');
  for (const r of table.length ? await onTable(table) : []) { const x = table.find(t => t.name === r.name), text = r.lines.filter(l => !l.ok || l.warn).map(l => `${l.name}: ${l.text}`).join('\n      '); say(x.wrong ? text.includes(x.wrong) : r.ok, `${r.name} on the table${text && `\n      ${text.slice(0, 600)}`}`); }
  const w = await closed();
  try { for (const [name, x] of Object.entries({ ...WRONG, ...WRONG_GLSL })) if (x && x.space !== 'Table' && name.includes(only)) { const r = await tryIt(w, x); say(r.problems.some(p => p.includes(name)), `${name}\n      ${r.problems.slice(0, 2).join('\n      ')}`); } } finally { await w.stop(); }
  console.log(bad ? `${bad} BAD` : 'all hold'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
