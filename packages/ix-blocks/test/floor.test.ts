// The blocks for a floor, with nobody, one person, thirty and no sensor at all. People come through the node People, as in the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project, Value } from '@artlux/ix-contracts';
import { checkProject, lacking } from '@artlux/ix-project';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { Player } from './player.ts';
import { floor, room } from './floor-look.ts';
import { alone, change, connect } from './stage.ts';
import { n } from '../src/make.ts';

const crowd = floor(Array.from({ length: 30 }, (_, i): [number, number] => [(i % 10) * 0.55 - 2.5, Math.floor(i / 10) - 1]));
/** Units of a picture that is 1000 high, to metres on this floor. */
const m = (units: number) => units * 3.6 / 1000;
const GONE = floor([[0, 0]], false), NOBODY = floor([]);
/** The block with the node People wired to the inputs of these names, and the check has nothing to say of it. */
const checked = (id: string, pins: string[], values: Record<string, Value> = {}, tall = false): Project => { const p = room(id, pins, values, tall); assert.deepEqual(checkProject(p, libraryPins).filter(x => x.level === 'error' || x.level === 'warning').map(x => x.text), [], id); return p; };
const quiet = (r: Player, what: string) => assert.deepEqual([...r.said].filter(x => !x.includes('the sensor is silent')), [], what);

test('Steps on the Floor: rings and a tail only where somebody is, and nothing is left when the floor is empty or the sensor gone', () => {
  const r = new Player(checked('steps-on-floor', ['Points'])); r.people = NOBODY; r.go(500);
  const rings = () => { const d = drawn(r.now.out.values, { values: [r.of('it').Picture!], keys: [] }, nothingDrawn(), r.now.out.visit.now); return d.changed.filter(x => x.use === 'artlux/circle@1').map(x => (x.in.Enabled === false ? 0 : (Array.isArray(x.in.At) ? x.in.At.length : 1))); };
  assert.deepEqual(rings(), [0, 0]); r.people = floor([[1, 0]]); r.go(200); assert.deepEqual(rings(), [1, 1]); r.people = crowd; r.go(200); assert.deepEqual(rings(), [30, 30]); r.people = GONE; r.go(200); assert.deepEqual(rings(), [0, 0]); r.people = NOBODY; r.go(10_000); assert.ok(r.of('it').Picture); quiet(r, 'steps');
});
test('Steps on the Floor: the tail is gone after Seconds, and 0 keeps none', () => {
  const stay = (Seconds: number) => { const r = new Player(checked('steps-on-floor', ['Points'], { Seconds })).go(100); return r.of('stay', r.run('block:steps-on-floor')).Result as number; };
  assert.ok(Math.abs(stay(2) ** 120 - 0.05) < 0.001); assert.ok(Math.abs(stay(10) ** 600 - 0.05) < 0.001); assert.equal(stay(0), 0);
});
test('Somebody at the Door: both waits, who comes and goes, and how long it has been empty', () => {
  const r = new Player(checked('somebody-at-door', ['Points', 'Ids'], { 'In After': 0.5, 'Out After': 1 })), of = () => r.of('it');
  r.people = NOBODY; r.go(2000); assert.equal(of().Inside, false); assert.ok(Math.abs((of()['Empty For'] as number) - 2) < 0.1);
  r.people = floor([[2.5, 1]]); r.go(1000); assert.equal(of().Inside, false, 'beside the place');
  r.people = floor([[0.1, 0]]); r.go(300); assert.equal(of().Inside, false, 'not long enough'); r.go(500); assert.equal(of().Inside, true); assert.equal(of()['Empty For'], 0);
  r.people = NOBODY; r.go(700); assert.equal(of().Inside, true, 'still on'); r.go(700); assert.equal(of().Inside, false); r.go(3000); const empty = of()['Empty For'] as number; assert.ok(empty > 3 && empty < 4, `${empty}`); quiet(r, 'door');
});
test('Somebody at the Door: thirty people, a sensor that goes silent, and no sensor at all', () => {
  const r = new Player(checked('somebody-at-door', ['Points', 'Ids'])); r.people = crowd; r.go(1000); assert.equal(r.of('it').Inside, true);
  r.people = GONE; r.go(2000); assert.equal(r.of('it').Inside, false, 'a silent sensor tells of nobody'); assert.ok((r.of('it')['Empty For'] as number) > 0); quiet(r, 'thirty');
  assert.equal(new Player(alone('somebody-at-door')).go(2000).of('it').Inside, false, 'nothing wired is nobody');
});
test('How Many Are Here: the words for nobody, few, some and many', () => {
  const r = new Player(checked('how-many', ['Count'])), say = () => [r.of('it').Count, r.of('it').Word];
  r.people = NOBODY; r.go(300); assert.deepEqual(say(), [0, 'Nobody here']); r.people = floor([[0, 0]]); r.go(300); assert.deepEqual(say(), [1, 'A few people']);
  r.people = floor([[0, 0], [1, 0], [2, 0]]); r.go(300); assert.deepEqual(say(), [3, 'Some people']); r.people = crowd; r.go(300); assert.deepEqual(say(), [30, 'Many people']); r.people = GONE; r.go(300); assert.deepEqual(say(), [0, 'Nobody here']); quiet(r, 'many');
  const odd = new Player(checked('how-many', ['Count'], { 'Some From': 9, 'Many From': 4 })); odd.people = floor([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]]); odd.go(300); assert.equal(odd.of('it').Word, 'Many people', 'many wins when the two numbers cross');
});

