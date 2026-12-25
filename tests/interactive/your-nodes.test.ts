// The quick half of the watch over docs/INTERACTIVE-YOUR-NODES.md, without a browser: its codes, and that each button, node and message it names is still called so in the app.
// The codes run in the page that draws, and each message is provoked, in packages/ix-code/test/your-nodes.cjs.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LIBRARY } from '../../packages/ix-contracts/src/index.ts';
import { isBad, pinsIn } from '../../packages/ix-code/src/note.ts';
import { missing, read } from '../../packages/ix-code/src/read.ts';
import { check } from '../../packages/ix-draw/src/shaders/code.ts';

const at = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url)), text = (p: string) => readFileSync(at(p), 'utf8').replace(/\r\n/g, '\n');
const page = text('docs/INTERACTIVE-YOUR-NODES.md'), codes = [...page.matchAll(/^```(\w*)\n([^]*?)^```$/gm)].map(m => ({ lang: m[1]!, code: m[2]! })), prose = page.replace(/^```[^]*?^```$/gm, '');
const source = ['ix-canvas', 'ix-code', 'ix-scene', 'ix-draw', 'ix-help'].flatMap(p => (readdirSync(at(`packages/${p}/src`), { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f)).map(f => text(`packages/${p}/src/${f}`))).join('\n');

test('every three.js code brings all three lists of pins, and each name has its pin', () => {
  const three = codes.filter(c => c.lang === 'js'); assert.ok(three.length >= 7);
  for (const { code } of three) {
    const b = pinsIn(code); assert.ok(b && !isBad(b), code.slice(0, 200)); assert.ok(b.space);
    // A list that is left out keeps the pins of the code before: a reader who pastes one step over another would have both.
    const note = JSON.parse(/\/\* pins\n([^]*?)\*\//.exec(code)![1]!); assert.deepEqual(['inputs', 'outputs', 'events'].filter(k => !Array.isArray(note[k])), []);
    const names = (l: { name: string }[]) => l.map(p => p.name), r = read(b.code); assert.equal(r.fault, null); assert.deepEqual(missing(b.code, r, { input: names(note.inputs), output: names(note.outputs), event: note.events }), []);
  }
});
test('every shader passes the check', () => { const l = codes.filter(c => c.lang === 'glsl'); assert.ok(l.length >= 3); for (const { code } of l) assert.equal(check(code, code.includes('fragColour') ? 'shader' : 'material'), null); assert.deepEqual([...new Set(codes.map(c => c.lang))].sort(), ['glsl', 'js']); });
test('the buttons and rows have these names in the app', () => { for (const w of ['Make a block', 'New block', 'Keep in the Library', 'Make it its own', 'Seldom used', 'Copy for an assistant', 'New from', 'What the words mean', 'Your own node', 'Make your own node', 'Your own three.js code', 'Mine']) { assert.ok(prose.includes(w), `the page does not say ${w}`); assert.ok(source.includes(w), `the app does not say ${w}`); } });
test('the nodes, and the pins of theirs that one is told to wire', () => {
  const pin = (node: string, side: 'in' | 'out', name: string) => { const l = Object.values(LIBRARY).find(n => n.name === node); assert.ok(l, node); assert.ok(prose.includes(`*${node}*`), `the page does not say ${node}`); assert.ok(l[side].some(p => p.name.toLowerCase() === name.toLowerCase()), `${node} has no ${name}`); };
  pin('LFO', 'out', 'Wave'); pin('LEDStrip', 'in', 'Colour'); pin('Animator', 'in', 'Play'); pin('Table', 'in', '3D Scene'); pin('Stopwatch', 'in', 'Speed'); pin('Stopwatch', 'out', 'Time'); pin('ShaderMaterial', 'out', 'Material');
  for (const n of ['ThreeJS', 'Shader']) assert.ok(Object.values(LIBRARY).some(l => l.name === n));
});
test('what a shader says when it is too heavy, which nobody provokes on purpose', () => assert.match(source, /`Too heavy: /));
