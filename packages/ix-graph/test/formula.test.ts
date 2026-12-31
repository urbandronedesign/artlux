// The node Formula: how it is read, what it gives, what it says about a mistake, and that nothing gets out of it. The page of the skill is computed here too, so it cannot be wrong.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMULA_WORDS, LIBRARY, MAX_FORMULA, readFormula, SHELVES } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';
import { chan, n, near, play, project, random, visit } from './help.ts';

type In = Record<string, Value>;
/** What the node gives. A list comes in over a channel, as a wire brings it. */
const run = (Formula: string, i: In = {}) => {
  const lists = Object.entries(i).filter(([, v]) => Array.isArray(v)), on = Object.fromEntries(Object.entries(i).map(([k, value]) => [k, Array.isArray(value) ? { channel: k } : { value }]));
  const p = project({ a: n('formula', { set: { Formula }, in: on }) }, '', { channels: Object.fromEntries(lists.map(([k, v]) => [k, chan({ kind: 'list', start: v })])) }), r = play(p, visit(), [16]);
  return { gives: r.last.values['0/a']!.Result!, says: r.problems.map(x => x.text.replace(/^a: /, '')) };
};
const f = (t: string, i: In = {}): Value => { const r = run(t, i); assert.deepEqual(r.says, [], t); assert.equal(readFormula(t).wrong, undefined, t); return r.gives; };
const node = (use: string, i: In, pin = 'Result', set: In = {}) => play(project({ a: n(use, { in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])), set }) }), visit(), [16]).last.values['0/a']![pin] as number;

