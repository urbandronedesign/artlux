// The interface around a puck in one edit: it is whole, it works under a finger, and what looks wrong is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { checkProject } from '@artlux/ix-project';
import { prepare, twoPages } from '../src/edit.ts';
import { Desk } from './help.ts';

const bare = (): Project => ({ ...autumn(), root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} }), errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text);
const SUBJECTS = { do: 'makePuck', puck: 1, name: 'Subjects', things: [{ use: 'button-ring', items: ['Sea', 'Forest', 'City'] }] }, SIZE = { do: 'makePuck', puck: 2, name: 'Size', things: [{ use: 'round slider', name: 'Size', channel: 'size', min: 60, max: 400, start: 150 }, { use: 'button', name: 'Back' }] };

test('two pucks, two interfaces: each on the Table, with its events and its value', async () => {
  const r = prepare(bare(), [SUBJECTS, SIZE]), p = r.project; assert.deepEqual(errors(p), []); assert.deepEqual([p.root.nodes.subjects!.puck, p.root.nodes.size!.puck], [1, 2]); assert.equal(p.root.wires.filter(w => w.to.join() === 'table,Puck UI').length, 2);
  assert.deepEqual(p.pucks.subjects!.outputs!.map(o => o.name), ['Puck UI', 'Sea', 'Forest', 'City']); assert.deepEqual({ ...p.channels.size }, { name: 'size', kind: 'number', start: 150, min: 60, max: 400, of: 'table', write: 'all' }); const said = r.made.join('\n'); assert.match(said, /subjects\.Forest/); assert.doesNotMatch(said, /LOOKS WRONG/); assert.match(said, /puck:size, page "Menu", measured: .* mm/);
  // A visit: the button and the slider arrive.
  const d = new Desk(p), t = await d.ok('simulate', { script: [{ place: 2 }, { turn: 'puck:size/size', to: 300 }, { press: 'puck:size/back' }, { place: 1 }, { press: 'puck:subjects/choices/Forest' }, { press: 'puck:subjects/city' }, { values: ['root/subjects'] }] }); assert.match(t, /size = 300/); assert.doesNotMatch(t, /NOT POSSIBLE|REFUSED|CLAMPED/);
});
test('a third puck to choose from: made, seen and tried; it waits while two play, and takes the place of the one that is lifted', async () => {
  const made = prepare(bare(), [SUBJECTS, SIZE, { do: 'makePuck', puck: 3, name: 'Years', things: [{ use: 'time-ring', name: 'Year', channel: 'year', min: 0, max: 60, in: { Marks: '0 Start\n60 Five years' }, Seconds: 10 }] }]), p = made.project; assert.deepEqual(errors(p), []); assert.equal(p.root.nodes.years!.puck, 3);
  const d = new Desk(p), t = await d.ok('simulate', { script: [{ place: 1 }, { place: 2 }, { place: 3 }, { look: true }, { lift: 2 }, { turn: 'puck:years/year', to: 30 }, { press: 'puck:years/year/Play' }, { wait: 6 }, { press: 'puck:subjects/choices/Forest' }, { look: true }] });
  assert.match(t, /puck 3 WAITS/); assert.match(t, /puck 3: lies there and waits/); assert.match(t, /puck 3: puck:years shows/); assert.match(t, /year = 30/); assert.match(t, /year = 60/, 'Play lets it run to the end'); assert.doesNotMatch(t, /NOT POSSIBLE|REFUSED|CLAMPED/);
  assert.match(await d.ok('simulate', { script: [{ place: 1 }, { place: 2 }, { place: 3 }, { lift: 3 }] }), /it only waited/);
  const two = new Desk(prepare(bare(), [SUBJECTS, SIZE]).project); assert.match((await two.tools.call('simulate', { script: [{ place: 3 }] })).text, /puck 3/);
});
test('one that was for both pucks makes room; the same puck twice, or a thing that is not there, is refused', () => {
  const p = prepare(bare(), [{ ...SUBJECTS, puck: undefined }]).project; assert.equal(p.root.nodes.subjects!.puck, undefined); assert.equal(prepare(p, [SIZE]).project.root.nodes.subjects!.puck, 1);
  const two = prepare(bare(), [SUBJECTS]).project; assert.throws(() => prepare(two, [{ ...SIZE, puck: 1 }]), /puck 1 has the interface subjects/); assert.throws(() => prepare(two, [{ ...SIZE, things: [{ use: 'hologram' }] }]), /There is: button, dial/); assert.throws(() => prepare(two, [{ do: 'makePuck', puck: 2, things: [{ use: 'button-ring', items: ['One'] }] }]), /two items/); assert.throws(() => prepare(two, [{ do: 'makePuck', puck: 2, things: [{ use: 'button', Glow: 3 }] }]), /has no "Glow"/);
});
test('all that can stand there, one at a time', () => {
  for (const t of [{ use: 'dial', name: 'Hour', min: 0, max: 24 }, { use: 'step-ring', name: 'Level', min: 1, max: 5, Steps: 5 }, { use: 'time-ring', name: 'Years', min: 0, max: 60, in: { Marks: '0 Start\n12 One year\n60 Five years' } }, { use: 'toggle', name: 'Night' }, { use: 'xy-pad', name: 'Wind' }, { use: 'radial-menu', items: 'A\nB\nC' }, { use: 'carousel', items: ['A', 'B'] }, { use: 'label', name: 'Hello' }, { use: 'button', name: 'Go', Size: 30, Colour: { r: 1, g: 0, b: 0 } }, { use: 'gauge', name: 'Power' }]) { const r = prepare(bare(), [{ do: 'makePuck', name: 'X', things: [t] }]); assert.deepEqual(errors(r.project), [], t.use); assert.doesNotMatch(r.made.join('\n'), /LOOKS WRONG/, t.use); }
});
test('what lies on something else, under the hand or is too large is told, with every change', () => {
  const p = prepare(bare(), [SIZE]).project, at = (id: string, x: number, y: number) => ({ do: 'setSetting', graph: 'puck:size', id, name: 'Place', value: { x, y } });
  assert.match(prepare(p, [at('back', 10, 0)]).made.join('\n'), /LOOKS WRONG: back: Under the puck/); assert.match(prepare(p, [{ do: 'setSetting', graph: 'puck:size', id: 'back', name: 'Size', value: 8 }]).made.join('\n'), /Small for a finger/); assert.match(prepare(p, [{ do: 'setSetting', graph: 'puck:size', id: 'back', name: 'Size', value: 300 }]).made.join('\n'), /too large for this table/);
  assert.match(prepare(p, [{ do: 'addNode', id: 'again', use: 'puck:size', puck: 2 }, { do: 'renamePart', as: 'puck', id: 'size', name: 'S' }, { do: 'setSetting', graph: 'puck:size', id: 'back', name: 'Size', value: 24 }]).made.join('\n'), /same puck/);
});
test('a choice that is not there is refused with the right ones; a button that grows by half is refused once', async () => {
  const p = prepare(bare(), [SIZE]).project, set = (name: string, value: unknown) => [{ do: 'setSetting', graph: 'puck:size', id: 'back', name, value }];
  const d = new Desk(p); assert.match(await d.no('edit', { rev: await d.rev(), edits: set('Shape', 'Circle'), why: 'round' }), /Shape cannot be "Circle"\. It is one of: Pill, Round, Square/); await d.ok('edit', { rev: await d.rev(), edits: set('Shape', 'Round'), why: 'round' });
  assert.match(await d.no('edit', { rev: await d.rev(), edits: set('Size', 85), why: 'larger' }), /too large for a button[^]*LARGE STEP/); const S = prepare(bare(), [SUBJECTS]).project, ring = { do: 'setSetting', graph: 'puck:subjects', id: 'choices', name: 'Size', value: 45 }; assert.match(prepare(S, [ring]).made.join('\n'), /WHOLE ring in mm[^]*0 gives its own, which is 1\d\d/); assert.match(prepare(bare(), [{ do: 'makePuck', name: 'L', things: [{ use: 'dial', channel: 'light', min: 0, max: 1 }] }]).made.join('\n'), /visitors read "Dial"/); await d.ok('edit', { rev: await d.rev(), edits: set('Size', 28), why: 'larger' });
});
test('a choice with a new channel writes the word', async () => { const d = new Desk(prepare(bare(), [{ do: 'makePuck', puck: 1, name: 'Sky', things: [{ use: 'radial-menu', items: ['Sun', 'Rain'], channel: 'sky' }] }]).project); assert.match(await d.ok('simulate', { script: [{ place: 1 }, { press: 'puck:sky/choices/Rain' }] }), /sky = "Rain"/); });
test('a channel that a hand changes is open to hands; a block written before its nodes waits for them', () => {
  const ui = { do: 'addPart', as: 'puck', part: { id: 'u', name: 'U', outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: { nodes: { d: { use: 'artlux/dial@1', set: { Channel: 'v' } }, page: { use: 'artlux/puck-page@1' } }, wires: [{ from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } };
  assert.equal(prepare(bare(), [{ do: 'setChannel', id: 'v', channel: { name: 'v', kind: 'number', start: 0, min: 0, max: 1 } }, { ...ui, part: { ...ui.part, puck: 2 } }, { do: 'addNode', id: 'u', use: 'puck:u' }]).project.root.nodes.u!.puck, 2);
  assert.equal(prepare(bare(), [{ do: 'setChannel', id: 'v', channel: { name: 'v', kind: 'number', start: 0, min: 0, max: 1, write: 'logic' } }, ui, { do: 'addNode', id: 'u', use: 'puck:u' }]).project.channels.v!.write, 'all'); assert.equal(prepare(bare(), [{ do: 'setChannel', id: 'v', channel: { name: 'v', kind: 'number', start: 0 } }]).project.channels.v!.write, 'logic');
  const b = prepare(bare(), [{ do: 'makeBlock', name: 'Word', nodes: ['t', 's'], play: true }, { do: 'addNode', id: 't', use: 'artlux/text-2d@1' }, { do: 'addNode', id: 's', use: 'artlux/renderer-2d@1' }, { do: 'connect', from: 't.Layer', to: 's.Layers' }, { do: 'connect', from: 's.Picture', to: 'wall.Picture' }]).project; assert.equal(b.blocks.word!.graph.wires.length, 2); assert.deepEqual(errors(b), []);
});
const TOPICS = { do: 'makePuck', puck: 2, name: 'Topics', things: [{ use: 'button-ring', items: ['Fish', 'Wind', 'Boats'], icons: ['assets/fish.svg', 'M3 8h11a3 3 0 1 0-3-3', 'Star'], words: ['Poissons', 'Vent', 'Bateaux'], Tap: 'Choose or let go' }, { use: 'card', name: 'Wind', in: { Text: { value: 'Short.' } }, Side: 'Right', Look: 'Light', 'Text Letters': 6 }] };
test('topics around a puck: a file, a path and a sign as icons, other words, one stays chosen until it is tapped again', async () => {
  const r = prepare(bare(), [TOPICS]), n = Object.values(r.project.pucks.topics!.graph.nodes).find(n => n.use === 'artlux/button-ring@1')!; assert.deepEqual(errors(r.project).filter(t => !/fish\.svg/.test(t)), []);
  assert.deepEqual([n.set!['Icon File 1'], n.set!['Icon Path 2'], n.set!['Icon 3'], n.in!.Words], ['assets/fish.svg', 'M3 8h11a3 3 0 1 0-3-3', 'Star', { value: 'Poissons\nVent\nBateaux' }]); assert.doesNotMatch(r.made.join('\n'), /LOOKS WRONG/);
  const d = new Desk(r.project), at = Object.entries(r.project.pucks.topics!.graph.nodes).find(([, x]) => x === n)![0], tap = { press: `puck:topics/${at}/Wind` }, values = { values: [`puck:topics/${at}`] };
  const t = await d.ok('simulate', { script: [{ place: 2 }, tap, { wait: 0.2 }, values, tap, { wait: 0.2 }, values] }), said = [...t.matchAll(/Chosen(?:"|:| =)+\s*"([^"]*)"/g)].map(m => m[1]); assert.doesNotMatch(t, /NOT POSSIBLE|REFUSED/); assert.deepEqual(said, ['Wind', ''], t);
});
test('the size of a page is that of what is there: a card on one side is no circle; a channel of numbers may be 0 for none', () => {
  const card = (Size: number, Distance = 0) => prepare(bare(), [{ do: 'makePuck', puck: 1, name: 'C', things: [{ use: 'card', name: 'Story', Side: 'Right', Size, Distance }] }]).made.join('\n'); assert.doesNotMatch(card(300), /too large for this table/); assert.match(card(300, 120), /too large for this table[^]*\d+ x \d+ mm/);
  const p = prepare(bare(), [{ do: 'setChannel', id: 'topic', channel: { name: 'topic', kind: 'number', start: 1, min: 1, max: 9 } }]).project; const q = prepare(p, [{ ...TOPICS, things: [{ ...TOPICS.things[0], channel: 'topic' }] }]).project; assert.equal(q.channels.topic!.min, 0); assert.deepEqual(checkProject(q, libraryPins).filter(x => /none chosen/.test(x.text)), []);
  q.channels.topic!.min = 1; assert.equal(checkProject(q, libraryPins).filter(x => /none chosen is 0/.test(x.text)).length, 1);
});
test('a ring that keeps its choice gives it to the project, and the log does not miss its events', async () => {
  const r = prepare(bare(), [TOPICS]), said = r.made.join('\n'); assert.deepEqual(r.project.pucks.topics!.outputs, [{ name: 'Puck UI', kind: 'picture' }, { name: 'Chosen', kind: 'text' }]); assert.match(said, /topics\.Chosen/); assert.doesNotMatch(said, /Its events/);
  const t = await new Desk(r.project).ok('simulate', { script: [{ place: 2 }, { press: 'puck:topics/choices/Wind' }, { wait: 0.2 }, { values: ['root/topics'] }] }); assert.match(t, /Chosen = "Wind"/); assert.doesNotMatch(t, /UNHEARD/);
});

test('a page that is put down by hand too is one page, and two pages for one puck are named with the way out', async () => {
  const page = { do: 'makePuck', id: 'pad', name: 'Lock', things: [{ use: 'button-ring', items: ['A', 'B'] }] }, of = (p: { root: { nodes: Record<string, { use: string; puck?: number }> } }) => Object.entries(p.root.nodes).filter(([, n]) => n.use === 'puck:pad').map(([id, n]) => [id, n.puck]);
  for (const [first, more] of [[page, { puck: 1 }], [{ ...page, puck: 1 }, {}]] as const) { const m = prepare(bare(), [first, { do: 'addNode', id: 'padnode', use: 'puck:pad', ...more }]); assert.deepEqual(of(m.project), [['padnode', 1]]); assert.ok(m.project.root.wires.some(w => w.from.join() === 'padnode,Puck UI')); }
  assert.deepEqual(of(prepare(bare(), [page, { do: 'addNode', id: 'one', use: 'puck:pad', puck: 1 }, { do: 'addNode', id: 'two', use: 'puck:pad', puck: 2 }]).project), [['one', 1], ['two', 2]]);
  // Alone it is as before.
  assert.deepEqual(of(prepare(bare(), [{ ...page, puck: 2 }]).project), [['pad', 2]]);
  const both = prepare(bare(), [{ ...page, puck: 1 }]).project; both.root.nodes.other = { use: 'puck:pad', puck: 1, at: [0, 0] } as never;
  assert.match(twoPages(both), /nodes other and pad in root[^]*"removeNode","id":"other"/); assert.equal(twoPages(prepare(bare(), [SUBJECTS, SIZE]).project), '');
});
