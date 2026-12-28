// The recipes for what stands in the room, for white water and for one camera with several views: each does what its text says, with a device, a lamp and a sender that are there. And how one says "only in this state".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, LightOut, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { rehearse } from '../src/rehearse.ts';
import { SCENES } from '../src/skills.ts';
import { Desk, empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const named = (begin: string) => SCENES.find(s => s.name.startsWith(begin))!.name;
const desk = async (begin: string, room: Edit[] = []) => { const d = new Desk(put(empty(), room)); await d.edit([{ do: 'addRecipe', name: named(begin) }]); return d; };
const numbers = (t: string, node: string, pin: string) => [...t.matchAll(new RegExp(`root/${node}: .*?${pin} = (-?[\\d.]+)`, 'g'))].map(m => Number(m[1]));

test('one camera: it flies without a jump, past the stop on the way home, and the buttons are those of the view', async () => {
  const d = await desk('One camera'), step = [{ wait: 0.2 }, { look: true, values: ['root/camy'] }];
  // An answer has room for about twenty looks, so each part of the flight is its own visit.
  for (const [before, press, from, to] of [[[], 'go-there', 2900, 420], [[{ press: 'puck:travel/go-there' }, { wait: 5 }], 'closer', 420, 150]] as const) {
    const y = numbers(await d.ok('simulate', { script: [{ place: 1 }, { wait: 0.5 }, ...before, { press: `puck:travel/${press}` }, ...Array(20).fill(step).flat()] }), 'camy', 'Value');
    assert.equal(y.length, 20); assert.ok(y[0]! > from * 0.95 && y[0]! <= from && Math.abs(y.at(-1)! - to) < 1, y.join()); for (let k = 1; k < y.length; k++) assert.ok(y[k]! <= y[k - 1]! + 0.001 && y[k]! > y[k - 1]! * 0.7, `${y[k - 1]} to ${y[k]}`);
  }
  const back = await d.ok('simulate', { script: [{ place: 1 }, { wait: 0.5 }, { look: true }, { go: 'root/views/near' }, { wait: 5 }, { look: true }, { press: 'puck:travel/back' }, { wait: 5 }, { look: true, values: ['root/camy'] }] });
  const touch = [...back.matchAll(/to touch: (.*)/g)].map(m => m[1]); assert.deepEqual(touch.slice(0, 3), ['puck:travel/go-there', 'puck:travel/back', 'puck:travel/go-there']); assert.deepEqual(numbers(back, 'camy', 'Value'), [2900]);
});
test('a view is put between two others in the four steps of the text, and the old ones stay', async () => {
  const d = await desk('One camera'), keys = ['camx', 'camy', 'camz', 'tox', 'toy', 'toz'], values = (id: string) => String(d.now.root.nodes[id]!.set!.Values).split(', '), between = (id: string, v: number) => { const l = values(id); return [l[0], v, l[1], l[2]].join(', '); }, m = { graph: 'root', node: 'views' };
  await d.edit([...keys.flatMap((id, i) => [{ do: 'setSetting', id, name: 'Places', value: '0, 0.25, 0.5, 1' }, { do: 'setSetting', id, name: 'Values', value: between(id, [-400, 1100, 1500, 0, 20, 100][i]!) }]),
    { do: 'addState', machine: m, id: 'new', state: { name: 'New', sets: [{ channel: 'view', to: 0.25 }] } }, { do: 'changeArrow', machine: m, id: 'go1', change: { to: 'new' } },
    ...[['new', 'way', 'on'], ['new', 'map', 'back'], ['new', 'map', 'nobody']].map(([from, to, word], i) => ({ do: 'addArrow', machine: m, arrow: { id: `n${i}`, from, to, when: { word } } })),
    { do: 'addPin', as: 'puck', id: 'travel', side: 'out', name: 'On', kind: 'event' }, { do: 'addNode', graph: 'puck:travel', id: 'on', use: 'artlux/button@1', name: 'On', in: { Show: { states: ['views/new'] } }, set: { 'On Page': 'Menu' } },
    { do: 'connect', graph: 'puck:travel', from: 'on.Pressed', to: 'out.On' }, { do: 'connect', from: 'travel.On', to: 'views.on' }]);
  assert.match(await d.ok('check'), /No problem/);
  const t = await d.ok('simulate', { script: [{ place: 1 }, { wait: 0.5 }, { look: true, values: ['root/camy'] }, { press: 'puck:travel/go-there' }, { wait: 5 }, { look: true, values: ['root/camy'] }, { press: 'puck:travel/on' }, { wait: 5 }, { look: true, values: ['root/camy'] }, { press: 'puck:travel/closer' }, { wait: 5 }, { look: true, values: ['root/camy'] }] });
  assert.deepEqual(numbers(t, 'camy', 'Value').map(Math.round), [2900, 1100, 420, 150]);
});
test('a sensor: near wakes it, the board hears it, and without a board nothing pretends that somebody came', async () => {
  const d = await desk('A sensor', [{ do: 'setDevice', id: 'board', device: { kind: 'websocket', name: 'Board', way: 'in', port: 8090 } }]); await d.edit(['far', 'tell'].map(id => ({ do: 'setSetting', id, name: 'Device', value: 'board' }))); assert.match(await d.ok('check'), /No problem/);
  const t = await d.ok('simulate', { script: [{ message: 'board/distance', to: 190, wait: 2, look: true }, { message: 'board/distance', to: 40 }, { wait: 3 }, { look: true, values: ['root/wide'] }, { message: 'board/distance', to: 190 }, { wait: 3 }, { look: true }] });
  assert.match(t, /enter Sensor: Awake/); assert.match(t, /board "awake" = true/); assert.match(t, /enter Sensor: Sleeps[^]*enter Sensor: Awake[^]*enter Sensor: Sleeps/); assert.ok(numbers(t, 'wide', 'Output')[0]! > 330);
  assert.doesNotMatch(await (await desk('A sensor')).ok('simulate', { script: [{ wait: 30 }] }), /Awake/);
});
const HEAD: LightOut = { kind: 'light', name: 'Head', mode: 'all', count: 1, host: '', universe: 0, channel: 1, protocol: 'artnet', profile: { id: 'plain/test-head', manufacturer: 'Generic', model: 'Head', channels: [['pan', 'Pan', -270, 270], ['tilt', 'Tilt', -135, 135], ['dimmer', 'Dimmer'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue']].map(([role, label, min, max]) => ({ key: role, label, role, resolution: 1, default: 0, ...(min !== undefined && { min, max, unit: 'deg' }) })), modes: [{ key: 'all', name: '6ch', footprint: 6, slots: ['pan', 'tilt', 'dimmer', 'red', 'green', 'blue'].map(channelKey => ({ channelKey, byte: 0 })) }] } as LightOut['profile'] };
test('a thing on the table: its story comes and goes, a real lamp shines, and a moving head looks at it', async () => {
  const d = await desk('A thing on the table', [{ do: 'setOutput', id: 'head', output: HEAD }]); assert.equal(d.now.root.nodes.lamp!.set!.Output, 'head');
  await d.edit([{ do: 'addNode', id: 'where', use: 'artlux/point-split@1' }, { do: 'addNode', id: 'pan', use: 'artlux/map-range@1', in: { 'In Min': -889, 'In Max': 889, 'Out Min': -40, 'Out Max': 40 } }, { do: 'addNode', id: 'slow', use: 'artlux/damper@1', in: { Time: 0.8 } }, { do: 'connect', from: 'thing.At', to: 'where.Point' }, { do: 'connect', from: 'where.X', to: 'pan.Input' }, { do: 'connect', from: 'pan.Output', to: 'slow.Input' }, { do: 'connect', from: 'slow.Output', to: 'lamp.Pan' }]);
  const look = { look: true, values: ['root/slow'] }, t = await d.ok('simulate', { script: [{ wait: 1 }, look, { put: 'Stone', at: [200, 465], wait: 6 }, look, { put: 'Stone', at: [1460, 465] }, { wait: 6 }, look, { take: 'Stone' }, { wait: 3 }, look] });
  const pan = numbers(t, 'slow', 'Output'); assert.ok(pan[1]! < -25 && pan[2]! > 25, pan.join()); assert.match(t, /enter Stone: Told[^]*enter Stone: Rest/); assert.match(t, /head \(DMX light\): rgb .* at (9\d|100) %/); assert.match(t.slice(t.lastIndexOf(': look')), /head \(DMX light\): .*(dark|at 0 %)/);
});
test('a live picture: when the sender stops, the quiet picture is there', async () => {
  const d = await desk('A live picture'); await d.edit([{ do: 'setSetting', id: 'live', name: 'Source', value: 'PC (Cam)' }]);
  const look = { look: true, values: ['root/soft'] }, f = numbers(await d.ok('simulate', { script: [{ wait: 3 }, look, { off: 'PC (Cam)', wait: 3 }, look, { on: 'PC (Cam)', wait: 3 }, look] }), 'soft', 'Output'); assert.ok(f[0]! > 0.95 && f[1]! < 0.05 && f[2]! > 0.95, f.join());
});
test('white water: one ring for all piles, wider than the deck above it, and the track behind a boat that goes straight', async () => {
  const d = await desk('Many platforms'), n = d.now.root.nodes, v = (id: string, k: string) => (n[id]!.in![k] as { value: number }).value; assert.ok(v('foam', 'Radius') === v('pile', 'Radius') && v('foam', 'Radius') + v('foam', 'Width') > v('deck', 'Radius') * 1.3);
  assert.equal(Object.values(n).filter(x => x.use === 'artlux/foam-ring@1').length, 1); const t = await d.ok('simulate', { script: [{ look: true, values: ['root/pileplace', 'root/boatplace'] }, { wait: 4 }, { look: true, values: ['root/boatplace'] }] }); assert.match(t, /pileplace: Transform = a list of 8/);
  const at = [...t.matchAll(/boatplace: Transform = at (-?[\d.]+),14,(-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]); assert.ok(at[1]![0]! > at[0]![0]! && at[0]![1] === at[1]![1], 'forwards along +X, its bow');
});
test('a second copy has channels and states of its own', async () => {
  for (const begin of ['One camera', 'A thing on the table']) { const d = await desk(begin), before = JSON.stringify(d.now.root.nodes); await d.edit([{ do: 'addRecipe', name: named(begin) }]); const uses = (c: string) => JSON.stringify(d.now).split(`"channel":"${c}"`).length; const [a, b] = Object.keys(d.now.channels); assert.ok(uses(a!) > 1); assert.equal(uses(a!), uses(b!), begin); assert.ok(before.length); }
  const d = await desk('One camera'); await d.edit([{ do: 'addRecipe', name: named('One camera') }]); assert.match(JSON.stringify(d.now.root.nodes.door1 ?? d.now.root.nodes.door2), /"node":"views2"/);
});
test('"only while a state": it is explained, the examples are right, and a puck UI keeps its puck', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'logic', use: 'automata', machine: { first: 'rest', states: { rest: { name: 'Rest' }, quiz: { name: 'Quiz' } }, arrows: [{ id: 'a', from: 'rest', to: 'quiz', when: { after: 1000 } }] } }, { do: 'makePuck', id: 'menu', puck: 1, name: 'Menu', things: [{ use: 'button', name: 'Answer' }] }]);
  const said = await d.ok('find', { words: 'show a button only while the quiz' }); assert.match(said, /^ONLY WHILE A STATE IS ACTIVE/); assert.match(await d.ok('find', { words: 'makePuck' }), /"while": \["logic\/quiz"\]/); assert.doesNotMatch(await d.ok('find', { words: 'button' }), /ONLY WHILE/);
  const edits = [...said.matchAll(/(\{"do":"(?:setPuck|setInput)".*?\})(?=[;:])/g)].map(m => JSON.parse(m[1]!)); assert.equal(edits.length, 2); await d.edit(edits); assert.equal(d.now.root.nodes.menu!.puck, 1); assert.deepEqual(d.now.root.nodes.menu!.states, [{ node: 'logic', state: 'quiz' }]); assert.ok('states' in d.now.pucks.menu!.graph.nodes.answer!.in!.Show!);
});
test('a rehearsal says that nobody has played what a board says, and calls a sender no live picture', async () => {
  const untried = async (begin: string) => (await rehearse((await desk(begin)).now, { maxMs: 20_000, now: () => performance.now() })).untried.join('; ');
  assert.match(await untried('A sensor'), /what boards and other programs say.*"message"/); assert.doesNotMatch(await untried('A thing on the table'), /boards|live pictures/); assert.match(await untried('A live picture'), /live pictures/);
});
