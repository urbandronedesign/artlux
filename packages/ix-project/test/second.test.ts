// One test for each point of the second review, and the limit of depth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, MAX_DEPTH } from '@artlux/ix-contracts';
import type { Edit, Machine, Project } from '@artlux/ix-contracts';
import { applyEdits, copyNodes, extractBlock, openProject, pasteNodes, saveProject } from '../src/index.ts';
import { broken, ok, problems, project, refused, wire } from './help.ts';

const au = { graph: 'block:quiz', node: 'au' };
const n = (use: string, more: object = {}) => ({ use, at: [0, 0] as [number, number], ...more });
const connect = (graph: string, a: string, b: string): Edit => ({ do: 'connect', graph, from: a.split('.') as [string, string], to: b.split('.') as [string, string] });
const why = (p: Project, ...edits: Edit[]) => { const r = applyEdits(p, edits, libraryPins); assert.ok(!r.ok, 'accepted'); return r.reason; };

test('second 1: a rename onto a name removed in the same batch leaves nothing on it', () => {
  const p = project(), inputs = p.blocks.stones!.inputs.slice(1);
  const q = ok(p, { do: 'setPins', as: 'block', id: 'stones', inputs }, { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 2', to: 'Film 1' });
  const feeds = (x: Project) => [x.root, x.blocks.stones!.graph].map(g => g.wires.filter(w => w.to[1] === 'Film 1' || w.from[1] === 'Film 1').length);
  const step = ok(ok(p, { do: 'setPins', as: 'block', id: 'stones', inputs }), { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 2', to: 'Film 1' });
  assert.deepEqual(feeds(q), feeds(step));
  assert.deepEqual(q.root, step.root);
  const r = ok(p, { do: 'removeArrow', machine: au, id: 'q1' }, { do: 'renameWord', ...au, from: 'wrong', to: 'right' });
  assert.ok(wire(r, 'block:quiz', 'circle.Pressed', 'au.right') && !wire(r, 'block:quiz', 'square.Pressed', 'au.right'));
});

test('second 2: connecting what is connected changes nothing', () => {
  const p = project(), w = p.root.wires[0]!;
  assert.equal(ok(p, { do: 'connect', graph: 'root', from: w.from, to: w.to }), p);
});

test('second 3: copies keep what nobody knows; hand-written edits do not', () => {
  const p = broken(q => { const s = q.root.nodes.switch; s.glow = 1; s.in.Old = { value: 1 }; s.set = { Gone: 1 }; });
  const paste = pasteNodes(p, 'root', copyNodes(p, 'root', ['switch']));
  const made = extractBlock(p, 'root', ['switch'], 'made', 'Made');
  assert.ok(Array.isArray(paste) && Array.isArray(made), JSON.stringify([paste, made]));
  const pasted = ok(p, ...paste).root.nodes.switch_2 as any;
  assert.deepEqual([pasted.glow, pasted.in.Old, pasted.set.Gone], [1, { value: 1 }, 1]);
  const inBlock = ok(p, ...made).blocks.made!.graph.nodes.switch as any;
  assert.deepEqual([inBlock.glow, inBlock.in.Old, inBlock.set.Gone], [1, { value: 1 }, 1]);
  refused(p, { do: 'addNode', graph: 'root', id: 'x', node: p.root.nodes.switch! }, /glow/);
});

test('second 4: a kind cannot be changed by removing and adding, or renaming', () => {
  const p = project(), [first, ...rest] = p.blocks.stones!.inputs, pins = (inputs: any): Edit => ({ do: 'setPins', as: 'block', id: 'stones', inputs });
  assert.match(why(p, pins(rest), pins([{ ...first!, kind: 'number' }, ...rest])), /A wire hangs on "Film 1"/);
  assert.match(why(p, pins([{ ...first!, kind: 'number' }, ...rest]), { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 1', to: 'F' }), /A wire hangs on "F"/);
  // Out and back again is no change.
  ok(p, pins(rest), pins([first, ...rest]));
});

test('second 5: a puck UI cannot stand inside a puck UI', () => {
  const two = broken(q => { q.pucks.o = { ...structuredClone(q.pucks.menu), id: 'o', name: 'Other' }; });
  refused(two, { do: 'addNode', graph: 'puck:menu', id: 'x', node: n('puck:o') }, /inside a puck UI/);
  assert.ok(problems(broken(q => { q.pucks.o = { ...structuredClone(q.pucks.menu), id: 'o', name: 'Other' }; q.pucks.menu.graph.nodes.x = n('puck:o'); }))
    .some(x => x.level === 'error' && /inside a puck UI/.test(x.text)));
});

test('second 6: messages say something', () => {
  const p = project();
  assert.match(why(p, connect('root', 'puck.Start', 'logic.go')), /add an arrow with that word first$/);
  for (const e of [{ do: 'setSetting', graph: 'block:water', id: 'lfo', name: 'Speed', value: 2 }, { do: 'setInput', graph: 'root', id: 'dunes', name: 'x', input: null },
    { do: 'changeState', machine: { graph: 'root', node: 'logic' }, id: 'rest', change: { sets: [{ channel: 'hour', to: { r: 1 } }] } }] as Edit[]) assert.doesNotMatch(why(p, e), /mean nothing|\[object/);
});

test('second 7: pasteNodes does not apply', () => {
  const r = pasteNodes(project(), 'root', { nodes: { a: n('block:gone') }, wires: [] });
  assert.ok(Array.isArray(r));
});

const chain = (blocks: number) => broken(p => {
  for (let i = 1; i <= blocks; i++) p.blocks['d' + i] = { format: 1, id: 'd' + i, name: 'D' + i, inputs: [], outputs: [], graph: { nodes: i < blocks ? { k: n('block:d' + (i + 1)) } : {}, wires: [] } };
  p.root.nodes.k = n('block:d1');
});
const deep = (levels: number): Machine => {
  let m: Machine = { first: 'a', states: { a: { name: 'Low', at: [0, 0] } }, arrows: [] };
  for (let i = 0; i < levels; i++) m = { first: 'a', states: { a: { name: 'S', at: [0, 0], inside: m } }, arrows: [] };
  return m;
};
const tooDeep = (p: Project) => problems(p).filter(x => x.level === 'error' && /deep/.test(x.text));

test('depth: more than MAX_DEPTH blocks and states is an error, counted together', () => {
  assert.deepEqual(tooDeep(chain(MAX_DEPTH)), []);
  assert.deepEqual(tooDeep(chain(MAX_DEPTH + 1)).map(x => x.part), ['block:d' + MAX_DEPTH]);
  const states = (levels: number) => broken(p => { p.root.nodes.a = n('automata', { machine: deep(levels) }); });
  assert.deepEqual(tooDeep(states(MAX_DEPTH)), []);
  assert.ok(tooDeep(states(MAX_DEPTH + 1))[0]!.state);
  // 15 states around a block that is the first of 6.
  const both = (levels: number) => broken(p => {
    for (let i = 1; i <= 6; i++) p.blocks['d' + i] = { format: 1, id: 'd' + i, name: 'D' + i, inputs: [], outputs: [], graph: { nodes: i < 6 ? { k: n('block:d' + (i + 1)) } : {}, wires: [] } };
    const m: any = structuredClone(deep(levels));
    let low = m; while (low.states.a.inside) low = low.states.a.inside;
    low.states.a.play = 'k';
    p.root.nodes.k = n('block:d1'); p.root.nodes.a = n('automata', { machine: m });
  });
  assert.deepEqual(tooDeep(both(14)), []);
  assert.equal(tooDeep(both(15)).length, 1);
});

test('depth: absurd depth is refused, not an overflow', () => {
  const long = chain(5000);
  assert.equal(tooDeep(long).length, 1);
  assert.ok(openProject(saveProject(long)).ok);
  const nested = project() as any, root = { ...nested.root, nodes: { ...nested.root.nodes, a: n('automata', { machine: deep(50000) }) } };
  assert.match(problems({ ...nested, root })[0]!.text, /levels/);
  assert.throws(() => saveProject({ ...nested, root }), /cannot be saved/);
  const files = saveProject(project()), text = '['.repeat(100000) + ']'.repeat(100000);
  const r = openProject({ ...files, 'room.json': files['room.json']!.replace('{', `{ "x": ${text},`) });
  assert.ok(!r.ok && /nested/.test(r.reason));
  // Edits cannot build what would not open again.
  let p = ok(project(), { do: 'addNode', graph: 'root', id: 'a', node: n('automata', { machine: deep(20) }) });
  const inside = Array(20).fill('a');
  const add = (levels: number): Edit => ({ do: 'addState', machine: { graph: 'root', node: 'a', inside }, id: 'z', state: { name: 'Z', at: [0, 0], inside: deep(levels) } });
  assert.match(why(p, add(9)), /more than/);
  p = ok(p, add(7));
  assert.ok(openProject(saveProject(p)).ok);
});
