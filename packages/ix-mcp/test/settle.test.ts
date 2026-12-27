// What an edit is taken for when it is not written as it should be. Each form has the plain edits it stands for, and a neighbour that could be two things: that one is refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { createTools } from '../src/tools.ts';
import { prepare } from '../src/edit.ts';
import { blockNames } from '../src/library.ts';
import { empty } from './help.ts';

const M = { graph: 'root', node: 'logic' }, IN = { ...M, inside: ['both'] };
const start = (): Project => prepare({ ...empty(), room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, strip: { kind: 'strip', name: 'Strip', count: 120, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } } } as unknown as Project['room'] }, [
  { do: 'setChannel', id: 'score', channel: { name: 'game/score', kind: 'number', start: 0, min: 0, max: 9, of: 'table', write: 'logic' } }, { do: 'setChannel', id: 'on', channel: { name: 'game/on', kind: 'switch', start: false, of: 'table', write: 'logic' } },
  { do: 'addPart', as: 'block', part: { id: 'sun', name: 'Sun', outputs: [{ name: 'Wall', kind: 'picture' }] } }, { do: 'addNode', id: 'day', use: 'block:sun' },
  { do: 'addNode', id: 'lfo', use: 'artlux/lfo@1' }, { do: 'addNode', id: 'place', use: 'artlux/transform-3d@1' }, { do: 'addNode', id: 'box', use: 'artlux/box@1' }, { do: 'addNode', id: 'words', use: 'artlux/text-2d@1' }, { do: 'addNode', id: 'puck', use: 'artlux/puck@1', set: { Which: '1' } },
  { do: 'addNode', id: 'logic', use: 'automata', machine: { first: 'rest', states: { rest: { name: 'Rest' }, both: { name: 'Both', inside: { first: 'one', states: { one: { name: 'One' }, two: { name: 'Two' } }, arrows: [{ id: 'b1', from: 'one', to: 'two', when: { after: 1000 } }] } } }, arrows: [{ id: 'a1', from: 'rest', to: 'both', when: { word: 'go' } }] } },
  { do: 'addNode', id: 'other', use: 'automata', machine: { first: 'x', states: { x: {}, y: {} }, arrows: [] } },
  { do: 'connect', from: 'lfo.Wave', to: 'box.Size X' }, { do: 'connect', from: 'puck.Placed', to: 'logic.go' }]).project;
const plain = (p: Project) => JSON.stringify(p, (k, v: unknown) => (k === 'at' ? undefined : v)), take = (e: unknown[]) => prepare(start(), e);

