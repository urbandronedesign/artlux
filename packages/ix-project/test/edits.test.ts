import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Part, Project } from '@artlux/ix-contracts';
import { applyEdits, copyNodes, createHistory, did, extractBlock, openProject, pasteNodes, pinsOfNode, redo, saveProject, undo } from '../src/index.ts';
import { broken, ok, problems, project, refused, sortWires, wire } from './help.ts';

const logic = { graph: 'root', node: 'logic' };
const names = (list: { name: string }[]) => list.map(p => p.name);
const errors = (p: ReturnType<typeof project>) => problems(p).filter(x => x.level === 'error').map(x => x.text);

test('untouched parts stay the same object, and nothing is half done', () => {
  const p = project(), q = ok(p, { do: 'moveNode', graph: 'root', id: 'water', at: [1, 2] });
  assert.equal(q.blocks, p.blocks);
  assert.equal(q.channels, p.channels);
  assert.equal(q.root.wires, p.root.wires);
  assert.equal(q.root.nodes.logic, p.root.nodes.logic);
  assert.deepEqual(q.root.nodes.water!.at, [1, 2]);
  const r = applyEdits(p, [{ do: 'moveNode', graph: 'root', id: 'water', at: [1, 2] }, { do: 'removeNode', graph: 'root', id: 'nope' }], libraryPins);
  assert.ok(!r.ok && r.index === 1);
  assert.equal(ok(p, { do: 'moveNode', graph: 'root', id: 'water', at: [208, 104] }), p);
});

test('addNode', () => {
  const p = project();
  const q = ok(p, { do: 'addNode', graph: 'root', id: 'x', node: { use: 'artlux/lfo@1', at: [0, 0], name: undefined } });
  assert.deepEqual(Object.keys(q.root.nodes.x!), ['use', 'at']);
  const add = (graph: string, id: string, node: any) => ({ do: 'addNode' as const, graph, id, node });
  refused(p, add('root', 'water', { use: 'artlux/lfo@1', at: [0, 0] }), /already a node "water"/);
  for (const id of ['__proto__', 'constructor', 'toString', 'a.b', 'a/b', '1a', '']) refused(p, add('root', id, { use: 'artlux/lfo@1', at: [0, 0] }), /cannot be an id/);
  refused(p, add('block:nope', 'x', { use: 'artlux/lfo@1', at: [0, 0] }), /no graph/);
  refused(p, add('root', 'x', { use: 'artlux/nothing@1', at: [0, 0] }), /no node "artlux\/nothing@1"/);
  refused(p, add('root', 'x', { use: 'toString', at: [0, 0] }), /no node "toString"/);
  refused(p, add('root', 'x', { use: 'block:nope', at: [0, 0] }), /no block "nope"/);
  refused(p, add('root', 'x', { use: 'in', at: [0, 0] }), /only inside/);
  refused(p, add('block:water', 'x', { use: 'in', at: [0, 0] }), /already a node In/);
  refused(p, add('root', 'x', { use: 'automata', at: [0, 0] }), /needs its states/);
  refused(p, add('root', 'x', { use: 'artlux/lfo@1', at: [0, NaN] }), /finite/);
  refused(p, add('root', 'x', { use: 'artlux/lfo@1', at: [0, 0], in: { Speed: { channel: 'nope' } } }), /no channel/);
  refused(p, add('root', 'x', { use: 'automata', at: [0, 0], machine: { first: 's', states: { s: { name: 'S', at: [0, 0], play: 'water' } }, arrows: [{ id: 'a', from: 's', to: 'zz', when: { after: 1 } }] } }), /state to a state/);
});

test('removeNode takes its wires; edges and played blocks stay', () => {
  const p = project(), q = ok(p, { do: 'removeNode', graph: 'root', id: 'dunes' });
  assert.equal(q.root.nodes.dunes, undefined);
  assert.equal(q.root.wires.length, p.root.wires.length - 1);
  refused(p, { do: 'removeNode', graph: 'root', id: 'water' }, /played by the state "Rest" of "Logic"/);
  refused(p, { do: 'removeNode', graph: 'block:water', id: 'in' }, /cannot be removed/);
  refused(p, { do: 'removeNode', graph: 'block:water', id: 'out' }, /cannot be removed/);
  refused(p, { do: 'removeNode', graph: 'root', id: 'nope' }, /no node/);
  ok(p, { do: 'removeNode', graph: 'root', id: 'logic' }, { do: 'removeNode', graph: 'root', id: 'water' });
});

