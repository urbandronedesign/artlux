// What stopped a small local model on real wishes, one test each. The runs are told in plans/artlux-interactive/llmonlan.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTERS } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { prepare } from '../src/edit.ts';
import { withoutPaths } from '../src/index.ts';
import { Desk, empty } from './help.ts';

const bare = (): Project => ({ ...autumn(), root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} });
const topics = () => prepare(bare(), [{ do: 'makePuck', puck: 1, name: 'Topics', things: [{ use: 'button-ring', items: ['Sea', 'Forest', 'City', 'Wind'] }, { use: 'card', name: 'Story', Side: 'Right' }] }]).project;
const cardId = (p: Project) => Object.entries(p.pucks.topics!.graph.nodes).find(([, n]) => n.use === 'artlux/puck-card@1' || /card/.test(n.use))![0];

test('too large: the refusal computes the step that fits, the edits wait, and the correction alone brings them in', async () => {
  const d = new Desk(topics()), id = cardId(d.now), large = [{ do: 'setSetting', graph: 'puck:topics', id, name: 'Distance', value: 260 }, { do: 'renamePart', as: 'puck', id: 'topics', name: 'Themes' }];
  const t = await d.noEdit(large), step = /computed with all your other changes in it: (\{.*?\})(?:, (\{.*?\}))? \(/.exec(t); assert.ok(step, t); assert.match(t, /send ONLY the correction/);
  assert.match(await d.edit(step.slice(1).filter(Boolean).map(s => JSON.parse(s!) as unknown)), /^Done/);
  assert.equal(d.now.pucks.topics!.name, 'Themes', 'what was refused with it is there too');
});
test('what waits is gone once the piece is another one, and a new wish does not carry it along twice', async () => {
  const d = new Desk(topics()), id = cardId(d.now); await d.noEdit([{ do: 'setSetting', graph: 'puck:topics', id, name: 'Size', value: 300 }]);
  d.now = { ...d.now, name: 'Another' }; await d.edit([{ do: 'renamePart', as: 'puck', id: 'topics', name: 'Themes' }]); assert.notEqual(d.now.pucks.topics!.graph.nodes[id]!.set?.Size, 300);
});
test('write_code names a table that is not there yet: it comes along, and a second thing takes the same one', async () => {
  const d = new Desk(empty()), code = STARTERS.Table.code; await d.ok('write_code', { name: 'Ball', node: '', graph: '', to: 'table', space: 'Table', why: 'x', code });
  await d.ok('write_code', { name: 'Cone', node: 'table', space: 'Table', why: 'x', code });
  const l = Object.values(d.now.root.nodes).map(n => n.use); assert.equal(l.filter(u => u === 'artlux/table@1').length, 1); assert.deepEqual(d.now.root.wires.map(w => [w.from[0], w.to[0]]), [['ball', 'table'], ['cone', 'table']]);
});
test('an empty piece says how to begin, and the choice between nodes and own code is told once, with the rules', async () => {
  const d = new Desk(empty()); assert.match(await d.ok('look'), /The piece is empty\. How to begin[^]*rows of/i); assert.match(await d.ok('find', { words: 'ThreeJS table' }), /NODES OR OWN CODE\?/);
  await d.ok('write_code', { name: 'Ball', to: 'table', space: 'Table', why: 'x', code: STARTERS.Table.code }); assert.doesNotMatch(await d.ok('find', { words: 'ThreeJS table' }), /NODES OR OWN CODE/); assert.doesNotMatch(await d.ok('look'), /How to begin/);
});
test('a finger that stays also hears that simulate cannot feel things in 3D, and a Touchable that is in no scene is told', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name: 'Things on the touch table that a finger touches' }]);
  assert.match(await d.ok('simulate', { script: [{ tap: [500, 465], hold: 0.3 }, { wait: 0.5 }] }), /it stays there for 0\.3 s[^]*NOT TRIED[^]*Call see/);
  const w = d.now.root.wires.find(w => w.from[1] === 'Entity' && d.now.root.nodes[w.from[0]]?.use === 'artlux/touch-3d@1')!; assert.ok(w);
  assert.match(await d.edit([{ do: 'disconnect', from: w.from.join('.'), to: w.to.join('.') }]), /nobody sees it and no finger feels it/);
});
test('a finger that stays is still there at the next look', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'touches', use: 'artlux/touches@1' }]);
  const held = await d.ok('simulate', { script: [{ tap: [300, 300], hold: 5 }, { wait: 1 }, { look: true, values: ['root/touches'] }, { wait: 6 }, { look: true, values: ['root/touches'] }] }); assert.match(held, /it stays there for 5 s/);
  const looks = held.split('\n').filter(l => /^ *root\/touches/.test(l)); assert.match(looks[0]!, /Count = 1/); assert.equal(held.match(/the finger left at 5\.\d+ s, so this look is without it/g)?.length, 1); assert.match(looks.at(-1)!, /Count = 0/);
});
test('no folder of this PC goes to the model when a picture fails', () => {
  for (const [t, want] of [['Could not load C:\\Users\\An Na\\x\\a.ts (imported by C:/Users/b/c.tsx): no', 'Could not load a.ts (imported by c.tsx): no'], ['at file:///E:/x/y.ts:12:3', 'at y.ts:12:3'], ["open '/home/anna/a.json'", "open 'a.json'"], ['3/4 of it, root/ball', '3/4 of it, root/ball']] as const) assert.equal(withoutPaths(t), want);
});
test('a new shape without a wire is told, with the edit that shows it', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name: 'A 3D scene on a screen, with nodes' }]);
  const t = await d.edit([{ do: 'addNode', id: 'moon', use: 'artlux/sphere@1' }, { do: 'addNode', id: 'grey', use: 'artlux/pbr-material@1' }]), fix = /"Entity" of "Sphere" \(root\/moon\) goes nowhere, so nobody sees it: (\{.*?\})\.\n/.exec(t); assert.ok(fix, t); assert.match(t, /root\/grey\) goes nowhere, so it changes nothing/);
  const u = await d.edit([JSON.parse(fix[1]!)]); assert.doesNotMatch(u, /moon\) goes nowhere/); assert.ok(d.now.root.wires.some(w => w.from[0] === 'moon'));
});
test('a word that is cut: one step shows it whole and keeps the page in its room; a wrong edit in the correction does not lose what waits', async () => {
  const d = new Desk(prepare(bare(), [{ do: 'makePuck', puck: 1, name: 'Topics', things: [{ use: 'button-ring', items: ['Trees', 'Birds', 'Water'], 'Button Size': 40 }, { use: 'card', name: 'Story', Side: 'Right', Size: 155 }] }]).project), ring = Object.entries(d.now.pucks.topics!.graph.nodes).find(([, n]) => n.use === 'artlux/button-ring@1')![0];
  const t = await d.noEdit([{ do: 'setSetting', graph: 'puck:topics', id: ring, name: 'Items', value: 'Trees\nBirds\nFungi\nWater\nPeople\nMushrooms' }, { do: 'renamePart', as: 'puck', id: 'topics', name: 'Themes' }]);
  const step = /text is cut.*?in it: (\{.*?\})(?:, (\{.*?\}))? \(/.exec(t); assert.ok(step, t); assert.equal(d.now.pucks.topics!.name, 'Topics');
  const u = await d.edit([...step.slice(1).filter(Boolean).map(s => JSON.parse(s!) as unknown), { do: 'setPuck', id: ring, input: 5 }]); assert.match(u, /NOT TAKEN: 1 edit of/); assert.match(u, /setPuck/);
  assert.equal(d.now.pucks.topics!.name, 'Themes'); assert.match(String(d.now.pucks.topics!.graph.nodes[ring]!.set!.Items), /Mushrooms/); assert.doesNotMatch(await d.ok('look', { at: ['puck:topics'] }), /LOOKS WRONG/);
});
test('a button alone in the root is told, with the puck that carries it, and its words are events there', async () => {
  const d = new Desk(empty()), t = await d.edit([{ do: 'addNode', id: 'go', use: 'artlux/button@1' }]); assert.match(t, /\(root\/go\): nobody sees or can press/);
  assert.match(await d.ok('simulate', { script: [{ press: 'root/go' }] }), /NOT POSSIBLE: it is only shown around a puck.*makePuck/);
  const make = JSON.parse(/\{"do":"makePuck".*?\]\}\]\}/.exec(t)![0]) as unknown, u = await d.edit([{ do: 'removeNode', id: 'go' }, make]); assert.doesNotMatch(u, /nobody sees or can press/);
  const [use] = Object.keys(d.now.pucks); assert.deepEqual(d.now.pucks[use!]!.outputs.filter(o => o.kind === 'event').map(o => o.name), ['Start', 'A', 'B', 'C']);
});
test('a wire from a block that a state plays: the refusal says what is heard of it', async () => {
  const d = new Desk(empty()), t = await d.noEdit([{ do: 'addPart', as: 'block', part: { id: 'page', name: 'Page', outputs: [{ name: 'Go', kind: 'event' }] } }, { do: 'addNode', id: 'p', use: 'block:page' },
    { do: 'addNode', id: 'logic', use: 'automata', machine: { first: 'one', states: { one: { name: 'One', play: 'p' }, two: { name: 'Two' } }, arrows: [{ id: 'a', from: 'one', to: 'two', when: { word: 'go' } }] } }, { do: 'connect', from: 'p.Go', to: 'logic.go' }]);
  assert.match(t, /only "finished" is heard/);
});
test('an empty field for a wire or a channel is no fault, and a look may name a puck', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'ground', use: 'artlux/plane@1', in: { Width: 60 }, set: { Material: '' } }, { do: 'addNode', id: 'dust', use: 'artlux/particle-system@1', in: { From: { channel: '' }, Count: 40 } }]);
  assert.deepEqual([d.now.root.nodes.ground!.in, d.now.root.nodes.dust!.in], [{ Width: { value: 60 } }, { Count: { value: 40 } }]);
  assert.match(await d.ok('simulate', { script: [{ wait: 1 }, { look: true, puck: 2 }] }), /1\.03 s: look/);
});
test('the screen that a proposal has just made gets another name, and a new output needs no kind when its node has the same id', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'back', use: 'artlux/screen@1' }]); await d.edit([{ do: 'renameOutput', id: 'wall', name: 'Behind' }]); assert.equal(d.now.room.outputs.wall!.name, 'Behind');
  const one = prepare(empty(), [{ do: 'addNode', id: 'back', use: 'artlux/screen@1' }, { do: 'renameOutput', id: 'wall', name: 'Behind' }]).project; assert.deepEqual(Object.values(one.room.outputs).map(o => [o.kind, o.name]), [['screen', 'Behind']]);
  const two = prepare(empty(), [{ do: 'addNode', id: 'back', use: 'artlux/screen@1' }, { do: 'setOutput', id: 'back', output: { name: 'Behind' } }]).project; assert.deepEqual([Object.keys(two.room.outputs), two.room.outputs.back!.name, two.root.nodes.back!.set?.Output], [['back'], 'Behind', 'back']);
});
test('the same code for the fourth time: it is counted, and a long reason is cut', async () => {
  const d = new Desk(empty()), w = (node: string) => d.ok('write_code', { name: 'Ball', node, ...(node ? {} : { to: 'table' }), space: 'Table', why: 'x'.repeat(300), code: STARTERS.Table.code.replace(/\n$/, `\n// ${d.calls.length}\n`) });
  assert.match(await w(''), /seen from above/); assert.equal(d.calls[0]!.why.length, 158); for (let k = 0; k < 2; k++) assert.doesNotMatch(await w('ball'), /This is version/); assert.match(await w('ball'), /This is version 4/);
});
test('refused for its look with a wrong edit among it: the right ones wait, the wrong one is named, and the correction brings them in', async () => {
  const now = topics(); let made: Project | null = null; const d = new Desk(now, { apply: undefined, undo: () => ({ ok: false, reason: '' }), adds: () => 'talk', decided: () => 'waiting', propose: (e: never, _w: never, on: Project) => { made = applyEdits(on, e, libraryPins).ok ? prepare(on, e).project : null; return { ok: true, id: 'p' }; } } as never), id = cardId(now);
  const t = await d.no('edit', { rev: await d.rev(), why: 'x', edits: [{ do: 'setSetting', graph: 'puck:topics', id, name: 'Distance', value: 260 }, { do: 'renamePart', as: 'puck', id: 'topics', name: 'Themes' }, { do: 'removeNode', graph: 'puck:topics', id: 'nothing-here-at-all' }, { do: 'setInput', graph: 'puck:topics', id: 'nobody', name: 'X', input: 1 }] });
  assert.match(t, /LOOKS WRONG/); assert.match(t, /NOT kept[^]*nobody/); const step = /in it: (\{.*?\})(?:, (\{.*?\}))? \(/.exec(t)!;
  await d.ok('edit', { rev: await d.rev(), why: 'x', edits: step.slice(1).filter(Boolean).map(s => JSON.parse(s!) as unknown) }); assert.equal(made!.pucks.topics!.name, 'Themes');
});
test('words that follow a number do not stay behind: the arrows that need "already" are told, and the dial that only a finger moves', async () => {
  const d = new Desk(empty()), above = (value: number, more = {}) => ({ value: { all: [{ channel: 'wind', op: 'above', value }] }, ...more }), said = await d.edit([{ do: 'makePuck', id: 'air', puck: 1, name: 'Air', things: [{ use: 'dial', name: 'Wind', channel: 'wind', min: 0, max: 100, start: 0 }] },
    { do: 'addNode', id: 'words', use: 'automata', name: 'Words', machine: { first: 'calm', states: { calm: { name: 'Calm', at: [0, 0] }, breeze: { name: 'Breeze', at: [300, 0] }, storm: { name: 'Storm', at: [600, 0] } }, arrows: [{ id: 'a1', from: 'calm', to: 'breeze', when: above(20) }, { id: 'a2', from: 'breeze', to: 'storm', when: above(60) }] } }]);
  assert.match(said, /can stay behind when its number jumps[^]*the arrows a2 only leave[^]*"already":true/); assert.match(said, /Only a finger moves[^]*"name":"Turned By","value":"The puck"/);
  const script = [{ place: 1, at: [500, 465] }, { wait: 0.5 }, { turn: 'puck:air/wind', to: 90 }, { wait: 1 }, { look: true }];
  assert.match(await d.ok('simulate', { script }), /is in breeze[^]*TRUE now[^\n]*it was true before, and only BECOMING true counts/);
  // Both sentences give the whole edit: what they say is what repairs it.
  const fixes = [...said.matchAll(/\{"do":"(?:changeArrow|setSetting)".*?\}(?=\.(?:\s|$))/g)].map(m => JSON.parse(m[0])); assert.equal(fixes.length, 2); const then = await d.edit(fixes); assert.doesNotMatch(then, /can stay behind|Only a finger moves/);
  assert.match(await d.ok('simulate', { script }), /is in storm/); assert.match(await d.ok('simulate', { script: [{ place: 1, at: [500, 465] }, { wait: 0.5 }, { turn: 'puck', puck: 1, to: 300 }, { wait: 1 }, { look: true }] }), /is in storm/);
});
test('a slider becomes a dial that follows the puck with the edits that the sentence gives', async () => {
  const d = new Desk(empty()), said = await d.edit([{ do: 'makePuck', id: 'air', puck: 1, name: 'Air', things: [{ use: 'arc-slider', name: 'Wind', channel: 'wind', min: 0, max: 100, start: 0 }] }, { do: 'addNode', id: 'gale', use: 'lfo', in: { Speed: { channel: 'wind' } } }]);
  const fix = JSON.parse(/take a dial instead: (\[.*\])/.exec(said)![1]!) as unknown[]; assert.doesNotMatch(await d.edit(fix), /Only a finger moves/);
  const l = Object.values(d.now.pucks.air!.graph.nodes).filter(n => /dial|slider/.test(n.use)); assert.deepEqual(l.map(n => [n.use, n.set?.Channel, n.set?.['Turned By']]), [['artlux/dial@1', 'wind', 'The puck']]);
  assert.match(await d.ok('simulate', { script: [{ place: 1, at: [500, 465] }, { wait: 0.5 }, { turn: 'puck', puck: 1, to: 300 }, { wait: 1 }, { look: true }] }), /wind[^\n]*[1-9]/);
});
test('steps that cost a question for nothing: a finger that moves and waits in one move, and a puck UI of no puck', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'makePuck', id: 'air', puck: 1, name: 'Air', things: [{ use: 'dial', name: 'Wind', channel: 'wind', min: 0, max: 100, start: 0 }] }]);
  const at = Object.entries(d.now.root.nodes).find(([, n]) => n.use === 'puck:air')![0]; assert.equal(d.now.root.nodes[at]!.puck, 1); await d.edit([{ do: 'setPuck', id: at }]); assert.equal(d.now.root.nodes[at]!.puck ?? null, null);
  await d.ok('simulate', { script: [{ down: 'a', at: [500, 465], wait: 0.5 }, { move: 'a', at: [600, 465], wait: 1 }, { up: 'a', wait: 0.2 }] });
});
test('an output that is made in front of an old edit does not make the old one new: its code is not refused', () => {
  const old = [{ do: 'addNode', id: 'wall', use: 'artlux/screen@1' }, { do: 'addNode', graph: 'root', id: 'ball', node: { use: 'artlux/shader@1', set: { Code: 'void main() {}' } } }], more = { do: 'renameOutput', id: 'wall', name: 'Hall' };
  assert.throws(() => prepare(empty(), [...old, more], new Map(), false, 0), /written with edit/); assert.equal(Object.values(prepare(empty(), [...old, more], new Map(), false, 2).project.room.outputs)[0]!.name, 'Hall');
});
