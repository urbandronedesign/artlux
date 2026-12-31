// *Person*: whom it means, what it keeps of them, and when it says that somebody came or went. Who is where is made up here, with numbers and places as ix-play gives them (ix-play/test/person.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FrameIn, FrameResult, NumberedPeople, NumberedPerson, Point, Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { n, project, visit } from './help.ts';

/** `[number, place, x, y]`, x and y in metres of a floor 2 m high: 500 units of the picture to the metre. */
type Who = [id: number, place: number, x: number, y: number];
const floor = (l: Who[], more: Partial<NumberedPeople[string]> = {}): NumberedPeople => ({ Floor: { width: 4, height: 2, heard: true, ...more, people: l.map(([id, place, x, y]): NumberedPerson => ({ id, place, x, y, speed: 1.5, direction: 90, since: id * 1000 })) } });
function piece(set: Record<string, Value> = {}, inputs: Record<string, Value> = {}, w = '') {
  const given = Object.fromEntries(Object.entries(inputs).map(([k, value]) => [k, { value }]));
  let p = project({ a: n('person', { set, in: given }) }, w);
  let state = startFrame(), t = 10_000, last!: FrameResult;
  const go = (people: NumberedPeople, more: Partial<FrameIn> = {}) => { t += 100; last = evaluateFrame(p, registry, visit(), state, { t, orders: [], pucks: [], touches: [], people, ...more }); state = JSON.parse(JSON.stringify(last.state)); return last.values['0/a']!; };
  return { go, given: (name: string, value: Value) => { const a = p.root.nodes.a!; p = { ...p, root: { ...p.root, nodes: { a: { ...a, in: { ...a.in, [name]: { value } } } } } }; }, forget: (memory: Value) => { state = { ...state, memory: { ...state.memory, '0/a': memory } }; },
    fired: () => last.inputs.flatMap(i => (i.kind === 'fired' && i.node === 'a' ? [[i.pin, i.data as unknown as Point] as const] : [])), problem: () => last.problems.find(x => x.node === 'a')?.text };
}

test('by place: who comes and goes, with the place; the rest stays where it was when they have gone', () => {
  const p = piece();
  let v = p.go(floor([])); assert.deepEqual([v.Here, v.At, v.Number, v.Distance, v.Duration], [false, { x: 0, y: 0 }, 0, 0, 0]); assert.deepEqual(p.fired(), []);
  v = p.go(floor([[7, 0, 1, -0.5]])); assert.deepEqual([v.Here, v.At, v.Number, v.Direction, v.Speed, v.Distance], [true, { x: 500, y: -250 }, 7, 90, 1.5, 0]); assert.deepEqual(p.fired(), [['Comes', { x: 500, y: -250 }]]);
  assert.ok(Math.abs((v.Duration as number) - 3.2) < 1e-9);
  p.go(floor([[7, 0, 0.5, 0]])); assert.deepEqual(p.fired(), []);
  v = p.go(floor([[8, 1, 0, 0]])); assert.deepEqual([v.Here, v.At, v.Number, v.Direction], [false, { x: 250, y: 0 }, 7, 90]); assert.deepEqual(p.fired(), [['Goes', { x: 250, y: 0 }]]);
  p.go(floor([[8, 1, 0, 0], [9, 0, -1, 0]])); assert.deepEqual(p.fired(), [['Comes', { x: -500, y: 0 }]]);
  // One left and one took the place in one image: two visits, as People says.
  v = p.go(floor([[10, 0, 1, 0]])); assert.deepEqual([v.Here, v.Number], [true, 10]); assert.deepEqual(p.fired(), [['Comes', { x: 500, y: 0 }], ['Goes', { x: -500, y: 0 }]], 'the events of one image come by their names');
});

test('first image, a restart and a kept visit from before fire nothing; a silent sensor says goodbye', () => {
  const p = piece(); p.go(floor([[1, 0, 0, 0]])); assert.deepEqual(p.fired(), [], 'who is there at the start did not come');
  p.go(floor([[2, 0, 0, 0]]), { resumed: true }); assert.deepEqual(p.fired(), [], 'after a restart');
  for (const old of [null, {}, { people: [], told: true }]) { p.forget(old as unknown as Value); assert.equal(p.go(floor([[2, 0, 0, 0]])).Here, true); assert.deepEqual(p.fired(), []); }
  assert.equal(p.go(floor([[2, 0, 0, 0]], { heard: false })).Here, false); assert.deepEqual(p.fired().map(f => f[0]), ['Goes']); assert.match(p.problem()!, /silent/);
  const q = piece({ Where: 'Stage' }); assert.equal(q.go(floor([[1, 0, 0, 0]])).Here, false); assert.match(q.problem()!, /no area "Stage"/);
});