test('moveNode, renameNode, setPuck', () => {
  const p = project();
  refused(p, { do: 'moveNode', graph: 'root', id: 'water', at: [1] as any }, /two numbers/);
  const q = ok(p, { do: 'renameNode', graph: 'root', id: 'water', name: 'Sea' });
  assert.equal(q.root.nodes.water!.name, 'Sea');
  assert.ok(!('name' in ok(q, { do: 'renameNode', graph: 'root', id: 'water', name: '' }).root.nodes.water!));
  refused(p, { do: 'renameNode', graph: 'root', id: 'water', name: 4 as any }, /text/);
  const r = ok(p, { do: 'setPuck', graph: 'root', id: 'puck', puck: 2 });
  assert.equal(r.root.nodes.puck!.puck, 2);
  assert.ok(!('puck' in ok(r, { do: 'setPuck', graph: 'root', id: 'puck', puck: null }).root.nodes.puck!));
  refused(p, { do: 'setPuck', graph: 'root', id: 'water', puck: 1 }, /"Water" is not a puck UI/);
  refused(p, { do: 'setPuck', graph: 'root', id: 'puck', puck: 4 as any }, /puck 1, puck 2 and puck 3/); assert.equal(ok(p, { do: 'setPuck', graph: 'root', id: 'puck', puck: 3 }).root.nodes.puck!.puck, 3);
});

test('setSetting and setInput', () => {
  const p = project();
  assert.equal(ok(p, { do: 'setSetting', graph: 'block:stones', id: 'tl', name: 'Length', value: 5000 }).blocks.stones!.graph.nodes.tl!.set!.Length, 5000);
  refused(p, { do: 'setSetting', graph: 'block:stones', id: 'tl', name: 'Nope', value: 1 }, /no setting "Nope"/);
  refused(p, { do: 'setSetting', graph: 'block:stones', id: 'tl', name: 'Length', value: 'long' }, /kind number/);
  // Back to the default: the entry and the wire both go.
  const q = ok(p, { do: 'setInput', graph: 'root', id: 'switch', name: 'In', input: null });
  assert.ok(!wire(q, 'root', 'logic.Wall', 'switch.In'));
  assert.ok(!('in' in ok(p, { do: 'setInput', graph: 'root', id: 'switch', name: 'Which', input: null }).root.nodes.switch!));
  const r = ok(p, { do: 'setInput', graph: 'root', id: 'strip', name: 'Colour', input: { channel: 'speed' } });
  assert.ok(!wire(r, 'root', 'logic.Strip', 'strip.Colour'));
  const set = (id: string, name: string, input: any) => ({ do: 'setInput' as const, graph: 'root', id, name, input });
  refused(p, set('switch', 'Nope', { value: 1 }), /no input/);
  refused(p, set('switch', 'Which', { value: 'x' }), /needs a number/);
  refused(p, set('switch', 'Which', { channel: 'nope' }), /no channel/);
  refused(p, set('logic', 'start', { value: 1 }), /event/);
  refused(p, set('wall', 'Picture', { channel: 'hour' }), /"light\/hour" is a number/);
});