const SAME: [string, unknown[], unknown[], RegExp?][] = [
  ['a wire before the arrow with its word', [{ do: 'connect', from: 'puck.Lifted', to: 'logic.up' }, { do: 'addArrow', machine: M, arrow: { id: 'a2', from: 'both', to: 'rest', when: { word: 'up' } } }], [{ do: 'addArrow', machine: M, arrow: { id: 'a2', from: 'both', to: 'rest', when: { word: 'up' } } }, { do: 'connect', from: 'puck.Lifted', to: 'logic.up' }]],
  ['a state of the level inside', [{ do: 'changeState', machine: M, id: 'two', change: { name: 'Second' } }], [{ do: 'changeState', machine: IN, id: 'two', change: { name: 'Second' } }]],
  ['an arrow of the level inside', [{ do: 'removeArrow', machine: M, id: 'b1' }], [{ do: 'removeArrow', machine: IN, id: 'b1' }]],
  ['a new arrow between two states inside', [{ do: 'addArrow', machine: M, arrow: { id: 'b2', from: 'two', to: 'one', when: { after: 5 } } }], [{ do: 'addArrow', machine: IN, arrow: { id: 'b2', from: 'two', to: 'one', when: { after: 5 } } }]],
  ['a changed arrow that is not there, but whole', [{ do: 'changeArrow', machine: M, id: 'a9', change: { from: 'both', to: 'rest', when: { after: 9 } } }], [{ do: 'addArrow', machine: M, arrow: { id: 'a9', from: 'both', to: 'rest', when: { after: 9 } } }], /no arrow "?a9"?, so it is a new one/],
  ['arrows written in their state', [{ do: 'addState', machine: M, id: 'end', state: { name: 'End', arrows: [{ id: 'a3', to: 'rest', when: { after: 9 } }] } }], [{ do: 'addState', machine: M, id: 'end', state: { name: 'End' } }, { do: 'addArrow', machine: M, arrow: { id: 'a3', from: 'end', to: 'rest', when: { after: 9 } } }]],
  ['taken away already', [{ do: 'removeNode', id: 'nobody' }, { do: 'removeState', machine: M, id: 'gone' }, { do: 'removeArrow', machine: M, id: 'a77' }, { do: 'disconnect', from: 'lfo.Phase', to: 'words.Size' }, { do: 'removeNode', id: 'words' }], [{ do: 'removeNode', id: 'words' }], /nothing had to be removed/],
  ['a state written as look says it', [{ do: 'removeNode', id: 'logic/both/two' }], [{ do: 'removeState', machine: IN, id: 'two' }]],
  ['made once more, the same', [{ do: 'addNode', id: 'lfo', use: 'artlux/lfo@1' }, { do: 'renameNode', id: 'lfo', name: 'Slow' }], [{ do: 'renameNode', id: 'lfo', name: 'Slow' }], /was there already, just like this/],
  ['cut by one end', [{ do: 'disconnect', to: 'box.Size X' }], [{ do: 'disconnect', from: 'lfo.Wave', to: 'box.Size X' }]],
  ['cut without the pins', [{ do: 'disconnect', from: 'lfo', to: 'box' }], [{ do: 'disconnect', from: 'lfo.Wave', to: 'box.Size X' }]],
  ['a wire that goes to the only pin that takes it', [{ do: 'connect', from: 'place.Transform', to: 'box' }], [{ do: 'connect', from: 'place.Transform', to: 'box.Transform' }]],
  ['a node in the place of a value', [{ do: 'addNode', id: 'ball', use: 'artlux/sphere@1', in: { Transform: { node: 'place' }, Radius: 'lfo.Wave' } }], [{ do: 'addNode', id: 'ball', use: 'artlux/sphere@1' }, { do: 'connect', from: 'place.Transform', to: 'ball.Transform' }, { do: 'connect', from: 'lfo.Wave', to: 'ball.Radius' }]],
  ['a wire from a channel', [{ do: 'connect', from: 'channel:score', to: 'lfo.Speed' }], [{ do: 'setInput', id: 'lfo', name: 'Speed', input: { channel: 'score' } }]],
  ['no id, and one with a space', [{ do: 'addNode', use: 'artlux/lfo@1', name: 'Slow Wave' }, { do: 'addNode', id: 'my box', use: 'artlux/box@1' }], [{ do: 'addNode', id: 'slow-wave', use: 'artlux/lfo@1', name: 'Slow Wave' }, { do: 'addNode', id: 'my-box', use: 'artlux/box@1' }]],
  ['a choice in other words', [{ do: 'addNode', id: 'p2', use: 'artlux/puck@1', set: { Which: 'Puck 2' } }], [{ do: 'addNode', id: 'p2', use: 'artlux/puck@1', set: { Which: '2' } }]],
  ['not of one comparison, and a switch above true', [{ do: 'changeArrow', machine: M, id: 'a1', change: { if: { all: [{ not: { channel: 'score', op: 'is', value: 3 } }, { channel: 'on', op: 'above', value: true }] } } }], [{ do: 'changeArrow', machine: M, id: 'a1', change: { if: { all: [{ channel: 'score', op: 'not', value: 3 }, { channel: 'on', op: 'is', value: true }] } } }]],
  ['an Automata without its use, with its place in it', [{ do: 'addNode', id: 'b', machine: { graph: 'root', node: 'b', first: 'x', states: { x: {}, y: {} }, arrows: [{ id: 'q', from: 'x', to: 'y', when: { after: 5 }, if: null }] } }], [{ do: 'addNode', id: 'b', use: 'automata', machine: { first: 'x', states: { x: {}, y: {} }, arrows: [{ id: 'q', from: 'x', to: 'y', when: { after: 5 } }] } }]],
  ['an arrow without its Automata, where one has both states', [{ do: 'addArrow', arrow: { id: 'q', from: 'x', to: 'y', when: { after: 5 } } }], [{ do: 'addArrow', machine: { graph: 'root', node: 'other' }, arrow: { id: 'q', from: 'x', to: 'y', when: { after: 5 } } }]],
  ['a state that plays a block by its part', [{ do: 'changeState', machine: M, id: 'rest', change: { play: 'block:sun' } }], [{ do: 'changeState', machine: M, id: 'rest', change: { play: 'day' } }]],
  ['one thing of an output', [{ do: 'setOutput', id: 'strip', output: { count: 60 } }], [{ do: 'setOutput', id: 'strip', output: { ...start().room.outputs.strip, count: 60 } }]],
  ['who writes a channel, by the name of the Automata', [{ do: 'setChannel', id: 'n', channel: { name: 'a/n', kind: 'number', start: 0, of: 'all', write: 'logic' } }, { do: 'setChannel', id: 'k', channel: { name: 'a/k', kind: 'number', start: 0, of: 'table', write: 'other' } }], [{ do: 'setChannel', id: 'n', channel: { name: 'a/n', kind: 'number', start: 0, of: 'table', write: 'logic' } }, { do: 'setChannel', id: 'k', channel: { name: 'a/k', kind: 'number', start: 0, of: 'table', write: 'logic' } }]],
];
for (const [name, given, meant, says] of SAME) test(`taken: ${name}`, () => { const r = take(given); assert.equal(plain(r.project), plain(take(meant).project)); if (says) assert.match(r.said.join('\n'), says); });

