// Events and touch in the runs of ForEach: a finger on one of twenty things is heard by that one only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Pin, Project, Value } from '@artlux/ix-contracts';
import { lanesIn, valuesAt } from '@artlux/ix-graph';
import { Stage } from './help.ts';

const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use: use.includes(':') || use === 'in' || use === 'out' ? use : `artlux/${use}@1`, at: [0, 0], ...more });
const pin = (name: string, kind: Pin['kind'], edge?: Pin['edge']): Pin => ({ name, kind, ...(edge && { edge }) });
const w = (a: string, b: string) => { const p = (s: string): [string, string] => { const i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; }; return { from: p(a), to: p(b) }; };
/** Twenty boxes, each with its own counter; outside, what was touched and how often. */
const piece = (count = 20): Project => ({ format: 1, name: 'T', channels: {}, pucks: {}, room: { format: 1, outputs: {} },
  blocks: { each: { format: 2, id: 'each', name: 'ForEach', inputs: [pin('Place', 'number', 'split')], outputs: [pin('Clicks', 'number'), pin('Touched', 'event'), pin('Thing', 'entity')], region: { kind: 'each', size: [168, 72] },
    graph: { nodes: { in: n('in'), out: n('out'), box: n('box'), touch: n('touch-3d'), count: n('counter') }, wires: [w('box.Entity', 'touch.Entities'), w('touch.Tapped', 'count.Up'), w('count.Value', 'out.Clicks'), w('touch.Tapped', 'out.Touched'), w('touch.Entity', 'out.Thing')] } } },
  root: { nodes: { spread: n('linear-spread', { in: { Count: { value: count } } }), each: n('block:each'), all: n('counter') }, wires: [w('spread.Values', 'each.Place'), w('each.Touched', 'all.Up')] } });
const runs = (s: Stage) => lanesIn(s.out.values)!.frames.get('0/each')!, clicks = (s: Stage) => (s.out.values['0/each']!.Clicks as Value[]).map(Number);
const press = (s: Stage, run: number, node = 'touch', name = 'Tapped') => { s.hands.push({ t: s.t, kind: 'press', run, node, pin: name }); return s; };

test('a touch is heard in its own run, and outside with its number', () => {
  const s = new Stage(piece()).wait(100), all = runs(s); assert.equal(all.length, 20); press(s, all[7]!).wait(60); assert.deepEqual(clicks(s).map((c, i) => [i, c]).filter(x => x[1]), [[7, 1]]);
  assert.deepEqual(s.out.values['0/each']!['Touched Index'], [7]); assert.equal(s.out.values['0/all']!.Value, 1);
  press(press(s, all[3]!), all[7]!).wait(60); assert.deepEqual([clicks(s)[3], clicks(s)[7]], [1, 2]); assert.deepEqual(s.out.values['0/each']!['Touched Index'], [3, 7]); assert.equal(s.out.values['0/all']!.Value, 2, 'one event for both');
  assert.deepEqual(s.said('unheard', /touch|each|count/), []); assert.deepEqual(s.said('refused'), []);
});
test('what a page gives to a node goes to that run, and nothing is said when the run is gone', () => {
  const s = new Stage(piece()).wait(100), all = runs(s); s.hands.push({ t: s.t, kind: 'gave', run: all[4]!, node: 'touch', values: { Down: true } }); s.wait(40);
  assert.deepEqual(all.map(r => valuesAt(s.out.values, `${r}/touch`)!.Down).flatMap((v, i) => (v === true ? [i] : [])), [4]);
  const lost = all[19]!; s.edit(piece(5)).wait(60); assert.equal(runs(s).length, 5); assert.deepEqual(runs(s), all.slice(0, 5)); const before = s.log.length;
  s.hands.push({ t: s.t, kind: 'gave', run: lost, node: 'touch', values: { Down: true } }); press(s, lost).wait(60); assert.deepEqual(clicks(s), [0, 0, 0, 0, 0]); assert.equal(s.log.length, before);
  press(s, all[0]!, 'nobody').wait(40); press(s, 2 ** 40 + 1e6).wait(40); assert.deepEqual(clicks(s), [0, 0, 0, 0, 0]);
});
test('saved and opened again: each run still knows its number', () => {
  const s = new Stage(piece()).wait(100); press(s, runs(s)[7]!).wait(60); s.restore().wait(60); assert.equal(clicks(s)[7], 1); press(s, runs(s)[7]!).wait(60); assert.equal(clicks(s)[7], 2); assert.equal(clicks(s).reduce((a, b) => a + b), 2);
});