test('connect and disconnect', () => {
  const p = project();
  const c = (from: [string, string], to: [string, string], graph = 'root') => ({ do: 'connect' as const, graph, from, to });
  // A value input takes one wire: the new one replaces it. An event input takes many.
  const q = ok(p, c(['forest', 'Film'], ['day', 'Film 1']));
  assert.ok(wire(q, 'root', 'forest.Film', 'day.Film 1') && !wire(q, 'root', 'dunes.Film', 'day.Film 1'));
  const r = ok(p, { do: 'addNode', graph: 'block:quiz', id: 'b', node: { use: 'artlux/button@1', at: [0, 0] } }, c(['b', 'Pressed'], ['au', 'right'], 'block:quiz'));
  assert.ok(wire(r, 'block:quiz', 'b.Pressed', 'au.right') && wire(r, 'block:quiz', 'square.Pressed', 'au.right'));
  assert.equal(ok(p, c(['dunes', 'Film'], ['day', 'Film 1'])), p);
  refused(p, c(['dunes', 'Film'], ['switch', 'In']), /"dunes.mp4" gives a content; "In" of "Route" takes a picture/);
  refused(p, c(['dunes', 'Nope'], ['switch', 'In']), /no output "Nope"/);
  refused(p, c(['switch', 'In'], ['wall', 'Picture']), /no output "In"/);
  refused(p, c(['switch', 'Left'], ['wall', 'Nope']), /no input "Nope"/);
  refused(p, c(['nope', 'Left'], ['wall', 'Picture']), /no node/);
  refused(p, c(['puck', 'Start'], ['switch', 'Which']), /event/);
  ok(p, c(['logic', 'Strip'], ['switch', 'Which']));
  const d = ok(p, { do: 'disconnect', graph: 'root', from: ['dunes', 'Film'], to: ['day', 'Film 1'] });
  assert.equal(d.root.wires.length, p.root.wires.length - 1);
  refused(d, { do: 'disconnect', graph: 'root', from: ['dunes', 'Film'], to: ['day', 'Film 1'] }, /no such wire/);
});

test('states', () => {
  const p = project(), state = { name: 'Night', at: [0, 0] as [number, number] };
  const q = ok(p, { do: 'addState', machine: logic, id: 'night', state });
  assert.equal(q.root.nodes.logic!.machine!.states.night!.name, 'Night');
  refused(p, { do: 'addState', machine: logic, id: 'rest', state }, /already a state/);
  refused(p, { do: 'addState', machine: logic, id: 'n', state: { ...state, play: 'dunes' } }, /only play a block.*"dunes" is not a block/);
  refused(p, { do: 'addState', machine: logic, id: 'n', state: { ...state, play: 'watr' } }, /"watr" is not there/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { id: 'n', from: 'rest', to: 'explor', when: { word: 'start' } } }, /no state "explor" here \("to"\)/);
  refused(p, { do: 'addState', machine: logic, id: 'n', state: { ...state, sets: [{ channel: 'nope', add: 1 }] } }, /no channel/);
  refused(p, { do: 'addState', machine: { graph: 'root', node: 'water' }, id: 'n', state }, /not an Automata/);
  refused(p, { do: 'addState', machine: { ...logic, inside: ['rest'] }, id: 'n', state }, /states inside/);

  // An inner level: the first state of an empty one becomes its first.
  const inside = ok(p, { do: 'changeState', machine: logic, id: 'rest', change: { inside: { first: '', states: {}, arrows: [] } } }, { do: 'addState', machine: { ...logic, inside: ['rest'] }, id: 'a', state });
  assert.equal(inside.root.nodes.logic!.machine!.states.rest!.inside!.first, 'a');
  assert.ok(!('inside' in ok(inside, { do: 'changeState', machine: logic, id: 'rest', change: { inside: null } }).root.nodes.logic!.machine!.states.rest!));

  const r = ok(p, { do: 'changeState', machine: logic, id: 'rest', change: { name: 'Calm', end: true, sets: [{ channel: 'hour', to: 3 }] } });
  const calm = r.root.nodes.logic!.machine!.states.rest!;
  assert.deepEqual([calm.name, calm.end, calm.play, calm.sets!.length], ['Calm', true, 'water', 1]);
  const s = ok(r, { do: 'changeState', machine: logic, id: 'rest', change: { end: null, sets: null, play: null } }).root.nodes.logic!.machine!.states.rest!;
  assert.deepEqual(Object.keys(s).sort(), ['at', 'name']);
  refused(p, { do: 'changeState', machine: logic, id: 'rest', change: { play: 'dunes' } }, /only play a block/);
  refused(p, { do: 'changeState', machine: logic, id: 'rest', change: { name: null as any } }, /missing/);
  refused(p, { do: 'changeState', machine: logic, id: 'nope', change: {} }, /no state/);

  const t = ok(p, { do: 'removeState', machine: logic, id: 'eve' });
  assert.deepEqual(t.root.nodes.logic!.machine!.arrows.map(a => a.id), ['a2', 'a3', 'a5']);
  refused(p, { do: 'removeState', machine: logic, id: 'rest' }, /"Rest" is the first state/);
  refused(p, { do: 'removeState', machine: logic, id: 'nope' }, /no state/);
  assert.equal(ok(p, { do: 'setFirst', machine: logic, id: 'day' }).root.nodes.logic!.machine!.first, 'day');
  refused(p, { do: 'setFirst', machine: logic, id: 'nope' }, /no state/);
});

