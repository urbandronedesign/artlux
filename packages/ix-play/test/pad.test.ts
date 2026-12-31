// Gamepads, made up: what a pad says turned into the keys of a visit, and KeyIn with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY_IN, keysAsked, keysUsed, padStates, STICK_REST } from '@artlux/ix-contracts';
import type { GraphNode, KeysAsked, PadLike, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { registry } from '@artlux/ix-graph';
import { createKeyHearing, NO_PAD, PAD_ELSEWHERE, playFrame, startPlay } from '../src/index.ts';

const pad = (o: { index?: number; id?: string; down?: number[]; values?: Record<number, number>; axes?: number[] } = {}): PadLike => ({ index: o.index ?? 0, id: o.id ?? 'made up', connected: true,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!o.down?.includes(i), value: o.values?.[i] ?? (o.down?.includes(i) ? 1 : 0) })), axes: o.axes ?? [0, 0, 0, 0] });
const of = (p: PadLike, code: string) => padStates([p]).states.find(s => s.code === code)!;
test('the names of a pad, and a worn stick that says nothing', () => {
  assert.deepEqual(padStates([pad()]).states.map(s => s.code).filter(c => c.startsWith('Stick')), ['Stick 1 X', 'Stick 1 Y', 'Stick 2 X', 'Stick 2 Y']);
  assert.equal(of(pad({ down: [0] }), 'Button 1').down, true); assert.equal(of(pad({ down: [0] }), 'Button 1').value, 1);
  for (const v of [0.05, -0.12, STICK_REST, -STICK_REST, NaN]) assert.equal(of(pad({ axes: [v] }), 'Stick 1 X').value, 0, String(v));
  assert.equal(of(pad({ axes: [0.21] }), 'Stick 1 X').value, 0.01, 'from the edge of the rest zone it starts at 0');
  assert.equal(of(pad({ axes: [-1] }), 'Stick 1 X').value, -1); assert.equal(of(pad({ axes: [0.6] }), 'Stick 1 X').value, 0.5); assert.equal(of(pad({ axes: [0.6] }), 'Stick 1 X').down, true);
  assert.equal(of(pad({ axes: [0, -0.5] }), 'Stick 1 Y').down, false);
  assert.equal(of(pad({ values: { 6: 0.03 } }), 'Button 7').value, 0, 'a trigger at rest'); assert.equal(of(pad({ values: { 6: 0.5 } }), 'Button 7').value, 0.47); assert.equal(of(pad({ values: { 6: 0.501 } }), 'Button 7').value, 0.47, 'steps of a hundredth');
});
test('the first pad that has a control counts, whatever order the list is in', () => {
  const second = pad({ index: 1, down: [0], axes: [1] }), first = pad({ index: 0, id: 'other' });
  const { states } = padStates([null, second, first]);
  assert.equal(states.find(s => s.code === 'Button 1')!.down, false); assert.equal(states.find(s => s.code === 'Stick 1 X')!.value, 0);
  assert.equal(padStates([{ ...second, connected: false }, null]).id, '');
});

