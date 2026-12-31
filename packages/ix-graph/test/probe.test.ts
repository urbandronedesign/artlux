// The times of the nodes: each its own, added up over the runs of a frame, and nothing else changes because somebody measures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, NodeDef, Part, Probe, Project, Registry } from '@artlux/ix-contracts';
import { createProbe, evaluateFrame, registry, startFrame } from '../src/index.ts';
import { freeze, n, part, pin, project, visit } from './help.ts';

/** A clock that only goes on when a node works: so each time is known to the last digit. */
let clock = 0;
const work: NodeDef = { use: 'test/work@1', name: 'Work', category: 'Values', about: '', tags: [], in: [{ name: 'In', kind: 'number', value: 0 }, { name: 'Cost', kind: 'number', value: 0 }], out: [{ name: 'Out', kind: 'number' }], update: (_c, i) => { clock += i.Cost as number; return { out: { Out: (i.In as number) + 1 } }; } };
const reg: Registry = { ...registry, 'test/work@1': work };
const w = (cost: number): GraphNode => ({ use: 'test/work@1', at: [0, 0], in: { Cost: { value: cost } } });

/** Plays so many images, one half second after another, and gives what is read of the last second. */
function measure(p: Project, images = 6, probe = createProbe(() => clock)) {
  let state = startFrame(), t = 0, last;
  freeze(p);
  for (let k = 0; k < images; k++) {
    probe.image(); t += 16; clock += 250;
    last = evaluateFrame(p, reg, freeze(visit()), freeze(state), freeze({ t, orders: [], pucks: [], touches: [] }), probe);
    state = last.state;
  }
  clock += 500; probe.image();
  return { times: probe.read()!, last: last!, probe };
}
const inFrame = (): Project => {
  const f: Part = { ...part('f', [{ name: 'Item', kind: 'number', edge: 'split' }], [pin('Out')], { x: w(2), y: w(3) }, 'in.Item > x.In; x.Out > y.In; y.Out > out.Out'), format: 2, region: { kind: 'each', size: [200, 100] } };
  return project({ items: n('cons', { in: { Input: { value: [1, 2, 3, 4] } } }), f: n('block:f'), after: w(7) }, 'items.List > f.Item', { blocks: { f } });
};

test('each node its own time, for one image', () => {
  const { times } = measure(project({ a: w(3), b: w(5) }, 'a.Out > b.In'));
  assert.deepEqual([times.get('0/a'), times.get('0/b')], [{ ms: 3, runs: 1 }, { ms: 5, runs: 1 }]);
});

test('the runs of a frame add up under the node of the frame, and the frame does not have their time', () => {
  const { times } = measure(inFrame());
  assert.deepEqual(times.get('0/f>block:f/x'), { ms: 8, runs: 4 });
  assert.deepEqual(times.get('0/f>block:f/y'), { ms: 12, runs: 4 });
  assert.equal(times.get('0/f')!.ms, 0);
  assert.equal(times.get('0/after')!.ms, 7);
});

test('a node that rests is not there', () => {
  const { times } = measure(project({ a: n('add', { in: { A: { value: 1 } } }), b: w(1) }), 8);
  assert.equal(times.has('0/a'), false);
  assert.equal(times.get('0/b')!.ms, 1);
});

test('a node that is told at the end of the image is counted once', () => {
  const { times } = measure(project({ a: w(2), d: n('frame-delay'), b: w(4) }, 'a.Out > d.Value; d.Value > b.In'));
  assert.equal(times.get('0/d')!.runs, 1);
});

test('the same values, state and problems with and without it, and every node that is opened is closed', () => {
  for (const p of [inFrame(), project({ a: w(1), l: n('lfo'), s: n('add'), d: n('frame-delay') }, 'l.Wave > s.A; a.Out > s.B; s.Result > d.Value')]) {
    let open = 0, most = 0;
    const spy: Probe = { enter: () => { open++; most = Math.max(most, open); }, leave: () => { open--; } };
    let one = startFrame(), two = startFrame();
    for (let t = 16; t < 200; t += 16) {
      const a = evaluateFrame(p, reg, visit(), one, { t, orders: [], pucks: [], touches: [] }), b = evaluateFrame(p, reg, visit(), two, { t, orders: [], pucks: [], touches: [] }, spy);
      assert.deepStrictEqual(b, a);
      one = a.state; two = b.state;
      assert.equal(open, 0);
    }
    assert.ok(most >= 1);
  }
});

test('the collector: nothing before half a second, the mean of the last two halves, and one object until it changes', () => {
  let t = 0;
  const c = createProbe(() => t), image = (ms: number) => { c.image(); c.enter(); t += 1; c.enter(); t += ms; c.leave('in'); t += 2; c.leave('out'); t += 250; };
  image(10);
  assert.equal(c.read(), null);
  image(10); image(10); // half a second is over: the third image begins the second half
  const first = c.read()!;
  assert.deepEqual([first.get('in')!.ms, first.get('out')!.ms], [10, 3]);
  assert.equal(c.read(), first);
  for (let k = 0; k < 8; k++) image(30);
  assert.equal(c.read()!.get('in')!.ms, 30);
});
