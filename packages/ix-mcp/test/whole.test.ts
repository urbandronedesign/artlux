// What kept a small model from making a whole piece in the chat of the app, each once as it was really written: names of screens, half a list that is right, and logic in short.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { createTools } from '../src/index.ts';
import { Desk, empty } from './help.ts';

const room = (): Project => ({ ...empty(), room: { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'SideScreen', width: 1920, height: 1080 }, strip: { kind: 'strip', name: 'Strip', count: 30, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } } } });
/** As the chat of the app: a proposal that waits, and grows. `is`: the piece with it. */
function chat(p: Project) {
  const c = { is: p, tools: null as unknown as ReturnType<typeof createTools>, async say(name: string, args: object, bad = false) { const r = await c.tools.call(name, args); assert.equal(r.isError, bad, r.text); return r.text; }, edit: (edits: unknown[], bad = false) => c.say('edit', { edits }, bad) };
  c.tools = createTools({ project: () => p, adds: () => 'talk', decided: () => 'waiting', propose: (edits: Edit[], _w, on) => { const r = applyEdits(on, edits, libraryPins); if (!r.ok) return r; c.is = r.project; return { ok: true, id: 'one' }; } });
  return c;
}
const node = (id: string, use: string, more: object = {}) => ({ do: 'addNode', id, use: `artlux/${use}@1`, ...more });