/** An Automata that counts the presses of one button. */
const ears = (p: Project): Project => change(p, [1, 2, 3, 4].flatMap(k => [{ do: 'addNode' as const, graph: 'root', id: `c${k}`, node: { ...n('counter', { Max: 100 }), at: [500, k * 150] as [number, number] } }, connect(`it.Button ${k}`, `c${k}.Up`)]));
const counted = (r: Player) => [1, 2, 3, 4].map(k => r.of(`c${k}`).Value);
const size = (r: Player) => r.of('places', r.run('block:large-buttons')) as unknown as { At: { x: number; y: number }[]; Width: number; Height: number };
test('Large Buttons: at least 250 units, in a row on a wide screen, two by two on an upright one, and all inside', () => {
  for (const tall of [false, true]) for (const count of [1, 2, 3, 4]) {
    const words = Object.fromEntries([1, 2, 3, 4].map(k => [`Button ${k}`, k <= count ? `B${k}` : ''])), r = new Player(alone('large-buttons', words, tall)).go(300), s = size(r), half = tall ? 281.3 : 889;
    assert.ok(s.Width >= 250 && s.Height >= 250, `${tall} ${count}: ${s.Width} x ${s.Height}`); assert.equal([s.At].flat().length, count);
    for (const a of [s.At].flat()) assert.ok(Math.abs(a.x) + s.Width / 2 <= half && Math.abs(a.y) + s.Height / 2 <= 500, `${tall} ${count}: ${a.x}, ${a.y}`);
  }
});
test('Large Buttons: a finger presses at once, a person after Hold, and an empty button is none', () => {
  const r = new Player(ears(checked('large-buttons', ['Points', 'Ids'], { 'Button 2': '', 'Button 3': 'Maybe' }))), tap = (k: number) => r.tap('block:large-buttons', k);
  r.people = NOBODY; r.go(500); assert.deepEqual(counted(r), [0, 0, 0, 0]); tap(1).go(600); assert.deepEqual(counted(r), [0, 0, 1, 0], 'the second place is Button 3'); tap(1).go(600); assert.deepEqual(counted(r), [0, 0, 2, 0], 'again');
  const at = size(r).At[0]!; r.people = floor([[m(at.x), m(at.y), 1]]); r.go(700); assert.deepEqual(counted(r), [0, 0, 2, 0], 'not yet'); r.go(600); assert.deepEqual(counted(r), [1, 0, 2, 0]); r.go(3000); assert.deepEqual(counted(r), [1, 0, 2, 0], 'once');
  r.people = NOBODY; r.go(1000); r.people = floor([[m(at.x), m(at.y), 2]]); r.go(1300); assert.deepEqual(counted(r), [2, 0, 2, 0], 'the next one'); r.people = GONE; r.go(1000); r.people = NOBODY; r.go(500); assert.equal(Math.max(...r.of('press', r.run('block:large-buttons')).Fill as number[]), 0); quiet(r, 'buttons');
});
test('Large Buttons: thirty people who only walk by press nothing', () => {
  const r = new Player(ears(checked('large-buttons', ['Points', 'Ids'])));
  for (let k = 0; k < 20; k++) { r.people = floor(Array.from({ length: 30 }, (_, i): [number, number, number] => [((i * 0.4 + k * 0.5) % 6) - 3, (i % 3) * 0.4 - 0.4, i + 1])); r.go(100); }
  r.people = NOBODY; r.go(500); quiet(r, 'thirty'); assert.ok(counted(r).every(v => (v as number) <= 1));
});

test('the first page says that a block for a floor wants People, and stops saying it once one is there', () => {
  const said = (p: Parameters<typeof lacking>[0]) => lacking(p).map(l => l.text).filter(t => t.includes('people on a floor'));
  assert.equal(said(alone('steps-on-floor')).length, 1);
  assert.deepEqual(said(room('steps-on-floor', ['Points'])), []);
});
