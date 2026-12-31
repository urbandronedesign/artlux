// KeyIn for an assistant: keys pressed and codes read in a tried visit, the same in the rehearsal, and what an edit says of a Key that hears nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deafKeys } from '../src/keys.ts';
import { people } from '../src/people.ts';
import { rehearse } from '../src/rehearse.ts';
import { simulate } from '../src/simulate.ts';
import { Desk, empty } from './help.ts';

const key = (id: string, set: object = {}) => ({ do: 'addNode', id, use: 'artlux/key-in@1', set });
const RECIPE = 'A button moves the story on, a code chooses';
const recipe = async () => { const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name: RECIPE }]); return d; };
/** Buttons whose events go into an Automata of two steps: the second button is heard only in the second. */
const two = async (more: unknown[] = []) => {
  const d = new Desk(empty());
  await d.edit([key('red', { Key: 'Space' }), key('blue', { Key: 'b' }), ...more, { do: 'addNode', graph: 'root', id: 'plot', node: { use: 'automata', machine: { first: 'rest', states: { rest: { name: 'Rest' }, go: { name: 'Go' } }, arrows: [{ id: 'a1', from: 'rest', to: 'go', when: { word: 'on' } }, { id: 'a2', from: 'go', to: 'rest', when: { word: 'back' } }] } } },
    { do: 'connect', from: 'red.Pressed', to: 'plot.on' }, { do: 'connect', from: 'blue.Pressed', to: 'plot.back' }]);
  return d;
};
const has = (t: string, ...l: (string | RegExp)[]) => { for (const x of l) typeof x === 'string' ? assert.ok(t.includes(x), `${x}\n---\n${t}`) : assert.match(t, x); };