test('arrows keep their order', () => {
  const p = project(), ids = (q: typeof p) => q.root.nodes.logic!.machine!.arrows.map(a => a.id);
  const arrow = { id: 'n', from: 'rest', to: 'day', when: { after: 10 } };
  assert.deepEqual(ids(ok(p, { do: 'addArrow', machine: logic, arrow })), ['a1', 'a2', 'a3', 'a4', 'a5', 'n']);
  assert.deepEqual(ids(ok(p, { do: 'addArrow', machine: logic, arrow, before: 'a2' })), ['a1', 'n', 'a2', 'a3', 'a4', 'a5']);
  refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, id: 'a1' } }, /already an arrow/);
  refused(p, { do: 'addArrow', machine: logic, arrow, before: 'zz' }, /no arrow "zz"/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, to: 'zz' } }, /state to a state/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, when: { word: 'finished' } } }, /reserved/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, when: {} as any } }, /one of/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, when: { value: { all: [] } }, if: { all: [] } } }, /only if/);
  refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, if: { any: [{ channel: 'zz', op: 'is', value: 1 }] } } }, /no channel/);

  const q = ok(p, { do: 'changeArrow', machine: logic, id: 'a1', change: { if: null, to: 'day' } });
  assert.ok(!('if' in q.root.nodes.logic!.machine!.arrows[0]!));
  assert.equal(q.root.nodes.logic!.machine!.arrows[1], p.root.nodes.logic!.machine!.arrows[1]);
  refused(p, { do: 'changeArrow', machine: logic, id: 'a1', change: { when: { value: { all: [] } } } }, /only if/);
  refused(p, { do: 'changeArrow', machine: logic, id: 'zz', change: {} }, /no arrow/);

  assert.deepEqual(ids(ok(p, { do: 'moveArrow', machine: logic, id: 'a5', before: 'a1' })), ['a5', 'a1', 'a2', 'a3', 'a4']);
  assert.deepEqual(ids(ok(p, { do: 'moveArrow', machine: logic, id: 'a1', before: null })), ['a2', 'a3', 'a4', 'a5', 'a1']);
  assert.equal(ok(p, { do: 'moveArrow', machine: logic, id: 'a1', before: 'a2' }), p);
  refused(p, { do: 'moveArrow', machine: logic, id: 'a1', before: 'zz' }, /no arrow/);
  refused(p, { do: 'moveArrow', machine: logic, id: 'zz', before: null }, /no arrow/);
  assert.deepEqual(ids(ok(p, { do: 'removeArrow', machine: logic, id: 'a3' })), ['a1', 'a2', 'a4', 'a5']);
  refused(p, { do: 'removeArrow', machine: logic, id: 'zz' }, /no arrow/);
});

test('a pin that goes takes its wires with it', () => {
  const p = project();
  // The last arrow listening to "start": the input of the Automata goes.
  const q = ok(p, { do: 'removeArrow', machine: logic, id: 'a1' });
  assert.ok(wire(q, 'root', 'puck.Start', 'logic.start'));
  assert.ok(!wire(ok(q, { do: 'removeArrow', machine: logic, id: 'a2' }), 'root', 'puck.Start', 'logic.start'));
  // No state plays a block with "Wall" any more.
  const r = ok(p, { do: 'setPins', as: 'block', id: 'stones', outputs: p.blocks.stones!.outputs.filter(o => o.name !== 'Wall') });
  assert.ok(wire(r, 'root', 'logic.Wall', 'switch.In'), 'Water and Quiz still give Wall');
  assert.ok(!wire(r, 'block:stones', 'tl.Picture', 'out.Wall'));
  const s = ok(p, { do: 'setPins', as: 'block', id: 'stones', inputs: [{ name: 'Film 1', kind: 'content' }] });
  assert.ok(!wire(s, 'root', 'sea.Film', 'day.Film 2') && !wire(s, 'block:stones', 'in.Film 2', 'tl.Film 2'));
  assert.ok(!('in' in s.root.nodes.day!));
  assert.ok(wire(s, 'root', 'dunes.Film', 'day.Film 1') && wire(s, 'block:stones', 'in.start', 'tl.Start'));
});

