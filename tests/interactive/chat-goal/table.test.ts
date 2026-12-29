// The table that says which model is better must not say it too easily (table.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { change, compare, range, skipped, tableOf } from './table.ts';
import type { Result, Run } from './table.ts';

const r = (id: string, right: boolean, more: Partial<Result> = {}): Result => ({ id, title: id, group: 'E', level: 'easy', language: 'en', scores: [right ? 1 : 0.5], right: right ? 0 : null, seconds: 10, points: { a: { right, seen: '', weight: 1 } }, problems: [], turns: [], ...more });
const run = (results: Result[]): Run => ({ at: '', agent: 'x', set: 'easy', rounds: 0, minutes: 5, results });
const many = (id: string, right: number, of: number) => Array.from({ length: of }, (_, i) => r(id, i < right));

test('eight of eight is not "always"', () => { assert.ok(range(8, 8)[0] < 0.7); assert.deepEqual(range(0, 0), [0, 1]); const [d, lo, hi] = change([24, 48], [34, 48]); assert.ok(lo < d && d < hi && lo > 0); });
test('a small change is only chance, a large one is not', () => {
  assert.match(compare(run(many('a', 5, 10)), run(many('a', 6, 10))).text, /chance/); assert.equal(compare(run(many('a', 9, 10)), run(many('a', 1, 10))).worse, true); assert.match(compare(run(many('a', 1, 10)), run(many('a', 9, 10))).text, /Better/);
  assert.equal(compare(run(many('a', 1, 1)), run(many('b', 1, 1))).worse, true, 'nothing in common is no pass');
});
test('a hard task that was tried less often is no gain', () => { const c = compare(run([...many('easy', 3, 3), ...many('hard', 0, 3)]), run([...many('easy', 3, 3), ...many('hard', 0, 1)])); assert.match(c.text, /^3 of 4 > 3 of 4: 0 points/); });
test('what says nothing about the model is left out, and named', () => {
  const l = [r('a', true), r('b', false, { away: true, failed: 'the machine was busy' })]; assert.equal(skipped(l[1]!), true); const t = tableOf(run(l), l); assert.match(t, /all\s+1 of 1/); assert.match(t, /1 left out: the machine was busy/);
  assert.equal(skipped(r('c', false, { failed: 'more than 20 minutes' })), false, 'too slow is the model');
});
test('complaints do not count as the cost of the wish, and tokens that nobody counted are no zero', () => {
  const turn = (model: number) => ({ say: '', words: '', end: 'done', seconds: 1, proposals: 1, cost: { questions: 2, calls: 2, refused: 1, model, tools: 1 } }), l = [r('a', true, { wishes: 1, turns: [turn(7), turn(500)] })], row = tableOf(run(l), l).split('\n').at(-1)!.trim().split(/ {2,}/);
  assert.deepEqual(row.slice(-8), ['2', '50 %', '-', '-', '-', '7', '1', '0']);
});