test('a screen gets the name of the person, however the edit is called', async () => {
  for (const e of [{ do: 'renameOutput', id: 'wall', name: 'Mur' }, { do: 'renameOutput', output: 'Wall', to: 'Mur' }, { do: 'renamePiece', from: 'Wall', to: 'Mur' }, { do: 'renamePiece', output: 'wall', to: 'Mur' }, { do: 'renamePiece', output: 'wall', from: 'Wall', to: 'Mur' }, { do: 'setOutput', id: 'wall', output: { name: 'Mur' } }, { do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Mur' } }]) {
    const d = new Desk(room()), was = d.now.room.outputs.wall; await d.edit([e]); assert.deepEqual(d.now.room.outputs.wall, { ...was, name: 'Mur' }, JSON.stringify(e));
  }
  // The number of lights, in a second edit: the name of the first one stays, and so does the address.
  const d = new Desk(room()), strip = d.now.room.outputs.strip; await d.edit([{ do: 'renameOutput', id: 'strip', name: 'Ruban' }, { do: 'setOutput', id: 'strip', output: { count: 60 } }]); assert.deepEqual(d.now.room.outputs.strip, { ...strip, name: 'Ruban', count: 60 });
  assert.match(await d.noEdit([{ do: 'renameOutput', id: 'nowhere', name: 'X' }]), /There is[\s\S]*wall/); assert.match(await d.noEdit([{ do: 'setOutput', id: 'strip', output: { host: '10.0.0.9' } }]), /somewhere else/);
  // The name of the project is no reason to lose all the rest.
  const e = new Desk(room()), t = await e.edit([{ do: 'renamePiece', name: 'Garden' }, node('a', 'lfo')]); assert.match(t, /"Garden"[\s\S]*left out/); assert.ok(e.now.root.nodes.a);
});

test('the chat takes what fits of a list, and names the rest', async () => {
  const c = chat(room()), t = await c.edit([node('a', 'lfo'), node('b', 'no-such-node'), node('s', 'led-strip'), { do: 'connect', from: 'b.Out', to: 's.Colour' }, node('w', 'text-2d')]);
  assert.match(t, /NOT TAKEN: 2 edits of 5/); assert.match(t, /- Edit 2 /); assert.match(t, /- Edit 4 /); assert.deepEqual(Object.keys(c.is.root.nodes).sort(), ['a', 's', 'w']); assert.doesNotMatch(t, /Nothing was changed/);
  // The order in the list is no fault: a wire before its node.
  const d = chat(room()); await d.edit([node('x', 'nothing-like-this'), { do: 'connect', from: 'a.Wave', to: 'm.Input' }, node('a', 'lfo'), node('m', 'map-range')]); assert.equal(d.is.root.wires.length, 1);
  // One alone, or nothing that fits: refused as before.
  assert.match(await c.edit([node('q', 'no-such-node')], true), /Nothing was changed/);
  // For any other program a list is done as a whole, or not at all.
  const desk = new Desk(room()); await desk.noEdit([node('a', 'lfo'), node('b', 'no-such-node')]);
});

test('a part of what waits is written once more: the rest of the proposal stays', async () => {
  const c = chat(room()); await c.edit([node('a', 'lfo', { in: { Speed: 0.2 } }), node('m', 'map-range'), { do: 'connect', from: 'a.Wave', to: 'm.Input' }]);
  const t = await c.edit([node('a', 'lfo', { in: { Speed: 0.7 } }), node('z', 'lfo')]);
  assert.deepEqual(Object.keys(c.is.root.nodes).sort(), ['a', 'm', 'z']); assert.deepEqual(c.is.root.nodes.a!.in, { Speed: { value: 0.7 } }); assert.equal(c.is.root.wires.length, 1); assert.doesNotMatch(t, /edits cannot use it/);
  await c.edit([node('a', 'lfo'), node('m', 'map-range')]); assert.deepEqual(Object.keys(c.is.root.nodes).sort(), ['a', 'm', 'z'], 'not all of it: nothing is lost');
});

test('what was only tried is kept with one word', async () => {
  const c = chat(room()); assert.match(await c.say('simulate', { edits: [node('a', 'lfo'), node('m', 'map-range')], script: [{ wait: 1 }] }), /keepTried/); assert.deepEqual(c.is.root.nodes, {});
  await c.say('edit', { keepTried: true, edits: [{ do: 'connect', from: 'a.Wave', to: 'm.Input' }] }); assert.equal(c.is.root.wires.length, 1); assert.match(await c.say('edit', { keepTried: true }, true), /Nothing was tried/);
});

test('logic as it is really written', async () => {
  const d = new Desk({ ...room(), channels: { ready: { name: 'game/ready', kind: 'switch', start: false, of: 'table', write: 'all' }, n: { name: 'game/n', kind: 'number', start: 0, of: 'table', write: 'all' } } } as Project);
  await d.edit([{ do: 'addNode', id: 'game', use: 'automata', name: 'Game', machine: { states: { wait: { name: 'Wait' }, both: { name: 'Both' } }, arrows: [{ from: 'Wait', to: 'both', if: { channel: 'ready', op: '==', value: 1 } }, { id: 'back', from: 'both', to: 'wait', when: 'stop' }] } }]);
  const m = () => d.now.root.nodes.game!.machine!; assert.equal(m().first, 'wait'); assert.deepEqual(m().arrows[0], { id: 'a1', from: 'wait', to: 'both', when: { value: { all: [{ channel: 'ready', op: 'is', value: true }] } } });
  // The states inside, written beside; then more of them, in "the Automata both".
  await d.edit([{ do: 'changeState', machine: { graph: 'root', node: 'game' }, id: 'both', change: { first: 'ask', states: { ask: { name: 'Ask' }, three: { name: 'Three' } }, arrows: [{ from: 'ask', to: 'three', if: { all: [{ channel: 'ready', op: 'above', value: 0.5 }, { channel: 'n', op: '>=', value: 3 }] } }] } }]);
  assert.deepEqual(m().states.both!.inside!.arrows[0]!.when, { value: { all: [{ channel: 'ready', op: 'is', value: true }, { channel: 'n', op: 'above', value: 2.999 }] } });
  await d.edit([{ do: 'addState', machine: { graph: 'root', node: 'both' }, id: 'play', state: { name: 'Play' } }, { do: 'addArrow', machine: { graph: 'root', node: 'both' }, arrow: { from: 'three', to: 'play', when: { after: 1000 } } }]);
  assert.deepEqual(Object.keys(m().states.both!.inside!.states).sort(), ['ask', 'play', 'three']); assert.deepEqual(Object.keys(m().states).sort(), ['both', 'wait']); assert.equal(m().states.both!.inside!.arrows.length, 2);
});

test('the time of day in a visit: noon by itself, and what the script says', async () => {
  const d = new Desk(room()); await d.edit([node('now', 'local-time'), node('late', 'threshold', { in: { Limit: 18 } }), { do: 'connect', from: 'now.Hours', to: 'late.Value' }]);
  const t = await d.ok('simulate', { script: [{ look: true, values: ['root/now'] }, { clock: '17:59' }, { look: true, values: ['root/now'] }, { wait: 61 }, { look: true, values: ['root/now'] }] });
  assert.doesNotMatch(t, /nobody has said/); const l = [...t.matchAll(/"?(\d\d:\d\d)"?/g)].map(x => x[1]); for (const x of ['12:00', '17:59', '18:00']) assert.ok(l.includes(x), `${x} in ${l}`);
  assert.match(await d.no('simulate', { script: [{ clock: '25:00' }] }), /time of day/);
  const eve = await d.ok('simulate', { script: [{ clock: '2026-12-31 23:59' }, { look: true, values: ['root/now'] }, { wait: 61 }, { look: true, values: ['root/now'] }, { clock: '10:00', day: 1 }, { look: true, values: ['root/now'] }] });
  assert.deepEqual([...eve.matchAll(/\d{4}-\d\d-\d\d/g)].map(x => x[0]).filter((x, i, l) => x !== l[i - 1]), ['2026-12-31', '2027-01-01', '2027-01-04'], eve);
  assert.match(await d.no('simulate', { script: [{ clock: '2026-02-30 9:00' }] }), /or with a date/); assert.match(await d.no('simulate', { script: [{ clock: '2026-12-31 9:00', day: 1 }] }), /is day 4 of the week/);
});
test('the recipes for things that a finger touches and for opening hours are found by plain words, and are right as they are written', async () => {
  for (const [words, title] of [['3D objects on the touch table', 'Things on'], ['three 3D things one touches with a finger', 'Things on'], ['3D scene Table objects', 'Things on'], ['closed at night, open at 8 o\'clock', 'Open in'], ['open and close by the hour', 'Open in']] as const) {
    const d = new Desk(empty()), t = await d.ok('find', { words, max: 1 }); assert.ok(t.includes(`recipe  ${title}`), `${words}: ${t.slice(0, 160)}`); assert.match(await d.edit(JSON.parse(/ {2}add: (.*)/.exec(t)![1]!)), /^Done/, words); assert.match(await d.ok('check'), /0 errors|No problem found/);
  }
  const d = new Desk(empty()); assert.match(await d.edit([{ do: 'addRecipe', name: 'Open in the day, closed at night' }]), /^Done/);
  const t = await d.ok('simulate', { script: [{ clock: '18:59', day: 2 }, { wait: 90 }, { clock: '08:59', day: 3 }, { wait: 90 }] }); assert.match(t, /enter Doors: Closed[^]*enter Doors: Open/);
  assert.match(await d.ok('simulate', { script: [{ clock: '03:00' }, { until: 'root/doors/closed', within: 5 }] }), /enter Doors: Closed/);
  const q = new Desk(empty()); await q.edit([{ do: 'addRecipe', name: 'Things on the touch table that a finger touches' }]); assert.match(await q.ok('simulate', { script: [{ tap: [500, 465] }] }), /NOT TRIED[^]*Call see/);
});
test('an Automata that is named without its graph is found', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'hunt', use: 'automata', machine: { first: 'a', states: { a: { name: 'A' } }, arrows: [] } }]);
  assert.match(await d.edit([{ do: 'addState', machine: { node: 'hunt' }, id: 'b', state: { name: 'B' } }]), /^Done/); assert.ok(d.now.root.nodes.hunt!.machine!.states.b);
});
test('an example uses the table and the strip that are there, and never a second table', async () => {
  const p = room(); p.root.nodes = { t: { use: 'artlux/table@1', at: [0, 0], set: { Output: 'table' } }, s: { use: 'artlux/led-strip@1', at: [0, 200] } }; const d = new Desk(p), all = [{ do: 'addRecipe', name: 'Things on the touch table that a finger touches' }];
  assert.match(await d.edit(all), /^Done/); await d.edit(all); const n = Object.entries(d.now.root.nodes), of = (use: string) => n.filter(([, x]) => x.use === use).map(([k]) => k);
  assert.deepEqual(of('artlux/table@1'), ['t']); assert.equal(d.now.root.wires.filter(w => w.to.join() === 't,3D Scene').length, 4); assert.deepEqual([d.now.root.nodes.s!.in, of('artlux/led-strip@1').length], [{ Colour: { channel: 'shine' } }, 2]);
});

