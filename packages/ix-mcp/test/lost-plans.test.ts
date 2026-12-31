// Places where a good plan was lost: a switch into a word of an Automata, a new channel that no node may write, a ready block offered as one that a
// state plays, events that nobody knows how to hear, an area in other letters. Each case, and its nearest neighbour that stays as it was.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project, Room } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { blockNames } from '../src/library.ts';
import { INSTRUCTIONS } from '../src/index.ts';
import { Desk, empty } from './help.ts';

const ROOM = JSON.parse(readFileSync(new URL('../../../examples/interactive-floor/room.json', import.meta.url), 'utf8')) as Room;
const room = (): Project => ({ ...empty(), room: structuredClone(ROOM) });
const logic = (...words: string[]) => ({ do: 'addNode', id: 'logic', node: { use: 'automata', machine: { first: 'day', states: { day: { name: 'Day' }, night: { name: 'Night' } }, arrows: words.map((word, i) => ({ id: `a${i}`, from: i % 2 ? 'night' : 'day', to: i % 2 ? 'day' : 'night', when: { word } })) } } });
const wires = (p: Project) => p.root.wires.map(w => `${w.from.join('.')}>${w.to.join('.')}`).sort();
const faults = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error');
const ZONE = { do: 'addNode', id: 'zone', use: 'artlux/trigger-zone@1' };
const thresholds = (p: Project) => Object.keys(p.root.nodes).filter(k => p.root.nodes[k]!.use === 'artlux/threshold@1');

test('a switch into a word of an Automata: a Threshold between them, one for each switch', async () => {
  const d = new Desk(room()), t = await d.edit([ZONE, logic('empty', 'quiet'), { do: 'connect', from: 'zone.Long Empty', to: 'logic.empty' }]);
  assert.match(t, /Taken as zone\."Long Empty" > zone-empty\.Value and zone-empty\."Goes Above" > logic\.empty/);
  assert.deepEqual(wires(d.now), ['zone-empty.Goes Above>logic.empty', 'zone.Long Empty>zone-empty.Value']);
  assert.deepEqual(faults(d.now), []);
  // The second word hangs on the same node, and the same wire once more brings nothing.
  assert.match(await d.edit([{ do: 'connect', from: 'zone.Long Empty', to: 'logic.quiet' }]), /this Threshold, which is there,/);
  assert.deepEqual(thresholds(d.now), ['zone-empty']); assert.equal(d.now.root.wires.length, 3);
  assert.match(await d.edit([{ do: 'connect', from: 'zone.Long Empty', to: 'logic.quiet' }]), /change nothing/);
  // To cut what was asked for cuts the wire that was made of it.
  await d.edit([{ do: 'disconnect', from: 'zone.Long Empty', to: 'logic.quiet' }]);
  assert.deepEqual(wires(d.now), ['zone-empty.Goes Above>logic.empty', 'zone.Long Empty>zone-empty.Value']);
  // Undo takes all of it back.
  const one = new Desk(room()); await one.edit([ZONE, logic('empty')]); const was = one.now;
  await one.edit([{ do: 'connect', from: 'zone.Stays', to: 'logic.empty' }, { do: 'setSetting', id: 'zone-empty', name: 'Margin', value: 0 }].slice(0, 1)); await one.ok('undo'); assert.equal(one.now, was);
});

test('later edits of the same list may speak of the node, and the arrow may come behind the wire', async () => {
  const d = new Desk(room());
  await d.edit([ZONE, logic(), { do: 'connect', from: 'zone.Stays', to: 'logic.go' }, { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'g', from: 'day', to: 'night', when: { word: 'go' } } }, { do: 'renameNode', id: 'zone-go', name: 'Somebody stays' }]);
  assert.equal(d.now.root.nodes['zone-go']!.name, 'Somebody stays');
  assert.ok(wires(d.now).includes('zone-go.Goes Above>logic.go'));
});

test('a switch into another input for an event stays refused, with the node and its two wires', async () => {
  const d = new Desk(room()), t = await d.noEdit([ZONE, { do: 'addNode', id: 'bell', use: 'artlux/audio-player@1' }, { do: 'connect', from: 'zone.Inside', to: 'bell.Play' }]);
  const said = /An event fires when a switch goes on through a Threshold: (\{[^}]*\}), then (\{[^}]*\}) and (\{[^}]*\})\./.exec(t)!;
  assert.ok(said, t);
  // What it says works as it is written.
  await d.edit([ZONE, { do: 'addNode', id: 'bell', use: 'artlux/audio-player@1' }, ...said.slice(1).map(x => JSON.parse(x) as object)]);
  assert.ok(wires(d.now).includes('zone-inside.Goes Above>bell.Play'));
  // A number into a word stays refused, and nothing is made of it.
  const no = await d.noEdit([logic('empty'), { do: 'connect', from: 'zone.Count', to: 'logic.empty' }]);
  assert.match(no, /gives a number; "empty" of/); assert.doesNotMatch(no, /Threshold/);
});

