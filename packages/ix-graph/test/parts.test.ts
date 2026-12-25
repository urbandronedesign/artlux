// What an input of a block is while nothing arrives: its first value, wherever the block runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Pin, Value } from '@artlux/ix-contracts';
import { at, chan, n, part, pin, play, project, run, visit } from './help.ts';

const time: Pin = { name: 'Time', kind: 'number', value: 20, min: 1, max: 60 }, words: Pin = { name: 'Words', kind: 'text', value: 'Hello' }, off: Pin = { name: 'Off', kind: 'switch', value: false }, none = pin('None');
const inner = part('b', [time, words, off, none], [pin('Time'), pin('Words', 'text'), pin('Off', 'switch'), pin('None')], {}, 'in.Time > out.Time; in.Words > out.Words; in.Off > out.Off; in.None > out.None');
const FIRST = { Time: 20, Words: 'Hello', Off: false, None: null };
const seen = (v: Record<string, Value>) => Object.fromEntries(Object.keys(FIRST).map(k => [k, v[k]]));

test('the first value, in a block, in a block of a block, played by an Automata, and in a puck UI', () => {
  const outer = part('o', [], [pin('Time')], { b: n('block:b') }, 'b.Time > out.Time'), ui = part('m', [time], [pin('Time')], { b: n('block:b') }, 'in.Time > out.Time');
  const p = project({ a: n('block:b'), o: n('block:o'), au: n('automata', { machine: { first: 's', states: { s: { name: 's', at: [0, 0], play: 'c' } }, arrows: [] } }), c: n('block:b'), u: n('puck:m', { puck: 1 }) }, '', { blocks: { b: inner, o: outer }, pucks: { m: ui } });
  const v = visit([run(1, 'block:b', 'a'), run(2, 'block:o', 'o'), run(3, 'block:b', 'b', { parent: 2 }), run(4, 'block:b', 'c', { by: '0/au' }), run(5, 'puck:m', 'u', { puck: 1 }), run(6, 'block:b', 'b', { parent: 5, puck: 1 })], { machines: { '0/au': at('s') }, pucks: { 1: { here: true, run: 5, channels: {} } } });
  const r = play(p, v, [10, 20]), x = r.last.values;
  assert.deepEqual(r.problems, []);
  for (const k of ['0/a', '1/in', '1/out', '3/out', '4/out', '6/out']) assert.deepEqual(seen(x[k]!), FIRST, k);
  assert.deepEqual(seen(x['0/au']!), FIRST); assert.equal(x['0/o']!.Time, 20); assert.equal(x['0/u']!.Time, 20);
});
test('what arrives goes before it, also from beyond its limits; what is nothing leaves it', () => {
  const b = (more: object, w = '') => { const p = project({ a: n('block:b', more), k: n('multiply', { in: { A: { value: 500 }, B: { value: 1 } } }) }, w, { blocks: { b: inner }, channels: { c: chan({ start: 90 }) } }); const r = play(p, visit([run(1, 'block:b', 'a')]), [10]); assert.deepEqual(r.problems, []); return r.last.values['1/out']!.Time; };
  assert.equal(b({ in: { Time: { value: 7 } } }), 7); assert.equal(b({ in: { Time: { channel: 'c' } } }), 90); assert.equal(b({}, 'k.Result > a.Time'), 500);
  assert.equal(b({}), 20); assert.deepEqual(b({ in: { Time: { value: [1, 200] } } }), [1, 200], 'a list is a list');
});
test('changing a first value changes what runs, without a new start', () => {
  const one = (value: number) => play(project({ a: n('block:b') }, '', { blocks: { b: { ...inner, inputs: [{ ...time, value }] } } }), visit([run(1, 'block:b', 'a')]), [10]).last.values['1/in']!.Time;
  assert.equal(one(3), 3); assert.equal(one(0), 0);
});
