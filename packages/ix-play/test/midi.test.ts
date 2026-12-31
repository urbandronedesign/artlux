// MIDI devices, made up: their messages as notes and controls, what is kept of them, and KeyIn with them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY_IN, keysAsked, readMidi } from '@artlux/ix-contracts';
import type { GraphNode, KeysAsked, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { registry } from '@artlux/ix-graph';
import { createKeyHearing, createMidiBank, MIDI_REFUSED, NO_MIDI, playFrame, startPlay } from '../src/index.ts';

test('a message is a note or a control, on every channel; a note struck with 0 is let go', () => {
  assert.deepEqual(readMidi([0x90, 60, 127]), { code: 'Note 60', down: true, value: 1 }); assert.deepEqual(readMidi([0x9f, 60, 127]), readMidi([0x90, 60, 127]));
  assert.deepEqual(readMidi([0x93, 60, 0]), { code: 'Note 60', down: false, value: 0 }); assert.deepEqual(readMidi([0x83, 60, 64]), { code: 'Note 60', down: false, value: 0 });
  assert.equal(readMidi([0xb0, 7, 63])!.down, false); assert.deepEqual(readMidi([0xb5, 7, 64]), { code: 'Control 7', down: true, value: 64 / 127 });
  for (const m of [[0xe0, 0, 64], [0xf8], [0xf0, 1, 2], [0x90, 60], null]) assert.equal(readMidi(m), undefined, JSON.stringify(m));
});
test('the bank: nothing before it knows, the last value stays, the first device counts, and what an unplugged one held goes', () => {
  const b = createMidiBank(); assert.equal(b.info(), undefined);
  b.connected([]); assert.deepEqual(b.info(), { there: false, wrong: NO_MIDI, quiet: true, now: [] });
  b.connected(['a', 'b']); assert.ok(b.message('a', [0xb0, 7, 10])); assert.equal(b.message('b', [0xb0, 7, 99]), undefined, 'the first one has it'); assert.ok(b.message('b', [0x90, 1, 99]));
  assert.equal(b.message('gone', [0x90, 2, 1]), undefined);
  assert.deepEqual(b.info()!.now.map(s => s.code), ['Control 7', 'Note 1']);
  b.connected(['b']); assert.deepEqual(b.info()!.now.map(s => s.code), ['Note 1']); assert.ok(b.message('b', [0xb0, 7, 99]), 'then the other one');
  b.connected(['a', 'b']); assert.equal(b.message('a', [0xb0, 7, 1]), undefined);
  b.message('b', [0x80, 1, 0]); b.message('b', [0xb0, 7, 0]); assert.deepEqual(b.info()!.now, [], 'at rest');
  b.refused(); assert.deepEqual(b.info(), { there: false, wrong: MIDI_REFUSED, now: [] }); b.reset(); assert.equal(b.info(), undefined);
});

const ASKS: KeysAsked = { keys: { Keyboard: [], Gamepad: [], MIDI: ['Note 60', 'Control 7'] }, reader: false, midi: true };
test('a visit: only what is asked for, a tap between two images, and on behind another program', () => {
  const h = createKeyHearing(() => ASKS), b = createMidiBank(); b.connected(['a']);
  const send = (...m: number[]) => { const s = b.message('a', m); if (s) h.midiPress(s); };
  const image = () => { h.midi(b.info()); return h.facts()!.MIDI!; };
  send(0x90, 61, 100); assert.deepEqual(image(), { there: true, now: [] }); const rest = h.facts(); send(0x90, 62, 100); h.midi(b.info()); assert.equal(h.facts(), rest, 'what nobody asks for');
  send(0x90, 60, 100); send(0x80, 60, 0); assert.deepEqual(image().changes!.map(c => c.down), [true, false]); assert.equal(image().changes, undefined, 'once');
  for (const v of [10, 20, 30]) send(0xb0, 7, v); assert.deepEqual(image().changes!.map(c => c.value), [30 / 127], 'a knob that turns says its last value');
  h.away(true); send(0x90, 60, 100); const f = image(); assert.equal(f.there, true); assert.equal(f.changes!.length, 1); assert.equal(h.facts()!.Keyboard!.there, false);
  h.away(false); assert.deepEqual(image().now!.map(s => s.code).sort(), ['Control 7', 'Note 60']);
  b.connected([]); assert.deepEqual(image(), { there: false, wrong: NO_MIDI, quiet: true });
  b.connected(['a']); image(); send(0x90, 60, 100); b.connected([]); image(); b.connected(['a']); assert.equal(image().changes, undefined, 'what a device said before it went is not said later');
});
test('a node with no key yet asks for the devices, and no other project does', () => {
  const p: Project = autumn(); assert.equal(keysAsked(p).midi, undefined);
  p.root.nodes.k = { use: KEY_IN, set: { Source: 'MIDI' }, at: [0, 0] }; assert.equal(keysAsked(p).midi, true);
});
test('KeyIn with MIDI: how hard a note is struck, a knob that keeps its place, all let go when it is unplugged', () => {
  const node = (Key: string): GraphNode => ({ use: KEY_IN, set: { Source: 'MIDI', Key }, at: [0, 0] });
  const base = autumn(), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, n: node('note 60'), c: node('Control 7') } } };
  const h = createKeyHearing(() => keysAsked(p)), b = createMidiBank(); b.connected(['a']);
  let t = 0, { play, out } = startPlay(p, 0, { registry });
  const go = (...messages: number[][]) => { for (const m of messages) { const s = b.message('a', m); if (s) h.midiPress(s); } h.midi(b.info()); ({ play, out } = playFrame(play, { t: t += 20, touch: [], hands: [], keys: h.facts()! })); return out; };
  go();
  let o = go([0x90, 60, 64], [0xb0, 7, 32]);
  assert.equal(o.values['0/n']!.Down, true); assert.equal(o.values['0/n']!.Value, 64 / 127); assert.equal(o.values['0/c']!.Down, false); assert.equal(o.values['0/c']!.Value, 32 / 127); assert.deepEqual(o.fired.map(f => `${f.node} ${f.pin}`), ['n Pressed']);
  assert.equal(go().values['0/c']!.Value, 32 / 127);
  b.connected([]); o = go(); assert.equal(o.values['0/n']!.Down, false); assert.equal(o.values['0/c']!.Value, 0); assert.deepEqual(o.fired.map(f => f.pin), ['Released']);
  b.connected(['a']); o = go([0x90, 60, 127], [0x80, 60, 0]); assert.deepEqual(o.fired.map(f => f.pin), ['Pressed', 'Released']);
});