const REFUSED: [string, unknown[], RegExp][] = [
  ['a wire to a word that no arrow of the list has', [{ do: 'connect', from: 'puck.Lifted', to: 'logic.up' }], /add an arrow with that word first/],
  ['a near name is a slip, not something that is gone', [{ do: 'removeNode', id: 'wrds' }], /Do you mean words/], ['the same for a state', [{ do: 'removeState', machine: M, id: 'bothh' }], /Do you mean both/],
  ['a changed arrow that is not there, and not whole', [{ do: 'changeArrow', machine: M, id: 'a9', change: { when: { after: 9 } } }], /There is no arrow "a9"/],
  ['the same id for another thing', [{ do: 'addNode', id: 'lfo', use: 'artlux/box@1' }], /lfo is there: artlux\/lfo@1[^]*another id/], ['the same id with other values', [{ do: 'addNode', id: 'lfo', use: 'artlux/lfo@1', in: { Speed: 3 } }], /"do":"setInput"[^]*"Speed"/],
  ['a wire that is not there, beside one between the same two', [{ do: 'disconnect', from: 'lfo.Wave', to: 'box.Size Y' }], /Size X/],
  ['a wire end that could be three pins', [{ do: 'connect', from: 'lfo.Wave', to: 'box' }], /Size X[^]*Size Y/],
  ['an arrow without its Automata, whose states none has', [{ do: 'addArrow', arrow: { from: 'x', to: 'rest', when: { after: 5 } } }], /./],
  ['not of several', [{ do: 'changeArrow', machine: M, id: 'a1', change: { if: { all: [{ not: { all: [{ channel: 'score', op: 'is', value: 3 }, { channel: 'on', op: 'is', value: true }] } }] } } }], /if/],
  ['another kind for an output that is there', [{ do: 'setOutput', id: 'strip', output: { kind: 'screen' } }], /./],
  ['a file for a pin that takes no file', [{ do: 'setInput', id: 'lfo', name: 'Speed', input: 'assets/hills.jpg' }], /number/],
];
for (const [name, given, says] of REFUSED) test(`refused: ${name}`, () => { assert.throws(() => take(given), says); });

test('what is only taken away and is not there: the call says so, and nothing is counted as done', async () => {
  let p = start(); const tools = createTools({ project: () => p, apply: () => { p = structuredClone(p); return { ok: true, id: '1' }; } } as never), r = await tools.call('edit', { rev: /rev (\w+)/.exec((await tools.call('look', {})).text)![1], why: 'x', edits: [{ do: 'removeNode', id: 'nobody' }] });
  assert.ok(r.isError); assert.match(r.text, /There was no node nobody[^]*Nothing was changed/);
});

