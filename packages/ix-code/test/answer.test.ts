import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADER_STARTERS } from '@artlux/ix-contracts';
import { answer, answers } from '../src/answer.ts';
import { forAssistant, pinsNote } from '../src/assistant.ts';
import { isBad, pinsIn } from '../src/note.ts';
import type { Brought } from '../src/note.ts';
import type { PinSet } from '../src/pins.ts';
import { STARTS } from '../src/starters.ts';
import { drafts } from '../src/sync.ts';
import { goneOf, goneText, goneWith, withOld } from '../src/wired.ts';

const CODE = "export default function make({ THREE }) {\n  return { layer() { const group = new THREE.Group(); return { group, update({ inputs, out }) { out('H', inputs.Size); } }; } };\n}\n";
const good = (text: string): Brought => { const b = pinsIn(text); assert.ok(b && !isBad(b), JSON.stringify(b)); return b; }, set = (text: string) => JSON.parse(good(text).pins);
const bad = (text: string): string => { const b = pinsIn(text); assert.ok(b && isBad(b), JSON.stringify(b)); return `${b.line} ${b.text}`; };
const SIZE = { name: 'Size', kind: 'number', value: 1, min: 0, max: 3 };

test('the note becomes pins, and goes out of the code', () => {
  const b = good(`/* pins\n{ "space": "2D", "width": 640, "height": 99999, "inputs": [ ${JSON.stringify(SIZE)} ], "outputs": [], "events": ["Top"] }\n*/\n${CODE}`);
  assert.equal(b.code, CODE); assert.equal(b.space, '2D'); assert.equal(b.width, 640); assert.equal(b.height, 4096); assert.deepEqual(JSON.parse(b.pins), { inputs: [SIZE], outputs: [], events: ['Top'] });
  assert.equal(pinsIn(CODE), null); assert.equal(pinsIn(`/* pins are what one sees on a node */\n${CODE}`), null); assert.equal(pinsIn(`// pinstripes\n${CODE}`), null);
});
test('what models really write is taken', () => {
  for (const [why, note] of Object.entries({
    'a comma at the end': `/* pins\n{ "inputs": [ ${JSON.stringify(SIZE)}, ], "events": [], }\n*/`, 'notes in it': `/* pins\n{ // the plugs\n "inputs": [ ${JSON.stringify(SIZE)} // how large\n ] }\n*/`, 'no quotes, other quotes': `/* pins\n{ inputs: [ { name: 'Size', kind: 'number', value: 1, min: 0, max: 3 } ] }\n*/`, 'curly quotes': `/* pins\n{ \u201cinputs\u201d: [ { \u201cname\u201d: \u201cSize\u201d, \u201ckind\u201d: \u201cnumber\u201d, \u201cvalue\u201d: 1, \u201cmin\u201d: 0, \u201cmax\u201d: 3 } ] }\n*/`,
    'a star before each line': `/**\n * pins:\n * { "inputs": [\n *   ${JSON.stringify(SIZE)} ] }\n */`, 'a line': `// pins: { "inputs": [ ${JSON.stringify(SIZE)} ] }`, 'lines': `// pins\n// { "inputs": [\n//   ${JSON.stringify(SIZE)} ],\n//   "events": [] }`, 'a missing comma': `/* pins { "inputs": [ ${JSON.stringify(SIZE)} ] "events": [] } */`, 'only the list': `/* PINS = [ ${JSON.stringify(SIZE)} ]; */`, 'by name': '/* pins { "inputs": { "Size": { "kind": "number", "value": 1, "min": 0, "max": 3 } } } */', 'words of other programs': '/* pins { "inputs": [ { "name": "Size", "type": "float", "default": "1", "min": "0", "max": 3 } ] } */',
  })) { assert.deepEqual(set(`${note}\n${CODE}`).inputs, [SIZE], why); assert.equal(good(`${note}\n${CODE}`).code, CODE, why); assert.equal(good(`const A = 1;\n${note}\n${CODE}`).code, `const A = 1;\n${CODE}`, why); }
  const p = set('/* pins { "inputs": [ {"name":"A","kind":"color","value":"#ff8000"}, {"name":"B","kind":"colour","value":{"r":255,"g":0,"b":0}}, {"name":"C","kind":"boolean","value":true}, {"name":"D","kind":"select","options":["x","y"],"value":"z"}, {"name":"E","kind":"texture","value":null}, {"name":"F","kind":"vec2","value":[1,2]}, {"name":"G","kind":"string"} ], "outputs": [ {"name":"H"}, {"name":"I","kind":"event"} ], "events": [ {"name":"J"} ] } */');
  assert.deepEqual(p.inputs.map((x: { kind: string }) => x.kind), ['colour', 'colour', 'switch', 'choice', 'picture', 'point', 'text']); assert.deepEqual(p.inputs[0].value, { r: 1, g: 0.502, b: 0 }); assert.deepEqual(p.inputs[1].value, { r: 1, g: 0, b: 0 }); assert.equal(p.inputs[3].value, 'x'); assert.deepEqual(p.outputs, [{ name: 'H', kind: 'number' }]); assert.deepEqual(p.events, ['J', 'I']);
});
test('what cannot be read is said with its line, and never half taken', () => {
  assert.match(bad(`/* pins\n{ "inputs": [\n  { "name": "Size", "kind": number } ] }\n*/\n${CODE}`), /^3 "number" needs quotes/);
  assert.match(bad(`/* pins\n{ "inputs": [\n  { "name": "Size" ] }\n*/\n${CODE}`), /^3 } is expected here, not \]/);
  assert.match(bad(`/* pins\n{ "inputs": [ ${JSON.stringify(SIZE)} \n*/\n${CODE}`), /^2 this \[ is never closed/);
  assert.match(bad(`/* pins\n{ "inputs": [\n ${JSON.stringify(SIZE)},\n ${JSON.stringify({ ...SIZE, name: 'Scene' })} ] }\n*/\n${CODE}`), /^4 "Scene" is there twice, or/);
  assert.match(bad('/* pins { "inputs": [ { "name": "A", "kind": "wool" } ] } */'), /the kind of "A" can be/); assert.match(bad('/* pins { "a": 1 } */'), /write \{ "inputs"/);
  assert.match(bad('/* pins { "inputs": [ { "name": "__proto__", "kind": "number" } ] } */'), /cannot be a name/);
});
test('any rubbish is read or refused, never thrown', () => {
  let n = 7; const chance = (m: number) => (n = (n * 48271) % 2147483647) % m, bits = ['{', '}', '[', ']', '"', "'", ',', ':', ' ', '\n', 'inputs', '"inputs"', 'name', '"A"', '1', '-', '.', 'true', '//', '/*', '*/', '\\', '*', 'null', '\u201c'];
  for (let i = 0; i < 20000; i++) { const t = `/* pins {${Array.from({ length: chance(14) }, () => bits[chance(bits.length)]).join('')}`; const b = pinsIn(t); assert.ok(b === null || isBad(b) || typeof b.code === 'string'); }
  assert.ok(isBad(pinsIn(`/* pins ${'['.repeat(50000)}`)));
});
test('the code is found in an answer', () => {
  const f = (t: string) => answer(t, 'three');
  assert.equal(f(`Here is your scene:\n\n\`\`\`js\n${CODE}\`\`\`\n\nWire Size to a slider; it grows.`), CODE); assert.equal(f(`\`\`\`javascript\n${CODE}`), CODE, 'cut off before the last fence'); assert.equal(f(CODE.replaceAll('\n', '\r\n')), CODE);
  assert.equal(f(`Sure! Here it is\n\njavascript\nCopy code\n${CODE}\nYou see nothing yet`), CODE, 'without fences');
  assert.equal(f(`\`\`\`js\nconst a = 1;\n\`\`\`\nand all of it:\n\`\`\`js\n${CODE}\`\`\``), CODE, 'the whole one');
  assert.equal(f(`\`\`\`json\n{ "inputs": [] }\n\`\`\`\n\`\`\`js\n${CODE}\`\`\``), `/* pins\n{ "inputs": [] }\n*/\n${CODE}`, 'pins in a block of their own');
  assert.equal(f('const a = 1;'), null); assert.equal(f('```js\nconst a = 1;\n```'), null, 'a piece goes where the cursor is'); assert.equal(f('Some words'), null);
  for (const [was, is] of [['function make({ stage })', 'function make({ THREE, stage })'], ['async function make({ THREE, stage })', 'async function make({ THREE, stage })'], ['function make()', 'function make({ THREE })']] as const) assert.equal(f(`import * as THREE from 'three';\nexport default ${was} { return { layer() { return { group: new THREE.Group() }; } }; }`), `export default ${is} { return { layer() { return { group: new THREE.Group() }; } }; }\n`);
  const page = "import * as THREE from 'three';\nconst renderer = new THREE.WebGLRenderer();\n"; assert.equal(f(page), null); assert.equal(f(`\`\`\`js\n${page}\`\`\``), page, 'a web page: the page has words for it');
  assert.equal(answer('Here:\n```glsl\nvoid main() { fragColour = vec4(1.0); }\n```\n', 'shader'), 'void main() { fragColour = vec4(1.0); }\n'); assert.equal(answer('A red one\nvoid main() { fragColour = vec4(1.0); }\nIt is red', 'shader'), 'void main() { fragColour = vec4(1.0); }\n');
});
test('what is copied for an assistant comes back as it was', () => {
  for (const s of STARTS) {
    const set = { Code: s.code, Pins: s.pins, Space: s.space, Width: 1280, Height: 720 }, text = forAssistant({ skill: '---\nname: x\n---\n# Skill\n```js\nexport default 1\n```', language: 'three', set, code: s.code, troubles: [{ line: 1, text: 'It is wrong' }] });
    assert.ok(text.startsWith('# Skill\n')); assert.ok(text.endsWith('# What I want:\n\n')); assert.ok(text.includes(`- In the line \`${s.code.split('\n')[0]!.trim()}\`: It is wrong`));
    const b = good(answer(text, 'three')!); assert.equal(b.code, s.code); assert.deepEqual(JSON.parse(b.pins), JSON.parse(s.pins)); assert.equal(b.space, s.space); if (s.space !== 'Table') assert.equal(b.width, 1280);
  }
  const pins = JSON.stringify({ inputs: [{ name: 'A */ B', kind: 'text', value: '``` */ // \n "x"' }], outputs: [], events: [] }), b = good(`${pinsNote({ Pins: pins, Space: '3D', Width: 16, Height: 16 })}\n${CODE}`); assert.equal(b.pins, pins); assert.equal(b.code, CODE);
});

