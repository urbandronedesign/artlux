// The skills for language models (packages/ix-code/skill) are promises about how code runs. Here their words are held against the contracts, so that they cannot become false in silence. The examples run in the real page: packages/ix-code/test/skill.cjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { layerPins, LIBRARY, SHADER_GIVEN, shaderPins, SPACES, THREE_CODE } from '../../packages/ix-contracts/src/index.ts';
import { pinsIn, isBad } from '../../packages/ix-code/src/note.ts';
import { read, missing } from '../../packages/ix-code/src/read.ts';
import { check, build } from '../../packages/ix-draw/src/shaders/code.ts';
import { LIBRARY as WORDS } from '../../packages/ix-draw/src/shaders/lib.ts';

const skill = (n: string) => readFileSync(new URL(`../../packages/ix-code/skill/${n}/SKILL.md`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'), three = skill('threejs-node'), shader = skill('shader-node');
const blocks = (s: string) => [...s.matchAll(/^```\w*\n([^]*?)^```$/gm)].map(m => m[1]!), rows = (s: string, head: string) => { const i = s.indexOf(head); assert.ok(i >= 0, head); return s.slice(i).split('\n\n')[0]!.split('\n').slice(2).map(l => l.split('|').slice(1, -1).map(c => c.trim())); }, ticks = (s: string) => [...s.matchAll(/`([^`]+)`/g)].map(m => m[1]!);

test('both have a name and a description, as skills need', () => { for (const [n, s] of [['threejs-node', three], ['shader-node', shader]] as const) { const m = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(s); assert.equal(m?.[1], n); assert.ok(m![2]!.length < 1024); assert.doesNotMatch(m![2]!, /: |[<>]/); } });
test('the kinds of pins are those of the contract, each with a value that fits', () => {
  const said = rows(three, '| `kind` |').map(r => ({ kind: ticks(r[0]!)[0]!, value: ticks(r[1]!)[0] })), wrong = layerPins('{"inputs":[{"name":"A","kind":"no"}]}').wrong!, can = /can be (.*)$/.exec(wrong)![1]!.split(', ');
  assert.deepEqual(said.map(x => x.kind).sort(), [...can].sort());
  for (const { kind, value } of said) assert.equal(layerPins(`{"inputs":[{"name":"A","kind":"${kind}"${value && value !== 'none' && kind !== 'picture' ? `,"value":${value}` : ''}${kind === 'choice' ? ',"choices":["Soft","Hard"]' : ''}}]}`).wrong, null, kind);
  assert.match(layerPins('{"outputs":[{"name":"A","kind":"picture"}]}').wrong!, /can be/); assert.equal(layerPins('{"inputs":[],"outputs":[],"events":[]}').wrong, null);
  assert.ok(layerPins('{"inputs":[{"name":"A","kind":"number"}],"outputs":[{"name":"A","kind":"number"}]}').wrong);
});
test('the names that are not allowed are all there', () => {
  const said = new Set(ticks(/Not allowed as names: ([^\n]*)/.exec(three)![1]!)), taken = (n: string) => (['inputs', 'outputs'] as const).some(l => layerPins(JSON.stringify({ [l]: [{ name: n, kind: 'number' }] })).wrong !== null);
  for (const n of said) assert.ok(taken(n), `${n} is allowed`);
  for (const l of Object.values(LIBRARY)) for (const p of [...l.in, ...l.out]) if (taken(p.name)) assert.ok(said.has(p.name), `${p.name} is not allowed, and the skill does not say so`);
  assert.ok(LIBRARY[THREE_CODE]);
});
test('the spaces, the version of three.js, and the node that a speed is wired from', () => {
  assert.deepEqual(rows(three, '| Space | Units').map(r => r[0]!.replaceAll('*', '')).sort(), [...SPACES].sort());
  assert.equal(/release (\d+)/.exec(three)![1], (createRequire(import.meta.url)('three') as { REVISION: string }).REVISION); assert.ok(Object.values(LIBRARY).some(l => l.name === 'LFO')); assert.ok(shader.includes('*LFO*'));
});
test('the whole examples: their pins are right, and each name has its pin', () => {
  const whole = blocks(three).filter(b => /export default/.test(b)); assert.equal(whole.length, 2);
  for (const c of whole) { const b = pinsIn(c); assert.ok(b && !isBad(b)); JSON.parse(/\/\* pins\n([^]*?)\*\//.exec(c)![1]!); const p = JSON.parse(b.pins), r = read(b.code); assert.equal(r.fault, null); assert.deepEqual(missing(b.code, r, { input: p.inputs.map((x: { name: string }) => x.name), output: p.outputs.map((x: { name: string }) => x.name), event: p.events }), []); }
});
test('the shaders of the skill pass the check, and every line of the table makes the pin it says', () => {
  const all = blocks(shader); assert.equal(all.length, 3);
  for (const c of all) assert.equal(check(c, /fragColour/.test(c) ? 'shader' : 'material'), null);
  assert.deepEqual(rows(shader, '| Line | Input').map(r => { const p = shaderPins(ticks(r[0]!)[0]!); assert.equal(p.length, 1, r[0]); return p[0]!.kind; }), ['number', 'number', 'switch', 'colour', 'point', 'picture']);
  assert.ok(check('uniform vec4 A;\nvoid main() { fragColour = A; }')); assert.equal(check('void mainImage(out vec4 fragColor, in vec2 fragCoord) { fragColor = vec4(fragCoord / iResolution.xy, sin(iTime), 1.0); }'), null);
  for (const w of ['uv', 'time', 'resolution', 'fragColour']) assert.ok(SHADER_GIVEN.has(w)); assert.ok(build('void main() { fragColour = vec4(PI, TAU, 0.0, 1.0); }').body.includes('#define TAU'));
});
test('the ready words are all there, as they are written in the library', () => { for (const w of WORDS) assert.ok(shader.includes(`\`${w.sign}\``), w.sign); const known = new Set(WORDS.map(w => w.sign)), table = shader.slice(shader.indexOf('| Place |'), shader.indexOf('`PI` and')); for (const t of ticks(table)) if (t.includes('(')) assert.ok(known.has(t), `${t} is not in the library`); });
