import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, SHADER_STARTERS, shaderPins } from '@artlux/ix-contracts';
import { build, check, explain, namesIn, near } from '../src/shaders/code.ts';
import { hidden, shown } from '../src/shaders/names.ts';
import { SHADER_EXAMPLES } from '../src/shaders/examples.ts';
import { bell, plan } from '../src/shaders/filters.ts';
import { shaders } from '../src/shaders/index.ts';
import { split, turning } from '../src/shaders/pass.ts';

const main = (body: string, top = '') => `${top}\nvoid main() {\n${body}\n}`;
test('each node of the shelf Shader has its maker, and ShaderMaterial', () => assert.deepEqual(shaders.makers.map(m => m.use).sort(), [...Object.entries(DRAW).filter(([, d]) => d.category === 'Shader' || d.category === 'Video').map(([u]) => u), 'artlux/shader-material@1'].sort()));
test('starters and examples: no fault, their uniforms are the pins, each number starts inside its limits', () => {
  for (const [kind, code] of [['shader', SHADER_STARTERS.shader], ['material', SHADER_STARTERS.material], ...SHADER_EXAMPLES.map(e => [e.for, e.code])] as ['shader' | 'material', string][]) {
    const b = build(code, kind), pins = shaderPins(code);
    assert.equal(b.fault, null); assert.ok(pins.length >= 2); assert.deepEqual(b.uniforms.map(u => u.pin), pins.map(p => p.name));
    for (const p of pins) if (p.kind === 'number') { assert.ok(p.min !== undefined && p.max! > p.min!, p.name); assert.ok((p.value as number) > 0, p.name); }
  }
  assert.equal(SHADER_EXAMPLES.filter(e => e.for === 'shader').length, 6);
});
test('the author begins at line 1, whatever stands before it', () => {
  const b = build(main('  fragColour = vec4(noise(uv), clouds(uv), PI, 1.0);', '// é is allowed here\nuniform float time;'));
  assert.match(b.body, /#line 1 1\n[^\n]*\n[^\n]*\nvoid main/); assert.ok(b.body.indexOf('float noise(vec2') < b.body.indexOf('#line 1 1')); assert.ok(!b.body.includes('float ring(')); assert.equal(b.uniforms.length, 0);
});
test('a function of one\'s own wins over ours', () => assert.ok(!build(main('fragColour = vec4(noise(uv));', 'float noise(vec2 p) { return p.x; }')).body.includes('ixNoise2')));
test('the forms: main, pixel with three or four numbers, Shadertoy, gl_FragColor, an out of one\'s own', () => {
  assert.match(build('vec3 pixel(vec2 uv) { return vec3(uv, 0.0); }').end, /vec4\(pixel\(uv\), 1\.0\)/); assert.match(build('vec4 pixel(vec2 p) { return vec4(p, 0.0, 1.0); }').end, /c = pixel\(uv\)/);
  assert.match(build('void mainImage(out vec4 c, in vec2 p) { c = vec4(p / iResolution.xy, 0.0, 0.0); }').end, /c\.a = 1\.0/); assert.match(build(main('gl_FragColor = vec4(1.0);')).body, /fragColour = vec4\(1\.0\)/);
  const own = build('#version 300 es\nprecision highp float;\nin vec2 vUv;\nout vec4 colourOut;\nvoid main() { colourOut = vec4(vUv, 0.0, 1.0); }').body;
  assert.match(own, /#define colourOut fragColour/); assert.match(own, /#define vUv uv/); assert.ok(!own.includes('#version') && !own.includes('precision'));
  assert.equal(build('').fault, null); assert.equal(build('  // later\n').body, '');
});
test('what is certainly wrong is said before the graphics card sees it', () => {
  const says = (code: string, line: number, re: RegExp, kind: 'shader' | 'material' = 'shader') => { const f = check(code, kind); assert.ok(f, code); assert.match(f.text, re); assert.equal(f.line, line, code); };
  says(main('while (true) { }'), 3, /never ends/); says(main('for (;;) { x += 1.0; }'), 3, /no limit/); says(main('for (int i = 0; i < 10; ) { x += 1.0; }'), 3, /i never changes/); says(main('for (int i = 0; i < 10; i--) x += 1.0;'), 3, /goes away/);
  says(main('float x = 1.0;\nwhile (x > 0.0) { y += 1.0; }'), 4, /nothing in it changes x/); says(main('for (int i = 0; i < 1000; i++) for (int j = 0; j < 1000; j++) x += 1.0;'), 3, /1 000 000 rounds/); says(main('for (int i = 0; i < N; i++) x += 1.0;', 'const int N = 9000000;'), 3, /rounds/);
  says('void main() {\n  fragColour = vec4(1.0;\n}', 2, /not closed before the }/); says('void main() {\n if (a) {\n}', 1, /never closed/); says('float a() { return 1.0; }', 1, /no main/); says('export default function make() {}', 1, /JavaScript/); says(main('x = “a”;'), 3, /not allowed/);
  says(`uniform float A, B;${main('')}`, 1, /each is an input/); says(`uniform vec4 A;${main('')}`, 1, /vec4 cannot/); says(`uniform mat3 A;${main('')}`, 1, /mat3 cannot/); says(`uniform float A;\nuniform float A;${main('')}`, 2, /twice/); says(`uniform vec3 colour;${main('')}`, 1, /taken/, 'material');
  for (const fine of ['while (true) { if (x > 1.0) break; x += 1.0; }', 'while (x > 0.0) { x -= 0.1; }', 'while (x > 0.0) { x = map(x); }', 'float d = 1.0; while (d > 0.0) { step1(d); }', 'for (int i = 0; i < 100; i++) { for (int j = 0; j < 100; j++) x += 1.0; }', 'for (float a = 0.0; a < 1.0; a += 0.1) x += a;', 'for (int i = 9; i >= 0; i--) x += 1.0;', '// while (true) { }', 'do { x += 1.0; } while (x < 5.0);']) assert.equal(check(main(fine)), null, fine);
});
test('the driver\'s words in plain ones', () => {
  const at = (log: string, code: string) => explain(log, code);
  assert.deepEqual(at("ERROR: 1:2: 'tiem' : undeclared identifier", 'void main() {\n tiem;\n}'), { line: 2, text: 'tiem is not known. Is it time?' });
  assert.deepEqual(at("ERROR: 1:3: 'b' : syntax error", 'void main() {\n float a = 1.0\n b = 2.0;\n}'), { line: 2, text: 'There is no ; at the end of this line' });
  assert.equal(near('smothstep', ''), 'smoothstep'); assert.equal(near('fragColor', ''), 'fragColour'); assert.equal(near('zzzzzz', ''), null);
  assert.match(at("ERROR: 1:1: 'iChannel0' : undeclared identifier", 'x').text, /uniform sampler2D iChannel0/); assert.match(at('', 'x').text, /does not take/);
});
test('blur: the parts add up to the width that was asked, and a small change stays small', () => {
  let last = 0;
  for (let s = 0.1; s < 330; s *= 1.01) {
    const { halves, rest } = plan(s), q = 4 ** halves, got = halves ? Math.sqrt((q - 1) / 4 + q / 3 + q * rest * rest) : rest;
    assert.ok(Math.abs(got - s) < 1e-6 * s, `${s}: ${got}`); assert.ok(rest <= 3.0001 && (halves === 0 || rest > 0.9)); assert.ok(got > last); last = got;
    const { Off, Much } = bell(rest), all = Much[0]! + 2 * Much.slice(1).reduce((a, b) => a + b, 0); assert.ok(Math.abs(all - 1) < 1e-9); assert.ok(Off.every(Number.isFinite));
  }
});
test('time: exact after a year', () => {
  const year = 31_536_000; assert.ok(Math.abs(split(year + 0.25)[1] - 0.25) < 1e-6); assert.ok(split(-0.25)[1] === 0.75); assert.ok(turning(-1) > 0 && turning(1e9) < Math.PI * 2);
});
test('no example multiplies the time by an input: after a minute a small turn would make everything jump', () => {
  for (const e of SHADER_EXAMPLES) for (const [, name] of e.code.matchAll(/^uniform \w+ (\w+);/gm)) assert.doesNotMatch(e.code, new RegExp(`time \\* ${name}\\b|\\b${name} \\* time\\b`), `${e.name}: ${name}`);
});
test('names inside three.js: every word of the author gets another one, GLSL and the parts of a vector stay, the lines too', () => {
  assert.equal(hidden('#define PI 3.1\nfloat rand(vec2 p) { return fract(p.x * PI) + time; }'), '#define ixaPI 3.1\nfloat ixarand(vec2 ixap) { return fract(ixap.x * ixaPI) + ixm_time; }');
  assert.equal(hidden('struct Ray { vec3 o, dir; float x; };\nfloat f(Ray r) { return r.dir.x + r.x; }'), 'struct ixaRay { vec3 ixao, ixadir; float x; };\nfloat ixaf(ixaRay ixar) { return ixar.ixadir.x + ixar.x; }');
  assert.equal(hidden('float step = 0.1; int a[2]; step(1.0, step) + float(a.length()) + 1e5 + .5;'), 'float ixastep = 0.1; int ixaa[2]; step(1.0, ixastep) + float(ixaa.length()) + 1e5 + .5;');
  assert.equal(hidden('#define lerp mix\nlerp(a, b, Speed)', ['Speed']), '#define ixalerp mix\nixalerp(ixaa, ixab, ixu_Speed)');
  assert.equal(hidden('discard; fwidth(uv)', [], true), 'ixNever = 0; ixFlat(ixm_uv)');
  assert.ok(!/NUM_/.test(hidden('NUM_DIR_LIGHTS + NUM_X', ['NUM_X']))); assert.equal(shown("'ixaNUMix_DIR_LIGHTS' 'ixu_Speed' 'ixm_at'"), "'NUM_DIR_LIGHTS' 'Speed' 'at'");
});

test('a list: its line makes an input that takes many, the count is no input, and both have their names in the program', () => {
  const code = 'uniform vec2 People[32]; // points\nuniform int PeopleCount;\nuniform float My_Ways[4];\nuniform vec3 Tints[2];\nvoid main() { fragColour = vec4(Tints[0] + My_Ways[0], float(PeopleCount) + People[0].x); }';
  assert.deepEqual(shaderPins(code), [{ name: 'People', kind: 'point', value: [], many: true }, { name: 'My Ways', kind: 'number', value: [], many: true }, { name: 'Tints', kind: 'colour', value: [], many: true }]);
  const b = build(code); assert.equal(b.fault, null); assert.deepEqual(b.uniforms.map(u => [u.id, u.size, u.count]), [['People', 32, true], ['My_Ways', 4, undefined], ['Tints', 2, undefined]]); assert.deepEqual(namesIn(b.uniforms), ['People', 'PeopleCount', 'My_Ways', 'Tints']);
  // Without a list of its name a count is an input, as before.
  assert.deepEqual(shaderPins('uniform int PeopleCount;\nuniform vec2 At;').map(p => p.name), ['PeopleCount', 'At']);
  assert.match(hidden(b.body, namesIn(b.uniforms)), /int ixu_PeopleCount;[^]*ixu_People\[0\]/);
});
test('the count of a list that the code reads and nobody made is made by the app, before the author\'s first line', () => {
  const read = 'uniform vec2 People[8];\nvoid main() {\n  fragColour = vec4(float(PeopleCount) + People[0].x);\n}', b = build(read);
  assert.equal(b.fault, null); assert.deepEqual(b.uniforms.map(u => u.count), [true]);
  assert.match(b.body, /uniform int PeopleCount;\n[^]*#line 1 1\nuniform vec2 People\[8\];\nvoid main/); assert.match(hidden(b.body, namesIn(b.uniforms)), /uniform int ixu_PeopleCount;/);
  // The text is the author's: the same pins, and no line of it is added.
  assert.deepEqual(shaderPins(read).map(p => p.name), ['People']); assert.equal(b.body.split('#line 1 1\n')[1]!.split('\n#line 1 2')[0], read);
  // Made by the author in any way, not read at all, or the count of no list: nothing is added.
  for (const made of ['uniform vec2 People[8];\nuniform int PeopleCount;', 'uniform vec2 People[8];\nint PeopleCount = 3;', 'uniform vec2 People[8];\nconst int A = 1, PeopleCount = 2;', 'uniform vec2 People[8];\nint a = max(1, 2), PeopleCount;', 'uniform vec2 People[8];\n#define PeopleCount 3', 'uniform vec2 People[8];\nfloat f(int PeopleCount) { return float(PeopleCount); }', 'uniform vec2 People[8]; // PeopleCount', 'uniform vec2 People;']) {
    const x = build(made === 'uniform vec2 People[8]; // PeopleCount' ? main('  fragColour = vec4(People[0], 0.0, 1.0);', made) : main('  fragColour = vec4(float(PeopleCount));', made));
    assert.equal(x.body.split('uniform int PeopleCount;').length - 1, made.includes('uniform int PeopleCount') ? 1 : 0, made);
  }
  // Inside a call it is read, not made.
  assert.match(build(main('  int n = min(4, PeopleCount); fragColour = vec4(float(n));', 'uniform vec2 People[8];')).body, /uniform int PeopleCount;/);
});
test('a list that cannot be: said with its line in plain words, and the pin stays while the number is wrong', () => {
  const at = (top: string) => { const f = build(main('  fragColour = vec4(1.0);', top)).fault!; return [f.line, f.text] as const; };
  for (const [top, re] of [['uniform vec2[32] People;', /behind the name: uniform vec2 People\[32\]/], ['uniform vec2 People[101];', /from 1 to 100/], ['uniform vec2 People[];', /from 1 to 100/], ['uniform vec2 People[N];', /from 1 to 100/], ['uniform int People[3];', /not of int/], ['uniform vec2 time[3];', /name time is taken/],
    ['uniform vec2 People[3];\nuniform float PeopleCount;', /write[^:]*: uniform int PeopleCount;|uniform int PeopleCount;/], ['uniform vec2 A[100];\nuniform float B[100];\nuniform float C[1];', /201 together: 200 is the most/]] as [string, RegExp][]) assert.match(at(top)[1], re, top);
  assert.equal(at('uniform vec2 People[101];')[0], 1); assert.equal(shaderPins('uniform vec2 People[101];')[0]!.many, true);
});
test('the helpers for a list are written for the sizes that the code has, only when they are used, and one of one\'s own wins', () => {
  const top = 'uniform vec2 A[8];\nuniform vec2 B[3];\nuniform int ACount;', used = build(main('  int i = nearest(A, ACount, place(uv)); fragColour = vec4(field(B, 3, vec2(0.0), 1.0));', top));
  assert.equal(used.fault, null); for (const s of ['int nearest(vec2 who[8]', 'int nearest(vec2 who[3]', 'float field(vec2 who[8]', 'float field(vec2 who[3]', 'vec2 place(vec2 uv)']) assert.ok(used.body.includes(s), s);
  assert.doesNotMatch(build(main('  fragColour = vec4(People[0], 0.0, 1.0);', 'uniform vec2 People[8];')).body, /nearest|field|place|local|falloff|toward/);
  assert.doesNotMatch(build(main('  fragColour = vec4(float(nearest(1.0)));', 'int nearest(float x) { return 0; }\nuniform vec2 A[8];')).body, /who\[8\]/);
  assert.match(explain("ERROR: 1:2: 'nearest' : no matching overloaded function found", 'void main() {\n  int i = nearest(vec2(0.0));\n}').text, /reads a list of points[^]*uniform vec2 People\[32\]/);
  assert.match(explain("ERROR: 1:3: 'PeopleCount' : undeclared identifier", 'uniform vec2 People[8];\nvoid main() {\n  if (PeopleCount > 0) {}\n}').text, /uniform int PeopleCount;/);
});