// The talk of the app: a proposal that grows.
const talk = () => { const p = autumn(), sent: unknown[][] = []; return { sent, tools: createTools({ project: () => p, adds: () => true, decided: () => 'waiting', propose: (e: unknown[]) => { sent.push(e); return { ok: true, id: `p${sent.length}` }; } } as never) }; };
test('what was only tried comes first when the next edit speaks of it, and never when it does not', async () => {
  const t = talk(), tried = [{ do: 'addNode', id: 'slow', use: 'artlux/lfo@1' }, { do: 'addNode', id: 'spare', use: 'artlux/lfo@1' }];
  await t.tools.call('simulate', { script: [{ wait: 1 }], edits: tried });
  const no = await t.tools.call('edit', { why: 'x', edits: [{ do: 'renameNode', id: 'nobody', name: 'N' }] }); assert.ok(no.isError, no.text); assert.equal(t.sent.length, 0);
  const yes = await t.tools.call('edit', { why: 'x', edits: [{ do: 'setInput', id: 'slow', name: 'Speed', input: 3 }] }); assert.ok(!yes.isError, yes.text); assert.match(yes.text, /only tried with see or simulate/); assert.match(JSON.stringify(t.sent[0]), /"slow"[^]*"spare"[^]*"Speed"/);
});
test('simulate: a move with values is a move, then a look; an empty list asks for nothing', async () => {
  const t = talk(), r = await t.tools.call('simulate', { script: [{ wait: 1, values: ['root/dunes'] }, { wait: 1, values: [] }] }); assert.ok(!r.isError, r.text);
  assert.ok((await t.tools.call('simulate', { script: [{ set: 'hour', values: ['root/dunes'] }] })).isError);
});

