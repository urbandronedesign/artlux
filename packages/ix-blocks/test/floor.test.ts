// The blocks for a floor, with nobody, one person, thirty and no sensor at all. People come through the node People, as in the app.
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project, Value } from '@artlux/ix-contracts';
import { checkProject, lacking, openProject, statusOf } from '@artlux/ix-project';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { Player } from './player.ts';
import { floor, room } from './floor-look.ts';
import { alone, blockOf, change, connect, empty, place } from './stage.ts';
import { BUILT, LIBRARY_FILE } from '../src/index.ts';
import { n, automata, machine } from '../src/make.ts';

const crowd = floor(Array.from({ length: 30 }, (_, i): [number, number] => [(i % 10) * 0.55 - 2.5, Math.floor(i / 10) - 1]));
/** Units of a picture that is 1000 high, to metres on this floor. */
const m = (units: number) => units * 3.6 / 1000;
const GONE = floor([[0, 0]], false), NOBODY = floor([]);
/** The block with the node People wired to the inputs of these names, and the check has nothing to say of it. */
const checked = (id: string, pins: string[], values: Record<string, Value> = {}, tall = false): Project => { const p = room(id, pins, values, tall); assert.deepEqual(checkProject(p, libraryPins).filter(x => x.level === 'error' || x.level === 'warning').map(x => x.text), [], id); return p; };
const quiet = (r: Player, what: string) => assert.deepEqual([...r.said].filter(x => !x.includes('the sensor is silent')), [], what);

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
  assert.equal(said(alone('how-many')).length, 1);
  assert.deepEqual(said(room('how-many', ['Count'])), []);
});

/** `before-the-five/` was saved by the app when the Library still had *Steps on the Floor* and *Somebody at the Door*. */
const before = (): Project => { const dir = fileURLToPath(new URL('before-the-five/', import.meta.url)), files: Record<string, string> = {}; for (const f of readdirSync(dir, { recursive: true }).map(f => String(f).replaceAll('\\', '/'))) if (f.endsWith('.json')) files[f] = readFileSync(join(dir, f), 'utf8'); const o = openProject(files); assert.ok('project' in o, JSON.stringify(o)); return o.project; };
test('a project that took a block which is gone from the Library opens, plays and can be changed, and nothing offers it another version', () => {
  const p = before(), ids = ['steps-on-floor', 'somebody-at-door'], library = { id: LIBRARY_FILE.id, blocks: BUILT.map(b => blockOf(b.card.id)) };
  for (const id of ids) assert.equal(BUILT.find(b => b.card.id === id), undefined, `${id} is not offered any more`);
  assert.deepEqual(Object.values(p.blocks).map(b => b.from?.block).sort(), [...ids].sort()); assert.deepEqual(checkProject(p, libraryPins), []); assert.deepEqual(lacking(p), []);
  for (const id of Object.keys(p.blocks)) assert.equal(statusOf(p, `block:${id}`, library), 'unknown library', 'neither an update nor a change');
  const r = new Player(p); r.people = floor([[0.1, 0]]); r.go(1500); assert.equal(r.of('door').Inside, true); assert.ok(r.of('steps').Picture);
  r.people = floor([]); r.go(3000); assert.equal(r.of('door').Inside, false); assert.ok((r.of('door')['Empty For'] as number) > 0); quiet(r, 'before');
  // Changed as before: a value of the block, a node inside it.
  const inner = Object.keys(p.blocks).find(id => p.blocks[id]!.from!.block === 'steps-on-floor')!, q = change(p, [{ do: 'setInput', graph: 'root', id: 'steps', name: 'Size', input: { value: 200 } }, { do: 'setInput', graph: `block:${inner}`, id: 'kept', name: 'Zoom', input: { value: 1.01 } }]);
  assert.equal(statusOf(q, `block:${inner}`, library), 'unknown library'); assert.ok(new Player(q).go(500).of('steps').Picture);
});

test('buttons that a state plays: a press comes out of the Automata, and a wire back into it moves the story on', () => {
  let p = place(empty(), 'large-buttons', 'buttons', [0, 0]);
  p = change(p, [{ do: 'addNode', graph: 'root', id: 'logic', node: { ...automata('Logic', machine({ ask: { name: 'Ask', play: 'buttons' }, night: { name: 'Night' } }, [['ask', 'night', { word: 'go' }]])), at: [400, 0] } }, connect('logic.Button 1', 'logic.go')]);
  const r = new Player(p).go(500); assert.equal(r.state, 'Ask'); r.tap('block:large-buttons', 1).go(500); assert.equal(r.state, 'Ask', 'another button'); r.tap('block:large-buttons', 0).go(500); assert.equal(r.state, 'Night');
});
