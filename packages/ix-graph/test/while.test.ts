// A switch that is on while a state is active: of the first page, of a block, and of the own run only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, StateRef } from '@artlux/ix-contracts';
import { at, n, part, play, project, run, visit } from './help.ts';

const machine = { first: 'a', states: { a: { name: 'A', at: [0, 0] as [number, number] }, b: { name: 'B', at: [0, 0] as [number, number] } }, arrows: [] }, shows = (states: StateRef[]): GraphNode => n('not', { in: { Input: { states } } });
const seen = (t: number, a: string, x: string, y: string) => visit([run(1, 'block:one', 'p'), run(2, 'block:one', 'q')], { now: t, machines: { '0/m': at(a), '1/own': at(x), '2/own': at(y) } });

test('on in one of its states, off in the others, and each run asks its own', () => {
  const p = project({ m: n('automata', { machine }), root: shows([{ node: 'm', state: 'b' }]), any: shows([{ graph: 'block:one', node: 'own', state: 'b' }]), both: shows([{ node: 'm', state: 'a' }, { node: 'm', state: 'b' }]), p: n('block:one'), q: n('block:one') }, '',
    { blocks: { one: part('one', [], [], { own: n('automata', { machine }), mine: shows([{ node: 'own', state: 'b' }]), far: shows([{ graph: 'root', node: 'm', state: 'b' }]) }) } });
  const states = [['a', 'a', 'a'], ['b', 'a', 'b'], ['b', 'b', 'a'], ['a', 'a', 'a']] as [string, string, string][], r = play(p, t => seen(t, ...states[t / 20]!), [0, 20, 40, 60]), off = (key: string) => r.of(key, 'Output');
  assert.deepEqual(off('0/root'), [true, false, false, true]); assert.deepEqual(off('0/any'), [true, false, false, true]); assert.deepEqual(off('0/both'), [false, false, false, false]);
  assert.deepEqual([off('1/mine'), off('2/mine')], [[true, true, false, true], [true, false, true, true]], 'two of the same block do not see each other'); assert.deepEqual(off('1/far'), [true, false, false, true]); assert.deepEqual(r.problems, []);
});
test('a state that is not there is never on', () => { const r = play(project({ x: shows([{ node: 'gone', state: 'b' }, { graph: 'block:gone', node: 'm', state: 'a' }]) }), visit(), [0, 20]); assert.deepEqual(r.of('0/x', 'Output'), [true, true]); });
