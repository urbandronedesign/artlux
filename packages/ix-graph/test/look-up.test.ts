// LookUp: two lists side by side, asked by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Value } from '@artlux/ix-contracts';
import { LOOK_UP_CODE } from '../src/look-up.ts';
import { n, play, project, visit } from './help.ts';

const update = LOOK_UP_CODE['artlux/look-up@1']!.update as unknown as (ctx: { set: Record<string, Value> }, i: Record<string, Value>) => { out: Record<string, any>; problem?: string };
const at = (x: number): Value => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] });
const ask = (Keys: Value, Values: Value[], look: Value, Kind = 'Number') => { const r = update({ set: { Kind } }, { Keys, Values, 'Look For': look }); return { ...r.out, says: r.problem } as Record<string, any>; };

test('one name gives one thing, a list gives a list, in the order that was asked', () => {
  assert.deepEqual(ask(['Crane', 'Tug'], [5, 7], ' tug '), { Value: 7, Index: 1, Found: 1, says: undefined });
  assert.deepEqual(ask('Crane\nTug', [5, 7], ['Tug', 'Crane', 'Tug']), { Value: [7, 5, 7], Index: [1, 0, 1], Found: [1, 1, 1], says: undefined });
  assert.deepEqual(ask(['A', 'a'], [1, 2], 'A').Index, 0, 'the first one counts');
  assert.deepEqual(ask(['A'], [1], ['A']).Value, [1], 'a list of one stays a list');
});
test('an unknown name keeps its place, and it is said; its thing is 0, no text, or of size 0', () => {
  const r = ask(['Crane', 'Tug'], [5, 7], ['Tug', 'Whale', 'Crane']); assert.deepEqual([r.Value, r.Index, r.Found, r.says], [[7, 0, 5], [1, -1, 0], [1, 0, 1], 'not in Keys: "Whale"']);
  assert.equal(ask(['A'], ['x'], 'B', 'Text').Value, ''); assert.deepEqual((ask(['A'], [at(3)], 'B', 'Transform').Value as any).m.slice(0, 15), new Array(15).fill(0));
  assert.deepEqual(ask(['A'], [1], ''), { Value: 0, Index: -1, Found: 0, says: undefined }); assert.deepEqual(ask(['A'], [1], []), { Value: [], Index: [], Found: [], says: undefined });
  assert.deepEqual(ask(['A'], [1], ['A', '']).says, undefined, 'nobody was asked for');
});
test('lists of different length and another kind are said; without Values it only counts', () => {
  const r = ask(['A', 'B', 'C'], [1], ['A', 'C']); assert.deepEqual([r.Value, r.Index, r.Found, r.says], [[1, 0], [0, 2], [1, 0], 'Keys has 3 names, Values has 1 things: nothing for C']);
  assert.match(ask(['A'], [1, 2], 'A').says!, /Keys has 1 names, Values has 2 things$/); assert.match(ask(['A'], [at(1)], 'A').says!, /choose what it is in Kind/);
  assert.deepEqual(ask(['A', 'B'], [], 'B'), { Value: 0, Index: 1, Found: 1, says: undefined });
  assert.deepEqual(ask(['A', 'B'], [], ['B', 'Z']), { Value: [0, 0], Index: [1, -1], Found: [1, 0], says: undefined }, 'is it there? No is an answer, and no mistake');
});
test('places that move are not searched for again: Index and Found stay the same lists', () => {
  const Keys = Object.freeze(['A', 'B', 'C']) as unknown as Value, look = Object.freeze(['C', 'A']) as unknown as Value, a = ask(Keys, [at(1), at(2), at(3)], look, 'Transform'), b = ask(Keys, [at(4), at(5), at(6)], look, 'Transform');
  assert.ok(a.Index === b.Index && a.Found === b.Found); assert.deepEqual((b.Value as any[]).map(v => v.m[12]), [6, 4]);
  assert.deepEqual((ask(['B', 'C', 'A'], [at(4), at(5), at(6)], look, 'Transform').Value as any[]).map(v => v.m[12]), [5, 6], 'other names: searched');
});
test('a flock goes through as it is, beside a place', () => {
  const p = play(project({ fish: n('flock'), rock: n('transform-3d', { at: [0, 200], in: { 'Translate X': { value: 40 } } }), find: n('look-up', { in: { Keys: { value: 'Fish\nRock' }, 'Look For': { value: 'Rock\nFish\nCrab' } } }), dust: n('particle-system') }, 'fish.Points > find.Values; rock.Transform > find.Values; find.Value > dust.From'), visit(), [0]);
  const v = p.last.values['0/find']!.Value as any[]; assert.deepEqual([v[0].m[12], v[1].of, v[1].node, v[2].m[0]], [40, 'points', 'fish', 0]);
  assert.equal(p.problems.length, 1); assert.match(p.problems[0]!.text, /not in Keys: "Crab"/);
});
test('in a piece: Partners of Relations become places; several wires make Values', () => {
  const p = play(project({
    who: n('relations', { in: { Table: { value: 'Pilot | guides | Ferry\nPilot | guides | Tanker\nCrane | loads | Tanker' }, Who: { value: 'Pilot' } } }), row: n('transform-3d', { in: { 'Translate X': { value: [10, 20, 30] as unknown as Value } } }), last: n('transform-3d', { at: [0, 200], in: { 'Translate X': { value: 40 } } }),
    find: n('look-up'), names: n('io-box', { set: { Kind: 'List', List: 'Pilot, Ferry, Crane, Tanker' } }),
  }, 'names.Output > find.Keys; row.Transform > find.Values; last.Transform > find.Values; who.Partners > find.Look For'), visit(), [0]);
  const v = p.last.values['0/find']! as Record<string, any>; assert.deepEqual([v.Value.map((t: any) => t.m[12]), v.Index, v.Found, p.problems.map(x => x.text)], [[20, 40], [1, 3], [1, 1], []]);
});