const auto = (id: string) => ({ do: 'addNode', id, use: 'automata', machine: { first: 'x', states: { x: { name: 'X' }, y: { name: 'Y' }, z: { name: 'Z' } }, arrows: [] } });
const arrow = (from: string, to: string, word: string, more: object = {}) => ({ do: 'addArrow', machine: { graph: 'root', node: 'au' }, arrow: { from, to, when: { word }, ...more } });
test('what waits is never lost without a word: two things are the same only if all of their name and place is', async () => {
  const c = chat(room()); await c.edit([auto('au'), auto('bu')]); await c.edit([arrow('x', 'y', 'a'), node('l', 'lfo')]); await c.edit([arrow('y', 'z', 'b')]); assert.equal(c.is.root.nodes.au!.machine!.arrows.length, 2);
  await c.edit([{ do: 'addState', machine: { graph: 'root', node: 'au' }, id: 'pause', state: { name: 'Pause' } }]); await c.edit([{ do: 'addState', machine: { graph: 'root', node: 'bu' }, id: 'pause', state: { name: 'Pause' } }]);
  assert.ok(c.is.root.nodes.au!.machine!.states.pause && c.is.root.nodes.bu!.machine!.states.pause); assert.ok(c.is.root.nodes.l);
  // One of three written again: the other two stay.
  const d = chat(room()); await d.edit([{ do: 'renameOutput', id: 'wall', name: 'Mur' }, { do: 'setChannel', id: 'k', channel: { name: 'k', kind: 'number', start: 0 } }, node('a', 'lfo'), { do: 'setInput', id: 'a', name: 'Speed', input: 0.5 }]); await d.edit([node('a', 'lfo', { in: { Speed: 0.7 } })]);
  assert.deepEqual([d.is.room.outputs.wall!.name, !!d.is.channels.k, d.is.root.nodes.a!.in], ['Mur', true, { Speed: { value: 0.7 } }]);
  // It may need what comes with it, and what was taken away is made again.
  await d.edit([{ do: 'setChannel', id: 'sp', channel: { name: 'sp', kind: 'number', start: 0 } }, node('a', 'lfo', { in: { Speed: { channel: 'sp' } } })]); assert.deepEqual(d.is.root.nodes.a!.in, { Speed: { channel: 'sp' } });
  await d.edit([node('m', 'lfo'), { do: 'removeNode', id: 'a' }]); assert.equal(d.is.root.nodes.a, undefined); await d.edit([node('a', 'lfo')]); assert.ok(d.is.root.nodes.a);
  // All of it once more: a new one in its place, and this is said.
  const e = chat(room()); await e.edit([node('a', 'lfo'), node('b', 'lfo')]); assert.match(await e.edit([node('a', 'lfo'), node('b', 'map-range')]), /takes the place of/); assert.equal(e.is.root.nodes.b!.use, 'artlux/map-range@1');
  // Code does not come in by this door, and nothing at all is no proposal.
  for (const use of ['three', 'shader']) assert.match(await c.edit([node('l', use, { set: { Code: 'boom' } })], true), /write_code/);
  await chat(room()).edit([{ do: 'renamePiece', name: 'Garden' }, node('b', 'no-such-node')], true); const f = chat({ ...room(), root: { nodes: { l: { use: 'artlux/lfo@1', at: [0, 0] } }, wires: [] } }); await f.edit([{ do: 'removeNode', id: 'l' }, node('n', 'no-such-node')], true);
});
test('slices keep their names and wires when the screen gets another name, and a new screen is not an old one', async () => {
  const p = room(); Object.assign(p.room.outputs.wall!, { pieces: [{ name: 'Door', part: [0, 0, 0.5, 1], cornerPin: { tl: [0, 0], tr: [0.5, 0], br: [0.5, 1], bl: [0, 1] }, softEdge: { left: 0, right: 0, top: 0, bottom: 0, gamma: 1 } }] }); const names = (d: Desk) => [d.now.room.outputs.wall!.name, ...((d.now.room.outputs.wall as { pieces?: { name: string }[] }).pieces ?? []).map(x => x.name)], piece = (from: string, to: string, more: object = { output: 'wall' }) => ({ do: 'renamePiece', from, to, ...more });
  let d = new Desk(p); await d.edit([piece('Door', 'Gate'), { do: 'renameOutput', id: 'wall', name: 'Hall' }]); assert.deepEqual(names(d), ['Hall', 'Gate']);
  d = new Desk(p); await d.edit([piece('Door', 'Gate'), piece('Gate', 'Portal')]); assert.deepEqual(names(d), ['Wall', 'Portal']);
  d = new Desk(p); await d.edit([piece('Door', 'Gate', {})]); assert.deepEqual(names(d), ['Wall', 'Gate']); await d.noEdit([piece('Roof', 'Other')]);
  d = new Desk(room()); await d.edit([{ do: 'renameOutput', id: 'wall', name: 'Hall' }]); await d.edit([{ do: 'setOutput', id: 'hall', output: { kind: 'screen', name: 'Second', width: 1000, height: 500 } }]); assert.deepEqual([d.now.room.outputs.wall!.name, d.now.room.outputs.hall!.name], ['Hall', 'Second']);
});
test('a visit takes a touch and a look in one move, and one who tries again what waits already is told so', async () => {
  const c = chat(room()), a = [auto('au'), node('b', 'lfo')]; await c.edit(a); assert.match(await c.say('simulate', { script: [{ wait: 1, tap: [500, 400], look: true }] }), /a finger at 500, 400[^]*look/);
  assert.match(await c.say('simulate', { edits: [a[1], { do: 'moveNode', id: 'none' }] }, true), /ALREADY/);
});

