// The interface around a puck in one edit: it is whole, it works under a finger, and what looks wrong is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { checkProject } from '@artlux/ix-project';
import { prepare } from '../src/edit.ts';
import { Desk } from './help.ts';

const bare = (): Project => ({ ...autumn(), root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} }), errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text);
const SUBJECTS = { do: 'makePuck', puck: 1, name: 'Subjects', things: [{ use: 'button-ring', items: ['Sea', 'Forest', 'City'] }] }, SIZE = { do: 'makePuck', puck: 2, name: 'Size', things: [{ use: 'round slider', name: 'Size', channel: 'size', min: 60, max: 400, start: 150 }, { use: 'button', name: 'Back' }] };

test('two pucks, two interfaces: each on the Table, with its events and its value', async () => {
  const r = prepare(bare(), [SUBJECTS, SIZE]), p = r.project; assert.deepEqual(errors(p), []); assert.deepEqual([p.root.nodes.subjects!.puck, p.root.nodes.size!.puck], [1, 2]); assert.equal(p.root.wires.filter(w => w.to.join() === 'table,Puck UI').length, 2);
  assert.deepEqual(p.pucks.subjects!.outputs!.map(o => o.name), ['Puck UI', 'Sea', 'Forest', 'City']); assert.deepEqual({ ...p.channels.size }, { name: 'size', kind: 'number', start: 150, min: 60, max: 400, of: 'table', write: 'all' }); const said = r.made.join('\n'); assert.match(said, /subjects\.Forest/); assert.doesNotMatch(said, /LOOKS WRONG/); assert.match(said, /puck:size, page "Menu", measured: .* mm/);
  // A visit: the button and the slider arrive.
  const d = new Desk(p), t = await d.ok('simulate', { script: [{ place: 2 }, { turn: 'puck:size/size', to: 300 }, { press: 'puck:size/back' }, { place: 1 }, { press: 'puck:subjects/choices/Forest' }, { press: 'puck:subjects/city' }, { values: ['root/subjects'] }] }); assert.match(t, /size = 300/); assert.doesNotMatch(t, /NOT POSSIBLE|REFUSED|CLAMPED/);
});
test('one that was for both pucks makes room; the same puck twice, or a thing that is not there, is refused', () => {
  const p = prepare(bare(), [{ ...SUBJECTS, puck: undefined }]).project; assert.equal(p.root.nodes.subjects!.puck, undefined); assert.equal(prepare(p, [SIZE]).project.root.nodes.subjects!.puck, 1);
  const two = prepare(bare(), [SUBJECTS]).project; assert.throws(() => prepare(two, [{ ...SIZE, puck: 1 }]), /puck 1 has the interface subjects/); assert.throws(() => prepare(two, [{ ...SIZE, things: [{ use: 'hologram' }] }]), /There is: button, dial/); assert.throws(() => prepare(two, [{ do: 'makePuck', puck: 2, things: [{ use: 'button-ring', items: ['One'] }] }]), /two items/); assert.throws(() => prepare(two, [{ do: 'makePuck', puck: 2, things: [{ use: 'button', Glow: 3 }] }]), /has no "Glow"/);
});
test('all that can stand there, one at a time', () => {
  for (const t of [{ use: 'dial', name: 'Hour', min: 0, max: 24 }, { use: 'step-ring', name: 'Level', min: 1, max: 5, Steps: 5 }, { use: 'toggle', name: 'Night' }, { use: 'xy-pad', name: 'Wind' }, { use: 'radial-menu', items: 'A\nB\nC' }, { use: 'carousel', items: ['A', 'B'] }, { use: 'label', name: 'Hello' }, { use: 'button', name: 'Go', Size: 30, Colour: { r: 1, g: 0, b: 0 } }, { use: 'gauge', name: 'Power' }]) { const r = prepare(bare(), [{ do: 'makePuck', name: 'X', things: [t] }]); assert.deepEqual(errors(r.project), [], t.use); assert.doesNotMatch(r.made.join('\n'), /LOOKS WRONG/, t.use); }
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