test('a key is pressed and let go, a code is read: what KeyIn gave is told, and the story goes on', async () => {
  const t = await (await recipe()).ok('simulate', { script: [{ key: 'Space' }, { code: '2222' }] });
  has(t, 'the key "Space" is pressed and let go', /root\/big: Pressed\n {2}root\/big: Released/, 'enter Plot: Ask', 'the reader reads "2222"', 'root/reader: Read "2222"', 'enter Plot: Two');
  for (const code of [{ scan: 2222 }, { barcode: '2222' }, 'scan 2222', { code: 2222 }, { do: 'code', code: '2222' }]) has(await (await recipe()).ok('simulate', { script: [{ key: 'Space' }, code] }), 'enter Plot: Two');
});
test('a key is named by its place, by its character, small or capital, by its node, and in the words of a model', async () => {
  const d = await two([key('a', { Key: 'KeyA' })]);
  for (const move of [{ key: ' ' }, { key: 'space bar' }, { key: 'red' }, { key: 'root/red' }, { press: 'red' }, { press: 'Space' }, 'key Space', 'keydown Space', { do: 'key', key: 'Space' }, { keypress: 'SPACE' }]) has(await d.ok('simulate', { script: [move] }), 'root/red: Pressed');
  for (const k of ['KeyA', 'a', 'A']) has(await d.ok('simulate', { script: [{ key: k }] }), 'root/a: Pressed');
  has(await d.ok('simulate', { script: [{ key: 'B' }] }), 'root/blue: Pressed');
});
// The app offers no pad yet, so the project is made by hand: the moves must not need the keyboard.
test('a source that no keyboard is takes the same moves, a stick a number', async () => {
  const p = empty(), node = (k: string) => ({ use: 'artlux/key-in@1', set: { Source: 'Gamepad', Key: k }, at: [0, 0] as [number, number] });
  p.root.nodes = { pad: node('Button 1'), stick: node('Stick 1 X') };
  const t = await simulate(p, [{ key: 'button1' }, { key: 'Stick 1 X', to: -1 }, { look: true, values: ['root/stick'] }, { key: 'stick', to: false }], { maxMs: 10_000, now: () => performance.now() });
  has(t, 'root/pad: Pressed', 'root/pad: Released', 'goes down to -1 and stays', 'Value = -1', /is let go[^]*root\/stick: Released/);
});
test('a key stays down, for a time or until it is let go; twice down and twice up are told', async () => {
  const d = await two(), t = await d.ok('simulate', { script: [{ key: 'Space', hold: 1 }, { look: true, values: ['root/red'] }, { wait: 2 }, { look: true, values: ['root/red'] }] });
  has(t, 'goes down and stays 1 s', 'keys down: "Space"', /Down = true[^]*the key "Space" is let go[^]*Down = false/);
  const u = await d.ok('simulate', { script: [{ key: 'Space', to: true }, { key: 'Space', to: true }, { wait: 1 }, { look: true }, { key: 'Space', to: false }, { key: 'Space', to: false }] });
  has(u, 'it is down already', 'keys down: "Space"', /is let go[^]*root\/red: Released/, 'it was not down');
  assert.equal(u.match(/root\/red: Pressed/g)!.length, 1);
});
test('a press that no node hears is refused, with the keys that are asked for', async () => {
  const d = await two([key('none'), key('bad', { Key: 'red button' }), key('reader', { Source: 'Reader' }), key('off', { Key: 'x' }), { do: 'setInput', id: 'off', name: 'Enabled', input: { value: false } }]);
  has(await d.no('simulate', { script: [{ key: 'z' }] }), 'Move 1: no node hears the key "z"', '"Space"', '"b"', 'codes of a reader');
  has(await d.no('simulate', { script: [{ key: 'none' }] }), 'has no Key', '"do":"setSetting","id":"none"');
  has(await d.no('simulate', { script: [{ key: 'bad' }] }), 'which is no key');
  has(await d.no('simulate', { script: [{ key: 'reader' }] }), 'takes codes');
  has(await d.no('simulate', { script: [{ key: 'Space', to: 5 }] }), 'from -1 to 1');
  has(await d.no('simulate', { script: [{ code: '' }] }), '"code" is what the reader reads');
  has(await d.no('simulate', { script: [{ code: 'x'.repeat(201) }] }), 'code');
  has(await d.ok('simulate', { script: [{ key: 'x' }] }), 'NOT HEARD');
  has(await (await two()).no('simulate', { script: [{ code: '1' }] }), 'no node reads codes', 'Source "Reader"');
  has(await new Desk(empty()).no('simulate', { script: [{ key: 'Space' }] }), 'No node hears a key. Add one:', 'artlux/key-in@1');
});
test('a Key in other words is taken, and one that hears nothing is told with the way to repair it', async () => {
  const d = new Desk(empty()), t = await d.edit([key('k', { Key: 'Spacebar' }), key('e'), key('w', { Key: 'red button' })]);
  has(t, 'Taken as Space.', 'KeyIn root/e has no Key, so it hears nothing', 'KeyIn root/w asks for "red button", which is no key', 'ArrowLeft');
  assert.equal(d.now.root.nodes.k!.set!.Key, 'Space');
  has(await d.edit([{ do: 'setSetting', id: 'e', name: 'Key', value: 'up arrow' }]), 'Taken as ArrowUp.'); assert.equal(d.now.root.nodes.e!.set!.Key, 'ArrowUp');
  has(await d.ok('check'), 'KeyIn root/w asks for "red button"');
});
test('a key is a hand: what only a key leads out of is no way home by itself', async () => {
  assert.ok(people((await two()).now).some(x => x.key === 'home plot'));
});
test('the rehearsal presses each key and reads a code; a key that does nothing is a hint, one that hears nothing a fault', async () => {
  const play = (d: Desk) => rehearse(d.now, { maxMs: 60_000, now: () => performance.now() });
  const f = await play(await recipe());
  assert.deepEqual(f.faults, []); assert.deepEqual(f.hints.filter(x => /nothing changes/.test(x)), []);
  assert.ok(f.tried.includes('1 key one by one') && f.tried.includes('2 codes read'), f.tried.join()); assert.ok(f.untried.some(x => /real button box/.test(x)));
  // "b" is heard only after Space; "z" never; the empty one hears nothing at all.
  const g = await play(await two([key('lost', { Key: 'z' }), key('none')]));
  assert.ok(g.faults.some(x => /root\/none has no Key/.test(x)), g.faults.join('\n'));
  const still = g.hints.filter(x => /nothing changes, at the start/.test(x));
  assert.equal(still.length, 1); has(still[0]!, 'the key "z"'); assert.doesNotMatch(still[0]!, /"b"|Space/);
});

test('a seldom key that a button box may send is a key, and nobody repairs it', () => {
  const p = (Key: string) => ({ ...empty(), root: { nodes: { red: { use: 'artlux/key-in@1', at: [0, 0] as [number, number], set: { Key } } }, wires: [] } });
  for (const k of ['BrowserBack', 'LaunchMail', 'NumpadEqual', 'IntlRo', 'F24', 'é']) assert.deepEqual(deafKeys(p(k)), [], k);
  assert.match(deafKeys(p('RedButton'))[0]![1], /is no key/);
});
