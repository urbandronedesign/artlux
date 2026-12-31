// KeyIn without any keyboard: what is told becomes Down, Pressed, Released, Value, and the codes of a reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY_IN, keyMatches, isAsked, keysAsked, keysUsed } from '@artlux/ix-contracts';
import type { FrameResult, GraphNode, KeyFact, KeyFacts, KeyState, Value } from '@artlux/ix-contracts';
import { evaluateFrame, KEY_NODE, registry, startFrame } from '../src/index.ts';
import { freeze, json, n, project, visit } from './help.ts';

const reg = { ...registry, [KEY_IN]: KEY_NODE };
const node = (set: Record<string, Value> = {}, i: Record<string, Value> = {}): GraphNode => n('key-in', { set: { Key: 'Space', ...set }, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
const down = (code = 'Space', char = ' ', value = 1): KeyState => ({ code, char, down: true, value }), up = (code = 'Space', char = ' '): KeyState => ({ code, char, down: false, value: 0 });
const kb = (now: KeyState[] = [], changes: KeyState[] = [], more: Partial<KeyFact> = {}): KeyFacts => ({ Keyboard: { there: true, now, changes, ...more } });
/** One image for each of the facts, 10 ms apart. */
function go(a: GraphNode | ((t: number) => GraphNode), facts: (KeyFacts | undefined)[]) {
  let state = startFrame();
  const frames: FrameResult[] = facts.map((keys, k) => {
    const t = k * 10, r = evaluateFrame(freeze(project({ a: typeof a === 'function' ? a(t) : a })), reg, freeze(visit()), freeze(state), freeze({ t, orders: [], pucks: [], touches: [], ...(keys && { keys }) }));
    assert.deepEqual(json(r.state), r.state, 'it can be saved'); state = json(r.state); return r;
  });
  return {
    of: (pin: string) => frames.map(f => f.values['0/a']![pin]),
    fired: frames.map(f => [...f.inputs].flatMap(i => i.kind === 'fired' ? [i] : []).sort((x, y) => x.t - y.t).map(i => (i.pin === 'Read' ? String(i.data) : i.pin[0])).join(' ')),
    problems: frames.flatMap(f => f.problems.map(p => p.text)),
  };
}

test('down, held, up: one Pressed however often it repeats, one Released', () => {
  const r = go(node(), [kb(), kb([down()], [down()]), kb([down()], [down()]), kb([down()]), kb([], [up()]), kb()]);
  assert.deepEqual(r.of('Down'), [false, true, true, true, false, false]); assert.deepEqual(r.fired, ['', 'P', '', '', 'R', '']); assert.deepEqual(r.of('Value'), [0, 1, 1, 1, 0, 0]);
  assert.deepEqual(r.problems, []);
});
test('a tap between two images fires both, in their order; also two of them', () => {
  const r = go(node(), [kb(), kb([], [down(), up()]), kb([], [down(), up(), down(), up()]), kb([down()], [down()]), kb([down()], [up(), down()])]);
  assert.deepEqual(r.fired, ['', 'P R', 'P R P R', 'P', 'R P']); assert.deepEqual(r.of('Down'), [false, false, false, true, true]);
});
test('a key that is down when a block begins gives Down, not Pressed; also with its change in that image', () => {
  for (const changes of [[], [down()]]) { const r = go(node(), [kb([down()], changes), kb([down()]), kb([], [up()])]); assert.deepEqual(r.of('Down'), [true, true, false]); assert.deepEqual(r.fired, ['', '', 'R']); }
  assert.deepEqual(go(node(), [kb([], [down(), up()])]).fired, [''], 'a tap before it began is not its own');
});
test('the source is lost, or missing: up with Released. It says why', () => {
  for (const lost of [{ Keyboard: { there: false, now: [down()], wrong: 'Another program has the keyboard', quiet: true as const } }, {}, undefined]) {
    const r = go(node(), [kb(), kb([down()], [down()]), lost, lost]);
    assert.deepEqual(r.of('Down'), [false, true, false, false]); assert.deepEqual(r.fired, ['', 'P', 'R', '']);
    if (lost?.Keyboard) assert.match(r.problems[0]!, /Another program has the keyboard/);
  }
  const gone = go(node(), [kb(), kb([down()], [down()]), kb()]);
  assert.deepEqual(gone.fired, ['', 'P', 'R'], 'gone from what is down, without a change');
});
test('Enabled off: up with Released, and nothing is heard. On again while held: Down, no Pressed', () => {
  const on = [true, true, false, false, true, true], r = go(t => node({}, { Enabled: on[t / 10]! }), [kb(), kb([down()], [down()]), kb([down()]), kb([], [down(), up()]), kb([down()]), kb([], [up()])]);
  assert.deepEqual(r.of('Down'), [false, true, false, false, true, false]); assert.deepEqual(r.fired, ['', 'P', 'R', '', '', 'R']);
});
test('a name is a place; one character is that character, also when the Shift comes up first', () => {
  const french = go(node({ Key: 'a' }), [kb(), kb([down('KeyQ', 'a')], [down('KeyQ', 'a')]), kb([], [up('KeyQ', 'a')]), kb([down('KeyA', 'q')], [down('KeyA', 'q')])]);
  assert.deepEqual(french.fired, ['', 'P', 'R', '']);
  assert.deepEqual(go(node({ Key: 'KeyA' }), [kb(), kb([down('KeyQ', 'a')], [down('KeyQ', 'a')]), kb([down('KeyA', 'q')], [down('KeyA', 'q')])]).fired, ['', '', 'P']);
  assert.deepEqual(go(node({ Key: '?' }), [kb(), kb([down('Comma', '?')], [down('Comma', '?')]), kb([down('Comma', ',')]), kb([], [up('Comma', ',')])]).of('Down'), [false, true, true, false]);
  assert.deepEqual(go(node({ Key: '1' }), [kb(), kb([down('Digit1', '1'), down('Numpad1', '1')], [down('Digit1', '1'), down('Numpad1', '1')]), kb([down('Numpad1', '1')], [up('Digit1', '1')]), kb([], [up('Numpad1', '1')])]).fired, ['', 'P', '', 'R'], 'two keys with one character: up when both are');
});
test('a key that was not asked for does nothing; no key at all is said', () => {
  assert.deepEqual(go(node(), [kb(), kb([down('Enter', 'Enter')], [down('Enter', 'Enter')])]).fired, ['', '']);
  const r = go(node({ Key: '' }), [kb(), kb([down()], [down()])]); assert.deepEqual(r.of('Down'), [false, false]); assert.match(r.problems[0]!, /Which one/);
});
test('Value: a stick, also while it is not down; a tap still says how hard', () => {
  const pad = (value: number, isDown = false): KeyFacts => ({ Gamepad: { there: true, now: value ? [{ code: 'Stick 1 X', down: isDown, value }] : [] } });
  assert.deepEqual(go(node({ Source: 'Gamepad', Key: 'Stick 1 X' }), [pad(0), pad(-0.4), pad(-1, true)]).of('Value'), [0, -0.4, -1]);
  const note = (changes: KeyState[]): KeyFacts => ({ MIDI: { there: true, now: [], changes } });
  const r = go(node({ Source: 'MIDI', Key: 'Note 60' }), [note([]), note([{ code: 'Note 60', down: true, value: 0.7 }, { code: 'Note 60', down: false, value: 0 }]), note([])]);
  assert.deepEqual(r.of('Value'), [0, 0.7, 0]); assert.deepEqual(r.fired, ['', 'P R', '']);
});
test('a reader: each code is an event with it, the last one stays; off or lost it hears none', () => {
  const read = (codes: string[], there = true): KeyFacts => ({ Reader: { there, codes } }), reader = (i: Record<string, Value> = {}) => node({ Source: 'Reader' }, i);
  const r = go(reader(), [read([]), read(['AB12', 'AB12']), read([]), read(['x'], false), undefined, read(['CD'])]);
  assert.deepEqual(r.fired, ['', 'AB12 AB12', '', '', '', 'CD']); assert.deepEqual(r.of('Text'), ['', 'AB12', 'AB12', 'AB12', 'AB12', 'CD']); assert.deepEqual(r.problems, []);
  assert.deepEqual(go(reader({ Enabled: false }), [read(['AB'])]).fired, ['']);
  assert.deepEqual(KEY_NODE.pins!({ Source: 'Reader' }).out.map(p => p.name), ['Text', 'Read']); assert.deepEqual(KEY_NODE.pins!({ Source: 'Reader' }).set!.map(p => p.name), ['Source']);
  assert.deepEqual(KEY_NODE.pins!({ Source: 'MIDI' }).out.map(p => p.name), ['Down', 'Pressed', 'Released', 'Value']);
});

test('what a project asks for: the page, blocks and puck UIs; and whether there is a reader', () => {
  const part = (id: string, nodes: Record<string, GraphNode>) => ({ format: 1 as const, id, name: id, inputs: [], outputs: [], graph: { nodes, wires: [] } });
  const p = project({ a: node(), b: node(), c: node({ Key: '' }) }, '', { blocks: { x: part('x', { a: node({ Key: 'a' }), r: node({ Source: 'Reader', Key: 'F1' }) }) }, pucks: { y: part('y', { m: node({ Source: 'MIDI', Key: 'Note 60' }) }) } });
  const asked = keysAsked(p);
  assert.deepEqual(asked, { keys: { Keyboard: ['Space', 'a'], Gamepad: [], MIDI: ['Note 60'] }, reader: true });
  assert.equal(isAsked(asked, 'Keyboard', { code: 'KeyQ', char: 'A' }), true); assert.equal(isAsked(asked, 'Keyboard', { code: 'KeyB', char: 'b' }), false);
  assert.equal(keysAsked(project({ a: node() })).reader, false);
  assert.equal(keyMatches(' ', { code: 'Space', char: ' ' }), true); assert.equal(keyMatches('', { code: '', char: '' }), false);
});

test('somebody: a press, a code, a stick that moves by more than 0.15; not a tremble, a hold, or what goes up when the source is lost', () => {
  let marks = {};
  const used = (keys: KeyFacts | undefined) => { const r = keysUsed(keys, marks); marks = r.marks; return r.used; };
  const stick = (value: number, there = true): KeyFacts => ({ Gamepad: { there, changes: [{ code: 'Stick 1 X', down: false, value }] } });
  assert.deepEqual([0.1, -0.05, 0.12, 0.3, 0.35, 0.2, 0.4, 0.49].map(v => used(stick(v))), [false, false, false, true, false, false, false, true], 'slowly is a movement too');
  assert.equal(used(kb([down()], [down('Space', ' ', 0.1)])), true, 'a soft note is a press'); assert.equal(used(kb([down()])), false, 'held'); assert.equal(used(kb([down()], [down('Space', ' ', 0.1)])), false, 'repeated');
  assert.equal(used(kb([], [up()], { there: false })), false); assert.equal(used(undefined), false); assert.equal(used(kb()), false);
  assert.equal(used({ Reader: { there: true, codes: ['AB'] } }), true); assert.equal(used({ Reader: { there: false, codes: ['AB'] } }), false);
});