test('parts', () => {
  const p = project();
  const part: Part = { format: 1, id: 'empty', name: 'Empty', inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] } }, wires: [] } };
  const q = ok(p, { do: 'addPart', as: 'block', part });
  assert.equal(q.blocks.empty!.name, 'Empty');
  assert.notEqual(q.blocks.empty, part);
  const add = (change: object) => ({ do: 'addPart' as const, as: 'block' as const, part: { ...part, ...change } as Part });
  refused(p, add({ id: 'water' }), /already a block/);
  refused(p, add({ id: 'Water' }), /already a block/);
  refused(p, add({ id: 'con' }), /file name/);
  refused(p, add({ id: '__proto__' }), /file name/);
  refused(p, add({ inputs: [{ name: 'start', kind: 'event' }] }), /reserved/);
  refused(p, add({ inputs: [{ name: 'finished', kind: 'event' }] }), /reserved/);
  refused(p, add({ outputs: [{ name: 'State', kind: 'text' }] }), /reserved/);
  refused(p, add({ outputs: [{ name: 'finished', kind: 'number' }] }), /reserved/);
  refused(p, add({ outputs: [{ name: 'a', kind: 'number' }, { name: 'a', kind: 'number' }] }), /two pins/);
  refused(p, add({ graph: { nodes: {}, wires: [{ from: ['a', 'x'], to: ['b', 'y'] }] } }), /not there/);
  refused(p, add({ graph: { nodes: { a: { use: 'block:nope', at: [0, 0] } }, wires: [] } }), /no block/);

  refused(p, { do: 'removePart', as: 'block', id: 'stones' }, /"Stones" is used by "Stones" in the project, "StonesEvening"/);
  refused(p, { do: 'removePart', as: 'puck', id: 'menu' }, /is used by/);
  refused(p, { do: 'removePart', as: 'block', id: 'nope' }, /no block/);
  assert.equal(ok(q, { do: 'removePart', as: 'block', id: 'empty' }).blocks.empty, undefined);
  assert.equal(ok(p, { do: 'renamePart', as: 'puck', id: 'menu', name: 'Menu' }).pucks.menu!.name, 'Menu');
  refused(p, { do: 'renamePart', as: 'puck', id: 'menu', name: '' }, /needs a name/);
  refused(p, { do: 'renamePart', as: 'puck', id: 'nope', name: 'x' }, /no puck/);
  refused(p, { do: 'setPins', as: 'block', id: 'nope' }, /no block/);
  refused(p, { do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'State', kind: 'text' }] }, /reserved/);
});