test('a building block is filled in the edit that brings it: text, value, picture, film, wire', () => {
  const name = blockNames().find(n => n === 'Slides')!, r = take([{ do: 'addBlock', name, play: 'logic', in: { 'Picture 1': 'assets/hills.jpg', 'picture 2': 'assets/hills.jpg', 'Picture 3': 'assets/waves.mp4', 'Words 1': 'Birds', 'How many': 3 } }]), n = r.project.root.nodes, w = r.project.root.wires;
  const id = Object.keys(n).find(k => n[k]!.use === 'block:slides')!, from = (pin: string) => { const x = w.find(y => y.to[0] === id && y.to[1] === pin)!; return n[x.from[0]]!; };
  assert.deepEqual([n[id]!.in!['Words 1'], n[id]!.in!['How many']], [{ value: 'Birds' }, { value: 3 }]);
  assert.equal(from('Picture 1'), from('Picture 2')); assert.equal(from('Picture 1').set!.File, 'assets/hills.jpg'); assert.equal(from('Picture 3').use, 'artlux/timeline@1');
  assert.match(r.made.join('\n'), /Not filled yet: "Picture 4" picture[^]*"Words 2" text[^]*"do":"setInput"/); assert.doesNotMatch(r.made.join('\n'), /"Words 1" text/);
  assert.throws(() => take([{ do: 'addBlock', name, in: { Song: 'x' } }]), /has no input "Song"\. Its inputs: "Picture 1" picture/); assert.throws(() => take([{ do: 'addBlock', name, in: { 'How many': 'many' } }]), /number/); assert.throws(() => take([{ do: 'addBlock', name, in: { 'Words 1': 'assets/x.jpg', 'Picture 1': 'assets/x.txt' } }]), /./);
});
test('a wish is built from nodes: finished blocks stand behind them, and first only for who asks for one', async () => {
  const p = empty(), t = createTools({ project: () => p, propose: () => ({ ok: true, id: '1' }) } as never), find = async (words: string, max = 3) => (await t.call('find', { words, max })).text, kinds = (s: string) => s.split('\n').filter(l => /^\S.*\[.*\] /.test(l)).map(l => l.startsWith('building block '));
  for (const w of ['add a quiz', 'film with a title', 'slides one after the other', 'menu', 'text on a screen']) { const l = kinds(await find(w)); assert.ok(l.length && !l.includes(true), w); }
  for (const name of blockNames()) assert.ok((await find(`building block ${name}`)).includes(`building block  ${name} `), name);
  for (const name of ['Streams between names', 'light on the partners', 'Tap a thing', 'Point at it']) assert.match(await find(name), new RegExp(`^building block  ${name} `, 'i'), name);
  const all = await find('finished building blocks'); for (const name of blockNames()) assert.ok(all.includes(`\n${name}: `), name);
  assert.doesNotMatch((await t.call('look', {})).text, /building block/); assert.match((await t.call('find', { words: 'addBlock' })).text, /Example: \{"do":"addBlock"/);
});
test('look at a finished block that is not in the piece tells what it takes; at one that nobody has, it is refused', async () => {
  const p = empty(), t = createTools({ project: () => p, propose: () => ({ ok: true, id: '1' }) } as never), name = blockNames()[0]!, r = await t.call('look', { at: [`block:${name.toLowerCase().replaceAll(' ', '-')}`] });
  assert.ok(!r.isError, r.text); assert.match(r.text, /not in the piece yet[^]*its inputs:[^]*"do":"addBlock"/); assert.ok((await t.call('look', { at: ['block:rocket'] })).isError);
});
test('a new output is complete without an id, a channel and an address, and a new node takes the one that is free', () => {
  const l = [{ do: 'renamePiece', name: 'Harbour' }, { do: 'setOutput', output: { kind: 'strip', name: 'Lamp', count: 60 } }, { do: 'setOutput', output: { kind: 'strip', name: 'Edge Two', count: 30 } }], p = take(l).project.room.outputs, all = [p.strip, p.lamp, p['edge-two']] as { universe: number; host: string }[];
  assert.equal(new Set(all.map(o => o.universe)).size, 3); assert.equal(all[1]!.host, '127.0.0.1');
  const led = { do: 'addNode', use: 'artlux/led-strip@1' }, two = take([{ ...led, id: 'a', set: { Output: 'strip' } }, l[1], { ...led, id: 'b' }]); assert.equal(two.project.root.nodes.b!.set!.Output, 'lamp'); assert.match(two.made.join('\n'), /b shows on lamp/);
  // Two are free: which one is not known. An address of its own is for the author.
  assert.equal(take([l[1], { ...led, id: 'b' }]).project.root.nodes.b!.set?.Output, undefined); assert.throws(() => take([{ ...l[1], output: { kind: 'strip', name: 'Lamp', count: 60, host: '192.0.2.1' } }]), /127\.0\.0\.1/);
  // What is left out keeps its place: the refusal names the right edit.
  assert.throws(() => take([l[0], { do: 'setInput', id: 'lfo', name: 'Speed', input: 2 }, { do: 'addNode', id: 'z', use: 'artlux/rocket@1' }]), /Edit 3 of 3/);
});
test('two strips on the same channels: the new one moves, the one that is there never; a screen does not become a strip', () => {
  const strip = (id: string, more: object) => ({ do: 'setOutput', id, output: { kind: 'strip', name: id, count: 60, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet', ...more } }), was = start().room.outputs.strip as { universe: number; channel: number };
  const one = take([strip('lamp', { universe: was.universe, channel: was.channel })]), o = one.project.room.outputs; assert.deepEqual(o.strip, was); assert.equal((o.lamp as typeof was).universe, was.universe + 1); assert.match(one.made.join('\n'), /"lamp" got a universe of its own/);
  // Beside the other one there is room: it stays where it was put.
  const two = take([strip('a', { universe: 7 }), strip('b', { universe: 7, channel: 181 })]); assert.equal((two.project.room.outputs.b as typeof was).channel, 181); assert.doesNotMatch(two.made.join('\n'), /universe of its own/);
  for (const output of [{ kind: 'strip', name: 'Edge', count: 60 }, { count: 60 }]) assert.throws(() => take([{ do: 'setOutput', id: 'wall', output }]), /"wall" is a screen, and stays one\. Make another one: \{"do":"setOutput","output":\{"kind":"strip"/);
});
test('makeBlock waits for its nodes, and not longer than until the block is spoken of', () => {
  const r = take([{ do: 'makeBlock', name: 'Page', nodes: ['words'], play: false }, { do: 'addPin', as: 'block', id: 'page', side: 'in', name: 'Say', kind: 'text' }, { do: 'connect', graph: 'block:page', from: 'in.Say', to: 'words.Text' }]);
  assert.ok(r.project.blocks.page!.graph.wires.some(w => w.to[0] === 'words' && w.to[1] === 'Text'));
});
test('a finished block by a name with its own in it, an input with its kind behind it; two names in one are refused', () => {
  const r = take([{ do: 'addBlock', name: 'Sea quiz', in: { 'Goodbye text': 'Bye' } }]), n = Object.values(r.project.root.nodes).find(x => x.use === 'block:quiz')!;
  assert.deepEqual(n.in!.Goodbye, { value: 'Bye' }); assert.match(r.made.join('\n'), /"Quiz"/);
  assert.throws(() => take([{ do: 'addBlock', name: 'Quiz or Menu' }]), /which building block/); assert.throws(() => take([{ do: 'addBlock', name: 'Quizzes' }]), /which building block/);
});
test('a building block has the id that was asked for; sent once more it is not made twice; with other content it is a second one', () => {
  const add = (more: object) => ({ do: 'addBlock', name: 'Film', ...more }), all = (p: Project) => Object.keys(p.root.nodes).filter(k => /^block:film(_\d+)?$/.test(p.root.nodes[k]!.use));
  const birds = { in: { Film: 'assets/waves.mp4', Title: 'Birds' } }, one = take([add({ id: 'birds-page', ...birds }), { do: 'setInput', id: 'birds-page', name: 'Words', input: 'fly' }]).project; assert.deepEqual(all(one), ['birds-page']);
  const played = take([add({ id: 'birds-page', play: 'other' })]).project; assert.ok(JSON.stringify(played.root.nodes.other).includes('"play":"birds-page"'));
  const once = prepare(one, [add(birds), { do: 'renameNode', id: 'lfo', name: 'x' }]); assert.equal(all(once.project).length, 1); assert.match(once.made.join('\n'), /there already with the same content/);
  assert.equal(all(prepare(one, [add({ in: { Title: 'Boats' } })]).project).length, 2); assert.equal(all(prepare(one, [add({ id: 'more', ...birds })]).project).length, 2);
  const attract = prepare(one, [{ do: 'addBlock', name: 'Attract', in: { Title: 'Birds' } }]).project; assert.equal(Object.keys(prepare(attract, [add({ in: { Title: 'Birds' } })]).project.root.nodes).length, Object.keys(attract.root.nodes).length); assert.equal(Object.keys(attract.root.nodes).length, Object.keys(one.root.nodes).length + 1);
  assert.throws(() => prepare(one, [add({ id: 'birds-page', in: { Title: 'Boats' } })]), /"?birds-page"? is this building block already[^]*"do":"setInput"/);
});
test('many finished blocks are not many new nodes, and written ones still are', () => {
  let p = start(); p = prepare(p, blockNames().slice(0, 10).map(name => ({ do: 'addBlock', name }))).project; assert.ok(Object.keys(p.blocks).length > 10);
  assert.throws(() => take(Array.from({ length: 4 }, (_, k) => ({ do: 'addPart', as: 'block', part: { id: `b${k}`, name: `B${k}`, graph: { nodes: Object.fromEntries(Array.from({ length: 140 }, (_, i) => [`n${i}`, { use: 'artlux/lfo@1' }])) } } }))), /at most/);
});
test('while a proposal waits: another block of the same kind is a second one, the same one again is not', async () => {
  const t = talk(), n = (e: unknown) => JSON.stringify(e).split('"use":"block:film').length - 1 - JSON.stringify(e).split('"use":"block:film-').length + 1, add = (Title: string, more = {}) => t.tools.call('edit', { why: 'x', edits: [{ do: 'addBlock', name: 'Film', in: { Title, ...more } }] });
  for (const [title, more, count] of [['Birds', {}, 1], ['Boats', {}, 2], ['Boats', { Words: 'sail' }, 2]] as const) { const r = await add(title, more); assert.ok(!r.isError, r.text); assert.equal(n(t.sent.at(-1)), count, title); }
});