// ── wires, and more than one code ──
const pinned = (inputs: string[], more = {}) => JSON.stringify({ inputs: inputs.map(name => ({ name, kind: 'number', value: 1 })), outputs: [{ name: 'High', kind: 'number' }], events: ['Top'], ...more });
test('a list that the note leaves out stays as it is; an empty one is empty', () => {
  const f = (note: string) => { const b = pinsIn(`/* pins ${note} */\n${CODE}`, pinned(['Size'])); assert.ok(b && !isBad(b), JSON.stringify(b)); const j = JSON.parse(b.pins); return [j.inputs, j.outputs].map(l => l.map((x: { name: string }) => x.name).join()).concat(j.events.join()); };
  assert.deepEqual(f('{ "inputs": [{ "name": "Scale" }] }'), ['Scale', 'High', 'Top']); assert.deepEqual(f('{ "events": [] }'), ['Size', 'High', '']); assert.deepEqual(f('{ "inputs": [], "outputs": [] }'), ['', '', 'Top']);
  assert.deepEqual(f('{ "outputs": [{ "name": "Size" }] }'), ['', 'Size', 'Top'], 'it moved to the other side'); assert.deepEqual(f('{ "inputs": [], "outputs": [{ "name": "High", "kind": "event" }] }'), ['', '', 'High,Top']);
  assert.deepEqual(set(`/* pins { "inputs": [] } */\n${CODE}`).outputs, [], 'nothing is known of before');
  assert.match((pinsIn(`/* pins { "inputs": [{ "name": "A", "kind": "wool" }] } */`, pinned([])) as { text: string }).text, /can be/); assert.ok(!isBad(pinsIn(`/* pins { "inputs": [] } */`, 'rubbish')));
});
test('of two notes in one code the last counts, and none stays', () => {
  const b = good(`/* pins { "space": "2D", "inputs": [{ "name": "A" }] } */\n${CODE}/* pins { "inputs": [{ "name": "B" }] } */\n`); assert.equal(JSON.parse(b.pins).inputs[0].name, 'B'); assert.equal(b.code, CODE); assert.equal(b.space, '2D');
  assert.match(bad(`/* pins\n{ "inputs": [] }\n*/\nlet a;\n/* pins { "inputs": [ } */\n${CODE}`), /^5 /); assert.match(bad('/* pins {"events":[]} */\n'.repeat(5000)), /too many/);
});
test('a wired pin that goes is told; one gone and one new of a kind is a new name', () => {
  const p = (inputs: [string, string][], outputs: string[] = [], events: string[] = []): PinSet => ({ inputs: inputs.map(([name, kind]) => ({ name, kind: kind as 'number' })), outputs: outputs.map(name => ({ name, kind: 'number' })), events }), any = () => true;
  assert.deepEqual(goneOf(p([['Size', 'number']]), p([['Scale', 'number']]), any), [{ side: 'input', name: 'Size', to: 'Scale' }]); assert.deepEqual(goneOf(p([['Size', 'number']]), p([['Scale', 'number']]), () => false), []); assert.deepEqual(goneOf(p([['Size', 'number']]), p([]), undefined), []);
  assert.deepEqual(goneOf(p([['Size', 'number']]), p([['Tint', 'colour']]), any), [{ side: 'input', name: 'Size' }], 'another kind'); assert.deepEqual(goneOf(p([['Size', 'number']]), p([['A', 'number'], ['B', 'number']]), any), [{ side: 'input', name: 'Size' }], 'which one?');
  assert.deepEqual(goneOf(p([['Size', 'number'], ['Far', 'number']]), p([['A', 'number']]), (_, n) => n === 'Size'), [{ side: 'input', name: 'Size' }], 'the other one may be it, wired or not');
  assert.deepEqual(goneOf(p([], ['High'], ['Top']), p([], ['Up'], ['High']), any), [{ side: 'event', name: 'Top' }], 'High is an event now, at the same place');
  assert.deepEqual(withOld(p([['Scale', 'number']]), p([['Size', 'number']], ['High'], ['Top']), [{ side: 'input', name: 'Size' }, { side: 'event', name: 'Top' }]), p([['Scale', 'number'], ['Size', 'number']], [], ['Top']));
  assert.equal(goneText([{ side: 'input', name: 'Size', to: 'Scale' }]), 'Size is wired and would go. Is it Scale now?'); assert.equal(goneText([{ side: 'input', name: 'A' }, { side: 'input', name: 'B', to: 'C' }]), 'A and B are wired and would go. Is B now C?');
});
test('the last whole code is taken, with the last pins; the others can be chosen', () => {
  const one = `// a much longer one\n${CODE}`, two = CODE.replace("'H'", "'Now'"), js = (c: string) => `\`\`\`js\n${c}\`\`\`\n`, json = (n: string) => `\`\`\`json\n{ "inputs": [{ "name": "${n}" }] }\n\`\`\`\n`, names = (t: string) => answers(t, 'three').map(f => { const b = pinsIn(f.code); return `${f.code.includes("'Now'") ? 2 : 1}${b && !isBad(b) ? ` ${JSON.parse(b.pins).inputs[0].name}` : ''}: ${f.said}`; });
  assert.equal(answer(`Before:\n\n${js(one)}\n**The corrected code:**\n\n${js(two)}`, 'three'), two); assert.deepEqual(names(`Before:\n\n${js(one)}\n**The corrected code:**\n\n${js(two)}\nEnjoy`), ['1: Before', '2: The corrected code']);
  assert.deepEqual(names(`Before:\n${json('Old')}Now:\n${json('New')}${js(two)}`), ['2 Old: Before', '2 New: Now']); assert.deepEqual(names(`Before:\n${json('Old')}${js(one)}Now:\n${json('New')}${js(two)}`), ['1 Old: Before', '2 New: Now']);
  assert.deepEqual(names(`Before:\n${js(one)}Now:\n${js(two)}Its pins:\n${json('New')}`), ['1 New: Before', '2 New: Now']); assert.equal(answers(`${js(two)}again\n${js(two)}`, 'three').length, 1, 'the same twice is one');
  assert.deepEqual(answers('const a = 1;', 'three'), []); const g = (c: string) => `void main() { fragColour = vec4(${c}); }\n`; assert.equal(answer(`Old\n${js(g('0.5, 0.5, 0.5, 1.0'))}New\n${js(g('1.0'))}`, 'shader'), g('1.0'));
});
test('a code that is perhaps shortened is marked, and never left out', () => {
  const js = (c: string, l = 'js') => `\`\`\`${l}\n${c}\n\`\`\`\n`, one = CODE.trimEnd(), all = (t: string, l: 'three' | 'shader' = 'three') => answers(t, l).map(x => (x.short ? 'short' : 'whole')).join(), body = (note: string) => one.replace('const group', `\n${note}\n const group`);
  for (const rest of ['...', '[...]', '(...)', '… same setup', '... the rest as before', 'rest of the code stays the same', '[rest of the code]', 'rest of code', 'keep everything else as it was', '--- same code ---', '(same code)', 'Existing setup code goes in this place', 'same layer code', 'etc.', 'omitted for brevity', 'code omitted', 'previous code', 'everything else as you had it', 'leave this part as it was', 'TODO: rest', 'the same as in your version', 'your existing code here', 'unchanged', '(everything else is unchanged)', 'same as above']) for (const t of [`// ${rest}`, `/* ${rest} */`]) {
    assert.equal(all(js(body(t))), 'short', t); assert.equal(all(`${js(one)}The part that changed:\n${js(body(t))}`), 'whole,short', t); assert.equal(answer(js(body(t)), 'three'), null); assert.equal(all(body(t)), 'short', `without a fence: ${t}`);
  }
  assert.equal(all(js('export default function make({ THREE }) {\n  return stage;\n}')), 'short', 'no layer'); assert.equal(all(js(one.replace('const group', 'function a() { /* ... */ } const group'))), 'short');
  assert.equal(all(`${js(one)}As a diff:\n${js(`-old\n+${one}`, 'diff')}`), 'whole,short'); assert.equal(answer(`${js(one)}${js(body('// ...'))}`, 'three'), CODE);
  for (const fine of ['// the rest of the time it sleeps', '// Its size... and place', 'const a = [...b]; // ... all of b', '// the same seed gives the same picture', '// here is the box', '// unwraps the texture', '// the light stays the same', '// the previous frame is here']) assert.ok(!answers(js(body(fine)), 'three')[0]!.short, fine);
  // What we give ourselves comes back from the assistant: it must not look shortened.
  for (const x of STARTS) assert.equal(all(js(x.code)), 'whole', x.name); for (const x of Object.values(SHADER_STARTERS)) assert.equal(all(js(x, 'glsl'), 'shader'), 'whole');
  const g = 'uniform float A; // 1\nvoid main() { fragColour = vec4(A); }'; assert.equal(all(`${js(g, 'glsl')}${js('uniform float B; // 1\n// ... rest as before', 'glsl')}`, 'shader'), 'whole', 'without main it is a piece'); assert.equal(all(`${js(g, 'glsl')}${js('void main() {\n  // ... as before\n}', 'glsl')}`, 'shader'), 'whole,short');
});
test('pins in two parts are put together', () => {
  const js = `\`\`\`js\n${CODE}\`\`\`\n`, json = (o: string) => `\`\`\`json\n${o}\n\`\`\`\n`, IN = '{ "inputs": [{ "name": "A" }] }', OUT = '{ "outputs": [{ "name": "B" }] }', read = (code: string) => { const j = set(code); return [j.inputs, j.outputs].map(l => l.map((x: { name: string }) => x.name).join()); };
  assert.deepEqual(read(`/* pins ${IN} */\n/* pins ${OUT} */\n${CODE}`), ['A', 'B']);
  for (const t of [`Inputs:\n${json(IN)}Outputs:\n${json(OUT)}${js}`, `${json(IN)}${js}${json(OUT)}`]) { const list = answers(t, 'three'); assert.equal(list.length, 1); assert.deepEqual(read(list[0]!.code), ['A', 'B']); }
  const both = answers(`${json(IN)}${json(OUT)}${js}Now:\n${json('{ "inputs": [{ "name": "C" }] }')}${js.replace("'H'", "'I'")}`, 'three'); assert.deepEqual(both.map(x => read(x.code)), [['A', 'B'], ['C', '']], 'each code has its own');
});
test('another Space takes its own output away', () => {
  const any = () => true; assert.deepEqual(goneWith('3D', 'Table', any), [{ side: 'output', name: 'Picture', of: 'Table' }]); assert.deepEqual(goneWith('3D', '2D', any), []); assert.deepEqual(goneWith('Table', '2D', (_, n) => n === 'Entity').map(g => g.name), ['Entity']); assert.deepEqual(goneWith('3D', 'Table', () => false), []);
  assert.equal(goneText(goneWith('3D', 'Table', any)), 'Picture is wired and would go. This code is for the Space Table, which has no Picture: only Keep saves that wire.');
  const pin = (name: string) => ({ name, kind: 'number' as const }), set = (...l: string[]) => ({ inputs: l.map(pin), outputs: [], events: [] }), typed = (n: string) => (n === 'Size' ? 3 : undefined);
  assert.equal(goneText(goneOf(set('Size', 'Tint'), set('Tint'), undefined, typed)), 'Size 3 is lost.'); assert.equal(goneText(goneOf(set('Size'), set('Scale'), () => false, typed)), 'Size 3 is lost. Is it Scale now?'); assert.equal(goneText(goneOf(set('Size', 'Tint'), set(), (_, n) => n === 'Tint', typed)), 'Tint is wired and would go. Size 3 is lost.'); assert.equal(goneOf(set('Size'), set(), any, typed)[0]!.value, undefined, 'under a wire nothing typed counts');
});
test('an answer that waits is kept with the draft, and rubbish in the store does no harm', () => {
  const m = new Map<string, string>(), store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }, d = { text: 'a', base: 'b', at: 1, aside: ['c', 'd'], waits: { list: [{ code: 'x', said: 'Now' }, { code: 'y', said: '', short: true as const }], at: 1, on: 'b' } };
  drafts(store).put('n', d); assert.deepEqual(drafts(store).get('n'), d);
  for (const waits of [null, 7, { list: 'x' }, { list: [null, { code: 5 }] }, { list: [{ code: 'x' }], at: 99, on: 7 }]) { m.set([...m.keys()][0]!, JSON.stringify({ n: { text: 'a', base: 'b', at: 1, waits } })); const w = drafts(store).get('n')!.waits; assert.ok(w === undefined || w.at === 0 && typeof w.on === 'string'); }
});