test('renamePin keeps every wire and value', () => {
  const p = project();
  const q = ok(p, { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Time Of Day', to: 'Hour' });
  assert.equal(q.blocks.stones!.inputs[2]!.name, 'Hour');
  assert.ok(wire(q, 'block:stones', 'in.Hour', 'light.Hour'));
  assert.deepEqual(q.root.nodes.day!.in, { Hour: { channel: 'hour' } });
  const r = ok(p, { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 1', to: 'First' });
  assert.ok(wire(r, 'root', 'dunes.Film', 'day.First') && wire(r, 'root', 'forest.Film', 'eve.First'));
  // An output: the Automata keeps "Strip" while other blocks give it.
  const s = ok(p, { do: 'renamePin', as: 'block', id: 'water', side: 'out', from: 'Strip', to: 'Glow' });
  assert.ok(wire(s, 'block:water', 'mul.Result', 'out.Glow') && wire(s, 'root', 'logic.Strip', 'strip.Colour'));
  // All renamed: the last rename moves the wire of the Automata.
  const all = ok(s, { do: 'renamePin', as: 'block', id: 'stones', side: 'out', from: 'Strip', to: 'Glow' }, { do: 'renamePin', as: 'block', id: 'quiz', side: 'out', from: 'Strip', to: 'Glow' });
  assert.ok(wire(all, 'root', 'logic.Glow', 'strip.Colour'));
  const t = ok(p, { do: 'renamePin', as: 'puck', id: 'menu', side: 'out', from: 'Start', to: 'Go' });
  assert.ok(wire(t, 'root', 'puck.Go', 'logic.start') && wire(t, 'puck:menu', 'start.Pressed', 'out.Go'));
  assert.deepEqual(errors(all), []);
  const rn = (side: 'in' | 'out', from: string, to: string) => ({ do: 'renamePin' as const, as: 'block' as const, id: 'stones', side, from, to });
  refused(p, rn('in', 'Film 1', 'Film 2'), /two pins/);
  refused(p, rn('in', 'Film 1', 'start'), /reserved/);
  refused(p, rn('out', 'finished', 'done'), /keeps its name/);
  refused(p, rn('in', 'Nope', 'x'), /no input "Nope"/);
});

test('renameWord', () => {
  const p = project();
  const q = ok(p, { do: 'renameWord', graph: 'root', node: 'logic', from: 'start', to: 'go' });
  assert.ok(wire(q, 'root', 'puck.Start', 'logic.go'));
  assert.deepEqual(q.root.nodes.logic!.machine!.arrows.filter(a => 'word' in a.when).map(a => (a.when as { word: string }).word), ['go', 'go']);
  assert.deepEqual(names(pinsOfNode(q, 'root', 'logic', libraryPins)!.in), ['go']);
  const r = ok(p, { do: 'renameWord', graph: 'block:quiz', node: 'au', from: 'right', to: 'yes' });
  assert.ok(wire(r, 'block:quiz', 'square.Pressed', 'au.yes'));
  refused(p, { do: 'renameWord', graph: 'block:quiz', node: 'au', from: 'right', to: 'wrong' }, /already listens/);
  refused(p, { do: 'renameWord', graph: 'block:quiz', node: 'au', from: 'nope', to: 'x' }, /No arrow/);
  refused(p, { do: 'renameWord', graph: 'block:quiz', node: 'au', from: 'right', to: 'State' }, /reserved/);
  refused(p, { do: 'renameWord', graph: 'root', node: 'water', from: 'a', to: 'b' }, /not an Automata/);
});

test('channels and outputs', () => {
  const p = project(), c = p.channels.hour!;
  assert.equal(ok(p, { do: 'setChannel', id: 'n', channel: { name: 'n', kind: 'switch', start: false, of: 'puck', write: 'all' } }).channels.n!.name, 'n');
  const set = (change: object, id = 'hour') => ({ do: 'setChannel' as const, id, channel: { ...c, ...change } as typeof c });
  refused(p, set({}, 'other'), /already named "light\/hour"/);
  refused(p, set({ start: 'x' }), /must be a number/);
  refused(p, set({ min: 30 }), /above the highest/);
  refused(p, set({ kind: 'event' }), /one of/);
  refused(p, set({}, '__proto__'), /cannot be an id/);
  for (const [id, where] of [['hour', /used by "day"|used by "Stones"/], ['score', /state "Right"/], ['speed', /block "Water"/], ['screen', /Route/]] as const) refused(p, { do: 'removeChannel', id }, where);
  refused(p, { do: 'removeChannel', id: 'nope' }, /no channel/);
  const free = ok(p, { do: 'setChannel', id: 'n', channel: { ...c, name: 'n' } });
  assert.equal(ok(free, { do: 'removeChannel', id: 'n' }).channels.n, undefined);
  refused(ok(free, { do: 'addArrow', machine: logic, arrow: { id: 'n', from: 'rest', to: 'day', when: { value: { any: [{ channel: 'n', op: 'is', value: 1 }] } } } }), { do: 'removeChannel', id: 'n' }, /an arrow of/);

  const screen = { kind: 'screen' as const, name: 'Floor', width: 10, height: 10 };
  const q = ok(p, { do: 'setOutput', id: 'floor', output: screen });
  assert.equal(ok(q, { do: 'removeOutput', id: 'floor' }).room.outputs.floor, undefined);
  refused(p, { do: 'setOutput', id: 'a b', output: screen }, /cannot be an id/);
  refused(p, { do: 'setOutput', id: 'f', output: { ...screen, width: 0 } }, /above 0/);
  refused(p, { do: 'removeOutput', id: 'wall' }, /"Wall" is used by "Wall"/);
  refused(p, { do: 'removeOutput', id: 'nope' }, /no output/);
});

test('a list goes into a pin that takes many', () => {
  let p = project();
  p = ok(p, { do: 'addPart', as: 'block', part: { format: 1, id: 'lamps', name: 'Lamps', inputs: [], outputs: [{ name: 'Colours', kind: 'list' }], graph: { nodes: {}, wires: [] } } },
    { do: 'addNode', graph: 'root', id: 'l', node: { use: 'block:lamps', at: [0, 0] } });
  assert.ok(wire(ok(p, { do: 'connect', graph: 'root', from: ['l', 'Colours'], to: ['strip', 'Colour'] }), 'root', 'l.Colours', 'strip.Colour'));
  refused(p, { do: 'connect', graph: 'root', from: ['l', 'Colours'], to: ['switch', 'Which'] }, /gives a list/);
  const red = { r: 1, g: 0, b: 0 };
  ok(p, { do: 'setInput', graph: 'root', id: 'strip', name: 'Colour', input: { value: [red, red] } });
  refused(p, { do: 'setInput', graph: 'root', id: 'strip', name: 'Colour', input: { value: [1] } }, /needs a colour/);
});

test('garbage is refused, never thrown', () => {
  const p = project();
  for (const e of [{ do: 'fly' }, { do: 'addNode' }, { do: 'connect', graph: 'root' }, { do: 'changeState', machine: logic, id: 'rest' }, { do: 'addState', machine: null }, {}, null]) {
    const r = applyEdits(p, [e as any], libraryPins);
    assert.ok(!r.ok && r.reason.length > 0);
  }
});

test('pinsOfNode', () => {
  const p = project(), of = (g: string, n: string) => pinsOfNode(p, g, n, libraryPins)!;
  assert.deepEqual(names(of('root', 'logic').in), ['start']);
  assert.deepEqual(names(of('root', 'logic').out), ['3D Scene', 'Strip', 'Wall', 'finished', 'State']);
  assert.deepEqual(names(of('block:quiz', 'au').in), ['right', 'wrong']);
  assert.deepEqual(names(of('block:stones', 'in').out), ['Film 1', 'Film 2', 'Time Of Day', 'start']);
  assert.deepEqual(names(of('block:stones', 'out').in), ['3D Scene', 'Strip', 'Wall', 'finished']);
  assert.deepEqual(names(of('root', 'day').in), ['Film 1', 'Film 2', 'Time Of Day']);
  assert.equal(pinsOfNode(p, 'root', 'nope', libraryPins), null);
});

test('a fade on an arrow: 0 to 60 s, added, changed, taken away, saved and opened', () => {
  const p = project(), arrow = { id: 'n', from: 'rest', to: 'day', when: { after: 10 } }, of = (q: typeof p, id: string) => q.root.nodes.logic!.machine!.arrows.find(a => a.id === id)!;
  const change = (id: string, fade: unknown): Edit => ({ do: 'changeArrow', machine: logic, id, change: { fade } as object });
  for (const fade of [0, 0.5, 500, 60000]) { const q = ok(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, fade } }); assert.equal(of(q, 'n').fade, fade); assert.equal(of(ok(p, change('a1', fade)), 'a1').fade, fade); assert.deepEqual(problems(q).filter(x => /fade/.test(x.text)), []); }
  for (const fade of [-1, 60001, 1e9]) { refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, fade } }, /fade of an arrow must be from 0 to 60 s/); refused(p, change('a1', fade), /from 0 to 60 s/); }
  for (const fade of ['500', NaN, Infinity, true, {}]) { refused(p, { do: 'addArrow', machine: logic, arrow: { ...arrow, fade: fade as number } }, /fade/); refused(p, change('a1', fade), /fade/); }
  const q = ok(p, change('a1', 700), { do: 'changeArrow', machine: logic, id: 'a1', change: { to: 'day' } });
  assert.deepEqual([of(q, 'a1').fade, of(q, 'a1').to, of(q, 'a1').if], [700, 'day', of(p, 'a1').if], 'the rest of the arrow stays');
  assert.ok(!('fade' in of(ok(q, change('a1', null)), 'a1')));
  const opened = openProject(saveProject(q)); assert.ok(opened.ok); assert.deepEqual(sortWires(opened.project), sortWires(q));
  const state = { name: 'S', at: [0, 0] as [number, number] }, deep = { first: 's', states: { s: state, u: state }, arrows: [{ id: 'd', from: 's', to: 'u', when: { after: 1 }, fade: -5 }] };
  refused(p, { do: 'changeState', machine: logic, id: 'rest', change: { inside: deep } }, /from 0 to 60 s/);
  const odd = broken(b => { b.root.nodes.logic.machine.arrows[0].fade = -5; }); assert.equal(of(ok(odd, { do: 'changeArrow', machine: logic, id: 'a1', change: { to: 'day' } }), 'a1').to, 'day', 'a wrong one in a file does not refuse another change');
});