test('a list of places gives lists of the same order and length; one place gives one value', () => {
  const room = floor([0, 1, 2, 3, 4].map(k => [k + 1, k, k / 10, 0] as Who));
  for (const size of [0, 1, 5]) {
    const v = piece({}, { Place: Array.from({ length: size }, (_, k) => size - 1 - k) }).go(room);
    for (const k of ['Here', 'At', 'Transform', 'Direction', 'Speed', 'Duration', 'Number', 'Distance']) assert.equal((v[k] as unknown[]).length, size, `${k} of ${size}`);
    assert.deepEqual(v.Number, Array.from({ length: size }, (_, k) => size - k));
  }
  assert.equal(piece({}, { Place: 3 }).go(room).Number, 4);
  const p = piece({}, { Place: [0, 1] }); p.go(floor([])); p.go(floor([[1, 0, 0, 0], [2, 1, 1, 0]])); assert.deepEqual(p.fired(), [['Comes', { x: 0, y: 0 }], ['Comes', { x: 500, y: 0 }]], 'each for itself');
  // What the patch asks for changes: nobody came and nobody went.
  p.given('Place', 1); assert.equal(p.go(floor([[1, 0, 0, 0], [2, 1, 1, 0]])).Number, 2); assert.deepEqual(p.fired(), []);
});

test('by number: Ids of People, as they grow and shrink', () => {
  const p = piece({ Choose: 'Number' }, { Number: [1, 2] });
  p.go(floor([[1, 0, 0, 0], [2, 1, 1, 0]])); p.given('Number', [1, 2, 3]); assert.deepEqual(p.go(floor([[1, 0, 0, 0], [2, 1, 1, 0], [3, 2, -1, 0]])).Number, [1, 2, 3]); assert.deepEqual(p.fired(), [['Comes', { x: -500, y: 0 }]]);
  p.given('Number', [2, 3]); const v = p.go(floor([[2, 1, 1, 0], [3, 2, -1, 0]])); assert.deepEqual([v.Number, v.Here], [[2, 3], [true, true]]); assert.deepEqual(p.fired(), [['Goes', { x: 0, y: 0 }]], 'the one who left, and nobody else');
  const one = piece({ Choose: 'Number' }); assert.equal(one.go(floor([[1, 0, 0, 0]])).Here, true, 'Number starts at 1'); assert.equal(one.go(floor([[2, 0, 0, 0]])).Here, false); assert.deepEqual(one.fired().map(f => f[0]), ['Goes']);
});

test('nearest: another one only when clearly nearer, or when the first is gone or out of Reach', () => {
  const p = piece({ Choose: 'Nearest' }), at = (mine: number, other: number) => floor([[1, 0, mine, 0], [2, 1, -other, 0]]);
  let v = p.go(floor([])); assert.equal(v.Here, false);
  v = p.go(at(1, 1)); assert.deepEqual([v.Number, v.Distance], [1, 500], 'equally near: who came first'); assert.deepEqual(p.fired().map(f => f[0]), ['Comes']);
  for (const other of [0.95, 0.901, 0.9]) assert.equal(p.go(at(1, other)).Number, 1, `${other}`);
  v = p.go(at(1, 0.89)); assert.deepEqual([v.Number, v.Distance], [2, 445]); assert.deepEqual(p.fired(), [], 'from one to another nothing fires');
  assert.equal(p.go(at(0.85, 0.89)).Number, 2, 'and it does not hop back');
  v = p.go(floor([[1, 0, 1, 0]])); assert.equal(v.Number, 1); assert.deepEqual(p.fired(), []);
  v = p.go(floor([])); assert.deepEqual([v.Here, v.Distance, v.At], [false, 500, { x: 500, y: 0 }]); assert.deepEqual(p.fired().map(f => f[0]), ['Goes']);
  const q = piece({ Choose: 'Nearest' }, { Reach: 300 }); q.go(at(1, 1.2)); assert.equal(q.go(at(1, 1.2)).Here, false); assert.equal(q.go(at(0.5, 1.2)).Here, true); assert.deepEqual(q.fired().map(f => f[0]), ['Comes']);
  assert.equal(q.go(at(0.7, 0.5)).Number, 2, 'the first is out of Reach'); assert.equal(q.go(at(0.7, 0.7)).Here, false); assert.deepEqual(q.fired().map(f => f[0]), ['Goes']);
  const two = piece({ Choose: 'Nearest' }, { At: [{ x: 400, y: 0 }, { x: 450, y: 0 }, { x: -400, y: 0 }] }).go(at(1, 1)); assert.deepEqual([two.Number, two.Distance], [[1, 1, 2], [100, 50, 100]], 'each has its own nearest');
});

test('Transform is that of Transform (SRT) with At and Rotation', () => {
  for (const direction of [0, 45, 90, 180, 270]) {
    const room = floor([[1, 0, 0.3, -0.2]]);
    const turned: NumberedPeople = { Floor: { ...room.Floor!, people: [{ ...room.Floor!.people[0]!, direction }] } }, p = project({ a: n('person'), t: n('transform-2d', { in: { At: { value: { x: 150, y: -100 } }, Rotation: { value: direction } } }) });
    const r = evaluateFrame(p, registry, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [], people: turned });
    assert.deepEqual(r.values['0/a']!.Transform, r.values['0/t']!.Transform, `${direction} degrees`);
  }
});

test('on a wall it is one hand, and it has no direction', () => {
  const v = piece({ Where: 'Wall' }).go({ Wall: floor([[1, 0, 1, 0]], { touch: true }).Floor! }); assert.deepEqual([v.Here, v.Direction], [true, 0]);
});