const channel = (more: object = {}) => ({ do: 'setChannel', id: 'here', channel: { name: 'here', kind: 'switch', start: false, ...more } });
const writer = [ZONE, { do: 'addNode', id: 'keep', node: { use: 'artlux/channel@1', set: { Channel: 'here' } } }, { do: 'connect', from: 'zone.Inside', to: 'keep.Value' }];

test('a new channel that a node writes and that does not say who writes it: nodes may', async () => {
  const d = new Desk(room()), t = await d.edit([channel(), ...writer]);
  assert.match(t, /Taken as "write": "all" for the channel here: a node writes into it\./);
  assert.equal(d.now.channels.here!.write, 'all'); assert.doesNotMatch(t, /writes nothing/);
  // Only read: it stays for the logic.
  const read = new Desk(room()), r = await read.edit([channel(), writer[1]!]);
  assert.equal(read.now.channels.here!.write, 'logic'); assert.doesNotMatch(r, /Taken as/);
  // What was said stays, and the warning names the edit that changes it.
  const said = new Desk(room()), s = await said.edit([channel({ write: 'logic' }), ...writer]);
  assert.equal(said.now.channels.here!.write, 'logic'); assert.doesNotMatch(s, /Taken as/);
  const fix = /writes nothing: only the logic may change "here"\. To let it be written: (\{.*\}\})/.exec(s)!; assert.ok(fix, s);
  await said.edit([JSON.parse(fix[1]!)]); assert.equal(said.now.channels.here!.write, 'all');
  // An old channel is not changed: the warning names the edit.
  const old = new Desk(room()); await old.edit([channel()]); const o = await old.edit(writer);
  assert.equal(old.now.channels.here!.write, 'logic'); assert.match(o, /To let it be written: \{"do":"setChannel","id":"here"/);
  assert.match(await old.ok('check'), /To let it be written: \{"do":"setChannel"/);
});

const addOf = async (d: Desk, name: string): Promise<{ play?: boolean }> => {
  const t = await d.ok('find', { words: `building block ${name}` }), m = new RegExp(`\\{"do":"addBlock","name":"${name}"[^\\n]*`).exec(t)!; assert.ok(m, t);
  return { play: m[0].includes('"play":true') };
};

test('a ready block that ends by itself is offered for a state, one that stands always is not', async () => {
  const d = new Desk(room());
  for (const name of ['Large Buttons for a Wall', 'Model Viewer', 'How Many Are Here']) assert.equal((await addOf(d, name)).play, false, name);
  for (const name of ['Film', 'Title', 'Quiz', 'Attract']) assert.equal((await addOf(d, name)).play, true, name);
  assert.ok(blockNames().includes('Large Buttons for a Wall'));
});

const BUTTONS = { do: 'addBlock', id: 'buttons', name: 'Large Buttons for a Wall' };

test('after addBlock one real wire from its events to the logic', async () => {
  const d = new Desk(room()); await d.edit([logic('day', 'night')]);
  const t = await d.edit([BUTTONS]), one = /Such as (\{"do":"connect"[^}]*\})\. To show it: (\{"do":"connect"[^}]*\})\./.exec(t)!;
  assert.ok(one, t); assert.match(one[1]!, /"from":"buttons\.Button 1","to":"logic\.day"/);
  await d.edit([JSON.parse(one[1]!), JSON.parse(one[2]!)]); assert.deepEqual(faults(d.now), []);
  assert.ok(wires(d.now).includes('buttons.Button 1>logic.day'));
  // A word that nothing brings yet is taken first.
  const two = new Desk(room()); await two.edit([logic('day', 'night'), ZONE, { do: 'connect', from: 'zone.Comes', to: 'logic.day' }]);
  assert.match(await two.edit([BUTTONS]), /"to":"logic\.night"/);
  // No word at all: an arrow first, then the wire. Both work.
  const none = new Desk(room()); await none.edit([logic()]);
  assert.match(await none.edit([BUTTONS]), /No arrow of logic waits for a word yet/);
  // Without an Automata, or for a block without events: not a word about it.
  assert.doesNotMatch(await new Desk(room()).edit([BUTTONS]), /gives the events/);
  const card = new Desk(room()); await card.edit([logic('day')]); assert.doesNotMatch(await card.edit([{ do: 'addBlock', name: 'Card' }]), /gives the events|Such as \{"do":"connect"/);
});