test('the order of the signs', () => {
  const l: [string, number][] = [['2 + 3 * 4', 14], ['(2 + 3) * 4', 20], ['-2^2', -4], ['(-2)^2', 4], ['2^3^2', 512], ['2^-1', 0.5], ['10 - 4 - 3', 3], ['24 / 4 / 2', 3], ['7 % 4 * 2', 6], ['-7 % 4', 1], ['- -3', 3], ['+3', 3], ['1 + 1 = 2', 1], ['1 == 1', 1], ['3 <> 3', 0], ['2 < 3', 1], ['3 <= 3', 1], ['3 > 3', 0], ['3 >= 4', 0],
    ['not 1 = 2', 1], ['not 0 and 0', 0], ['1 or 0 and 0', 1], ['(1 or 0) and 0', 0], ['2 and 3', 1], ['1 > 0 and 1 < 5', 1], ['.5 + 0.25', 0.75], ['0.1 + 0.2 = 0.3', 1], ['0.1 + 0.2 > 0.3', 0]];
  for (const [t, v] of l) near(f(t), v);
  near(f('PI'), Math.PI); assert.equal(f('a * B + MAX(1, 2)', { A: 3, B: 4 }), 14, 'large and small letters are the same'); assert.equal(f('A+B-C*D', { A: 1, B: 2, C: 3, D: 4 }), -9);
});
test('each function, and none is forgotten here', () => {
  const l: [string, number][] = [['abs(-3)', 3], ['floor(2.9)', 2], ['floor(-0.5)', -1], ['ceil(2.1)', 3], ['round(2.5)', 3], ['sqrt(9)', 3], ['sin(0.25)', 1], ['cos(0.5)', -1], ['min(3, 1, 2)', 1], ['max(1, 2, 3, 4, 5, 6, 7, 8)', 8], ['mix(10, 20, 0.25)', 12.5], ['clamp(7, 0, 5)', 5], ['clamp(-7, 0, 5)', 0], ['clamp(7, 5, 0)', 5], ['smooth(5, 0, 10)', 0.5], ['smooth(-1, 0, 10)', 0], ['smooth(11, 0, 10)', 1], ['smooth(1, 1, 1)', 1], ['if(2 > 1, 10, 20)', 10], ['if(0, 10, 20)', 20]];
  for (const [t, v] of l) near(f(t), v, 1e-12);
  assert.deepEqual(Object.keys(FORMULA_WORDS).filter(w => !l.some(([t]) => t.startsWith(`${w}(`))), []);
  assert.equal(f('floor(A / B)', { A: 0.3, B: 0.1 }), 3, 'the dust of a division');
  assert.equal(f('if(B = 0, 0, A / B)', { A: 3 }), 0, 'only the way that is taken is worked out'); assert.equal(f('B <> 0 and A / B > 1', { A: 3 }), 0);
});
/** The table of the plan (node-libraries.md, 1.1). */
const WRONG: [string, string][] = [
  ['', 'Write a formula, such as A * 2 + B.'], ['   ', 'Write a formula, such as A * 2 + B.'], ['A x B', 'I do not know "x". The inputs are A, B, C and D. For times write *.'], ['2A', 'Something is missing between 2 and A. For times write 2 * A.'], ['2(A + B)', 'Something is missing between 2 and (. For times write *.'],
  ['A * 0,5', 'Write 0.5 with a point. A comma stands only inside a function.'], ['(A + B * 2', 'A bracket is not closed.'], ['A + B)', 'One bracket ) is too many.'], ['clamp(A)', 'clamp needs 3 values: clamp(x, low, high).'], ['min(A)', 'min needs 2 to 8 values: min(x, y, …).'], ['abs(A, B)', 'abs needs 1 value: abs(x).'],
  ['A > 5 ? 1 : 0', 'Write if(A > 5, 1, 0).'], ['A && B', 'Write and.'], ['A || B', 'Write or.'], ['A ** 2', 'Write ^.'], ['A != B', 'Write <>.'], ['A × B', 'For times write *.'], ['Result = A + B', 'Write only what comes after the =.'],
  ['sin(time)', 'I do not know "time". Wire a Stopwatch or an LFO into A.'], ['Math.max(A, B)', 'Write max without "Math."'], ['Speed * 2', 'I do not know "Speed". The inputs are A, B, C and D.'], ['AB', 'I do not know "AB". For times write A * B.'], ['1 < A < 5', 'Two comparisons in a row: write A > 1 and A < 5.'], ['A *', 'Something is missing at the end.'], ['A + * B', 'Something is missing between + and *.'],
];
test('a mistake: one sentence that helps, and a 0 for each copy', () => {
  for (const [t, say] of WRONG) {
    const r = run(t, { A: 5, B: 2 }); assert.equal(readFormula(t).wrong, say, t); assert.equal(r.gives, 0, t); assert.deepEqual(r.says, [], 'the check of ix-project says it');
    assert.ok(say.length <= 100, say);
  }
  assert.deepEqual(run('A x B', { A: [1, 2, 3] }).gives, [0, 0, 0]);
  assert.match(readFormula(`A${' + A'.repeat(60)}`).wrong!, new RegExp(`${MAX_FORMULA} at most`)); assert.match(readFormula(`${'('.repeat(40)}A${')'.repeat(40)}`).wrong!, /32 at most/); assert.ok(readFormula(`${'('.repeat(30)}A${')'.repeat(30)}`).tree);
});
test('a right formula with a number that has no answer: 0 in that place only, and it is said', () => {
  assert.deepEqual(run('A / B', { A: 6, B: 0 }), { gives: 0, says: ['B is 0 here: a number divided by 0 gives 0'] }); assert.deepEqual(run('A / B', { A: 6, B: [1, 0, 3] }).gives, [6, 0, 2]);
  assert.match(run('A / (B - 2)', { A: 1, B: 2 }).says[0]!, /It divides by 0/); assert.deepEqual([run('sqrt(A)', { A: -1 }).gives, run('sqrt(A)', { A: -1 }).says.length], [0, 1]);
  assert.deepEqual([run('A * B', { A: 1e300, B: 1e300 }).gives, run('A * B', { A: 1e300, B: 1e300 }).says], [0, ['the number is too large: it gives 0']]); assert.equal(run('A ^ 0.5', { A: -4 }).gives, 0);
});
test('lists: unlike long, empty, and ten thousand', () => {
  assert.deepEqual(f('A * 2 + B', { A: [1, 2, 3], B: 10 }), [12, 14, 16]);
  const pair = play(project({ a: n('formula', { set: { Formula: 'A + B' }, in: { A: { channel: 'x' }, B: { channel: 'y' } } }), b: n('add', { in: { A: { channel: 'x' }, B: { channel: 'y' } } }) }, '', { channels: { x: chan({ kind: 'list', start: [1, 2, 3] }), y: chan({ kind: 'list', start: [10, 20] }) } }), visit(), [16]).last.values;
  assert.deepEqual(pair['0/a']!.Result, pair['0/b']!.Result, 'as the node +'); assert.deepEqual(f('A', { A: [] }), []);
  const l = f('A * A', { A: Array.from({ length: 10_000 }, (_, i) => i) }) as number[]; assert.equal(l.length, 10_000); assert.equal(l[9999], 9999 * 9999);
});
test('nothing gets out: a word is a word of ours, or it is unknown', () => {
  for (const t of ['constructor', '__proto__', 'toString', 'hasOwnProperty(1)', 'A.constructor', 'this', 'window', 'globalThis', 'process.exit()', '"A"', "'A'", '`A`', 'A["b"]', 'A => B', 'A; B', '\\u0041', '\u0000', '😀', 'valueOf()', 'eval(A)']) { const r = readFormula(t); assert.ok(r.wrong && !r.tree, t); assert.equal(run(t).gives, 0, t); }
  const rnd = random(7), bits = ['A', 'B', 'c', '1', '0.5', '1e9', '(', ')', ',', '+', '-', '*', '/', '%', '^', '<', '>', '=', '<>', 'and', 'or', 'not', 'if(', 'min(', 'sqrt(', 'pi', ' ', '?', ':', '"', '__proto__', '.', '9999999999', 'x', '\n', '{'];
  let right = 0; for (let k = 0; k < 10_000; k++) { const t = Array.from({ length: 1 + Math.floor(rnd() * 9) }, () => bits[Math.floor(rnd() * bits.length)]).join(rnd() < 0.5 ? '' : ' '), r = readFormula(t); assert.ok(r.tree ? !r.wrong : r.wrong, t); if (r.tree) { right++; const v = run(t, { A: rnd() * 9 - 4, B: 0, C: -2 }).gives; assert.ok(typeof v === 'number' && Number.isFinite(v), t); } }
  assert.ok(right > 100, String(right));
});
test('the same as the single nodes, on a thousand numbers', () => {
  const rnd = random(3), r = () => { const v = (rnd() - 0.5) * 20; return rnd() < 0.3 ? Math.round(v) : v; };
  const l: [string, (a: number, b: number) => number][] = [['A * B', (A, B) => node('multiply', { A, B })], ['A + B', (A, B) => node('add', { A, B })], ['A - B', (A, B) => node('subtract', { A, B })], ['A % B', (A, B) => node('modulo', { A, B }, Object.keys(play(project({ a: n('modulo') }), visit(), [16]).last.values['0/a']!)[0])],
    ['sin(A)', A => node('sine', { Input: A }, 'Output')], ['cos(A)', A => node('cosine', { Input: A }, 'Output')], ['abs(A)', A => node('absolute', { Input: A }, 'Output')], ['mix(A, B, 0.3)', (A, B) => node('lerp', { A, B, Amount: 0.3 })], ['round(A)', A => node('round', { Input: A }, 'Output')], ['floor(A)', A => node('round', { Input: A }, 'Output', { Mode: 'Down' })], ['ceil(A)', A => node('round', { Input: A }, 'Output', { Mode: 'Up' })],
    ['clamp(A, 0, 1)', A => node('map-range', { Input: A }, 'Output')]];
  for (const [t, single] of l) for (let k = 0; k < 1000 / l.length; k++) { const a = r(), b = r() || 1; near(f(t, { A: a, B: b }), single(a, b)); }
});
test('all maths nodes are still there, before Formula', () => {
  const l = SHELVES.flatMap(s => s.groups).find(g => g.name === 'Calculate')!.uses.map(u => u.replace(/^artlux\/|@1$/g, ''));
  assert.deepEqual(['map-range', 'lerp', 'round', 'random', 'multiply', 'add', 'subtract', 'divide', 'modulo', 'power', 'absolute', 'sine', 'cosine'].filter(u => !l.includes(u)), []); assert.equal(l.at(-1), 'formula');
});
const read = (u: string) => readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** `| words | formula | 2, 4, 6 -> 4 |`. The values are A, B, C, D; with `;` a list is one of them. */
function examples(text: string): number {
  let n = 0;
  for (const [, t, given, wanted] of text.matchAll(/^\|[^|]*\| `?([^|`]+?)`? \| ([-\d., ;]+?) -> ([-\d., ]+?) \|$/gm)) {
    const nums = (s: string) => s.split(',').map(Number), l = given!.includes(';') ? given!.split(';').map(nums).flatMap((v, i) => (i ? v : [v as number[] | number])) : nums(given!), out = nums(wanted!);
    const got = f(t!, Object.fromEntries(l.map((v, i) => ['ABCD'[i]!, v]))); (Array.isArray(got) ? got : [got]).forEach((v, i) => near(v, out[i]!)); assert.equal(Array.isArray(got) ? got.length : 1, out.length); n++;
  }
  return n;
}
test('the formulas in the texts of the nodes are right', () => {
  const said = (use: string) => LIBRARY[use]!.about, a = /such as (.+?)\. For one/.exec(said('artlux/formula@1'))![1]!, b = /Formula: (.+)\.$/.exec(said('artlux/sum@1'))![1]!;
  near(f(a, { A: 5, B: 2 }) as Value, 10); near(f(a, { A: 1, B: 2, C: 7.9 }) as Value, 7); near(f(b, { A: 2, B: 4, C: 6 }) as Value, 4);
});
test('the page of the skill and the page for people: each example is right, and the skill is short', () => {
  const skill = read('../../ix-code/skill/node-scenes/formula.md'); assert.ok(skill.length < 2000, String(skill.length)); assert.ok(examples(skill) >= 6); assert.ok(examples(read('../../../docs/INTERACTIVE-START.md')) >= 4);
});