test('code that waits in the proposal is written again and wired, as if it was in the piece', async () => {
  const code = (c: string) => `uniform float Mist; // 0.5, 0 to 1\nvoid main() { fragColour = vec4(${c}, Mist, 0.0, 1.0); }`, c = chat(room());
  await c.edit([node('table', 'table')]);
  // Into a node that only the proposal has.
  await c.say('write_code', { name: 'Forest', code: code('0.1'), to: 'table' }); assert.deepEqual(c.is.root.wires.map(w => [w.from[0], w.to[0]]), [['forest', 'table']]);
  // Once more, by its place and by its name: the same node, with its wire.
  await c.say('write_code', { node: 'root/forest', code: code('0.2') }); assert.match(String(c.is.root.nodes.forest!.set!.Code), /0\.2/);
  await c.say('write_code', { name: 'Forest', code: code('0.3') }); assert.match(String(c.is.root.nodes.forest!.set!.Code), /0\.3/); assert.deepEqual(Object.keys(c.is.root.nodes).sort(), ['forest', 'table']); assert.equal(c.is.root.wires.length, 1);
  // Taken out of the proposal: it is gone for the code too.
  await c.edit([{ do: 'removeNode', id: 'forest' }]); assert.match(await c.say('write_code', { node: 'root/forest', code: code('0.4') }, true), /no node "forest"/);
});
