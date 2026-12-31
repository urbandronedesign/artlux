// The place that somebody has from coming to going, given by the numbering: so *Person* keeps one visitor while the others come and go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PeopleFacts, PersonPose, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { changeProject, playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import { numbered, startNumbers } from '../src/people.ts';

/** By the id of whoever tells: each one stands 10 cm to the right of the id before. */
const facts = (ids: number[], heard = true): PeopleFacts => ({ Floor: { width: 6.4, height: 3.6, heard, people: ids.map((id): PersonPose => ({ id, x: id / 10, y: 0, speed: 1, direction: 0 })) } });

test('the lowest place that is free, held from coming to going, for each area by itself', () => {
  let numbers = startNumbers(1);
  const tell = (ids: number[], heard = true) => { const r = numbered(numbers, 1, facts(ids, heard), 0); numbers = r.numbers; return r.people!.Floor!.people.map(p => [p.id, p.place]); };
  assert.deepEqual(tell([30, 10, 20]), [[1, 0], [2, 1], [3, 2]]);
  assert.deepEqual(tell([10, 20]), [[2, 1], [3, 2]], 'nobody moves up');
  assert.deepEqual(tell([10, 20, 40]), [[2, 1], [3, 2], [4, 0]], 'who comes takes the free one');
  assert.deepEqual(tell([50, 20, 40]), [[3, 2], [4, 0], [5, 1]], 'one goes and one comes in one image');
  assert.deepEqual(tell([50, 20, 40], false), []); assert.deepEqual(tell([50]), [[6, 0]], 'whoever is there again is new');
  assert.equal(numbered(numbers, 1, { ...facts([50]), Wall: facts([9]).Floor! }, 0).people!.Wall!.people[0]!.place, 0);
});

const person = (set: Record<string, Value> = {}, values: Record<string, Value> = {}) => ({ use: 'artlux/person@1', set, at: [0, 0] as [number, number], in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) });
function piece(nodes: Record<string, ReturnType<typeof person>>) {
  const base = autumn(), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, ...nodes } } };
  let t = 0, { play, out } = startPlay(p, 0);
  const go = (ids: number[]) => { t += 100; ({ play, out } = playFrame(play, { t, touch: [], hands: [], people: facts(ids) })); return out; };
  return { go, p, x: (node: string) => (out.values[`0/${node}`]!.At as { x: number }).x, of: (node: string) => out.values[`0/${node}`]!, add: (more: Record<string, ReturnType<typeof person>>) => { play = changeProject(play, { ...p, root: { ...p.root, nodes: { ...p.root.nodes, ...more } } }); },
    fired: () => out.fired.filter(f => f.node in nodes).map(f => `${f.node} ${f.pin}`), save: () => JSON.parse(JSON.stringify(savePlay(play))), restore(save: ReturnType<typeof savePlay>) { const r = restorePlay(p, save); assert.ok(r.ok, r.ok ? '' : r.reason); play = r.play; } };
}

test('three people, the first leaves: the others stay with their Person, and the next one takes place 0', () => {
  const p = piece({ a: person(), b: person({}, { Place: 1 }), c: person({}, { Place: 2 }) });
  p.go([1, 2, 3]); const [, second, third] = [p.of('a').Number, p.of('b').Number, p.of('c').Number];
  p.go([2, 3]); assert.deepEqual([p.of('a').Here, p.of('b').Number, p.of('c').Number], [false, second, third]); assert.deepEqual(p.fired(), ['a Goes']);
  p.go([2, 3, 7]); assert.deepEqual([p.of('a').Number, p.of('b').Number, p.of('c').Number], [4, second, third]); assert.deepEqual(p.fired(), ['a Comes']);
  // The sensor loses one for a moment and gives another number: a new one, as in People.
  p.go([2, 3]); p.go([2, 3, 8]); assert.equal(p.of('a').Number, 5);
});
test('a node that starts later never has the same visitor as another', () => {
  const p = piece({ a: person() }); p.go([1, 2, 3]); p.go([2, 3]); p.go([2, 3, 4]); p.add({ late: person({}, { Place: 1 }) }); p.go([2, 3, 4]);
  assert.deepEqual([p.of('a').Number, p.of('late').Number], [4, 2]);
});
test('after a restart nothing fires', () => {
  const p = piece({ a: person() }); p.go([1]); const save = p.save(); p.restore(save); p.go([1]); assert.deepEqual([p.of('a').Here, p.of('a').Number], [true, 2]); assert.deepEqual(p.fired(), []);
});