test('an input that takes several keeps its wires: connect, disconnect, copy, a block, undo', () => {
  const p = project(), c = (from: string, pin: string, to = 'strip'): Edit => ({ do: 'connect', graph: 'root', from: [from, pin], to: [to, 'Colour'] }), into = (q: Project, to = 'strip') => q.root.wires.filter(x => x.to[0] === to && x.to[1] === 'Colour').map(x => x.from.join('.')).sort();
  const lfo = (id: string, y: number): Edit => ({ do: 'addNode', graph: 'root', id, node: { use: 'artlux/lfo@1', at: [900, y] } });
  const q = ok(p, lfo('a', 300), lfo('b', 200), c('a', 'Wave'), c('b', 'Wave')); assert.deepEqual(into(q), ['a.Wave', 'b.Wave', 'logic.Strip']);
  assert.equal(ok(q, c('a', 'Wave')), q, 'the same one again');
  assert.deepEqual(into(ok(q, { do: 'disconnect', graph: 'root', from: ['a', 'Wave'], to: ['strip', 'Colour'] })), ['b.Wave', 'logic.Strip']);
  assert.deepEqual(into(ok(q, { do: 'setInput', graph: 'root', id: 'strip', name: 'Colour', input: { value: { r: 1, g: 0, b: 0 } } })), [], 'a value takes the place of all');
  const pasted = pasteNodes(q, 'root', copyNodes(q, 'root', ['a', 'b', 'strip'])); assert.ok(Array.isArray(pasted)); assert.deepEqual(into(ok(q, ...pasted), 'strip_2'), ['a_2.Wave', 'b_2.Wave']);
  // The lights stay in their order: the outputs of the block stand as the nodes stood, b above a, whatever the order in the file.
  for (const file of [q, { ...q, root: { ...q.root, wires: [...q.root.wires].reverse() } }]) {
    const e = extractBlock(file, 'root', ['a', 'b'], 'both', 'Both'); assert.ok(Array.isArray(e));
    const r = ok(file, ...e), g = r.blocks.both!; assert.deepEqual(g.outputs.map(o => g.graph.wires.find(x => x.to[1] === o.name)!.from[0]), ['b', 'a']); assert.equal(into(r).length, 3);
  }
  const h = did(createHistory(p), q); assert.equal(undo(h).now, p); assert.deepEqual(into(redo(undo(h)).now), into(q));
});
test('a renamed output of a block keeps its place among several wires', () => {
  const p = ok(project(), { do: 'addPart', as: 'block', part: { format: 1, id: 'l', name: 'L', inputs: [], outputs: [{ name: 'X', kind: 'colour' }, { name: 'Y', kind: 'colour' }], graph: { nodes: { out: { use: 'out', at: [0, 0] } }, wires: [] } } }, { do: 'addNode', graph: 'root', id: 'l', node: { use: 'block:l', at: [0, 0] } }, ...['X', 'Y'].map((o): Edit => ({ do: 'connect', graph: 'root', from: ['l', o], to: ['strip', 'Colour'] })));
  const q = ok(p, { do: 'renamePin', as: 'block', id: 'l', side: 'out', from: 'X', to: 'Z' }), order = (x: Project) => wiresInto(x.root, ['strip', 'Colour'], id => pinsOfNode(x, 'root', id, libraryPins)!.out.map(o => o.name)).map(r => r.join('.'));
  assert.deepEqual(order(p), ['l.X', 'l.Y', 'logic.Strip']); assert.deepEqual(order(q), ['l.Z', 'l.Y', 'logic.Strip']);
});