test('played by a state: its events come out of the Automata, and the wire that is said works', async () => {
  const d = new Desk(room()); await d.edit([logic('day')]);
  const t = await d.edit([{ ...BUTTONS, play: true }]), one = /An arrow hears one through a wire: (\{"do":"connect"[^}]*\})\./.exec(t)!;
  assert.match(t, /buttons is played by a state, so it is seen only in that state, and it never says finished/); assert.ok(one, t);
  await d.edit([JSON.parse(one[1]!)]); assert.ok(wires(d.now).includes('logic.Button 1>logic.day'), wires(d.now).join()); assert.deepEqual(faults(d.now), []);
  // No word yet: the arrow first. One that calls people is the rest of a story.
  assert.match(await new Desk(room()).edit([{ do: 'addBlock', name: 'Attract', play: true }]), /add one with "when": \{"word": "go"\}, then \{"do":"connect","from":"logic\.Start","to":"logic\.go"\}/);
  // One without events of its own: nothing to say.
  for (const name of ['Title', 'Quiz']) assert.doesNotMatch(await new Desk(room()).edit([{ do: 'addBlock', name, play: true }]), /is played by a state/);
});

test('Where in other letters, or by its id, is the name of the area', async () => {
  const [id, floor] = Object.entries(ROOM.areas!).find(([, a]) => a.kind === 'people')!;
  for (const said of [floor.name.toLowerCase(), floor.name.toUpperCase(), id]) {
    if (said === floor.name) continue;
    const d = new Desk(room()), t = await d.edit([{ do: 'addNode', id: 'zone', node: { use: ZONE.use, set: { Where: said } } }]);
    assert.equal(d.now.root.nodes.zone!.set!.Where, floor.name, said); assert.ok(t.includes(`Taken as "${floor.name}"`), t);
    await d.edit([{ do: 'setSetting', id: 'zone', name: 'Where', value: '' }]);
    await d.edit([{ do: 'setSetting', id: 'zone', name: 'Where', value: said }]); assert.equal(d.now.root.nodes.zone!.set!.Where, floor.name, said);
  }
  // Another word stays as it was written, with the warning; the name itself says nothing.
  const d = new Desk(room()), t = await d.edit([{ do: 'addNode', id: 'zone', use: ZONE.use, set: { Where: 'garden' } }]);
  assert.equal(d.now.root.nodes.zone!.set!.Where, 'garden'); assert.doesNotMatch(t, /Taken as/); assert.match(t, /the room has no area of that name/);
  assert.doesNotMatch(await new Desk(room()).edit([{ do: 'addNode', id: 'zone', use: ZONE.use, set: { Where: floor.name } }]), /Taken as/);
});

test('the units of code and the two sorts of a channel are said', async () => {
  const d = new Desk(room());
  const code = 'export default function make({ THREE }) { return { layer() { const group = new THREE.Group(); return { group }; } }; }';
  assert.match(await d.ok('write_code', { name: 'Dot', why: 'x', code }), /units of the picture: 0, 0 in the middle, 1000 high, y down/);
  // A change of a node that is there does not say it again.
  assert.doesNotMatch(await d.ok('write_code', { node: 'root/dot', why: 'x', code: `${code}\n// once more` }), /units of the picture/);
  assert.match(await d.ok('find', { words: 'setChannel' }), /"table" \(one for the piece\)\|"puck" \(one per puck\)/);
  assert.ok(INSTRUCTIONS.length < 2400);
});

test('by hand: two buttons on the wall switch a state each, and a zone whose Long Empty leads home', async () => {
  const d = new Desk(room());
  await d.edit([logic('day', 'night')]);
  await d.edit([BUTTONS]);
  await d.edit([{ do: 'connect', from: 'buttons.Button 1', to: 'logic.day' }, { do: 'connect', from: 'buttons.Button 2', to: 'logic.night' }, { do: 'connect', from: 'buttons.Wall', to: 'wall.Picture' }]);
  assert.deepEqual(faults(d.now), []); assert.ok(wires(d.now).includes('buttons.Button 2>logic.night'));
  const home = new Desk(room()); await home.edit([logic('here', 'empty')]);
  await home.edit([ZONE, { do: 'connect', from: 'zone.Comes', to: 'logic.here' }, { do: 'connect', from: 'zone.Long Empty', to: 'logic.empty' }]);
  assert.deepEqual(faults(home.now), []);
  const t = await home.ok('simulate', { script: [{ person: 'ana', at: [0, 0] }, { wait: 2 }, { look: true }, { take: 'ana' }, { wait: 90 }, { look: true }] });
  // Night while somebody is there, and home again 5 s after the last one left (about 7 s into the visit).
  assert.match(t, /root\/logic is in day "Day" for 8\d/, t);
});
