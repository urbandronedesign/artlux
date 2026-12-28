// The whole scenes of the skill node-scenes (recipes-….md): each is tried as an assistant does it, with the real tools, so that none goes stale. That they look good is seen by people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES } from '../src/skills.ts';
import { Desk, empty } from './help.ts';

const FIND: Record<string, string> = { 'fly from the map to a close view': 'One camera', 'put a new view between two others without a cut': 'One camera', 'an esp32 with a distance sensor changes the picture': 'A sensor', 'a stone is put on the table and tells a story': 'A thing on the table', 'a moving head that follows the puck': 'A thing on the table', 'show another picture when the live stream stops': 'A live picture', 'offshore platforms with foam and a boat': 'Many platforms', 'the sound of the wind and of wind turbines': 'A boat in front', 'sea sounds for a boat with an engine': 'A boat in front', 'a food web: turn the puck and see the partners': 'A ring of things', 'a pond seen from the side': 'A lake', 'shoal of fish that flees from my finger': 'A shoal', 'snow falling in winter': 'Snow that falls', 'dust floating in the air': 'Snow that falls', 'a stream of particles between two things': 'A stream', 'a tree that grows when I turn the puck': 'A tree', 'a forest': 'A forest of many copies', 'a meadow with many flowers in different colours': 'A meadow', 'a crowd of people made of parts': 'A meadow', 'a lens under the puck': 'A lens', 'a puck with topics and a card': 'A puck with topics', 'light from morning to night': 'Light that changes', 'realistic light': 'Light as in a photo', 'a sentence for each action of a thing': 'A sentence for each thing', 'several scenes one after the other': 'Several scenes', 'bring another project in as a scene': 'Several scenes', 'things with a word between them that a finger points at': 'Things on the table', 'a diagram with lines and words between the things': 'Things on the table', 'rows of vases, each in its own colour': 'Rows of one thing', 'shelves full of bottles': 'Rows of one thing', 'boats with lamps in the wind at night': 'Many lights at night', 'fireflies that flee from a finger': 'A flock around', 'birds circle around a tower': 'A flock around' };
test('every scene is found by plain words, and its nodes stand in the answer', async () => {
  assert.deepEqual(SCENES.filter(s => !Object.values(FIND).some(n => s.name.startsWith(n))).map(s => s.name), []);
  for (const [words, name] of Object.entries(FIND)) { const t = await new Desk(empty()).ok('find', { words }); assert.ok(t.startsWith(`recipe  ${name}`), `${words}: ${t.slice(0, 100)}`); assert.match(t, /"do":"addRecipe"/); assert.ok(t.length < 9000, String(t.length)); }
});
for (const { name, add } of SCENES) test(`scene: ${name}`, async () => {
  const d = new Desk(empty()), nodes = add.filter(e => e.do === 'addNode' && e.graph === 'root').length; assert.match(await d.edit([{ do: 'addRecipe', name }]), /^Done/);
  // What only the person can add is said, and nothing else is.
  const t = (await d.ok('check')).split('\n').filter(l => !/^warning at .* has no (device|output) chosen$/.test(l)).join('\n'); assert.match(t, /0 errors, \d+ warnings?\.|No problem|no problem/, t); assert.doesNotMatch(t, /^(warning|error) at/m); if (!add.some(e => e.do === 'makeScene')) assert.equal(Object.keys(d.now.root.nodes).length, nodes + add.filter(e => e.do === 'makePuck' || e.do === 'addBlock').length);
  // What it shows arrives somewhere, on an output that was made for it.
  const out = Object.entries(d.now.root.nodes).find(([, n]) => n.use === 'artlux/table@1' || n.use === 'artlux/screen@1')!; assert.ok(out[1].set?.Output && d.now.room.outputs[out[1].set.Output as string]); assert.ok(d.now.root.wires.some(w => w.to[0] === out[0]));
  // Once more in the same piece: new ids, and the one table stays.
  assert.match(await d.edit([{ do: 'addRecipe', name }]), /^Done/); assert.match(await d.ok('look'), /0 errors/); assert.ok(Object.values(d.now.root.nodes).filter(n => n.use === 'artlux/table@1').length < 2);
});
test('they do what they say when a visitor comes', async () => {
  const run = async (name: string, script: unknown[]) => { const d = new Desk(empty()); await d.edit([{ do: 'addRecipe', name }]); return d.ok('simulate', { script }); }, dark = (t: string) => Number(/root\/darker: Output = ([\d.]+)/.exec(t)![1]);
  const lake = (y: number) => run(SCENES.find(s => s.name.startsWith('A lake'))!.name, [{ place: 1, at: [830, y] }, { wait: 5 }, { look: true, values: ['root/darker'] }]); assert.ok(dark(await lake(780)) > dark(await lake(420)) + 0.4);
  const tree = await run(SCENES.find(s => s.name.startsWith('A tree'))!.name, [{ place: 1, at: [830, 460] }, { turn: 'puck', puck: 1, to: 300 }, { wait: 4 }, { look: true, values: ['root/many'] }]); assert.ok(Number(/root\/many: Output = ([\d.]+)/.exec(tree)![1]) > 500, tree);
  const ring = await run(SCENES.find(s => s.name.startsWith('A ring of things'))!.name, [{ place: 1, at: [830, 460] }, { wait: 1 }, { turn: 'puck', puck: 1, to: 60 }, { wait: 2 }, { look: true, values: ['root/orchestra', 'root/names'] }]); assert.doesNotMatch(ring, /cannot use/); assert.match(ring, /Thing = "?(Viola|Cello|Flute|Drum|Oboe|Violin|Double bass)/);
  const said = await run(SCENES.find(s => s.name.startsWith('A sentence for'))!.name, [{ place: 1, at: [830, 460] }, { wait: 1 }, { turn: 'puck', puck: 1, to: 60 }, { wait: 1 }, { look: true, values: ['root/who', 'root/says', 'root/band'] }, { press: 'puck:things-and-actions/ring/follows' }, { wait: 1 }, { look: true, values: ['root/who', 'root/says', 'root/band'] }]); assert.doesNotMatch(said, /cannot use/); assert.match(said, /root\/who: Output = ""[^]*Partners = a list of 1: "The cello waits/);
  const card = await run(SCENES.find(s => s.name.startsWith('A puck with topics'))!.name, [{ place: 1, at: [830, 460] }, { wait: 1 }, { press: 'puck:topics/ring/Birds' }, { wait: 1 }, { look: true, values: ['puck:topics/words'] }]); assert.match(card, /jay/);
});
test('a room without a table or a screen gets one with the node, and what comes in the same call counts', async () => {
  const d = new Desk(empty()); assert.match(await d.edit([{ do: 'addNode', id: 'top', use: 'artlux/table@1' }, { do: 'addNode', id: 'wall', use: 'artlux/screen@1' }]), /1660 x 930[^]*1920 x 1080/);
  assert.deepEqual(Object.values(d.now.room.outputs).map(o => o.kind).sort(), ['screen', 'table']); assert.equal(d.now.root.nodes.top!.set!.Output, 'table');
  const own = new Desk(empty()); await own.edit([{ do: 'addNode', id: 'top', use: 'artlux/table@1' }, { do: 'setOutput', id: 'big', output: { kind: 'table', name: 'Big', widthMm: 2000, heightMm: 1000 } }]); assert.deepEqual(Object.keys(own.now.room.outputs), ['big']); assert.equal(own.now.root.nodes.top!.set!.Output, 'big');
  const puck = new Desk(empty()); await puck.edit([{ do: 'addNode', id: 'top', use: 'artlux/table@1' }, { do: 'makePuck', puck: 1, name: 'Menu', things: [{ use: 'button', name: 'Go' }] }]); assert.ok(puck.now.root.wires.some(w => w.to.join() === 'top,Puck UI'));
});
test('colours may be written as on the web, also many of them', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'skin', use: 'artlux/pbr-material@1', in: { Colour: ['#ff0000', '#0000ff'] } }]);
  assert.deepEqual((d.now.root.nodes.skin!.in!.Colour as { value: unknown }).value, [{ r: 1, g: 0, b: 0 }, { r: 0, g: 0, b: 1 }]);
});
test('what is taken out is still spoken of: the answer names the card, the light and the channel, and nothing that has another reason', async () => {
  const d = new Desk(empty()), text = (id: string, name: string, Text: string) => ({ do: 'addNode', id, name, use: 'artlux/text-2d@1', in: { Text } });
  await d.edit([{ do: 'addNode', id: 'heron1', name: 'Heron body', use: 'artlux/path@1' }, { do: 'addNode', id: 'heron2', name: 'Heron wings', use: 'artlux/path@1' }, { do: 'addNode', id: 'frog', name: 'Frog', use: 'artlux/path@1' }, text('fact', 'Card', 'Herons stand still for an hour.'), text('other', 'Second card', 'The frog jumps.'), { do: 'addNode', id: 'glow', name: 'Ring of the heron', use: 'artlux/circle@1' }, { do: 'setChannel', id: 'c1', channel: { name: 'heron/seen', kind: 'number', start: 0, min: 0, max: 1, of: 'table', write: 'logic' } }]);
  const t = await d.edit([{ do: 'removeNode', id: 'heron1' }, { do: 'removeNode', id: 'heron2' }]), said = /STILL SPEAKS OF.*/.exec(t)![0]; for (const w of ['root/fact', 'root/glow', 'heron/seen']) assert.ok(said.includes(w), `${w}: ${said}`); assert.doesNotMatch(said, /root\/other|root\/frog/);
  // All of it is gone, or the same thing is made anew: nothing to say.
  assert.doesNotMatch(await d.edit([{ do: 'removeNode', id: 'frog' }, { do: 'addNode', id: 'frog2', name: 'Frog', use: 'artlux/star@1' }]), /STILL SPEAKS/);
  assert.doesNotMatch(await d.edit([{ do: 'removeNode', id: 'fact' }, { do: 'removeNode', id: 'glow' }, { do: 'removeChannel', id: 'c1' }]), /STILL SPEAKS/);
});
test('several scenes: only the one that is seen runs, the puck means something else in each, and nobody there leads back', async () => {
  const p = empty(); p.room.outputs.table = { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }; const d = new Desk(p), name = SCENES.find(s => s.name.startsWith('Several scenes'))!.name; await d.edit([{ do: 'addRecipe', name }]);
  assert.deepEqual(Object.values(d.now.root.nodes).filter(n => n.use.startsWith('puck:')).map(n => [n.puck, n.during]), [[undefined, 'house'], [undefined, 'room'], [undefined, 'drawer']], 'both pucks: whoever comes second has it too'); assert.equal(d.now.root.wires.filter(w => w.to[0] === 'table' && w.to[1] === 'Background').length, 1);
  const t = await d.ok('simulate', { script: [{ place: 1, at: [830, 460] }, { wait: 2 }, { look: true }, { press: 'puck:outside/go-in' }, { wait: 0.6 }, { look: true }, { wait: 2 }, { look: true }, { press: 'puck:inside/open-the-drawer' }, { wait: 2 }, { look: true }, { lift: 1 }, { wait: 70 }, { look: true }] }), looks = t.split(/^[\d.]+ s: look$/m).slice(1).map(x => x.split(/^[\d.]+ s: /m)[0]!);
  assert.equal(looks.length, 5, t); for (const [i, [scene, page]] of [['House', 'outside'], ['Room', 'inside'], ['Room', 'inside'], ['Drawer', 'deep']].entries()) { assert.match(looks[i]!, new RegExp(`is in \\w+ "${scene}"`)); assert.match(looks[i]!, new RegExp(`puck:${page} shows page`)); }
  // The soft change needs both; afterwards the old one is no longer drawn.
  assert.match(looks[2]!, /block:room\/rview/); assert.doesNotMatch(looks[2]!, /block:house/); assert.match(looks[4]!, /is in house "House"/);
  // In a piece that has a house already, it takes other names, and all of it follows.
  const two = new Desk(empty()); two.now = { ...p, blocks: { house: { format: 1, id: 'house', name: 'House', inputs: [], outputs: [], graph: { nodes: {}, wires: [] } } } }; await two.edit([{ do: 'addRecipe', name }]); assert.equal(two.now.root.nodes.outside!.during, 'house2'); assert.match(await two.ok('check'), /No problem|0 errors/);
});