const ASKS: KeysAsked = { keys: { Keyboard: [], Gamepad: ['Button 1', 'Stick 1 X'], MIDI: [] }, reader: false, pad: true };
const hearing = (a: KeysAsked = ASKS) => createKeyHearing(() => a);
const fact = (h: ReturnType<typeof hearing>) => h.facts()!.Gamepad!;
const changes = (h: ReturnType<typeof hearing>) => (fact(h).changes ?? []).map(c => `${c.code}${c.down ? '+' : '-'}${c.value}`);
test('no pad is said quietly; only what is asked for is passed on; a button held at the start is down and not pressed', () => {
  const h = hearing(); assert.equal(h.facts()!.Gamepad, undefined, 'not read yet');
  h.pad([]); assert.deepEqual(fact(h), { there: false, wrong: NO_PAD, quiet: true });
  const g = hearing(); g.pad([pad({ down: [0, 1], values: { 6: 1 } })]); assert.deepEqual(fact(g), { there: true, now: [{ code: 'Button 1', down: true, value: 1 }] });
  const s = g.facts(); g.pad([pad({ down: [0, 1] })]); assert.equal(g.facts(), s, 'the same object while nothing that is asked for happens');
  g.pad([pad()]); assert.deepEqual(changes(g), ['Button 1-0']); assert.deepEqual(changes(g), []); assert.deepEqual(fact(g).now, []);
});
test('a pad that comes after there was none was pressed to come: that press counts', () => {
  const h = hearing(); h.pad([]); h.facts(); h.pad([pad({ down: [0] })]); assert.deepEqual(changes(h), ['Button 1+1']);
});
test('unplugged, or another pad in its place: no release that no hand made', () => {
  const h = hearing(); h.pad([pad({ down: [0] })]); h.facts(); h.pad([]); assert.deepEqual(fact(h), { there: false, wrong: NO_PAD, quiet: true });
  const g = hearing(); g.pad([pad({ down: [0] }), pad({ index: 1, id: 'two' })]); g.facts(); g.pad([pad({ index: 1, id: 'two' })]); assert.deepEqual(changes(g), []); assert.deepEqual(fact(g).now, []);
});
test('behind another program nothing is heard, and what is held after is not pressed', () => {
  const h = hearing(); h.pad([pad()]); h.facts(); h.away(true); h.pad([pad({ down: [0] })]);
  assert.deepEqual(fact(h), { there: false, wrong: PAD_ELSEWHERE, quiet: true });
  h.away(false); h.pad([pad({ down: [0] })]); assert.deepEqual(changes(h), []); assert.equal(fact(h).now!.length, 1);
});
test('a stick that moves says one thing for each image, and does not flutter where it goes down', () => {
  const h = hearing(); h.pad([pad()]); h.facts();
  for (const a of [0.3, 0.4, 0.7]) h.pad([pad({ axes: [a] })]); assert.deepEqual(changes(h), ['Stick 1 X-0.25', 'Stick 1 X+0.62'], 'one before it went down, one after');
  h.pad([pad({ axes: [0.55] })]); assert.equal(fact(h).changes![0]!.down, true, '0.44: still down'); h.pad([pad({ axes: [0.45] })]); assert.equal(fact(h).changes![0]!.down, false);
  h.pad([pad({ axes: [0.55] })]); assert.equal(fact(h).changes![0]!.down, false, 'and up until half way');
});
test('a node with no key yet asks for the pads to be read, and no other project does', () => {
  const p: Project = autumn(); assert.equal(keysAsked(p).pad, undefined);
  p.root.nodes.k = { use: KEY_IN, set: { Source: 'Gamepad' }, at: [0, 0] }; assert.equal(keysAsked(p).pad, true);
  const h = createKeyHearing(() => keysAsked(p)); h.pad([]); assert.equal(fact(h).there, false);
});
test('KeyIn with a pad: a button, a stick with its value, and somebody for Idle', () => {
  const node = (Key: string): GraphNode => ({ use: KEY_IN, set: { Source: 'Gamepad', Key }, at: [0, 0] });
  const base = autumn(), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, a: node('button 1'), x: node('Stick 1 X') } } };
  const h = createKeyHearing(() => keysAsked(p)); let t = 0, { play, out } = startPlay(p, 0, { registry });
  const go = (pads: PadLike[]) => { h.pad(pads); ({ play, out } = playFrame(play, { t: t += 20, touch: [], hands: [], keys: h.facts()! })); return out; };
  go([pad()]);
  let o = go([pad({ down: [0], axes: [-0.4] })]);
  assert.equal(o.values['0/a']!.Down, true); assert.equal(o.values['0/x']!.Down, false); assert.equal(o.values['0/x']!.Value, -0.25); assert.deepEqual(o.fired.map(f => `${f.node} ${f.pin}`), ['a Pressed']);
  o = go([]); assert.equal(o.values['0/a']!.Down, false); assert.equal(o.values['0/x']!.Value, 0); assert.deepEqual(o.fired.map(f => f.pin), ['Released']); assert.deepEqual(o.problems.map(q => q.text), [`a: ${NO_PAD}`, `x: ${NO_PAD}`]);
  assert.equal(keysUsed({ Gamepad: { there: true, changes: [{ code: 'Stick 1 X', down: false, value: 0.1 }] } }).used, false);
});
